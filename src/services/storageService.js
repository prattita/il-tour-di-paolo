import {
  deleteObject,
  getBlob,
  getDownloadURL,
  getMetadata,
  ref,
  uploadBytes,
} from 'firebase/storage'
import { getFirebaseStorage } from '../lib/firebase'

function requireStorage() {
  const storage = getFirebaseStorage()
  if (!storage) {
    throw new Error('Firebase Storage is not available. Check Firebase configuration.')
  }
  return storage
}

/** Path: `images/{pendingId}/{photoId}/photo` — legacy single-photo upload (random photoId). */
export async function uploadPendingPhoto(pendingId, photoId, file) {
  const storage = requireStorage()
  const imagePath = `images/${pendingId}/${photoId}/photo`
  const storageRef = ref(storage, imagePath)
  await uploadBytes(storageRef, file)
  const imageUrl = await getDownloadURL(storageRef)
  return { imageUrl, imagePath }
}

/**
 * One URL-safe path segment (pendingId is already composite; taskId must not add `/`).
 * @param {string} id
 */
function storagePathSegment(id) {
  if (typeof id !== 'string' || !id.trim()) return '_'
  return id.replace(/\//g, '_').slice(0, 700)
}

/**
 * Multi-photo submission: stable slot 1–3 under `images/{pendingId}/{taskId}/photo_{n}/photo`.
 * Optional gallery thumb lives beside it at `.../thumb`.
 * taskId isolates blobs per task so later submissions for the same activity do not overwrite
 * objects still referenced by older feed posts (same pendingId, different task).
 * @param {string} pendingId
 * @param {string} taskId
 * @param {1|2|3} slot
 * @param {File} file
 * @param {Blob | null} [thumbBlob]
 */
export async function uploadPendingPhotoSlot(pendingId, taskId, slot, file, thumbBlob) {
  if (slot < 1 || slot > 3) throw new Error('Photo slot must be 1–3.')
  const storage = requireStorage()
  const t = storagePathSegment(taskId)
  const slotDir = `images/${pendingId}/${t}/photo_${slot}`
  const imagePath = `${slotDir}/photo`
  const storageRef = ref(storage, imagePath)

  const originalUpload = uploadBytes(storageRef, file).then(() => getDownloadURL(storageRef))
  if (!thumbBlob) {
    const imageUrl = await originalUpload
    return { imageUrl, imagePath, thumbUrl: null, thumbPath: null }
  }

  const thumbPath = `${slotDir}/thumb`
  const thumbRef = ref(storage, thumbPath)
  const thumbUpload = uploadBytes(thumbRef, thumbBlob, { contentType: 'image/jpeg' }).then(() =>
    getDownloadURL(thumbRef),
  )
  const [imageUrl, thumbUrl] = await Promise.all([originalUpload, thumbUpload])
  return { imageUrl, imagePath, thumbUrl, thumbPath }
}

/**
 * Download an existing original. Read-only.
 * @param {string} imagePath
 */
export async function downloadStorageBlob(imagePath) {
  if (!imagePath) throw new Error('Missing storage path.')
  const storage = requireStorage()
  return getBlob(ref(storage, imagePath))
}

/**
 * @param {string} imagePath
 * @returns {Promise<{ size: number, md5Hash: string, generation: string } | null>}
 */
export async function getStorageObjectFingerprint(imagePath) {
  if (!imagePath) return null
  const storage = requireStorage()
  try {
    const meta = await getMetadata(ref(storage, imagePath))
    return {
      size: Number(meta.size) || 0,
      md5Hash: typeof meta.md5Hash === 'string' ? meta.md5Hash : '',
      generation: typeof meta.generation === 'string' ? meta.generation : String(meta.generation || ''),
    }
  } catch (e) {
    if (e?.code === 'storage/object-not-found') return null
    throw e
  }
}

export async function storageObjectExists(imagePath) {
  const fingerprint = await getStorageObjectFingerprint(imagePath)
  return Boolean(fingerprint)
}

export async function getStorageDownloadUrl(imagePath) {
  if (!imagePath) throw new Error('Missing storage path.')
  const storage = requireStorage()
  return getDownloadURL(ref(storage, imagePath))
}

/**
 * Upload a gallery thumbnail to a `/thumb` path only. Never writes originals.
 * @param {string} thumbPath
 * @param {Blob} blob
 */
export async function uploadGalleryThumb(thumbPath, blob) {
  if (typeof thumbPath !== 'string' || !thumbPath.endsWith('/thumb')) {
    throw new Error('Refusing to upload a thumbnail to a non-thumb path.')
  }
  if (thumbPath.endsWith('/photo')) {
    throw new Error('Refusing to overwrite an original photo.')
  }
  const storage = requireStorage()
  const thumbRef = ref(storage, thumbPath)
  await uploadBytes(thumbRef, blob, { contentType: 'image/jpeg' })
  const thumbUrl = await getDownloadURL(thumbRef)
  return { thumbUrl, thumbPath }
}

export async function deleteSubmissionPhotoByPath(imagePath) {
  if (!imagePath) return
  const storage = requireStorage()
  try {
    await deleteObject(ref(storage, imagePath))
  } catch (e) {
    if (e?.code !== 'storage/object-not-found') throw e
  }
}

/** Delete every path; ignores empty entries. */
export async function deleteSubmissionPhotosByPaths(paths) {
  const list = Array.isArray(paths) ? paths.filter(Boolean) : []
  for (const p of list) {
    await deleteSubmissionPhotoByPath(p)
  }
}
