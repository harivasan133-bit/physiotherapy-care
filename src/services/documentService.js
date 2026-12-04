import {
  collection,
  doc,
  getDocs,
  query,
  where,
  orderBy,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS, isAdminRole, isClinicalRole, ROLES } from '../firebase/collections.js';
import { uploadPatientFile, downloadProtectedDocument } from '../firebase/storage.js';
import {
  generateDocId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';

export async function getAllDocuments(userProfile) {
  try {
    const colRef = collection(db, COLLECTIONS.DOCUMENTS);
    const canSeeAll =
      isAdminRole(userProfile?.role) ||
      userProfile?.role === ROLES.DEPARTMENT_HEAD ||
      isClinicalRole(userProfile?.role);

    const q = canSeeAll
      ? query(colRef, orderBy('uploadedAt', 'desc'))
      : query(colRef, where('accessClassification', '==', 'Department Staff'), orderBy('uploadedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.DOCUMENTS);
    return [];
  }
}

export async function uploadDocumentRecord({ patient, documentCategory, accessClassification, file, actor, onProgress }) {
  if (!file) throw new Error('Please choose a file to upload.');
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('File exceeds 10 MB maximum upload limit.');
  }

  const documentId = generateDocId('doc');
  const uploaded = await uploadPatientFile(patient.patientId, documentId, file, onProgress);

  const payload = {
    documentId,
    patientId: patient.patientId,
    patientName: patient.fullName,
    documentCategory: documentCategory || 'Consent Form',
    fileName: uploaded.fileName,
    contentType: uploaded.contentType,
    fileSize: uploaded.fileSize,
    storagePath: uploaded.storagePath,
    accessClassification: accessClassification || 'Clinical Only',
    uploadedBy: auth.currentUser?.uid,
    uploadedByName: actor?.displayName || actor?.email || 'Staff',
    uploadedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, COLLECTIONS.DOCUMENTS, documentId), payload);
    await writeAuditLog({
      actor,
      action: 'DOCUMENT_UPLOADED',
      resourceType: 'documents',
      resourceId: documentId,
      patientId: patient.patientId,
      details: `Uploaded ${payload.documentCategory}: ${payload.fileName} (${payload.accessClassification})`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.DOCUMENTS}/${documentId}`);
  }
}

export async function downloadDocumentRecord(docRecord, actor) {
  await downloadProtectedDocument(docRecord.storagePath, docRecord.fileName);
  await writeAuditLog({
    actor,
    action: 'DOCUMENT_DOWNLOADED',
    resourceType: 'documents',
    resourceId: docRecord.documentId,
    patientId: docRecord.patientId,
    details: `Downloaded private file ${docRecord.fileName}`,
  });
}
