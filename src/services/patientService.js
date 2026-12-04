import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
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
import { computeAgeFromDOB, normalizePhone, todayISODate } from '../utils/formatters.js';

export async function checkDuplicatePatient(phone) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone || cleanPhone.length < 6) return [];
  try {
    const snap = await getDocs(collection(db, COLLECTIONS.PATIENTS));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => normalizePhone(p.phone) === cleanPhone);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.PATIENTS);
    return [];
  }
}

export async function registerPatient(formData, actor, settings) {
  const prefix = settings?.patientIdPrefix || 'PC';
  const patientId = await getNextSequenceId('patients', prefix, 4);
  const path = `${COLLECTIONS.PATIENTS}/${patientId}`;
  const uid = auth.currentUser?.uid;
  const ageVal =
    formData.age !== '' && formData.age !== undefined && formData.age !== null
      ? Number(formData.age)
      : computeAgeFromDOB(formData.dateOfBirth);

  const patientPayload = {
    patientId,
    fullName: String(formData.fullName || '').trim(),
    dateOfBirth: formData.dateOfBirth || '',
    age: ageVal !== null && Number.isFinite(ageVal) ? ageVal : null,
    gender: formData.gender || 'Prefer not to say',
    phone: normalizePhone(formData.phone),
    email: String(formData.email || '').trim(),
    address: String(formData.address || '').trim(),
    registrationType: formData.registrationType || 'New',
    registrationDate: formData.registrationDate || todayISODate(),
    reasonForVisit: String(formData.reasonForVisit || '').trim(),
    referralSource: String(formData.referralSource || '').trim(),
    consentStatus: formData.consentStatus || 'Consented',
    assignedTherapistId: formData.assignedTherapistId || '',
    assignedTherapistUid: formData.assignedTherapistUid || '',
    assignedTherapistName: formData.assignedTherapistName || '',
    medicalHistorySummary: String(formData.medicalHistorySummary || '').trim(),
    status: 'Active',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, COLLECTIONS.PATIENTS, patientId), patientPayload);

    if (formData.emergencyContactName && formData.emergencyContactPhone) {
      await setDoc(doc(db, COLLECTIONS.PATIENTS, patientId, 'restricted', 'emergency'), {
        contactName: String(formData.emergencyContactName).trim(),
        relationship: String(formData.emergencyContactRelationship || 'Family').trim(),
        phone: normalizePhone(formData.emergencyContactPhone),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }

    if (formData.registrationType === 'Walk-in') {
      const visitId = generateDocId('vis');
      await setDoc(doc(db, COLLECTIONS.VISITS, visitId), {
        visitId,
        patientId,
        patientName: patientPayload.fullName,
        visitType: 'WALK_IN',
        visitDate: patientPayload.registrationDate,
        assignedTherapistId: patientPayload.assignedTherapistId,
        assignedTherapistUid: patientPayload.assignedTherapistUid,
        assignedTherapistName: patientPayload.assignedTherapistName,
        waitingStatus: 'Waiting',
        appointmentId: '',
        reason: patientPayload.reasonForVisit,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      actor,
      action: 'PATIENT_REGISTERED',
      resourceType: 'patients',
      resourceId: patientId,
      patientId,
      details: `Registered ${patientPayload.registrationType} patient ${patientPayload.fullName}`,
    });

    const createdSnap = await getDoc(doc(db, COLLECTIONS.PATIENTS, patientId));
    return { id: createdSnap.id, ...createdSnap.data() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getPatients() {
  try {
    const q = query(collection(db, COLLECTIONS.PATIENTS), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.PATIENTS);
    return [];
  }
}

export async function getPatientById(patientId) {
  const path = `${COLLECTIONS.PATIENTS}/${patientId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.PATIENTS, patientId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function getEmergencyContact(patientId) {
  const path = `${COLLECTIONS.PATIENTS}/${patientId}/restricted/emergency`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.PATIENTS, patientId, 'restricted', 'emergency'));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function saveEmergencyContact(patientId, contactData) {
  const path = `${COLLECTIONS.PATIENTS}/${patientId}/restricted/emergency`;
  try {
    await setDoc(doc(db, COLLECTIONS.PATIENTS, patientId, 'restricted', 'emergency'), {
      contactName: String(contactData.contactName || '').trim(),
      relationship: String(contactData.relationship || '').trim(),
      phone: normalizePhone(contactData.phone),
      updatedBy: auth.currentUser?.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePatient(patientId, updates, actor) {
  const path = `${COLLECTIONS.PATIENTS}/${patientId}`;
  try {
    const payload = { ...updates, updatedAt: serverTimestamp() };
    await updateDoc(doc(db, COLLECTIONS.PATIENTS, patientId), payload);
    await writeAuditLog({
      actor,
      action: 'PATIENT_UPDATED',
      resourceType: 'patients',
      resourceId: patientId,
      patientId,
      details: `Updated fields: ${Object.keys(updates).join(', ')}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logPatientVisit(visitData, actor) {
  const visitId = generateDocId('vis');
  const path = `${COLLECTIONS.VISITS}/${visitId}`;
  const uid = auth.currentUser?.uid;
  try {
    const payload = {
      visitId,
      patientId: visitData.patientId,
      patientName: visitData.patientName,
      visitType: visitData.visitType || 'WALK_IN',
      visitDate: visitData.visitDate || todayISODate(),
      assignedTherapistId: visitData.assignedTherapistId || '',
      assignedTherapistUid: visitData.assignedTherapistUid || '',
      assignedTherapistName: visitData.assignedTherapistName || '',
      waitingStatus: visitData.waitingStatus || 'Waiting',
      appointmentId: visitData.appointmentId || '',
      reason: String(visitData.reason || '').trim(),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, COLLECTIONS.VISITS, visitId), payload);
    await writeAuditLog({
      actor,
      action: 'VISIT_LOGGED',
      resourceType: 'visits',
      resourceId: visitId,
      patientId: visitData.patientId,
      details: `Logged ${payload.visitType} visit for ${visitData.patientName}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getVisits(dateFilter = null) {
  try {
    const colRef = collection(db, COLLECTIONS.VISITS);
    const q = dateFilter ? query(colRef, where('visitDate', '==', dateFilter)) : query(colRef, orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.VISITS);
    return [];
  }
}

export async function updateVisitStatus(visitId, updates) {
  const path = `${COLLECTIONS.VISITS}/${visitId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.VISITS, visitId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
