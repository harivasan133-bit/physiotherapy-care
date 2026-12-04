import { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Footprints,
  CheckCircle2,
  AlertTriangle,
  CalendarPlus,
  FolderOpen,
} from 'lucide-react';
import {
  checkDuplicatePatient,
  getPatients,
  getVisits,
  logPatientVisit,
  registerPatient,
  updateVisitStatus,
} from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { computeAgeFromDOB, todayISODate, formatDisplayDate } from '../../utils/formatters.js';
import { useToast } from '../../context/ToastContext.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function RegistrationCounterPage({
  userProfile,
  departmentSettings,
  onOpenPatient,
  onBookAppointment,
}) {
  const { addToast } = useToast();
  const [categoryTab, setCategoryTab] = useState('New'); // 'New' | 'Existing' | 'Walk-in'
  const [therapists, setTherapists] = useState([]);
  const [allPatients, setAllPatients] = useState([]);
  const [todayVisits, setTodayVisits] = useState([]);
  const [existingSearch, setExistingSearch] = useState('');
  const [duplicateMatches, setDuplicateMatches] = useState([]);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [registeredPatient, setRegisteredPatient] = useState(null);

  const initialForm = {
    fullName: '',
    dateOfBirth: '',
    age: '',
    gender: 'Prefer not to say',
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactRelationship: '',
    emergencyContactPhone: '',
    registrationDate: todayISODate(),
    reasonForVisit: '',
    referralSource: 'Self / Direct',
    consentStatus: 'Consented',
    assignedTherapistId: '',
  };

  const [form, setForm] = useState(initialForm);

  const loadCounterData = async () => {
    try {
      const [staffList, patientList, visitList] = await Promise.all([
        getStaffDirectory(),
        getPatients(),
        getVisits(todayISODate()),
      ]);
      setTherapists(staffList.filter((s) => s.isClinical && s.accountStatus === 'Active'));
      setAllPatients(patientList);
      setTodayVisits(visitList);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    }
  };

  useEffect(() => {
    loadCounterData();
  }, []);

  const handlePhoneBlur = async () => {
    if (!form.phone || form.phone.trim().length < 6) {
      setDuplicateMatches([]);
      return;
    }
    try {
      const matches = await checkDuplicatePatient(form.phone);
      setDuplicateMatches(matches);
      setDuplicateAcknowledged(false);
    } catch {
      // Ignore silent lookup failures
    }
  };

  const handleDobChange = (dob) => {
    const computed = computeAgeFromDOB(dob);
    setForm((prev) => ({
      ...prev,
      dateOfBirth: dob,
      age: computed !== null ? String(computed) : prev.age,
    }));
  };

  const handleSubmitRegistration = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.phone.trim()) {
      addToast('Full name and mobile number are required.', 'error');
      return;
    }

    if (duplicateMatches.length > 0 && !duplicateAcknowledged) {
      addToast('Possible duplicate mobile number found. Review existing matches or confirm to create a separate record.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const selectedTherapist = therapists.find((t) => t.staffId === form.assignedTherapistId);
      const created = await registerPatient(
        {
          ...form,
          registrationType: categoryTab === 'Walk-in' ? 'Walk-in' : 'New',
          assignedTherapistId: selectedTherapist?.staffId || '',
          assignedTherapistUid: selectedTherapist?.uid || '',
          assignedTherapistName: selectedTherapist?.fullName || '',
        },
        userProfile,
        departmentSettings
      );

      setRegisteredPatient(created);
      setForm(initialForm);
      setDuplicateMatches([]);
      setDuplicateAcknowledged(false);
      addToast(`Patient registered with ID ${created.patientId}`);
      await loadCounterData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const existingSearchResults = useMemo(() => {
    const q = existingSearch.trim().toLowerCase();
    if (!q) return allPatients.slice(0, 8);
    return allPatients
      .filter(
        (p) =>
          String(p.patientId || '').toLowerCase().includes(q) ||
          String(p.fullName || '').toLowerCase().includes(q) ||
          String(p.phone || '').toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [allPatients, existingSearch]);

  const handleCheckInExistingWalkIn = async (patient) => {
    try {
      await logPatientVisit(
        {
          patientId: patient.patientId,
          patientName: patient.fullName,
          visitType: 'WALK_IN',
          assignedTherapistId: patient.assignedTherapistId || '',
          assignedTherapistUid: patient.assignedTherapistUid || '',
          assignedTherapistName: patient.assignedTherapistName || '',
          waitingStatus: 'Waiting',
          reason: patient.reasonForVisit || 'Walk-in follow-up',
        },
        userProfile
      );
      addToast(`${patient.fullName} added to today's walk-in waiting list.`);
      await loadCounterData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    }
  };

  const handleVisitStatusUpdate = async (visitId, waitingStatus) => {
    try {
      await updateVisitStatus(visitId, { waitingStatus });
      addToast(`Queue status updated to ${waitingStatus}.`);
      await loadCounterData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Counter Header & Category Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Patient Registration Counter</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Transaction-safe Patient ID assignment, duplicate mobile verification, and walk-in queue intake.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setCategoryTab('New');
              setRegisteredPatient(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryTab === 'New' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>New Patient</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoryTab('Existing');
              setRegisteredPatient(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryTab === 'Existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Existing Patient</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoryTab('Walk-in');
              setRegisteredPatient(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryTab === 'Walk-in' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Footprints className="w-3.5 h-3.5" />
            <span>Walk-in Patient</span>
          </button>
        </div>
      </div>

      {/* Registration Confirmation Banner */}
      {registeredPatient && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Patient Registered Successfully — ID:{' '}
                <span className="font-mono text-teal-800">{registeredPatient.patientId}</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {registeredPatient.fullName} · {registeredPatient.phone} · Category: {registeredPatient.registrationType}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onBookAppointment(registeredPatient)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Create Appointment</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenPatient(registeredPatient.patientId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Open Profile</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Main Area: Registration Form or Existing Patient Lookup */}
        <div className="lg:col-span-8">
          {categoryTab === 'Existing' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Search Existing Patient Record</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search by Patient ID, full name, or mobile number to load profile, book a visit, or add to walk-in queue.
                </p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={existingSearch}
                  onChange={(e) => setExistingSearch(e.target.value)}
                  placeholder="Enter Patient ID (e.g. PC-2026-0001), name, or phone..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {existingSearchResults.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No matching patient records found. Switch to New Patient to register.
                  </p>
                ) : (
                  existingSearchResults.map((p) => (
                    <div
                      key={p.patientId}
                      className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {p.fullName}{' '}
                          <span className="font-mono text-xs font-normal text-slate-500 ml-1">
                            ({p.patientId})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {p.phone} · {p.gender} · Registered {formatDisplayDate(p.registrationDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCheckInExistingWalkIn(p)}
                          className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors"
                        >
                          Add Walk-in Visit
                        </button>
                        <button
                          type="button"
                          onClick={() => onBookAppointment(p)}
                          className="px-2.5 py-1.5 text-xs font-medium bg-teal-700 hover:bg-teal-800 text-white rounded-md transition-colors"
                        >
                          Book Appointment
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPatient(p.patientId)}
                          className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md transition-colors"
                        >
                          Profile
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitRegistration}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {categoryTab === 'Walk-in' ? 'Walk-in Patient Intake Form' : 'New Patient Registration Form'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unique Patient ID will be generated automatically upon saving.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  Prefix: {departmentSettings?.patientIdPrefix || 'PC'}
                </span>
              </div>

              {duplicateMatches.length > 0 && (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                  <div className="flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Potential Duplicate Mobile Number Detected ({duplicateMatches.length} match)
                      </p>
                      <p className="mt-0.5 text-amber-800">
                        Records are never merged automatically. Review existing patients below before proceeding:
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5 pl-6">
                    {duplicateMatches.map((m) => (
                      <div key={m.patientId} className="flex items-center justify-between text-xs bg-white px-3 py-1.5 rounded border border-amber-200">
                        <span>
                          <strong className="font-mono">{m.patientId}</strong> · {m.fullName} · {m.phone}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenPatient(m.patientId)}
                          className="text-teal-700 font-medium hover:underline"
                        >
                          Open Existing
                        </button>
                      </div>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 pl-6 pt-1 text-xs text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={duplicateAcknowledged}
                      onChange={(e) => setDuplicateAcknowledged(e.target.checked)}
                    />
                    <span>Confirm this is a separate individual sharing the contact number</span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Patient full legal name"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    onBlur={handlePhoneBlur}
                    placeholder="+91 9876543210"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => handleDobChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Age (yrs)</label>
                    <input
                      type="number"
                      min="0"
                      max="130"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      placeholder="Years"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="patient@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Registration Date</label>
                  <input
                    type="date"
                    value={form.registrationDate}
                    onChange={(e) => setForm({ ...form, registrationDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Address (Optional)</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Residential address"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Assign Therapist</label>
                  <select
                    value={form.assignedTherapistId}
                    onChange={(e) => setForm({ ...form, assignedTherapistId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Assign later / Intake pool</option>
                    {therapists.map((t) => (
                      <option key={t.staffId} value={t.staffId}>
                        {t.fullName} ({t.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Consent Status</label>
                  <select
                    value={form.consentStatus}
                    onChange={(e) => setForm({ ...form, consentStatus: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="Consented">Consented (Intake Signed)</option>
                    <option value="Pending">Pending Consent</option>
                    <option value="Withdrawn">Withdrawn</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Referral Source</label>
                  <input
                    type="text"
                    value={form.referralSource}
                    onChange={(e) => setForm({ ...form, referralSource: e.target.value })}
                    placeholder="e.g. General Medicine, Self, School"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Visit</label>
                  <input
                    type="text"
                    value={form.reasonForVisit}
                    onChange={(e) => setForm({ ...form, reasonForVisit: e.target.value })}
                    placeholder="Primary presenting concern"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              {/* Restricted Emergency Contact */}
              <div className="pt-3 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-800 mb-3">
                  Emergency Contact (Stored in Restricted Clinical Subcollection)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={form.emergencyContactName}
                    onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                    placeholder="Contact name"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={form.emergencyContactRelationship}
                    onChange={(e) => setForm({ ...form, emergencyContactRelationship: e.target.value })}
                    placeholder="Relationship"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="tel"
                    value={form.emergencyContactPhone}
                    onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                    placeholder="Emergency phone"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(initialForm);
                    setDuplicateMatches([]);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving to Firestore...'
                    : categoryTab === 'Walk-in'
                    ? 'Register & Add to Walk-in Queue'
                    : 'Register Patient'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right Column: Daily Walk-in Waiting List */}
        <div className="lg:col-span-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Daily Walk-in Waiting List</h3>
              <p className="text-xs text-slate-500 mt-0.5">{formatDisplayDate(todayISODate())}</p>
            </div>

            {todayVisits.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No walk-in visits logged today.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {todayVisits.map((v) => (
                  <div key={v.visitId} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(v.patientId)}
                          className="text-sm font-semibold text-slate-900 hover:text-teal-700 truncate block"
                        >
                          {v.patientName}
                        </button>
                        <p className="text-xs text-slate-500 truncate">
                          {v.patientId} · {v.assignedTherapistName || 'Unassigned'}
                        </p>
                      </div>
                      <StatusText status={v.waitingStatus} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Update status for ${v.patientName}`}
                        value={v.waitingStatus}
                        onChange={(e) => handleVisitStatusUpdate(v.visitId, e.target.value)}
                        className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded bg-slate-50"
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
        </div>
      </div>
    </div>
  );
}
