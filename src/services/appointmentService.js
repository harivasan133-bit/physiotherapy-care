import {
  collection,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  runTransaction,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS } from '../firebase/collections.js';
import {
  generateDocId,
  getNextSequenceId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';
import { addMinutesToTime, todayISODate } from '../utils/formatters.js';

export function buildSlotKey(therapistId, date, startTime) {
  const safeTime = String(startTime || '').replace(/:/g, '-');
  return `${therapistId}_${date}_${safeTime}`;
}

export async function getAppointments() {
  try {
    const q = query(collection(db, COLLECTIONS.APPOINTMENTS), orderBy('appointmentDate', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.APPOINTMENTS);
    return [];
  }
}

export async function getPatientAppointments(patientId) {
  try {
    const q = query(
      collection(db, COLLECTIONS.APPOINTMENTS),
      where('patientId', '==', patientId),
      orderBy('appointmentDate', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.APPOINTMENTS);
    return [];
  }
}

export async function createAppointmentWithLock(apptData, actor, settings) {
  const appointmentId = await getNextSequenceId('appointments', 'APT', 4);
  const path = `${COLLECTIONS.APPOINTMENTS}/${appointmentId}`;
  const uid = auth.currentUser?.uid;
  const endTime = apptData.endTime || addMinutesToTime(apptData.startTime, settings?.defaultAppointmentDuration || 45);
  const slotKey = buildSlotKey(apptData.therapistId, apptData.appointmentDate, apptData.startTime);

  try {
    await runTransaction(db, async (transaction) => {
      const slotRef = doc(db, COLLECTIONS.THERAPIST_SLOTS, slotKey);
      const slotSnap = await transaction.get(slotRef);
      if (slotSnap.exists() && apptData.visitType !== 'WALK_IN') {
        throw new Error(
          `Scheduling conflict: ${apptData.therapistName || 'This therapist'} already has an appointment at ${apptData.startTime} on ${apptData.appointmentDate}.`
        );
      }

      const apptRef = doc(db, COLLECTIONS.APPOINTMENTS, appointmentId);
      if (!slotSnap.exists()) {
        transaction.set(slotRef, {
          appointmentId,
          therapistId: apptData.therapistId,
          appointmentDate: apptData.appointmentDate,
          startTime: apptData.startTime,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }

      transaction.set(apptRef, {
        appointmentId,
        patientId: apptData.patientId,
        patientName: apptData.patientName,
        therapistId: apptData.therapistId,
        therapistUid: apptData.therapistUid || '',
        therapistName: apptData.therapistName || '',
        appointmentDate: apptData.appointmentDate,
        startTime: apptData.startTime,
        endTime,
        consultationType: apptData.consultationType || 'New Consultation',
        visitType: apptData.visitType || 'SCHEDULED',
        reason: String(apptData.reason || '').trim(),
        notes: String(apptData.notes || '').trim(),
        status: apptData.status || 'Scheduled',
        slotKey,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await writeAuditLog({
      actor,
      action: 'APPOINTMENT_CREATED',
      resourceType: 'appointments',
      resourceId: appointmentId,
      patientId: apptData.patientId,
      details: `Booked ${apptData.consultationType} for ${apptData.patientName} on ${apptData.appointmentDate} ${apptData.startTime}`,
    });

    return appointmentId;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Scheduling conflict:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppointmentWithLock(existingAppt, updates, actor) {
  const path = `${COLLECTIONS.APPOINTMENTS}/${existingAppt.appointmentId}`;
  const uid = auth.currentUser?.uid;

  const newTherapistId = updates.therapistId || existingAppt.therapistId;
  const newDate = updates.appointmentDate || existingAppt.appointmentDate;
  const newStartTime = updates.startTime || existingAppt.startTime;
  const newStatus = updates.status || existingAppt.status;
  const newSlotKey = buildSlotKey(newTherapistId, newDate, newStartTime);
  const oldSlotKey = existingAppt.slotKey || buildSlotKey(existingAppt.therapistId, existingAppt.appointmentDate, existingAppt.startTime);

  const isReleaseStatus = newStatus === 'Cancelled' || newStatus === 'No Show';
  const slotChanged = newSlotKey !== oldSlotKey;

  try {
    await runTransaction(db, async (transaction) => {
      const apptRef = doc(db, COLLECTIONS.APPOINTMENTS, existingAppt.appointmentId);

      if (isReleaseStatus && oldSlotKey) {
        transaction.delete(doc(db, COLLECTIONS.THERAPIST_SLOTS, oldSlotKey));
      } else if (slotChanged) {
        const newSlotRef = doc(db, COLLECTIONS.THERAPIST_SLOTS, newSlotKey);
        const newSlotSnap = await transaction.get(newSlotRef);
        if (newSlotSnap.exists()) {
          throw new Error(
            `Scheduling conflict: Therapist is already booked at ${newStartTime} on ${newDate}.`
          );
        }
        if (oldSlotKey) {
          transaction.delete(doc(db, COLLECTIONS.THERAPIST_SLOTS, oldSlotKey));
        }
        transaction.set(newSlotRef, {
          appointmentId: existingAppt.appointmentId,
          therapistId: newTherapistId,
          appointmentDate: newDate,
          startTime: newStartTime,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }

      transaction.update(apptRef, {
        ...updates,
        slotKey: isReleaseStatus ? '' : newSlotKey,
        updatedAt: serverTimestamp(),
      });
    });

    await writeAuditLog({
      actor,
      action: 'APPOINTMENT_UPDATED',
      resourceType: 'appointments',
      resourceId: existingAppt.appointmentId,
      patientId: existingAppt.patientId,
      details: `Updated appointment status/schedule (${newStatus})`,
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Scheduling conflict:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getFollowUps() {
  try {
    const q = query(collection(db, COLLECTIONS.FOLLOW_UPS), orderBy('followUpDate', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.FOLLOW_UPS);
    return [];
  }
}

export async function createFollowUp(data, actor) {
  const followUpId = generateDocId('fu');
  const path = `${COLLECTIONS.FOLLOW_UPS}/${followUpId}`;
  try {
    const payload = {
      followUpId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId,
      therapistUid: data.therapistUid || '',
      therapistName: data.therapistName || '',
      previousAppointmentId: data.previousAppointmentId || '',
      nextAppointmentId: data.nextAppointmentId || '',
      followUpDate: data.followUpDate || todayISODate(),
      status: data.status || 'Pending',
      remarks: String(data.remarks || '').trim(),
      createdBy: auth.currentUser?.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, COLLECTIONS.FOLLOW_UPS, followUpId), payload);
    await writeAuditLog({
      actor,
      action: 'FOLLOWUP_CREATED',
      resourceType: 'followUps',
      resourceId: followUpId,
      patientId: data.patientId,
      details: `Scheduled follow-up for ${data.followUpDate}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFollowUp(followUpId, updates) {
  const path = `${COLLECTIONS.FOLLOW_UPS}/${followUpId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.FOLLOW_UPS, followUpId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
