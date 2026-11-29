'use client'

import { Eye, LockSimple, PencilSimple } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { markShareViewed } from '@/app/(frontend)/share-actions'
import { BlockEditor, SaveStatusText } from '@/components/editor/BlockEditor'
import { ShareContext, type ShareEditorContext } from '@/components/editor/ShareContext'
import { NoteIcon } from '@/components/notebooks/NoteIcon'
import { EditorToasts } from '@/components/Toast'
import { UNTITLED } from '@/lib/notes'
import type { SharedPageData } from '@/lib/pageShares'
import { SHARE_UPLOAD_BYTES, shareFileUrl, sharePath } from '@/lib/shareLinks'
import { reportNoteError, shrinkForUpload } from '@/lib/uploadMedia'
import type { SaveStatus } from '@/lib/useSaveQueue'

// Loaded only for pages set to 襯線 (as on the owner's page view).
const SERIF_CSS = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@400;600;700&display=swap'

/** A picture pasted by a visitor goes up through the link (/s/<token>/upload). */
async function uploadThrough(token: string, original: File): Promise<string> {
  const file = await shrinkForUpload(original, SHARE_UPLOAD_BYTES)
  const res = await fetch(`${sharePath(token)}/upload`, {
    method: 'POST',
    body: file,
    headers: { 'Content-Type': file.type, 'X-Filename': encodeURIComponent(file.name) },
  })
  const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null
  if (!res.ok || !body?.url) throw new Error(body?.error ?? `上傳失敗（${res.status}）`)
  return body.url
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric' })

/** A shared page as visitors see it: the page alone, to read or (an editable link) to change its text. */
export function SharedPageView({ page, renderedAt }: { page: SharedPageData; renderedAt: number }) {
  const [save, setSave] = useState<{ status: SaveStatus; error: string | null }>({ status: 'idle', error: null })

  // One open per browser tab (a reload isn't another visit).
  useEffect(() => {
    const key = `pos-share-viewed:${page.token}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // Private mode without storage: count it anyway.
    }
    void markShareViewed(page.token)
  }, [page.token])

  const share = useMemo<ShareEditorContext>(
    () => ({
      token: page.token,
      links: new Map(page.links.map((link) => [link.id, link])),
      fileUrl: (url) => shareFileUrl(page.token, url),
      upload: async (file) => {
        try {
          return await uploadThrough(page.token, file)
        } catch (error) {
          reportNoteError(error instanceof Error ? error.message : '上傳失敗')
          throw error
        }
      },
    }),
    [page.token, page.links],
  )

  const title = page.title.trim() || UNTITLED
  const icon = page.iconImage ? null : page.icon
  const width = page.fullWidth ? 'max-w-none' : 'max-w-3xl'

  return (
    <>
      {page.font === 'serif' && <link rel="stylesheet" href={SERIF_CSS} precedence="default" />}
      <header className="sticky top-0 z-20 flex h-12 items-center gap-2 bg-surface/90 px-4 backdrop-blur print:hidden md:px-5">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-ink-strong">
          {page.iconImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- served through the share link
            <img src={page.iconImage} alt="" className="size-4 shrink-0 rounded-[3px] object-cover" />
          ) : (
            icon && <NoteIcon icon={icon} className="shrink-0" />
          )}
          <span className="truncate">{title}</span>
        </span>
        {page.canEdit && (
          <span className={`shrink-0 ${save.status === 'error' ? '' : 'hidden sm:inline'}`}>
            <SaveStatusText status={save.status} error={save.error} />
          </span>
        )}
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-sunken px-2.5 py-1 text-xs text-muted">
          {page.canEdit ? <PencilSimple size={13} /> : page.permission === 'edit' ? <LockSimple size={13} /> : <Eye size={13} />}
          {page.canEdit ? '可編輯' : page.permission === 'edit' ? '已鎖定' : '僅檢視'}
        </span>
      </header>

      {page.cover && (
        <div className="h-[30vh] max-h-72 min-h-36 w-full overflow-hidden bg-sunken">
          {/* eslint-disable-next-line @next/next/no-img-element -- served through the share link */}
          <img src={page.cover} alt="" draggable={false} className="h-full w-full object-cover select-none" style={{ objectPosition: `center ${page.coverPosition}%` }} />
        </div>
      )}

      <article
        className={`note-page page-in note-font-${page.font} ${page.smallText ? 'note-small' : ''} mx-auto px-5 pb-24 md:px-14 ${width} ${page.cover ? 'pt-6' : 'pt-8 md:pt-16'}`}
      >
        {(page.iconImage || icon) && (
          <div className={`-ml-1 grid size-16 place-items-center text-5xl leading-none ${page.cover ? '-mt-14' : 'mb-2'}`}>
            {page.iconImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- served through the share link
              <img src={page.iconImage} alt="" className="size-[1em] rounded-[0.18em] object-cover" />
            ) : (
              <NoteIcon icon={icon} />
            )}
          </div>
        )}
        <h1 className="note-title text-3xl leading-tight font-semibold tracking-tight break-words text-ink-strong md:text-[2.5rem]">
          {page.title.trim() || <span className="text-line-strong">{UNTITLED}</span>}
        </h1>

        {/* Like the owner's page: the editor's gutter (block handles) sits in the margin. */}
        <div className="mt-4 -ml-7 md:-ml-11">
          <ShareContext.Provider value={share}>
            <BlockEditor
              target={{ kind: 'share', token: page.token }}
              initial={page.content}
              revision={page.contentRev}
              renderedAt={renderedAt}
              editable={page.canEdit}
              allowUploads={page.canEdit}
              className="note-editor"
              placeholder={page.canEdit ? '輸入文字，或按 / 插入標題、清單、圖片…' : ''}
              onStatus={(status, error) => setSave({ status, error })}
            />
          </ShareContext.Provider>
        </div>

        <footer className="mt-16 border-t border-line pt-4 text-xs text-faint print:hidden">
          透過分享連結開啟{page.canEdit ? '；修改會自動儲存，頁面主人可以從版本紀錄看到或還原' : ''}
          {page.expiresAt && `　·　連結到 ${dateText(page.expiresAt)} 為止`}
        </footer>
      </article>
      <EditorToasts />
    </>
  )
}
