/**
 * Domain types shared by the UI and every API implementation.
 * The real backend must return these shapes (or be adapted to them in its client).
 */

export type Platform = 'facebook' | 'instagram' | 'threads' | 'tiktok' | 'google'
export type ID = string
/** ISO-8601 timestamp, always UTC. */
export type ISODate = string

// ── People ────────────────────────────────────────────────────────────────
export type Role = 'owner' | 'manager' | 'staff'

export interface User {
  id: ID
  name: string
  role: Role
  /** Token-free initials avatar color index (0-5). */
  avatarHue: number
}

/**
 * A personal link + PIN the owner gives a team member, so they can use the
 * connected channels without ever getting the Facebook/Google/... logins.
 */
export interface AccessLink {
  id: ID
  userId: ID
  /** Random part of the link: <app>/join/<code>. */
  code: string
  /** 5 digits. Visible to owners/managers so they can resend it. */
  pin: string
  createdBy: ID
  createdAt: string
  lastUsedAt: string | null
}

/** What the join page may show before the PIN is entered. */
export interface AccessInvite {
  restaurantName: string
  userName: string
  role: Role
}

export interface Restaurant {
  id: ID
  name: string
  timezone: string
  website: string
  orderUrl: string
  phone: string
  address: string
}

export interface Session {
  user: User
  restaurant: Restaurant
}

// ── Accounts ──────────────────────────────────────────────────────────────
export type AccountStatus = 'connected' | 'expired'

export interface SocialAccount {
  id: ID
  platform: Platform
  name: string
  handle: string
  avatarUrl: string | null
  status: AccountStatus
  connectedAt: ISODate
  followers: number
  /** TikTok only: unaudited apps can only post privately. */
  publicPostingAllowed?: boolean
}

/** A page / profile / location the user can pick after signing in with a platform. */
export interface AuthorizeResult {
  candidates: ConnectCandidate[]
  /** The platform account the user signed in with, e.g. an email. */
  signedInAs?: string
  /** Something the user should know, e.g. the platform still has to approve API access. */
  notice?: string
}

export interface ConnectCandidate {
  id: ID
  platform: Platform
  name: string
  handle: string
  avatarUrl: string | null
  followers: number
  /** Already connected to Skipli. */
  connected: boolean
}

// ── Library ───────────────────────────────────────────────────────────────
export type MediaType = 'image' | 'video'

export interface MediaAsset {
  id: ID
  name: string
  url: string
  type: MediaType
  width: number
  height: number
  sizeBytes: number
  folderId: ID | null
  tags: string[]
  archived: boolean
  createdAt: ISODate
}

export interface MediaFolder {
  id: ID
  name: string
}

export interface CaptionTemplate {
  id: ID
  name: string
  caption: string
  categoryId: ID | null
  archived: boolean
  createdAt: ISODate
  updatedAt: ISODate
}

export interface TemplateCategory {
  id: ID
  name: string
}

export interface MediaQuery {
  search?: string
  folderId?: ID | null
  tag?: string
  type?: MediaType
  archived?: boolean
}

export interface TemplateQuery {
  search?: string
  categoryId?: ID | null
  archived?: boolean
}

// ── Posts ─────────────────────────────────────────────────────────────────
export type PostStatus =
  | 'draft'
  | 'awaiting_approval'
  | 'changes_requested'
  | 'scheduled'
  | 'paused'
  | 'published'
  | 'failed'
  | 'cancelled'
  | 'expired'

export type TargetStatus = 'pending' | 'published' | 'failed'

export interface PostMetrics {
  impressions: number
  reach: number
  likes: number
  comments: number
  shares: number
  saves: number
  clicks: number
}

export interface PostTarget {
  accountId: ID
  platform: Platform
  /** Platform-specific caption. null = use the post's main caption. */
  caption: string | null
  status: TargetStatus
  publishedAt?: ISODate
  externalUrl?: string
  error?: string
  metrics?: PostMetrics
}

export interface PostMedia {
  assetId: ID | null
  url: string
  type: MediaType
  name: string
}

export type GoogleCta = 'ORDER' | 'BOOK' | 'LEARN_MORE' | 'CALL' | 'SIGN_UP' | 'NONE'

export interface PlatformOptions {
  facebook?: { format: 'post' | 'reel' | 'story' }
  instagram?: { format: 'feed' | 'reel' | 'story'; firstComment: string }
  threads?: { replyControl: 'everyone' | 'followers' | 'mentioned' }
  tiktok?: {
    privacy: 'public' | 'followers' | 'private'
    allowComments: boolean
    allowDuet: boolean
    allowStitch: boolean
  }
  google?: {
    type: 'update' | 'offer' | 'event'
    cta: GoogleCta
    ctaUrl: string
    title: string
    startDate: string
    endDate: string
    couponCode: string
    terms: string
  }
}

export interface Recurrence {
  frequency: 'daily' | 'weekly' | 'monthly'
  /** Inclusive end date (yyyy-MM-dd). null = no end. */
  until: string | null
}

export type ApprovalEventType = 'submitted' | 'approved' | 'changes_requested' | 'published' | 'failed' | 'edited'

export interface ActivityEvent {
  id: ID
  type: ApprovalEventType
  userId: ID | null
  note?: string
  at: ISODate
}

