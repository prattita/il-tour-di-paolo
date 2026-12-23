import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useParams } from 'react-router-dom'
import { Avatar } from './Avatar'
import { useAuth } from '../context/useAuth'
import { useTranslation } from '../hooks/useTranslation'
import { signOutUser } from '../services/authService'
import { subscribeGroupMember } from '../services/activityService'
import { getGroup } from '../services/groupService'

function navLinkClassFactory(compact) {
  const inset = compact ? 'pl-2 pr-2' : 'pl-3 pr-3'
  return ({ isActive }) =>
    [
      'block w-full rounded-lg py-2.5 text-left text-[13px] transition-colors',
      inset,
      isActive
        ? 'bg-tour-accent-muted font-medium text-tour-accent-foreground'
        : 'text-tour-text hover:bg-black/[0.04]',
    ].join(' ')
}

function OwnerBadge({ label }) {
  return (
    <span className="shrink-0 rounded bg-tour-muted px-1.5 py-0.5 text-[10px] font-medium text-tour-text-secondary">
      {label}
    </span>
  )
}

function GroupNavPanel({ groupId, user, meMember, isOwner, onNavigate, settingsNavState, compact = false }) {
  const { t } = useTranslation()
  const profilePath = `/group/${groupId}/profile/${user?.uid || ''}`
  const navLinkClass = navLinkClassFactory(compact)
  const hPad = compact ? 'px-3' : 'px-4'

  const handleNav = () => {
    onNavigate?.()
  }

  const navDisplayName = meMember?.displayName || user?.displayName
  const navAvatarUrl = meMember?.avatarUrl ?? null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <NavLink
        to={profilePath}
        onClick={handleNav}
        className={({ isActive }) =>
          [
            'block border-b border-black/10 pb-3 pt-2 outline-none transition-colors hover:bg-black/[0.03]',
            hPad,
            isActive ? 'bg-black/[0.04]' : '',
          ].join(' ')
        }
      >
        <div className="flex items-start gap-2.5">
          <Avatar
            avatarUrl={navAvatarUrl}
            displayName={navDisplayName}
            email={user?.email}
            seed={user?.uid}
            className="h-9 w-9 text-[12px]"
            alt=""
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium leading-tight text-tour-text">
              {user?.displayName || user?.email || t('groupShell.displayNameFallback')}
            </p>
            <p className="text-[11px] text-tour-text-secondary">
              {isOwner ? t('groupShell.roleOwner') : t('groupShell.roleMember')}
            </p>
            <p className="mt-1.2 text-[11px] font-medium text-tour-accent-foreground">
              {t('groupShell.seeProfile')}
            </p>
          </div>
        </div>
      </NavLink>

      <nav className={`flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto py-2 ${hPad}`} onClick={handleNav}>
        <NavLink to={`/group/${groupId}/feed`} className={navLinkClass}>
          {t('groupShell.navFeed')}
        </NavLink>
        <NavLink to={`/group/${groupId}/gallery`} className={navLinkClass}>
          {t('groupShell.navGallery')}
        </NavLink>
        <NavLink to={`/group/${groupId}/activities`} className={navLinkClass}>
          {t('groupShell.navActivities')}
        </NavLink>
        <NavLink to={`/group/${groupId}/info`} className={navLinkClass}>
          {t('groupShell.navGroupInfo')}
        </NavLink>
        <NavLink to={`/group/${groupId}/standings`} className={navLinkClass}>
          {t('groupShell.navStandings')}
        </NavLink>
        {isOwner && (
          <>
            <div className="my-2 h-px bg-black/10" />
            <NavLink to={`/group/${groupId}/approvals`} className={navLinkClass}>
              <span className="flex w-full items-center justify-between gap-2">
                <span>{t('groupShell.navApprovalQueue')}</span>
                <OwnerBadge label={t('groupShell.ownerTag')} />
              </span>
            </NavLink>
            <NavLink to={`/group/${groupId}/settings`} className={navLinkClass}>
              <span className="flex w-full items-center justify-between gap-2">
                <span>{t('groupShell.navGroupSettings')}</span>
                <OwnerBadge label={t('groupShell.ownerTag')} />
              </span>
            </NavLink>
          </>
        )}
      </nav>

      <div
        className={[
          'border-t border-black/10 pt-2',
          hPad,
          compact
            ? 'pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-2',
        ].join(' ')}
      >
        <NavLink
          to="/"
          className={`block rounded-lg py-2 text-[12px] text-tour-text-secondary hover:bg-black/[0.04] ${compact ? 'pl-2 pr-2' : 'pl-3 pr-3'}`}
        >
          {t('groupShell.homeAllGroups')}
        </NavLink>
        <NavLink
          to="/settings"
          state={settingsNavState}
          className={`block rounded-lg py-2 text-[12px] text-tour-text-secondary hover:bg-black/[0.04] ${compact ? 'pl-2 pr-2' : 'pl-3 pr-3'}`}
        >
          {t('home.settings')}
        </NavLink>
        <button
          type="button"
          onClick={() => {
            signOutUser().catch(console.error)
            onNavigate?.()
          }}
          className={`mt-0.5 w-full rounded-lg py-2 text-left text-[13px] text-[#A32D2D] hover:bg-red-50 ${compact ? 'pl-2 pr-2' : 'pl-3 pr-3'}`}
        >
          {t('home.signOut')}
        </button>
      </div>
    </div>
  )
}

