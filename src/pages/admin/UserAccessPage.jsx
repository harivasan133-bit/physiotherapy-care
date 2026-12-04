import { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, KeyRound, Mail } from 'lucide-react';
import { getStaffDirectory, getUserAccounts, updateUserRoleAndStatus } from '../../services/staffService.js';
import { adminCreateUserAccount, resetPassword } from '../../firebase/auth.js';
import { ALL_STAFF_ROLES, ROLES } from '../../firebase/collections.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDateTime } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function UserAccessPage({ userProfile, onOpenProfileModal }) {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);

  const [editTarget, setEditTarget] = useState(null);
  const [role, setRole] = useState(ROLES.RECEPTIONIST);
  const [isActive, setIsActive] = useState(true);
  const [staffId, setStaffId] = useState('');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    displayName: '',
    email: '',
    password: '',
    role: ROLES.RECEPTIONIST,
    staffId: '',
    isActive: true,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [uList, sList] = await Promise.all([getUserAccounts(), getStaffDirectory()]);
      setUsers(uList);
      setStaff(sList);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openManage = (u) => {
    setEditTarget(u);
    setRole(u.role === ROLES.PENDING ? ROLES.RECEPTIONIST : u.role);
    setIsActive(Boolean(u.isActive));
    setStaffId(u.staffId || '');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await updateUserRoleAndStatus(editTarget, role, isActive, staffId, userProfile);
      addToast(`Updated permissions for ${editTarget.email}`);
      setEditTarget(null);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    if (!createForm.email.trim() || createForm.password.length < 8) {
      addToast('Enter a valid email and a password of at least 8 characters.', 'error');
      return;
    }
    setCreating(true);
    try {
      await adminCreateUserAccount(createForm, userProfile);
      addToast(`Account created for ${createForm.email.trim().toLowerCase()} (ready for immediate sign-in).`);
      setCreateOpen(false);
      setCreateForm({
        displayName: '',
        email: '',
        password: '',
        role: ROLES.RECEPTIONIST,
        staffId: '',
        isActive: true,
      });
      await loadData();
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        addToast(
          'Enable Email/Password sign-in in Firebase Console > Authentication > Sign-in method to create email/password users.',
          'error'
        );
      } else if (code === 'auth/email-already-in-use') {
        addToast('That email already has a Firebase Auth account.', 'error');
      } else {
        addToast(extractUserErrorMessage(err), 'error');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSendReset = async (email) => {
    if (!email) return;
    try {
      await resetPassword(email);
      addToast(`Password reset email sent to ${email}.`);
    } catch (err) {
      addToast(err?.message || 'Unable to send password reset email.', 'error');
    }
  };

  const columns = [
    {
      key: 'displayName',
      label: 'User',
      render: (row) => (
        <div>
          <span className="font-medium text-slate-900 block">{row.displayName}</span>
          <span className="text-xs text-slate-500">{row.email}</span>
        </div>
      ),
    },
    { key: 'role', label: 'Assigned Role' },
    {
      key: 'staffId',
      label: 'Linked Staff ID',
      mono: true,
      render: (row) => row.staffId || 'Unlinked',
    },
    {
      key: 'isActive',
      label: 'Account Status',
      render: (row) => <StatusText status={row.isActive ? 'Active' : 'Inactive'} />,
    },
    {
      key: 'updatedAt',
      label: 'Updated',
      render: (row) => formatDateTime(row.updatedAt),
    },
    {
      key: 'actions',
      label: 'Access Control',
      sortable: false,
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openManage(row)}
            className="px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded whitespace-nowrap"
          >
            Manage Role
          </button>
          <button
            type="button"
            onClick={() => handleSendReset(row.email)}
            title="Send Firebase Password Reset Email"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 hover:bg-slate-50 text-slate-700 rounded whitespace-nowrap"
          >
            <Mail className="w-3 h-3" />
            <span>Reset Password</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">User Access & Security Control</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your own Admin credentials, create user logins, assign hospital roles, and trigger password resets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenProfileModal && (
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change My Email & Password</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg"
          >
            <UserPlus className="w-4 h-4" />
            <span>Create User Login</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={users}
        loading={loading}
        searchPlaceholder="Search user name, email, or role..."
        searchKeys={['displayName', 'email', 'role', 'staffId']}
        emptyTitle="No user accounts found"
        emptyDescription="Authenticated users will appear here for role assignment."
      />

      {/* Manage Existing User Role & Activation */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Manage User Access: ${editTarget?.displayName || ''}`}
        subtitle={editTarget?.email}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {[...ALL_STAFF_ROLES, ROLES.PENDING].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Link Staff Directory Profile</label>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">None</option>
              {staff.map((s) => (
                <option key={s.staffId} value={s.staffId}>
                  {s.fullName} ({s.staffId} · {s.role})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Account Active (Permitted to access department modules)</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Updating...' : 'Save Permissions'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Create New Email & Password User Account */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Staff / Admin Login Account"
        subtitle="Creates an Email & Password account in Firebase Auth without signing you out."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={createForm.displayName}
              onChange={(e) => setCreateForm({ ...createForm, displayName: e.target.value })}
              placeholder="Dr. Kavya Nair"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Login Email *</label>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="physiotherapy@gamil.com"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8 chars) *</label>
            <input
              type="password"
              required
              minLength={8}
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Role *</label>
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {ALL_STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Link Staff Directory Profile</label>
            <select
              value={createForm.staffId}
              onChange={(e) => setCreateForm({ ...createForm, staffId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">None</option>
              {staff.map((s) => (
                <option key={s.staffId} value={s.staffId}>
                  {s.fullName} ({s.staffId} · {s.role})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={createForm.isActive}
              onChange={(e) => setCreateForm({ ...createForm, isActive: e.target.checked })}
            />
            <span>Activate account immediately (no email verification required)</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>{creating ? 'Creating...' : 'Create Account'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
