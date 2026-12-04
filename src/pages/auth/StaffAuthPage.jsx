import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  Lock,
  Mail,
  User,
  AlertCircle,
  CheckCircle2,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import {
  loginWithEmail,
  registerStaffWithServer,
  resetPassword,
} from '../../firebase/auth.js';

export default function StaffAuthPage({ authError, defaultMode = 'login' }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState(defaultMode); // 'login' | 'register' | 'forgot'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setMode(defaultMode);
    setErrorMsg('');
    setInfoMsg('');
  }, [defaultMode]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
    if (nextMode === 'register') {
      navigate('/staff/registration', { replace: true });
    } else if (nextMode === 'login') {
      navigate('/staff/login', { replace: true });
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your user email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      navigate('/staff/registration', { replace: true });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console > Authentication > Sign-in method.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Invalid email or password. Please verify your credentials.');
      } else {
        setErrorMsg(err?.message || 'Sign-in failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Enter a valid user email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStaffWithServer({
        fullName: cleanName,
        email: cleanEmail,
        password,
      });
      navigate('/staff/registration', { replace: true });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists. Please sign in instead.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Enable Email/Password authentication in Firebase Console > Authentication > Sign-in method.'
        );
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Password is too weak. Choose a stronger password of at least 8 characters.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Please enter a valid email address.');
      } else {
        setErrorMsg(err?.message || 'Unable to register staff account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim()) {
      setErrorMsg('Enter your registered user email address to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email);
      setInfoMsg('Password reset link sent. Please check your email inbox.');
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Clinic Visual */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-slate-900 overflow-hidden items-stretch">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_clinic_suite_1796368255316.jpg"
            alt="PsychoCare Hospital Psychotherapy Department Reception Suite"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-slate-900/20 flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-xl text-white tracking-tight">PsychoCare</span>
          </div>

          <div className="max-w-lg">
            <p className="text-xs font-medium text-teal-300 tracking-wide mb-3">
              Clinical &amp; Front-Desk Staff Portal
            </p>
            <h1 className="font-display text-3xl font-bold text-white leading-tight mb-4">
              Psychotherapy Department Management System
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Dedicated Staff Portal for patient registration counter intake, appointment booking, psychological
              assessments, treatment plans, therapy sessions, and billing.
            </p>
          </div>
        </div>
      </div>

      {/* Right Staff Login & Registration Card */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg text-slate-900">PsychoCare</span>
          </div>

          {/* Mode Selector: Staff Sign In vs Staff Registration */}
          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 text-teal-700" />
                <span>Staff Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                <span>Staff Registration</span>
              </button>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-2 mb-1.5">
              {mode === 'register' ? (
                <UserPlus className="w-5 h-5 text-teal-700 shrink-0" />
              ) : (
                <Stethoscope className="w-5 h-5 text-teal-700 shrink-0" />
              )}
              <h2 className="font-display text-xl font-bold text-slate-900">
                {mode === 'forgot'
                  ? 'Reset Staff Password'
                  : mode === 'register'
                  ? 'Staff Account Registration'
                  : 'Staff Portal Sign In'}
              </h2>
            </div>

            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              {mode === 'forgot'
                ? 'Enter your registered email address to request a password reset link.'
                : mode === 'register'
                ? 'Register a new department staff account with Email & Password. Public registrations are assigned the Staff role only.'
                : 'Sign in with your user email and password to open the Main Registration Counter and department workspace.'}
            </p>

            {(errorMsg || authError) && (
              <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg || authError}</span>
              </div>
            )}

            {infoMsg && (
              <div className="mb-5 p-3.5 rounded-lg bg-teal-50 border border-teal-200 flex items-start gap-2.5 text-xs text-teal-900">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div>
                  <label htmlFor="staff-login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    User Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="staff-login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="physiotherapy@gamil.com"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="staff-login-password" className="block text-xs font-medium text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="staff-login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Signing in...' : 'Sign In to Staff Portal'}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleStaffRegister} className="space-y-4">
                <div>
                  <label htmlFor="reg-full-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-full-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Ananya Rao"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    User Email *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="physiotherapy@gamil.com"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password (min 8 characters) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-confirm-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-confirm-password"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                  Account Role: <span className="font-semibold text-slate-900">staff</span> (assigned automatically on
                  server).
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Creating staff account...' : 'Register Staff Account'}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Registered User Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="physiotherapy@gamil.com"
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Sending link...' : 'Send Reset Link'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2 px-4 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Back to Staff Sign In
                </button>
              </form>
            )}

            {mode !== 'forgot' && (
              <div className="mt-5 pt-4 border-t border-slate-200 text-center text-xs text-slate-500">
                {mode === 'register' ? (
                  <>
                    Already registered?{' '}
                    <Link
                      to="/staff/login"
                      onClick={(e) => {
                        e.preventDefault();
                        switchMode('login');
                      }}
                      className="font-medium text-teal-700 hover:text-teal-800"
                    >
                      Sign in here
                    </Link>
                  </>
                ) : (
                  <>
                    New staff member?{' '}
                    <Link
                      to="/staff/registration"
                      onClick={(e) => {
                        e.preventDefault();
                        switchMode('register');
                      }}
                      className="font-medium text-teal-700 hover:text-teal-800"
                    >
                      Register Staff Account
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
