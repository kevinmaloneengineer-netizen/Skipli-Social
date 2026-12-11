import type {
  AccessInvite,
  AccessLink,
  Role,
  AccountInsights,
  AppNotification,
  Campaign,
  CampaignInput,
  CaptionRequest,
  ChatMessage,
  CaptionTemplate,
  AuthorizeResult,
  ID,
  MediaAsset,
  MediaFolder,
  MediaQuery,
  Platform,
  Post,
  PostComment,
  PostInput,
  PostQuery,
  PlannedPost,
  ReplyRequest,
  WeekPlanRequest,
  SaveIntent,
  Session,
  Settings,
  SocialAccount,
  TemplateCategory,
  TemplateQuery,
  User,
} from './types'

/**
 * The single contract between screens and data.
 * Screens never import an implementation — they use hooks in src/api/hooks,
 * which call whichever SocialApi is registered in src/api/index.ts.
 * Swapping the localStorage mock for the real backend = writing a new class
 * that implements this interface.
 */
export interface SocialApi {
  session: {
    get(): Promise<Session>
    listUsers(): Promise<User[]>
    /** Demo helper — lets the mock switch between owner and staff. */
    switchUser(userId: ID): Promise<Session>
    /** Real backend only: ends this device's session. */
    signOut?(): Promise<void>
  }

  /** Real backend only: owners and managers can also sign in with email + password. */
  login?: {
    /** Public. */
    signIn(email: string, password: string): Promise<Session>
    /** Public: sends a password-reset email (same answer whether or not the email exists). */
    resetPassword(email: string): Promise<void>
    /** The signed-in member's email sign-in. `available` = the server has it set up. */
    status(): Promise<{ available: boolean; email: string | null }>
    setUp(email: string, password: string): Promise<{ email: string }>
    remove(): Promise<void>
  }

  /** Team access by link + PIN (owners and managers manage it). */
  access: {
    list(): Promise<AccessLink[]>
    /** Adds a team member and makes their link + PIN. Only owners can add managers. */
    create(input: { name: string; role: Exclude<Role, 'owner'> }): Promise<{ user: User; link: AccessLink }>
    /** New link + PIN for an existing member (the old link stops working). */
    renew(userId: ID): Promise<AccessLink>
    /** The link stops working. The member stays in history (posts, approvals). */
    revoke(userId: ID): Promise<void>
    /** Public: who the link is for, without the PIN. */
    lookup(code: string): Promise<AccessInvite>
    /** Public: signs in with link + PIN. */
    redeem(code: string, pin: string): Promise<Session>
  }

  accounts: {
    list(): Promise<SocialAccount[]>
    /** Runs the platform sign-in (OAuth) and returns the pages/profiles/locations the user manages. */
    authorize(platform: Platform): Promise<AuthorizeResult>
    /** Adds the chosen pages/profiles as channels. */
    connect(platform: Platform, candidateIds: ID[]): Promise<SocialAccount[]>
    reconnect(accountId: ID): Promise<SocialAccount>
    disconnect(accountId: ID): Promise<void>
  }

  posts: {
    list(query?: PostQuery): Promise<Post[]>
    get(id: ID): Promise<Post>
    /** Creates a post. intent decides the resulting status (draft / awaiting approval / scheduled / published). */
    create(input: PostInput, intent: SaveIntent): Promise<Post>
    update(id: ID, input: PostInput, intent: SaveIntent): Promise<Post>
    remove(id: ID): Promise<void>
    duplicate(id: ID): Promise<Post>
    approve(id: ID, note?: string): Promise<Post>
    requestChanges(id: ID, note: string): Promise<Post>
    retry(id: ID): Promise<Post>
    setPaused(id: ID, paused: boolean): Promise<Post>
    cancel(id: ID): Promise<Post>
    /** Moves a post that hasn't gone out to another date/time (calendar drag and drop). */
    reschedule(id: ID, scheduledAt: string): Promise<Post>
  }

  campaigns: {
    list(): Promise<Campaign[]>
    create(input: CampaignInput): Promise<Campaign>
    update(id: ID, input: CampaignInput): Promise<Campaign>
    remove(id: ID): Promise<void>
  }

  media: {
    list(query?: MediaQuery): Promise<MediaAsset[]>
    upload(file: File, folderId: ID | null): Promise<MediaAsset>
    update(id: ID, patch: Partial<Pick<MediaAsset, 'name' | 'folderId' | 'tags' | 'archived'>>): Promise<MediaAsset>
    remove(id: ID): Promise<void>
    listFolders(): Promise<MediaFolder[]>
    saveFolder(folder: { id?: ID; name: string }): Promise<MediaFolder>
    removeFolder(id: ID): Promise<void>
    listTags(): Promise<string[]>
  }

  templates: {
    list(query?: TemplateQuery): Promise<CaptionTemplate[]>
    save(template: { id?: ID; name: string; caption: string; categoryId: ID | null }): Promise<CaptionTemplate>
    setArchived(id: ID, archived: boolean): Promise<CaptionTemplate>
    remove(id: ID): Promise<void>
    listCategories(): Promise<TemplateCategory[]>
    saveCategory(category: { id?: ID; name: string }): Promise<TemplateCategory>
    removeCategory(id: ID): Promise<void>
  }

  comments: {
    list(postId: ID): Promise<PostComment[]>
    /** Every comment and review across channels, newest first (the Inbox). */
    inbox(): Promise<PostComment[]>
    reply(commentId: ID, text: string): Promise<PostComment>
  }

  insights: {
    account(accountId: ID, rangeDays: number): Promise<AccountInsights>
  }

  settings: {
    get(): Promise<Settings>
    update(patch: Partial<Settings>): Promise<Settings>
  }

  notifications: {
    list(): Promise<AppNotification[]>
    markRead(id: ID): Promise<void>
    markAllRead(): Promise<void>
  }

  ai: {
    /** Returns a few caption options to pick from. */
    generateCaptions(request: CaptionRequest): Promise<string[]>
    /** Answers the latest user message in a chat with the assistant. */
    chat(history: ChatMessage[]): Promise<ChatMessage>
    /** Suggests a week of posts (dates, times, captions) from a short brief. */
    planWeek(request: WeekPlanRequest): Promise<PlannedPost[]>
    /** A few reply options for a comment or review. */
    suggestReplies(request: ReplyRequest): Promise<string[]>
  }
}

/** Thrown by any implementation for a user-facing failure. */
export class ApiError extends Error {
  constructor(message: string, readonly code: string = 'error') {
    super(message)
  }
}
