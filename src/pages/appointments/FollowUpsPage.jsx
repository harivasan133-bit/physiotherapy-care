import { useEffect, useState } from 'react';
import { CalendarCheck, Plus } from 'lucide-react';
import { createFollowUp, getFollowUps, updateFollowUp } from '../../services/appointmentService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function FollowUpsPage({ userProfile, onOpenPatient }) {
  const { addToast } = useToast();
  const [followUps, setFollowUps] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    followUpDate: todayISODate(),
    status: 'Pending',
    remarks: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [fu, pts, staff] = await Promise.all([
        getFollowUps(),
        getPatients(),
        getStaffDirectory(),
      ]);
      setFollowUps(fu);
      setPatients(pts.filter((p) => p.status === 'Active'));
      setTherapists(staff.filter((s) => s.isClinical && s.accountStatus === 'Active'));
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.patientId || !form.therapistId || !form.followUpDate) {
      addToast('Patient, therapist, and follow-up date are required.', 'error');
      return;
    }
    const pObj = patients.find((p) => p.patientId === form.patientId);
    const tObj = therapists.find((t) => t.staffId === form.therapistId);
    setSaving(true);
    try {
      await createFollowUp(
        {
          ...form,
          patientName: pObj?.fullName || form.patientId,
          therapistUid: tObj?.uid || '',
          therapistName: tObj?.fullName || form.therapistId,
        },
        userProfile
      );
      addToast('Follow-up scheduled.');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'followUpDate',
      label: 'Follow-up Date',
      render: (row) => formatDisplayDate(row.followUpDate),
    },
    {
      key: 'patientName',
      label: 'Patient',
      render: (row) => (
        <button
          type="button"
          onClick={() => onOpenPatient(row.patientId)}
          className="text-left hover:text-teal-700"
        >
          <span className="font-medium text-slate-900 block">{row.patientName}</span>
          <span className="font-mono text-xs text-slate-500">{row.patientId}</span>
        </button>
      ),
    },
    { key: 'therapistName', label: 'Assigned Therapist' },
    {
      key: 'remarks',
      label: 'Remarks',
      render: (row) => <span className="text-xs text-slate-600 max-w-xs truncate block">{row.remarks || '—'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusText status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Update Status',
      sortable: false,
      render: (row) => (
        <select
          value={row.status}
          onChange={async (e) => {
            try {
              await updateFollowUp(row.followUpId, { status: e.target.value });
              addToast('Follow-up status updated.');
              loadData();
            } catch (err) {
              addToast(extractUserErrorMessage(err), 'error');
            }
          }}
          className="px-2.5 py-1 text-xs border border-slate-200 rounded bg-slate-50"
        >
          <option value="Pending">Pending</option>
          <option value="Completed">Completed</option>
          <option value="Missed">Missed</option>
          <option value="Rescheduled">Rescheduled</option>
        </select>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Follow-up Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track scheduled post-consultation follow-ups, missed recalls, and therapist reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setForm({
              patientId: patients[0]?.patientId || '',
              therapistId: therapists[0]?.staffId || '',
              followUpDate: todayISODate(),
              status: 'Pending',
              remarks: '',
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Follow-up</span>
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={followUps}
        loading={loading}
        searchPlaceholder="Search patient or therapist..."
        searchKeys={['patientId', 'patientName', 'therapistName', 'remarks']}
        filterKey="status"
        filterOptions={[
          { value: 'Pending', label: 'Pending' },
          { value: 'Completed', label: 'Completed' },
          { value: 'Missed', label: 'Missed' },
          { value: 'Rescheduled', label: 'Rescheduled' },
        ]}
        emptyTitle="No follow-ups recorded"
        emptyDescription="Schedule follow-ups after therapy sessions to maintain continuity of care."
      />

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Patient Follow-up">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.fullName} ({p.patientId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Therapist *</label>
              <select
                required
                value={form.therapistId}
                onChange={(e) => setForm({ ...form, therapistId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select therapist...</option>
                {therapists.map((t) => (
                  <option key={t.staffId} value={t.staffId}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Follow-up Date *</label>
              <input
                type="date"
                required
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Initial Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Pending">Pending</option>
                <option value="Rescheduled">Rescheduled</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <textarea
              rows={3}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Follow-up'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
