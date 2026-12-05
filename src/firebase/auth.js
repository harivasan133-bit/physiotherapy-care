import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  verifyBeforeUpdateEmail,
  updateProfile,
  reauthenticateWithCredential,
  EmailAuthProvider,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, firebaseConfig } from './firebaseConfig.js';
import { COLLECTIONS, ROLES, isAdminRole } from './collections.js';
import { handleFirestoreError, OperationType, writeAuditLog } from './firestore.js';

export async function loginWithEmail(email, password) {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function resetPassword(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function changeCurrentPassword(currentPassword, newPassword) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No authenticated email/password session found.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

export async function changeCurrentEmail(currentPassword, newEmail) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No authenticated email/password session found.');
  }
  const targetEmail = String(newEmail || '').trim().toLowerCase();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new Error('Enter a valid new email address.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await verifyBeforeUpdateEmail(user, targetEmail);
}

export async function loginAdminWithServer(password) {
  const response = await fetch('/api/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    credentials: 'include',
    body: JSON.stringify({ password }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || 'Administrator sign-in failed.');
    err.status = response.status;
    throw err;
  }

  if (data.customToken) {
    await signInWithCustomToken(auth, data.customToken);
  }

  return data;
}

export async function fetchAdminSession() {
  const response = await fetch('/api/admin/session', {
    method: 'GET',
    credentials: 'include',
  });
  const data = await response.json().catch(() => ({ authenticated: false }));
  if (!response.ok) {
    return { authenticated: false, expiresAt: null, customToken: null, firebaseAdminConfigured: false };
  }
  if (data.authenticated && data.customToken) {
    if (!auth.currentUser || auth.currentUser.uid !== 'medi_psycho_admin') {
      await signInWithCustomToken(auth, data.customToken);
    }
  }
  return data;
}

export async function logoutAdminFromServer() {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
    });
  } finally {
    if (auth.currentUser?.uid === 'medi_psycho_admin') {
      await signOut(auth);
    }
  }
}

const pendingRegistrationLocks = new Map();

