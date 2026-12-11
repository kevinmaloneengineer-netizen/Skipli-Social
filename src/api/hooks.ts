import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './index'
import type {
  WeekPlanRequest,
  ChatMessage,
  CampaignInput,
  CaptionRequest,
  ID,
  MediaAsset,
  MediaQuery,
  Platform,
  PostInput,
  PostQuery,
  SaveIntent,
  Settings,
  TemplateQuery,
} from './types'

/**
 * React hooks over the SocialApi. Screens and components only talk to data
 * through these hooks — never to `api` or to storage directly.
 */

export const keys = {
  session: ['session'] as const,
  users: ['users'] as const,
  accounts: ['accounts'] as const,
  posts: (q?: PostQuery) => ['posts', q ?? {}] as const,
  post: (id: ID) => ['post', id] as const,
  campaigns: ['campaigns'] as const,
  media: (q?: MediaQuery) => ['media', q ?? {}] as const,
  folders: ['folders'] as const,
  tags: ['tags'] as const,
  templates: (q?: TemplateQuery) => ['templates', q ?? {}] as const,
  categories: ['categories'] as const,
  comments: (postId: ID) => ['comments', postId] as const,
  insights: (id: ID, days: number) => ['insights', id, days] as const,
  settings: ['settings'] as const,
  notifications: ['notifications'] as const,
}

// ── Session ───────────────────────────────────────────────────────────────
export const useSession = () => useQuery({ queryKey: keys.session, queryFn: api.session.get, staleTime: Infinity })
export const useUsers = () => useQuery({ queryKey: keys.users, queryFn: api.session.listUsers, staleTime: Infinity })

export function useSwitchUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (userId: ID) => api.session.switchUser(userId),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ── Team access (link + PIN) ─────────────────────────────────────────────
export const useAccessLinks = (enabled = true) => useQuery({ queryKey: ['access'], queryFn: api.access.list, enabled })
export const useAccessInvite = (code: string) => useQuery({ queryKey: ['access-invite', code], queryFn: () => api.access.lookup(code), retry: false })

export function useAccessActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: ['access'] })
    qc.invalidateQueries({ queryKey: keys.users })
  }
  return {
    create: useMutation({ mutationFn: api.access.create, onSuccess: done }),
    renew: useMutation({ mutationFn: (userId: ID) => api.access.renew(userId), onSuccess: done }),
    revoke: useMutation({ mutationFn: (userId: ID) => api.access.revoke(userId), onSuccess: done }),
  }
}

/** Real backend only (api.session.signOut exists): ends this device's session. */
export function useSignOut() {
  const qc = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.session.signOut?.() ?? Promise.resolve(),
    onSuccess: () => qc.clear(),
  })
  return { available: !!api.session.signOut, ...mutation }
}

// ── Email sign-in (real backend only) ─────────────────────────────────────
export const loginAvailable = !!api.login

export function useLoginStatus() {
  return useQuery({ queryKey: ['login-status'], queryFn: () => api.login!.status(), enabled: !!api.login })
}

export function useEmailSignIn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.login!.signIn(email, password),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export const usePasswordReset = () => useMutation({ mutationFn: (email: string) => api.login!.resetPassword(email) })

export function useLoginActions() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['login-status'] })
  return {
    setUp: useMutation({ mutationFn: ({ email, password }: { email: string; password: string }) => api.login!.setUp(email, password), onSuccess: done }),
    remove: useMutation({ mutationFn: () => api.login!.remove(), onSuccess: done }),
  }
}

export function useRedeemAccess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ code, pin }: { code: string; pin: string }) => api.access.redeem(code, pin),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ── Accounts ──────────────────────────────────────────────────────────────
export const useAccounts = () => useQuery({ queryKey: keys.accounts, queryFn: api.accounts.list })

