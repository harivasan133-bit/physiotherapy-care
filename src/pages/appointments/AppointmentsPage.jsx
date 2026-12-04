import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, UserPlus, Edit3 } from 'lucide-react';
import {
  createAppointmentWithLock,
  getAppointments,
  updateAppointmentWithLock,
} from '../../services/appointmentService.js';
import { getPatients, getVisits, registerPatient, updateVisitStatus } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { addMinutesToTime, formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { ROLES } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const CONSULTATION_TYPES = [
  'New Consultation',
  'Follow-up',
  'Individual Therapy',
  'Group Therapy',
  'Assessment',
  'Walk-in',
];

const APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Checked In',
  'In Progress',
  'Completed',
  'Cancelled',
  'No Show',
];

export default function AppointmentsPage({
  userProfile,
  departmentSettings,
  preselectedPatient,
  onClearPreselected,
  onOpenPatient,
}) {
  const { addToast } = useToast();
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'daily' | 'weekly' | 'waiting'
  const [selectedDate, setSelectedDate] = useState(todayISODate());
  const [therapistFilter, setTherapistFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState(null);
  const [saving, setSaving] = useState(false);

  // Quick Add Patient inside Appointment modal
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickPatient, setQuickPatient] = useState({ fullName: '', phone: '', gender: 'Prefer not to say' });

  const [form, setForm] = useState({
    patientId: '',
    therapistId: '',
    appointmentDate: todayISODate(),
    startTime: '10:00',
    endTime: '10:45',
    consultationType: 'New Consultation',
    visitType: 'SCHEDULED',
    reason: '',
    notes: '',
    status: 'Scheduled',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [appts, pts, staff, vis] = await Promise.all([
        getAppointments(),
        getPatients(),
        getStaffDirectory(),
        getVisits(),
      ]);
      setAppointments(appts);
      setPatients(pts.filter((p) => p.status === 'Active'));
      setTherapists(staff.filter((s) => s.isClinical && s.accountStatus === 'Active'));
      setVisits(vis);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (preselectedPatient) {
      setEditingAppt(null);
      setForm({
        patientId: preselectedPatient.patientId,
        therapistId: preselectedPatient.assignedTherapistId || therapists[0]?.staffId || '',
        appointmentDate: todayISODate(),
        startTime: '10:00',
        endTime: addMinutesToTime('10:00', departmentSettings?.defaultAppointmentDuration || 45),
        consultationType: preselectedPatient.registrationType === 'Walk-in' ? 'Walk-in' : 'New Consultation',
        visitType: preselectedPatient.registrationType === 'Walk-in' ? 'WALK_IN' : 'SCHEDULED',
        reason: preselectedPatient.reasonForVisit || '',
        notes: '',
        status: 'Scheduled',
      });
      setModalOpen(true);
      onClearPreselected?.();
    }
  }, [preselectedPatient, therapists, departmentSettings, onClearPreselected]);

  const openNewModal = () => {
    setEditingAppt(null);
    setForm({
      patientId: patients[0]?.patientId || '',
      therapistId: therapists[0]?.staffId || '',
      appointmentDate: selectedDate || todayISODate(),
      startTime: '10:00',
      endTime: addMinutesToTime('10:00', departmentSettings?.defaultAppointmentDuration || 45),
      consultationType: 'New Consultation',
      visitType: 'SCHEDULED',
      reason: '',
      notes: '',
      status: 'Scheduled',
    });
    setModalOpen(true);
  };

  const openEditModal = (appt) => {
    setEditingAppt(appt);
    setForm({
      patientId: appt.patientId,
      therapistId: appt.therapistId,
      appointmentDate: appt.appointmentDate,
      startTime: appt.startTime,
      endTime: appt.endTime,
      consultationType: appt.consultationType,
      visitType: appt.visitType || 'SCHEDULED',
      reason: appt.reason || '',
      notes: appt.notes || '',
      status: appt.status,
    });
    setModalOpen(true);
  };

  const handleQuickAddPatient = async () => {
    if (!quickPatient.fullName.trim() || !quickPatient.phone.trim()) {
      addToast('Name and phone are required for quick patient registration.', 'error');
      return;
    }
    try {
      const created = await registerPatient(
        {
          ...quickPatient,
          registrationType: 'New',
          consentStatus: 'Consented',
        },
        userProfile,
        departmentSettings
      );
      setPatients((prev) => [created, ...prev]);
      setForm((prev) => ({ ...prev, patientId: created.patientId }));
      setQuickPatient({ fullName: '', phone: '', gender: 'Prefer not to say' });
      setQuickAddOpen(false);
      addToast(`Patient ${created.patientId} added and selected.`);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    }
  };

  const handleSaveAppointment = async (e) => {
    e.preventDefault();
    if (!form.patientId || !form.therapistId || !form.appointmentDate || !form.startTime) {
      addToast('Patient, therapist, date, and start time are required.', 'error');
      return;
    }

    const patientObj = patients.find((p) => p.patientId === form.patientId);
    const therapistObj = therapists.find((t) => t.staffId === form.therapistId);

    setSaving(true);
    try {
      if (editingAppt) {
        await updateAppointmentWithLock(
          editingAppt,
          {
            therapistId: form.therapistId,
            therapistUid: therapistObj?.uid || editingAppt.therapistUid || '',
            therapistName: therapistObj?.fullName || editingAppt.therapistName || '',
            appointmentDate: form.appointmentDate,
            startTime: form.startTime,
            endTime: form.endTime || addMinutesToTime(form.startTime, departmentSettings?.defaultAppointmentDuration || 45),
            consultationType: form.consultationType,
            reason: form.reason,
            notes: form.notes,
            status: form.status,
          },
          userProfile
        );
        addToast('Appointment updated.');
      } else {
        await createAppointmentWithLock(
          {
            ...form,
            patientName: patientObj?.fullName || form.patientId,
            therapistUid: therapistObj?.uid || '',
            therapistName: therapistObj?.fullName || form.therapistId,
          },
          userProfile,
          departmentSettings
        );
        addToast('Appointment booked and therapist slot locked.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (therapistFilter !== 'ALL' && a.therapistId !== therapistFilter) return false;
      if (viewMode === 'daily' && a.appointmentDate !== selectedDate) return false;
      return true;
    });
  }, [appointments, therapistFilter, viewMode, selectedDate]);

  const weekDays = useMemo(() => {
    const base = new Date(selectedDate || todayISODate());
    const start = new Date(base);
    start.setDate(base.getDate() - base.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      return {
        iso,
        label: d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' }),
      };
    });
  }, [selectedDate]);

  const columns = [
    { key: 'appointmentId', label: 'ID', mono: true },
    {
      key: 'patientName',
      label: 'Patient',
      render: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenPatient(row.patientId);
          }}
          className="text-left hover:text-teal-700"
        >
          <span className="font-medium text-slate-900 block">{row.patientName}</span>
          <span className="font-mono text-xs text-slate-500">{row.patientId}</span>
        </button>
      ),
    },
    { key: 'therapistName', label: 'Therapist' },
    {
      key: 'appointmentDate',
      label: 'Date & Time',
      render: (row) => (
        <div>
          <span className="block text-slate-900">{formatDisplayDate(row.appointmentDate)}</span>
          <span className="font-mono text-xs text-slate-500">
            {row.startTime} – {row.endTime}
          </span>
        </div>
      ),
    },
    { key: 'consultationType', label: 'Category' },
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
        <button
          type="button"
          onClick={() => openEditModal(row)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Manage</span>
        </button>
      ),
    },
  ];

  const canBook = userProfile?.role !== ROLES.BILLING_STAFF;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Appointment Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manual scheduling with atomic therapist conflict locking, daily/weekly calendars, and walk-in queue.
          </p>
        </div>

        {canBook && (
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>New Appointment</span>
          </button>
        )}
      </div>

      {/* View Switcher & Therapist Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { key: 'list', label: 'All Appointments' },
            { key: 'daily', label: 'Daily Calendar' },
            { key: 'weekly', label: 'Weekly Calendar' },
            { key: 'waiting', label: 'Waiting List' },
          ].map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setViewMode(m.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === m.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(viewMode === 'daily' || viewMode === 'weekly') && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50"
            />
          )}
          <select
            aria-label="Filter by therapist"
            value={therapistFilter}
            onChange={(e) => setTherapistFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Therapists</option>
            {therapists.map((t) => (
              <option key={t.staffId} value={t.staffId}>
                {t.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'weekly' ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayAppts = filteredAppointments
              .filter((a) => a.appointmentDate === day.iso)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={day.iso} className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col min-h-[220px]">
                <div className="pb-2 mb-2 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900">{day.label}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">{dayAppts.length} booked</p>
                </div>
                <div className="space-y-2 flex-1">
                  {dayAppts.length === 0 ? (
                    <p className="text-[11px] text-slate-400 pt-4 text-center">No bookings</p>
                  ) : (
                    dayAppts.map((a) => (
                      <button
                        key={a.appointmentId}
                        type="button"
                        onClick={() => openEditModal(a)}
                        className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-teal-50 border border-slate-200 transition-colors"
                      >
                        <p className="font-mono text-[11px] font-semibold text-teal-800">
                          {a.startTime}–{a.endTime}
                        </p>
                        <p className="text-xs font-medium text-slate-900 truncate">{a.patientName}</p>
                        <p className="text-[11px] text-slate-500 truncate">{a.therapistName}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'waiting' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Walk-in & Checked-In Waiting Queue</h3>
          </div>
          {visits.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No active waiting list entries.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {visits.map((v) => (
                <div key={v.visitId} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenPatient(v.patientId)}
                      className="text-sm font-semibold text-slate-900 hover:text-teal-700"
                    >
                      {v.patientName}
                    </button>
                    <p className="text-xs text-slate-500">
                      {v.patientId} · {formatDisplayDate(v.visitDate)} · {v.assignedTherapistName || 'Unassigned'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusText status={v.waitingStatus} />
                    <select
                      value={v.waitingStatus}
                      onChange={async (e) => {
                        await updateVisitStatus(v.visitId, { waitingStatus: e.target.value });
                        loadData();
                      }}
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded bg-slate-50"
                    >
                      <option value="Waiting">Waiting</option>
                      <option value="With Therapist">With Therapist</option>
                      <option value="Completed">Completed</option>
                      <option value="Left">Left</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={filteredAppointments}
          loading={loading}
          searchPlaceholder="Search appointment ID, patient, or therapist..."
          searchKeys={['appointmentId', 'patientId', 'patientName', 'therapistName', 'consultationType']}
          filterKey="status"
          filterOptions={APPOINTMENT_STATUSES.map((s) => ({ value: s, label: s }))}
          emptyTitle="No appointments scheduled"
          emptyDescription="Create a new appointment to lock a therapist slot and track clinical visits."
          emptyAction={
            canBook ? (
              <button
                type="button"
                onClick={openNewModal}
                className="px-4 py-2 bg-teal-700 text-white text-xs font-medium rounded-lg"
              >
                Create First Appointment
              </button>
            ) : null
          }
        />
      )}

      {/* Create / Edit Appointment Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingAppt ? `Manage Appointment (${editingAppt.appointmentId})` : 'Schedule Appointment'}
        subtitle="Conflicts on identical therapist date and start time are automatically prevented."
      >
        <form onSubmit={handleSaveAppointment} className="space-y-4">
          {!editingAppt && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Patient *</label>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{quickAddOpen ? 'Close Quick Add' : 'Add New Patient'}</span>
                </button>
              </div>
              {quickAddOpen ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 mb-2">
                  <p className="text-xs font-semibold text-slate-800">Quick Patient Registration</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Full name *"
                      value={quickPatient.fullName}
                      onChange={(e) => setQuickPatient({ ...quickPatient, fullName: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="tel"
                      placeholder="Mobile *"
                      value={quickPatient.phone}
                      onChange={(e) => setQuickPatient({ ...quickPatient, phone: e.target.value })}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddPatient}
                      className="px-3 py-1.5 bg-teal-700 text-white text-xs font-medium rounded hover:bg-teal-800"
                    >
                      Save & Select
                    </button>
                  </div>
                </div>
              ) : (
                <select
                  required
                  value={form.patientId}
                  onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select registered patient...</option>
                  {patients.map((p) => (
                    <option key={p.patientId} value={p.patientId}>
                      {p.fullName} ({p.patientId} · {p.phone})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Therapist *</label>
              <select
                required
                value={form.therapistId}
                onChange={(e) => setForm({ ...form, therapistId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select therapist...</option>
                {therapists.map((t) => (
                  <option key={t.staffId} value={t.staffId}>
                    {t.fullName} ({t.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Consultation Category</label>
              <select
                value={form.consultationType}
                onChange={(e) => setForm({ ...form, consultationType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CONSULTATION_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Appointment Date *</label>
              <input
                type="date"
                required
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Start Time *</label>
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      startTime: e.target.value,
                      endTime: addMinutesToTime(e.target.value, departmentSettings?.defaultAppointmentDuration || 45),
                    })
                  }
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {APPOINTMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Appointment</label>
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Intake, anxiety follow-up, assessment..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Front-Desk / Scheduling Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingAppt ? 'Save Update' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
