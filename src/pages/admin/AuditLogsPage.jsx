import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getAuditLogs } from '../../services/reportService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDateTime } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';

export default function AuditLogsPage() {
  const { addToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const list = await getAuditLogs(200);
      setLogs(list);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const columns = [
    {
      key: 'timestamp',
      label: 'Timestamp',
      render: (row) => <span className="font-mono text-xs">{formatDateTime(row.timestamp)}</span>,
    },
    { key: 'action', label: 'Action', mono: true },
    {
      key: 'actorEmail',
      label: 'Actor',
      render: (row) => (
        <div>
          <span className="text-xs font-medium text-slate-900 block">{row.actorEmail || row.actorUid}</span>
          <span className="text-[11px] text-slate-500">{row.actorRole}</span>
        </div>
      ),
    },
    { key: 'resourceType', label: 'Collection' },
    { key: 'patientId', label: 'Patient ID', mono: true },
    {
      key: 'details',
      label: 'Details',
      render: (row) => <span className="text-xs text-slate-600 max-w-md truncate block">{row.details || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Immutable Security & Clinical Audit Trail</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tracks patient registrations, PDF downloads, document access, payment entries, and clinical note amendments.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <DataTable
        columns={columns}
        rows={logs}
        loading={loading}
        searchPlaceholder="Search action, actor email, patient ID, or details..."
        searchKeys={['action', 'actorEmail', 'actorRole', 'resourceType', 'patientId', 'details']}
        emptyTitle="No audit events logged yet"
        emptyDescription="Sensitive operations and PDF downloads will be permanently recorded here."
      />
    </div>
  );
}
