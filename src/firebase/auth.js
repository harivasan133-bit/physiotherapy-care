import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebaseConfig.js';
import { COLLECTIONS, ROLES, BOOTSTRAPPED_ADMIN_EMAILS } from './collections.js';
import { handleFirestoreError, OperationType } from './firestore.js';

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

export async function resendVerificationEmail() {
  if (!auth.currentUser) {
    throw new Error('No signed-in user found.');
  }
  await sendEmailVerification(auth.currentUser);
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
  if (!firebaseUser.emailVerified) {
    return {
      uid: firebaseUser.uid,
      email: (firebaseUser.email || '').toLowerCase(),
      displayName: firebaseUser.displayName || (firebaseUser.email || '').split('@')[0] || 'Hospital User',
      role: ROLES.PENDING,
      isActive: false,
      emailVerified: false,
    };
  }

  const userRef = doc(db, COLLECTIONS.USERS, firebaseUser.uid);
  const path = `${COLLECTIONS.USERS}/${firebaseUser.uid}`;

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (data.role === ROLES.SUPER_ADMIN || data.role === ROLES.DEPARTMENT_ADMIN) {
        await ensureDefaultSettings(firebaseUser.uid);
      }
      return { id: existingSnap.id, ...data, emailVerified: true };
    }

    const emailLower = (firebaseUser.email || '').toLowerCase();
    const isBootstrap = BOOTSTRAPPED_ADMIN_EMAILS.includes(emailLower) && firebaseUser.emailVerified;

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
