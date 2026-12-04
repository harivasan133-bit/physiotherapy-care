import { useEffect, useState } from 'react';
import Modal from '../../components/common/Modal.jsx';
import {
  changeCurrentEmail,
  changeCurrentPassword,
  linkPasswordToCurrentAccount,
} from '../../firebase/auth.js';
import { updateDocument, extractUserErrorMessage } from '../../firebase/firestore.js';
import { COLLECTIONS } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function UserProfileModal({ isOpen, onClose, userProfile, firebaseUser, onUpdated }) {
  const { addToast } = useToast();
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [newEmail, setNewEmail] = useState('');
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(userProfile?.displayName || '');
      setNewEmail('');
      setEmailConfirmPassword('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setLinkPassword('');
    }
  }, [isOpen, userProfile]);

  const hasPasswordProvider = firebaseUser?.providerData?.some((p) => p.providerId === 'password');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) {
      addToast('Display name cannot be empty.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateDocument(COLLECTIONS.USERS, userProfile.uid, {
        displayName: displayName.trim(),
      });
      await onUpdated();
      addToast('Profile display name updated.');
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleEmailChange = async (e) => {
    e.preventDefault();
    if (!newEmail.trim() || !emailConfirmPassword) {
      addToast('Enter your new login email and current password.', 'error');
      return;
    }
    setSavingEmail(true);
    try {
      await changeCurrentEmail(emailConfirmPassword, newEmail);
      setNewEmail('');
      setEmailConfirmPassword('');
      addToast('Verification link sent to your new email. Click it to complete the email change.');
    } catch (err) {
      addToast(err?.message || 'Unable to update email address.', 'error');
    } finally {
      setSavingEmail(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 8) {
      addToast('Enter your current password and a new password of at least 8 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      addToast('New password and confirmation do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await changeCurrentPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast('Password changed successfully.');
    } catch (err) {
      addToast(err?.message || 'Unable to change password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLinkPassword = async (e) => {
    e.preventDefault();
    if (linkPassword.length < 8) {
      addToast('Choose a password of at least 8 characters.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await linkPasswordToCurrentAccount(linkPassword);
      setLinkPassword('');
      await onUpdated();
      addToast('Email/Password sign-in enabled for your account.');
    } catch (err) {
      addToast(err?.message || 'Unable to set password for this account.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Account Profile, Email & Password"
      subtitle={`${userProfile?.email || ''} · ${userProfile?.role || ''}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-6">
        <form onSubmit={handleProfileSave} className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Account Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Assigned Role</span>
              <span className="font-semibold text-slate-900 mt-0.5 block">{userProfile?.role}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Current Login Email</span>
              <span className="font-semibold text-slate-900 mt-0.5 block truncate">{userProfile?.email}</span>
            </div>
          </div>

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 mb-1">
              Full Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Display Name'}
          </button>
        </form>

        {hasPasswordProvider && (
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-1">Change Login Email (Username)</h3>
            <p className="text-xs text-slate-500 mb-3">
              Firebase sends a verification link to the new email before switching your login username.
            </p>
            <form onSubmit={handleEmailChange} className="space-y-3">
              <div>
                <label htmlFor="new-login-email" className="block text-xs font-medium text-slate-700 mb-1">
                  New Email Address
                </label>
                <input
                  id="new-login-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new-admin@hospital.org"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="email-pw" className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password (Required)
                </label>
                <input
                  id="email-pw"
                  type="password"
                  value={emailConfirmPassword}
                  onChange={(e) => setEmailConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingEmail}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {savingEmail ? 'Sending Verification...' : 'Change Login Email'}
              </button>
            </form>
          </div>
        )}

        <div className="border-t border-slate-200 pt-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-2">
            {hasPasswordProvider ? 'Change Password' : 'Enable Email & Password Login'}
          </h3>
          {hasPasswordProvider ? (
            <form onSubmit={handlePasswordChange} className="space-y-3">
              <div>
                <label htmlFor="cur-pw" className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-pw" className="block text-xs font-medium text-slate-700 mb-1">
                    New Password (min 8 chars)
                  </label>
                  <input
                    id="new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-pw" className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLinkPassword} className="space-y-3">
              <p className="text-xs text-slate-500">
                You signed in with Google. Set a password below to also allow Email & Password sign-in for{' '}
                <span className="font-medium text-slate-700">{userProfile?.email}</span>.
              </p>
              <div>
                <label htmlFor="link-pw" className="block text-xs font-medium text-slate-700 mb-1">
                  Set Password (min 8 chars)
                </label>
                <input
                  id="link-pw"
                  type="password"
                  value={linkPassword}
                  onChange={(e) => setLinkPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {savingPassword ? 'Linking...' : 'Set Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}
