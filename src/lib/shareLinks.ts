// What a page's share link (/s/<token>) and its page in the browser both need.
// The server side is lib/pageShares.ts.

/** 24 random bytes, base64url. */
export const SHARE_TOKEN = /^[A-Za-z0-9_-]{32}$/
export const MEDIA_PREFIX = '/api/media/file/'
/** A picture pasted through a share link goes up in one request (Vercel takes ≤ 4.5 MB). */
export const SHARE_UPLOAD_BYTES = 3 * 1024 * 1024

export const sharePath = (token: string) => `/s/${token}`

/**
 * A private upload as a share link serves it to visitors without an account:
 * /api/media/file/<name> → /s/<token>/file/<name>. Anything else is left as is.
 */
export function shareFileUrl(token: string, url: string): string {
  return url.startsWith(MEDIA_PREFIX) ? `${sharePath(token)}/file/${url.slice(MEDIA_PREFIX.length)}` : url
}

/** What a share link may hold in the text: the pages it links to (sub-pages, links, boards), shown as titles only. */
export type SharedLink = { id: number; title: string; icon: string; kind: string }
