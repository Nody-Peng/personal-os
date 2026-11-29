'use client'

import { createContext, useContext } from 'react'
import type { SharedLink } from '@/lib/shareLinks'

/**
 * An editor on a share link's page (/s/<token>): visitors have no account, so
 * pictures load and upload through the link, and pages the text links to show
 * as titles only (lib/pageShares.ts).
 */
export type ShareEditorContext = {
  token: string
  /** Pages the text links to (sub-pages, links, boards), by id. */
  links: Map<number, SharedLink>
  /** /api/media/file/<name> → the link's own address for it. */
  fileUrl: (url: string) => string
  upload: (file: File) => Promise<string>
}

export const ShareContext = createContext<ShareEditorContext | null>(null)

export const useShareContext = () => useContext(ShareContext)
