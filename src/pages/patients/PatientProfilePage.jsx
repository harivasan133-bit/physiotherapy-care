import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, Save, ShieldCheck, CalendarPlus } from 'lucide-react';
import {
  getEmergencyContact,
  getPatientById,
  saveEmergencyContact,
  updatePatient,
} from '../../services/patientService.js';
import { getPatientAppointments, getFollowUps } from '../../services/appointmentService.js';
import { getAssessments } from '../../services/assessmentService.js';
import { getTreatmentPlans } from '../../services/treatmentPlanService.js';
import { getClinicalNotes, getTherapySessions } from '../../services/therapySessionService.js';
import { getPayments } from '../../services/paymentService.js';
import { getAllDocuments, downloadDocumentRecord } from '../../services/documentService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { isAdminRole, isClinicalRole, ROLES } from '../../firebase/collections.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatCurrency, formatDateTime, formatDisplayDate } from '../../utils/formatters.js';
import { exportCompletePatientReportPDF } from '../../utils/pdfGenerator.js';
import { useToast } from '../../context/ToastContext.jsx';
import StatusText from '../../components/common/StatusText.jsx';
import Modal from '../../components/common/Modal.jsx';
import PatientVideosSection from './PatientVideosSection.jsx';

const TABS = [
  { key: 'personal', label: 'Personal Info' },
  { key: 'medical', label: 'Medical History' },
  { key: 'appointments', label: 'Appointments' },
  { key: 'assessments', label: 'Assessments', clinicalOnly: true },
  { key: 'plans', label: 'Treatment Plans', clinicalOnly: true },
  { key: 'sessions', label: 'Therapy Sessions', clinicalOnly: true },
  { key: 'notes', label: 'Clinical Notes', clinicalOnly: true },
  { key: 'payments', label: 'Payments', billingAllowed: true },
  { key: 'documents', label: 'Documents' },
  { key: 'followUps', label: 'Follow-ups' },
  { key: 'videos', label: 'Patient Videos' },
];

