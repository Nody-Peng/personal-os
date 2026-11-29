// @vitest-environment node
// Server code: Payload's upload checks need Node's own Buffer, which jsdom's realm doesn't recognise.
import { randomBytes } from 'node:crypto'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import config from '@/payload.config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { storeImage } from '@/lib/mediaOps'
import { writePageContent } from '@/lib/notebookOps'
import {
  createShare,
  deleteShare,
  isUnlocked,
  listShares,
  openShare,
  requireShare,
  revokeShare,
  saveSharedContent,
  sharedFile,
  sharedPageData,
  storeSharedUpload,
  tryPassword,
  unlockCookieName,
  type OpenShare,
} from '@/lib/pageShares'
import type { Session } from '@/lib/session'
import type { User } from '@/payload-types'

const p = (id: string, text: string) => ({ id, type: 'paragraph', content: [{ type: 'text', text, styles: {} }], children: [] })
const image = (id: string, url: string) => ({ id, type: 'image', props: { url, caption: '' }, children: [] })

describe('page share links', () => {
  let payload: Payload
  let session: Session
  let notebookId = 0
  const userIds: number[] = []
  const files: string[] = []

  const page = async (title: string, content: unknown[] = [], extra: Record<string, unknown> = {}) =>
    payload.create({ collection: 'note-pages', data: { notebook: notebookId, title, kind: 'page', content, position: 0, ...extra } as never, depth: 0 })
  const picture = async (name: string) => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 80, b: 40 } } }).png().toBuffer()
    const stored = await storeImage(session, { data: png, filename: name })
    files.push(decodeURIComponent(stored.url.split('/').pop()!))
    return stored.url
  }
  const opened = async (token: string): Promise<OpenShare> => {
    const open = await openShare(payload, token)
    if (typeof open === 'string') throw new Error(open)
    return open
  }
  const noCookie = () => undefined

  beforeAll(async () => {
    if (!/@(127\.0\.0\.1|localhost):/.test(process.env.DATABASE_URL ?? '')) throw new Error('These tests write to the database: local only.')
    payload = await getPayload({ config: await config })
    const user = await payload.create({
      collection: 'users',
      data: { email: `share-${randomBytes(4).toString('hex')}@example.test`, password: randomBytes(16).toString('hex') },
    })
    userIds.push(user.id)
    session = { payload, user: { ...user, collection: 'users' } as User }
    const notebook = await payload.create({
      collection: 'notebooks',
      data: { title: '分享測試筆記本', coverColor: 'navy', pattern: 'cloth', position: 999, archived: false },
    })
    notebookId = notebook.id
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'page-shares', where: { user: { in: userIds } } })
    if (notebookId) {
      await payload.delete({ collection: 'note-pages', where: { notebook: { equals: notebookId } }, trash: true })
      await payload.delete({ collection: 'notebooks', id: notebookId })
    }
    if (files.length) await payload.delete({ collection: 'media', where: { filename: { in: files } } })
    for (const id of userIds) await payload.delete({ collection: 'users', id })
  })

  it('makes a link to a plain page, keeps the password as a hash and lists the links', async () => {
    const doc = await page('分享的頁面', [p('a', '你好')])
    const share = await createShare(session, doc.id, { permission: 'view', lifetime: 7, password: ' hunter22 ', label: ' 給 朋友 ' })
    expect(share).toMatchObject({ permission: 'view', label: '給 朋友', hasPassword: true, state: 'active', viewCount: 0 })
    expect(share.token).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(Date.parse(share.expiresAt!) - Date.now()).toBeGreaterThan(6.9 * 86_400_000)

    const seen = await payload.findByID({ collection: 'page-shares', id: share.id, depth: 0, user: session.user, overrideAccess: false })
    expect(seen).not.toHaveProperty('passwordHash')
    const stored = await payload.findByID({ collection: 'page-shares', id: share.id, depth: 0, overrideAccess: true })
    expect(stored.passwordHash).toMatch(/^scrypt\$/)
    expect((await listShares(session, doc.id)).map((s) => s.id)).toEqual([share.id])
    expect(await tryPassword(payload, share.token, 'hunter22 ')).toMatchObject({ ok: true })

    const board = await page('看板', [], { kind: 'board' })
    await expect(createShare(session, board.id, { permission: 'view', lifetime: null })).rejects.toThrow('只能分享一般頁面')
    await expect(createShare(session, doc.id, { permission: 'view', lifetime: null, password: 'abc' })).rejects.toThrow('密碼至少')
    expect(await createShare(session, doc.id, { permission: 'view', lifetime: null, password: '   ' })).toMatchObject({ hasPassword: false })
    // @ts-expect-error: a lifetime the dialog doesn't offer
    await expect(createShare(session, doc.id, { permission: 'view', lifetime: 3 })).rejects.toThrow('期限')
  })

  it('opens only live links to pages that still exist', async () => {
    const doc = await page('會過期的頁面', [p('a', 'x')])
    expect(await openShare(payload, 'not-a-token')).toBe('missing')
    expect(await openShare(payload, 'A'.repeat(32))).toBe('missing')

    const live = await createShare(session, doc.id, { permission: 'view', lifetime: null })
    expect(typeof (await openShare(payload, live.token))).toBe('object')

    const expired = await createShare(session, doc.id, { permission: 'view', lifetime: 1 })
    await payload.update({ collection: 'page-shares', id: expired.id, data: { expiresAt: new Date(Date.now() - 1000).toISOString() } as never, overrideAccess: true })
    expect(await openShare(payload, expired.token)).toBe('expired')

    await expect(deleteShare(session, live.id)).rejects.toThrow('請先停用')
    await revokeShare(session, live.id)
    expect(await openShare(payload, live.token)).toBe('revoked')
    await deleteShare(session, live.id)
    expect((await payload.find({ collection: 'page-shares', where: { id: { equals: live.id } }, overrideAccess: true })).totalDocs).toBe(0)

    // A trashed page is gone while it is in the trash; deleted for good, the link loses its page.
    const other = await createShare(session, doc.id, { permission: 'view', lifetime: null })
    const deletedAt = new Date().toISOString()
    await payload.update({ collection: 'note-pages', id: doc.id, data: { deletedAt } as never, trash: true })
    expect(await openShare(payload, other.token)).toBe('gone')
    await payload.delete({ collection: 'note-pages', id: doc.id, trash: true })
    const orphan = await payload.findByID({ collection: 'page-shares', id: other.id, depth: 0, overrideAccess: true })
    expect(orphan.page).toBeNull()
    expect(await openShare(payload, other.token)).toBe('gone')
  })

  it('asks for the password, remembers it in a signed cookie and stops guessing', async () => {
    const doc = await page('有密碼的頁面', [p('a', 'secret')])
    const share = await createShare(session, doc.id, { permission: 'edit', lifetime: null, password: 'open sesame' })
    const open = await opened(share.token)
    expect(isUnlocked(payload, open.share, undefined)).toBe(false)
    await expect(requireShare(payload, share.token, noCookie, 'view')).rejects.toThrow('密碼')

    expect(await tryPassword(payload, share.token, 'wrong')).toEqual({ ok: false, error: '密碼不對' })
    const right = await tryPassword(payload, share.token, 'open sesame')
    if (!right.ok || !right.cookie) throw new Error('expected a cookie')
    expect(right.cookie.name).toBe(unlockCookieName(open.share))
    const jar = (name: string) => (name === right.cookie!.name ? right.cookie!.value : undefined)
    await expect(requireShare(payload, share.token, jar, 'edit')).resolves.toMatchObject({ page: { id: doc.id } })
    const [expires, signature] = right.cookie.value.split('.')
    expect(isUnlocked(payload, open.share, `${Number(expires) + 1000}.${signature}`)).toBe(false)
    expect(isUnlocked(payload, open.share, `${expires}.${signature.slice(0, -1)}x`)).toBe(false)

    // The right password reset the count: ten wrong ones in a row lock the link.
    for (let i = 0; i < 9; i++) expect(await tryPassword(payload, share.token, 'nope')).toEqual({ ok: false, error: '密碼不對' })
    expect(await tryPassword(payload, share.token, 'nope')).toMatchObject({ ok: false, error: expect.stringContaining('分鐘後再試') })
    const locked = await tryPassword(payload, share.token, 'open sesame')
    expect(locked).toMatchObject({ ok: false, error: expect.stringContaining('分鐘後再試') })
  })

  it('lets an editable link change only the text, keeping a version first', async () => {
    const doc = await page('一起編輯', [p('a', '原本')])
    const viewOnly = await createShare(session, doc.id, { permission: 'view', lifetime: null })
    await expect(requireShare(payload, viewOnly.token, noCookie, 'edit')).rejects.toThrow('只能檢視')

    const share = await createShare(session, doc.id, { permission: 'edit', lifetime: null })
    const first = await saveSharedContent(await opened(share.token), [p('a', '原本'), p('b', '訪客加的')], 0)
    expect(first).toMatchObject({ ok: true, rev: 1 })
    // The page as it was went into the version history.
    const versions = await payload.find({ collection: 'page-snapshots', where: { page: { equals: doc.id } }, depth: 0 })
    expect(versions.docs.map((v) => v.content)).toContainEqual([p('a', '原本')])

    // Saved against an old revision: nothing is written, the newer text comes back.
    const stale = await saveSharedContent(await opened(share.token), [p('a', '舊的')], 0)
    expect(stale).toMatchObject({ ok: false, rev: 1, content: [p('a', '原本'), p('b', '訪客加的')] })

    const after = await payload.findByID({ collection: 'page-shares', id: share.id, depth: 0, overrideAccess: true })
    expect(after).toMatchObject({ editCount: 1 })
    expect(after.lastEditedAt).toBeTruthy()

    await payload.update({ collection: 'note-pages', id: doc.id, data: { locked: true } })
    await expect(requireShare(payload, share.token, noCookie, 'edit')).rejects.toThrow('鎖定')
    expect((await sharedPageData(await opened(share.token))).canEdit).toBe(false)
  })

  it("refuses files and pages the page didn't already show", async () => {
    const own = await picture('own.png')
    const secret = await picture('secret.png')
    const other = await page('別的頁面', [p('z', '私人')])
    const child = await page('子頁面')
    const doc = await page('有圖的頁面', [p('a', '看圖'), image('i', own), { id: 'c', type: 'pageLink', props: { pageId: child.id, mode: 'child' }, children: [] }])
    const share = await createShare(session, doc.id, { permission: 'edit', lifetime: null })

    const data = await sharedPageData(await opened(share.token))
    expect(data.links).toEqual([{ id: child.id, title: '子頁面', icon: '', kind: 'page' }])
    expect(await sharedFile(await opened(share.token), own.split('/').pop()!)).toMatchObject({ filename: files[0] })
    expect(await sharedFile(await opened(share.token), secret.split('/').pop()!)).toBeNull()

    const base = doc.content as unknown[]
    await expect(saveSharedContent(await opened(share.token), [...base, image('s', secret)], 0)).rejects.toThrow('圖片')
    await expect(
      saveSharedContent(await opened(share.token), [...base, { id: 'l', type: 'pageLink', props: { pageId: other.id, mode: 'link' }, children: [] }], 0),
    ).rejects.toThrow('其他頁面')

    // Moving what was there around is fine, and so is a picture pasted through the link.
    const png = await sharp({ create: { width: 30, height: 20, channels: 3, background: '#336699' } }).png().toBuffer()
    const pasted = await storeSharedUpload(await opened(share.token), png, '貼上.png')
    files.push(decodeURIComponent(pasted.split('/').pop()!))
    expect(pasted).toMatch(/^\/api\/media\/file\/.+\.jpg$/)
    expect(await sharedFile(await opened(share.token), pasted.split('/').pop()!)).toMatchObject({ mimeType: 'image/jpeg' })
    const saved = await saveSharedContent(await opened(share.token), [image('n', pasted), ...base.slice().reverse()], 0)
    expect(saved.ok).toBe(true)
  })

  it('serves the cover and an uploaded icon, and pages the owner edits meanwhile stay intact', async () => {
    const cover = await picture('cover.png')
    const doc = await page('封面', [p('a', 'x')], { cover, icon: cover })
    const share = await createShare(session, doc.id, { permission: 'view', lifetime: null })
    const data = await sharedPageData(await opened(share.token))
    expect(data.cover).toBe(`/s/${share.token}/file/${cover.split('/').pop()}`)
    expect(data).toMatchObject({ icon: '', iconImage: data.cover })
    expect(await sharedFile(await opened(share.token), cover.split('/').pop()!)).toMatchObject({ filename: files.at(-1) })

    // The owner's own saves are untouched by the share rules.
    const own = await writePageContent(session, doc.id, [p('a', '主人改的')])
    expect(own.ok).toBe(true)
  })
})
