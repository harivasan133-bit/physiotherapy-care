import { useEffect, useMemo, useState } from 'react';
import { UserPlus, Archive, RotateCcw, Eye } from 'lucide-react';
import { getPatients, updatePatient } from '../../services/patientService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate } from '../../utils/formatters.js';
import { hasModuleAccess, isAdminRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import StatusText from '../../components/common/StatusText.jsx';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';

const PATIENT_VIEWS = [
  { key: 'all', label: 'All Patients' },
  { key: 'New', label: 'New Patients' },
  { key: 'Existing', label: 'Existing Patients' },
  { key: 'Walk-in', label: 'Walk-in Patients' },
  { key: 'Active', label: 'Active' },
  { key: 'Archived', label: 'Archived' },
];

export default function PatientsPage({ userProfile, onNavigate, onOpenPatient }) {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewFilter, setViewFilter] = useState('all');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadPatients = async () => {
    setLoading(true);
    try {
      const list = await getPatients();
      setPatients(list);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const filteredPatients = useMemo(() => {
    if (viewFilter === 'all') return patients;
    if (viewFilter === 'Active' || viewFilter === 'Archived') {
      return patients.filter((p) => p.status === viewFilter);
    }
    return patients.filter((p) => p.registrationType === viewFilter);
  }, [patients, viewFilter]);

  const handleToggleArchive = async () => {
    if (!archiveTarget) return;
    setUpdating(true);
    const nextStatus = archiveTarget.status === 'Archived' ? 'Active' : 'Archived';
    try {
      await updatePatient(archiveTarget.patientId, { status: nextStatus }, userProfile);
      addToast(`Patient ${archiveTarget.fullName} marked as ${nextStatus}.`);
      setArchiveTarget(null);
      await loadPatients();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const canRegister = hasModuleAccess(userProfile?.role, 'registration');
  const canEdit = isAdminRole(userProfile?.role) || canRegister;

  const columns = [
    {
      key: 'patientId',
      label: 'Patient ID',
      mono: true,
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPatient(row.patientId);
          }}
          className="font-mono text-xs font-semibold text-teal-700 hover:underline"
        >
          {row.patientId}
        </button>
      ),
    },
    {
      key: 'fullName',
      label: 'Full Name',
      render: (row) => (
        <div>
          <span className="font-medium text-slate-900">{row.fullName}</span>
          <span className="block text-xs text-slate-500">
            {row.age !== null && row.age !== undefined ? `${row.age} yrs` : 'Age —'} · {row.gender}
          </span>
        </div>
      ),
    },
    { key: 'phone', label: 'Mobile', mono: true },
    { key: 'registrationType', label: 'Category' },
    {
      key: 'assignedTherapistName',
      label: 'Therapist',
      render: (row) => row.assignedTherapistName || 'Unassigned',
    },
    {
      key: 'registrationDate',
      label: 'Registered',
      render: (row) => formatDisplayDate(row.registrationDate),
    },
    {
      key: 'consentStatus',
      label: 'Consent',
      render: (row) => <StatusText status={row.consentStatus} />,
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
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onOpenPatient(row.patientId)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setArchiveTarget(row)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded"
              title={row.status === 'Archived' ? 'Restore patient' : 'Archive patient'}
            >
              {row.status === 'Archived' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Patient Registry</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Search, filter, inspect clinical histories, or download authorized patient records.
          </p>
        </div>

        {canRegister && (
          <button
            type="button"
            onClick={() => onNavigate('registration')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>Register Patient</span>
          </button>
        )}
      </div>

      {/* Category & Status View Switcher */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
        {PATIENT_VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => setViewFilter(v.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewFilter === v.key
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={filteredPatients}
        loading={loading}
        searchPlaceholder="Search by Patient ID, name, mobile, or therapist..."
        searchKeys={['patientId', 'fullName', 'phone', 'email', 'assignedTherapistName']}
        onRowClick={(row) => onOpenPatient(row.patientId)}
        emptyTitle="No patients in this view"
        emptyDescription="Register a new or walk-in patient from the Registration Counter to populate the department registry."
        emptyAction={
          canRegister ? (
            <button
              type="button"
              onClick={() => onNavigate('registration')}
              className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-lg hover:bg-teal-800"
            >
              Open Registration Counter
            </button>
          ) : null
        }
      />

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleToggleArchive}
        title={archiveTarget?.status === 'Archived' ? 'Restore Patient Record' : 'Archive Patient Record'}
        message={`Are you sure you want to mark ${archiveTarget?.fullName} (${archiveTarget?.patientId}) as ${
          archiveTarget?.status === 'Archived' ? 'Active' : 'Archived'
        }? Records are preserved in accordance with hospital retention policy.`}
        confirmLabel={archiveTarget?.status === 'Archived' ? 'Restore' : 'Archive'}
        loading={updating}
      />
    </div>
  );
}
