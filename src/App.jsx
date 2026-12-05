import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Building2, ShieldAlert, ArrowRight, LogOut, AlertTriangle } from 'lucide-react';
import { useAuth } from './context/AuthContext.jsx';
import { hasModuleAccess, ROLES } from './firebase/collections.js';
import { buildPortalPath } from './utils/portalRoutes.js';
import AppShell from './components/layout/AppShell.jsx';
import AdminLoginPage from './pages/auth/AdminLoginPage.jsx';
import StaffAuthPage from './pages/auth/StaffAuthPage.jsx';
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
import VideoManagementPage from './pages/videos/VideoManagementPage.jsx';
import PatientVideoPlayerPage from './pages/videos/PatientVideoPlayerPage.jsx';

function SessionLoader({ label }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center animate-pulse">
          <Building2 className="w-5 h-5" />
        </div>
        <p className="font-display font-semibold text-slate-900">Physiotherapy Care</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function AdminAccessDenied({ staffEmail, staffRole, onSignOut }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mb-5">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
          Admin Access Denied (403)
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-4">
          You are currently signed in as a Staff account (
          <span className="font-medium text-slate-900">{staffEmail}</span> ·{' '}
          <span className="font-medium text-slate-900">{staffRole}</span>). Staff accounts do not have permission to
          access Admin Portal routes or department administrative records.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/staff/registration"
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <span>Return to Staff Portal</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <span>Admin Sign In</span>
          </Link>
          <button
            type="button"
            onClick={onSignOut}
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

function PatientProfileRoute({ portal, userProfile, departmentSettings, onBookAppointment }) {
  const { patientId } = useParams();
  const navigate = useNavigate();
  return (
    <PatientProfilePage
      patientId={decodeURIComponent(patientId || '')}
      userProfile={userProfile}
      departmentSettings={departmentSettings}
      onBack={() => navigate(`/${portal}/patients`)}
      onBookAppointment={(p) => onBookAppointment(p, portal)}
    />
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    firebaseUser,
    userProfile,
    adminSession,
    effectiveAdminProfile,
    departmentSettings,
    setDepartmentSettings,
    loading,
    authError,
    refreshProfile,
    logoutAdmin,
    signOut,
  } = useAuth();

  const [preselectedPatientForAppt, setPreselectedPatientForAppt] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) {
      document.title = adminSession.authenticated ? 'Admin Console | Physiotherapy Care' : 'Admin Login | Physiotherapy Care';
    } else if (location.pathname === '/staff/registration') {
      document.title = firebaseUser ? 'Registration Counter | Physiotherapy Care' : 'Staff Registration | Physiotherapy Care';
    } else {
      document.title = 'Staff Portal | Physiotherapy Care';
    }
  }, [location.pathname, adminSession.authenticated, firebaseUser]);

  const handleOpenPatient = useCallback(
    (patientId, portal = 'staff') => {
      if (!patientId) return;
      navigate(`/${portal}/patients/${encodeURIComponent(patientId)}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleBookAppointment = useCallback(
    (patientObj, portal = 'staff') => {
      if (!patientObj) return;
      setPreselectedPatientForAppt(patientObj);
      navigate(`/${portal}/appointments`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const clearPreselectedPatient = useCallback(() => {
    setPreselectedPatientForAppt(null);
  }, []);

  const handleAdminSignOut = useCallback(async () => {
    await logoutAdmin();
    navigate('/admin', { replace: true });
  }, [logoutAdmin, navigate]);

  const handleStaffSignOut = useCallback(async () => {
    await signOut();
    navigate('/staff/login', { replace: true });
  }, [signOut, navigate]);

  const isStaffReady = Boolean(firebaseUser && userProfile?.isActive && userProfile.role !== ROLES.PENDING);

  const renderAdminWorkspace = (routeKey, element) => {
    if (adminSession.loading || loading) {
      return <SessionLoader label="Verifying administrator authorization..." />;
    }

    if (!adminSession.authenticated) {
      if (isStaffReady) {
        return (
          <AdminAccessDenied
            staffEmail={userProfile.email}
            staffRole={userProfile.role}
            onSignOut={handleStaffSignOut}
          />
        );
      }
      return <Navigate to="/admin" replace />;
    }

    return (
      <AppShell
        portalMode="admin"
        activeRoute={routeKey}
        userProfile={effectiveAdminProfile}
        departmentSettings={departmentSettings}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onSignOut={handleAdminSignOut}
      >
        {!adminSession.firebaseAdminConfigured && !firebaseUser && (
          <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Firebase Admin SDK credentials required for live Admin Firestore access</p>
              <p className="mt-0.5 text-amber-800">
                Both Staff and Admin portals share the same Firebase project. Set{' '}
                <span className="font-mono">FIREBASE_CLIENT_EMAIL</span> +{' '}
                <span className="font-mono">FIREBASE_PRIVATE_KEY</span> (or{' '}
                <span className="font-mono">FIREBASE_SERVICE_ACCOUNT</span>) in your server environment variables so Admin
                sessions can authenticate to Firestore.
              </p>
            </div>
          </div>
        )}

        {element}

        <UserProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          userProfile={effectiveAdminProfile}
          firebaseUser={firebaseUser}
          onUpdated={refreshProfile}
        />
      </AppShell>
    );
  };

  const renderStaffWorkspace = (routeKey, elementFactory) => {
    if (loading) {
      return <SessionLoader label="Verifying department session..." />;
    }

    if (!firebaseUser) {
      return <Navigate to={routeKey === 'registration' ? '/staff/registration' : '/staff/login'} replace />;
    }

    if (!userProfile || !userProfile.isActive || userProfile.role === ROLES.PENDING) {
      return (
        <PendingActivationPage
          userProfile={userProfile}
          onRefresh={refreshProfile}
          onSignOut={handleStaffSignOut}
        />
      );
    }

    if (!hasModuleAccess(userProfile.role, routeKey)) {
      const defaultRoute = hasModuleAccess(userProfile.role, 'registration') ? 'registration' : 'dashboard';
      return <Navigate to={buildPortalPath({ portal: 'staff', isAuthenticated: true, routeKey: defaultRoute })} replace />;
    }

    return (
      <AppShell
        portalMode="staff"
        activeRoute={routeKey}
        userProfile={userProfile}
        departmentSettings={departmentSettings}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onSignOut={handleStaffSignOut}
      >
        {elementFactory()}

        <UserProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          userProfile={userProfile}
          firebaseUser={firebaseUser}
          onUpdated={refreshProfile}
        />
      </AppShell>
    );
  };

  const renderStaffRegistrationEntry = () => {
    if (loading) {
      return <SessionLoader label="Loading staff registration..." />;
    }
    if (!firebaseUser) {
      return <StaffAuthPage authError={authError} defaultMode="register" />;
    }
    if (!userProfile || !userProfile.isActive || userProfile.role === ROLES.PENDING) {
      return (
        <PendingActivationPage
          userProfile={userProfile}
          onRefresh={refreshProfile}
          onSignOut={handleStaffSignOut}
        />
      );
    }
    return renderStaffWorkspace('registration', () => (
      <RegistrationCounterPage
        userProfile={userProfile}
        departmentSettings={departmentSettings}
        onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
        onBookAppointment={(p) => handleBookAppointment(p, 'staff')}
      />
    ));
  };

  return (
    <Routes>
      {/* Root & Staff Auth Entry */}
      <Route
        path="/"
        element={
          loading ? (
            <SessionLoader label="Loading Physiotherapy Care..." />
          ) : isStaffReady ? (
            <Navigate to="/staff/registration" replace />
          ) : (
            <StaffAuthPage authError={authError} defaultMode="login" />
          )
        }
      />
      <Route
        path="/staff"
        element={
          loading ? (
            <SessionLoader label="Loading Staff Portal..." />
          ) : isStaffReady ? (
            <Navigate to="/staff/registration" replace />
          ) : (
            <Navigate to="/staff/login" replace />
          )
        }
      />
      <Route
        path="/staff/login"
        element={
          loading ? (
            <SessionLoader label="Loading Staff Login..." />
          ) : isStaffReady ? (
            <Navigate to="/staff/registration" replace />
          ) : (
            <StaffAuthPage authError={authError} defaultMode="login" />
          )
        }
      />
      <Route path="/staff/registration" element={renderStaffRegistrationEntry()} />

      {/* Staff Protected Operations Routes */}
      <Route
        path="/staff/dashboard"
        element={renderStaffWorkspace('dashboard', () => (
          <DashboardPage
            userProfile={userProfile}
            onNavigate={(key) => navigate(buildPortalPath({ portal: 'staff', isAuthenticated: true, routeKey: key }))}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/patients"
        element={renderStaffWorkspace('patients', () => (
          <PatientsPage
            userProfile={userProfile}
            onNavigate={(key) => navigate(buildPortalPath({ portal: 'staff', isAuthenticated: true, routeKey: key }))}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/patients/:patientId"
        element={renderStaffWorkspace('patients', () => (
          <PatientProfileRoute
            portal="staff"
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onBookAppointment={handleBookAppointment}
          />
        ))}
      />
      <Route
        path="/staff/appointments"
        element={renderStaffWorkspace('appointments', () => (
          <AppointmentsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            preselectedPatient={preselectedPatientForAppt}
            onClearPreselected={clearPreselectedPatient}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/follow-ups"
        element={renderStaffWorkspace('followUps', () => (
          <FollowUpsPage
            userProfile={userProfile}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/staff"
        element={renderStaffWorkspace('staff', () => (
          <StaffPage userProfile={userProfile} portalMode="staff" />
        ))}
      />
      <Route
        path="/staff/therapists"
        element={renderStaffWorkspace('staff', () => (
          <StaffPage userProfile={userProfile} portalMode="staff" />
        ))}
      />
      <Route
        path="/staff/assessments"
        element={renderStaffWorkspace('assessments', () => (
          <AssessmentsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/treatment-plans"
        element={renderStaffWorkspace('treatmentPlans', () => (
          <TreatmentPlansPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/therapy-sessions"
        element={renderStaffWorkspace('therapySessions', () => (
          <TherapySessionsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/sessions"
        element={renderStaffWorkspace('therapySessions', () => (
          <TherapySessionsPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/clinical-notes"
        element={renderStaffWorkspace('clinicalNotes', () => (
          <ClinicalNotesPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/group-therapy"
        element={renderStaffWorkspace('groupTherapy', () => (
          <GroupTherapyPage userProfile={userProfile} />
        ))}
      />
      <Route
        path="/staff/billing"
        element={renderStaffWorkspace('billing', () => (
          <BillingPage
            userProfile={userProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/documents"
        element={renderStaffWorkspace('documents', () => (
          <DocumentsPage
            userProfile={userProfile}
            onOpenPatient={(id) => handleOpenPatient(id, 'staff')}
          />
        ))}
      />
      <Route
        path="/staff/reports"
        element={renderStaffWorkspace('reports', () => (
          <ReportsPage userProfile={userProfile} />
        ))}
      />
      <Route
        path="/staff/videos"
        element={renderStaffWorkspace('videos', () => (
          <VideoManagementPage userProfile={userProfile} />
        ))}
      />
      <Route
        path="/patient/video/:assignmentId/:token"
        element={<PatientVideoPlayerPage />}
      />

      {/* Dedicated Admin Login & Protected Admin Routes */}
      <Route path="/admin" element={<AdminLoginPage />} />
      <Route path="/admin/login" element={<Navigate to="/admin" replace />} />
      <Route
        path="/admin/dashboard"
        element={renderAdminWorkspace(
          'dashboard',
          <DashboardPage
            userProfile={effectiveAdminProfile}
            onNavigate={(key) => navigate(buildPortalPath({ portal: 'admin', isAuthenticated: true, routeKey: key }))}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/patients"
        element={renderAdminWorkspace(
          'patients',
          <PatientsPage
            userProfile={effectiveAdminProfile}
            onNavigate={(key) => navigate(buildPortalPath({ portal: 'admin', isAuthenticated: true, routeKey: key }))}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/patients/:patientId"
        element={renderAdminWorkspace(
          'patients',
          <PatientProfileRoute
            portal="admin"
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onBookAppointment={handleBookAppointment}
          />
        )}
      />
      <Route
        path="/admin/appointments"
        element={renderAdminWorkspace(
          'appointments',
          <AppointmentsPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            preselectedPatient={preselectedPatientForAppt}
            onClearPreselected={clearPreselectedPatient}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/staff"
        element={renderAdminWorkspace(
          'staff',
          <StaffPage userProfile={effectiveAdminProfile} portalMode="admin" />
        )}
      />
      <Route
        path="/admin/assessments"
        element={renderAdminWorkspace(
          'assessments',
          <AssessmentsPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/treatment-plans"
        element={renderAdminWorkspace(
          'treatmentPlans',
          <TreatmentPlansPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/therapy-sessions"
        element={renderAdminWorkspace(
          'therapySessions',
          <TherapySessionsPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/billing"
        element={renderAdminWorkspace(
          'billing',
          <BillingPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/reports"
        element={renderAdminWorkspace(
          'reports',
          <ReportsPage userProfile={effectiveAdminProfile} />
        )}
      />
      <Route
        path="/admin/videos"
        element={renderAdminWorkspace(
          'videos',
          <VideoManagementPage userProfile={effectiveAdminProfile} />
        )}
      />
      <Route
        path="/admin/settings"
        element={renderAdminWorkspace(
          'settings',
          <SettingsPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onSettingsUpdated={setDepartmentSettings}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}
      />
      <Route
        path="/admin/registration"
        element={renderAdminWorkspace(
          'registration',
          <RegistrationCounterPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
            onBookAppointment={(p) => handleBookAppointment(p, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/follow-ups"
        element={renderAdminWorkspace(
          'followUps',
          <FollowUpsPage
            userProfile={effectiveAdminProfile}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/clinical-notes"
        element={renderAdminWorkspace(
          'clinicalNotes',
          <ClinicalNotesPage
            userProfile={effectiveAdminProfile}
            departmentSettings={departmentSettings}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/group-therapy"
        element={renderAdminWorkspace(
          'groupTherapy',
          <GroupTherapyPage userProfile={effectiveAdminProfile} />
        )}
      />
      <Route
        path="/admin/documents"
        element={renderAdminWorkspace(
          'documents',
          <DocumentsPage
            userProfile={effectiveAdminProfile}
            onOpenPatient={(id) => handleOpenPatient(id, 'admin')}
          />
        )}
      />
      <Route
        path="/admin/audit-logs"
        element={renderAdminWorkspace('auditLogs', <AuditLogsPage />)}
      />
      <Route
        path="/admin/user-access"
        element={renderAdminWorkspace(
          'userAccess',
          <UserAccessPage
            userProfile={effectiveAdminProfile}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}
      />
      <Route path="/admin/*" element={<Navigate to="/admin" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
