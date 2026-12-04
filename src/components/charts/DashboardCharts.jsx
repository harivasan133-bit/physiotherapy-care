import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

const CHART_COLORS = ['#0f172a', '#0d9488', '#3b82f6', '#d97706', '#64748b'];

function ChartFrame({ title, subtitle, children, isEmpty }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {isEmpty ? (
        <div className="h-56 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
          No recorded data yet for this period
        </div>
      ) : (
        <div className="h-56 w-full">{children}</div>
      )}
    </div>
  );
}

export default function DashboardCharts({ charts, showClinicalAndStaff = true, showBilling = true }) {
  if (!charts) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <ChartFrame
        title="Monthly Patient Registrations"
        subtitle="New, existing, and walk-in registrations by month"
        isEmpty={!charts.monthlyRegistrations?.length}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={charts.monthlyRegistrations}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
            <Tooltip />
            <Bar dataKey="registrations" name="Patients" fill="#0d9488" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>

      <ChartFrame
        title="Daily Appointment Statistics"
        subtitle="Total vs. completed and cancelled appointments"
        isEmpty={!charts.dailyAppointments?.length}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={charts.dailyAppointments}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="total" name="Total" stroke="#0f172a" strokeWidth={2} />
            <Line type="monotone" dataKey="completed" name="Completed" stroke="#0d9488" strokeWidth={2} />
            <Line type="monotone" dataKey="cancelled" name="Cancelled / No Show" stroke="#dc2626" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </ChartFrame>

      {showBilling && (
        <ChartFrame
          title="Monthly Revenue Collections"
          subtitle="Manual payment collections recorded in INR"
          isEmpty={!charts.monthlyRevenue?.length}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.monthlyRevenue}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Bar dataKey="revenue" name="Collections (INR)" fill="#0f172a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      )}

      {showClinicalAndStaff && (
        <ChartFrame
          title="Therapist Workload"
          subtitle="Appointments assigned per clinician"
          isEmpty={!charts.therapistWorkload?.length}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.therapistWorkload} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="appointments" name="Appointments" fill="#0d9488" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartFrame>
      )}

      <ChartFrame
        title="Patient Category Distribution"
        subtitle="New vs. Existing vs. Walk-in patients"
        isEmpty={!charts.categoryCounts?.length}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={charts.categoryCounts}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={78}
              paddingAngle={3}
            >
              {charts.categoryCounts.map((_, i) => (
                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      </ChartFrame>

      {showBilling && (
        <ChartFrame
          title="Payment Status Distribution"
          subtitle="Paid, partially paid, unpaid, and refunded records"
          isEmpty={!charts.paymentStatusDist?.length}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={charts.paymentStatusDist}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={3}
              >
                {charts.paymentStatusDist.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartFrame>
      )}
    </div>
  );
}
