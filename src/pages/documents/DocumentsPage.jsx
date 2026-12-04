import { useEffect, useState } from 'react';
import { Upload, Download, FolderLock } from 'lucide-react';
import {
  downloadDocumentRecord,
  getAllDocuments,
  uploadDocumentRecord,
} from '../../services/documentService.js';
import { getPatients } from '../../services/patientService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDateTime } from '../../utils/formatters.js';
import { isAdminRole, isClinicalRole, ROLES } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';

const DOC_CATEGORIES = [
  'Consent Form',
  'Assessment Report',
  'Clinical Document',
  'Referral Letter',
  'Discharge Report',
  'Other',
];

export default function DocumentsPage({ userProfile, onOpenPatient }) {
  const { addToast } = useToast();
  const [documents, setDocuments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const [form, setForm] = useState({
    patientId: '',
    documentCategory: 'Consent Form',
    accessClassification: 'Clinical Only',
    file: null,
  });

  const canUpload =
    isAdminRole(userProfile?.role) ||
    isClinicalRole(userProfile?.role) ||
    userProfile?.role === ROLES.RECEPTIONIST;

  const loadData = async () => {
    setLoading(true);
    try {
      const [docs, pts] = await Promise.all([getAllDocuments(userProfile), getPatients()]);
      setDocuments(docs);
      setPatients(pts);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!form.patientId || !form.file) {
      addToast('Please select a patient and a file.', 'error');
      return;
    }
    const patient = patients.find((p) => p.patientId === form.patientId);
    if (!patient) return;

    setUploading(true);
    setProgress(0);
    try {
      await uploadDocumentRecord({
        patient,
        documentCategory: form.documentCategory,
        accessClassification: form.accessClassification,
        file: form.file,
        actor: userProfile,
        onProgress: setProgress,
      });
      addToast(`Uploaded ${form.file.name} securely to private Firebase Storage.`);
      setModalOpen(false);
      setForm({ ...form, file: null });
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (row) => {
    try {
      await downloadDocumentRecord(row, userProfile);
      addToast(`Downloaded ${row.fileName}`);
    } catch (err) {
      addToast(err?.message || 'Unable to download file.', 'error');
    }
  };

  const columns = [
    { key: 'fileName', label: 'File Name' },
    {
      key: 'patientName',
      label: 'Patient',
      render: (row) => (
        <button type="button" onClick={() => onOpenPatient(row.patientId)} className="text-left hover:text-teal-700">
          <span className="font-medium text-slate-900 block">{row.patientName || row.patientId}</span>
          <span className="font-mono text-xs text-slate-500">{row.patientId}</span>
        </button>
      ),
    },
    { key: 'documentCategory', label: 'Category' },
    { key: 'accessClassification', label: 'Access Level' },
    { key: 'uploadedByName', label: 'Uploaded By' },
    {
      key: 'uploadedAt',
      label: 'Uploaded',
      render: (row) => formatDateTime(row.uploadedAt),
    },
    {
      key: 'actions',
      label: 'Download',
      sortable: false,
      render: (row) => (
        <button
          type="button"
          onClick={() => handleDownload(row)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download</span>
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Protected Document Vault</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Files are stored in private Firebase Storage with role-classified access and download audit logging.
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={() => {
              setForm({
                patientId: patients[0]?.patientId || '',
                documentCategory: 'Consent Form',
                accessClassification: userProfile?.role === ROLES.RECEPTIONIST ? 'Department Staff' : 'Clinical Only',
                file: null,
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Document</span>
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        rows={documents}
        loading={loading}
        searchPlaceholder="Search file name, patient, or category..."
        searchKeys={['fileName', 'patientId', 'patientName', 'documentCategory', 'uploadedByName']}
        filterKey="documentCategory"
        filterOptions={DOC_CATEGORIES.map((c) => ({ value: c, label: c }))}
        emptyTitle="No private documents uploaded"
        emptyDescription="Upload signed consent forms, referral letters, or assessment attachments securely."
      />

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Upload Protected Patient Document"
        subtitle="Max size 10 MB. Stored privately without public URLs."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleUpload} className="space-y-4">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={form.documentCategory}
                onChange={(e) => setForm({ ...form, documentCategory: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Access Classification</label>
              <select
                value={form.accessClassification}
                onChange={(e) => setForm({ ...form, accessClassification: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Clinical Only">Clinical Only</option>
                <option value="Department Staff">Department Staff</option>
                <option value="Restricted Admin">Restricted Admin</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Document File (PDF, Image, Word, Text)</label>
            <input
              type="file"
              required
              accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx"
              onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })}
              className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
            />
          </div>

          {uploading && (
            <div className="space-y-1">
              <div className="h-2 bg-slate-100 rounded overflow-hidden">
                <div className="h-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="text-xs text-slate-500 text-right tabular-nums">{progress}%</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg"
            >
              <FolderLock className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Upload Securely'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