export function GroupLayout() {
  const { t } = useTranslation()
  const { groupId } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [group, setGroup] = useState(null)
  const [meMember, setMeMember] = useState(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!groupId) return
      try {
        const g = await getGroup(groupId)
        if (active) setGroup(g)
      } catch {
        if (active) setGroup(null)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [groupId])

  const isOwner = Boolean(user?.uid && group?.ownerId === user.uid)
  const isMember = Boolean(user?.uid && group?.memberIds?.includes(user.uid))

  useEffect(() => {
    if (!groupId || !user?.uid || !isMember) {
      return undefined
    }
    const unsub = subscribeGroupMember(
      groupId,
      user.uid,
      (m) => setMeMember(m),
      () => setMeMember(null),
    )
    return () => {
      unsub()
      setMeMember(null)
    }
  }, [groupId, user?.uid, isMember])

  const headerDisplayName = meMember?.displayName || user?.displayName
  const headerAvatarUrl = meMember?.avatarUrl ?? null

  const settingsNavState = useMemo(
    () => ({ settingsBack: `${location.pathname}${location.search}` }),
    [location.pathname, location.search],
  )

  const title = useMemo(() => {
    const p = location.pathname
    if (p.includes('/activities')) return t('groupShell.titleActivities')
    if (p.includes('/standings')) return t('groupShell.titleStandings')
    if (p.includes('/info')) return t('groupShell.titleGroupInfo')
    if (p.includes('/approvals')) return t('groupShell.titlePendingApprovals')
    if (p.includes('/settings')) return t('groupShell.titleGroupSettings')
    if (p.includes('/profile/')) return t('groupShell.titleProfile')
    if (/\/p\/[^/]+/.test(p) || /\/gallery\/[^/]+/.test(p)) return t('groupShell.titleGalleryPost')
    if (p.includes('/gallery')) return t('groupShell.titleGallery')
    if (p.includes('/feed')) return t('groupShell.titleFeed')
    return t('groupShell.titleGroup')
  }, [location.pathname, t])

  const profilePath = `/group/${groupId}/profile/${user?.uid || ''}`
  const isGalleryGrid = /\/gallery\/?$/.test(location.pathname)

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-tour-muted text-tour-text">
      <aside className="hidden h-[100dvh] min-h-0 w-56 shrink-0 flex-col border-r border-black/10 bg-tour-surface lg:flex">
        <div className="shrink-0 border-b border-black/10 px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-tour-text-secondary">
            {t('common.brandLine')}
          </p>
          <p className="truncate text-[13px] font-medium text-tour-text">{group?.name || '…'}</p>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <GroupNavPanel
            groupId={groupId}
            user={user}
            meMember={meMember}
            isOwner={isOwner}
            settingsNavState={settingsNavState}
          />
        </div>
      </aside>

      {menuOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/35 lg:hidden"
            aria-label={t('groupShell.ariaCloseMenu')}
            onClick={() => setMenuOpen(false)}
          />
          <aside className="fixed left-0 top-0 z-50 flex h-full w-[min(220px,85vw)] flex-col border-r border-black/10 bg-tour-surface shadow-lg lg:hidden">
            <div className="shrink-0 border-b border-black/10 px-3 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-tour-text-secondary">
                {t('common.brandLine')}
              </p>
              <p className="truncate text-[13px] font-medium">{group?.name || '…'}</p>
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <GroupNavPanel
                groupId={groupId}
                user={user}
                meMember={meMember}
                isOwner={isOwner}
                settingsNavState={settingsNavState}
                compact
                onNavigate={() => setMenuOpen(false)}
              />
            </div>
          </aside>
        </>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-black/10 bg-tour-surface px-4 py-2.5">
          <button
            type="button"
            className="flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-1 rounded-lg hover:bg-black/[0.04] lg:hidden"
            aria-label={t('groupShell.ariaOpenMenu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <span className="h-px w-[18px] rounded-sm bg-tour-text" />
            <span className="h-px w-[18px] rounded-sm bg-tour-text" />
            <span className="h-px w-[18px] rounded-sm bg-tour-text" />
          </button>
          <div className="min-w-0 flex-1 text-center lg:text-left">
            <p className="truncate text-[15px] font-medium text-tour-text">{title}</p>
            <p className="truncate text-[12px] text-tour-text-secondary lg:hidden">
              {group?.name || '\u00a0'}
            </p>
          </div>
          <NavLink
            to={profilePath}
            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full hover:opacity-90"
            title={t('groupShell.profileLinkTitle')}
          >
            {user ? (
              <Avatar
                avatarUrl={headerAvatarUrl}
                displayName={headerDisplayName}
                email={user.email}
                seed={user.uid}
                className="h-9 w-9 text-[12px]"
                alt=""
              />
            ) : (
              <span className="text-[12px] text-tour-text-secondary">?</span>
            )}
          </NavLink>
        </header>

        <main
          className={[
            'min-h-0 flex-1 overflow-y-auto overscroll-contain',
            isGalleryGrid ? 'p-0 lg:p-4' : 'p-3 sm:p-4',
          ].join(' ')}
        >
          <div className={['mx-auto w-full', isGalleryGrid ? 'max-w-5xl' : 'max-w-3xl'].join(' ')}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
