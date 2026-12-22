import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '../hooks/useTranslation'
import { Avatar } from './Avatar'

function ChevronDownIcon({ className }) {
  return (
    <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Shared People / Activities filter bar used by Feed and Gallery.
 * @param {{
 *   heading: string,
 *   members: Array<object>,
 *   activities: Array<object>,
 *   filterUserIds: string[],
 *   filterActivityIds: string[],
 *   onFilterUserIdsChange: (ids: string[]) => void,
 *   onFilterActivityIdsChange: (ids: string[]) => void,
 * }} props
 */
export function FeedFilterBar({
  heading,
  members,
  activities,
  filterUserIds,
  filterActivityIds,
  onFilterUserIdsChange,
  onFilterActivityIdsChange,
}) {
  const { t } = useTranslation()
  const filterBarRef = useRef(null)
  const [filterMenuOpen, setFilterMenuOpen] = useState(null)

  const filterActive = filterUserIds.length > 0 || filterActivityIds.length > 0

  const displayFirstName = useCallback(
    (displayName) => {
      if (!displayName || typeof displayName !== 'string') return t('groupShell.displayNameFallback')
      const part = displayName.trim().split(/\s+/)[0]
      return part || t('groupShell.displayNameFallback')
    },
    [t],
  )

  const membersPickList = useMemo(
    () => members.filter((m) => !filterUserIds.includes(m.id)),
    [members, filterUserIds],
  )

  const activitiesPickList = useMemo(
    () => activities.filter((a) => !filterActivityIds.includes(a.id)),
    [activities, filterActivityIds],
  )

  useEffect(() => {
    if (!filterMenuOpen) return
    function onPointerDown(e) {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target)) {
        setFilterMenuOpen(null)
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') setFilterMenuOpen(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [filterMenuOpen])

  const addUserFilter = (uid) => {
    onFilterUserIdsChange(filterUserIds.includes(uid) ? filterUserIds : [...filterUserIds, uid])
  }

  const addActivityFilter = (aid) => {
    onFilterActivityIdsChange(
      filterActivityIds.includes(aid) ? filterActivityIds : [...filterActivityIds, aid],
    )
  }

  const clearFilters = () => {
    onFilterUserIdsChange([])
    onFilterActivityIdsChange([])
    setFilterMenuOpen(null)
  }

  return (
    <div className="mb-3 rounded-xl border border-black/10 bg-tour-surface px-3 py-2">
      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-tour-text-secondary">
        {heading}
      </p>
      <div ref={filterBarRef} className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={clearFilters}
          className={[
            'shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
            !filterActive
              ? 'border-tour-accent bg-tour-accent-muted text-tour-accent-foreground'
              : 'border-black/15 bg-tour-muted text-tour-text-secondary hover:bg-black/[0.04]',
          ].join(' ')}
        >
          {t('feed.filterAll')}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterMenuOpen((prev) => (prev === 'people' ? null : 'people'))}
            aria-haspopup="listbox"
            aria-expanded={filterMenuOpen === 'people'}
            className={[
              'inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              filterMenuOpen === 'people' || filterUserIds.length > 0
                ? 'border-tour-accent/50 bg-tour-accent-muted/40 text-tour-accent-foreground'
                : 'border-black/15 bg-tour-muted text-tour-text-secondary hover:bg-black/[0.04]',
            ].join(' ')}
          >
            {t('feed.filterPeople')}
            <ChevronDownIcon
              className={[
                'opacity-80 transition-transform',
                filterMenuOpen === 'people' ? 'rotate-180' : '',
              ].join(' ')}
            />
          </button>
          {filterMenuOpen === 'people' ? (
            <ul
              className="absolute left-0 top-[calc(100%+6px)] z-30 max-h-48 min-w-[12rem] overflow-y-auto rounded-xl border border-black/10 bg-tour-surface py-1 shadow-lg"
              role="listbox"
            >
              {membersPickList.length === 0 ? (
                <li className="px-3 py-2 text-[12px] text-tour-text-secondary">
                  {t('feed.filterPeopleNoResults')}
                </li>
              ) : (
                membersPickList.map((m) => (
                  <li key={m.id} role="option">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-tour-text hover:bg-tour-muted"
                      onClick={() => {
                        addUserFilter(m.id)
                        setFilterMenuOpen(null)
                      }}
                    >
                      <Avatar
                        avatarUrl={m.avatarUrl}
                        displayName={m.displayName}
                        seed={m.id}
                        className="h-7 w-7 text-[10px]"
                        alt=""
                      />
                      <span className="min-w-0 truncate">
                        {m.displayName || t('groupShell.displayNameFallback')}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setFilterMenuOpen((prev) => (prev === 'activities' ? null : 'activities'))
            }
            aria-haspopup="listbox"
            aria-expanded={filterMenuOpen === 'activities'}
            className={[
              'inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              filterMenuOpen === 'activities' || filterActivityIds.length > 0
                ? 'border-tour-accent/50 bg-tour-accent-muted/40 text-tour-accent-foreground'
                : 'border-black/15 bg-tour-muted text-tour-text-secondary hover:bg-black/[0.04]',
            ].join(' ')}
          >
            {t('feed.filterActivities')}
            <ChevronDownIcon
              className={[
                'opacity-80 transition-transform',
                filterMenuOpen === 'activities' ? 'rotate-180' : '',
              ].join(' ')}
            />
          </button>
          {filterMenuOpen === 'activities' ? (
            <ul
              className="absolute left-0 top-[calc(100%+6px)] z-30 max-h-48 min-w-[12rem] overflow-y-auto rounded-xl border border-black/10 bg-tour-surface py-1 shadow-lg"
              role="listbox"
            >
              {activitiesPickList.length === 0 ? (
                <li className="px-3 py-2 text-[12px] text-tour-text-secondary">
                  {t('feed.filterActivitiesNoResults')}
                </li>
              ) : (
                activitiesPickList.map((a) => (
                  <li key={a.id} role="option">
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left text-[13px] text-tour-text hover:bg-tour-muted"
                      onClick={() => {
                        addActivityFilter(a.id)
                        setFilterMenuOpen(null)
                      }}
                    >
                      {a.name || t('feed.activityFallback')}
                    </button>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>

        {filterUserIds.map((uid) => {
          const m = members.find((x) => x.id === uid)
          const label = m ? displayFirstName(m.displayName) : t('groupShell.displayNameFallback')
          return (
            <div
              key={uid}
              className="inline-flex max-w-[min(100%,11rem)] shrink-0 items-center gap-1 rounded-full border border-tour-accent bg-tour-accent-muted pl-1.5 pr-0.5 text-[11px] font-medium text-tour-accent-foreground"
            >
              {m ? (
                <Avatar
                  avatarUrl={m.avatarUrl}
                  displayName={m.displayName}
                  seed={m.id}
                  className="h-5 w-5 text-[8px]"
                  alt=""
                />
              ) : null}
              <span className="min-w-0 truncate">{label}</span>
              <button
                type="button"
                onClick={() => onFilterUserIdsChange(filterUserIds.filter((x) => x !== uid))}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-red-600 hover:bg-red-500/10"
                aria-label={t('feed.removeFromFilterAria', { name: label })}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          )
        })}

        {filterActivityIds.map((aid) => {
          const a = activities.find((x) => x.id === aid)
          const label = a?.name || t('feed.activityFallback')
          return (
            <div
              key={aid}
              className="inline-flex max-w-[min(100%,12rem)] shrink-0 items-center gap-1 rounded-full border border-tour-accent bg-tour-accent-muted pl-2 pr-0.5 text-[11px] font-medium text-tour-accent-foreground"
            >
              <span className="min-w-0 truncate">{label}</span>
              <button
                type="button"
                onClick={() =>
                  onFilterActivityIdsChange(filterActivityIds.filter((x) => x !== aid))
                }
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-red-600 hover:bg-red-500/10"
                aria-label={t('feed.removeFromFilterAria', { name: label })}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M6 6l12 12M18 6L6 18"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
