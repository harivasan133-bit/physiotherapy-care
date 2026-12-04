import { useEffect, useState } from 'react';
import { UsersRound, Plus, ClipboardList } from 'lucide-react';
import {
  createGroupSessionWithAttendance,
  createTherapyGroup,
  getGroupSessions,
  getTherapyGroups,
} from '../../services/therapySessionService.js';
import { getPatients } from '../../services/patientService.js';
import { getStaffDirectory } from '../../services/staffService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatDisplayDate, todayISODate } from '../../utils/formatters.js';
import { isAdminRole, isClinicalRole } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

export default function GroupTherapyPage({ userProfile }) {
  const { addToast } = useToast();
  const [groups, setGroups] = useState([]);
  const [groupSessions, setGroupSessions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [groupForm, setGroupForm] = useState({
    groupName: '',
    therapistId: '',
    schedule: 'Wednesdays, 04:00 PM',
    maxParticipants: 10,
    participantIds: [],
  });

  const [sessionForm, setSessionForm] = useState({
    groupId: '',
    sessionDate: todayISODate(),
    topic: '',
    sessionNotes: '',
    groupProgress: '',
    attendanceMap: {},
  });

  const canModify = isAdminRole(userProfile?.role) || isClinicalRole(userProfile?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const [gList, gsList, pList, sList] = await Promise.all([
        getTherapyGroups(),
        getGroupSessions(userProfile),
        getPatients(),
        getStaffDirectory(),
      ]);
      setGroups(gList);
      setGroupSessions(gsList);
      setPatients(pList.filter((p) => p.status === 'Active'));
      setTherapists(sList.filter((s) => s.isClinical && s.accountStatus === 'Active'));
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupForm.groupName.trim()) {
      addToast('Group name is required.', 'error');
      return;
    }
    const tObj = therapists.find((t) => t.staffId === groupForm.therapistId);
    setSaving(true);
    try {
      await createTherapyGroup(
        {
          ...groupForm,
          therapistId: tObj?.staffId || userProfile?.staffId || userProfile?.uid,
          therapistUid: tObj?.uid || userProfile?.uid,
          therapistName: tObj?.fullName || userProfile?.displayName,
        },
        userProfile
      );
      addToast(`Therapy group "${groupForm.groupName}" created.`);
      setGroupModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openLogSession = (group) => {
    const initialAttendance = {};
    (group.participantIds || []).forEach((pid) => {
      initialAttendance[pid] = true;
    });
    setSessionForm({
      groupId: group.groupId,
      sessionDate: todayISODate(),
      topic: '',
      sessionNotes: '',
      groupProgress: '',
      attendanceMap: initialAttendance,
    });
    setSessionModalOpen(true);
  };

  const handleSaveSession = async (e) => {
    e.preventDefault();
    const grp = groups.find((g) => g.groupId === sessionForm.groupId);
    if (!grp) return;

    const attendanceRows = (grp.participantIds || []).map((pid) => {
      const p = patients.find((x) => x.patientId === pid);
      return {
        patientId: pid,
        patientName: p?.fullName || pid,
        attended: Boolean(sessionForm.attendanceMap[pid]),
      };
    });

    setSaving(true);
    try {
      await createGroupSessionWithAttendance(
        {
          groupId: grp.groupId,
          groupName: grp.groupName,
          therapistUid: grp.therapistUid,
          sessionDate: sessionForm.sessionDate,
          topic: sessionForm.topic,
          sessionNotes: sessionForm.sessionNotes,
          groupProgress: sessionForm.groupProgress,
        },
        attendanceRows,
        userProfile
      );
      addToast('Group session and confidential attendance recorded.');
      setSessionModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const selectedGroupForSession = groups.find((g) => g.groupId === sessionForm.groupId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Group Therapy Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Coordinate therapy cohorts, schedules, session progress, and confidential per-patient attendance.
          </p>
        </div>
        {canModify && (
          <button
            type="button"
            onClick={() => {
              setGroupForm({
                groupName: '',
                therapistId: therapists[0]?.staffId || '',
                schedule: 'Wednesdays, 04:00 PM',
                maxParticipants: 10,
                participantIds: [],
              });
              setGroupModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Create Group</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : groups.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <UsersRound className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-900">No Therapy Groups Created</p>
          <p className="text-xs text-slate-500 mt-1">
            Create a group therapy cohort to manage schedules, group progress, and confidential attendance.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((grp) => (
            <div key={grp.groupId} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{grp.groupName}</h3>
                  <StatusText status={grp.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Facilitator: {grp.therapistName || grp.therapistId}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Schedule: {grp.schedule || 'Flexible'} · {(grp.participantIds || []).length} / {grp.maxParticipants} enrolled
                </p>
              </div>
              {canModify && (
                <button
                  type="button"
                  onClick={() => openLogSession(grp)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Log Group Session & Attendance</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Recent Group Sessions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Recorded Group Sessions</h3>
        </div>
        {groupSessions.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No group sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {groupSessions.map((gs) => (
              <div key={gs.groupSessionId} className="px-5 py-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900">
                    {gs.groupName} — {gs.topic || 'Group Session'}
                  </p>
                  <span className="text-xs text-slate-500">{formatDisplayDate(gs.sessionDate)}</span>
                </div>
                {gs.groupProgress && <p className="text-xs text-slate-600 mt-1">{gs.groupProgress}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <Modal isOpen={groupModalOpen} onClose={() => setGroupModalOpen(false)} title="Create Therapy Group">
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Group Name *</label>
            <input
              type="text"
              required
              value={groupForm.groupName}
              onChange={(e) => setGroupForm({ ...groupForm, groupName: e.target.value })}
              placeholder="e.g. Mindfulness & Stress Resilience Cohort"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Group Therapist</label>
              <select
                value={groupForm.therapistId}
                onChange={(e) => setGroupForm({ ...groupForm, therapistId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {therapists.map((t) => (
                  <option key={t.staffId} value={t.staffId}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Schedule</label>
              <input
                type="text"
                value={groupForm.schedule}
                onChange={(e) => setGroupForm({ ...groupForm, schedule: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Enrolled Participants (Confidential Clinician View Only)
            </label>
            <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1">
              {patients.map((p) => (
                <label key={p.patientId} className="flex items-center gap-2 text-xs text-slate-700 p-1 hover:bg-slate-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupForm.participantIds.includes(p.patientId)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setGroupForm({
                          ...groupForm,
                          participantIds: [...groupForm.participantIds, p.patientId],
                        });
                      } else {
                        setGroupForm({
                          ...groupForm,
                          participantIds: groupForm.participantIds.filter((id) => id !== p.patientId),
                        });
                      }
                    }}
                  />
                  <span>
                    {p.fullName} ({p.patientId})
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setGroupModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg">
              {saving ? 'Creating...' : 'Create Group'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Group Session Modal */}
      <Modal
        isOpen={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        title={`Log Session: ${selectedGroupForSession?.groupName || ''}`}
      >
        <form onSubmit={handleSaveSession} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Date</label>
              <input
                type="date"
                value={sessionForm.sessionDate}
                onChange={(e) => setSessionForm({ ...sessionForm, sessionDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Session Topic</label>
              <input
                type="text"
                value={sessionForm.topic}
                onChange={(e) => setSessionForm({ ...sessionForm, topic: e.target.value })}
                placeholder="Cognitive reframing workshop"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Group Progress & Notes</label>
            <textarea
              rows={3}
              value={sessionForm.groupProgress}
              onChange={(e) => setSessionForm({ ...sessionForm, groupProgress: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Attendance</label>
            <div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-2.5">
              {(selectedGroupForSession?.participantIds || []).map((pid) => {
                const p = patients.find((x) => x.patientId === pid);
                return (
                  <label key={pid} className="flex items-center justify-between text-xs text-slate-800 cursor-pointer">
                    <span>
                      {p?.fullName || pid} ({pid})
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(sessionForm.attendanceMap[pid])}
                      onChange={(e) =>
                        setSessionForm({
                          ...sessionForm,
                          attendanceMap: { ...sessionForm.attendanceMap, [pid]: e.target.checked },
                        })
                      }
                    />
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setSessionModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg">
              {saving ? 'Saving...' : 'Save Group Session'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
