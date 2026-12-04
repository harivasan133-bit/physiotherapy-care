import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  verifyBeforeUpdateEmail,
  linkWithCredential,
  updateProfile,
  reauthenticateWithCredential,
  EmailAuthProvider,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, firebaseConfig } from './firebaseConfig.js';
import { COLLECTIONS, ROLES, BOOTSTRAPPED_ADMIN_EMAILS, isAdminRole } from './collections.js';
import { handleFirestoreError, OperationType, writeAuditLog } from './firestore.js';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function loginWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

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

export async function linkPasswordToCurrentAccount(newPassword) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No signed-in user with email found.');
  }
  const credential = EmailAuthProvider.credential(user.email, newPassword);
  await linkWithCredential(user, credential);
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
        contactEmail: 'psychotherapy@hospital.org',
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

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (isAdminRole(data.role)) {
        if (emailLower && data.email !== emailLower) {
          await setDoc(userRef, { ...data, email: emailLower, updatedAt: serverTimestamp() });
          await setDoc(doc(db, COLLECTIONS.ADMINS, firebaseUser.uid), {
            uid: firebaseUser.uid,
            email: emailLower,
            grantedBy: 'self_email_update',
            createdAt: serverTimestamp(),
          });
          data.email = emailLower;
        }
        await ensureDefaultSettings(firebaseUser.uid);
      }
      return { id: existingSnap.id, ...data };
    }

    const isBootstrap = BOOTSTRAPPED_ADMIN_EMAILS.includes(emailLower);

    let assignedRole = ROLES.PENDING;
    let isActive = false;
    let staffId = '';

    if (isBootstrap) {
      assignedRole = ROLES.SUPER_ADMIN;
      isActive = true;
      const adminRef = doc(db, COLLECTIONS.ADMINS, firebaseUser.uid);
      await setDoc(adminRef, {
        uid: firebaseUser.uid,
        email: emailLower,
        grantedBy: 'system_bootstrap',
        createdAt: serverTimestamp(),
      });
    } else if (emailLower) {
      try {
        const inviteSnap = await getDoc(doc(db, COLLECTIONS.STAFF_INVITES, emailLower));
        if (inviteSnap.exists()) {
          const invite = inviteSnap.data();
          assignedRole = invite.role || ROLES.PENDING;
          isActive = Boolean(invite.isActive);
          staffId = invite.staffId || '';
        }
      } catch {
        // No invite exists or inaccessible; remains Pending
      }
    }

    const newProfile = {
      uid: firebaseUser.uid,
      email: emailLower,
      displayName: firebaseUser.displayName || emailLower.split('@')[0] || 'Hospital User',
      role: assignedRole,
      isActive,
      staffId,
      photoURL: firebaseUser.photoURL || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);

    if (isBootstrap) {
      await ensureDefaultSettings(firebaseUser.uid);
    }

    const createdSnap = await getDoc(userRef);
    return { id: createdSnap.id, ...createdSnap.data() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