export function useAccountActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: keys.accounts })
    qc.invalidateQueries({ queryKey: keys.notifications })
    qc.invalidateQueries({ queryKey: ['posts'] })
  }
  return {
    authorize: useMutation({ mutationFn: (p: Platform) => api.accounts.authorize(p) }),
    connect: useMutation({ mutationFn: ({ platform, ids }: { platform: Platform; ids: ID[] }) => api.accounts.connect(platform, ids), onSuccess: done }),
    reconnect: useMutation({ mutationFn: (id: ID) => api.accounts.reconnect(id), onSuccess: done }),
    disconnect: useMutation({ mutationFn: (id: ID) => api.accounts.disconnect(id), onSuccess: done }),
  }
}

// ── Posts ─────────────────────────────────────────────────────────────────
export const usePosts = (q?: PostQuery) =>
  useQuery({ queryKey: keys.posts(q), queryFn: () => api.posts.list(q), placeholderData: keepPreviousData })

export const usePost = (id: ID | null | undefined) =>
  useQuery({ queryKey: keys.post(id ?? ''), queryFn: () => api.posts.get(id!), enabled: !!id })

function usePostInvalidation() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['posts'] })
    qc.invalidateQueries({ queryKey: ['post'] })
    qc.invalidateQueries({ queryKey: keys.notifications })
  }
}

export function useSavePost() {
  const invalidate = usePostInvalidation()
  return useMutation({
    mutationFn: ({ id, input, intent }: { id?: ID; input: PostInput; intent: SaveIntent }) =>
      id ? api.posts.update(id, input, intent) : api.posts.create(input, intent),
    onSuccess: invalidate,
  })
}

export function usePostActions() {
  const invalidate = usePostInvalidation()
  const opts = { onSuccess: invalidate }
  return {
    remove: useMutation({ mutationFn: (id: ID) => api.posts.remove(id), ...opts }),
    duplicate: useMutation({ mutationFn: (id: ID) => api.posts.duplicate(id), ...opts }),
    approve: useMutation({ mutationFn: ({ id, note }: { id: ID; note?: string }) => api.posts.approve(id, note), ...opts }),
    requestChanges: useMutation({ mutationFn: ({ id, note }: { id: ID; note: string }) => api.posts.requestChanges(id, note), ...opts }),
    retry: useMutation({ mutationFn: (id: ID) => api.posts.retry(id), ...opts }),
    setPaused: useMutation({ mutationFn: ({ id, paused }: { id: ID; paused: boolean }) => api.posts.setPaused(id, paused), ...opts }),
    cancel: useMutation({ mutationFn: (id: ID) => api.posts.cancel(id), ...opts }),
    reschedule: useMutation({ mutationFn: ({ id, at }: { id: ID; at: string }) => api.posts.reschedule(id, at), ...opts }),
  }
}

// ── Campaigns ─────────────────────────────────────────────────────────────
export const useCampaigns = () => useQuery({ queryKey: keys.campaigns, queryFn: api.campaigns.list })

export function useCampaignActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: keys.campaigns })
    qc.invalidateQueries({ queryKey: ['posts'] })
  }
  return {
    save: useMutation({
      mutationFn: ({ id, input }: { id?: ID; input: CampaignInput }) => (id ? api.campaigns.update(id, input) : api.campaigns.create(input)),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: ID) => api.campaigns.remove(id), onSuccess: done }),
  }
}

// ── Library ───────────────────────────────────────────────────────────────
export const useMedia = (q?: MediaQuery) =>
  useQuery({ queryKey: keys.media(q), queryFn: () => api.media.list(q), placeholderData: keepPreviousData })
export const useFolders = () => useQuery({ queryKey: keys.folders, queryFn: api.media.listFolders })
export const useTags = () => useQuery({ queryKey: keys.tags, queryFn: api.media.listTags })

export function useMediaActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: ['media'] })
    qc.invalidateQueries({ queryKey: keys.tags })
    qc.invalidateQueries({ queryKey: keys.folders })
  }
  return {
    upload: useMutation({ mutationFn: ({ file, folderId }: { file: File; folderId: ID | null }) => api.media.upload(file, folderId), onSuccess: done }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: ID; patch: Partial<Pick<MediaAsset, 'name' | 'folderId' | 'tags' | 'archived'>> }) => api.media.update(id, patch),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: ID) => api.media.remove(id), onSuccess: done }),
    saveFolder: useMutation({ mutationFn: (f: { id?: ID; name: string }) => api.media.saveFolder(f), onSuccess: done }),
    removeFolder: useMutation({ mutationFn: (id: ID) => api.media.removeFolder(id), onSuccess: done }),
  }
}

