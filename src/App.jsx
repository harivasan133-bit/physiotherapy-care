import { useCallback, useEffect, useState } from 'react';
import { Building2, ShieldAlert, ArrowRight, LogOut } from 'lucide-react';
import { useAuth } from './context/AuthContext.jsx';
import { hasModuleAccess, isAdminRole, ROLES } from './firebase/collections.js';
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

function getInitialPortal() {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.toLowerCase();
    if (hash.includes('admin')) return 'admin';
    if (hash.includes('staff')) return 'staff';
    try {
      const saved = window.sessionStorage.getItem('psychocare_portal');
      if (saved === 'admin' || saved === 'staff') return saved;
    } catch {
      // Ignore storage access restrictions
    }
  }
  return 'staff';
}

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

  const [portalMode, setPortalMode] = useState(getInitialPortal);
  const [activeRoute, setActiveRoute] = useState('registration');
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [preselectedPatientForAppt, setPreselectedPatientForAppt] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const handlePortalChange = useCallback(
    (nextPortal) => {
      const normalized = nextPortal === 'admin' ? 'admin' : 'staff';
      setPortalMode(normalized);
      setSelectedPatientId(null);
      try {
        window.sessionStorage.setItem('psychocare_portal', normalized);
      } catch {
        // Ignore storage restrictions
      }
      const suffix = firebaseUser ? normalized : `${normalized}-login`;
      if (window.location.hash !== `#/${suffix}`) {
        window.history.replaceState(null, '', `#/${suffix}`);
      }
      if (userProfile?.role) {
        setActiveRoute(getDefaultRouteForPortal(normalized, userProfile.role));
      }
    },
    [firebaseUser, userProfile]
  );

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash.includes('admin')) {
        setPortalMode('admin');
      } else if (hash.includes('staff')) {
        setPortalMode('staff');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
        setActiveRoute(getDefaultRouteForPortal(portalMode, userProfile.role));
      }
    }
  }, [userProfile, activeRoute, portalMode, canAccessRoute]);

  const handleNavigate = useCallback(
    (routeKey) => {
      if (!canAccessRoute(routeKey)) return;
      setSelectedPatientId(null);
      setActiveRoute(routeKey);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [canAccessRoute]
  );

  const handleOpenPatient = useCallback((patientId) => {
    if (!patientId) return;
    setSelectedPatientId(patientId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBookAppointment = useCallback((patientObj) => {
    if (!patientObj) return;
    setSelectedPatientId(null);
    setPreselectedPatientForAppt(patientObj);
    setActiveRoute('appointments');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
            <span className="font-medium text-slate-900">{userProfile.role}</span>. The Admin Portal is restricted to
            Super Admin and Department Admin accounts.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed mb-6">
            Use the Staff Main Portal to access patient registration, appointments, clinical workflows, or billing
            features assigned to your role.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handlePortalChange('staff')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <span>Continue to Staff Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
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
          onBack={() => setSelectedPatientId(null)}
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
        return <UserAccessPage userProfile={userProfile} />;
      case 'settings':
        return (
          <SettingsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onSettingsUpdated={setDepartmentSettings}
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
