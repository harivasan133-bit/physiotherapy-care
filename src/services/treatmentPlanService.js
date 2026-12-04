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
  getNextSequenceId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';
import { todayISODate } from '../utils/formatters.js';

export async function getTreatmentPlans(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.TREATMENT_PLANS);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.TREATMENT_PLANS);
    return [];
  }
}

export async function createTreatmentPlan(data, actor) {
  const planId = await getNextSequenceId('treatmentPlans', 'TPL', 4);
  const path = `${COLLECTIONS.TREATMENT_PLANS}/${planId}`;
  const uid = auth.currentUser?.uid;

  try {
    const payload = {
      planId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      therapistName: data.therapistName || actor?.displayName || '',
      creationDate: todayISODate(),
      startDate: data.startDate || todayISODate(),
      reviewDate: data.reviewDate || '',
      patientConcerns: String(data.patientConcerns || '').trim(),
      shortTermGoals: String(data.shortTermGoals || '').trim(),
      longTermGoals: String(data.longTermGoals || '').trim(),
      objectives: String(data.objectives || '').trim(),
      therapyMethods: String(data.therapyMethods || '').trim(),
      interventions: String(data.interventions || '').trim(),
      sessionFrequency: String(data.sessionFrequency || 'Weekly').trim(),
      progressNotes: String(data.progressNotes || '').trim(),
      reviewHistory: [],
      status: data.status || 'In Progress',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.TREATMENT_PLANS, planId), payload);
    await writeAuditLog({
      actor,
      action: 'TREATMENT_PLAN_CREATED',
      resourceType: 'treatmentPlans',
      resourceId: planId,
      patientId: data.patientId,
      details: `Created treatment plan ${planId}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTreatmentPlan(planId, updates, actor) {
  const path = `${COLLECTIONS.TREATMENT_PLANS}/${planId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.TREATMENT_PLANS, planId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actor,
      action: 'TREATMENT_PLAN_UPDATED',
      resourceType: 'treatmentPlans',
      resourceId: planId,
      patientId: updates.patientId || '',
      details: `Updated treatment plan ${planId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
