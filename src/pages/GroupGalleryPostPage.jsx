import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useTranslation } from '../hooks/useTranslation'
import { FeedPostCard } from '../components/FeedPostCard'
import { PageLoading } from '../components/PageLoading'
import { subscribeGroupMember } from '../services/activityService'
import {
  addFeedPostComment,
  deleteFeedPostComment,
  listFeedPostComments,
  setFeedPostLiked,
} from '../services/feedInteractionsService'
import { getFeedPost } from '../services/feedService'
import { getGroup } from '../services/groupService'
import { normalizeDocPhotos } from '../lib/feedPhotos'
import { readPostOrigin, rememberPostOrigin } from '../lib/sharePost'

export function GroupGalleryPostPage() {
  const { t } = useTranslation()
  const { groupId, postId } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const [group, setGroup] = useState(null)
  const [loadingGroup, setLoadingGroup] = useState(true)
  const [member, setMember] = useState(null)
  const [post, setPost] = useState(null)
  const [loadingPost, setLoadingPost] = useState(true)
  const [error, setError] = useState('')
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [comments, setComments] = useState([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentError, setCommentError] = useState('')
  const [likeBusy, setLikeBusy] = useState(false)

  useEffect(() => {
    let active = true
    async function run() {
      if (!groupId) return
      setLoadingGroup(true)
      try {
        const g = await getGroup(groupId)
        if (active) setGroup(g)
      } catch {
        if (active) setGroup(null)
      } finally {
        if (active) setLoadingGroup(false)
      }
    }
    run()
    return () => {
      active = false
    }
  }, [groupId])

  const isMember = Boolean(user?.uid && group?.memberIds?.includes(user.uid))
  const isGroupOwner = Boolean(user?.uid && group?.ownerId === user.uid)

  useEffect(() => {
    if (!groupId || !user?.uid || !isMember) {
      setMember(null)
      return undefined
    }
    const unsub = subscribeGroupMember(
      groupId,
      user.uid,
      (m) => setMember(m),
      () => setMember(null),
    )
    return () => unsub()
  }, [groupId, user?.uid, isMember])

  const refreshPost = useCallback(async () => {
    if (!groupId || !postId) return null
    const fresh = await getFeedPost(groupId, postId)
    setPost(fresh)
    return fresh
  }, [groupId, postId])

  useEffect(() => {
    let active = true
    async function run() {
      if (!groupId || !postId) {
        setPost(null)
        setLoadingPost(false)
        return
      }
      if (loadingGroup) return
      if (!isMember) {
        setPost(null)
        setLoadingPost(false)
        return
      }
      setLoadingPost(true)
      setError('')
      try {
        const fresh = await getFeedPost(groupId, postId)
        if (active) setPost(fresh)
      } catch (e) {
        if (active) {
          setPost(null)
          setError(e.message || t('gallery.errorLoadPost'))
        }
      } finally {
        if (active) setLoadingPost(false)
      }
    }
    run()
    return () => {
      active = false
    }
  }, [groupId, postId, isMember, loadingGroup, t])

  const toggleComments = useCallback(async () => {
    setCommentError('')
    if (commentsOpen) {
      setCommentsOpen(false)
      return
    }
    setCommentsOpen(true)
    setCommentsLoading(true)
    try {
      const list = await listFeedPostComments(groupId, postId)
      setComments(list)
    } catch (e) {
      setCommentError(e.message || t('feed.errorLoadComments'))
    } finally {
      setCommentsLoading(false)
    }
  }, [commentsOpen, groupId, postId, t])

  const handleSubmitComment = useCallback(
    async (text) => {
      if (!user?.uid || !groupId || !postId) return
      setCommentError('')
      try {
        await addFeedPostComment(groupId, postId, {
          userId: user.uid,
          displayName: member?.displayName || user.displayName || t('groupShell.displayNameFallback'),
          avatarUrl: member?.avatarUrl ?? null,
          text,
        })
        const list = await listFeedPostComments(groupId, postId)
        setComments(list)
        await refreshPost()
      } catch (e) {
        setCommentError(e.message || t('feed.errorPostComment'))
        throw e
      }
    },
    [groupId, member, postId, refreshPost, t, user],
  )

  const handleDeleteComment = useCallback(
    async (commentId) => {
      if (!groupId || !postId) return
      setCommentError('')
      try {
        await deleteFeedPostComment(groupId, postId, commentId)
        const list = await listFeedPostComments(groupId, postId)
        setComments(list)
        await refreshPost()
      } catch (e) {
        setCommentError(e.message || t('feed.errorDeleteComment'))
      }
    },
    [groupId, postId, refreshPost, t],
  )

  const handleLike = useCallback(async () => {
    if (!user?.uid || !groupId || !post) return
    const likes = Array.isArray(post.likes) ? post.likes : []
    const nextLiked = !likes.includes(user.uid)
    setLikeBusy(true)
    setError('')
    try {
      await setFeedPostLiked(groupId, post.id, user.uid, nextLiked)
      await refreshPost()
    } catch (e) {
      setError(e.message || t('feed.errorLike'))
    } finally {
      setLikeBusy(false)
    }
  }, [groupId, post, refreshPost, t, user?.uid])

  useEffect(() => {
    const from = location.state?.from
    if (from === 'feed' || from === 'gallery') {
      rememberPostOrigin(groupId, postId, from)
    }
  }, [groupId, postId, location.state?.from])

  const photos = post ? normalizeDocPhotos(post) : []
  const postOrigin = readPostOrigin(groupId, postId, location.state?.from)
  const backPath =
    postOrigin === 'gallery' ? `/group/${groupId}/gallery` : `/group/${groupId}/feed`
  const backLabel = postOrigin === 'gallery' ? t('gallery.backToGallery') : t('gallery.backToFeed')

  return (
    <div className="text-tour-text">
      <div className="mb-3">
        <Link
          to={backPath}
          className="text-[12px] font-medium text-tour-accent-foreground hover:underline"
        >
          {backLabel}
        </Link>
      </div>

      {(loadingGroup || loadingPost) && <PageLoading />}

      {!loadingGroup && !group && (
        <p className="text-sm text-tour-text-secondary">{t('feed.groupNotFound')}</p>
      )}

      {!loadingGroup && group && !isMember && (
        <p className="text-sm text-tour-text-secondary">{t('feed.notMember')}</p>
      )}

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loadingPost && isMember && !post && !error && (
        <p className="text-sm text-tour-text-secondary">{t('gallery.postNotFound')}</p>
      )}

      {!loadingPost && isMember && post && photos.length === 0 && (
        <p className="text-sm text-tour-text-secondary">{t('gallery.postNotFound')}</p>
      )}

      {!loadingPost && isMember && post && photos.length > 0 && (
        <FeedPostCard
          post={post}
          groupId={groupId}
          isHeroImage
          currentUserId={user?.uid}
          isGroupOwner={isGroupOwner}
          expanded={commentsOpen}
          onToggleComments={toggleComments}
          comments={comments}
          commentsLoading={commentsLoading}
          onSubmitComment={handleSubmitComment}
          onDeleteComment={handleDeleteComment}
          commentError={commentError}
          onLikeToggle={handleLike}
          likeBusy={likeBusy}
          commentDisplay="sheet"
        />
      )}
    </div>
  )
}
