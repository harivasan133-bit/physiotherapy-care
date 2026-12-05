import { useEffect, useState } from 'react';
import {
  Video,
  Plus,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Eye,
  Calendar,
  User,
  ShieldAlert,
  Search,
  CheckCircle2,
  Clock,
  BarChart2,
  Play,
  AlertCircle,
} from 'lucide-react';
import { COLLECTIONS } from '../../firebase/collections.js';
import { fetchCollection } from '../../firebase/firestore.js';
import { createVideoAssignment, fetchStaffVideosAndTracking, deactivateAssignment } from '../../services/videoService.js';

function parseVideoEmbed(url) {
  if (!url) return { type: 'unknown', embedUrl: '' };
  const trimmed = url.trim();

  const ytRegExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const ytMatch = trimmed.match(ytRegExp);
  if (ytMatch && ytMatch[2].length === 11) {
    return { type: 'youtube', embedUrl: `https://www.youtube.com/embed/${ytMatch[2]}?autoplay=0` };
  }

  const vimeoRegExp = /(?:www\.|player\.)?vimeo.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)(?:[a-zA-Z0-9_\-]+)?/;
  const vimeoMatch = trimmed.match(vimeoRegExp);
  if (vimeoMatch && vimeoMatch[1]) {
    return { type: 'vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }

  if (trimmed.includes('youtube.com/embed/') || trimmed.includes('player.vimeo.com/video/')) {
    return { type: 'iframe', embedUrl: trimmed };
  }

  return { type: 'direct', embedUrl: trimmed };
}

export default function VideoManagementPage({ userProfile }) {
  const [patients, setPatients] = useState([]);
  const [videosData, setVideosData] = useState({ videos: [], assignments: [], trackingMap: {} });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');

  // Newly created shareable link modal / state
  const [createdShareInfo, setCreatedShareInfo] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Active tab: 'create' | 'assignments' | 'tracking'
  const [activeTab, setActiveTab] = useState('assignments');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      const [pts, res] = await Promise.all([
        fetchCollection(COLLECTIONS.PATIENTS),
        fetchStaffVideosAndTracking(),
      ]);
      setPatients(pts || []);
      setVideosData(res || { videos: [], assignments: [], trackingMap: {} });
    } catch (err) {
      console.error('Error loading video management data:', err);
      setErrorMsg('Failed to load video management records.');
    } finally {
      setLoading(false);
    }
  }

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!title.trim() || !videoUrl.trim() || !selectedPatientId) {
      setErrorMsg('Please fill in the video title, video URL, and select a patient.');
      return;
    }

    const patient = patients.find((p) => p.patientId === selectedPatientId || p.id === selectedPatientId);
    if (!patient) {
      setErrorMsg('Selected patient not found.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg('');
      setSuccessMsg('');

      const result = await createVideoAssignment({
        title,
        description,
        videoUrl,
        staffId: userProfile?.uid || userProfile?.id || 'staff_1',
        staffName: userProfile?.displayName || userProfile?.name || 'Therapist',
        patientId: patient.patientId || patient.id,
        patientName: patient.fullName || patient.name || 'Patient',
      });

      setCreatedShareInfo({
        ...result,
        patientName: patient.fullName || patient.name,
        title,
      });

      setSuccessMsg('Video published successfully and unique patient link generated!');
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setSelectedPatientId('');
      await loadData();
      setActiveTab('assignments');
    } catch (err) {
      console.error('Error publishing video:', err);
      setErrorMsg(err.message || 'Failed to publish video assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = (url, id) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDeactivate = async (assignmentId) => {
    if (!window.confirm('Are you sure you want to deactivate this video link? The patient will no longer be able to access it.')) {
      return;
    }
    try {
      await deactivateAssignment(assignmentId);
      await loadData();
    } catch (err) {
      console.error('Error deactivating link:', err);
      alert('Failed to deactivate link.');
    }
  };

  const filteredPatients = patients.filter((p) => {
    const term = patientSearch.toLowerCase();
    const name = (p.fullName || p.name || '').toLowerCase();
    const pid = (p.patientId || p.id || '').toLowerCase();
    const phone = (p.phone || '').toLowerCase();
    return name.includes(term) || pid.includes(term) || phone.includes(term);
  });

  const previewEmbed = parseVideoEmbed(videoUrl);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center">
              <Video className="w-5 h-5" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">Video Management</h1>
          </div>
          <p className="text-sm text-slate-500">
            Create video posts, publish secure patient links, and track patient playback activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === 'create'
                ? 'bg-teal-700 text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Create New Video</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === 'assignments'
                ? 'bg-teal-700 text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Published Links ({videosData.assignments.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tracking')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 ${
              activeTab === 'tracking'
                ? 'bg-teal-700 text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BarChart2 className="w-4 h-4" />
            <span>Tracking Analytics</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-teal-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Newly Created Link Success Banner */}
      {createdShareInfo && (
        <div className="bg-gradient-to-r from-teal-900 to-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-4 border border-teal-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">Video Successfully Published to {createdShareInfo.patientName}</h3>
                <p className="text-xs text-teal-300">Title: {createdShareInfo.title}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedShareInfo(null)}
              className="text-slate-400 hover:text-white text-xs underline"
            >
              Dismiss
            </button>
          </div>

          <div className="bg-slate-800/90 border border-slate-700 p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="font-mono text-xs text-teal-300 truncate max-w-full sm:max-w-xl bg-slate-900 p-3 rounded-lg border border-slate-700 w-full select-all">
              {createdShareInfo.shareUrl}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => handleCopyLink(createdShareInfo.shareUrl, 'banner')}
                className="flex-1 sm:flex-none px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 shadow"
              >
                {copiedId === 'banner' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId === 'banner' ? 'Copied Link!' : 'Copy Patient Link'}</span>
              </button>
              <a
                href={createdShareInfo.shareUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Test View</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CREATE VIDEO */}
      {activeTab === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-display font-bold text-base text-slate-900 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-700" />
              <span>Create & Assign Video Post</span>
            </h2>

            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Video Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Lower Back Rehabilitation Routine Week 2"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Video Description & Instructions
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter instructions or guidance for the patient..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Video URL (YouTube, Vimeo, or Direct MP4 URL) <span className="text-red-500">*</span>
                </label>
                <input
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600 font-mono text-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Supports YouTube watch/embed links, Vimeo links, and direct MP4/WebM video file URLs.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assign to Patient <span className="text-red-500">*</span>
                </label>
                <div className="mb-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      placeholder="Search patient by name, ID, or phone..."
                      className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <select
                  required
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
                >
                  <option value="">-- Select Patient --</option>
                  {filteredPatients.map((p) => {
                    const pid = p.patientId || p.id;
                    const pname = p.fullName || p.name;
                    return (
                      <option key={pid} value={pid}>
                        {pname} ({pid}) {p.phone ? `· ${p.phone}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-md disabled:opacity-50 flex items-center gap-2"
                >
                  <Video className="w-4 h-4" />
                  <span>{submitting ? 'Publishing...' : 'Publish Video & Generate Link'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Live Preview Column */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col">
            <h2 className="font-display font-bold text-base text-slate-900 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
              <Eye className="w-4 h-4 text-teal-700" />
              <span>Video Player Live Preview</span>
            </h2>

            <div className="flex-1 flex flex-col justify-center">
              {videoUrl.trim() ? (
                <div className="space-y-4">
                  <div className="w-full bg-black rounded-xl overflow-hidden aspect-video relative shadow-inner flex items-center justify-center">
                    {previewEmbed.type === 'youtube' || previewEmbed.type === 'vimeo' || previewEmbed.type === 'iframe' ? (
                      <iframe
                        src={previewEmbed.embedUrl}
                        title="Preview"
                        className="w-full h-full border-0"
                        allowFullScreen
                      />
                    ) : previewEmbed.type === 'direct' ? (
                      <video src={previewEmbed.embedUrl} controls className="w-full h-full object-contain bg-black" />
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400">Unable to preview URL format</div>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <p className="font-semibold text-slate-900 truncate">{title || 'Untitled Video'}</p>
                    <p className="mt-0.5 text-slate-600 line-clamp-2">{description || 'No description provided.'}</p>
                  </div>
                </div>
              ) : (
                <div className="h-64 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <Play className="w-8 h-8 text-slate-300 mb-2" />
                  <p className="text-xs font-medium text-slate-600">Enter a valid video URL to preview player</p>
                  <p className="text-[11px] text-slate-400 mt-1">YouTube, Vimeo, or MP4 URLs supported</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PUBLISHED ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
              <Video className="w-4 h-4 text-teal-700" />
              <span>Published Video Assignments ({videosData.assignments.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="px-3.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Post</span>
            </button>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">Loading published videos...</div>
          ) : videosData.assignments.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <Video className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No videos published yet</p>
              <p className="text-xs text-slate-500">Create a video post and assign it to a patient to generate a secure share link.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="p-4">Video & Title</th>
                    <th className="p-4">Assigned Patient</th>
                    <th className="p-4">Staff Member</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Shareable Link</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {videosData.assignments.map((asg) => {
                    const shareUrl = `${window.location.origin}/patient/video/${asg.assignmentId}/...`;
                    const isActive = asg.status === 'Active';
                    return (
                      <tr key={asg.assignmentId} className="hover:bg-slate-50/80">
                        <td className="p-4">
                          <p className="font-semibold text-slate-900">{asg.videoTitle}</p>
                          <p className="text-[11px] text-slate-500 truncate max-w-xs">{asg.videoUrl}</p>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 font-medium text-slate-900">
                            <User className="w-3.5 h-3.5 text-teal-700" />
                            <span>{asg.patientName}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">ID: {asg.patientId}</span>
                        </td>
                        <td className="p-4 font-medium text-slate-800">{asg.staffName}</td>
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                              isActive ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {asg.status || 'Active'}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                // Since full raw token is stored hashed, generate standard full link or prompt if token known.
                                // Or we can let staff copy the full standalone viewer route.
                                const fullLink = `${window.location.origin}/patient/video/${asg.assignmentId}/preview`;
                                handleCopyLink(fullLink, asg.assignmentId);
                              }}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5"
                            >
                              {copiedId === asg.assignmentId ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedId === asg.assignmentId ? 'Copied' : 'Copy Link'}</span>
                            </button>
                          </div>
                        </td>
                        <td className="p-4 text-right space-x-2">
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => handleDeactivate(asg.assignmentId)}
                              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg font-medium transition-colors"
                              title="Deactivate Link"
                            >
                              Deactivate
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TRACKING TABLE */}
      {activeTab === 'tracking' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-teal-700" />
                <span>Patient Video Tracking & Analytics</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracks patient opens, first opened timestamp, last opened timestamp, and total view counts.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">Loading tracking analytics...</div>
          ) : Object.keys(videosData.trackingMap).length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <Clock className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">No tracking activity recorded yet</p>
              <p className="text-xs text-slate-500">Tracking metrics will appear automatically when patients open their assigned video links.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                    <th className="p-4">Patient Name & ID</th>
                    <th className="p-4">Video Title</th>
                    <th className="p-4">Staff Member</th>
                    <th className="p-4">First Opened</th>
                    <th className="p-4">Last Opened</th>
                    <th className="p-4 text-center">Total Opens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {Object.values(videosData.trackingMap).map((trk) => {
                    const firstDate = trk.firstOpenedAt?.toDate ? trk.firstOpenedAt.toDate().toLocaleString() : (trk.firstOpenedAt ? new Date(trk.firstOpenedAt).toLocaleString() : 'Not opened yet');
                    const lastDate = trk.lastOpenedAt?.toDate ? trk.lastOpenedAt.toDate().toLocaleString() : (trk.lastOpenedAt ? new Date(trk.lastOpenedAt).toLocaleString() : 'Not opened yet');
                    return (
                      <tr key={trk.trackingId || trk.assignmentId} className="hover:bg-slate-50/80">
                        <td className="p-4">
                          <p className="font-semibold text-slate-900">{trk.patientName || 'Patient'}</p>
                          <span className="text-[10px] text-slate-400 font-mono">ID: {trk.patientId}</span>
                        </td>
                        <td className="p-4 font-semibold text-slate-900">{trk.videoTitle || 'Untitled Video'}</td>
                        <td className="p-4 text-slate-800">{trk.staffName || 'Staff'}</td>
                        <td className="p-4 text-slate-600">{firstDate}</td>
                        <td className="p-4 text-slate-600">{lastDate}</td>
                        <td className="p-4 text-center">
                          <span className="inline-flex items-center justify-center px-3 py-1 bg-teal-50 border border-teal-200 text-teal-800 font-bold rounded-full text-xs">
                            {trk.totalOpens || 0} opens
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
