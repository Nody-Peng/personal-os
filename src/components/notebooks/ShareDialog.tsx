'use client'

import { Check, Copy, Eye, LockSimple, PencilSimple, Plus, Prohibit, Trash } from '@phosphor-icons/react'
import { useEffect, useState, useTransition } from 'react'
import { createPageShare, deletePageShare, listPageShares, revokePageShare } from '@/app/(frontend)/share-actions'
import type { ActionResult } from '@/lib/actionUtils'
import { SHARE_PERMISSIONS, type SharePermission } from '@/lib/options'
import type { ShareInfo } from '@/lib/pageShares'
import { sharePath } from '@/lib/shareLinks'
import { Modal } from './Modal'

const LIFETIMES = [
  { value: null, label: '不過期' },
  { value: 1, label: '1 天' },
  { value: 7, label: '7 天' },
  { value: 30, label: '30 天' },
] as const

const STATE_TAG: Record<ShareInfo['state'], { label: string; className: string }> = {
  active: { label: '使用中', className: 'bg-green-soft text-green-ink' },
  expired: { label: '已過期', className: 'bg-yellow-soft text-yellow-ink' },
  revoked: { label: '已停用', className: 'bg-sunken text-muted' },
}

const when = (iso: string) => new Date(iso).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const day = (iso: string) => new Date(iso).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric' })
const linkOf = (token: string) => `${window.location.origin}${sharePath(token)}`

