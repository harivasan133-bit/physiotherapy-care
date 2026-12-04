import { ShieldAlert, RefreshCw, LogOut } from 'lucide-react';

export default function PendingActivationPage({ userProfile, onRefresh, onSignOut }) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="w-11 h-11 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-5">
          <ShieldAlert className="w-5 h-5" />
        </div>

        <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
          Account Pending Department Authorization
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-4">
          You are authenticated as <span className="font-medium text-slate-900">{userProfile?.email}</span>,
          but your department role is currently <span className="font-medium text-slate-900">{userProfile?.role}</span>{' '}
          ({userProfile?.isActive ? 'Active' : 'Inactive'}).
        </p>
        <p className="text-xs text-slate-500 leading-relaxed mb-6">
          For mental-health data privacy, a Department Admin or Super Admin must assign your clinical or
          administrative role and activate your account in User Access before patient records can be viewed.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Check Activation Status</span>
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
