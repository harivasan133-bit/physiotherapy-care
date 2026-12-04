export const COLLECTIONS = {
  USERS: 'users',
  ADMINS: 'admins',
  STAFF_INVITES: 'staffInvites',
  STAFF: 'staff',
  COUNTERS: 'counters',
  PATIENTS: 'patients',
  APPOINTMENTS: 'appointments',
  THERAPIST_SLOTS: 'therapistSlots',
  VISITS: 'visits',
  ASSESSMENTS: 'assessments',
  TREATMENT_PLANS: 'treatmentPlans',
  THERAPY_SESSIONS: 'therapySessions',
  CLINICAL_NOTES: 'clinicalNotes',
  PAYMENTS: 'payments',
  FOLLOW_UPS: 'followUps',
  THERAPY_GROUPS: 'therapyGroups',
  GROUP_SESSIONS: 'groupSessions',
  GROUP_ATTENDANCE: 'groupAttendance',
  DOCUMENTS: 'documents',
  REFERRALS: 'referrals',
  DISCHARGES: 'discharges',
  NOTIFICATIONS: 'notifications',
  AUDIT_LOGS: 'auditLogs',
  DEPARTMENT_SETTINGS: 'departmentSettings',
};

export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  DEPARTMENT_ADMIN: 'Department Admin',
  DEPARTMENT_HEAD: 'Department Head',
  RECEPTIONIST: 'Receptionist',
  PSYCHOTHERAPIST: 'Psychotherapist',
  CLINICAL_PSYCHOLOGIST: 'Clinical Psychologist',
  PSYCHIATRIST: 'Psychiatrist',
  BILLING_STAFF: 'Billing Staff',
  PENDING: 'Pending',
};

export const ALL_STAFF_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.DEPARTMENT_ADMIN,
  ROLES.DEPARTMENT_HEAD,
  ROLES.RECEPTIONIST,
  ROLES.PSYCHOTHERAPIST,
  ROLES.CLINICAL_PSYCHOLOGIST,
  ROLES.PSYCHIATRIST,
  ROLES.BILLING_STAFF,
];

export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.DEPARTMENT_ADMIN];
export const CLINICAL_ROLES = [
  ROLES.PSYCHOTHERAPIST,
  ROLES.CLINICAL_PSYCHOLOGIST,
  ROLES.PSYCHIATRIST,
];

export const BOOTSTRAPPED_ADMIN_EMAIL = 'harivasan133@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = ['harivasan133@gmail.com', 'psychocare@gamil.com'];

export function isAdminRole(role) {
  return ADMIN_ROLES.includes(role);
}

export function isClinicalRole(role) {
  return CLINICAL_ROLES.includes(role);
}

export function hasModuleAccess(role, moduleKey) {
  if (!role || role === ROLES.PENDING) return false;
  if (isAdminRole(role)) return true;

  const matrix = {
    dashboard: [
      ROLES.DEPARTMENT_HEAD,
      ROLES.RECEPTIONIST,
      ...CLINICAL_ROLES,
      ROLES.BILLING_STAFF,
    ],
    registration: [ROLES.RECEPTIONIST, ...CLINICAL_ROLES],
    patients: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ...CLINICAL_ROLES, ROLES.BILLING_STAFF],
    appointments: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ...CLINICAL_ROLES],
    followUps: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ...CLINICAL_ROLES],
    staff: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ...CLINICAL_ROLES],
    assessments: [ROLES.DEPARTMENT_HEAD, ...CLINICAL_ROLES],
    treatmentPlans: [ROLES.DEPARTMENT_HEAD, ...CLINICAL_ROLES],
    therapySessions: [ROLES.DEPARTMENT_HEAD, ...CLINICAL_ROLES],
    clinicalNotes: [ROLES.DEPARTMENT_HEAD, ...CLINICAL_ROLES],
    groupTherapy: [ROLES.DEPARTMENT_HEAD, ...CLINICAL_ROLES],
    billing: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ROLES.BILLING_STAFF],
    documents: [ROLES.DEPARTMENT_HEAD, ROLES.RECEPTIONIST, ...CLINICAL_ROLES, ROLES.BILLING_STAFF],
    reports: [ROLES.DEPARTMENT_HEAD, ROLES.BILLING_STAFF],
    auditLogs: [ROLES.DEPARTMENT_HEAD],
    settings: [],
    userAccess: [],
  };

  return (matrix[moduleKey] || []).includes(role);
}
