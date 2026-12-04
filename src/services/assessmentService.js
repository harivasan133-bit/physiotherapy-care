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

export const PHQ9_ITEMS = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself — or that you are a failure or have let yourself or your family down',
  'Trouble concentrating on things, such as reading or watching television',
  'Moving or speaking so slowly that other people could have noticed, or being fidgety or restless',
  'Thoughts that you would be better off dead or of hurting yourself in some way',
];

export const GAD7_ITEMS = [
  'Feeling nervous, anxious, or on edge',
  'Not being able to stop or control worrying',
  'Worrying too much about different things',
  'Trouble relaxing',
  'Being so restless that it is hard to sit still',
  'Becoming easily annoyed or irritable',
  'Feeling afraid as if something awful might happen',
];

export const INSTRUMENT_OPTIONS = [
  { value: '0', label: '0 - Not at all' },
  { value: '1', label: '1 - Several days' },
  { value: '2', label: '2 - More than half the days' },
  { value: '3', label: '3 - Nearly every day' },
];

export async function getAssessments(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.ASSESSMENTS);
    const isDeptWide = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
    const q = isDeptWide
      ? query(colRef, orderBy('createdAt', 'desc'))
      : query(colRef, where('therapistUid', '==', auth.currentUser?.uid), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.ASSESSMENTS);
    return [];
  }
}

export async function createAssessment(data, actor) {
  const assessmentId = await getNextSequenceId('assessments', 'ASM', 4);
  const path = `${COLLECTIONS.ASSESSMENTS}/${assessmentId}`;
  const uid = auth.currentUser?.uid;

  try {
    const payload = {
      assessmentId,
      patientId: data.patientId,
      patientName: data.patientName || '',
      therapistId: data.therapistId || actor?.staffId || uid,
      therapistUid: data.therapistUid || uid,
      therapistName: data.therapistName || actor?.displayName || '',
      assessmentDate: data.assessmentDate || todayISODate(),
      assessmentType: data.assessmentType,
      instrument: data.instrument || 'Clinical Intake',
      responses: data.responses || {},
      score: data.score !== '' && data.score !== null && data.score !== undefined ? Number(data.score) : null,
      interpretation: String(data.interpretation || '').trim(),
      clinicalObservations: String(data.clinicalObservations || '').trim(),
      clinicalNotes: String(data.clinicalNotes || '').trim(),
      reviewDate: data.reviewDate || '',
      status: data.status || 'Draft',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.ASSESSMENTS, assessmentId), payload);
    await writeAuditLog({
      actor,
      action: 'ASSESSMENT_CREATED',
      resourceType: 'assessments',
      resourceId: assessmentId,
      patientId: data.patientId,
      details: `Created ${payload.assessmentType} (${payload.status})`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAssessment(assessmentId, updates, actor) {
  const path = `${COLLECTIONS.ASSESSMENTS}/${assessmentId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ASSESSMENTS, assessmentId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actor,
      action: 'ASSESSMENT_UPDATED',
      resourceType: 'assessments',
      resourceId: assessmentId,
      patientId: updates.patientId || '',
      details: `Updated assessment ${assessmentId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
