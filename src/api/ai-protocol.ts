/**
 * Shapes shared by the browser and the AI server routes (server/ai).
 * Provider-neutral: the server converts them to Gemini or Groq (OpenAI) format,
 * so switching providers mid-conversation keeps working.
 * Pure data only — no DOM or Node imports.
 */
import type { CaptionRequest, PlannedPost, Platform, PostStatus, WeekPlanRequest } from './types'

export type AiProvider = 'gemini' | 'groq'

export interface AiToolCall {
  id: string
  name: AgentToolName
  args: Record<string, unknown>
  /** Gemini "thought signature" for this call; sent back unchanged on the next request. */
  signature?: string
}

export type AiMessage =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; toolCalls?: AiToolCall[] }
  | { role: 'tool'; callId: string; name: AgentToolName; result: unknown }

/** Who the assistant is talking to, sent with every request (the server owns the prompts). */
export interface AiContext {
  restaurant: { name: string; address: string; phone: string; website: string; orderUrl: string; timezone: string }
  user: { name: string; role: string }
  /** e.g. "Tuesday, December 8, 2026, 3:40 PM" in the restaurant's time zone. */
  now: string
}

export interface CaptionsBody {
  request: CaptionRequest
  context: AiContext
}
export interface CaptionsResult {
  captions: string[]
  provider: AiProvider
}

export interface PlanBody {
  request: WeekPlanRequest
  context: AiContext
}
export interface PlanResult {
  posts: PlannedPost[]
  provider: AiProvider
}

/** The comment or review to answer (the browser sends its text; the server never trusts ids alone). */
export interface RepliesBody {
  comment: { author: string; text: string; kind: 'comment' | 'review'; rating?: number; platform: Platform }
  context: AiContext
}
export interface RepliesResult {
  replies: string[]
  provider: AiProvider
}

export interface ChatBody {
  messages: AiMessage[]
  context: AiContext
}
export interface ChatResult {
  message: { text: string; toolCalls?: AiToolCall[] }
  provider: AiProvider
}

// ── Agent tools ───────────────────────────────────────────────────────────
// The model asks for these; the browser runs them against the app's data
// (src/api/live/agentTools.ts) and sends the results back.

const STATUSES: PostStatus[] = ['draft', 'awaiting_approval', 'changes_requested', 'scheduled', 'paused', 'published', 'failed', 'cancelled', 'expired']
const PLATFORMS = ['facebook', 'instagram', 'threads', 'tiktok', 'google']

export interface JsonSchema {
  type: 'object' | 'string' | 'integer' | 'array' | 'boolean'
  description?: string
  enum?: readonly string[]
  items?: JsonSchema
  properties?: Record<string, JsonSchema>
  required?: readonly string[]
}

export const AGENT_TOOLS = [
  {
    name: 'list_posts',
    description: 'Find the restaurant’s posts. Use for drafts, posts waiting for approval, posts that need changes, failed posts, published posts, or searching captions.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: STATUSES, description: 'Only posts with this status. Omit for all.' },
        search: { type: 'string', description: 'Words that must appear in the caption.' },
        limit: { type: 'integer', description: 'Max posts to return (default 10).' },
      },
    },
  },
  {
    name: 'get_schedule',
    description: 'Posts planned to go out in the next few days (scheduled or waiting for approval), soonest first.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'How many days ahead to look (1–31, default 7).' } },
    },
  },
  {
    name: 'list_channels',
    description: 'The connected social accounts (Facebook, Instagram, Threads, TikTok, Google Business) and whether each needs reconnecting.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'get_post_results',
    description: 'How published posts performed (reach, likes, comments, shares, clicks), best first.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'Look back this many days (default 30).' } },
    },
  },
  {
    name: 'create_draft',
    description:
      'Save a new draft post with the given caption. Only call this when the user asks to create, save or start a draft/post. Drafts are not published; the user adds a photo and publishes from the app.',
    parameters: {
      type: 'object',
      properties: {
        caption: { type: 'string', description: 'The full caption, ready to post.' },
        platforms: { type: 'array', items: { type: 'string', enum: PLATFORMS }, description: 'Where it will go. Omit for Facebook and Instagram.' },
      },
      required: ['caption'],
    },
  },
] as const satisfies readonly { name: string; description: string; parameters: JsonSchema }[]

export type AgentToolName = (typeof AGENT_TOOLS)[number]['name']
