import config from '@payload-config'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { NextRequest } from 'next/server'
import { createLocalReq, getPayload } from 'payload'
import { requireShare, sharedFile } from '@/lib/pageShares'

// A file a shared page shows (its pictures, cover, icon), for visitors without
// an account. Only files the page refers to are served (lib/pageShares.ts,
// sharedFile); like /api/media/file, production answers with a redirect to a
// short-lived signed Supabase Storage URL.
export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ token: string; name: string }> }

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(request: NextRequest, { params }: Context) {
  const { token, name } = await params
  const payload = await getPayload({ config })
  let open
  try {
    open = await requireShare(payload, token, (cookie) => request.cookies.get(cookie)?.value, 'view')
  } catch {
    return notFound()
  }
  const doc = await sharedFile(open, name)
  if (!doc?.filename) return notFound()

  // Supabase Storage (the storage plugin's handler): a redirect to a signed URL.
  const media = payload.collections.media.config
  const handlers = typeof media.upload === 'object' ? (media.upload.handlers ?? []) : []
  if (handlers.length) {
    const req = await createLocalReq({ user: open.session.user, req: { headers: request.headers } }, payload)
    for (const handler of handlers) {
      const response = await handler(req, { doc, headers: new Headers(), params: { collection: 'media', filename: doc.filename } })
      if (response instanceof Response) return response
    }
    return notFound()
  }

  // Development: files in ./media.
  const dir = path.resolve(typeof media.upload === 'object' && media.upload.staticDir ? media.upload.staticDir : 'media')
  const file = path.resolve(dir, doc.filename)
  if (!file.startsWith(dir + path.sep)) return notFound()
  const data = await readFile(file).catch(() => null)
  if (!data) return notFound()
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': doc.mimeType ?? 'application/octet-stream',
      'Cache-Control': 'private, max-age=600',
      'X-Content-Type-Options': 'nosniff',
      // An uploaded SVG must not run as a page on this site.
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  })
}
