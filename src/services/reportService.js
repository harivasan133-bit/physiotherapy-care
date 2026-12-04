import {
  collection,
  doc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS, isAdminRole, isClinicalRole, ROLES } from '../firebase/collections.js';
import { handleFirestoreError, OperationType, writeAuditLog } from '../firebase/firestore.js';
import { todayISODate, toJSDate } from '../utils/formatters.js';

export async function fetchDashboardMetrics(userProfile, dateRange = { from: '', to: '' }) {
  const role = userProfile?.role;
  const isFullClinicalReader = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD;
  const canReadClinical = isFullClinicalReader || isClinicalRole(role);
  const canReadBilling = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD || role === ROLES.RECEPTIONIST || role === ROLES.STAFF || role === ROLES.BILLING_STAFF;
  const canReadStaff = isAdminRole(role) || role === ROLES.DEPARTMENT_HEAD || role === ROLES.RECEPTIONIST || role === ROLES.STAFF || isClinicalRole(role);

  const safeFetch = async (colName) => {
    try {
      const snap = await getDocs(collection(db, colName));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn(`Skipped ${colName} metrics:`, err?.message);
      return [];
    }
  };

  const safeClinicalFetch = async (colName) => {
    try {
      const colRef = collection(db, colName);
      const q = isFullClinicalReader
        ? colRef
        : query(colRef, where('therapistUid', '==', auth.currentUser?.uid || userProfile?.uid || ''));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
      console.warn(`Skipped ${colName} metrics:`, err?.message);
      return [];
    }
  };

  const [patients, appointments, followUps, visits, staff, payments, assessments, treatmentPlans] = await Promise.all([
    safeFetch(COLLECTIONS.PATIENTS),
    safeFetch(COLLECTIONS.APPOINTMENTS),
    safeFetch(COLLECTIONS.FOLLOW_UPS),
    safeFetch(COLLECTIONS.VISITS),
    canReadStaff ? safeFetch(COLLECTIONS.STAFF) : Promise.resolve([]),
    canReadBilling ? safeFetch(COLLECTIONS.PAYMENTS) : Promise.resolve([]),
    canReadClinical ? safeClinicalFetch(COLLECTIONS.ASSESSMENTS) : Promise.resolve([]),
    canReadClinical ? safeClinicalFetch(COLLECTIONS.TREATMENT_PLANS) : Promise.resolve([]),
  ]);

  const inRange = (dateStr) => {
    if (!dateStr) return true;
    if (dateRange.from && dateStr < dateRange.from) return false;
    if (dateRange.to && dateStr > dateRange.to) return false;
    return true;
  };

  const today = todayISODate();
  const filteredPatients = patients.filter((p) => inRange(p.registrationDate));
  const filteredAppts = appointments.filter((a) => inRange(a.appointmentDate));
  const filteredPayments = payments.filter((p) => inRange(p.paymentDate));

  const therapists = staff.filter((s) => s.isClinical && s.accountStatus !== 'Inactive');

  const kpis = {
    totalPatients: filteredPatients.length,
    newPatientsToday: patients.filter((p) => p.registrationDate === today && p.registrationType === 'New').length,
    existingPatients: filteredPatients.filter((p) => p.registrationType === 'Existing').length,
    walkInPatients: filteredPatients.filter((p) => p.registrationType === 'Walk-in').length,
    activePatients: filteredPatients.filter((p) => p.status === 'Active').length,
    archivedPatients: filteredPatients.filter((p) => p.status === 'Archived').length,
    todayAppointments: appointments.filter((a) => a.appointmentDate === today).length,
    completedAppointments: filteredAppts.filter((a) => a.status === 'Completed').length,
    cancelledAppointments: filteredAppts.filter((a) => a.status === 'Cancelled').length,
    noShowAppointments: filteredAppts.filter((a) => a.status === 'No Show').length,
    totalTherapists: therapists.length,
    activeTreatmentPlans: treatmentPlans.filter((t) => ['In Progress', 'Under Review'].includes(t.status)).length,
    completedTreatmentPlans: treatmentPlans.filter((t) => t.status === 'Completed').length,
    totalAssessments: assessments.length,
    pendingFollowUps: followUps.filter((f) => f.status === 'Pending').length,
    waitingWalkIns: visits.filter((v) => v.visitDate === today && v.waitingStatus === 'Waiting').length,
    todayCollections: payments
      .filter((p) => p.paymentDate === today && p.paymentStatus !== 'Refunded')
      .reduce((acc, p) => acc + Number(p.amountPaid || 0), 0),
    totalCollections: filteredPayments
      .filter((p) => p.paymentStatus !== 'Refunded')
      .reduce((acc, p) => acc + Number(p.amountPaid || 0), 0),
    outstandingBalances: filteredPayments
      .filter((p) => p.paymentStatus !== 'Refunded')
      .reduce((acc, p) => acc + Number(p.balance || 0), 0),
  };

  // Monthly registrations chart
  const regByMonth = {};
  filteredPatients.forEach((p) => {
    const dt = p.registrationDate ? p.registrationDate.slice(0, 7) : toJSDate(p.createdAt)?.toISOString().slice(0, 7);
    if (!dt) return;
    regByMonth[dt] = (regByMonth[dt] || 0) + 1;
  });
  const monthlyRegistrations = Object.entries(regByMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, count]) => ({ month, registrations: count }));

  // Daily appointments (last 7 active dates)
  const apptByDay = {};
  filteredAppts.forEach((a) => {
    const d = a.appointmentDate;
    if (!d) return;
    if (!apptByDay[d]) apptByDay[d] = { date: d.slice(5), fullDate: d, total: 0, completed: 0, cancelled: 0 };
    apptByDay[d].total += 1;
    if (a.status === 'Completed') apptByDay[d].completed += 1;
    if (a.status === 'Cancelled' || a.status === 'No Show') apptByDay[d].cancelled += 1;
  });
  const dailyAppointments = Object.values(apptByDay)
    .sort((a, b) => a.fullDate.localeCompare(b.fullDate))
    .slice(-7);

  // Monthly revenue
  const revByMonth = {};
  filteredPayments
    .filter((p) => p.paymentStatus !== 'Refunded')
    .forEach((p) => {
      const m = (p.paymentDate || '').slice(0, 7);
      if (!m) return;
      revByMonth[m] = (revByMonth[m] || 0) + Number(p.amountPaid || 0);
    });
  const monthlyRevenue = Object.entries(revByMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, amount]) => ({ month, revenue: Math.round(amount * 100) / 100 }));

  // Therapist workload
  const workloadMap = {};
  therapists.forEach((t) => {
    workloadMap[t.staffId] = { name: t.fullName.replace(/^Dr\.\s*/i, ''), appointments: 0 };
  });
  filteredAppts.forEach((a) => {
    const key = a.therapistId;
    if (!key) return;
    if (!workloadMap[key]) {
      workloadMap[key] = { name: a.therapistName || key, appointments: 0 };
    }
    workloadMap[key].appointments += 1;
  });
  const therapistWorkload = Object.values(workloadMap).slice(0, 8);

  // Patient category distribution
  const categoryCounts = [
    { name: 'New', value: filteredPatients.filter((p) => p.registrationType === 'New').length },
    { name: 'Existing', value: filteredPatients.filter((p) => p.registrationType === 'Existing').length },
    { name: 'Walk-in', value: filteredPatients.filter((p) => p.registrationType === 'Walk-in').length },
  ].filter((item) => item.value > 0);

  // Payment status distribution
  const paymentStatusDist = [
    { name: 'Paid', value: filteredPayments.filter((p) => p.paymentStatus === 'Paid').length },
    { name: 'Partially Paid', value: filteredPayments.filter((p) => p.paymentStatus === 'Partially Paid').length },
    { name: 'Unpaid', value: filteredPayments.filter((p) => p.paymentStatus === 'Unpaid').length },
    { name: 'Refunded', value: filteredPayments.filter((p) => p.paymentStatus === 'Refunded').length },
  ].filter((item) => item.value > 0);

  return {
    kpis,
    charts: {
      monthlyRegistrations,
      dailyAppointments,
      monthlyRevenue,
      therapistWorkload,
      categoryCounts,
      paymentStatusDist,
    },
    raw: {
      patients: filteredPatients,
      appointments: filteredAppts,
      payments: filteredPayments,
      followUps,
      visits,
      staff,
    },
  };
}

export async function getAuditLogs(maxCount = 100) {
  try {
    const q = query(collection(db, COLLECTIONS.AUDIT_LOGS), orderBy('timestamp', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.AUDIT_LOGS);
    return [];
  }
}

export async function saveDepartmentSettings(settingsData, actor) {
  const path = `${COLLECTIONS.DEPARTMENT_SETTINGS}/general`;
  try {
    const payload = {
      ...settingsData,
      settingId: 'general',
      defaultAppointmentDuration: Number(settingsData.defaultAppointmentDuration || 45),
      defaultConsultationFee: Number(settingsData.defaultConsultationFee || 800),
      updatedBy: auth.currentUser?.uid,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, COLLECTIONS.DEPARTMENT_SETTINGS, 'general'), payload);
    await writeAuditLog({
      actor,
      action: 'DEPARTMENT_SETTINGS_UPDATED',
      resourceType: 'departmentSettings',
      resourceId: 'general',
      details: `Updated department settings (${payload.departmentName})`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