export default function PatientProfilePage({
  patientId,
  userProfile,
  departmentSettings,
  onBack,
  onBookAppointment,
}) {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('personal');
  const [loading, setLoading] = useState(true);
  const [patient, setPatient] = useState(null);
  const [emergencyContact, setEmergencyContact] = useState(null);
  const [therapists, setTherapists] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [plans, setPlans] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [notes, setNotes] = useState([]);
  const [payments, setPayments] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [followUps, setFollowUps] = useState([]);

  const [editForm, setEditForm] = useState(null);
  const [emForm, setEmForm] = useState({ contactName: '', relationship: '', phone: '' });
  const [saving, setSaving] = useState(false);

  // PDF Export Modal
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [exportSections, setExportSections] = useState([
    'profile',
    'appointments',
    'assessments',
    'treatmentPlans',
    'sessions',
    'notes',
    'payments',
  ]);
  const [exportDates, setExportDates] = useState({ from: '', to: '' });
  const [exporting, setExporting] = useState(false);

  const role = userProfile?.role;
  const canSeeClinical = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD || isClinicalRole(role);
  const canSeeBilling = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD || role === ROLES.RECEPTIONIST || role === ROLES.BILLING_STAFF;
  const canEditProfile = isAdminRole(role) || role === ROLES.RECEPTIONIST || isClinicalRole(role);

  const loadAllProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const p = await getPatientById(patientId);
      setPatient(p);
      if (!p) {
        setLoading(false);
        return;
      }
      setEditForm({
        fullName: p.fullName || '',
        dateOfBirth: p.dateOfBirth || '',
        age: p.age ?? '',
        gender: p.gender || 'Prefer not to say',
        phone: p.phone || '',
        email: p.email || '',
        address: p.address || '',
        consentStatus: p.consentStatus || 'Consented',
        assignedTherapistId: p.assignedTherapistId || '',
        reasonForVisit: p.reasonForVisit || '',
        referralSource: p.referralSource || '',
        medicalHistorySummary: p.medicalHistorySummary || '',
        status: p.status || 'Active',
      });

      const [em, staffList, appts, fups, docs] = await Promise.all([
        getEmergencyContact(patientId).catch(() => null),
        role !== ROLES.BILLING_STAFF ? getStaffDirectory().catch(() => []) : Promise.resolve([]),
        getPatientAppointments(patientId).catch(() => []),
        getFollowUps().catch(() => []),
        getAllDocuments(userProfile).catch(() => []),
      ]);

      setEmergencyContact(em);
      if (em) {
        setEmForm({
          contactName: em.contactName || '',
          relationship: em.relationship || '',
          phone: em.phone || '',
        });
      }
      setTherapists(staffList.filter((s) => s.isClinical));
      setAppointments(appts);
      setFollowUps(fups.filter((f) => f.patientId === patientId));
      setDocuments(docs.filter((d) => d.patientId === patientId));

      if (canSeeClinical) {
        const [asmtList, planList, sesList, noteList] = await Promise.all([
          getAssessments(userProfile).catch(() => []),
          getTreatmentPlans(userProfile).catch(() => []),
          getTherapySessions(userProfile).catch(() => []),
          getClinicalNotes(userProfile).catch(() => []),
        ]);
        setAssessments(asmtList.filter((a) => a.patientId === patientId));
        setPlans(planList.filter((pl) => pl.patientId === patientId));
        setSessions(sesList.filter((s) => s.patientId === patientId));
        setNotes(noteList.filter((n) => n.patientId === patientId));
      }

      if (canSeeBilling) {
        const payList = await getPayments().catch(() => []);
        setPayments(payList.filter((py) => py.patientId === patientId));
      }
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [patientId, userProfile, role, canSeeClinical, canSeeBilling, addToast]);

  useEffect(() => {
    loadAllProfileData();
  }, [loadAllProfileData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!editForm.fullName.trim() || !editForm.phone.trim()) {
      addToast('Full name and phone are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const selectedTherapist = therapists.find((t) => t.staffId === editForm.assignedTherapistId);
      await updatePatient(
        patientId,
        {
          fullName: editForm.fullName.trim(),
          dateOfBirth: editForm.dateOfBirth,
          age: editForm.age !== '' ? Number(editForm.age) : null,
          gender: editForm.gender,
          phone: editForm.phone.trim(),
          email: editForm.email.trim(),
          address: editForm.address.trim(),
          consentStatus: editForm.consentStatus,
          assignedTherapistId: selectedTherapist?.staffId || editForm.assignedTherapistId || '',
          assignedTherapistUid: selectedTherapist?.uid || patient.assignedTherapistUid || '',
          assignedTherapistName: selectedTherapist?.fullName || patient.assignedTherapistName || '',
          reasonForVisit: editForm.reasonForVisit.trim(),
          referralSource: editForm.referralSource.trim(),
          medicalHistorySummary: editForm.medicalHistorySummary.trim(),
          status: editForm.status,
        },
        userProfile
      );

      if (emForm.contactName.trim() && emForm.phone.trim()) {
        await saveEmergencyContact(patientId, emForm);
      }

      addToast('Patient profile saved.');
      await loadAllProfileData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      await exportCompletePatientReportPDF({
        patient,
        emergencyContact,
        appointments,
        assessments,
        treatmentPlans: plans,
        sessions,
        clinicalNotes: notes,
        payments,
        followUps,
        selectedSections: exportSections,
        dateRange: exportDates,
        actor: userProfile,
        settings: departmentSettings,
      });
      addToast('Patient record PDF downloaded and logged.');
      setPdfModalOpen(false);
    } catch (err) {
      addToast(err?.message || 'Unable to generate PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const visibleTabs = TABS.filter((t) => {
    if (t.clinicalOnly && !canSeeClinical) return false;
    if (t.billingAllowed && !canSeeBilling) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <p className="text-sm font-semibold text-slate-900">Patient Record Not Found</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg"
        >
          Back to Patient Registry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Back to patients"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">{patient.fullName}</h2>
              <span className="font-mono text-xs text-teal-800 font-semibold">{patient.patientId}</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {patient.age ?? '—'} yrs · {patient.gender} · {patient.phone} · Category: {patient.registrationType} ·{' '}
              Therapist: {patient.assignedTherapistName || 'Unassigned'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StatusText status={patient.consentStatus} />
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <StatusText status={patient.status} />
          {onBookAppointment && role !== ROLES.BILLING_STAFF && (
            <button
              type="button"
              onClick={() => onBookAppointment(patient)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Book Appointment</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* 10-Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        {activeTab === 'personal' && editForm && (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  disabled={!canEditProfile}
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  disabled={!canEditProfile}
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  disabled={!canEditProfile}
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth</label>
                <input
                  type="date"
                  disabled={!canEditProfile}
                  value={editForm.dateOfBirth}
                  onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                <select
                  disabled={!canEditProfile}
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Consent Status</label>
                <select
                  disabled={!canEditProfile}
                  value={editForm.consentStatus}
                  onChange={(e) => setEditForm({ ...editForm, consentStatus: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="Consented">Consented</option>
                  <option value="Pending">Pending</option>
                  <option value="Withdrawn">Withdrawn</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Therapist</label>
                <select
                  disabled={!canEditProfile}
                  value={editForm.assignedTherapistId}
                  onChange={(e) => setEditForm({ ...editForm, assignedTherapistId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="">Unassigned</option>
                  {therapists.map((t) => (
                    <option key={t.staffId} value={t.staffId}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  disabled={!canEditProfile}
                  value={editForm.address}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
            </div>

            {role !== ROLES.BILLING_STAFF && (
              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-4 h-4 text-teal-700" />
                  <h4 className="text-xs font-semibold text-slate-800">Restricted Emergency Contact</h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    disabled={!canEditProfile}
                    value={emForm.contactName}
                    onChange={(e) => setEmForm({ ...emForm, contactName: e.target.value })}
                    placeholder="Contact name"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                  <input
                    type="text"
                    disabled={!canEditProfile}
                    value={emForm.relationship}
                    onChange={(e) => setEmForm({ ...emForm, relationship: e.target.value })}
                    placeholder="Relationship"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                  <input
                    type="tel"
                    disabled={!canEditProfile}
                    value={emForm.phone}
                    onChange={(e) => setEmForm({ ...emForm, phone: e.target.value })}
                    placeholder="Emergency phone"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>
            )}

            {canEditProfile && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            )}
          </form>
        )}

        {activeTab === 'medical' && editForm && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Visit / Referral Source</label>
              <p className="text-sm text-slate-800 mb-3">
                {patient.reasonForVisit || 'Not recorded'} · Referral: {patient.referralSource || 'Self'}
              </p>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Medical & Psychiatric Background Summary
              </label>
              <textarea
                rows={6}
                disabled={!canEditProfile}
                value={editForm.medicalHistorySummary}
                onChange={(e) => setEditForm({ ...editForm, medicalHistorySummary: e.target.value })}
                placeholder="Relevant medical background, prior consultations, allergies, or family history..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
            {canEditProfile && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
              >
                {saving ? 'Saving...' : 'Save History'}
              </button>
            )}
          </form>
        )}

        {activeTab === 'appointments' && (
          <div className="space-y-3">
            {appointments.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No appointments recorded for this patient.</p>
            ) : (
              appointments.map((a) => (
                <div key={a.appointmentId} className="p-3.5 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatDisplayDate(a.appointmentDate)} · {a.startTime}–{a.endTime}
                    </p>
                    <p className="text-xs text-slate-500">
                      {a.appointmentId} · {a.consultationType} · {a.therapistName || a.therapistId}
                    </p>
                  </div>
                  <StatusText status={a.status} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'assessments' && (
          <div className="space-y-3">
            {assessments.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No psychological assessments recorded.</p>
            ) : (
              assessments.map((a) => (
                <div key={a.assessmentId} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      {a.assessmentType} ({a.instrument || 'Clinical'})
                    </span>
                    <StatusText status={a.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {formatDisplayDate(a.assessmentDate)} · Clinician: {a.therapistName} · Score:{' '}
                    <span className="font-mono font-semibold text-slate-800">{a.score ?? 'N/A'}</span>
                  </p>
                  {a.interpretation && <p className="text-xs text-slate-700">{a.interpretation}</p>}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'plans' && (
          <div className="space-y-3">
            {plans.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No treatment plans created yet.</p>
            ) : (
              plans.map((p) => (
                <div key={p.planId} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      {p.planId} · {p.therapyMethods || 'Treatment Plan'}
                    </span>
                    <StatusText status={p.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Start: {formatDisplayDate(p.startDate)} · Review: {formatDisplayDate(p.reviewDate)} · {p.sessionFrequency}
                  </p>
                  <p className="text-xs text-slate-700">{p.shortTermGoals || p.objectives}</p>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'sessions' && (
          <div className="space-y-3">
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No therapy sessions recorded.</p>
            ) : (
              sessions.map((s) => (
                <div key={s.sessionId} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      {formatDisplayDate(s.sessionDate)} · {s.sessionType} ({s.noteFormat})
                    </span>
                    <StatusText status={s.status} />
                  </div>
                  <p className="text-xs text-slate-500">Therapist: {s.therapistName || s.therapistId}</p>
                  {s.interventionsUsed && <p className="text-xs text-slate-700">Interventions: {s.interventionsUsed}</p>}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-3">
            {notes.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No clinical notes recorded.</p>
            ) : (
              notes.map((n) => (
                <div key={n.noteId} className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      {n.title} · {n.noteType}
                    </span>
                    <StatusText status={n.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Author: {n.authorName} · {formatDateTime(n.updatedAt)}
                  </p>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">{n.content}</p>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="space-y-3">
            {payments.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No billing transactions recorded.</p>
            ) : (
              payments.map((py) => (
                <div key={py.paymentId} className="p-3.5 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 font-mono">
                      {py.receiptNumber} · {formatDisplayDate(py.paymentDate)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Method: {py.paymentMethod} · Total: {formatCurrency(py.totalAmount)} · Paid:{' '}
                      {formatCurrency(py.amountPaid)} · Balance: {formatCurrency(py.balance)}
                    </p>
                  </div>
                  <StatusText status={py.paymentStatus} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-3">
            {documents.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No private documents uploaded for this patient. Upload files from the Documents module.
              </p>
            ) : (
              documents.map((d) => (
                <div key={d.documentId} className="p-3.5 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{d.fileName}</p>
                    <p className="text-xs text-slate-500">
                      {d.documentCategory} · {d.accessClassification} · Uploaded by {d.uploadedByName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadDocumentRecord(d, userProfile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'followUps' && (
          <div className="space-y-3">
            {followUps.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No follow-ups scheduled for this patient.</p>
            ) : (
              followUps.map((f) => (
                <div key={f.followUpId} className="p-3.5 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{formatDisplayDate(f.followUpDate)}</p>
                    <p className="text-xs text-slate-500">
                      Therapist: {f.therapistName || f.therapistId} · {f.remarks || 'Routine follow-up'}
                    </p>
                  </div>
                  <StatusText status={f.status} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'videos' && <PatientVideosSection patient={patient} userProfile={userProfile} />}
      </div>

      {/* Patient Record PDF Export Modal */}
      <Modal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        title="Download Authorized Patient Record (PDF)"
        subtitle="Select sections and optional date range. Exports follow role permissions and patient consent."
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">From Date (Optional)</label>
              <input
                type="date"
                value={exportDates.from}
                onChange={(e) => setExportDates({ ...exportDates, from: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">To Date (Optional)</label>
              <input
                type="date"
                value={exportDates.to}
                onChange={(e) => setExportDates({ ...exportDates, to: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-800">Sections Included</p>
            {[
              { id: 'profile', label: 'Patient Profile & Demographics', allow: true },
              { id: 'appointments', label: 'Appointment & Follow-up History', allow: true },
              { id: 'assessments', label: 'Psychological Assessments', allow: canSeeClinical },
              { id: 'treatmentPlans', label: 'Treatment Plans', allow: canSeeClinical },
              { id: 'sessions', label: 'Therapy Session Logs', allow: canSeeClinical },
              { id: 'notes', label: 'Clinical Progress Notes', allow: canSeeClinical },
              { id: 'payments', label: 'Billing & Payment History', allow: canSeeBilling },
            ]
              .filter((s) => s.allow)
              .map((sec) => (
                <label key={sec.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportSections.includes(sec.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setExportSections((prev) => [...prev, sec.id]);
                      } else {
                        setExportSections((prev) => prev.filter((x) => x !== sec.id));
                      }
                    }}
                  />
                  <span>{sec.label}</span>
                </label>
              ))}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setPdfModalOpen(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={exporting || exportSections.length === 0}
              className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {exporting ? 'Generating PDF...' : 'Download PDF'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
