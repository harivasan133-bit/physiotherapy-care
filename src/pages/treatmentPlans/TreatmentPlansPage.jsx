import { useEffect, useState } from 'react';
import { FileSpreadsheet, Plus, Download } from 'lucide-react';
import {
  createTreatmentPlan,
  getTreatmentPlans,
  updateTreatmentPlan,
} from '../../services/treatmentPlanService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { exportTreatmentPlanPDF } from '../../utils/pdfGenerator.js';
import { isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const PLAN_STATUSES = ['Not Started', 'In Progress', 'Under Review', 'Completed', 'Discontinued'];

export default function TreatmentPlansPage({ userProfile, departmentSettings, onOpenPatient }) {
  const { addToast } = useToast();
  const [plans, setPlans] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [saving, setSaving] = useState(false);

  const canModify = isAdminRole(userProfile?.role) || isClinicalRole(userProfile?.role);

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    startDate: todayISODate(),
    reviewDate: '',
    patientConcerns: '',
    shortTermGoals: '',
    longTermGoals: '',
    objectives: '',
    therapyMethods: 'Cognitive Behavioral Therapy (CBT)',
    interventions: '',
    sessionFrequency: 'Weekly',
    progressNotes: '',
    reviewNoteToAdd: '',
    status: 'In Progress',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [plList, pList, sList] = await Promise.all([
        getTreatmentPlans(userProfile),
        getPatients(),
        getStaffDirectory(),
      ]);
      setPlans(plList);
      setPatients(pList.filter((p) => p.status === 'Active'));
      setTherapists(sList.filter((s) => s.isClinical && s.accountStatus === 'Active'));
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
    setEditingPlan(null);
    setForm({
      patientId: patients[0]?.patientId || '',
      therapistId: therapists.find((t) => t.uid === userProfile?.uid)?.staffId || therapists[0]?.staffId || '',
      startDate: todayISODate(),
      reviewDate: '',
      patientConcerns: '',
      shortTermGoals: '',
      longTermGoals: '',
      objectives: '',
      therapyMethods: 'Cognitive Behavioral Therapy (CBT)',
      interventions: '',
      sessionFrequency: 'Weekly',
      progressNotes: '',
      reviewNoteToAdd: '',
      status: 'In Progress',
    });
    setModalOpen(true);
  };

  const openEdit = (plan) => {
    setEditingPlan(plan);
    setForm({
      patientId: plan.patientId,
      therapistId: plan.therapistId,
      startDate: plan.startDate,
      reviewDate: plan.reviewDate || '',
      patientConcerns: plan.patientConcerns || '',
      shortTermGoals: plan.shortTermGoals || '',
      longTermGoals: plan.longTermGoals || '',
      objectives: plan.objectives || '',
      therapyMethods: plan.therapyMethods || '',
      interventions: plan.interventions || '',
      sessionFrequency: plan.sessionFrequency || 'Weekly',
      progressNotes: plan.progressNotes || '',
      reviewNoteToAdd: '',
      status: plan.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.patientId || !form.startDate) {
      addToast('Patient and start date are required.', 'error');
      return;
    }
    const pObj = patients.find((p) => p.patientId === form.patientId);
    const tObj = therapists.find((t) => t.staffId === form.therapistId);

    setSaving(true);
    try {
      if (editingPlan) {
        const nextHistory = Array.isArray(editingPlan.reviewHistory) ? [...editingPlan.reviewHistory] : [];
        if (form.reviewNoteToAdd.trim()) {
          nextHistory.push({
            date: todayISODate(),
            reviewer: userProfile?.displayName || userProfile?.email,
            comment: form.reviewNoteToAdd.trim(),
          });
        }
        await updateTreatmentPlan(
          editingPlan.planId,
          {
            reviewDate: form.reviewDate,
            patientConcerns: form.patientConcerns,
            shortTermGoals: form.shortTermGoals,
            longTermGoals: form.longTermGoals,
            objectives: form.objectives,
            therapyMethods: form.therapyMethods,
            interventions: form.interventions,
            sessionFrequency: form.sessionFrequency,
            progressNotes: form.progressNotes,
            reviewHistory: nextHistory,
            status: form.status,
          },
          userProfile
        );
        addToast('Treatment plan updated.');
      } else {
        await createTreatmentPlan(
          {
            ...form,
            patientName: pObj?.fullName || form.patientId,
            therapistId: tObj?.staffId || userProfile?.staffId || userProfile?.uid,
            therapistUid: tObj?.uid || userProfile?.uid,
            therapistName: tObj?.fullName || userProfile?.displayName,
          },
          userProfile
        );
        addToast('Treatment plan created.');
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
    { key: 'planId', label: 'Plan ID', mono: true },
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
    { key: 'therapistName', label: 'Clinician' },
    { key: 'therapyMethods', label: 'Modality' },
    {
      key: 'startDate',
      label: 'Start / Review',
      render: (row) => (
        <span className="text-xs text-slate-600">
          {formatDisplayDate(row.startDate)} · Rev: {formatDisplayDate(row.reviewDate)}
        </span>
      ),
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
          {canModify && (
            <button
              type="button"
              onClick={() => openEdit(row)}
              className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
            >
              Manage
            </button>
          )}
          <button
            type="button"
            onClick={() => exportTreatmentPlanPDF(row, userProfile, departmentSettings)}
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
          <h2 className="font-display text-lg font-bold text-slate-900">Treatment Plan Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Define short-term and long-term therapeutic goals, modalities, progress reviews, and clinical interventions.
          </p>
        </div>

        {canModify && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Create Treatment Plan</span>
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={plans}
        loading={loading}
        searchPlaceholder="Search plan ID, patient, therapist, or modality..."
        searchKeys={['planId', 'patientId', 'patientName', 'therapistName', 'therapyMethods']}
        filterKey="status"
        filterOptions={PLAN_STATUSES.map((s) => ({ value: s, label: s }))}
        emptyTitle="No treatment plans created"
        emptyDescription="Create a structured treatment plan authored by a qualified clinician."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlan ? `Treatment Plan ${editingPlan.planId}` : 'New Clinical Treatment Plan'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                disabled={Boolean(editingPlan)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Therapist</label>
              <select
                disabled={Boolean(editingPlan)}
                value={form.therapistId}
                onChange={(e) => setForm({ ...form, therapistId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
              >
                {therapists.map((t) => (
                  <option key={t.staffId} value={t.staffId}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expected Review Date</label>
              <input
                type="date"
                value={form.reviewDate}
                onChange={(e) => setForm({ ...form, reviewDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Therapy Modality / Methods</label>
              <input
                type="text"
                value={form.therapyMethods}
                onChange={(e) => setForm({ ...form, therapyMethods: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Frequency</label>
                <input
                  type="text"
                  value={form.sessionFrequency}
                  onChange={(e) => setForm({ ...form, sessionFrequency: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {PLAN_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Presenting Patient Concerns</label>
            <textarea
              rows={2}
              value={form.patientConcerns}
              onChange={(e) => setForm({ ...form, patientConcerns: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Short-Term Goals</label>
              <textarea
                rows={3}
                value={form.shortTermGoals}
                onChange={(e) => setForm({ ...form, shortTermGoals: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Long-Term Goals</label>
              <textarea
                rows={3}
                value={form.longTermGoals}
                onChange={(e) => setForm({ ...form, longTermGoals: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Objectives & Planned Interventions</label>
            <textarea
              rows={2}
              value={form.interventions}
              onChange={(e) => setForm({ ...form, interventions: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Progress Notes</label>
            <textarea
              rows={2}
              value={form.progressNotes}
              onChange={(e) => setForm({ ...form, progressNotes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {editingPlan && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <label className="block text-xs font-semibold text-slate-800">Add Progress Review Comment</label>
              <input
                type="text"
                value={form.reviewNoteToAdd}
                onChange={(e) => setForm({ ...form, reviewNoteToAdd: e.target.value })}
                placeholder="Optional review note appended to history..."
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
              />
              {Array.isArray(editingPlan.reviewHistory) && editingPlan.reviewHistory.length > 0 && (
                <div className="text-[11px] text-slate-600 space-y-1 pt-1">
                  {editingPlan.reviewHistory.map((rh, i) => (
                    <p key={i}>
                      <strong>{rh.date}</strong> ({rh.reviewer}): {rh.comment}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Treatment Plan'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
