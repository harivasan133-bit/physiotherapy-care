import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Download } from 'lucide-react';
import { fetchDashboardMetrics } from '../../services/reportService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatCurrency } from '../../utils/formatters.js';
import { isAdminRole, ROLES } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DashboardCharts from '../../components/charts/DashboardCharts.jsx';

export default function ReportsPage({ userProfile }) {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDashboardMetrics(userProfile, dateRange);
      setData(res);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [userProfile, dateRange, addToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const isBillingOnly = userProfile?.role === ROLES.BILLING_STAFF;
  const showClinical = isAdminRole(userProfile?.role) || userProfile?.role === ROLES.DEPARTMENT_HEAD;
  const k = data?.kpis || {};

  const handleDownloadCSV = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Patients', k.totalPatients ?? 0],
      ['New Registrations Today', k.newPatientsToday ?? 0],
      ['Walk-in Registrations', k.walkInPatients ?? 0],
      ['Active Patients', k.activePatients ?? 0],
      ['Archived Patients', k.archivedPatients ?? 0],
      ['Completed Appointments', k.completedAppointments ?? 0],
      ['Cancelled Appointments', k.cancelledAppointments ?? 0],
      ['No-Show Appointments', k.noShowAppointments ?? 0],
      ['Total Assessments', k.totalAssessments ?? 0],
      ['Active Treatment Plans', k.activeTreatmentPlans ?? 0],
      ['Completed Treatment Plans', k.completedTreatmentPlans ?? 0],
      ['Pending Follow-ups', k.pendingFollowUps ?? 0],
      ['Total Collections (INR)', k.totalCollections ?? 0],
      ['Outstanding Balances (INR)', k.outstandingBalances ?? 0],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Physiotherapy_Care_Department_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast('Department summary CSV exported.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Reports & Department Analytics</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live metrics aggregated directly from Cloud Firestore records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={dateRange.from}
            onChange={(e) => setDateRange((p) => ({ ...p, from: e.target.value }))}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={dateRange.to}
            onChange={(e) => setDateRange((p) => ({ ...p, to: e.target.value }))}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50"
          />
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCSV}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Structured Report Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Patient Reports</h3>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Total Patients</span>
              <span className="font-mono font-semibold">{k.totalPatients ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">New Today</span>
              <span className="font-mono font-semibold">{k.newPatientsToday ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Walk-in Patients</span>
              <span className="font-mono font-semibold">{k.walkInPatients ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Active / Archived</span>
              <span className="font-mono font-semibold">
                {k.activePatients ?? 0} / {k.archivedPatients ?? 0}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Appointment Reports</h3>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Today's Schedule</span>
              <span className="font-mono font-semibold">{k.todayAppointments ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Completed</span>
              <span className="font-mono font-semibold text-emerald-700">{k.completedAppointments ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Cancelled</span>
              <span className="font-mono font-semibold text-amber-700">{k.cancelledAppointments ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">No-Show</span>
              <span className="font-mono font-semibold text-red-700">{k.noShowAppointments ?? 0}</span>
            </div>
          </div>
        </div>

        {!isBillingOnly && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Clinical & Staff</h3>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Active Therapists</span>
                <span className="font-mono font-semibold">{k.totalTherapists ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Assessments Logged</span>
                <span className="font-mono font-semibold">{k.totalAssessments ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Active / Done Plans</span>
                <span className="font-mono font-semibold">
                  {k.activeTreatmentPlans ?? 0} / {k.completedTreatmentPlans ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pending Follow-ups</span>
                <span className="font-mono font-semibold">{k.pendingFollowUps ?? 0}</span>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Financial Reports</h3>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Today's Collection</span>
              <span className="font-mono font-semibold">{formatCurrency(k.todayCollections ?? 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Period Collections</span>
              <span className="font-mono font-semibold text-emerald-700">
                {formatCurrency(k.totalCollections ?? 0)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Outstanding Dues</span>
              <span className="font-mono font-semibold text-amber-700">
                {formatCurrency(k.outstandingBalances ?? 0)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <DashboardCharts charts={data?.charts} showClinicalAndStaff={showClinical || !isBillingOnly} showBilling={true} />
    </div>
  );
}
