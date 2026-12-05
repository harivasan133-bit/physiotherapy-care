import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase/firebaseConfig.js';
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
    let hash = 0;
    for (let i = 0; i < token.length; i++) {
      const char = token.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return `fallback_${Math.abs(hash).toString(16)}`;
  }
}

export async function uploadPatientVideo({ patientId, patientName, staffId, staffName, title, description, file, onProgress }) {
  if (!patientId || !title || !file) {
    throw new Error('Patient ID, title, and video file are required.');
  }

  const videoId = generateDocId('pvid');
  const linkId = generateDocId('plink');
  const rawToken = `${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}${Date.now().toString(36)}`;
  const accessTokenHash = await hashToken(rawToken);

  let downloadUrl = '';
  let storagePath = '';

  // Attempt Firebase Storage upload if storage is initialized
  if (storage && file) {
    try {
      storagePath = `patient_videos/${patientId}/${videoId}_${file.name}`;
      const storageRef = ref(storage, storagePath);
      const uploadTask = uploadBytesResumable(storageRef, file);

      await new Promise((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            if (onProgress) onProgress(Math.round(progress));
          },
          (error) => {
            console.warn('Storage upload error, using object URL fallback:', error);
            resolve(); // Fallback
          },
          async () => {
            try {
              downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
              resolve();
            } catch (err) {
              resolve();
            }
          }
        );
      });
    } catch (err) {
      console.warn('Firebase storage initialization error, using local fallback:', err);
    }
  }

  // Fallback to local DataURL / Blob URL if storage upload didn't populate downloadUrl
  if (!downloadUrl) {
    downloadUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    });
  }

  const videoPayload = {
    videoId,
    patientId: String(patientId),
    patientName: String(patientName || 'Patient'),
    staffId: String(staffId || ''),
    staffName: String(staffName || 'Staff'),
    title: String(title).trim(),
    description: String(description || '').trim(),
    storagePath,
    downloadUrl,
    createdAt: serverTimestamp(),
    status: 'Active',
  };

  const linkPayload = {
    linkId,
    videoId,
    patientId: String(patientId),
    accessTokenHash,
    createdAt: serverTimestamp(),
    status: 'Active',
  };

  const trackingPayload = {
    trackingId: linkId,
    linkId,
    videoId,
    patientId: String(patientId),
    patientName: String(patientName || 'Patient'),
    videoTitle: String(title).trim(),
    firstOpenedAt: null,
    lastOpenedAt: null,
    totalOpens: 0,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'patientVideos', videoId), videoPayload);
    await setDoc(doc(db, 'patientVideoLinks', linkId), linkPayload);
    await setDoc(doc(db, 'patientVideoTracking', linkId), trackingPayload);

    const shareUrl = `${window.location.origin}/patient-video/${linkId}/${rawToken}`;
    return { videoId, linkId, shareUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'patientVideos');
  }
}

export async function getPatientVideosForPatient(patientId) {
  if (!patientId) return [];
  try {
    const [videosSnap, linksSnap, trackingSnap] = await Promise.all([
      getDocs(query(collection(db, 'patientVideos'), where('patientId', '==', String(patientId)))),
      getDocs(query(collection(db, 'patientVideoLinks'), where('patientId', '==', String(patientId)))),
      getDocs(query(collection(db, 'patientVideoTracking'), where('patientId', '==', String(patientId)))),
    ]);

    const videos = videosSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const links = linksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const trackingMap = {};
    trackingSnap.docs.forEach((d) => {
      trackingMap[d.id] = d.data();
    });

    return videos.map((vid) => {
      const lnk = links.find((l) => l.videoId === vid.videoId || l.id === vid.videoId) || {};
      const trk = trackingMap[lnk.linkId || lnk.id] || {};
      return {
        ...vid,
        linkId: lnk.linkId || lnk.id || '',
        linkStatus: lnk.status || 'Active',
        tracking: trk,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'patientVideos');
    return [];
  }
}

export async function revokePatientVideoLink(linkId) {
  if (!linkId) return;
  try {
    const linkRef = doc(db, 'patientVideoLinks', linkId);
    const linkSnap = await getDoc(linkRef);
    if (linkSnap.exists()) {
      const data = linkSnap.data();
      await updateDoc(linkRef, { status: 'Revoked', updatedAt: serverTimestamp() });
      if (data.videoId) {
        await updateDoc(doc(db, 'patientVideos', data.videoId), { status: 'Revoked', updatedAt: serverTimestamp() });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'patientVideoLinks');
  }
}

export async function getPatientVideoByToken(linkId, token) {
  if (!linkId || !token) {
    throw new Error('Invalid or incomplete viewing link parameters.');
  }

  const linkRef = doc(db, 'patientVideoLinks', linkId);
  const linkSnap = await getDoc(linkRef);
  if (!linkSnap.exists()) {
    throw new Error('This video link is invalid or does not exist.');
  }

  const linkData = { id: linkSnap.id, ...linkSnap.data() };
  if (linkData.status !== 'Active') {
    throw new Error('This video link has been revoked or deactivated by the department.');
  }

  const providedHash = await hashToken(token);
  if (providedHash !== linkData.accessTokenHash) {
    throw new Error('Unauthorized or invalid access token for this video.');
  }

  const videoRef = doc(db, 'patientVideos', linkData.videoId);
  const videoSnap = await getDoc(videoRef);
  if (!videoSnap.exists()) {
    throw new Error('The requested patient video could not be found.');
  }
  const video = { id: videoSnap.id, ...videoSnap.data() };
  if (video.status !== 'Active') {
    throw new Error('This video is no longer active.');
  }

  // Update tracking
  const trackingRef = doc(db, 'patientVideoTracking', linkId);
  const trackingSnap = await getDoc(trackingRef);
  const now = serverTimestamp();

  if (trackingSnap.exists()) {
    const current = trackingSnap.data();
    const updates = {
      totalOpens: increment(1),
      lastOpenedAt: now,
      updatedAt: now,
    };
    if (!current.firstOpenedAt) {
      updates.firstOpenedAt = now;
    }
    await updateDoc(trackingRef, updates);
  } else {
    await setDoc(trackingRef, {
      trackingId: linkId,
      linkId,
      videoId: linkData.videoId,
      patientId: linkData.patientId,
      patientName: video.patientName,
      videoTitle: video.title,
      firstOpenedAt: now,
      lastOpenedAt: now,
      totalOpens: 1,
      updatedAt: now,
    });
  }

  const updatedTrkSnap = await getDoc(trackingRef);
  const tracking = updatedTrkSnap.exists() ? updatedTrkSnap.data() : null;

  return {
    video,
    link: linkData,
    tracking,
  };
}
