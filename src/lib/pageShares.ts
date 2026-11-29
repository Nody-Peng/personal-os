import 'server-only'
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Payload } from 'payload'
import type { Media, NotePage, PageShare, User } from '@/payload-types'
import { cleanBlocks, cleanText } from './actionUtils'
import { storeImage } from './mediaOps'
import { asId, idOf, writePageContent, type ContentWrite } from './notebookOps'
import { SHARE_LIFETIMES, SHARE_PERMISSIONS, type PageFont, type ShareLifetime, type SharePermission } from './options'
import type { Session } from './session'
import { MEDIA_PREFIX, SHARE_TOKEN, SHARE_UPLOAD_BYTES, shareFileUrl, type SharedLink } from './shareLinks'

// Share links: one notebook page opened without an account at /s/<token>.
// A link can be view-only or let visitors edit the page's text (never its
// title, place or other pages), expire, need a password, and counts its opens.
// Visitors act as the account that made the link, through the normal access
// rules, and only on that page: the page's own files are served to them
// (/s/<token>/file/<name>), and a save may only refer to files and pages the
// page already had, or pictures pasted through the same link.

const TOKEN_BYTES = 24
export const MAX_SHARES_PER_PAGE = 20
export const SHARE_LABEL_MAX = 60
export const PASSWORD_MIN = 4
const PASSWORD_MAX = 200
/** Wrong passwords in a row before the link stops trying for LOCK_MS. */
const MAX_FAILED = 10
const LOCK_MS = 15 * 60_000
/** A right password is remembered by the browser this long. */
const UNLOCK_MS = 7 * 86_400_000
/**
 * Visitors' saves after a pause this long first keep the page as it was in its
 * version history, so the owner can always go back to before someone's edits.
 */
const EDIT_SESSION_MS = 10 * 60_000
const MAX_UPLOADS = 200

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>

export const isSharePermission = (value: unknown): value is SharePermission => SHARE_PERMISSIONS.some((p) => p.value === value)

export type ShareState = 'active' | 'revoked' | 'expired'

export function shareState(share: Pick<PageShare, 'revokedAt' | 'expiresAt'>, now = Date.now()): ShareState {
  if (share.revokedAt) return 'revoked'
  if (share.expiresAt && Date.parse(share.expiresAt) <= now) return 'expired'
  return 'active'
}

/** A link as its owner sees it on the page's share dialog. */
export type ShareInfo = {
  id: number
  token: string
  permission: SharePermission
  label: string
  hasPassword: boolean
  expiresAt: string | null
  state: ShareState
  viewCount: number
  lastViewedAt: string | null
  editCount: number
  lastEditedAt: string | null
  createdAt: string
}

const toInfo = (share: PageShare): ShareInfo => ({
  id: share.id,
  token: share.token,
  permission: isSharePermission(share.permission) ? share.permission : 'view',
  label: share.label ?? '',
  hasPassword: Boolean(share.hasPassword),
  expiresAt: share.expiresAt ?? null,
  state: shareState(share),
  viewCount: share.viewCount ?? 0,
  lastViewedAt: share.lastViewedAt ?? null,
  editCount: share.editCount ?? 0,
  lastEditedAt: share.lastEditedAt ?? null,
  createdAt: share.createdAt,
})

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scrypt(password, salt, 32)
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split('$')
  if (kind !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64url')
  const actual = await scrypt(password.slice(0, PASSWORD_MAX), Buffer.from(salt, 'base64url'), expected.length)
  return timingSafeEqual(actual, expected)
}

// ------------------------------------------------------------------ owner

export type NewShare = { permission: SharePermission; lifetime: ShareLifetime; password?: string; label?: string }

