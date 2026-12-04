import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { ensureUserProfile, logoutUser } from '../firebase/auth.js';
import { COLLECTIONS } from '../firebase/collections.js';
import { extractUserErrorMessage } from '../firebase/firestore.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [departmentSettings, setDepartmentSettings] = useState({
    departmentName: 'Department of Psychotherapy & Behavioral Sciences',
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
      // Defaults remain until active staff signs in
    }
  }, []);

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

  const signOut = useCallback(async () => {
    await logoutUser();
    setFirebaseUser(null);
    setUserProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        departmentSettings,
        setDepartmentSettings,
        loading,
        authError,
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
