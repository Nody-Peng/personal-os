import config from '@payload-config'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { getPayload } from 'payload'
import { cache } from 'react'
import { ShareMessage, ShareUnlock } from '@/components/share/ShareGate'
import { SharedPageView } from '@/components/share/SharedPageView'
import { UNTITLED, renderStamp } from '@/lib/notes'
import { isUnlocked, openShare, SHARE_PROBLEMS, sharedPageData, unlockCookieName } from '@/lib/pageShares'

// One notebook page opened through its share link, without an account
// (lib/pageShares.ts). Outside the (app) layout: no navigation, nothing else of
// the site. Never indexed, and the address isn't sent on to sites it links to.
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ token: string }> }

const PRIVATE: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

// Once per request (the metadata and the page both need it).
const load = cache(async (token: string) => {
  const payload = await getPayload({ config })
  const open = await openShare(payload, token)
  if (typeof open === 'string') return { problem: open } as const
  const jar = await cookies()
  if (!isUnlocked(payload, open.share, jar.get(unlockCookieName(open.share))?.value)) return { locked: true } as const
  return { open } as const
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params
  const result = await load(token)
  // A password-protected page keeps its title to itself until it is opened.
  const title = 'open' in result && result.open ? result.open.page.title || UNTITLED : '分享的頁面'
  return { ...PRIVATE, title }
}

export default async function SharedPage({ params }: Props) {
  const { token } = await params
  const result = await load(token)
  if ('problem' in result && result.problem) return <ShareMessage problem={SHARE_PROBLEMS[result.problem]} />
  if ('locked' in result) return <ShareUnlock token={token} />
  return <SharedPageView page={await sharedPageData(result.open)} renderedAt={renderStamp()} />
}