/** Makes a link to one page (kind `page`) of the session's account. */
export async function createShare(session: Session, pageId: number, input: NewShare): Promise<ShareInfo> {
  const { payload, user } = session
  if (!isSharePermission(input.permission)) throw new Error('權限只能選可檢視或可編輯')
  if (!SHARE_LIFETIMES.includes(input.lifetime)) throw new Error('期限只能選不過期、1、7 或 30 天')
  // Spaces around a password are a copy-paste accident, not part of it.
  const password = String(input.password ?? '').trim()
  if (password && (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)) throw new Error(`密碼至少 ${PASSWORD_MIN} 個字`)
  const page = await payload.findByID({ collection: 'note-pages', id: asId(pageId), depth: 0, select: { kind: true }, user, overrideAccess: false })
  if ((page.kind ?? 'page') !== 'page') throw new Error('只能分享一般頁面（看板和卡片不能分享）')
  const existing = await payload.find({
    collection: 'page-shares',
    where: { page: { equals: page.id } },
    depth: 0,
    limit: 100,
    select: { revokedAt: true, expiresAt: true },
    user,
    overrideAccess: false,
  })
  if (existing.docs.filter((s) => shareState(s) === 'active').length >= MAX_SHARES_PER_PAGE) {
    throw new Error(`一頁最多 ${MAX_SHARES_PER_PAGE} 個使用中的連結，請先停用用不到的`)
  }
  const doc = await payload.create({
    collection: 'page-shares',
    data: {
      page: page.id,
      user: user.id,
      token: randomBytes(TOKEN_BYTES).toString('base64url'),
      permission: input.permission,
      label: cleanText(input.label, SHARE_LABEL_MAX).replace(/\s+/g, ' ').trim(),
      hasPassword: Boolean(password),
      passwordHash: password ? await hashPassword(password) : null,
      expiresAt: input.lifetime ? new Date(Date.now() + input.lifetime * 86_400_000).toISOString() : null,
    },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return toInfo(doc)
}

/** A page's links, newest first. */
export async function listShares({ payload, user }: Session, pageId: number): Promise<ShareInfo[]> {
  const { docs } = await payload.find({
    collection: 'page-shares',
    where: { page: { equals: asId(pageId) } },
    sort: '-createdAt',
    depth: 0,
    limit: 100,
    user,
    overrideAccess: false,
  })
  return docs.map(toInfo)
}

export async function revokeShare({ payload, user }: Session, id: number): Promise<void> {
  await payload.update({ collection: 'page-shares', id: asId(id), data: { revokedAt: new Date().toISOString() }, depth: 0, user, overrideAccess: false })
}

/** Only links that no longer open can be deleted, so a working link never disappears unnoticed. */
export async function deleteShare({ payload, user }: Session, id: number): Promise<void> {
  const share = await payload.findByID({ collection: 'page-shares', id: asId(id), depth: 0, user, overrideAccess: false })
  if (shareState(share) === 'active') throw new Error('請先停用這個連結')
  await payload.delete({ collection: 'page-shares', id: share.id, user, overrideAccess: false })
}

// ---------------------------------------------------------------- visitors

export type ShareProblem = 'missing' | 'revoked' | 'expired' | 'gone'

export const SHARE_PROBLEMS: Record<ShareProblem, string> = {
  missing: '找不到這個分享連結，請確認網址是否完整',
  revoked: '這個分享連結已經停用',
  expired: '這個分享連結已經過期',
  gone: '分享的頁面已經不在了',
}

export type OpenShare = { share: PageShare; page: NotePage; session: Session }

/**
 * The link behind a token and its page, read as the account that shared it.
 * Runs before anyone is known, hence overrideAccess for the link itself.
 */
export async function openShare(payload: Payload, token: string): Promise<OpenShare | ShareProblem> {
  if (typeof token !== 'string' || !SHARE_TOKEN.test(token)) return 'missing'
  const { docs } = await payload.find({ collection: 'page-shares', where: { token: { equals: token } }, limit: 1, depth: 0, overrideAccess: true })
  const share = docs[0]
  if (!share) return 'missing'
  const state = shareState(share)
  if (state !== 'active') return state
  const pageId = idOf(share.page)
  const owner = await payload.findByID({ collection: 'users', id: idOf(share.user) ?? 0, depth: 0, overrideAccess: true }).catch(() => null)
  if (!owner || !pageId) return 'gone'
  const session: Session = { payload, user: { ...owner, collection: 'users' } as User }
  // Trashed pages aren't found (and come back with their links when restored).
  const page = await payload.findByID({ collection: 'note-pages', id: pageId, depth: 0, user: session.user, overrideAccess: false }).catch(() => null)
  if (!page || (page.kind ?? 'page') !== 'page') return 'gone'
  return { share, page, session }
}

/** The browser remembers a right password in this cookie, sent only to the link's own address. */
export const unlockCookieName = (share: Pick<PageShare, 'id'>) => `pos_share_${share.id}`

const unlockSignature = (payload: Payload, share: PageShare, expires: number) =>
  createHmac('sha256', payload.secret).update(`${share.id}|${expires}|${share.passwordHash ?? ''}`).digest('base64url')

export function unlockCookieValue(payload: Payload, share: PageShare, now = Date.now()): { value: string; maxAge: number } {
  const expires = Math.min(now + UNLOCK_MS, share.expiresAt ? Date.parse(share.expiresAt) : Infinity)
  return { value: `${expires}.${unlockSignature(payload, share, expires)}`, maxAge: Math.max(1, Math.floor((expires - now) / 1000)) }
}

/** Whether the visitor may see the page: no password, or a valid unlock cookie. */
export function isUnlocked(payload: Payload, share: PageShare, cookie: string | undefined, now = Date.now()): boolean {
  if (!share.passwordHash) return true
  const [expiresText, signature] = String(cookie ?? '').split('.')
  const expires = Number(expiresText)
  if (!signature || !Number.isFinite(expires) || expires <= now) return false
  const expected = Buffer.from(unlockSignature(payload, share, expires))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export type PasswordResult = { ok: true; cookie: { name: string; value: string; maxAge: number } | null } | { ok: false; error: string }

export async function tryPassword(payload: Payload, token: string, password: string): Promise<PasswordResult> {
  const open = await openShare(payload, token)
  if (typeof open === 'string') return { ok: false, error: SHARE_PROBLEMS[open] }
  const { share } = open
  if (!share.passwordHash) return { ok: true, cookie: null }
  const now = Date.now()
  if (share.lockedUntil && Date.parse(share.lockedUntil) > now) {
    const minutes = Math.ceil((Date.parse(share.lockedUntil) - now) / 60_000)
    return { ok: false, error: `密碼錯太多次了，請 ${minutes} 分鐘後再試` }
  }
  if (!(await passwordMatches(String(password ?? '').trim(), share.passwordHash))) {
    const failed = (share.failedAttempts ?? 0) + 1
    const lock = failed >= MAX_FAILED
    await payload.update({
      collection: 'page-shares',
      id: share.id,
      data: lock ? { failedAttempts: 0, lockedUntil: new Date(now + LOCK_MS).toISOString() } : { failedAttempts: failed },
      depth: 0,
      overrideAccess: true,
    })
    return { ok: false, error: lock ? `密碼錯太多次了，請 ${LOCK_MS / 60_000} 分鐘後再試` : '密碼不對' }
  }
  if (share.failedAttempts) {
    await payload.update({ collection: 'page-shares', id: share.id, data: { failedAttempts: 0 }, depth: 0, overrideAccess: true })
  }
  return { ok: true, cookie: { name: unlockCookieName(share), ...unlockCookieValue(payload, share, now) } }
}

/**
 * The link and its page for a visitor, or an error saying why not. `edit`
 * also needs an editable link and an unlocked page.
 */
export async function requireShare(payload: Payload, token: string, unlock: (name: string) => string | undefined, need: 'view' | 'edit'): Promise<OpenShare> {
  const open = await openShare(payload, token)
  if (typeof open === 'string') throw new Error(SHARE_PROBLEMS[open])
  if (!isUnlocked(payload, open.share, unlock(unlockCookieName(open.share)))) throw new Error('請先輸入這個連結的密碼')
  if (need === 'edit') {
    if (open.share.permission !== 'edit') throw new Error('這個連結只能檢視')
    if (open.page.locked) throw new Error('這一頁已鎖定，暫時不能修改')
  }
  return open
}

/** Counts an open (the page asks once per browser tab). */
export async function recordView(payload: Payload, share: PageShare): Promise<void> {
  await payload
    .update({
      collection: 'page-shares',
      id: share.id,
      data: { viewCount: (share.viewCount ?? 0) + 1, lastViewedAt: new Date().toISOString() },
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null)
}

const decodeName = (name: string) => {
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

/** The uploaded files a text refers to (by /api/media/file/<name>), decoded. */
export function mediaNames(text: string): Set<string> {
  const names = new Set<string>()
  for (const match of text.matchAll(/\/api\/media\/file\/([^"\\?#\s<>]+)/g)) names.add(decodeName(match[1]))
  return names
}

/** Pages a document points at: sub-pages, page links and boards, at any depth. */
export function linkedPageIds(blocks: unknown): Set<number> {
  const ids = new Set<number>()
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const block = item as { type?: unknown; props?: { pageId?: unknown; boardId?: unknown }; children?: unknown }
      const id = block.type === 'pageLink' ? Number(block.props?.pageId) : block.type === 'board' ? Number(block.props?.boardId) : 0
      if (Number.isInteger(id) && id > 0) ids.add(id)
      walk(block.children)
    }
  }
  walk(blocks)
  return ids
}

const uploadsOf = (share: PageShare): string[] => (Array.isArray(share.uploads) ? share.uploads.filter((n): n is string => typeof n === 'string') : [])

/** What a visitor's page shows: the page itself, its files as the link serves them, and titles of the pages it links to. */
export type SharedPageData = {
  token: string
  permission: SharePermission
  /** An editable link to a page that isn't locked. */
  canEdit: boolean
  title: string
  /** An emoji or `ph:` icon; uploaded pictures come as `iconImage`. */
  icon: string
  iconImage: string | null
  cover: string
  coverPosition: number
  font: PageFont
  smallText: boolean
  fullWidth: boolean
  content: unknown[] | null
  contentRev: number
  links: SharedLink[]
  expiresAt: string | null
}

export async function sharedPageData({ share, page, session }: OpenShare): Promise<SharedPageData> {
  const { payload, user } = session
  const content = Array.isArray(page.content) ? page.content : null
  const ids = [...linkedPageIds(content)]
  const linked = ids.length
    ? await payload.find({
        collection: 'note-pages',
        where: { id: { in: ids } },
        select: { title: true, icon: true, kind: true },
        depth: 0,
        pagination: false,
        user,
        overrideAccess: false,
      })
    : { docs: [] }
  const icon = page.icon ?? ''
  const permission = isSharePermission(share.permission) ? share.permission : 'view'
  return {
    token: share.token,
    permission,
    canEdit: permission === 'edit' && !page.locked,
    title: page.title ?? '',
    icon: icon.startsWith(MEDIA_PREFIX) ? '' : icon,
    iconImage: icon.startsWith(MEDIA_PREFIX) ? shareFileUrl(share.token, icon) : null,
    cover: page.cover ? shareFileUrl(share.token, page.cover) : '',
    coverPosition: page.coverPosition ?? 50,
    font: page.font ?? 'default',
    smallText: page.smallText ?? false,
    fullWidth: page.fullWidth ?? false,
    content,
    contentRev: Number(page.contentRev) || 0,
    // Linked pages' own pictures aren't part of this page, so they show their usual icon.
    links: linked.docs.map((p) => ({ id: p.id, title: p.title ?? '', icon: p.icon?.startsWith(MEDIA_PREFIX) ? '' : (p.icon ?? ''), kind: p.kind ?? 'page' })),
    expiresAt: share.expiresAt ?? null,
  }
}

/**
 * A visitor's save. Like the owner's editor it saves against a revision and
 * gets the newer text back on a conflict. It may only refer to files and pages
 * the page already holds (else a link could be used to read any file or page
 * title), plus pictures pasted through this link.
 */
export async function saveSharedContent(open: OpenShare, content: unknown, baseRev: number | undefined): Promise<ContentWrite> {
  const { share, page, session } = open
  const current = Array.isArray(page.content) ? page.content : []
  const rev = Number(page.contentRev) || 0
  if (baseRev != null && baseRev !== rev) return { ok: false, rev, content: Array.isArray(page.content) ? page.content : null }
  const blocks = cleanBlocks(content) ?? []
  const files = new Set([...mediaNames(JSON.stringify(current)), ...uploadsOf(share)])
  for (const name of mediaNames(JSON.stringify(blocks))) {
    if (!files.has(name)) throw new Error('只能放這一頁原本的圖片，或從這裡貼上的圖片')
  }
  const pages = linkedPageIds(current)
  for (const id of linkedPageIds(blocks)) {
    if (!pages.has(id)) throw new Error('分享的頁面不能加入其他頁面的連結')
  }
  const now = Date.now()
  const fresh = !share.lastEditedAt || now - Date.parse(share.lastEditedAt) > EDIT_SESSION_MS
  const result = await writePageContent(session, page.id, blocks, { baseRev, forceSnapshot: fresh })
  if (result.ok) {
    await session.payload
      .update({
        collection: 'page-shares',
        id: share.id,
        data: { editCount: (share.editCount ?? 0) + 1, lastEditedAt: new Date(now).toISOString() },
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)
  }
  return result
}

/** A picture pasted through an editable link, stored as the owner's upload; returns its /api/media/file URL. */
export async function storeSharedUpload(open: OpenShare, data: Buffer, filename: string): Promise<string> {
  const { share, session } = open
  const uploads = uploadsOf(share)
  if (uploads.length >= MAX_UPLOADS) throw new Error(`這個連結最多上傳 ${MAX_UPLOADS} 張圖片`)
  if (data.length > SHARE_UPLOAD_BYTES) throw new Error('圖片超過 3 MB，請先縮小再貼')
  const stored = await storeImage(session, { data, filename: filename || 'image.jpg', maxSide: 2400, quality: 82 })
  await session.payload.update({
    collection: 'page-shares',
    id: share.id,
    data: { uploads: [...uploads, decodeName(stored.url.slice(MEDIA_PREFIX.length))] },
    depth: 0,
    overrideAccess: true,
  })
  return stored.url
}

/**
 * The upload a visitor asks for, when the page shows it (text, cover or icon)
 * or it was pasted through this link; null otherwise.
 */
export async function sharedFile({ share, page, session }: OpenShare, name: string): Promise<Media | null> {
  const wanted = decodeName(name)
  const shown = new Set([
    ...mediaNames(JSON.stringify(page.content ?? [])),
    ...mediaNames(`${page.cover ?? ''} ${page.icon ?? ''}`),
    ...uploadsOf(share),
  ])
  if (!shown.has(wanted)) return null
  const { docs } = await session.payload.find({
    collection: 'media',
    where: { filename: { equals: wanted } },
    limit: 1,
    depth: 0,
    user: session.user,
    overrideAccess: false,
  })
  return docs[0] ?? null
}
