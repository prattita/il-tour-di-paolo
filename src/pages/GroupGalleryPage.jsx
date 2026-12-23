import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useTranslation } from '../hooks/useTranslation'
import { useGroupCompletionPickerData } from '../hooks/useGroupCompletionPickerData'
import { gridPhotoUrl, normalizeDocPhotos } from '../lib/feedPhotos'
import { feedPostPath } from '../lib/sharePost'
import { FeedFilterBar } from '../components/FeedFilterBar'
import { PageLoading } from '../components/PageLoading'
import { subscribeGroupMembers } from '../services/activityService'
import {
  buildFeedSnapMap,
  FEED_PAGE_SIZE,
  fetchFeedOlderPage,
  getOldestMergedFeedSnapshot,
  mergeFeedPosts,
  subscribeGroupFeedHead,
} from '../services/feedService'
import { getGroup } from '../services/groupService'

const GALLERY_AUTO_PAGE_CAP = 25

function galleryFilterStorageKey(groupId) {
  return `gallery-filters:${groupId}`
}

function readStoredGalleryFilters(groupId) {
  if (!groupId) return { userIds: [], activityIds: [] }
  try {
    const raw = sessionStorage.getItem(galleryFilterStorageKey(groupId))
    if (!raw) return { userIds: [], activityIds: [] }
    const parsed = JSON.parse(raw)
    return {
      userIds: Array.isArray(parsed.userIds) ? parsed.userIds.filter((id) => typeof id === 'string') : [],
      activityIds: Array.isArray(parsed.activityIds)
        ? parsed.activityIds.filter((id) => typeof id === 'string')
        : [],
    }
  } catch {
    return { userIds: [], activityIds: [] }
  }
}

function postMatchesGalleryFilters(post, userIds, activityIds) {
  if (post.type === 'system') return false
  if (userIds.length > 0 && !userIds.includes(post.userId)) return false
  if (activityIds.length > 0 && !activityIds.includes(post.activityId)) return false
  return true
}

function tilesFromPosts(posts) {
  const tiles = []
  for (const post of posts) {
    const photos = normalizeDocPhotos(post)
    const cover = photos[0]
    if (!cover) continue
    tiles.push({
      key: post.id,
      photo: cover,
      photos,
      displayName: post.displayName,
      taskName: post.taskName,
      activityName: post.activityName,
    })
  }
  return tiles
}

function MultiPhotoBadge() {
  return (
    <span className="pointer-events-none absolute right-1.5 top-1.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M8 4h11a1 1 0 0 1 1 1v11h-2V6H8V4z" />
        <path d="M4 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zm1 2v9h9v-9H5z" />
      </svg>
    </span>
  )
}

