import type { CollectionConfig } from 'payload'
import { authenticated } from '@/access/authenticated'
import { SHARE_PERMISSIONS } from '@/lib/options'

// Links that open one notebook page without an account (/s/<token>,
// lib/pageShares.ts). The token is kept as it is so its owner can copy the link
// again; the optional password only as a scrypt hash nobody can read back.
// Visitors never touch this collection themselves: the server looks a token up
// and then acts as the account that made the link.
export const PageShares: CollectionConfig = {
  slug: 'page-shares',
  labels: { singular: '分享連結', plural: '分享連結' },
  admin: {
    useAsTitle: 'label',
    defaultColumns: ['page', 'permission', 'viewCount', 'lastViewedAt', 'revokedAt', 'createdAt'],
  },
  defaultSort: '-createdAt',
  access: {
    read: authenticated,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  fields: [
    // Not required: a page or account deleted for good leaves the link without
    // one (the foreign key clears it), and the daily job removes such links.
    {
      name: 'page',
      label: '頁面',
      type: 'relationship',
      relationTo: 'note-pages',
      index: true,
      access: { update: () => false },
    },
    {
      name: 'user',
      label: '分享的帳號',
      type: 'relationship',
      relationTo: 'users',
      access: { update: () => false },
      admin: { readOnly: true },
    },
    {
      name: 'token',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      access: { update: () => false },
      admin: { readOnly: true },
    },
    {
      name: 'permission',
      label: '權限',
      type: 'select',
      required: true,
      defaultValue: 'view',
      options: SHARE_PERMISSIONS.map(({ value, label }) => ({ value, label })),
    },
    { name: 'label', label: '備註', type: 'text' },
    { name: 'hasPassword', label: '有密碼', type: 'checkbox', defaultValue: false, access: { update: () => false } },
    {
      name: 'passwordHash',
      type: 'text',
      access: { read: () => false, update: () => false },
      admin: { hidden: true },
    },
    { name: 'expiresAt', label: '到期', type: 'date', access: { update: () => false }, admin: { readOnly: true } },
    { name: 'revokedAt', label: '停用', type: 'date', admin: { readOnly: true } },
    { name: 'viewCount', label: '開啟次數', type: 'number', defaultValue: 0, admin: { readOnly: true } },
    { name: 'lastViewedAt', label: '最後開啟', type: 'date', admin: { readOnly: true } },
    { name: 'editCount', label: '修改次數', type: 'number', defaultValue: 0, admin: { readOnly: true } },
    { name: 'lastEditedAt', label: '最後修改', type: 'date', admin: { readOnly: true } },
    // Wrong passwords in a row, and until when the link refuses to try more.
    { name: 'failedAttempts', type: 'number', defaultValue: 0, admin: { hidden: true } },
    { name: 'lockedUntil', type: 'date', admin: { hidden: true } },
    // Files pictures pasted through this link were stored as (their page may
    // show them before the text that refers to them is saved).
    { name: 'uploads', type: 'json', admin: { hidden: true } },
  ],
}
