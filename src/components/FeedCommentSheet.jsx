import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useTranslation } from '../hooks/useTranslation'
import { Avatar } from './Avatar'
import { MAX_COMMENT_CHARS } from '../services/feedInteractionsService'

/**
 * @param {{
 *   isOpen: boolean,
 *   postId: string,
 *   comments: Array<object>,
 *   commentsLoading: boolean,
 *   commentError: string,
 *   currentUserId: string | undefined,
 *   isGroupOwner: boolean,
 *   onClose: () => void,
 *   onSubmitComment: (text: string) => Promise<void>,
 *   onDeleteComment: (commentId: string) => Promise<void>,
 * }} props
 */
export function FeedCommentSheet({
  isOpen,
  postId,
  comments,
  commentsLoading,
  commentError,
  currentUserId,
  isGroupOwner,
  onClose,
  onSubmitComment,
  onDeleteComment,
}) {
  const { t } = useTranslation()
  const dialogRef = useRef(null)
  const [draft, setDraft] = useState('')
  useFocusTrap(dialogRef, isOpen)

  const closeSheet = useCallback(() => {
    setDraft('')
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return undefined
    function onKey(e) {
      if (e.key === 'Escape') closeSheet()
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [closeSheet, isOpen])

  if (!isOpen) return null

  async function handleSubmit(e) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    try {
      await onSubmitComment(text)
      setDraft('')
    } catch {
      // Parent surfaces the error on the sheet.
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label={t('gallery.closeComments')}
        onClick={closeSheet}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('gallery.commentsSheetAria')}
        className="relative z-[1] flex max-h-[min(78dvh,640px)] w-full max-w-3xl flex-col rounded-t-2xl border border-black/10 bg-tour-surface shadow-xl"
      >
        <div className="flex shrink-0 flex-col border-b border-black/10">
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden>
            <div className="h-1 w-10 rounded-full bg-black/15" />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <p className="text-[14px] font-medium text-tour-text">{t('feed.comments')}</p>
            <button
              type="button"
              onClick={closeSheet}
              className="rounded-lg px-2 py-1 text-[12px] font-medium text-tour-text-secondary hover:bg-black/[0.04] hover:text-tour-text"
            >
              {t('feed.lightboxDone')}
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {commentsLoading ? (
            <p className="text-[12px] text-tour-text-secondary">{t('feed.loadingComments')}</p>
          ) : comments.length === 0 ? (
            <p className="text-[12px] text-tour-text-secondary">{t('gallery.noComments')}</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((c) => {
                const mine = c.userId === currentUserId
                const canDelete = mine || isGroupOwner
                return (
                  <li key={c.id} className="flex gap-2 text-[12px]">
                    <Avatar
                      avatarUrl={c.avatarUrl}
                      displayName={c.displayName}
                      seed={c.userId}
                      className="h-7 w-7 shrink-0 text-[10px]"
                      alt=""
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-tour-text-secondary">
                        {c.displayName || t('groupShell.displayNameFallback')}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-snug text-tour-text">
                        {c.text}
                      </p>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteComment(c.id)}
                        className="shrink-0 text-[11px] text-red-700 hover:underline"
                      >
                        {t('feed.delete')}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {currentUserId ? (
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-black/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
          >
            <label htmlFor={`sheet-comment-${postId}`} className="sr-only">
              {t('feed.commentFieldLabel')}
            </label>
            <textarea
              id={`sheet-comment-${postId}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX_COMMENT_CHARS))}
              rows={2}
              maxLength={MAX_COMMENT_CHARS}
              placeholder={t('feed.commentPlaceholder')}
              className="w-full resize-none rounded-lg border border-black/15 bg-tour-surface px-3 py-2 text-[13px] text-tour-text placeholder:text-tour-text-tertiary focus:border-tour-accent focus:outline-none focus:ring-1 focus:ring-tour-accent"
            />
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="text-[10px] text-tour-text-secondary">
                {draft.length}/{MAX_COMMENT_CHARS}
              </span>
              <button
                type="submit"
                disabled={!draft.trim() || commentsLoading}
                className="rounded-lg bg-tour-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-95 disabled:opacity-50"
              >
                {t('feed.postComment')}
              </button>
            </div>
            {commentError ? <p className="mt-1 text-[11px] text-red-700">{commentError}</p> : null}
          </form>
        ) : null}
      </div>
    </div>
  )
}
