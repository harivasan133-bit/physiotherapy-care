import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS, isAdminRole, isClinicalRole } from '../firebase/collections.js';
import {
  getNextSequenceId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';

export async function getStaffDirectory() {
  try {
    const q = query(collection(db, COLLECTIONS.STAFF), orderBy('fullName', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.STAFF);
    return [];
  }
}

export async function createStaffMember(formData, actor) {
  const staffId = await getNextSequenceId('staff', 'STF', 3);
  const path = `${COLLECTIONS.STAFF}/${staffId}`;
  const emailLower = String(formData.email || '').trim().toLowerCase();
  const isClinical = isClinicalRole(formData.role) || Boolean(formData.isClinical);

  try {
    const staffPayload = {
      staffId,
      uid: formData.uid || '',
      fullName: String(formData.fullName || '').trim(),
      designation: String(formData.designation || '').trim(),
      department: String(formData.department || 'Psychotherapy').trim(),
      qualification: String(formData.qualification || '').trim(),
      specialisation: String(formData.specialisation || '').trim(),
      phone: String(formData.phone || '').trim(),
      email: emailLower,
      joiningDate: formData.joiningDate || '',
      workingHours: String(formData.workingHours || '09:00 AM - 05:00 PM').trim(),
      role: formData.role,
      isClinical,
      permissions: Array.isArray(formData.permissions) ? formData.permissions : [],
      accountStatus: formData.accountStatus || 'Active',
      leaveDates: Array.isArray(formData.leaveDates) ? formData.leaveDates : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.STAFF, staffId), staffPayload);

    // Pre-authorize staff email so on first Staff Sign-In they receive their Admin-assigned role
    await setDoc(doc(db, COLLECTIONS.STAFF_INVITES, emailLower), {
      email: emailLower,
      staffId,
      role: formData.role,
      isActive: staffPayload.accountStatus === 'Active',
      grantedBy: auth.currentUser?.uid,
      createdAt: serverTimestamp(),
    });

    await writeAuditLog({
      actor,
      action: 'STAFF_CREATED',
      resourceType: 'staff',
      resourceId: staffId,
      details: `Added staff ${staffPayload.fullName} (${staffPayload.role})`,
    });

    return staffPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffMember(staffId, updates, actor) {
  const path = `${COLLECTIONS.STAFF}/${staffId}`;
  try {
    const payload = { ...updates, updatedAt: serverTimestamp() };
    await updateDoc(doc(db, COLLECTIONS.STAFF, staffId), payload);

    if (updates.email) {
      const emailLower = String(updates.email).trim().toLowerCase();
      await setDoc(doc(db, COLLECTIONS.STAFF_INVITES, emailLower), {
        email: emailLower,
        staffId,
        role: updates.role,
        isActive: updates.accountStatus === 'Active',
        grantedBy: auth.currentUser?.uid,
        createdAt: serverTimestamp(),
      });
    }

    await writeAuditLog({
      actor,
      action: 'STAFF_UPDATED',
      resourceType: 'staff',
      resourceId: staffId,
      details: `Updated staff ${staffId}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getUserAccounts() {
  try {
    const q = query(collection(db, COLLECTIONS.USERS), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.USERS);
    return [];
  }
}

export async function updateUserRoleAndStatus(targetUser, newRole, isActive, staffId, actor) {
  const path = `${COLLECTIONS.USERS}/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, targetUser.uid), {
      role: newRole,
      isActive: Boolean(isActive),
      staffId: staffId ?? targetUser.staffId ?? '',
      updatedAt: serverTimestamp(),
    });

    if (isAdminRole(newRole) && isActive) {
      await setDoc(doc(db, COLLECTIONS.ADMINS, targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        grantedBy: auth.currentUser?.uid,
        createdAt: serverTimestamp(),
      });
    } else {
      try {
        await deleteDoc(doc(db, COLLECTIONS.ADMINS, targetUser.uid));
      } catch {
        // Admin doc may not exist
      }
    }

    await writeAuditLog({
      actor,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'users',
      resourceId: targetUser.uid,
      details: `Changed ${targetUser.email} role to ${newRole} (active: ${isActive})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
