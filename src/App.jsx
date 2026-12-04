import { useCallback, useEffect, useState } from 'react';
import { Building2, ShieldAlert, ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from './context/AuthContext.jsx';
import { hasModuleAccess, isAdminRole, ROLES } from './firebase/collections.js';
import { buildPortalPath, parseLocationUrl } from './utils/portalRoutes.js';
import AppShell from './components/layout/AppShell.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import PendingActivationPage from './pages/auth/PendingActivationPage.jsx';
import UserProfileModal from './pages/auth/UserProfileModal.jsx';
import DashboardPage from './pages/admin/DashboardPage.jsx';
import AuditLogsPage from './pages/admin/AuditLogsPage.jsx';
import UserAccessPage from './pages/admin/UserAccessPage.jsx';
import RegistrationCounterPage from './pages/patients/RegistrationCounterPage.jsx';
import PatientsPage from './pages/patients/PatientsPage.jsx';
import PatientProfilePage from './pages/patients/PatientProfilePage.jsx';
import AppointmentsPage from './pages/appointments/AppointmentsPage.jsx';
import FollowUpsPage from './pages/appointments/FollowUpsPage.jsx';
import StaffPage from './pages/staff/StaffPage.jsx';
import AssessmentsPage from './pages/assessments/AssessmentsPage.jsx';
import TreatmentPlansPage from './pages/treatmentPlans/TreatmentPlansPage.jsx';
import TherapySessionsPage from './pages/therapySessions/TherapySessionsPage.jsx';
import ClinicalNotesPage from './pages/therapySessions/ClinicalNotesPage.jsx';
import GroupTherapyPage from './pages/therapySessions/GroupTherapyPage.jsx';
import BillingPage from './pages/billing/BillingPage.jsx';
import DocumentsPage from './pages/documents/DocumentsPage.jsx';
import ReportsPage from './pages/reports/ReportsPage.jsx';
import SettingsPage from './pages/settings/SettingsPage.jsx';

function getDefaultRouteForPortal(portal, role) {
  if (portal === 'admin' && isAdminRole(role)) {
    return 'dashboard';
  }
  if (hasModuleAccess(role, 'registration')) {
    return 'registration';
  }
  return 'dashboard';
}

export default function App() {
  const {
    firebaseUser,
    userProfile,
    departmentSettings,
    setDepartmentSettings,
    loading,
    authError,
    refreshProfile,
    signOut,
  } = useAuth();

  const [initialUrl] = useState(() => parseLocationUrl());
  const [portalMode, setPortalMode] = useState(initialUrl.portal);
  const [activeRoute, setActiveRoute] = useState(
    initialUrl.routeKey || (initialUrl.portal === 'admin' ? 'dashboard' : 'registration')
  );
  const [selectedPatientId, setSelectedPatientId] = useState(initialUrl.patientId || null);
  const [preselectedPatientForAppt, setPreselectedPatientForAppt] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const pushUrl = useCallback((path, replace = false) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname === path && !window.location.hash) return;
    if (replace) {
      window.history.replaceState(null, '', path);
    } else {
      window.history.pushState(null, '', path);
    }
  }, []);

  const handlePortalChange = useCallback(
    (nextPortal) => {
      const normalized = nextPortal === 'admin' ? 'admin' : 'staff';
      const nextRoute = getDefaultRouteForPortal(normalized, userProfile?.role);
      setPortalMode(normalized);
      setSelectedPatientId(null);
      setActiveRoute(nextRoute);

      const isActiveWorkspace = Boolean(firebaseUser && userProfile?.isActive && userProfile.role !== ROLES.PENDING);
      const nextPath = buildPortalPath({
        portal: normalized,
        isAuthenticated: isActiveWorkspace,
        routeKey: nextRoute,
        patientId: null,
      });
      pushUrl(nextPath, false);
    },
    [firebaseUser, userProfile, pushUrl]
  );

  useEffect(() => {
    const syncFromUrl = () => {
      const parsed = parseLocationUrl();
      setPortalMode(parsed.portal);
      setSelectedPatientId(parsed.patientId || null);
      if (parsed.routeKey) {
        setActiveRoute(parsed.routeKey);
      } else {
        setActiveRoute(getDefaultRouteForPortal(parsed.portal, userProfile?.role));
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, [userProfile]);

  const canAccessRoute = useCallback(
    (routeKey) => {
      if (!userProfile?.role) return false;
      const isUserAdmin = isAdminRole(userProfile.role);
      if (routeKey === 'userAccess' || routeKey === 'settings' || routeKey === 'auditLogs') {
        return portalMode === 'admin' && isUserAdmin;
      }
      return hasModuleAccess(userProfile.role, routeKey);
    },
    [userProfile, portalMode]
  );

  useEffect(() => {
    if (userProfile?.isActive && userProfile.role !== ROLES.PENDING) {
      if (!canAccessRoute(activeRoute)) {
        const fallbackRoute = getDefaultRouteForPortal(portalMode, userProfile.role);
        setActiveRoute(fallbackRoute);
      }
    }
  }, [userProfile, activeRoute, portalMode, canAccessRoute]);

  useEffect(() => {
    if (loading || typeof window === 'undefined') return;

    if (!firebaseUser) {
      document.title = portalMode === 'admin' ? 'Admin Portal | PsychoCare' : 'Staff Main Portal | PsychoCare';
      const currentPath = window.location.pathname;
      if (portalMode === 'admin' && currentPath !== '/admin') {
        pushUrl('/admin', true);
      } else if (portalMode === 'staff' && currentPath !== '/' && currentPath !== '/staff') {
        pushUrl('/', true);
      }
      return;
    }

    if (userProfile?.isActive && userProfile.role !== ROLES.PENDING) {
      if (portalMode === 'admin' && !isAdminRole(userProfile.role)) {
        document.title = 'Admin Access Restricted | PsychoCare';
        pushUrl('/admin', true);
        return;
      }
      document.title = portalMode === 'admin' ? 'Admin Console | PsychoCare' : 'Staff Main Portal | PsychoCare';
      const expectedPath = buildPortalPath({
        portal: portalMode,
        isAuthenticated: true,
        routeKey: activeRoute,
        patientId: selectedPatientId,
      });
      if (window.location.pathname !== expectedPath || window.location.hash) {
        pushUrl(expectedPath, true);
      }
    }
  }, [loading, firebaseUser, userProfile, portalMode, activeRoute, selectedPatientId, pushUrl]);

  const handleNavigate = useCallback(
    (routeKey) => {
      if (!canAccessRoute(routeKey)) return;
      setSelectedPatientId(null);
      setActiveRoute(routeKey);
      const nextPath = buildPortalPath({
        portal: portalMode,
        isAuthenticated: true,
        routeKey,
        patientId: null,
      });
      pushUrl(nextPath, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [canAccessRoute, portalMode, pushUrl]
  );

  const handleOpenPatient = useCallback(
    (patientId) => {
      if (!patientId) return;
      setSelectedPatientId(patientId);
      const nextPath = buildPortalPath({
        portal: portalMode,
        isAuthenticated: true,
        routeKey: 'patients',
        patientId,
      });
      pushUrl(nextPath, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [portalMode, pushUrl]
  );

  const handleBackFromPatient = useCallback(() => {
    setSelectedPatientId(null);
    const nextPath = buildPortalPath({
      portal: portalMode,
      isAuthenticated: true,
      routeKey: activeRoute,
      patientId: null,
    });
    pushUrl(nextPath, false);
  }, [portalMode, activeRoute, pushUrl]);

  const handleBookAppointment = useCallback(
    (patientObj) => {
      if (!patientObj) return;
      setSelectedPatientId(null);
      setPreselectedPatientForAppt(patientObj);
      setActiveRoute('appointments');
      const nextPath = buildPortalPath({
        portal: portalMode,
        isAuthenticated: true,
        routeKey: 'appointments',
        patientId: null,
      });
      pushUrl(nextPath, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [portalMode, pushUrl]
  );

  const clearPreselectedPatient = useCallback(() => {
    setPreselectedPatientForAppt(null);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center animate-pulse">
            <Building2 className="w-5 h-5" />
          </div>
          <p className="font-display font-semibold text-slate-900">PsychoCare</p>
          <p className="text-xs text-slate-500">Verifying department session and Firestore permissions...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LoginPage
        authError={authError}
        portal={portalMode}
        onSelectPortal={handlePortalChange}
      />
    );
  }

  if (!userProfile || !userProfile.isActive || userProfile.role === ROLES.PENDING) {
    return (
      <PendingActivationPage
        userProfile={userProfile}
        onRefresh={refreshProfile}
        onSignOut={signOut}
      />
    );
  }

  if (portalMode === 'admin' && !isAdminRole(userProfile.role)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mb-5">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
            Admin Portal Access Restricted
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            You signed in as <span className="font-medium text-slate-900">{userProfile.email}</span> with role{' '}
            <span className="font-medium text-slate-900">{userProfile.role}</span>. The <span className="font-mono text-xs">/admin</span> URL is restricted to
            Super Admin and Department Admin accounts.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed mb-6">
            Use the Staff Main Portal (<span className="font-mono">/staff</span>) to access patient registration, appointments, clinical workflows, or billing
            features assigned to your role.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/staff"
              onClick={(e) => {
                e.preventDefault();
                handlePortalChange('staff');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <span>Go to Staff Main Portal (/staff)</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderActiveContent = () => {
    if (selectedPatientId) {
      return (
        <PatientProfilePage
          patientId={selectedPatientId}
          userProfile={userProfile}
          departmentSettings={departmentSettings}
          onBack={handleBackFromPatient}
          onBookAppointment={handleBookAppointment}
        />
      );
    }

    switch (activeRoute) {
      case 'registration':
        return (
          <RegistrationCounterPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
            onBookAppointment={handleBookAppointment}
          />
        );
      case 'patients':
        return (
          <PatientsPage
            userProfile={userProfile}
            onNavigate={handleNavigate}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'appointments':
        return (
          <AppointmentsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            preselectedPatient={preselectedPatientForAppt}
            onClearPreselected={clearPreselectedPatient}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'followUps':
        return (
          <FollowUpsPage
            userProfile={userProfile}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'staff':
        return <StaffPage userProfile={userProfile} portalMode={portalMode} />;
      case 'assessments':
        return (
          <AssessmentsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'treatmentPlans':
        return (
          <TreatmentPlansPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'therapySessions':
        return (
          <TherapySessionsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'clinicalNotes':
        return (
          <ClinicalNotesPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'groupTherapy':
        return <GroupTherapyPage userProfile={userProfile} />;
      case 'billing':
        return (
          <BillingPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'documents':
        return (
          <DocumentsPage
            userProfile={userProfile}
            onOpenPatient={handleOpenPatient}
          />
        );
      case 'reports':
        return <ReportsPage userProfile={userProfile} />;
      case 'auditLogs':
        return <AuditLogsPage />;
      case 'userAccess':
        return (
          <UserAccessPage
            userProfile={userProfile}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        );
      case 'settings':
        return (
          <SettingsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onSettingsUpdated={setDepartmentSettings}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        );
      case 'dashboard':
      default:
        return (
          <DashboardPage
            userProfile={userProfile}
            onNavigate={handleNavigate}
            onOpenPatient={handleOpenPatient}
          />
        );
    }
  };

  return (
    <AppShell
      portalMode={portalMode}
      onSwitchPortal={handlePortalChange}
      activeRoute={selectedPatientId ? 'patients' : activeRoute}
      onNavigate={handleNavigate}
      userProfile={userProfile}
      departmentSettings={departmentSettings}
      onOpenProfileModal={() => setProfileModalOpen(true)}
      onSignOut={signOut}
    >
      {renderActiveContent()}

      <UserProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        userProfile={userProfile}
        firebaseUser={firebaseUser}
        onUpdated={refreshProfile}
      />
    </AppShell>
  );
}
