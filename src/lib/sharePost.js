/**
 * In-app path for a group post page.
 * @param {string} groupId
 * @param {string} postId
 */
export function feedPostPath(groupId, postId) {
  return `/group/${groupId}/p/${postId}`
}

/**
 * Absolute URL for a group post page.
 * @param {string} groupId
 * @param {string} postId
 */
export function feedPostShareUrl(groupId, postId) {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${feedPostPath(groupId, postId)}`
}

/**
 * Prefer the native share sheet; fall back to copying the URL.
 * @param {string} url
 * @param {string} [title]
 * @returns {Promise<'shared' | 'copied' | 'cancelled'>}
 */
export async function shareOrCopyUrl(url, title) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(title ? { title, url } : { url })
      return 'shared'
    } catch (err) {
      if (err && typeof err === 'object' && err.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }
  await navigator.clipboard.writeText(url)
  return 'copied'
}

const POST_ORIGIN_PREFIX = 'post-origin:'

function postOriginKey(groupId, postId) {
  return `${POST_ORIGIN_PREFIX}${groupId}:${postId}`
}

/**
 * Remember whether this post was opened from Feed or Gallery so Back still works after refresh.
 * @param {string} groupId
 * @param {string} postId
 * @param {'feed' | 'gallery'} from
 */
export function rememberPostOrigin(groupId, postId, from) {
  if (!groupId || !postId) return
  if (from !== 'feed' && from !== 'gallery') return
  try {
    sessionStorage.setItem(postOriginKey(groupId, postId), from)
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Resolve Back target: in-app navigation state, then session memory, then Feed for shared links.
 * @param {string} groupId
 * @param {string} postId
 * @param {unknown} stateFrom
 * @returns {'feed' | 'gallery'}
 */
export function readPostOrigin(groupId, postId, stateFrom) {
  if (stateFrom === 'feed' || stateFrom === 'gallery') return stateFrom
  try {
    const stored = sessionStorage.getItem(postOriginKey(groupId, postId))
    if (stored === 'feed' || stored === 'gallery') return stored
  } catch {
    /* ignore */
  }
  return 'feed'
}