export const useTemplates = (q?: TemplateQuery) =>
  useQuery({ queryKey: keys.templates(q), queryFn: () => api.templates.list(q), placeholderData: keepPreviousData })
export const useCategories = () => useQuery({ queryKey: keys.categories, queryFn: api.templates.listCategories })

export function useTemplateActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: ['templates'] })
    qc.invalidateQueries({ queryKey: keys.categories })
  }
  return {
    save: useMutation({
      mutationFn: (t: { id?: ID; name: string; caption: string; categoryId: ID | null }) => api.templates.save(t),
      onSuccess: done,
    }),
    setArchived: useMutation({ mutationFn: ({ id, archived }: { id: ID; archived: boolean }) => api.templates.setArchived(id, archived), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: ID) => api.templates.remove(id), onSuccess: done }),
    saveCategory: useMutation({ mutationFn: (c: { id?: ID; name: string }) => api.templates.saveCategory(c), onSuccess: done }),
    removeCategory: useMutation({ mutationFn: (id: ID) => api.templates.removeCategory(id), onSuccess: done }),
  }
}

// ── Engagement ────────────────────────────────────────────────────────────
export const useInbox = () => useQuery({ queryKey: ['inbox'], queryFn: api.comments.inbox })

/** Reply from the Inbox (refreshes the Inbox and the post's own comments). */
export function useInboxReply() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ commentId, text }: { commentId: ID; text: string }) => api.comments.reply(commentId, text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inbox'] })
      qc.invalidateQueries({ queryKey: ['comments'] })
    },
  })
}

export const useSuggestReplies = () => useMutation({ mutationFn: (commentId: ID) => api.ai.suggestReplies({ commentId }) })
export const usePlanWeek = () => useMutation({ mutationFn: (request: WeekPlanRequest) => api.ai.planWeek(request) })

export const useComments = (postId: ID) => useQuery({ queryKey: keys.comments(postId), queryFn: () => api.comments.list(postId) })

export function useReplyToComment(postId: ID) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ commentId, text }: { commentId: ID; text: string }) => api.comments.reply(commentId, text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.comments(postId) })
      qc.invalidateQueries({ queryKey: ['inbox'] })
    },
  })
}

export const useInsights = (accountId: ID, days: number) =>
  useQuery({ queryKey: keys.insights(accountId, days), queryFn: () => api.insights.account(accountId, days), placeholderData: keepPreviousData })

// ── Settings ──────────────────────────────────────────────────────────────
export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings.get })

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api.settings.update(patch),
    onSuccess: (s) => {
      qc.setQueryData(keys.settings, s)
      qc.invalidateQueries({ queryKey: keys.notifications })
    },
  })
}

// ── Notifications ─────────────────────────────────────────────────────────
export const useNotifications = () =>
  useQuery({ queryKey: keys.notifications, queryFn: api.notifications.list, refetchInterval: 60_000 })

export function useNotificationActions() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: keys.notifications })
  return {
    markRead: useMutation({ mutationFn: (id: ID) => api.notifications.markRead(id), onSuccess: done }),
    markAllRead: useMutation({ mutationFn: () => api.notifications.markAllRead(), onSuccess: done }),
  }
}

// ── AI ────────────────────────────────────────────────────────────────────
export function useAiChat() {
  const qc = useQueryClient()
  // The agent can change data (e.g. save a draft), so refresh lists after each answer.
  return useMutation({ mutationFn: (history: ChatMessage[]) => api.ai.chat(history), onSuccess: () => qc.invalidateQueries() })
}
export const useGenerateCaptions = () => useMutation({ mutationFn: (req: CaptionRequest) => api.ai.generateCaptions(req) })
