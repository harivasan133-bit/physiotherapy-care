import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Play, Pause, AlertCircle, CheckCircle2, Building2, Calendar, User, ExternalLink, ShieldCheck } from 'lucide-react';
import { getPatientAssignmentAndVideo } from '../../services/videoService.js';

function parseVideoEmbed(url) {
  if (!url) return { type: 'unknown', embedUrl: '' };

  const trimmed = url.trim();

  // YouTube match
  const ytRegExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const ytMatch = trimmed.match(ytRegExp);
  if (ytMatch && ytMatch[2].length === 11) {
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[2]}?autoplay=0`,
    };
  }

  // Vimeo match
  const vimeoRegExp = /(?:www\.|player\.)?vimeo.com\/(?:channels\/(?:\w+\/)?|groups\/(?:[^\/]*)\/videos\/|album\/(?:\d+)\/video\/|video\/|)(\d+)(?:[a-zA-Z0-9_\-]+)?/;
  const vimeoMatch = trimmed.match(vimeoRegExp);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      type: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  // If already an embed iframe or direct url
  if (trimmed.includes('youtube.com/embed/') || trimmed.includes('player.vimeo.com/video/')) {
    return { type: 'iframe', embedUrl: trimmed };
  }

  // Direct MP4 / WebM / video file
  return { type: 'direct', embedUrl: trimmed };
}

export default function PatientVideoPlayerPage() {
  const { assignmentId, token } = useParams();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    async function loadVideo() {
      try {
        setLoading(true);
        setErrorMsg('');
        const result = await getPatientAssignmentAndVideo(assignmentId, token);
        setData(result);
      } catch (err) {
        console.error('Error loading patient video:', err);
        setErrorMsg(err.message || 'This video link is invalid, expired, or has been deactivated.');
      } finally {
        setLoading(false);
      }
    }
    if (assignmentId && token) {
      loadVideo();
    } else {
      setErrorMsg('Invalid or incomplete video access link.');
      setLoading(false);
    }
  }, [assignmentId, token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6 text-white">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 flex items-center justify-center animate-pulse shadow-lg shadow-teal-900/50">
            <Play className="w-6 h-6 fill-white" />
          </div>
          <div>
            <p className="font-display font-semibold text-lg">Loading assigned video session...</p>
            <p className="text-xs text-slate-400 mt-1">Physiotherapy Care secure portal</p>
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-8 text-center shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-5">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl font-bold text-white mb-2">Unavailable Video Link</h1>
          <p className="text-sm text-slate-300 leading-relaxed mb-6">
            {errorMsg || 'This link may have expired, been deactivated, or is incorrect. Please contact your therapist for assistance.'}
          </p>
          <div className="pt-4 border-t border-slate-700/80 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Building2 className="w-4 h-4 text-teal-400" />
            <span>Physiotherapy Care Patient Portal</span>
          </div>
        </div>
      </div>
    );
  }

  const { video, assignment, tracking } = data;
  const parsed = parseVideoEmbed(video.videoUrl);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-teal-500 selection:text-white">
      {/* Top Header */}
      <header className="w-full bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-md">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display font-bold text-base text-white tracking-tight">Physiotherapy Care</h1>
            <p className="text-[11px] text-teal-400 font-medium">Assigned Patient Video Session</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-800/80 border border-slate-700 px-3 py-1.5 rounded-lg">
          <ShieldCheck className="w-4 h-4 text-teal-400" />
          <span>Secure Private Link for <strong className="text-white">{assignment.patientName}</strong></span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-8 flex flex-col gap-6">
        {/* Video Player Container */}
        <div className="w-full bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-2xl relative aspect-video flex items-center justify-center">
          {parsed.type === 'youtube' || parsed.type === 'vimeo' || parsed.type === 'iframe' ? (
            <iframe
              src={parsed.embedUrl}
              title={video.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : parsed.type === 'direct' ? (
            <video
              src={parsed.embedUrl}
              controls
              controlsList="nodownload"
              playsInline
              className="w-full h-full object-contain bg-black"
            >
              Your browser does not support the video tag.
            </video>
          ) : (
            <div className="p-8 text-center">
              <AlertCircle className="w-10 h-10 text-amber-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-200">Unable to preview video URL directly.</p>
              <a
                href={video.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                <span>Open Video in New Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Video Info Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">{video.title}</h2>
            <div className="flex items-center gap-3 text-xs text-slate-400 bg-slate-800/70 border border-slate-700 px-3 py-1.5 rounded-lg shrink-0">
              <User className="w-3.5 h-3.5 text-teal-400" />
              <span>Prescribed by: <strong className="text-slate-200">{video.staffName}</strong></span>
            </div>
          </div>

          {video.description && (
            <div className="text-sm text-slate-300 leading-relaxed bg-slate-950/60 border border-slate-800 p-4 rounded-xl whitespace-pre-wrap">
              {video.description}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-400" />
              <span>Assigned Patient: <strong className="text-white">{assignment.patientName}</strong> ({assignment.patientId})</span>
            </div>
            <div className="flex items-center gap-2 text-teal-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>Session Verified & Logged</span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full bg-slate-900/60 border-t border-slate-800 py-4 px-6 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} Physiotherapy Care Department. All rights reserved. Patient playback secure view.</p>
      </footer>
    </div>
  );
}
