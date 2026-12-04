import { useEffect, useState } from 'react';
import { FileText, Plus, Download, Lock } from 'lucide-react';
import {
  createClinicalNote,
  getClinicalNotes,
  updateClinicalNote,
} from '../../services/therapySessionService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDateTime } from '../../utils/formatters.js';
import { exportClinicalNotePDF } from '../../utils/pdfGenerator.js';
import { isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const NOTE_TYPES = [
  'Progress Note',
  'Session Note',
  'Observation',
  'Review Note',
  'Discharge Summary',
];

export default function ClinicalNotesPage({ userProfile, departmentSettings, onOpenPatient }) {
  const { addToast } = useToast();
  const [notes, setNotes] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [amendmentReason, setAmendmentReason] = useState('');
  const [saving, setSaving] = useState(false);

  const canModify = isAdminRole(userProfile?.role) || isClinicalRole(userProfile?.role);

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    noteType: 'Progress Note',
    title: '',
    content: '',
    status: 'Draft',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [nList, pList, sList] = await Promise.all([
        getClinicalNotes(userProfile),
        getPatients(),
        getStaffDirectory(),
      ]);
      setNotes(nList);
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
    setEditingNote(null);
    setAmendmentReason('');
    setForm({
      patientId: patients[0]?.patientId || '',
      therapistId: therapists.find((t) => t.uid === userProfile?.uid)?.staffId || therapists[0]?.staffId || '',
      noteType: 'Progress Note',
      title: '',
      content: '',
      status: 'Draft',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditingNote(row);
    setAmendmentReason('');
    setForm({
      patientId: row.patientId,
      therapistId: row.therapistId || '',
      noteType: row.noteType,
      title: row.title,
      content: row.content,
      status: row.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (targetStatus) => {
    if (!form.patientId || !form.title.trim() || !form.content.trim()) {
      addToast('Patient, title, and clinical content are required.', 'error');
      return;
    }

    if (editingNote?.status === 'Finalized' && !amendmentReason.trim()) {
      addToast('A formal amendment reason is required to amend a finalized clinical record.', 'error');
      return;
    }

    const pObj = patients.find((p) => p.patientId === form.patientId);
    const tObj = therapists.find((t) => t.staffId === form.therapistId);

    setSaving(true);
    try {
      if (editingNote) {
        await updateClinicalNote(
          editingNote,
          {
            noteType: form.noteType,
            title: form.title.trim(),
            content: form.content.trim(),
            status: editingNote.status === 'Finalized' ? 'Finalized' : targetStatus,
          },
          amendmentReason,
          userProfile
        );
        addToast(
          editingNote.status === 'Finalized'
            ? 'Clinical record formally amended with preserved audit trail.'
            : `Clinical note saved (${targetStatus}).`
        );
      } else {
        await createClinicalNote(
          {
            ...form,
            patientName: pObj?.fullName || form.patientId,
            therapistId: tObj?.staffId || userProfile?.staffId || userProfile?.uid,
            therapistUid: tObj?.uid || userProfile?.uid,
            status: targetStatus,
          },
          userProfile
        );
        addToast(`Clinical note created (${targetStatus}).`);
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
    {
      key: 'title',
      label: 'Note Title',
      render: (row) => (
        <div>
          <span className="font-medium text-slate-900 block">{row.title}</span>
          <span className="text-xs text-slate-500">
            {row.noteType}
            {Array.isArray(row.amendments) && row.amendments.length > 0
              ? ` · ${row.amendments.length} amendment(s)`
              : ''}
          </span>
        </div>
      ),
    },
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
    { key: 'authorName', label: 'Author' },
    {
      key: 'updatedAt',
      label: 'Last Updated',
      render: (row) => formatDateTime(row.updatedAt),
    },
    {
      key: 'status',
      label: 'State',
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
              {row.status === 'Finalized' ? 'Amend / View' : 'Edit'}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportClinicalNotePDF(row, userProfile, departmentSettings)}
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
          <h2 className="font-display text-lg font-bold text-slate-900">Clinical Documentation</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Progress notes, observations, review notes, and discharge summaries with immutable amendment history.
          </p>
        </div>

        {canModify && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>New Clinical Note</span>
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={notes}
        loading={loading}
        searchPlaceholder="Search note title, patient, type, or author..."
        searchKeys={['title', 'patientId', 'patientName', 'noteType', 'authorName']}
        filterKey="status"
        filterOptions={[
          { value: 'Draft', label: 'Draft' },
          { value: 'Finalized', label: 'Finalized' },
        ]}
        emptyTitle="No clinical notes recorded"
        emptyDescription="Authorized clinicians can author draft or finalized clinical documentation here."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingNote
            ? editingNote.status === 'Finalized'
              ? `Amend Finalized Note (${editingNote.noteType})`
              : `Edit Draft Note (${editingNote.noteType})`
            : 'Author Clinical Documentation'
        }
        subtitle={
          editingNote?.status === 'Finalized'
            ? 'Finalized clinical records preserve previous text in an immutable amendment history.'
            : 'Save as Draft for later review or Finalize to lock the record.'
        }
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                disabled={Boolean(editingNote)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Document Type</label>
              <select
                disabled={editingNote?.status === 'Finalized'}
                value={form.noteType}
                onChange={(e) => setForm({ ...form, noteType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
              >
                {NOTE_TYPES.map((nt) => (
                  <option key={nt} value={nt}>
                    {nt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              disabled={editingNote?.status === 'Finalized'}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Week 4 CBT Progress Review"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Content *</label>
            <textarea
              rows={7}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {editingNote?.status === 'Finalized' && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <Lock className="w-3.5 h-3.5" />
                <span>Formal Amendment Justification Required</span>
              </div>
              <input
                type="text"
                value={amendmentReason}
                onChange={(e) => setAmendmentReason(e.target.value)}
                placeholder="Reason for amending finalized clinical record..."
                className="w-full px-3 py-2 text-xs border border-amber-300 rounded bg-white"
              />
              {Array.isArray(editingNote.amendments) && editingNote.amendments.length > 0 && (
                <div className="pt-2 space-y-1 text-[11px] text-slate-700">
                  <p className="font-semibold">Previous Amendments:</p>
                  {editingNote.amendments.map((am, i) => (
                    <p key={i}>
                      {am.amendedAt} · {am.amendedBy}: {am.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg">
              Cancel
            </button>
            {editingNote?.status !== 'Finalized' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('Draft')}
                className="px-4 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
              >
                Save Draft
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('Finalized')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-lg"
            >
              <FileText className="w-4 h-4" />
              <span>
                {saving
                  ? 'Saving...'
                  : editingNote?.status === 'Finalized'
                  ? 'Commit Amendment'
                  : 'Finalize Record'}
              </span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