export function GroupGalleryPage() {
  const { t } = useTranslation()
  const { groupId } = useParams()
  const { user } = useAuth()
  const [group, setGroup] = useState(null)
  const [loadingGroup, setLoadingGroup] = useState(true)
  const [feedError, setFeedError] = useState('')
  const [headSnaps, setHeadSnaps] = useState([])
  const [olderPageSnaps, setOlderPageSnaps] = useState([])
  const [feedReady, setFeedReady] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [members, setMembers] = useState([])
  const [filterUserIds, setFilterUserIds] = useState(() => readStoredGalleryFilters(groupId).userIds)
  const [filterActivityIds, setFilterActivityIds] = useState(
    () => readStoredGalleryFilters(groupId).activityIds,
  )
  const autoLoadStarted = useRef(false)
  const headSnapsRef = useRef([])
  headSnapsRef.current = headSnaps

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
  const { activities } = useGroupCompletionPickerData(groupId, user?.uid)

  useEffect(() => {
    if (!groupId || !isMember) {
      setMembers([])
      return undefined
    }
    const unsub = subscribeGroupMembers(
      groupId,
      (list) => setMembers(list),
      () => setMembers([]),
    )
    return () => unsub()
  }, [groupId, isMember])

  useEffect(() => {
    if (!groupId || !isMember) {
      setHeadSnaps([])
      setOlderPageSnaps([])
      setFeedReady(false)
      autoLoadStarted.current = false
      return undefined
    }

    setFeedError('')
    setHeadSnaps([])
    setOlderPageSnaps([])
    setFeedReady(false)
    autoLoadStarted.current = false

    const unsub = subscribeGroupFeedHead(
      groupId,
      ({ snapshots }) => {
        setHeadSnaps(snapshots)
        setFeedReady(true)
      },
      (e) => {
        setFeedError(e.message || t('gallery.errorLoad'))
        setFeedReady(true)
      },
    )
    return () => unsub()
  }, [groupId, isMember, t])

  const mergedPosts = useMemo(
    () => mergeFeedPosts(headSnaps, olderPageSnaps),
    [headSnaps, olderPageSnaps],
  )

  useEffect(() => {
    if (!groupId || !isMember || !feedReady || feedError) return
    if (autoLoadStarted.current) return
    if (headSnaps.length < FEED_PAGE_SIZE) return

    autoLoadStarted.current = true
    let cancelled = false
    const startHead = headSnapsRef.current

    async function loadOlder() {
      setLoadingOlder(true)
      try {
        let pages = []
        let merged = mergeFeedPosts(startHead, pages)
        let snaps = buildFeedSnapMap(startHead, pages)
        for (let fetched = 0; fetched < GALLERY_AUTO_PAGE_CAP; fetched += 1) {
          const cursor = getOldestMergedFeedSnapshot(merged, snaps)
          if (!cursor) break
          const { snapshots, hasMore } = await fetchFeedOlderPage(groupId, cursor)
          if (cancelled) return
          if (snapshots.length === 0) break
          pages = [...pages, snapshots]
          merged = mergeFeedPosts(startHead, pages)
          snaps = buildFeedSnapMap(startHead, pages)
          if (!hasMore) break
        }
        if (!cancelled) setOlderPageSnaps(pages)
      } catch (e) {
        if (!cancelled) setFeedError(e.message || t('gallery.errorLoadOlder'))
      } finally {
        if (!cancelled) setLoadingOlder(false)
      }
    }

    loadOlder()
    return () => {
      cancelled = true
      autoLoadStarted.current = false
    }
  }, [feedError, feedReady, groupId, headSnaps.length, isMember, t])

  const photoPosts = useMemo(
    () => mergedPosts.filter((p) => p.type !== 'system' && normalizeDocPhotos(p).length > 0),
    [mergedPosts],
  )

  const filteredPhotoPosts = useMemo(
    () => photoPosts.filter((p) => postMatchesGalleryFilters(p, filterUserIds, filterActivityIds)),
    [photoPosts, filterUserIds, filterActivityIds],
  )

  const tiles = useMemo(() => tilesFromPosts(filteredPhotoPosts), [filteredPhotoPosts])
  const allTiles = useMemo(() => tilesFromPosts(photoPosts), [photoPosts])
  const filterActive = filterUserIds.length > 0 || filterActivityIds.length > 0
  const filtersGroupIdRef = useRef(groupId)

  useEffect(() => {
    if (!groupId) return
    if (filtersGroupIdRef.current !== groupId) {
      filtersGroupIdRef.current = groupId
      const stored = readStoredGalleryFilters(groupId)
      setFilterUserIds(stored.userIds)
      setFilterActivityIds(stored.activityIds)
      return
    }
    try {
      sessionStorage.setItem(
        galleryFilterStorageKey(groupId),
        JSON.stringify({ userIds: filterUserIds, activityIds: filterActivityIds }),
      )
    } catch {
      // Ignore quota / private-mode write failures.
    }
  }, [groupId, filterUserIds, filterActivityIds])

  return (
    <div className="text-tour-text">
      <div className="mb-3 border-b border-black/10 px-3 pb-3 pt-3 lg:hidden">
        <p className="text-[11px] font-medium uppercase tracking-wide text-tour-text-secondary">
          {t('common.brandLine')}
        </p>
        <p className="text-[15px] font-medium text-tour-text">
          {group?.name || t('groupShell.titleGroup')}
        </p>
      </div>

      {loadingGroup && (
        <div className="px-3 lg:px-0">
          <PageLoading />
        </div>
      )}

      {!loadingGroup && !group && (
        <p className="px-3 text-sm text-tour-text-secondary lg:px-0">{t('feed.groupNotFound')}</p>
      )}

      {!loadingGroup && group && !isMember && (
        <p className="px-3 text-sm text-tour-text-secondary lg:px-0">{t('feed.notMember')}</p>
      )}

      {feedError && (
        <div className="mx-3 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 lg:mx-0">
          {feedError}
        </div>
      )}

      {isMember && (
        <div className="px-3 lg:px-0">
          <FeedFilterBar
            heading={t('gallery.filterHeading')}
            members={members}
            activities={activities}
            filterUserIds={filterUserIds}
            filterActivityIds={filterActivityIds}
            onFilterUserIdsChange={setFilterUserIds}
            onFilterActivityIdsChange={setFilterActivityIds}
          />
        </div>
      )}

      {isMember && !feedReady && !feedError && (
        <div className="px-3 lg:px-0">
          <PageLoading />
        </div>
      )}

      {isMember && feedReady && !feedError && allTiles.length === 0 && !loadingOlder && (
        <p className="mx-3 rounded-xl border border-black/10 bg-tour-surface p-4 text-sm text-tour-text-secondary lg:mx-0">
          {t('gallery.emptyState')}
        </p>
      )}

      {filterActive && allTiles.length > 0 && tiles.length === 0 && (
        <p className="mx-3 mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-950 lg:mx-0">
          {t('gallery.filterNoMatch')}
        </p>
      )}

      {filterActive && tiles.length > 0 && tiles.length < allTiles.length && (
        <p className="mb-3 px-3 text-[12px] text-tour-text-secondary lg:px-0">
          {t('gallery.filterShowingPartial', {
            shown: tiles.length,
            total: allTiles.length,
          })}
        </p>
      )}

      {isMember && tiles.length > 0 && (
        <div className="grid grid-cols-3 gap-[2px] lg:grid-cols-4 lg:gap-1">
          {tiles.map((tile, index) => {
            const labelParts = [
              tile.displayName || t('groupShell.displayNameFallback'),
              tile.taskName || tile.activityName,
            ].filter(Boolean)
            return (
              <Link
                key={tile.key}
                to={feedPostPath(groupId, tile.key)}
                state={{ from: 'gallery' }}
                aria-label={t('gallery.openPhotoAria', { label: labelParts.join(' · ') })}
                className="relative aspect-[4/5] overflow-hidden bg-black/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tour-accent focus-visible:ring-inset"
              >
                <img
                  src={gridPhotoUrl(tile.photo)}
                  alt=""
                  loading={index < 8 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                {tile.photos.length > 1 ? <MultiPhotoBadge /> : null}
              </Link>
            )
          })}
        </div>
      )}

      {isMember && loadingOlder && allTiles.length > 0 && (
        <div className="px-3 lg:px-0">
          <PageLoading />
        </div>
      )}
    </div>
  )
}
