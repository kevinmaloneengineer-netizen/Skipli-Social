import type { Post } from '@/api/types'

/** Statuses a post can still be edited in (published posts are history). */
export const EDITABLE: Post['status'][] = ['draft', 'awaiting_approval', 'changes_requested', 'scheduled', 'paused', 'failed', 'expired', 'cancelled']

export const isEditable = (post: Post) => EDITABLE.includes(post.status)

/** One-line title for a post, taken from the first line of its caption. */
export function postTitle(post: Post, max = 70): string {
  const line = (post.caption.split('\n').find((l) => l.trim()) ?? '').replace(/\{\{[^}]*\}\}/g, '').replace(/\s+/g, ' ').trim().replace(/[\s,.:;–-]+$/, '')
  if (!line) return 'Untitled post'
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}
