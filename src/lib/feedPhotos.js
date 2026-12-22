/** @typedef {{ url: string, path?: string, thumbUrl?: string, thumbPath?: string, width: number, height: number }} NormalizedFeedPhoto */

/**
 * Normalize feed or pending doc image data: `photos[]` or legacy `imageUrl` / `imagePath`.
 * @param {object} doc
 * @returns {NormalizedFeedPhoto[]}
 */
export function normalizeDocPhotos(doc) {
  if (!doc || typeof doc !== 'object') return []

  if (Array.isArray(doc.photos) && doc.photos.length > 0) {
    return doc.photos
      .filter((p) => p && typeof p.url === 'string' && p.url.length > 0)
      .map((p) => {
        const photo = {
          url: p.url,
          path: typeof p.path === 'string' ? p.path : '',
          width: typeof p.width === 'number' && p.width > 0 ? p.width : 4,
          height: typeof p.height === 'number' && p.height > 0 ? p.height : 3,
        }
        if (typeof p.thumbUrl === 'string' && p.thumbUrl.length > 0) {
          photo.thumbUrl = p.thumbUrl
        }
        if (typeof p.thumbPath === 'string' && p.thumbPath.length > 0) {
          photo.thumbPath = p.thumbPath
        }
        return photo
      })
  }

  if (typeof doc.imageUrl === 'string' && doc.imageUrl.length > 0) {
    return [
      {
        url: doc.imageUrl,
        path: typeof doc.imagePath === 'string' ? doc.imagePath : '',
        width: typeof doc.imageWidth === 'number' && doc.imageWidth > 0 ? doc.imageWidth : 4,
        height: typeof doc.imageHeight === 'number' && doc.imageHeight > 0 ? doc.imageHeight : 3,
      },
    ]
  }

  return []
}

export function docHasPhoto(doc) {
  return normalizeDocPhotos(doc).length > 0
}

/** Grid/list URL: thumbnail when present, otherwise the original. */
export function gridPhotoUrl(photo) {
  if (photo && typeof photo.thumbUrl === 'string' && photo.thumbUrl.length > 0) {
    return photo.thumbUrl
  }
  return photo && typeof photo.url === 'string' ? photo.url : ''
}

/**
 * Sibling thumbnail path for an original object.
 * Accepts `/photo` and repaired originals such as `/photo.jpeg`.
 * Returns '' when the path is missing or not a recognized original.
 * @param {string} originalPath
 */
export function galleryThumbPathForOriginal(originalPath) {
  if (typeof originalPath !== 'string') return ''
  const path = originalPath.replace(/^\/+/, '')
  if (!path.startsWith('images/') || path.endsWith('/thumb')) return ''
  const slash = path.lastIndexOf('/')
  if (slash < 0) return ''
  const file = path.slice(slash + 1)
  if (!/^photo(\.(jpe?g|png|webp))?$/i.test(file)) return ''
  return `${path.slice(0, slash)}/thumb`
}

/** Decode a Firebase Storage object path from a download URL, if present. */
export function storagePathFromDownloadUrl(url) {
  if (typeof url !== 'string' || !url) return ''
  try {
    const parsed = new URL(url)
    const marker = '/o/'
    const idx = parsed.pathname.indexOf(marker)
    if (idx === -1) return ''
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length))
  } catch {
    return ''
  }
}

function collectPhotoStoragePaths(photos) {
  const paths = []
  for (const p of photos || []) {
    if (p && typeof p.path === 'string' && p.path.length > 0) paths.push(p.path)
    if (p && typeof p.thumbPath === 'string' && p.thumbPath.length > 0) paths.push(p.thumbPath)
  }
  return paths
}

/**
 * Storage paths to delete for a pending or feed doc (originals and gallery thumbs).
 * @param {object} doc
 * @returns {string[]}
 */
export function docPhotoStoragePaths(doc) {
  if (!doc) return []
  if (Array.isArray(doc.photos) && doc.photos.length > 0) {
    return collectPhotoStoragePaths(doc.photos)
  }
  if (typeof doc.imagePath === 'string' && doc.imagePath.length > 0) {
    return [doc.imagePath]
  }
  return []
}

/**
 * Storage paths to delete for a pending doc (multi-photo or legacy).
 * @param {object} pending — pending doc data
 * @returns {string[]}
 */
export function pendingPhotoStoragePaths(pending) {
  return docPhotoStoragePaths(pending)
}
