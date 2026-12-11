import { formatInTimeZone } from './time'
import type { AiContext, AiMessage, CaptionsBody, CaptionsResult, ChatBody, ChatResult, PlanBody, PlanResult, RepliesBody, RepliesResult } from '../ai-protocol'
import { ApiError, type SocialApi } from '../client'
import type { ChatMessage } from '../types'
import { runAgentTool } from './agentTools'

/** Max model calls per user message (each tool round-trip is one call). */
const MAX_STEPS = 6

/**
 * Real AI through the server routes (/api/ai/*). Data still comes from `data`
 * (the mock today), and agent tools run here in the browser against it.
 */
export class LiveAi implements Pick<SocialApi, 'ai'> {
  constructor(private readonly data: SocialApi) {}

  ai: SocialApi['ai'] = {
    generateCaptions: async (request) => {
      const body: CaptionsBody = { request, context: await this.context() }
      const res = await call<CaptionsResult>('captions', body)
      return res.captions
    },

    chat: async (history) => {
      const context = await this.context()
      // Earlier turns go back as plain text; tool calls from them aren't needed again.
      const messages: AiMessage[] = history.filter((m) => m.text.trim()).map((m) => (m.role === 'user' ? { role: 'user', text: m.text } : { role: 'assistant', text: m.text }))
      const links: NonNullable<ChatMessage['links']> = []
      let provider = ''
      for (let step = 0; step < MAX_STEPS; step++) {
        const res = await call<ChatResult>('chat', { messages, context } satisfies ChatBody)
        provider = res.provider
        const calls = res.message.toolCalls ?? []
        if (!calls.length) return { role: 'assistant', text: res.message.text || 'Done.', links: dedupe(links), provider }
        messages.push({ role: 'assistant', text: res.message.text, toolCalls: calls })
        for (const c of calls) {
          try {
            const out = await runAgentTool(this.data, c.name, c.args)
            links.push(...(out.links ?? []))
            messages.push({ role: 'tool', callId: c.id, name: c.name, result: out.result })
          } catch (e) {
            messages.push({ role: 'tool', callId: c.id, name: c.name, result: { error: e instanceof Error ? e.message : 'Tool failed' } })
          }
        }
      }
      return { role: 'assistant', text: 'That took more steps than I can handle at once. Could you ask in a simpler way?', links: dedupe(links), provider }
    },

    planWeek: async (request) => {
      const res = await call<PlanResult>('plan', { request, context: await this.context() } satisfies PlanBody)
      return res.posts
    },

    suggestReplies: async ({ commentId }) => {
      const [all, accounts] = await Promise.all([this.data.comments.inbox(), this.data.accounts.list()])
      const c = all.find((x) => x.id === commentId)
      if (!c) throw new ApiError('This comment no longer exists.', 'not_found')
      const platform = accounts.find((a) => a.id === c.accountId)?.platform ?? 'facebook'
      const body: RepliesBody = { comment: { author: c.author, text: c.text, kind: c.kind ?? 'comment', rating: c.rating, platform }, context: await this.context() }
      return (await call<RepliesResult>('replies', body)).replies
    },
  }

  private async context(): Promise<AiContext> {
    const s = await this.data.session.get()
    const r = s.restaurant
    return {
      restaurant: { name: r.name, address: r.address, phone: r.phone, website: r.website, orderUrl: r.orderUrl, timezone: r.timezone },
      user: { name: s.user.name, role: s.user.role },
      now: formatInTimeZone(new Date(), r.timezone),
    }
  }
}

async function call<T>(action: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${import.meta.env.BASE_URL}api/ai/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('Can’t reach Skipli AI. Check your connection and try again.', 'ai_offline')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? 'Skipli AI is busy right now. Please try again in a moment.', 'ai_error')
  return data as T
}

function dedupe(links: NonNullable<ChatMessage['links']>) {
  const seen = new Set<string>()
  return links.filter((l) => !seen.has(l.to) && seen.add(l.to)).slice(0, 3)
}