function CopyLink({ token, primary = false }: { token: string; primary?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={`btn ${primary ? 'btn-primary' : 'btn-quiet'} min-h-10 shrink-0`}
      onClick={() => {
        void navigator.clipboard?.writeText(linkOf(token)).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
    >
      {copied ? <Check size={16} weight="bold" /> : <Copy size={16} />}
      {copied ? '已複製' : '複製連結'}
    </button>
  )
}

/** ••• → 分享: links that open this page without an account (lib/pageShares.ts), with who opened them. */
export function ShareDialog({ pageId, onClose }: { pageId: number; onClose: () => void }) {
  const [shares, setShares] = useState<ShareInfo[] | null>(null)
  const [permission, setPermission] = useState<SharePermission>('view')
  const [lifetime, setLifetime] = useState<number | null>(null)
  const [password, setPassword] = useState('')
  const [label, setLabel] = useState('')
  const [fresh, setFresh] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const reload = async () => {
    const result = await listPageShares(pageId)
    if (result.ok) setShares(result.data ?? [])
    else setError(result.error)
  }
  useEffect(() => {
    let alive = true
    void listPageShares(pageId).then((result) => {
      if (!alive) return
      if (result.ok) setShares(result.data ?? [])
      else setError(result.error)
    })
    return () => {
      alive = false
    }
  }, [pageId])

  const act = (run: () => Promise<ActionResult<unknown>>) =>
    startTransition(async () => {
      const result = await run()
      setError(result.ok ? null : result.error)
      await reload()
    })

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const result = await createPageShare(pageId, { permission, lifetimeDays: lifetime, password, label })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setError(null)
      setPassword('')
      setLabel('')
      setFresh(result.data?.id ?? null)
      await reload()
    })
  }

  return (
    <Modal title="分享這一頁" onClose={onClose}>
      <div className="grid gap-5 overflow-y-auto px-5 py-4">
        <p className="text-sm text-muted">拿到連結的人不用登入就能打開這一頁，只有這一頁：子頁面和其他頁面只會看到標題。</p>

        <form onSubmit={create} className="grid gap-3">
          <fieldset className="grid gap-2">
            <legend className="label mb-2">權限</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SHARE_PERMISSIONS.map((p) => (
                <label
                  key={p.value}
                  className={`flex min-h-10 cursor-pointer gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                    permission === p.value ? 'border-accent bg-accent-soft' : 'border-line hover:bg-sunken'
                  }`}
                >
                  <input type="radio" name="share-permission" value={p.value} checked={permission === p.value} onChange={() => setPermission(p.value)} className="mt-1 accent-[var(--color-accent)]" />
                  <span className="grid gap-0.5">
                    <span className="flex items-center gap-1 font-medium text-ink-strong">
                      {p.value === 'edit' ? <PencilSimple size={14} /> : <Eye size={14} />}
                      {p.label}
                    </span>
                    <span className="text-xs text-muted">{p.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="share-lifetime" className="label">
                期限
              </label>
              <select id="share-lifetime" className="field h-[46px]" value={lifetime ?? ''} onChange={(e) => setLifetime(e.target.value ? Number(e.target.value) : null)}>
                {LIFETIMES.map((l) => (
                  <option key={l.label} value={l.value ?? ''}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="share-password" className="label">
                密碼（選填）
              </label>
              <input
                id="share-password"
                className="field"
                value={password}
                maxLength={200}
                placeholder="不填就不用密碼"
                autoComplete="off"
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="share-label" className="label">
              備註（選填）
            </label>
            <input id="share-label" className="field" value={label} maxLength={60} placeholder="例如：給設計師" autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
          </div>
          {password && password.length < 4 && <p className="text-sm text-muted">密碼至少 4 個字</p>}
          <button type="submit" className="btn btn-primary h-11 justify-self-start" disabled={pending || (password.length > 0 && password.length < 4)}>
            <Plus size={16} weight="bold" />
            建立連結
          </button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg bg-red-soft px-3 py-2 text-sm text-red-ink">
            {error}
          </p>
        )}

        <section aria-label="這一頁的分享連結" className="grid gap-2 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink-strong">分享連結</h3>
          {shares === null ? (
            <div className="h-16 animate-pulse rounded-lg bg-sunken" aria-hidden />
          ) : shares.length === 0 ? (
            <p className="text-sm text-muted">還沒有分享連結。</p>
          ) : (
            <ul className="grid gap-2">
              {shares.map((s) => {
                const tag = STATE_TAG[s.state]
                const live = s.state === 'active'
                return (
                  <li key={s.id} className={`grid gap-2 rounded-lg border p-3 ${fresh === s.id ? 'pop-in border-accent' : 'border-line'}`}>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className="flex items-center gap-1 font-medium text-ink-strong">
                        {s.permission === 'edit' ? <PencilSimple size={14} /> : <Eye size={14} />}
                        {s.permission === 'edit' ? '可編輯' : '可檢視'}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${tag.className}`}>{tag.label}</span>
                      {s.hasPassword && (
                        <span className="flex items-center gap-0.5 text-xs text-muted">
                          <LockSimple size={12} />
                          有密碼
                        </span>
                      )}
                      {s.label && <span className="min-w-0 truncate text-muted">· {s.label}</span>}
                    </div>
                    {live && (
                      <div className="flex items-start gap-2">
                        <code className="min-w-0 flex-1 rounded-lg border border-line bg-sunken px-3 py-2.5 font-mono text-xs break-all text-ink-strong">
                          {linkOf(s.token)}
                        </code>
                        <CopyLink token={s.token} primary={fresh === s.id} />
                      </div>
                    )}
                    <p className="text-xs text-muted">
                      開啟 {s.viewCount} 次{s.lastViewedAt ? `，最後在 ${when(s.lastViewedAt)}` : ''}
                      {s.permission === 'edit' && `　·　修改 ${s.editCount} 次${s.lastEditedAt ? `，最後在 ${when(s.lastEditedAt)}` : ''}`}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-faint">
                        {day(s.createdAt)} 建立{s.expiresAt ? `　·　${live ? '到' : ''} ${day(s.expiresAt)} ${live ? '為止' : '到期'}` : '　·　不過期'}
                      </span>
                      {live ? (
                        <button
                          type="button"
                          className="btn btn-quiet min-h-10"
                          disabled={pending}
                          onClick={() => {
                            if (window.confirm('停用這個連結？拿到它的人就打不開了（之後可以再建立新的）。')) act(() => revokePageShare(s.id))
                          }}
                        >
                          <Prohibit size={16} />
                          停用
                        </button>
                      ) : (
                        <button type="button" className="btn btn-quiet min-h-10" disabled={pending} onClick={() => act(() => deletePageShare(s.id))}>
                          <Trash size={16} />
                          刪除
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  )
}
