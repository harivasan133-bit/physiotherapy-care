import fs from 'node:fs';
import { getApps, getApp, initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

function loadAppletConfig() {
  try {
    const raw = fs.readFileSync(new URL('../../firebase-applet-config.json', import.meta.url), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function parseServiceAccountFromEnv() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const trimmed = raw.trim();
      const jsonStr = trimmed.startsWith('{')
        ? trimmed
        : Buffer.from(trimmed, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonStr);
      if (parsed.client_email && parsed.private_key) {
        return {
          projectId: typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '',
          clientEmail: String(parsed.client_email).trim(),
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch (err) {
      console.warn('Unable to parse FIREBASE_SERVICE_ACCOUNT:', err?.message);
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (
    typeof clientEmail === 'string' &&
    typeof privateKey === 'string' &&
    clientEmail.trim() &&
    privateKey.trim()
  ) {
    return {
      projectId: '',
      clientEmail: clientEmail.trim(),
      privateKey: privateKey.replace(/\\n/g, '\n'),
    };
  }

  return null;
}

export function resolveSharedFirebaseConfig() {
  const appletConfig = loadAppletConfig();
  const sa = parseServiceAccountFromEnv();

  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    sa?.projectId ||
    appletConfig.projectId ||
    ''
  ).trim();

  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    process.env.VITE_FIREBASE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    ''
  ).trim();

  return { projectId, databaseId, serviceAccount: sa };
}

export function hasServiceAccountCredentials() {
  return Boolean(parseServiceAccountFromEnv());
}

function getFirebaseAdminApp() {
  if (getApps().length > 0) {
    return getApp();
  }

  const { projectId, serviceAccount } = resolveSharedFirebaseConfig();

  if (serviceAccount) {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail: serviceAccount.clientEmail,
        privateKey: serviceAccount.privateKey,
      }),
      projectId,
    });
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

export function getAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminDb() {
  const app = getFirebaseAdminApp();
  const { databaseId } = resolveSharedFirebaseConfig();
  if (databaseId && databaseId !== '(default)') {
    return getFirestore(app, databaseId);
  }
  return getFirestore(app);
}

export async function mintAdminCustomToken() {
  if (!hasServiceAccountCredentials()) {
    return { customToken: null, configured: false };
  }
  try {
    const adminAuth = getAdminAuth();
    const customToken = await adminAuth.createCustomToken('medi_psycho_admin', {
      admin: true,
      role: 'Super Admin',
    });
    return { customToken, configured: true };
  } catch (err) {
    console.warn('Unable to mint Firebase admin custom token:', err?.message);
    return { customToken: null, configured: false };
  }
}

export async function createStaffAccountServerSide({ email, password, fullName }) {
  const adminAuth = getAdminAuth();
  const adminDb = getAdminDb();

  const userRecord = await adminAuth.createUser({
    email,
    password,
    displayName: fullName,
    emailVerified: true,
  });

  await adminAuth.setCustomUserClaims(userRecord.uid, {
    role: 'staff',
    admin: false,
  });

  const now = FieldValue.serverTimestamp();
  await adminDb.collection('users').doc(userRecord.uid).set({
    uid: userRecord.uid,
    email,
    displayName: fullName,
    role: 'staff',
    isActive: true,
    staffId: '',
    photoURL: '',
    createdAt: now,
    updatedAt: now,
  });

  return {
    uid: userRecord.uid,
    email,
    displayName: fullName,
    role: 'staff',
    isActive: true,
  };
}
