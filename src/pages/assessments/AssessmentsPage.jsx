import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Plus, Download, GitCompare } from 'lucide-react';
import {
  createAssessment,
  GAD7_ITEMS,
  getAssessments,
  INSTRUMENT_OPTIONS,
  PHQ9_ITEMS,
  updateAssessment,
} from '../../services/assessmentService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { exportAssessmentPDF } from '../../utils/pdfGenerator.js';
import { isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const ASSESSMENT_CATEGORIES = [
  'Initial Assessment',
  'Anxiety Assessment',
  'Depression Screening',
  'Stress Assessment',
  'Behavioural Assessment',
  'General Psychological Assessment',
  'Follow-up Assessment',
];

export default function AssessmentsPage({ userProfile, departmentSettings, onOpenPatient }) {
  const { addToast } = useToast();
  const [assessments, setAssessments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [comparePatientId, setComparePatientId] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const canModify = isAdminRole(userProfile?.role) || isClinicalRole(userProfile?.role);

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    assessmentDate: todayISODate(),
    assessmentType: 'Initial Assessment',
    instrument: 'PHQ-9',
    responses: {},
    score: '',
    interpretation: '',
    clinicalObservations: '',
    clinicalNotes: '',
    reviewDate: '',
    status: 'Draft',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [aList, pList, sList] = await Promise.all([
        getAssessments(userProfile),
        getPatients(),
        getStaffDirectory(),
      ]);
      setAssessments(aList);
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

  const currentItems = form.instrument === 'PHQ-9' ? PHQ9_ITEMS : form.instrument === 'GAD-7' ? GAD7_ITEMS : [];

  const handleResponseChange = (idx, val) => {
    const nextResp = { ...form.responses, [`q${idx + 1}`]: Number(val) };
    const total = currentItems.reduce((sum, _, i) => sum + Number(nextResp[`q${i + 1}`] || 0), 0);
    setForm((prev) => ({
      ...prev,
      responses: nextResp,
      score: String(total),
    }));
  };

  const openNew = () => {
    setEditing(null);
    setForm({
      patientId: patients[0]?.patientId || '',
      therapistId: therapists.find((t) => t.uid === userProfile?.uid)?.staffId || therapists[0]?.staffId || '',
      assessmentDate: todayISODate(),
      assessmentType: 'Initial Assessment',
      instrument: 'PHQ-9',
      responses: {},
      score: '',
      interpretation: '',
      clinicalObservations: '',
      clinicalNotes: '',
      reviewDate: '',
      status: 'Draft',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      patientId: row.patientId,
      therapistId: row.therapistId,
      assessmentDate: row.assessmentDate,
      assessmentType: row.assessmentType,
      instrument: row.instrument || 'Clinical Intake',
      responses: row.responses || {},
      score: row.score !== null && row.score !== undefined ? String(row.score) : '',
      interpretation: row.interpretation || '',
      clinicalObservations: row.clinicalObservations || '',
      clinicalNotes: row.clinicalNotes || '',
      reviewDate: row.reviewDate || '',
      status: row.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (submitStatus) => {
    if (!form.patientId || !form.assessmentType) {
      addToast('Patient and assessment type are required.', 'error');
      return;
    }
    const pObj = patients.find((p) => p.patientId === form.patientId);
    const tObj = therapists.find((t) => t.staffId === form.therapistId);

    setSaving(true);
    try {
      if (editing) {
        await updateAssessment(
          editing.assessmentId,
          {
            assessmentDate: form.assessmentDate,
            assessmentType: form.assessmentType,
            instrument: form.instrument,
            responses: form.responses,
            score: form.score !== '' ? Number(form.score) : null,
            interpretation: form.interpretation,
            clinicalObservations: form.clinicalObservations,
            clinicalNotes: form.clinicalNotes,
            reviewDate: form.reviewDate,
            status: submitStatus,
          },
          userProfile
        );
        addToast(`Assessment ${submitStatus.toLowerCase()} saved.`);
      } else {
        await createAssessment(
          {
            ...form,
            patientName: pObj?.fullName || form.patientId,
            therapistId: tObj?.staffId || userProfile?.staffId || userProfile?.uid,
            therapistUid: tObj?.uid || userProfile?.uid,
            therapistName: tObj?.fullName || userProfile?.displayName,
            status: submitStatus,
          },
          userProfile
        );
        addToast(`Assessment created (${submitStatus}).`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const comparisonList = useMemo(() => {
    if (!comparePatientId) return [];
    return assessments
      .filter((a) => a.patientId === comparePatientId)
      .sort((a, b) => (a.assessmentDate || '').localeCompare(b.assessmentDate || ''));
  }, [assessments, comparePatientId]);

  const columns = [
    { key: 'assessmentId', label: 'ID', mono: true },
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
    { key: 'assessmentType', label: 'Category' },
    { key: 'instrument', label: 'Instrument' },
    {
      key: 'score',
      label: 'Raw Score',
      align: 'right',
      render: (row) => <span className="font-mono text-xs">{row.score ?? '—'}</span>,
    },
    {
      key: 'assessmentDate',
      label: 'Date',
      render: (row) => formatDisplayDate(row.assessmentDate),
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
            onClick={() => exportAssessmentPDF(row, userProfile, departmentSettings)}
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
          <h2 className="font-display text-lg font-bold text-slate-900">Psychological Assessments</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Structured clinical intake, PHQ-9, and GAD-7 instruments. Clinical interpretation remains solely with qualified professionals.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setComparePatientId(patients[0]?.patientId || '')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg"
          >
            <GitCompare className="w-4 h-4" />
            <span>Compare History</span>
          </button>
          {canModify && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>New Assessment</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={assessments}
        loading={loading}
        searchPlaceholder="Search by assessment ID, patient, or instrument..."
        searchKeys={['assessmentId', 'patientId', 'patientName', 'assessmentType', 'instrument']}
        filterKey="status"
        filterOptions={[
          { value: 'Draft', label: 'Draft' },
          { value: 'Submitted', label: 'Submitted' },
        ]}
        emptyTitle="No psychological assessments recorded"
        emptyDescription="Qualified clinicians can conduct structured intakes, PHQ-9, or GAD-7 screenings here."
      />

      {/* Create / Edit Assessment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Assessment ${editing.assessmentId}` : 'Conduct Psychological Assessment'}
        subtitle="Scores reflect clinician-entered responses only and do not generate automated diagnoses."
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Conducting Clinician</label>
              <select
                value={form.therapistId}
                onChange={(e) => setForm({ ...form, therapistId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {therapists.map((t) => (
                  <option key={t.staffId} value={t.staffId}>
                    {t.fullName} ({t.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assessment Category</label>
              <select
                value={form.assessmentType}
                onChange={(e) => setForm({ ...form, assessmentType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ASSESSMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Instrument</label>
              <select
                value={form.instrument}
                onChange={(e) => setForm({ ...form, instrument: e.target.value, responses: {}, score: '' })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="PHQ-9">PHQ-9 (Clinician-Administered)</option>
                <option value="GAD-7">GAD-7 (Clinician-Administered)</option>
                <option value="Clinical Intake">Structured Clinical Intake</option>
                <option value="Custom">Custom Behavioural Observation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assessment Date</label>
              <input
                type="date"
                value={form.assessmentDate}
                onChange={(e) => setForm({ ...form, assessmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Review Date</label>
              <input
                type="date"
                value={form.reviewDate}
                onChange={(e) => setForm({ ...form, reviewDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {currentItems.length > 0 && (
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-900">{form.instrument} Questionnaire Items</h4>
                <span className="font-mono text-xs font-semibold text-teal-800">
                  Raw Total Score: {form.score || 0}
                </span>
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {currentItems.map((item, idx) => (
                  <div key={idx} className="bg-white p-2.5 rounded border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs text-slate-800">
                      {idx + 1}. {item}
                    </span>
                    <select
                      value={form.responses[`q${idx + 1}`] ?? ''}
                      onChange={(e) => handleResponseChange(idx, e.target.value)}
                      className="px-2 py-1 text-xs border border-slate-300 rounded bg-white shrink-0"
                    >
                      <option value="">Select...</option>
                      {INSTRUMENT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinician Score (Optional)</label>
              <input
                type="number"
                value={form.score}
                onChange={(e) => setForm({ ...form, score: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinician Interpretation</label>
              <input
                type="text"
                value={form.interpretation}
                onChange={(e) => setForm({ ...form, interpretation: e.target.value })}
                placeholder="Clinician-entered clinical impression"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Observations</label>
            <textarea
              rows={2}
              value={form.clinicalObservations}
              onChange={(e) => setForm({ ...form, clinicalObservations: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes</label>
            <textarea
              rows={2}
              value={form.clinicalNotes}
              onChange={(e) => setForm({ ...form, clinicalNotes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('Draft')}
              className="px-4 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('Submitted')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-lg"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Submit Assessment'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Compare Assessments Modal */}
      <Modal
        isOpen={Boolean(comparePatientId)}
        onClose={() => setComparePatientId('')}
        title="Compare Longitudinal Assessments"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <select
            value={comparePatientId}
            onChange={(e) => setComparePatientId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {patients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.fullName} ({p.patientId})
              </option>
            ))}
          </select>

          {comparisonList.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">No assessments recorded for this patient.</p>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {comparisonList.map((a) => (
                <div key={a.assessmentId} className="p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatDisplayDate(a.assessmentDate)} · {a.instrument} ({a.assessmentType})
                    </p>
                    <p className="text-xs text-slate-600">{a.interpretation || 'No interpretation entered'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-sm font-bold text-teal-800 block">
                      Score: {a.score ?? '—'}
                    </span>
                    <StatusText status={a.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
