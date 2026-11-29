'use client'

import { LinkBreak, LockSimple } from '@phosphor-icons/react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { unlockShare } from '@/app/(frontend)/share-actions'

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-4 py-10">
      <div className="page-in w-full max-w-sm rounded-xl border border-line bg-surface p-6 text-center">
        <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-sunken text-muted">{icon}</div>
        <h1 className="text-lg font-semibold text-ink-strong">{title}</h1>
        {children}
      </div>
    </main>
  )
}

/** A link that doesn't open (unknown, stopped, expired, or its page is gone). */
export function ShareMessage({ problem }: { problem: string }) {
  return (
    <Card icon={<LinkBreak size={22} />} title="打不開這個連結">
      <p className="mt-2 text-sm text-muted">{problem}</p>
      <p className="mt-1 text-sm text-muted">需要的話，請向分享給你的人要新的連結。</p>
    </Card>
  )
}

/** The password form of a protected link; a right password is remembered for a week. */
export function ShareUnlock({ token }: { token: string }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <Card icon={<LockSimple size={22} />} title="這一頁需要密碼">
      <form
        className="mt-4 flex flex-col gap-2 text-left"
        onSubmit={(e) => {
          e.preventDefault()
          if (!password || pending) return
          start(async () => {
            const result = await unlockShare(token, password)
            if (!result.ok) {
              setError(result.error)
              return
            }
            setError(null)
            router.refresh()
          })
        }}
      >
        <label htmlFor="share-password" className="text-sm text-muted">
          請輸入分享給你的人提供的密碼
        </label>
        <input
          id="share-password"
          type="password"
          autoComplete="off"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'share-password-error' : undefined}
          className="h-11 rounded-lg border border-line bg-canvas px-3 text-ink-strong outline-none focus:border-accent"
        />
        {error && (
          <p id="share-password-error" role="alert" className="text-sm text-red-ink">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!password || pending}
          className="mt-1 h-11 rounded-lg bg-ink-strong text-sm font-medium text-on-ink transition-opacity disabled:opacity-40"
        >
          {pending ? '確認中…' : '開啟'}
        </button>
      </form>
    </Card>
  )
}
