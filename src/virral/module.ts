/**
 * What each Virral app gives the shared shell (VIRRAL-DASHBOARD-SPEC.md §6).
 * The shell reads every app's manifest to build the app switcher, the "+ Create" menu, the Virral home and search.
 */
import type { LucideIcon } from 'lucide-react'
import type { FC } from 'react'

export type VirralAppId = 'social' | 'content' | 'website'

export interface VirralNotification {
  id: string
  app: VirralAppId
  title: string
  status: 'info' | 'success' | 'warning' | 'danger' | 'review'
  at: string // ISO
  to: string // link inside Virral, e.g. "/social/posts/123"
}

export interface AssistantTool {
  name: string
  description: string
  parameters: Record<string, unknown> // JSON Schema
  run: (args: unknown) => Promise<unknown>
}

export interface VirralModule {
  id: VirralAppId
  name: string // "Skipli Social", "Skipli Content"
  icon: LucideIcon
  basePath: string // "/social", "/content"
  nav: { label: string; to: string; icon: LucideIcon; badge?: () => Promise<number> }[]
  create: { label: string; to: string; icon: LucideIcon }[]
  overviewWidgets: { id: string; size: 'sm' | 'md' | 'lg'; Component: FC }[]
  search?: (q: string) => Promise<{ title: string; subtitle?: string; to: string }[]>
  notifications?: () => Promise<VirralNotification[]>
  assistantTools?: AssistantTool[]
}

/** The app switcher list, same order and wording in every app. `ready` flips to true once the app is live on getvirral.com. */
export const VIRRAL_APPS: { id: VirralAppId; name: string; basePath: string; ready: boolean }[] = [
  { id: 'social', name: 'Skipli Social', basePath: '/social', ready: false },
  { id: 'content', name: 'Skipli Content', basePath: '/content', ready: false },
  { id: 'website', name: 'Skipli Website', basePath: '/website', ready: false },
]