export interface Post {
  id: ID
  caption: string
  media: PostMedia[]
  targets: PostTarget[]
  options: PlatformOptions
  status: PostStatus
  /** null = publish as soon as it is approved / published. */
  scheduledAt: ISODate | null
  recurrence: Recurrence | null
  /** Set on posts generated by a recurring post. */
  recurrenceParentId: ID | null
  campaignId: ID | null
  createdBy: ID
  createdAt: ISODate
  updatedAt: ISODate
  activity: ActivityEvent[]
  /** Where the post came from, when it wasn't written from scratch. */
  source?: PostSource | null
}

/** A post started from another tool: a Skipli Content run, or the AI week plan. */
export interface PostSource {
  app: 'content' | 'ai_plan'
  title: string
  /** Skipli Content run id (app = 'content'). */
  runId?: string
}

export interface PostInput {
  caption: string
  media: PostMedia[]
  targets: { accountId: ID; caption: string | null }[]
  options: PlatformOptions
  scheduledAt: ISODate | null
  recurrence: Recurrence | null
  campaignId: ID | null
  /** Only read when the post is created. */
  source?: PostSource | null
}

export interface PostQuery {
  from?: ISODate
  to?: ISODate
  statuses?: PostStatus[]
  platforms?: Platform[]
  accountIds?: ID[]
  campaignId?: ID
  campaignIds?: ID[]
  createdBy?: ID
  search?: string
}

/** What to do when saving from the composer. */
export type SaveIntent = 'draft' | 'submit' | 'publish'

// ── Campaigns ─────────────────────────────────────────────────────────────
export interface Campaign {
  id: ID
  name: string
  description: string
  colorIndex: number
  startDate: string
  endDate: string
  createdAt: ISODate
}

export type CampaignInput = Omit<Campaign, 'id' | 'createdAt'>

// ── Engagement ────────────────────────────────────────────────────────────
export interface PostComment {
  id: ID
  /** null for a review of the business (Google), which isn't under a post. */
  postId: ID | null
  accountId: ID
  author: string
  text: string
  at: ISODate
  reply: { text: string; at: ISODate } | null
  /** 'review' = a Google review of the restaurant (has a star rating). Missing = a comment on a post. */
  kind?: 'comment' | 'review'
  /** 1–5 stars, reviews only. */
  rating?: number
}

export interface InsightPoint {
  date: string
  reach: number
  engagement: number
  followers: number
}

export interface AccountInsights {
  accountId: ID
  rangeDays: number
  followers: number
  followersDelta: number
  reach: number
  reachDelta: number
  engagement: number
  engagementDelta: number
  postsPublished: number
  series: InsightPoint[]
}

// ── Settings ──────────────────────────────────────────────────────────────
export type Voice = 'professional' | 'friendly' | 'casual' | 'formal' | 'persuasive' | 'witty' | 'inspirational'
export type CaptionLength = 'short' | 'medium' | 'long'
export type EmojiLevel = 'none' | 'minimal' | 'moderate' | 'high'

export type DynamicSource = 'restaurant.name' | 'restaurant.orderUrl' | 'restaurant.phone' | 'date.weekday' | 'date.today'

export interface Placeholder {
  id: ID
  key: string
  label: string
  type: 'static' | 'dynamic'
  /** Static text, or a DynamicSource when type is dynamic. */
  value: string
  description: string
}

export interface Settings {
  ai: { voice: Voice; length: CaptionLength; emoji: EmojiLevel; language: string }
  defaults: {
    hashtags: string
    signature: string
    useHashtags: boolean
    useSignature: boolean
    /** Staff posts must be approved by a reviewer before publishing. */
    requireApproval: boolean
  }
  placeholders: Placeholder[]
  reviewerIds: ID[]
}

// ── Notifications ─────────────────────────────────────────────────────────
export type NotificationType = 'approval_requested' | 'approved' | 'changes_requested' | 'publish_failed' | 'account_expired'

export interface AppNotification {
  id: ID
  type: NotificationType
  message: string
  postId: ID | null
  accountId: ID | null
  /** Recipient. null = everyone. */
  userId: ID | null
  at: ISODate
  read: boolean
}

// ── AI ────────────────────────────────────────────────────────────────────
/** One message in the in-app AI assistant chat. */
export interface ChatMessage {
  role: 'user' | 'assistant'
  text: string
  /** In-app shortcuts the assistant suggests (path inside the app). */
  links?: { label: string; to: string }[]
  /** Which AI service wrote the answer (shown only in local development). */
  provider?: string
}

/** What the owner tells the AI when planning a week of posts. */
export interface WeekPlanRequest {
  /** What's happening: new dishes, deals, events. */
  brief: string
  /** First day of the plan, yyyy-MM-dd in the restaurant's time zone. */
  startDate: string
  /** How many posts to plan over the 7 days (3–7). */
  count: number
  platforms: Platform[]
  voice: Voice
}

/** One post the AI suggests for the week. */
export interface PlannedPost {
  /** yyyy-MM-dd */
  date: string
  /** HH:mm, restaurant time */
  time: string
  /** Short name for the idea, e.g. "Mango boba launch". */
  title: string
  caption: string
}

/** Ask the AI for reply options to a comment or review. */
export interface ReplyRequest {
  commentId: ID
}

export interface CaptionRequest {
  prompt: string
  voice: Voice
  length: CaptionLength
  emoji: EmojiLevel
  platform?: Platform
  /** Current caption to rewrite, if any. */
  draft?: string
}
