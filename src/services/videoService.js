import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS } from '../firebase/collections.js';
import { generateDocId, handleFirestoreError, OperationType } from '../firebase/firestore.js';

async function hashToken(token) {
  if (!token) return '';
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(token);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Fallback simple hash if subtle crypto is unavailable
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      const char = token.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return `fallback_${Math.abs(hash).toString(16)}`;
  }
}

export async function createVideoAssignment({ title, description, videoUrl, staffId, staffName, patientId, patientName }) {
  const videoId = generateDocId('vid');
  const assignmentId = generateDocId('asg');
  const rawToken = `${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;
  const accessTokenHash = await hashToken(rawToken);

  const videoPayload = {
    videoId,
    staffId: staffId || '',
    staffName: staffName || 'Therapist',
    title: String(title || '').trim(),
    description: String(description || '').trim(),
    videoUrl: String(videoUrl || '').trim(),
    createdAt: serverTimestamp(),
    status: 'Active',
  };

  const assignmentPayload = {
    assignmentId,
    videoId,
    patientId: patientId || '',
    patientName: patientName || 'Patient',
    accessTokenHash,
    assignedAt: serverTimestamp(),
    status: 'Active',
  };

  const trackingPayload = {
    trackingId: assignmentId,
    assignmentId,
    videoId,
    patientId: patientId || '',
    patientName: patientName || 'Patient',
    staffName: staffName || 'Therapist',
    videoTitle: String(title || '').trim(),
    firstOpenedAt: null,
    lastOpenedAt: null,
    totalOpens: 0,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, COLLECTIONS.THERAPIST_VIDEOS, videoId), videoPayload);
    await setDoc(doc(db, COLLECTIONS.PATIENT_VIDEO_ASSIGNMENTS, assignmentId), assignmentPayload);
    await setDoc(doc(db, COLLECTIONS.PATIENT_VIDEO_TRACKING, assignmentId), trackingPayload);

    const shareUrl = `${window.location.origin}/patient/video/${assignmentId}/${rawToken}`;
    return { videoId, assignmentId, shareUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, COLLECTIONS.THERAPIST_VIDEOS);
  }
}

export async function fetchStaffVideosAndTracking() {
  try {
    const [videosSnap, assignmentsSnap, trackingSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.THERAPIST_VIDEOS), orderBy('createdAt', 'desc'))),
      getDocs(collection(db, COLLECTIONS.PATIENT_VIDEO_ASSIGNMENTS)),
      getDocs(collection(db, COLLECTIONS.PATIENT_VIDEO_TRACKING)),
    ]);

    const videos = videosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const assignments = assignmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const trackingMap = {};
    trackingSnap.docs.forEach((d) => {
      trackingMap[d.id] = d.data();
    });

    // Combine assignments with video info and tracking
    const combined = assignments.map((asg) => {
      const vid = videos.find((v) => v.videoId === asg.videoId || v.id === asg.videoId) || {};
      const trk = trackingMap[asg.assignmentId] || {};
      return {
        ...asg,
        videoTitle: vid.title || trk.videoTitle || 'Untitled Video',
        videoDescription: vid.description || '',
        videoUrl: vid.videoUrl || '',
        staffName: vid.staffName || trk.staffName || 'Staff',
        createdAt: vid.createdAt || asg.assignedAt,
        tracking: trk,
      };
    });

    return {
      videos,
      assignments: combined,
      trackingMap,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.THERAPIST_VIDEOS);
    return { videos: [], assignments: [], trackingMap: {} };
  }
}

export async function getPatientAssignmentAndVideo(assignmentId, token) {
  if (!assignmentId || !token) {
    throw new Error('Invalid link parameters.');
  }

  const asgRef = doc(db, COLLECTIONS.PATIENT_VIDEO_ASSIGNMENTS, assignmentId);
  const asgSnap = await getDoc(asgRef);
  if (!asgSnap.exists()) {
    throw new Error('This video link is invalid or does not exist.');
  }

  const assignment = { id: asgSnap.id, ...asgSnap.data() };
  if (assignment.status !== 'Active') {
    throw new Error('This video link has been deactivated by the staff.');
  }

  const providedHash = await hashToken(token);
  if (providedHash !== assignment.accessTokenHash) {
    throw new Error('Unauthorized or invalid access token for this video.');
  }

  // Fetch video
  const vidRef = doc(db, COLLECTIONS.THERAPIST_VIDEOS, assignment.videoId);
  const vidSnap = await getDoc(vidRef);
  if (!vidSnap.exists()) {
    throw new Error('The assigned video could not be found.');
  }
  const video = { id: vidSnap.id, ...vidSnap.data() };

  // Update tracking stats
  const trackingRef = doc(db, COLLECTIONS.PATIENT_VIDEO_TRACKING, assignmentId);
  const trackingSnap = await getDoc(trackingRef);
  const now = serverTimestamp();

  if (trackingSnap.exists()) {
    const currentData = trackingSnap.data();
    const updates = {
      totalOpens: increment(1),
      lastOpenedAt: now,
      updatedAt: now,
    };
    if (!currentData.firstOpenedAt) {
      updates.firstOpenedAt = now;
    }
    await updateDoc(trackingRef, updates);
  } else {
    await setDoc(trackingRef, {
      trackingId: assignmentId,
      assignmentId,
      videoId: assignment.videoId,
      patientId: assignment.patientId,
      patientName: assignment.patientName,
      staffName: video.staffName,
      videoTitle: video.title,
      firstOpenedAt: now,
      lastOpenedAt: now,
      totalOpens: 1,
      updatedAt: now,
    });
  }

  const updatedTrackingSnap = await getDoc(trackingRef);
  const tracking = updatedTrackingSnap.exists() ? updatedTrackingSnap.data() : null;

  return {
    video,
    assignment,
    tracking,
  };
}

export async function deactivateAssignment(assignmentId) {
  try {
    const ref = doc(db, COLLECTIONS.PATIENT_VIDEO_ASSIGNMENTS, assignmentId);
    await updateDoc(ref, { status: 'Deactivated', updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, COLLECTIONS.PATIENT_VIDEO_ASSIGNMENTS);
  }
}
