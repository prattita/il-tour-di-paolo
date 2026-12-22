import { collection, doc, getDocs, updateDoc } from 'firebase/firestore'
import { getFirebaseDb } from '../lib/firebase'
import { createGalleryThumbnail } from '../lib/imageThumb'
import {
  galleryThumbPathForOriginal,
  storagePathFromDownloadUrl,
} from '../lib/feedPhotos'
import { getGroup } from './groupService'
import {
  downloadStorageBlob,
  getStorageDownloadUrl,
  getStorageObjectFingerprint,
  storageObjectExists,
  uploadGalleryThumb,
} from './storageService'

function requireDb() {
  const db = getFirebaseDb()
  if (!db) {
    throw new Error('Firestore is not available. Check Firebase configuration.')
  }
  return db
}

function fingerprintsMatch(before, after) {
  return Boolean(
    before &&
      after &&
      before.size === after.size &&
      before.md5Hash === after.md5Hash &&
      before.generation === after.generation,
  )
}

function originalPathForPhoto(photo) {
  const raw =
    photo && typeof photo.path === 'string' && photo.path.length > 0
      ? photo.path
      : photo && typeof photo.url === 'string'
        ? storagePathFromDownloadUrl(photo.url)
        : ''
  return typeof raw === 'string' ? raw.replace(/^\/+/, '') : ''
}

function photosFromDoc(data) {
  if (Array.isArray(data?.photos) && data.photos.length > 0) return data.photos
  if (typeof data?.imageUrl === 'string' && data.imageUrl.length > 0) {
    return [
      {
        url: data.imageUrl,
        path: typeof data.imagePath === 'string' ? data.imagePath : '',
        width: typeof data.imageWidth === 'number' && data.imageWidth > 0 ? data.imageWidth : 4,
        height: typeof data.imageHeight === 'number' && data.imageHeight > 0 ? data.imageHeight : 3,
      },
    ]
  }
  return []
}

function photoNeedsThumb(photo) {
  return !(photo && typeof photo.thumbUrl === 'string' && photo.thumbUrl.length > 0)
}

/**
 * Create or reuse a sibling thumbnail for one photo. Never writes the original path.
 * @param {object} photo
 * @returns {Promise<object>}
 */
export async function ensurePhotoGalleryThumb(photo) {
  if (!photo || typeof photo.url !== 'string' || !photo.url) return photo
  if (!photoNeedsThumb(photo)) return photo

  const originalPath = originalPathForPhoto(photo)
  const thumbPath = galleryThumbPathForOriginal(originalPath)
  if (!originalPath || !thumbPath) {
    throw new Error('Could not determine a safe thumbnail path for this photo.')
  }
  if (thumbPath === originalPath || !thumbPath.endsWith('/thumb') || originalPath.endsWith('/thumb')) {
    throw new Error('Refusing to write a thumbnail over an original photo.')
  }

  const before = await getStorageObjectFingerprint(originalPath)
  if (!before) {
    throw new Error('Original photo is missing in Storage; stopping so nothing else is changed.')
  }

  let thumbUrl
  if (await storageObjectExists(thumbPath)) {
    thumbUrl = await getStorageDownloadUrl(thumbPath)
  } else {
    const originalBlob = await downloadStorageBlob(originalPath)
    const thumb = await createGalleryThumbnail(originalBlob)
    const uploaded = await uploadGalleryThumb(thumbPath, thumb.blob)
    thumbUrl = uploaded.thumbUrl
  }

  const after = await getStorageObjectFingerprint(originalPath)
  if (!fingerprintsMatch(before, after)) {
    throw new Error('Original photo changed during thumbnail creation; stopping.')
  }

  return {
    ...photo,
    url: photo.url,
    path: photo.path || originalPath,
    thumbUrl,
    thumbPath,
  }
}

/**
 * Fill missing gallery thumbs on a photos array. Failures keep the original photo fields.
 * @param {object[]} photos
 */
export async function ensurePhotosGalleryThumbs(photos) {
  const list = Array.isArray(photos) ? photos : []
  const next = []
  for (const photo of list) {
    try {
      next.push(await ensurePhotoGalleryThumb(photo))
    } catch {
      next.push(photo)
    }
  }
  return next
}

/**
 * Owner-only: add gallery thumbnails for existing feed photos.
 * Original Storage objects and original `url`/`path` fields are left unchanged.
 * @param {string} groupId
 * @param {string} ownerId
 * @param {(progress: { done: number, total: number, updated: number, skipped: number }) => void} [onProgress]
 */
export async function backfillGroupGalleryThumbs(groupId, ownerId, onProgress) {
  const group = await getGroup(groupId)
  if (!group) throw new Error('Group not found.')
  if (group.ownerId !== ownerId) throw new Error('Only the owner can create gallery thumbnails.')

  const db = requireDb()
  const feedSnap = await getDocs(collection(db, `groups/${groupId}/feed`))
  const posts = feedSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((post) => post.type !== 'system' && photosFromDoc(post).some(photoNeedsThumb))

  let done = 0
  let updated = 0
  let skipped = 0
  const total = posts.length
  onProgress?.({ done, total, updated, skipped })

  for (const post of posts) {
    const currentPhotos = photosFromDoc(post)
    const nextPhotos = []
    let changed = false

    for (const photo of currentPhotos) {
      if (!photoNeedsThumb(photo)) {
        nextPhotos.push(photo)
        continue
      }
      const withThumb = await ensurePhotoGalleryThumb(photo)
      if (withThumb.url !== photo.url) {
        throw new Error('Refusing to change an original photo URL.')
      }
      if ((photo.path || '') && withThumb.path !== photo.path) {
        throw new Error('Refusing to change an original photo path.')
      }
      nextPhotos.push(withThumb)
      changed = true
    }

    if (changed) {
      await updateDoc(doc(db, `groups/${groupId}/feed/${post.id}`), { photos: nextPhotos })
      updated += 1
    } else {
      skipped += 1
    }

    done += 1
    onProgress?.({ done, total, updated, skipped })
  }

  return { total, updated, skipped }
}
