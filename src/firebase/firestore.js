import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from './firebaseConfig.js';
import { COLLECTIONS } from './collections.js';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractUserErrorMessage(error) {
  if (!error) return 'An unexpected database error occurred.';
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) {
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return `Access denied for ${parsed.operationType || 'operation'} on ${parsed.path || 'record'}. Please check your role permissions.`;
      }
      if (parsed.error.includes('Quota exceeded')) {
        return 'Firestore daily quota exceeded. Please try again tomorrow or upgrade your Firebase plan.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw;
}

export function generateDocId(prefix = 'doc') {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

export async function fetchDocument(collectionName, docId) {
  const path = `${collectionName}/${docId}`;
  try {
    const snap = await getDoc(doc(db, collectionName, docId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCollection(collectionName, constraints = []) {
  try {
    const colRef = collection(db, collectionName);
    const q = constraints.length > 0 ? query(colRef, ...constraints) : colRef;
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export function subscribeToCollection(collectionName, constraints = [], onData, onError) {
  const colRef = collection(db, collectionName);
  const q = constraints.length > 0 ? query(colRef, ...constraints) : colRef;
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );
}

export async function createDocument(collectionName, docId, data) {
  const path = `${collectionName}/${docId}`;
  try {
    await setDoc(doc(db, collectionName, docId), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createImmutableDocument(collectionName, docId, data) {
  const path = `${collectionName}/${docId}`;
  try {
    await setDoc(doc(db, collectionName, docId), {
      ...data,
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDocument(collectionName, docId, updates) {
  const path = `${collectionName}/${docId}`;
  try {
    await updateDoc(doc(db, collectionName, docId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocument(collectionName, docId) {
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getNextSequenceId(counterKey, prefix = 'ID', padLength = 4) {
  const path = `${COLLECTIONS.COUNTERS}/${counterKey}`;
  try {
    const nextNum = await runTransaction(db, async (transaction) => {
      const counterRef = doc(db, COLLECTIONS.COUNTERS, counterKey);
      const snap = await transaction.get(counterRef);
      let nextVal = 1;
      if (snap.exists()) {
        nextVal = (snap.data().value || 0) + 1;
        transaction.update(counterRef, {
          value: nextVal,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(counterRef, {
          value: 1,
          prefix,
          updatedAt: serverTimestamp(),
        });
      }
      return nextVal;
    });
    const year = new Date().getFullYear();
    return `${prefix}-${year}-${String(nextNum).padStart(padLength, '0')}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function writeAuditLog({ actor, action, resourceType, resourceId, patientId = '', details = '' }) {
  if (!auth.currentUser) return;
  const logId = generateDocId('log');
  const path = `${COLLECTIONS.AUDIT_LOGS}/${logId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.AUDIT_LOGS, logId), {
      logId,
      actorUid: auth.currentUser.uid,
      actorEmail: actor?.email || auth.currentUser.email || '',
      actorRole: actor?.role || 'Unknown',
      action: String(action).slice(0, 100),
      resourceType: String(resourceType).slice(0, 60),
      resourceId: String(resourceId).slice(0, 128),
      patientId: patientId ? String(patientId).slice(0, 64) : '',
      details: details ? String(details).slice(0, 1000) : '',
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    console.error('Audit log error:', error);
  }
}
