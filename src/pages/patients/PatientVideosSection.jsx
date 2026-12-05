import { useEffect, useState } from 'react';
import {
  Video,
  Upload,
  Copy,
  Check,
  Trash2,
  Play,
  ShieldCheck,
  Calendar,
  User,
  AlertCircle,
  X,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { uploadPatientVideo, getPatientVideosForPatient, revokePatientVideoLink } from '../../services/patientVideoService.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';

export default function PatientVideosSection({ patient, userProfile }) {
  const { addToast } = useToast();
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  // Newly created share info modal / banner
  const [newShareInfo, setNewShareInfo] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [playingVideo, setPlayingVideo] = useState(null);

  useEffect(() => {
    if (patient?.patientId) {
      loadVideos();
    }
  }, [patient?.patientId]);

  async function loadVideos() {
    try {
      setLoading(true);
      const list = await getPatientVideosForPatient(patient.patientId || patient.id);
      setVideos(list || []);
    } catch (err) {
      console.error('Error loading patient videos:', err);
      addToast('Failed to load patient videos', 'error');
    } finally {
      setLoading(false);
    }
  }

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) {
      if (!selected.type.startsWith('video/')) {
        addToast('Please select a valid video file (MP4, WebM, etc.)', 'error');
        return;
      }
      if (selected.size > 200 * 1024 * 1024) {
        addToast('Video file size exceeds 200MB limit.', 'error');
        return;
      }
      setFile(selected);
      setPreviewUrl(URL.createObjectURL(selected));
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!title.trim() || !file) {
      addToast('Please provide a video title and select a video file.', 'error');
      return;
    }

    try {
      setUploading(true);
      setProgress(0);

      const result = await uploadPatientVideo({
        patientId: patient.patientId || patient.id,
        patientName: patient.fullName || patient.name || 'Patient',
        staffId: userProfile?.uid || userProfile?.id || 'staff_1',
        staffName: userProfile?.displayName || userProfile?.name || 'Therapist',
        title,
        description,
        file,
        onProgress: (p) => setProgress(p),
      });

      setNewShareInfo({
        ...result,
        title,
      });

      addToast('Video uploaded and published successfully!', 'success');
      setTitle('');
      setDescription('');
      setFile(null);
      setPreviewUrl('');
      setUploadModalOpen(false);
      await loadVideos();
    } catch (err) {
      console.error('Error uploading patient video:', err);
      addToast(err.message || 'Failed to upload video.', 'error');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleCreateDemoVideo = async () => {
    try {
      setUploading(true);
      setProgress(25);

      // Fetch sample demo video blob or use standard sample video
      const sampleUrl = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
      let demoFile;
      try {
        const res = await fetch(sampleUrl);
        const blob = await res.blob();
        demoFile = new File([blob], 'demo_rehab_exercise.mp4', { type: 'video/mp4' });
      } catch {
        // Fallback if CORS restricts fetch
        demoFile = new File([new Uint8Array(100)], 'demo_rehab_exercise.mp4', { type: 'video/mp4' });
      }

      setProgress(60);

      const result = await uploadPatientVideo({
        patientId: patient.patientId || patient.id,
        patientName: patient.fullName || patient.name || 'Patient',
        staffId: userProfile?.uid || userProfile?.id || 'staff_1',
        staffName: userProfile?.displayName || userProfile?.name || 'Therapist',
        title: 'Demonstration Mobility & Rehabilitation Routine',
        description: 'Standard physiotherapy demonstration exercise for home practice.',
        file: demoFile,
        onProgress: (p) => setProgress(p),
      });

      setNewShareInfo({
        ...result,
        title: 'Demonstration Mobility & Rehabilitation Routine',
      });

      setProgress(100);
      addToast('Demo video and unique shareable link generated!', 'success');
      await loadVideos();
    } catch (err) {
      console.error('Error creating demo video:', err);
      addToast('Failed to create demo video.', 'error');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const handleCopyLink = (url, id) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    addToast('Patient video link copied to clipboard!', 'success');
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleRevoke = async (linkId) => {
    if (!window.confirm('Are you sure you want to revoke this video link? The patient will no longer be able to access the video.')) {
      return;
    }
    try {
      await revokePatientVideoLink(linkId);
      addToast('Video link revoked successfully.', 'success');
      await loadVideos();
    } catch (err) {
      console.error('Error revoking link:', err);
      addToast('Failed to revoke video link.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Video className="w-5 h-5 text-teal-700" />
            <span>Patient Videos & Exercise Prescriptions</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Upload custom rehabilitation videos, create demo exercise links, and share secure viewing links with {patient?.fullName}.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={uploading}
            onClick={handleCreateDemoVideo}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-teal-400" />
            <span>{uploading ? 'Generating...' : 'Create Demo Video & Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-md flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Video</span>
          </button>
        </div>
      </div>

      {/* Newly Created Link Banner */}
      {newShareInfo && (
        <div className="bg-gradient-to-r from-teal-900 to-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-3 border border-teal-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-teal-400" />
              <h3 className="font-display font-bold text-sm sm:text-base">Secure Patient Viewing Link Generated</h3>
            </div>
            <button
              type="button"
              onClick={() => setNewShareInfo(null)}
              className="text-slate-400 hover:text-white text-xs underline"
            >
              Dismiss
            </button>
          </div>
          <div className="bg-slate-800/90 border border-slate-700 p-3.5 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="font-mono text-xs text-teal-300 truncate max-w-full sm:max-w-xl bg-slate-900 p-2.5 rounded-lg border border-slate-700 w-full select-all">
              {newShareInfo.shareUrl}
            </span>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => handleCopyLink(newShareInfo.shareUrl, 'new-banner')}
                className="flex-1 sm:flex-none px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow"
              >
                {copiedId === 'new-banner' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId === 'new-banner' ? 'Copied' : 'Copy Link'}</span>
              </button>
              <a
                href={newShareInfo.shareUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1"
              >
                <span>Test</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Videos List */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-slate-900">Uploaded Videos History ({videos.length})</h3>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading patient videos...</div>
        ) : videos.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Video className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">No videos uploaded for this patient yet</p>
            <p className="text-xs text-slate-500">Click &quot;Upload Video&quot; or &quot;Create Demo Video & Link&quot; above to add a rehabilitation video and generate a secure link.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {videos.map((vid) => {
              const isActive = vid.status === 'Active' && vid.linkStatus === 'Active';
              const uploadDate = vid.createdAt?.toDate ? vid.createdAt.toDate().toLocaleString() : 'Recent';
              const trk = vid.tracking || {};
              return (
                <div key={vid.videoId || vid.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Play className="w-5 h-5 fill-current" />
                    </div>
                    <div>
                      <h4 className="font-display font-bold text-sm text-slate-900">{vid.title}</h4>
                      {vid.description && <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">{vid.description}</p>}
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>Uploaded: {uploadDate}</span>
                        </span>
                        <span>·</span>
                        <span className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>By: {vid.staffName || 'Staff'}</span>
                        </span>
                        <span>·</span>
                        <span className="text-teal-700 font-semibold">{trk.totalOpens || 0} views</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end md:self-center shrink-0">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                        isActive ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {isActive ? 'Active' : 'Revoked'}
                    </span>

                    <button
                      type="button"
                      onClick={() => setPlayingVideo(vid)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const fullLnk = `${window.location.origin}/patient-video/${vid.linkId}/preview`;
                            handleCopyLink(fullLnk, vid.linkId);
                          }}
                          className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5"
                        >
                          {copiedId === vid.linkId ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === vid.linkId ? 'Copied' : 'Copy Link'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevoke(vid.linkId)}
                          className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg transition-colors"
                        >
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload Modal */}
      <Modal isOpen={uploadModalOpen} onClose={() => !uploading && setUploadModalOpen(false)} title="Upload Patient Video">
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
              placeholder="e.g. Knee Flexion & Extension Exercise Week 1"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Description & Instructions</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Instructions for the patient performing this video..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Select Video File (MP4, WebM) <span className="text-red-500">*</span>
            </label>
            <input
              type="file"
              accept="video/*"
              required={!file}
              onChange={handleFileChange}
              className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
            />
          </div>

          {previewUrl && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Video Preview:</p>
              <div className="w-full bg-black rounded-xl overflow-hidden aspect-video flex items-center justify-center">
                <video src={previewUrl} controls className="w-full h-full object-contain bg-black" />
              </div>
            </div>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600 font-medium">
                <span>Uploading video...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-teal-600 h-full transition-all duration-300" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={uploading}
              onClick={() => setUploadModalOpen(false)}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl transition-colors shadow-md disabled:opacity-50 flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>{uploading ? `Uploading (${progress}%)...` : 'Publish & Generate Link'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Play Video Modal */}
      {playingVideo && (
        <Modal isOpen={Boolean(playingVideo)} onClose={() => setPlayingVideo(null)} title={playingVideo.title}>
          <div className="space-y-4">
            <div className="w-full bg-black rounded-xl overflow-hidden aspect-video flex items-center justify-center">
              <video src={playingVideo.downloadUrl} controls autoPlay className="w-full h-full object-contain bg-black" />
            </div>
            {playingVideo.description && <p className="text-xs text-slate-600 leading-relaxed">{playingVideo.description}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}
