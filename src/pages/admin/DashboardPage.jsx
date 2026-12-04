import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Calendar, ArrowUpRight, AlertCircle } from 'lucide-react';
import { fetchDashboardMetrics } from '../../services/reportService.js';
import { isAdminRole, isClinicalRole, ROLES, hasModuleAccess } from '../../firebase/collections.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatCurrency, formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import DashboardCharts from '../../components/charts/DashboardCharts.jsx';
import StatusText from '../../components/common/StatusText.jsx';

function StatBlock({ label, value, subtext }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
      <p className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">{value}</p>
      {subtext && <p className="text-xs text-slate-500 mt-1 truncate">{subtext}</p>}
    </div>
  );
}

export default function DashboardPage({ userProfile, onNavigate, onOpenPatient }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [searchTerm, setSearchTerm] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchDashboardMetrics(userProfile, dateRange);
      setData(res);
    } catch (err) {
      setError(extractUserErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userProfile, dateRange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const role = userProfile?.role;
  const isAdminOrHead = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD;
  const isTherapist = isClinicalRole(role);
  const isBilling = role === ROLES.BILLING_STAFF;
  const isReception = role === ROLES.RECEPTIONIST || role === ROLES.STAFF;

  const today = todayISODate();

  const filteredAppointmentsToday = useMemo(() => {
    const appts = data?.raw?.appointments || [];
    const q = searchTerm.trim().toLowerCase();
    return appts
      .filter((a) => {
        if (isTherapist && a.therapistUid && a.therapistUid !== userProfile?.uid) return false;
        if (a.appointmentDate !== today && !q) return false;
        if (!q) return true;
        return (
          String(a.patientName || '').toLowerCase().includes(q) ||
          String(a.patientId || '').toLowerCase().includes(q) ||
          String(a.therapistName || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [data, searchTerm, today, isTherapist, userProfile]);

  const pendingFollowUps = useMemo(() => {
    const list = data?.raw?.followUps || [];
    return list
      .filter((f) => {
        if (f.status !== 'Pending') return false;
        if (isTherapist && f.therapistUid && f.therapistUid !== userProfile?.uid) return false;
        return true;
      })
      .slice(0, 6);
  }, [data, isTherapist, userProfile]);

  const walkInQueue = useMemo(() => {
    const list = data?.raw?.visits || [];
    return list
      .filter((v) => v.visitDate === today && v.waitingStatus === 'Waiting')
      .slice(0, 6);
  }, [data, today]);

  const k = data?.kpis || {};

  return (
    <div className="space-y-6">
      {/* Dashboard Toolbar: Date Filters, Search & Refresh */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {isAdminRole(role)
              ? 'Department Administration Overview'
              : role === ROLES.DEPARTMENT_HEAD
              ? 'Department Head Oversight'
              : isReception
              ? 'Front Desk & Reception Operations'
              : isTherapist
              ? 'Clinician Practice Dashboard'
              : 'Billing & Collections Desk'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as {userProfile?.displayName} · {role}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter schedule by patient..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              aria-label="Filter from date"
              value={dateRange.from}
              onChange={(e) => setDateRange((prev) => ({ ...prev, from: e.target.value }))}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50 text-xs"
            />
            <span>to</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateRange.to}
              onChange={(e) => setDateRange((prev) => ({ ...prev, to: e.target.value }))}
              className="px-2 py-1.5 border border-slate-200 rounded-lg bg-slate-50 text-xs"
            />
            {(dateRange.from || dateRange.to) && (
              <button
                type="button"
                onClick={() => setDateRange({ from: '', to: '' })}
                className="px-2 py-1 text-xs text-teal-700 hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Metrics Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatBlock
            label="Total Registered Patients"
            value={k.totalPatients ?? 0}
            subtext={`${k.newPatientsToday ?? 0} new today`}
          />
          <StatBlock
            label="Existing / Walk-in"
            value={`${k.existingPatients ?? 0} / ${k.walkInPatients ?? 0}`}
            subtext={`${k.waitingWalkIns ?? 0} waiting today`}
          />
          <StatBlock
            label="Today's Appointments"
            value={k.todayAppointments ?? 0}
            subtext={`${k.completedAppointments ?? 0} completed`}
          />
          {!isBilling && (
            <StatBlock
              label="Cancelled / No Show"
              value={`${k.cancelledAppointments ?? 0} / ${k.noShowAppointments ?? 0}`}
              subtext="Selected period"
            />
          )}
          {(isAdminOrHead || isTherapist) && (
            <StatBlock
              label="Active Treatment Plans"
              value={k.activeTreatmentPlans ?? 0}
              subtext={`${k.totalTherapists ?? 0} active therapists`}
            />
          )}
          {!isBilling && (
            <StatBlock
              label="Pending Follow-ups"
              value={k.pendingFollowUps ?? 0}
              subtext="Scheduled recalls"
            />
          )}
          {(isAdminOrHead || isReception || isBilling) && (
            <>
              <StatBlock
                label="Today's Collections"
                value={formatCurrency(k.todayCollections ?? 0)}
                subtext={`Total: ${formatCurrency(k.totalCollections ?? 0)}`}
              />
              <StatBlock
                label="Outstanding Balances"
                value={formatCurrency(k.outstandingBalances ?? 0)}
                subtext="Unpaid & partial dues"
              />
            </>
          )}
        </div>
      )}

      {/* Operational Panels: Today's Schedule + Pending Follow-ups / Walk-in Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {searchTerm ? 'Matching Appointments' : "Today's Appointment Schedule"}
              </h3>
              <p className="text-xs text-slate-500">{formatDisplayDate(today)}</p>
            </div>
            {hasModuleAccess(role, 'appointments') && (
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                <span>Manage All</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {filteredAppointmentsToday.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-800">No appointments scheduled for today</p>
              <p className="text-xs text-slate-500 mt-1">
                Book an appointment from the Appointments calendar or Patient Counter.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredAppointmentsToday.map((appt) => (
                <div
                  key={appt.appointmentId}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenPatient(appt.patientId)}
                      className="text-sm font-semibold text-slate-900 hover:text-teal-700 truncate block text-left"
                    >
                      {appt.patientName}
                    </button>
                    <p className="text-xs text-slate-500 truncate">
                      {appt.patientId} · {appt.consultationType} · {appt.therapistName || 'Assigned Therapist'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono font-medium text-slate-900">
                      {appt.startTime} – {appt.endTime}
                    </p>
                    <StatusText status={appt.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Walk-in Waiting Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Today's Walk-in Waiting Queue</h3>
              {hasModuleAccess(role, 'registration') && (
                <button
                  type="button"
                  onClick={() => onNavigate('registration')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  Register Walk-in
                </button>
              )}
            </div>
            {walkInQueue.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">No walk-in patients waiting right now.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {walkInQueue.map((v) => (
                  <div key={v.visitId} className="px-5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenPatient(v.patientId)}
                        className="text-sm font-medium text-slate-900 hover:text-teal-700 truncate block"
                      >
                        {v.patientName}
                      </button>
                      <p className="text-xs text-slate-500 truncate">
                        {v.patientId} · {v.assignedTherapistName || 'Awaiting assignment'}
                      </p>
                    </div>
                    <StatusText status={v.waitingStatus} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Follow-ups */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Pending Follow-ups</h3>
              {hasModuleAccess(role, 'followUps') && (
                <button
                  type="button"
                  onClick={() => onNavigate('followUps')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  View All
                </button>
              )}
            </div>
            {pendingFollowUps.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 text-center">All follow-ups are up to date.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingFollowUps.map((f) => (
                  <div key={f.followUpId} className="px-5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenPatient(f.patientId)}
                        className="text-sm font-medium text-slate-900 hover:text-teal-700 truncate block"
                      >
                        {f.patientName || f.patientId}
                      </button>
                      <p className="text-xs text-slate-500 truncate">
                        {formatDisplayDate(f.followUpDate)} · {f.therapistName || f.therapistId}
                      </p>
                    </div>
                    <StatusText status={f.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <DashboardCharts
        charts={data?.charts}
        showClinicalAndStaff={!isBilling}
        showBilling={isAdminOrHead || isReception || isBilling}
      />
    </div>
  );
}
