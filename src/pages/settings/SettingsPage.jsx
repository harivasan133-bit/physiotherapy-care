import { useState } from 'react';
import { Save } from 'lucide-react';
import { saveDepartmentSettings } from '../../services/reportService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { useToast } from '../../context/ToastContext.jsx';

export default function SettingsPage({ userProfile, departmentSettings, onSettingsUpdated, onOpenProfileModal }) {
  const { addToast } = useToast();
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    departmentName: departmentSettings?.departmentName || 'Department of Psychotherapy & Behavioral Sciences',
    contactPhone: departmentSettings?.contactPhone || '+91-44-2815-4000',
    contactEmail: departmentSettings?.contactEmail || 'psychotherapy@hospital.org',
    address: departmentSettings?.address || 'Clinical Block B, 3rd Floor, Medical Center Campus',
    defaultAppointmentDuration: departmentSettings?.defaultAppointmentDuration ?? 45,
    defaultConsultationFee: departmentSettings?.defaultConsultationFee ?? 800,
    patientIdPrefix: departmentSettings?.patientIdPrefix || 'PC',
    notifyOnWalkIn: departmentSettings?.notificationPreferences?.notifyOnWalkIn ?? true,
    notifyOnFollowUpDue: departmentSettings?.notificationPreferences?.notifyOnFollowUpDue ?? true,
    notifyOnFinalizedNote: departmentSettings?.notificationPreferences?.notifyOnFinalizedNote ?? true,
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await saveDepartmentSettings(
        {
          ...departmentSettings,
          departmentName: form.departmentName.trim(),
          contactPhone: form.contactPhone.trim(),
          contactEmail: form.contactEmail.trim(),
          address: form.address.trim(),
          defaultAppointmentDuration: Number(form.defaultAppointmentDuration),
          defaultConsultationFee: Number(form.defaultConsultationFee),
          patientIdPrefix: form.patientIdPrefix.trim().toUpperCase(),
          notificationPreferences: {
            notifyOnWalkIn: form.notifyOnWalkIn,
            notifyOnFollowUpDue: form.notifyOnFollowUpDue,
            notifyOnFinalizedNote: form.notifyOnFinalizedNote,
          },
        },
        userProfile
      );
      onSettingsUpdated(updated);
      addToast('Department settings saved to Firestore.');
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Department Settings</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure hospital department identity, default consultation fees, appointment durations, and Patient ID prefixes.
          </p>
        </div>
        {onOpenProfileModal && (
          <button
            type="button"
            onClick={onOpenProfileModal}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg"
          >
            Change Admin Email & Password
          </button>
        )}
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Department Name *</label>
            <input
              type="text"
              required
              value={form.departmentName}
              onChange={(e) => setForm({ ...form, departmentName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contact Phone</label>
            <input
              type="text"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
            <input
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Hospital Location / Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Appointment Duration (Minutes)
            </label>
            <input
              type="number"
              min="10"
              max="240"
              required
              value={form.defaultAppointmentDuration}
              onChange={(e) => setForm({ ...form, defaultAppointmentDuration: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Consultation Fee (INR)
            </label>
            <input
              type="number"
              min="0"
              required
              value={form.defaultConsultationFee}
              onChange={(e) => setForm({ ...form, defaultConsultationFee: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient ID Prefix</label>
            <input
              type="text"
              maxLength={12}
              required
              value={form.patientIdPrefix}
              onChange={(e) => setForm({ ...form, patientIdPrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <p className="text-xs font-semibold text-slate-800">Department Notification Preferences</p>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyOnWalkIn}
              onChange={(e) => setForm({ ...form, notifyOnWalkIn: e.target.checked })}
            />
            <span>Notify assigned clinicians when walk-in patients enter waiting queue</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyOnFollowUpDue}
              onChange={(e) => setForm({ ...form, notifyOnFollowUpDue: e.target.checked })}
            />
            <span>Highlight pending follow-ups due on dashboard</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.notifyOnFinalizedNote}
              onChange={(e) => setForm({ ...form, notifyOnFinalizedNote: e.target.checked })}
            />
            <span>Log all finalized clinical documentation amendments in audit trail</span>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
