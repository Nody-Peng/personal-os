import config from '@payload-config'
import type { NextRequest } from 'next/server'
import { getPayload } from 'payload'
import { requireShare, storeSharedUpload } from '@/lib/pageShares'
import { SHARE_UPLOAD_BYTES } from '@/lib/shareLinks'

// A picture pasted into a shared page that visitors may edit: the body is the
// image itself (shrunk in the browser first), stored as the owner's upload.
export const dynamic = 'force-dynamic'
export const maxDuration = 30

type Context = { params: Promise<{ token: string }> }

const fail = (message: string, status: number) => Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: NextRequest, { params }: Context) {
  const { token } = await params
  // Same-site pages only (a form on another site can't post pictures here).
  const origin = request.headers.get('origin')
  if (origin && origin !== request.nextUrl.origin) return fail('不允許的來源', 403)
  if (!/^image\//.test(request.headers.get('content-type') ?? '')) return fail('只能貼圖片', 415)
  if (Number(request.headers.get('content-length') ?? 0) > SHARE_UPLOAD_BYTES) return fail('圖片超過 3 MB，請先縮小再貼', 413)
  const payload = await getPayload({ config })
  try {
    const open = await requireShare(payload, token, (cookie) => request.cookies.get(cookie)?.value, 'edit')
    const data = Buffer.from(await request.arrayBuffer())
    let filename = 'image.jpg'
    try {
      filename = decodeURIComponent(request.headers.get('x-filename') ?? '').slice(0, 120) || filename
    } catch {
      // Keep the plain name.
    }
    const url = await storeSharedUpload(open, data, filename)
    return Response.json({ url }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return fail(error instanceof Error ? error.message : '上傳失敗', 400)
  }
}
