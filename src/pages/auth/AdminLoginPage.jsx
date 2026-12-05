import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Lock, ShieldCheck, AlertCircle, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { adminSession, firebaseUser, userProfile, loginAdmin } = useAuth();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!adminSession.loading && adminSession.authenticated) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [adminSession.loading, adminSession.authenticated, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!password) {
      setErrorMsg('Please enter the administrator password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginAdmin(password);
      setPassword('');
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to verify administrator password.');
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
            alt="Physiotherapy Care Hospital Department Suite"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/50 to-slate-900/20 flex flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-600 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display font-bold text-xl text-white tracking-tight block leading-none">
                Physiotherapy Care
              </span>
              <span className="text-[11px] font-mono text-teal-300 mt-1 block">Department Administration</span>
            </div>
          </div>

          <div className="max-w-lg">
            <p className="text-xs font-medium text-teal-300 tracking-wide mb-3">
              Restricted Executive Portal
            </p>
            <h1 className="font-display text-3xl font-bold text-white leading-tight mb-4">
              Physiotherapy Care Department Administration
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Protected administrative console for department analytics, staff management, clinical oversight,
              billing reconciliation, reports, and department settings.
            </p>
          </div>
        </div>
      </div>

      {/* Right Admin Authentication Card */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 bg-slate-50">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg text-slate-900">Physiotherapy Care Admin</span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-2 mb-1.5">
              <ShieldCheck className="w-5 h-5 text-slate-900 shrink-0" />
              <h2 className="font-display text-xl font-bold text-slate-900">Admin Portal Sign In</h2>
            </div>

            <p className="text-xs text-slate-500 mb-6 leading-relaxed">
              Enter the department administrator password configured on the server to start a protected admin session.
            </p>

            {firebaseUser && userProfile && !adminSession.authenticated && (
              <div className="mb-5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                <p className="font-semibold">Staff Account Signed In ({userProfile.email})</p>
                <p>
                  Staff accounts cannot access administrative pages. Enter the administrator password below or return to
                  the Staff Portal.
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Administrator Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {submitting ? 'Verifying administrator session...' : 'Sign In to Admin Console'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500">Clinical or front-desk staff?</span>
              <Link
                to="/staff/registration"
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800"
              >
                <span>Staff Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
