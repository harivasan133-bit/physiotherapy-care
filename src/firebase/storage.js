import { ref, uploadBytesResumable, getBlob, deleteObject } from 'firebase/storage';
import { storage } from './firebaseConfig.js';

export function uploadPatientFile(patientId, documentId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `patients/${patientId}/${documentId}/${safeName}`;
    const storageRef = ref(storage, storagePath);
    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
    });

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => reject(error),
      () => {
        resolve({
          storagePath,
          fileName: file.name,
          contentType: file.type || 'application/octet-stream',
          fileSize: file.size,
        });
      }
    );
  });
}

export async function downloadProtectedDocument(storagePath, fileName) {
  const storageRef = ref(storage, storagePath);
  const blob = await getBlob(storageRef);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'patient-document';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function deleteProtectedFile(storagePath) {
  const storageRef = ref(storage, storagePath);
  await deleteObject(storageRef);
}
