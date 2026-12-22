/** Longest edge for gallery grid thumbnails, in pixels. */
export const GALLERY_THUMB_MAX_EDGE = 640

const GALLERY_THUMB_QUALITY = 0.72

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not create thumbnail.'))
      },
      'image/jpeg',
      quality,
    )
  })
}

async function loadDrawable(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Fall through to HTMLImageElement.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not read image.'))
      el.src = url
    })
    return { drawable: img, revoke: () => URL.revokeObjectURL(url) }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

/**
 * Build a small JPEG for grid display. Original dimensions are kept separately.
 * @param {Blob} file
 * @returns {Promise<{ blob: Blob, width: number, height: number }>}
 */
export async function createGalleryThumbnail(file) {
  const loaded = await loadDrawable(file)
  const drawable = loaded.drawable || loaded
  const revoke = typeof loaded.revoke === 'function' ? loaded.revoke : null
  const closeBitmap = typeof drawable.close === 'function' ? () => drawable.close() : null

  try {
    const width = drawable.width || drawable.naturalWidth || 1
    const height = drawable.height || drawable.naturalHeight || 1
    const scale = Math.min(1, GALLERY_THUMB_MAX_EDGE / Math.max(width, height))
    const thumbWidth = Math.max(1, Math.round(width * scale))
    const thumbHeight = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = thumbWidth
    canvas.height = thumbHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not create thumbnail.')
    ctx.drawImage(drawable, 0, 0, thumbWidth, thumbHeight)
    const blob = await canvasToJpegBlob(canvas, GALLERY_THUMB_QUALITY)
    return { blob, width, height }
  } finally {
    if (revoke) revoke()
    if (closeBitmap) closeBitmap()
  }
}
