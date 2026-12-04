import { useEffect, useState } from 'react';
import { HeartHandshake, Plus, Download } from 'lucide-react';
import {
  createTherapySession,
  getTherapySessions,
  updateTherapySession,
} from '../../services/therapySessionService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { getTreatmentPlans } from '../../services/treatmentPlanService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { exportTherapySessionPDF } from '../../utils/pdfGenerator.js';
import { isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const FORMAT_FIELDS = {
  SOAP: ['Subjective', 'Objective', 'Assessment', 'Plan'],
  DAP: ['Data', 'Assessment', 'Plan'],
  BIRP: ['Behavior', 'Intervention', 'Response', 'Plan'],
};

export default function TherapySessionsPage({ userProfile, departmentSettings, onOpenPatient }) {
  const { addToast } = useToast();
  const [sessions, setSessions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const canModify = isAdminRole(userProfile?.role) || isClinicalRole(userProfile?.role);

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    treatmentPlanId: '',
    sessionDate: todayISODate(),
    startTime: '10:00',
    endTime: '10:45',
    sessionType: 'Individual',
    noteFormat: 'SOAP',
    structuredNotes: {},
    interventionsUsed: '',
    patientResponse: '',
    nextSessionDate: '',
    status: 'Completed',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [sList, pList, stList, plList] = await Promise.all([
        getTherapySessions(userProfile),
        getPatients(),
        getStaffDirectory(),
        getTreatmentPlans(userProfile),
      ]);
      setSessions(sList);
      setPatients(pList.filter((p) => p.status === 'Active'));
      setTherapists(stList.filter((s) => s.isClinical && s.accountStatus === 'Active'));
      setPlans(plList);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNew = () => {
    setEditing(null);
    setForm({
      patientId: patients[0]?.patientId || '',
      therapistId: therapists.find((t) => t.uid === userProfile?.uid)?.staffId || therapists[0]?.staffId || '',
      treatmentPlanId: '',
      sessionDate: todayISODate(),
      startTime: '10:00',
      endTime: '10:45',
      sessionType: 'Individual',
      noteFormat: 'SOAP',
      structuredNotes: {},
      interventionsUsed: '',
      patientResponse: '',
      nextSessionDate: '',
      status: 'Completed',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      patientId: row.patientId,
      therapistId: row.therapistId,
      treatmentPlanId: row.treatmentPlanId || '',
      sessionDate: row.sessionDate,
      startTime: row.startTime || '10:00',
      endTime: row.endTime || '10:45',
      sessionType: row.sessionType,
      noteFormat: row.noteFormat || 'SOAP',
      structuredNotes: row.structuredNotes || {},
      interventionsUsed: row.interventionsUsed || '',
      patientResponse: row.patientResponse || '',
      nextSessionDate: row.nextSessionDate || '',
      status: row.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.patientId || !form.sessionDate) {
      addToast('Patient and session date are required.', 'error');
      return;
    }
    const pObj = patients.find((p) => p.patientId === form.patientId);
    const tObj = therapists.find((t) => t.staffId === form.therapistId);

    setSaving(true);
    try {
      if (editing) {
        await updateTherapySession(
          editing.sessionId,
          {
            treatmentPlanId: form.treatmentPlanId,
            sessionDate: form.sessionDate,
            startTime: form.startTime,
            endTime: form.endTime,
            sessionType: form.sessionType,
            noteFormat: form.noteFormat,
            structuredNotes: form.structuredNotes,
            interventionsUsed: form.interventionsUsed,
            patientResponse: form.patientResponse,
            nextSessionDate: form.nextSessionDate,
            status: form.status,
          },
          userProfile
        );
        addToast('Therapy session updated.');
      } else {
        await createTherapySession(
          {
            ...form,
            patientName: pObj?.fullName || form.patientId,
            therapistId: tObj?.staffId || userProfile?.staffId || userProfile?.uid,
            therapistUid: tObj?.uid || userProfile?.uid,
            therapistName: tObj?.fullName || userProfile?.displayName,
          },
          userProfile
        );
        addToast('Therapy session recorded.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const fieldsForFormat = FORMAT_FIELDS[form.noteFormat] || FORMAT_FIELDS.SOAP;

  const columns = [
    { key: 'sessionId', label: 'Session ID', mono: true },
    {
      key: 'patientName',
      label: 'Patient',
      render: (row) => (
        <button type="button" onClick={() => onOpenPatient(row.patientId)} className="text-left hover:text-teal-700">
          <span className="font-medium text-slate-900 block">{row.patientName}</span>
          <span className="font-mono text-xs text-slate-500">{row.patientId}</span>
        </button>
      ),
    },
    { key: 'sessionType', label: 'Type' },
    { key: 'noteFormat', label: 'Format', mono: true },
    {
      key: 'sessionDate',
      label: 'Date',
      render: (row) => `${formatDisplayDate(row.sessionDate)} · ${row.startTime || ''}`,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusText status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (row) => (
        <div className="flex items-center gap-2">
          {canModify && (row.status === 'Draft' || isAdminRole(userProfile?.role)) && (
            <button
              type="button"
              onClick={() => openEdit(row)}
              className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
            >
              Edit
            </button>
          )}
          <button
            type="button"
            onClick={() => exportTherapySessionPDF(row, userProfile, departmentSettings)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-200 hover:bg-slate-50 rounded"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Therapy Session Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Document Individual, Group, Follow-up, Online, and Assessment sessions using SOAP, DAP, or BIRP formats.
          </p>
        </div>

        {canModify && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Record Session</span>
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={sessions}
        loading={loading}
        searchPlaceholder="Search session ID, patient, or format..."
        searchKeys={['sessionId', 'patientId', 'patientName', 'sessionType', 'noteFormat']}
        filterKey="status"
        filterOptions={[
          { value: 'Draft', label: 'Draft' },
          { value: 'Completed', label: 'Completed' },
          { value: 'Cancelled', label: 'Cancelled' },
        ]}
        emptyTitle="No therapy sessions recorded"
        emptyDescription="Record clinical therapy sessions with structured SOAP, DAP, or BIRP notes."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Session ${editing.sessionId}` : 'Record Therapy Session'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                disabled={Boolean(editing)}
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Linked Treatment Plan</label>
              <select
                value={form.treatmentPlanId}
                onChange={(e) => setForm({ ...form, treatmentPlanId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">None / Standalone Session</option>
                {plans
                  .filter((pl) => !form.patientId || pl.patientId === form.patientId)
                  .map((pl) => (
                    <option key={pl.planId} value={pl.planId}>
                      {pl.planId} ({pl.therapyMethods})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Type</label>
              <select
                value={form.sessionType}
                onChange={(e) => setForm({ ...form, sessionType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {['Individual', 'Group', 'Follow-up', 'Online', 'Assessment'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Documentation Format</label>
              <select
                value={form.noteFormat}
                onChange={(e) => setForm({ ...form, noteFormat: e.target.value, structuredNotes: {} })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="SOAP">SOAP (Subjective, Objective, Assessment, Plan)</option>
                <option value="DAP">DAP (Data, Assessment, Plan)</option>
                <option value="BIRP">BIRP (Behavior, Intervention, Response, Plan)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Date *</label>
              <input
                type="date"
                required
                value={form.sessionDate}
                onChange={(e) => setForm({ ...form, sessionDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start</label>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End</label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <h4 className="text-xs font-semibold text-slate-900">{form.noteFormat} Structured Notes</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fieldsForFormat.map((field) => {
                const key = field.toLowerCase();
                return (
                  <div key={key}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">{field}</label>
                    <textarea
                      rows={2}
                      value={form.structuredNotes[key] || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          structuredNotes: { ...form.structuredNotes, [key]: e.target.value },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Interventions Used</label>
              <input
                type="text"
                value={form.interventionsUsed}
                onChange={(e) => setForm({ ...form, interventionsUsed: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient Response</label>
              <input
                type="text"
                value={form.patientResponse}
                onChange={(e) => setForm({ ...form, patientResponse: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Next Session Date</label>
              <input
                type="date"
                value={form.nextSessionDate}
                onChange={(e) => setForm({ ...form, nextSessionDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Draft">Draft</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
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
              <HeartHandshake className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Session'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
