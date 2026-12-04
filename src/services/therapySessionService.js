import {
  collection,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS, isAdminRole, ROLES } from '../firebase/collections.js';
import {
  generateDocId,
  getNextSequenceId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';
import { todayISODate } from '../utils/formatters.js';

export async function getTherapySessions(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.THERAPY_SESSIONS);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.THERAPY_SESSIONS);
    return [];
  }
}

export async function createTherapySession(data, actor) {
  const sessionId = await getNextSequenceId('therapySessions', 'SES', 4);
  const path = `${COLLECTIONS.THERAPY_SESSIONS}/${sessionId}`;
  const uid = auth.currentUser?.uid;

  try {
    const payload = {
      sessionId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      therapistName: data.therapistName || actor?.displayName || '',
      treatmentPlanId: data.treatmentPlanId || '',
      sessionDate: data.sessionDate || todayISODate(),
      startTime: data.startTime || '',
      endTime: data.endTime || '',
      sessionType: data.sessionType || 'Individual',
      noteFormat: data.noteFormat || 'SOAP',
      structuredNotes: data.structuredNotes || {},
      sessionObservations: String(data.sessionObservations || '').trim(),
      interventionsUsed: String(data.interventionsUsed || '').trim(),
      patientResponse: String(data.patientResponse || '').trim(),
      nextSessionDate: data.nextSessionDate || '',
      status: data.status || 'Completed',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.THERAPY_SESSIONS, sessionId), payload);
    await writeAuditLog({
      actor,
      action: 'THERAPY_SESSION_RECORDED',
      resourceType: 'therapySessions',
      resourceId: sessionId,
      patientId: data.patientId,
      details: `Recorded ${payload.sessionType} session (${payload.noteFormat})`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTherapySession(sessionId, updates, actor) {
  const path = `${COLLECTIONS.THERAPY_SESSIONS}/${sessionId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.THERAPY_SESSIONS, sessionId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actor,
      action: 'THERAPY_SESSION_UPDATED',
      resourceType: 'therapySessions',
      resourceId: sessionId,
      details: `Updated therapy session ${sessionId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getClinicalNotes(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.CLINICAL_NOTES);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.CLINICAL_NOTES);
    return [];
  }
}

export async function createClinicalNote(data, actor) {
  const noteId = generateDocId('note');
  const path = `${COLLECTIONS.CLINICAL_NOTES}/${noteId}`;
  const uid = auth.currentUser?.uid;
  const isFinal = data.status === 'Finalized';

  try {
    const payload = {
      noteId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      noteType: data.noteType || 'Progress Note',
      title: String(data.title || '').trim(),
      content: String(data.content || '').trim(),
      status: isFinal ? 'Finalized' : 'Draft',
      authorId: uid,
      authorName: actor?.displayName || actor?.email || 'Clinician',
      amendments: [],
      finalizedAt: isFinal ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.CLINICAL_NOTES, noteId), payload);
    await writeAuditLog({
      actor,
      action: isFinal ? 'CLINICAL_NOTE_FINALIZED' : 'CLINICAL_NOTE_DRAFTED',
      resourceType: 'clinicalNotes',
      resourceId: noteId,
      patientId: data.patientId,
      details: `${payload.noteType}: ${payload.title}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClinicalNote(existingNote, updates, amendmentReason, actor) {
  const path = `${COLLECTIONS.CLINICAL_NOTES}/${existingNote.noteId}`;
  try {
    if (existingNote.status === 'Finalized') {
      if (!amendmentReason || !amendmentReason.trim()) {
        throw new Error('Amendment reason is required to modify a finalized clinical record.');
      }
      const prevAmendments = Array.isArray(existingNote.amendments) ? existingNote.amendments : [];
      const newAmendment = {
        amendedBy: actor?.displayName || actor?.email || auth.currentUser?.uid,
        amendedAt: new Date().toISOString(),
        reason: amendmentReason.trim(),
        previousContent: existingNote.content,
      };
      await updateDoc(doc(db, COLLECTIONS.CLINICAL_NOTES, existingNote.noteId), {
        content: updates.content,
        amendments: [...prevAmendments, newAmendment],
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog({
        actor,
        action: 'CLINICAL_NOTE_AMENDED',
        resourceType: 'clinicalNotes',
        resourceId: existingNote.noteId,
        patientId: existingNote.patientId,
        details: `Amended finalized note: ${amendmentReason.trim()}`,
      });
    } else {
      const payload = {
        noteType: updates.noteType || existingNote.noteType,
        title: updates.title || existingNote.title,
        content: updates.content || existingNote.content,
        status: updates.status || existingNote.status,
        updatedAt: serverTimestamp(),
      };
      if (updates.status === 'Finalized') {
        payload.finalizedAt = serverTimestamp();
      }
      await updateDoc(doc(db, COLLECTIONS.CLINICAL_NOTES, existingNote.noteId), payload);
      await writeAuditLog({
        actor,
        action: updates.status === 'Finalized' ? 'CLINICAL_NOTE_FINALIZED' : 'CLINICAL_NOTE_UPDATED',
        resourceType: 'clinicalNotes',
        resourceId: existingNote.noteId,
        patientId: existingNote.patientId,
        details: `Updated note ${existingNote.noteId}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getTherapyGroups() {
  try {
    const q = query(collection(db, COLLECTIONS.THERAPY_GROUPS), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.THERAPY_GROUPS);
    return [];
  }
}

export async function createTherapyGroup(data, actor) {
  const groupId = generateDocId('grp');
  const path = `${COLLECTIONS.THERAPY_GROUPS}/${groupId}`;
  const uid = auth.currentUser?.uid;
  try {
    const payload = {
      groupId,
      groupName: String(data.groupName || '').trim(),
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      therapistName: data.therapistName || actor?.displayName || '',
      schedule: String(data.schedule || '').trim(),
      maxParticipants: Number(data.maxParticipants || 12),
      participantIds: Array.isArray(data.participantIds) ? data.participantIds : [],
      status: data.status || 'Active',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, COLLECTIONS.THERAPY_GROUPS, groupId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getGroupSessions(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.GROUP_SESSIONS);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.GROUP_SESSIONS);
    return [];
  }
}

export async function createGroupSessionWithAttendance(sessionData, attendanceRows, actor) {
  const groupSessionId = generateDocId('gses');
  const uid = auth.currentUser?.uid;
  try {
    await setDoc(doc(db, COLLECTIONS.GROUP_SESSIONS, groupSessionId), {
      groupSessionId,
      groupId: sessionData.groupId,
      groupName: sessionData.groupName || '',
      therapistUid: sessionData.therapistUid || uid,
      sessionDate: sessionData.sessionDate || todayISODate(),
      topic: String(sessionData.topic || '').trim(),
      sessionNotes: String(sessionData.sessionNotes || '').trim(),
      groupProgress: String(sessionData.groupProgress || '').trim(),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });

    for (const row of attendanceRows) {
      const attendanceId = generateDocId('att');
      await setDoc(doc(db, COLLECTIONS.GROUP_ATTENDANCE, attendanceId), {
        attendanceId,
        groupSessionId,
        groupId: sessionData.groupId,
        patientId: row.patientId,
        patientName: row.patientName || '',
        therapistUid: sessionData.therapistUid || uid,
        attended: Boolean(row.attended),
        notes: String(row.notes || '').trim(),
        recordedBy: uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      actor,
      action: 'GROUP_SESSION_LOGGED',
      resourceType: 'groupSessions',
      resourceId: groupSessionId,
      details: `Logged group session for ${sessionData.groupName} (${attendanceRows.length} participants)`,
    });
    return groupSessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COLLECTIONS.GROUP_SESSIONS);
  }
}

export async function getDischarges(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.DISCHARGES);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.DISCHARGES);
    return [];
  }
}

export async function createDischarge(data, actor) {
  const dischargeId = generateDocId('dsc');
  const uid = auth.currentUser?.uid;
  try {
    const payload = {
      dischargeId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      therapistName: data.therapistName || actor?.displayName || '',
      dischargeDate: data.dischargeDate || todayISODate(),
      summary: String(data.summary || '').trim(),
      recommendations: String(data.recommendations || '').trim(),
      followUpPlan: String(data.followUpPlan || '').trim(),
      status: data.status || 'Draft',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, COLLECTIONS.DISCHARGES, dischargeId), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COLLECTIONS.DISCHARGES);
  }
}
