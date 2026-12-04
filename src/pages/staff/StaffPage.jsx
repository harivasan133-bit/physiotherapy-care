import { useEffect, useMemo, useState } from 'react';
import { UserPlus, Edit3 } from 'lucide-react';
import { createStaffMember, getStaffDirectory, updateStaffMember } from '../../services/staffService.js';
import { getAppointments } from '../../services/appointmentService.js';
import { ALL_STAFF_ROLES, isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { todayISODate } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function StaffPage({ userProfile, portalMode = 'admin' }) {
  const { addToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [directoryTab, setDirectoryTab] = useState(portalMode === 'staff' ? 'therapists' : 'all'); // 'all' | 'therapists'
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [saving, setSaving] = useState(false);

  const defaultForm = {
    fullName: '',
    designation: 'Clinical Psychologist',
    department: 'Psychotherapy',
    qualification: '',
    specialisation: '',
    phone: '',
    email: '',
    joiningDate: todayISODate(),
    workingHours: '09:00 AM - 05:00 PM',
    role: 'Clinical Psychologist',
    accountStatus: 'Active',
    leaveDatesText: '',
  };
  const [form, setForm] = useState(defaultForm);

  const isAdmin = isAdminRole(userProfile?.role) && portalMode === 'admin';

  const loadData = async () => {
    setLoading(true);
    try {
      const [sList, aList] = await Promise.all([getStaffDirectory(), getAppointments()]);
      setStaff(sList);
      setAppointments(aList);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const workloadByStaff = useMemo(() => {
    const counts = {};
    appointments.forEach((a) => {
      if (a.therapistId) {
        counts[a.therapistId] = (counts[a.therapistId] || 0) + 1;
      }
    });
    return counts;
  }, [appointments]);

  const displayedStaff = useMemo(() => {
    if (directoryTab === 'therapists') {
      return staff.filter((s) => s.isClinical);
    }
    return staff;
  }, [staff, directoryTab]);

  const openAdd = () => {
    setEditingStaff(null);
    setForm(defaultForm);
    setModalOpen(true);
  };

  const openEdit = (member) => {
    setEditingStaff(member);
    setForm({
      fullName: member.fullName || '',
      designation: member.designation || '',
      department: member.department || 'Psychotherapy',
      qualification: member.qualification || '',
      specialisation: member.specialisation || '',
      phone: member.phone || '',
      email: member.email || '',
      joiningDate: member.joiningDate || todayISODate(),
      workingHours: member.workingHours || '09:00 AM - 05:00 PM',
      role: member.role,
      accountStatus: member.accountStatus || 'Active',
      leaveDatesText: Array.isArray(member.leaveDates) ? member.leaveDates.join(', ') : '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.email.trim() || !form.designation.trim()) {
      addToast('Full name, email, and designation are required.', 'error');
      return;
    }

    const leaveDates = form.leaveDatesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editingStaff) {
        await updateStaffMember(
          editingStaff.staffId,
          {
            fullName: form.fullName.trim(),
            designation: form.designation.trim(),
            department: form.department.trim(),
            qualification: form.qualification.trim(),
            specialisation: form.specialisation.trim(),
            phone: form.phone.trim(),
            email: form.email.trim().toLowerCase(),
            joiningDate: form.joiningDate,
            workingHours: form.workingHours.trim(),
            role: form.role,
            isClinical: isClinicalRole(form.role),
            accountStatus: form.accountStatus,
            leaveDates,
          },
          userProfile
        );
        addToast(`Updated ${form.fullName}`);
      } else {
        await createStaffMember(
          {
            ...form,
            leaveDates,
          },
          userProfile
        );
        addToast(`Staff member added & email invite authorized for ${form.email}`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'staffId', label: 'Staff ID', mono: true },
    {
      key: 'fullName',
      label: 'Name & Designation',
      render: (row) => (
        <div>
          <span className="font-medium text-slate-900 block">{row.fullName}</span>
          <span className="text-xs text-slate-500">
            {row.designation} {row.qualification ? `· ${row.qualification}` : ''}
          </span>
        </div>
      ),
    },
    { key: 'role', label: 'System Role' },
    {
      key: 'specialisation',
      label: 'Specialisation',
      render: (row) => row.specialisation || 'General',
    },
    {
      key: 'workingHours',
      label: 'Schedule',
      render: (row) => <span className="text-xs text-slate-600">{row.workingHours || '—'}</span>,
    },
    {
      key: 'workload',
      label: 'Appointments',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs text-slate-800">{workloadByStaff[row.staffId] || 0}</span>
      ),
    },
    {
      key: 'accountStatus',
      label: 'Status',
      render: (row) => <StatusText status={row.accountStatus} />,
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            label: 'Manage',
            sortable: false,
            render: (row) => (
              <button
                type="button"
                onClick={() => openEdit(row)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {portalMode === 'admin' ? 'Staff Management Console' : 'Therapist & Department Directory'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {portalMode === 'admin'
              ? 'Add or edit hospital staff, assign system roles, manage schedules & leave dates, and authorize email invitations.'
              : 'View active therapists, clinical specialisations, working schedules, and department availability.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setDirectoryTab('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            directoryTab === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Department Staff ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setDirectoryTab('therapists')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            directoryTab === 'therapists' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Therapist Directory ({staff.filter((s) => s.isClinical).length})
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={displayedStaff}
        loading={loading}
        searchPlaceholder="Search staff by name, role, specialisation, or email..."
        searchKeys={['staffId', 'fullName', 'designation', 'role', 'specialisation', 'email']}
        filterKey="accountStatus"
        filterOptions={[
          { value: 'Active', label: 'Active' },
          { value: 'On Leave', label: 'On Leave' },
          { value: 'Inactive', label: 'Inactive' },
        ]}
        emptyTitle="No staff records yet"
        emptyDescription="Department Admins can add therapists, receptionists, and billing staff to authorize their access."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStaff ? `Edit Staff: ${editingStaff.fullName}` : 'Add Department Staff Member'}
        subtitle="Adding a staff email authorizes that account to receive its assigned role on first login."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Dr. Anjali Menon"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="physiotherapy@gamil.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">System Role *</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Senior Clinical Psychologist"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Qualification</label>
              <input
                type="text"
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="M.Phil Clinical Psychology, Ph.D."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Specialisation</label>
              <input
                type="text"
                value={form.specialisation}
                onChange={(e) => setForm({ ...form, specialisation: e.target.value })}
                placeholder="CBT, Trauma-Informed Care, Child & Adolescent"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Working Hours</label>
              <input
                type="text"
                value={form.workingHours}
                onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Joining Date</label>
              <input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Account Status</label>
              <select
                value={form.accountStatus}
                onChange={(e) => setForm({ ...form, accountStatus: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Scheduled Leave Dates (comma-separated YYYY-MM-DD)
              </label>
              <input
                type="text"
                value={form.leaveDatesText}
                onChange={(e) => setForm({ ...form, leaveDatesText: e.target.value })}
                placeholder="2026-12-24, 2026-12-25"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingStaff ? 'Update Staff' : 'Save & Authorize'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
