'use server'

import config from '@payload-config'
import { cookies } from 'next/headers'
import { getPayload } from 'payload'
import { clampInt, cleanId, fail, type ActionResult } from '@/lib/actionUtils'
import { SHARE_LIFETIMES, type ShareLifetime } from '@/lib/options'
import {
  createShare,
  deleteShare,
  isSharePermission,
  listShares,
  recordView,
  requireShare,
  revokeShare,
  saveSharedContent,
  SHARE_LABEL_MAX,
  tryPassword,
  type ShareInfo,
} from '@/lib/pageShares'
import { requireActionSession } from '@/lib/session'
import { sharePath } from '@/lib/shareLinks'
import type { PageSave } from './notebook-actions'

// Share links (lib/pageShares.ts): the owner's dialog (PageMenu → 分享), and
// what a visitor's page (/s/<token>) calls. Visitor actions need no account:
// each one looks the token up again and checks the link's password cookie.

export async function listPageShares(pageId: number): Promise<ActionResult<ShareInfo[]>> {
  try {
    return { ok: true, data: await listShares(await requireActionSession(), cleanId(pageId)) }
  } catch (error) {
    return fail(error)
  }
}

export async function createPageShare(
  pageId: number,
  input: { permission: string; lifetimeDays: number | null; password?: string; label?: string },
): Promise<ActionResult<ShareInfo>> {
  try {
    const lifetime = SHARE_LIFETIMES.find((d) => d === input?.lifetimeDays)
    if (lifetime === undefined) throw new Error('期限只能選不過期、1、7 或 30 天')
    if (!isSharePermission(input?.permission)) throw new Error('權限只能選可檢視或可編輯')
    const session = await requireActionSession()
    const data = await createShare(session, cleanId(pageId), {
      permission: input.permission,
      lifetime: lifetime as ShareLifetime,
      password: String(input.password ?? ''),
      label: String(input.label ?? '').slice(0, SHARE_LABEL_MAX),
    })
    return { ok: true, data }
  } catch (error) {
    return fail(error)
  }
}

export async function revokePageShare(id: number): Promise<ActionResult> {
  try {
    await revokeShare(await requireActionSession(), cleanId(id))
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function deletePageShare(id: number): Promise<ActionResult> {
  try {
    await deleteShare(await requireActionSession(), cleanId(id))
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

// ---------------------------------------------------------------- visitors

const visitor = async () => {
  const [payload, jar] = await Promise.all([getPayload({ config }), cookies()])
  return { payload, cookie: (name: string) => jar.get(name)?.value }
}

/** A password form: a right password is remembered (cookie) for this link only. */
export async function unlockShare(token: string, password: string): Promise<ActionResult> {
  try {
    const { payload } = await visitor()
    const result = await tryPassword(payload, String(token ?? ''), String(password ?? '').slice(0, 300))
    if (!result.ok) return result
    if (result.cookie) {
      const jar = await cookies()
      jar.set(result.cookie.name, result.cookie.value, {
        maxAge: result.cookie.maxAge,
        path: sharePath(String(token)),
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      })
    }
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

/** Counted once per browser tab, by the page itself (link previewers don't run it). */
export async function markShareViewed(token: string): Promise<ActionResult> {
  try {
    const { payload, cookie } = await visitor()
    const { share } = await requireShare(payload, String(token ?? ''), cookie, 'view')
    await recordView(payload, share)
    return { ok: true }
  } catch (error) {
    return fail(error)
  }
}

export async function saveSharedPage(token: string, content: unknown[], baseRev?: number): Promise<ActionResult<PageSave>> {
  try {
    const { payload, cookie } = await visitor()
    const open = await requireShare(payload, String(token ?? ''), cookie, 'edit')
    const rev = baseRev == null ? undefined : clampInt(baseRev, 0, Number.MAX_SAFE_INTEGER)
    const result = await saveSharedContent(open, content, rev)
    if (!result.ok) return { ok: true, data: { conflict: { rev: result.rev, content: result.content } } }
    return { ok: true, data: { savedAt: result.savedAt, rev: result.rev } }
  } catch (error) {
    return fail(error)
  }
}

/** Same as syncPage, for an open shared page: the owner (or Claude) may be editing it too. */
export async function syncSharedPage(token: string, knownRev: number): Promise<ActionResult<{ rev: number; content?: unknown[] | null }>> {
  try {
    const { payload, cookie } = await visitor()
    const { page } = await requireShare(payload, String(token ?? ''), cookie, 'view')
    const rev = Number(page.contentRev) || 0
    if (rev === Number(knownRev)) return { ok: true, data: { rev } }
    return { ok: true, data: { rev, content: Array.isArray(page.content) ? page.content : null } }
  } catch (error) {
    return fail(error)
  }
}
