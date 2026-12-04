const ROUTE_TO_SLUG = {
  registration: 'registration',
  dashboard: 'dashboard',
  patients: 'patients',
  appointments: 'appointments',
  followUps: 'follow-ups',
  staff: 'staff',
  assessments: 'assessments',
  treatmentPlans: 'treatment-plans',
  therapySessions: 'therapy-sessions',
  clinicalNotes: 'clinical-notes',
  groupTherapy: 'group-therapy',
  billing: 'billing',
  documents: 'documents',
  reports: 'reports',
  auditLogs: 'audit-logs',
  userAccess: 'user-access',
  settings: 'settings',
};

const SLUG_TO_ROUTE = Object.entries(ROUTE_TO_SLUG).reduce((acc, [key, slug]) => {
  acc[slug] = key;
  return acc;
}, {});

SLUG_TO_ROUTE['therapists'] = 'staff';
SLUG_TO_ROUTE['followups'] = 'followUps';
SLUG_TO_ROUTE['treatmentplans'] = 'treatmentPlans';
SLUG_TO_ROUTE['therapysessions'] = 'therapySessions';
SLUG_TO_ROUTE['clinicalnotes'] = 'clinicalNotes';
SLUG_TO_ROUTE['grouptherapy'] = 'groupTherapy';
SLUG_TO_ROUTE['auditlogs'] = 'auditLogs';
SLUG_TO_ROUTE['useraccess'] = 'userAccess';

function parseSegments(rawSegments) {
  const segments = rawSegments.filter(Boolean);
  if (segments.length === 0) {
    return { portal: 'staff', routeKey: null, patientId: null, isExplicitAdmin: false };
  }

  const first = segments[0].toLowerCase();
  if (first === 'admin' || first === 'admin-login') {
    const rest = segments.slice(1);
    if (rest.length === 0 || rest[0].toLowerCase() === 'login') {
      return { portal: 'admin', routeKey: null, patientId: null, isExplicitAdmin: true };
    }
    const slug = rest[0].toLowerCase();
    const routeKey = SLUG_TO_ROUTE[slug] || null;
    const patientId = routeKey === 'patients' && rest[1] ? decodeURIComponent(rest[1]) : null;
    return { portal: 'admin', routeKey, patientId, isExplicitAdmin: true };
  }

  if (first === 'staff' || first === 'staff-login') {
    const rest = segments.slice(1);
    if (rest.length === 0 || rest[0].toLowerCase() === 'login') {
      return { portal: 'staff', routeKey: null, patientId: null, isExplicitAdmin: false };
    }
    const slug = rest[0].toLowerCase();
    const routeKey = SLUG_TO_ROUTE[slug] || null;
    const patientId = routeKey === 'patients' && rest[1] ? decodeURIComponent(rest[1]) : null;
    return { portal: 'staff', routeKey, patientId, isExplicitAdmin: false };
  }

  const slug = first;
  const routeKey = SLUG_TO_ROUTE[slug] || null;
  const patientId = routeKey === 'patients' && segments[1] ? decodeURIComponent(segments[1]) : null;
  return { portal: 'staff', routeKey, patientId, isExplicitAdmin: false };
}

export function parseLocationUrl() {
  if (typeof window === 'undefined') {
    return { portal: 'staff', routeKey: null, patientId: null, isExplicitAdmin: false };
  }

  const hash = (window.location.hash || '').trim();
  if (hash.startsWith('#/')) {
    const hashParsed = parseSegments(hash.slice(2).split('/'));
    return hashParsed;
  }

  const pathname = (window.location.pathname || '/').trim();
  return parseSegments(pathname.split('/'));
}

export function buildPortalPath({ portal, isAuthenticated, routeKey, patientId }) {
  const base = portal === 'admin' ? '/admin' : '/staff';

  if (!isAuthenticated) {
    return portal === 'admin' ? '/admin' : '/';
  }

  if (patientId) {
    return `${base}/patients/${encodeURIComponent(patientId)}`;
  }

  const slug = ROUTE_TO_SLUG[routeKey] || (portal === 'admin' ? 'dashboard' : 'registration');
  return `${base}/${slug}`;
}
