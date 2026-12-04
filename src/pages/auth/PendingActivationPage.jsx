import { useState } from 'react';
import { ShieldAlert, RefreshCw, LogOut, MailCheck } from 'lucide-react';
import { resendVerificationEmail } from '../../firebase/auth.js';

export default function PendingActivationPage({ userProfile, onRefresh, onSignOut }) {
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const needsEmailVerification = userProfile?.emailVerified === false;

  const handleResend = async () => {
    setSending(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await resendVerificationEmail();
      setStatusMsg('Verification email sent. Check your inbox, verify the address, then click Refresh.');
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to send verification email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="w-11 h-11 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-5">
          {needsEmailVerification ? <MailCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
        </div>

        <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
          {needsEmailVerification ? 'Email Verification Required' : 'Account Pending Department Authorization'}
        </h1>

        {needsEmailVerification ? (
          <>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              You signed in as <span className="font-medium text-slate-900">{userProfile?.email}</span>, but your
              Firebase Auth email address is not yet marked as verified.
            </p>
            <p className="text-xs text-slate-500 leading-relaxed mb-5">
              Firestore security rules require a verified email token before clinical or administrative records can be
              accessed. Send a verification link or mark the account verified in Firebase Authentication, then refresh.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              You are authenticated as <span className="font-medium text-slate-900">{userProfile?.email}</span>,
              but your department role is currently <span className="font-medium text-slate-900">{userProfile?.role}</span>{' '}
              ({userProfile?.isActive ? 'Active' : 'Inactive'}).
            </p>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              For mental-health data privacy, a Department Admin or Super Admin must assign your clinical or
              administrative role and activate your account in User Access before patient records can be viewed.
            </p>
          </>
        )}

        {statusMsg && (
          <div className="mb-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">{statusMsg}</div>
        )}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {needsEmailVerification && (
            <button
              type="button"
              onClick={handleResend}
              disabled={sending}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
            >
              <MailCheck className="w-4 h-4" />
              <span>{sending ? 'Sending...' : 'Send Verification Email'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{needsEmailVerification ? 'Verify & Refresh' : 'Check Activation Status'}</span>
          </button>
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
