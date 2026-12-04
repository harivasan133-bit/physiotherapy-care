import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { getStaffDirectory, getUserAccounts, updateUserRoleAndStatus } from '../../services/staffService.js';
import { ALL_STAFF_ROLES, ROLES } from '../../firebase/collections.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDateTime } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function UserAccessPage({ userProfile }) {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState(null);
  const [role, setRole] = useState(ROLES.RECEPTIONIST);
  const [isActive, setIsActive] = useState(true);
  const [staffId, setStaffId] = useState('');
  const [saving, setSaving] = useState(false);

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
        <button
          type="button"
          onClick={() => openManage(row)}
          className="px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded"
        >
          Manage Role
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">User Access & Security Control</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Approve pending logins, assign hospital roles, link staff directory IDs, and activate or deactivate user accounts.
        </p>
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
            <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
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
    </div>
  );
}
