import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import {
  ensureUserProfile,
  fetchAdminSession,
  loginAdminWithServer,
  logoutAdminFromServer,
  logoutUser,
} from '../firebase/auth.js';
import { COLLECTIONS, ROLES } from '../firebase/collections.js';
import { extractUserErrorMessage } from '../firebase/firestore.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [adminSession, setAdminSession] = useState({
    loading: true,
    authenticated: false,
    expiresAt: null,
    firebaseAdminConfigured: false,
  });
  const [departmentSettings, setDepartmentSettings] = useState({
    departmentName: 'Department of Physiotherapy Care & Rehabilitation',
    defaultAppointmentDuration: 45,
    defaultConsultationFee: 800,
    patientIdPrefix: 'PC',
    paymentMethods: ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'],
  });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, COLLECTIONS.DEPARTMENT_SETTINGS, 'general'));
      if (snap.exists()) {
        setDepartmentSettings(snap.data());
      }
    } catch {
      // Defaults remain until active staff or admin signs in
    }
  }, []);

  const refreshAdminSession = useCallback(async () => {
    try {
      const session = await fetchAdminSession();
      setAdminSession({
        loading: false,
        authenticated: Boolean(session.authenticated),
        expiresAt: session.expiresAt || null,
        firebaseAdminConfigured: Boolean(session.firebaseAdminConfigured),
      });
      if (session.authenticated) {
        await loadSettings();
      }
      return session;
    } catch {
      setAdminSession({
        loading: false,
        authenticated: false,
        expiresAt: null,
        firebaseAdminConfigured: false,
      });
      return { authenticated: false };
    }
  }, [loadSettings]);

  useEffect(() => {
    refreshAdminSession();
  }, [refreshAdminSession]);

  // Enforce automatic client expiration timeout matching the HttpOnly cookie
  useEffect(() => {
    if (!adminSession.authenticated || !adminSession.expiresAt) return undefined;
    const msRemaining = adminSession.expiresAt - Date.now();
    if (msRemaining <= 0) {
      logoutAdminFromServer().finally(() => {
        setAdminSession({
          loading: false,
          authenticated: false,
          expiresAt: null,
          firebaseAdminConfigured: false,
        });
      });
      return undefined;
    }
    const timerId = window.setTimeout(() => {
      logoutAdminFromServer().finally(() => {
        setAdminSession({
          loading: false,
          authenticated: false,
          expiresAt: null,
          firebaseAdminConfigured: false,
        });
      });
    }, msRemaining);
    return () => window.clearTimeout(timerId);
  }, [adminSession.authenticated, adminSession.expiresAt]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      setFirebaseUser(auth.currentUser);
      const profile = await ensureUserProfile(auth.currentUser);
      setUserProfile(profile);
      if (profile?.isActive) {
        await loadSettings();
      }
    } catch (err) {
      setAuthError(extractUserErrorMessage(err));
    }
  }, [loadSettings]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (user) {
        try {
          const profile = await ensureUserProfile(user);
          setUserProfile(profile);
          if (profile?.isActive) {
            await loadSettings();
          }
        } catch (err) {
          setAuthError(extractUserErrorMessage(err));
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [loadSettings]);

  const loginAdmin = useCallback(
    async (password) => {
      const data = await loginAdminWithServer(password);
      setAdminSession({
        loading: false,
        authenticated: true,
        expiresAt: data.expiresAt || null,
        firebaseAdminConfigured: Boolean(data.firebaseAdminConfigured),
      });
      if (auth.currentUser) {
        await refreshProfile();
      } else {
        await loadSettings();
      }
      return data;
    },
    [refreshProfile, loadSettings]
  );

  const logoutAdmin = useCallback(async () => {
    await logoutAdminFromServer();
    setAdminSession({
      loading: false,
      authenticated: false,
      expiresAt: null,
      firebaseAdminConfigured: false,
    });
    if (!auth.currentUser) {
      setUserProfile(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (adminSession.authenticated) {
      await logoutAdminFromServer();
      setAdminSession({
        loading: false,
        authenticated: false,
        expiresAt: null,
        firebaseAdminConfigured: false,
      });
    }
    await logoutUser();
    setFirebaseUser(null);
    setUserProfile(null);
  }, [adminSession.authenticated]);

  const effectiveAdminProfile = adminSession.authenticated
    ? {
        uid: 'medi_psycho_admin',
        email: 'admin@physiotherapy-care.local',
        displayName: 'Department Administrator',
        role: ROLES.SUPER_ADMIN,
        isActive: true,
      }
    : null;

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        adminSession,
        effectiveAdminProfile,
        departmentSettings,
        setDepartmentSettings,
        loading,
        authError,
        loginAdmin,
        logoutAdmin,
        refreshAdminSession,
        refreshProfile,
        loadSettings,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
