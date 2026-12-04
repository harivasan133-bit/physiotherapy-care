import { useState } from 'react';
import {
  Building2,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { loginWithGoogle, loginWithEmail, resetPassword } from '../../firebase/auth.js';

export default function LoginPage({ authError, portal = 'staff', onSelectPortal }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const isAdminPortal = portal === 'admin';

  const switchPortal = (nextPortal) => {
    setErrorMsg('');
    setInfoMsg('');
    setMode('login');
    onSelectPortal?.(nextPortal);
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to sign in with Google.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your hospital email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console. Please sign in with Google or enable Email/Password under Firebase Console > Authentication > Sign-in method.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('Invalid email or password. Please verify your credentials or use Google Sign-In.');
      } else {
        setErrorMsg(err?.message || 'Sign-in failed.');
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
      setErrorMsg('Enter your registered email address to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email);
      setInfoMsg('Password reset link sent. Please check your hospital email inbox.');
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
              {isAdminPortal ? 'Department Governance & Staff Administration' : 'Clinical & Front-Desk Operations'}
            </p>
            <h1 className="font-display text-3xl font-bold text-white leading-tight mb-4">
              Psychotherapy Department Management System
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              {isAdminPortal
                ? 'Dedicated Administrator portal for managing hospital staff accounts, role permissions, security audit trails, department settings, and financial reports.'
                : 'Dedicated Staff Main Portal for patient registration counter intake, appointment booking, psychological assessments, treatment plans, therapy sessions, and billing.'}
            </p>
          </div>
        </div>
      </div>

      {/* Right Separated Login Portal */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg text-slate-900">PsychoCare</span>
          </div>

          {/* Two Separated Portal Selector Cards */}
          <div className="grid grid-cols-2 gap-3" role="tablist" aria-label="Select Login Portal">
            <button
              type="button"
              role="tab"
              aria-selected={!isAdminPortal}
              onClick={() => switchPortal('staff')}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                !isAdminPortal
                  ? 'bg-white border-teal-600 ring-2 ring-teal-600/15'
                  : 'bg-white/70 border-slate-200 hover:border-slate-300 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    !isAdminPortal ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Stethoscope className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-900">Staff Login</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Main Counter, Clinicians, Reception & Billing
              </p>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={isAdminPortal}
              onClick={() => switchPortal('admin')}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                isAdminPortal
                  ? 'bg-white border-slate-900 ring-2 ring-slate-900/15'
                  : 'bg-white/70 border-slate-200 hover:border-slate-300 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isAdminPortal ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-900">Admin Login</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Staff Management, Roles, Audit & Settings
              </p>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-2 mb-1.5">
              {isAdminPortal ? (
                <ShieldCheck className="w-5 h-5 text-slate-900 shrink-0" />
              ) : (
                <Stethoscope className="w-5 h-5 text-teal-700 shrink-0" />
              )}
              <h2 className="font-display text-xl font-bold text-slate-900">
                {mode === 'forgot'
                  ? 'Reset Password'
                  : isAdminPortal
                  ? 'Admin Portal Sign In'
                  : 'Staff & Main Portal Sign In'}
              </h2>
            </div>

            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              {mode === 'forgot'
                ? 'Enter your registered email address to request a password reset link.'
                : isAdminPortal
                ? 'Authorized Super Admins and Department Admins only. Opens Admin Dashboard, Staff Management, User Access & Settings.'
                : 'For Receptionists, Psychotherapists, Clinical Psychologists, Psychiatrists, Billing Staff & Department Heads.'}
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

            {mode === 'login' ? (
              <>
                {!isAdminPortal && (
                  <>
                    <button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-3 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                    >
                      <span>Staff Sign In with Google</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <div className="relative my-6">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-slate-200" />
                      </div>
                      <div className="relative flex justify-center text-xs">
                        <span className="bg-white px-3 text-slate-400">Or staff email login</span>
                      </div>
                    </div>
                  </>
                )}

                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                      {isAdminPortal ? 'Administrator Email' : 'Hospital Staff Email'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={isAdminPortal ? 'psychocare@gamil.com' : 'clinician@hospital.org'}
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="text-xs font-medium text-teal-700 hover:text-teal-800"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type="password"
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
                    className={`w-full py-2.5 px-4 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 ${
                      isAdminPortal ? 'bg-slate-900 hover:bg-slate-800' : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    {submitting
                      ? 'Verifying credentials...'
                      : isAdminPortal
                      ? 'Sign In to Admin Portal'
                      : 'Sign In to Staff Portal'}
                  </button>
                </form>
              </>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reset-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="clinician@hospital.org"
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
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className="w-full py-2 px-4 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Back to Sign In
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