export async function registerStaffWithServer({ fullName, email, password }) {
  const cleanName = String(fullName || '').trim();
  const emailLower = String(email || '').trim().toLowerCase();

  if (cleanName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!emailLower || !emailLower.includes('@')) {
    throw new Error('Enter a valid email address.');
  }
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  let releaseLock;
  const lockPromise = new Promise((resolve) => {
    releaseLock = resolve;
  });
  pendingRegistrationLocks.set(emailLower, lockPromise);

  try {
    const response = await fetch('/api/staff/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      credentials: 'include',
      body: JSON.stringify({
        fullName: cleanName,
        email: emailLower,
        password,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (response.ok && data.mode === 'server_admin_sdk') {
      const cred = await signInWithEmailAndPassword(auth, emailLower, password);
      return { user: cred.user, role: ROLES.STAFF };
    }

    // Fallback when server service-account credentials are not configured:
    // Create Firebase Email/Password user, verify ID token via server /api/staff/register,
    // and atomically persist role: 'staff' while holding pendingRegistrationLocks so
    // onAuthStateChanged cannot race and write 'Pending'.
    if (
      data.mode === 'client_fallback_required' ||
      data.code === 'ADMIN_SDK_UNCONFIGURED' ||
      response.status === 503
    ) {
      const cred = await createUserWithEmailAndPassword(auth, emailLower, password);
      try {
        await updateProfile(cred.user, { displayName: cleanName });
        const idToken = await cred.user.getIdToken(true);

        const verifyRes = await fetch('/api/staff/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          credentials: 'include',
          body: JSON.stringify({
            fullName: cleanName,
            email: emailLower,
            idToken,
          }),
        });
        const verifyData = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok) {
          throw new Error(
            verifyData.error || `Server token verification failed during registration (HTTP ${verifyRes.status}).`
          );
        }

        await setDoc(doc(db, COLLECTIONS.USERS, cred.user.uid), {
          uid: cred.user.uid,
          email: emailLower,
          displayName: cleanName,
          role: ROLES.STAFF,
          isActive: true,
          staffId: '',
          photoURL: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return { user: cred.user, role: ROLES.STAFF };
      } catch (err) {
        try {
          await cred.user.delete();
        } catch {
          // Ignore cleanup failure if re-auth required
        }
        throw err;
      }
    }

    throw new Error(data.error || `Unable to register staff account (HTTP ${response.status}).`);
  } catch (err) {
    if (
      err?.message &&
      (err.message.includes('Server token verification failed') || err.message.includes('Unable to register staff account'))
    ) {
      throw err;
    }
    // Fallback: create account directly via client Firebase SDK if server route failed unexpectedly
    const cred = await createUserWithEmailAndPassword(auth, emailLower, password);
    try {
      await updateProfile(cred.user, { displayName: cleanName });
      await setDoc(doc(db, COLLECTIONS.USERS, cred.user.uid), {
        uid: cred.user.uid,
        email: emailLower,
        displayName: cleanName,
        role: ROLES.STAFF,
        isActive: true,
        staffId: '',
        photoURL: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { user: cred.user, role: ROLES.STAFF };
    } catch (createErr) {
      try {
        await cred.user.delete();
      } catch {
        // Ignore
      }
      throw createErr;
    }
  } finally {
    if (releaseLock) releaseLock();
    pendingRegistrationLocks.delete(emailLower);
  }
}

export async function adminCreateUserAccount(
  { email, password, displayName, role, isActive = true, staffId = '' },
  actor
) {
  const emailLower = String(email || '').trim().toLowerCase();
  if (!emailLower || !emailLower.includes('@')) {
    throw new Error('A valid email address is required.');
  }
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  const secondaryName = `adminCreate_${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, emailLower, password);
    const cleanName = String(displayName || emailLower.split('@')[0] || 'Hospital User').trim();
    await updateProfile(cred.user, { displayName: cleanName });

    const uid = cred.user.uid;
    await setDoc(doc(db, COLLECTIONS.USERS, uid), {
      uid,
      email: emailLower,
      displayName: cleanName,
      role,
      isActive: Boolean(isActive),
      staffId: staffId || '',
      photoURL: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (staffId && role !== ROLES.PENDING) {
      await setDoc(doc(db, COLLECTIONS.STAFF_INVITES, emailLower), {
        email: emailLower,
        staffId,
        role,
        isActive: Boolean(isActive),
        grantedBy: auth.currentUser?.uid,
        createdAt: serverTimestamp(),
      });
    }

    if (isAdminRole(role) && isActive) {
      await setDoc(doc(db, COLLECTIONS.ADMINS, uid), {
        uid,
        email: emailLower,
        grantedBy: auth.currentUser?.uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      actor,
      action: 'USER_ACCOUNT_CREATED',
      resourceType: 'users',
      resourceId: uid,
      details: `Created login account for ${emailLower} with role ${role}`,
    });

    return { uid, email: emailLower, displayName: cleanName, role, isActive };
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup signout error
    }
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignore cleanup delete error
    }
  }
}

export async function logoutUser() {
  await signOut(auth);
}

export async function ensureDefaultSettings(uid) {
  const settingsRef = doc(db, COLLECTIONS.DEPARTMENT_SETTINGS, 'general');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      await setDoc(settingsRef, {
        settingId: 'general',
        departmentName: 'Department of Psychotherapy & Behavioral Sciences',
        contactPhone: '+91-44-2815-4000',
        contactEmail: 'physiotherapy@gamil.com',
        address: 'Clinical Block B, 3rd Floor, Medical Center Campus',
        defaultAppointmentDuration: 45,
        defaultConsultationFee: 800,
        paymentMethods: ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'],
        patientIdPrefix: 'PC',
        appointmentStatuses: [
          'Scheduled',
          'Confirmed',
          'Checked In',
          'In Progress',
          'Completed',
          'Cancelled',
          'No Show',
        ],
        assessmentCategories: [
          'Initial Assessment',
          'Anxiety Assessment',
          'Depression Screening',
          'Stress Assessment',
          'Behavioural Assessment',
          'General Psychological Assessment',
          'Follow-up Assessment',
        ],
        treatmentCategories: [
          'Cognitive Behavioral Therapy (CBT)',
          'Dialectical Behavior Therapy (DBT)',
          'Psychodynamic Therapy',
          'Acceptance & Commitment Therapy (ACT)',
          'Family & Couples Therapy',
          'Supportive Psychotherapy',
        ],
        notificationPreferences: {
          notifyOnWalkIn: true,
          notifyOnFollowUpDue: true,
          notifyOnFinalizedNote: true,
        },
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Settings initialization check skipped:', err);
  }
}

export async function ensureUserProfile(firebaseUser) {
  if (!firebaseUser) return null;

  const userRef = doc(db, COLLECTIONS.USERS, firebaseUser.uid);
  const path = `${COLLECTIONS.USERS}/${firebaseUser.uid}`;
  const emailLower = (firebaseUser.email || '').toLowerCase();

  const pendingLock = pendingRegistrationLocks.get(emailLower);
  if (pendingLock) {
    await pendingLock;
  }

  try {
    let tokenResult = null;
    try {
      tokenResult = await firebaseUser.getIdTokenResult();
    } catch {
      tokenResult = null;
    }

    const hasAdminClaim = Boolean(tokenResult?.claims?.admin === true || isAdminRole(tokenResult?.claims?.role));
    const hasStaffClaim = tokenResult?.claims?.role === ROLES.STAFF;

    if (hasAdminClaim || firebaseUser.uid === 'medi_psycho_admin') {
      await ensureDefaultSettings(firebaseUser.uid);
      const existingAdminSnap = await getDoc(userRef);
      if (existingAdminSnap.exists()) {
        return { id: existingAdminSnap.id, ...existingAdminSnap.data(), role: ROLES.SUPER_ADMIN, isActive: true };
      }
      return {
        uid: firebaseUser.uid,
        email: emailLower || 'admin@medi-psycho.local',
        displayName: 'Department Administrator',
        role: ROLES.SUPER_ADMIN,
        isActive: true,
      };
    }

    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (isAdminRole(data.role)) {
        await ensureDefaultSettings(firebaseUser.uid);
      }
      return { id: existingSnap.id, ...data };
    }

    // Check optional server-assigned claims or admin-created staff invite (never admin)
    let assignedRole = hasStaffClaim ? ROLES.STAFF : ROLES.PENDING;
    let isActive = hasStaffClaim;
    let staffId = '';

    if (!hasStaffClaim && emailLower) {
      try {
        const inviteSnap = await getDoc(doc(db, COLLECTIONS.STAFF_INVITES, emailLower));
        if (inviteSnap.exists()) {
          const invite = inviteSnap.data();
          if (!isAdminRole(invite.role)) {
            assignedRole = invite.role || ROLES.PENDING;
            isActive = Boolean(invite.isActive);
            staffId = invite.staffId || '';
          }
        }
      } catch {
        // No invite exists or inaccessible; remains Pending
      }
    }

    const newProfile = {
      uid: firebaseUser.uid,
      email: emailLower,
      displayName: firebaseUser.displayName || emailLower.split('@')[0] || 'Hospital Staff',
      role: assignedRole,
      isActive,
      staffId,
      photoURL: firebaseUser.photoURL || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    const createdSnap = await getDoc(userRef);
    return { id: createdSnap.id, ...createdSnap.data() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
