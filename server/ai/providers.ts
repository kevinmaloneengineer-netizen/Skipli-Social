/**
 * Talks to the AI providers. Gemini first; if it fails (busy, rate-limited,
 * slow, down) the same request goes to Groq. After a capacity error Gemini is
 * skipped for a short cooldown so users don't wait on it every time.
 *
 * Keys come from the server environment (.env.local locally, the host's
 * settings in production): GEMINI_API_KEY, GROQ_API_KEY. Never VITE_*.
 */
import type { AiMessage, AiProvider, AiToolCall, AgentToolName, JsonSchema } from '../../src/api/ai-protocol'

export interface CompletionRequest {
  system: string
  messages: AiMessage[]
  tools?: readonly { name: string; description: string; parameters: JsonSchema }[]
  /** Ask for a JSON object reply. */
  json?: boolean
  /** Short label for the server log. */
  label: string
}

export interface Completion {
  text: string
  toolCalls: AiToolCall[]
  provider: AiProvider
}

export class AiUnavailableError extends Error {}

const env = (k: string) => process.env[k]?.trim() || undefined

const TIMEOUT_MS = 12_000
const COOLDOWN_MS = 2 * 60_000
const cooldownUntil: Partial<Record<AiProvider, number>> = {}

class ProviderError extends Error {
  constructor(
    message: string,
    /** Busy / rate limited / down / timed out: worth trying again later. */
    readonly capacity: boolean,
  ) {
    super(message)
  }
}

export async function complete(req: CompletionRequest): Promise<Completion> {
  const providers: { id: AiProvider; key: string | undefined; run: (r: CompletionRequest, key: string) => Promise<Omit<Completion, 'provider'>> }[] = [
    { id: 'gemini', key: env('GEMINI_API_KEY'), run: gemini },
    { id: 'groq', key: env('GROQ_API_KEY'), run: groq },
  ]
  const usable = providers.filter((p) => p.key)
  if (!usable.length) throw new AiUnavailableError('AI is not set up: add GEMINI_API_KEY or GROQ_API_KEY to .env.local and restart the server.')

  // Providers in cooldown go last instead of being dropped, so there is always something to try.
  const now = Date.now()
  const ordered = [...usable.filter((p) => !(cooldownUntil[p.id]! > now)), ...usable.filter((p) => cooldownUntil[p.id]! > now)]

  const failures: string[] = []
  for (const p of ordered) {
    const started = Date.now()
    try {
      const out = await p.run(req, p.key!)
      console.log(`[ai] ${req.label} → ${p.id} ok in ${Date.now() - started}ms${failures.length ? ` (after: ${failures.join('; ')})` : ''}`)
      return { ...out, provider: p.id }
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError(e instanceof Error ? e.message : String(e), true)
      if (err.capacity) cooldownUntil[p.id] = Date.now() + COOLDOWN_MS
      failures.push(`${p.id}: ${err.message}`)
      console.warn(`[ai] ${req.label} → ${p.id} failed in ${Date.now() - started}ms: ${err.message}`)
    }
  }
  throw new AiUnavailableError(`All AI providers failed. ${failures.join(' | ')}`)
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  let res: Response
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch (e) {
    const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    throw new ProviderError(timeout ? `timed out after ${TIMEOUT_MS / 1000}s` : `network error (${e instanceof Error ? e.message : e})`, true)
  }
  const text = await res.text()
  if (!res.ok) {
    let msg = text.slice(0, 200)
    try {
      msg = JSON.parse(text).error?.message ?? msg
    } catch {
      /* keep raw text */
    }
    throw new ProviderError(`${res.status} ${msg}`, res.status === 429 || res.status >= 500)
  }
  return JSON.parse(text)
}

let callSeq = 0
const newCallId = () => `call_${Date.now().toString(36)}_${(callSeq++).toString(36)}`

// ── Gemini ────────────────────────────────────────────────────────────────

/** Gemini 3 needs a signature on earlier function calls; this documented value is for calls made by another model. */
const FOREIGN_SIGNATURE = 'skip_thought_signature_validator'

async function gemini(req: CompletionRequest, key: string) {
  const model = env('GEMINI_MODEL') ?? 'gemini-flash-latest'
  const contents: any[] = []
  for (const m of req.messages) {
    if (m.role === 'user') contents.push({ role: 'user', parts: [{ text: m.text }] })
    else if (m.role === 'assistant') {
      const parts: any[] = []
      if (m.text) parts.push({ text: m.text })
      for (const c of m.toolCalls ?? []) parts.push({ functionCall: { name: c.name, args: c.args }, thoughtSignature: c.signature ?? FOREIGN_SIGNATURE })
      if (parts.length) contents.push({ role: 'model', parts })
    } else {
      const part = { functionResponse: { name: m.name, response: { result: m.result } } }
      const last = contents.at(-1)
      // All results for one turn go back together, in one user message.
      if (last?.role === 'user' && last.parts.every((x: any) => x.functionResponse)) last.parts.push(part)
      else contents.push({ role: 'user', parts: [part] })
    }
  }
  const body: any = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents,
    generationConfig: req.json ? { responseMimeType: 'application/json' } : {},
  }
  if (req.tools?.length) {
    body.tools = [
      {
        functionDeclarations: req.tools.map((t) => ({
          name: t.name,
          description: t.description,
          ...(Object.keys(t.parameters.properties ?? {}).length ? { parameters: t.parameters } : {}),
        })),
      },
    ]
  }
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { 'x-goog-api-key': key }, body)
  const cand = data.candidates?.[0]
  if (!cand?.content?.parts) throw new ProviderError(`no answer (${cand?.finishReason ?? data.promptFeedback?.blockReason ?? 'empty'})`, false)
  let text = ''
  const toolCalls: AiToolCall[] = []
  for (const p of cand.content.parts) {
    if (p.thought) continue
    if (typeof p.text === 'string') text += p.text
    if (p.functionCall) toolCalls.push({ id: p.functionCall.id ?? newCallId(), name: p.functionCall.name as AgentToolName, args: p.functionCall.args ?? {}, signature: p.thoughtSignature })
  }
  return { text: text.trim(), toolCalls }
}

// ── Groq (OpenAI-compatible) ──────────────────────────────────────────────

async function groq(req: CompletionRequest, key: string) {
  const model = env('GROQ_MODEL') ?? 'openai/gpt-oss-120b'
  const messages: any[] = [{ role: 'system', content: req.system }]
  for (const m of req.messages) {
    if (m.role === 'user') messages.push({ role: 'user', content: m.text })
    else if (m.role === 'assistant')
      messages.push({
        role: 'assistant',
        content: m.text || null,
        ...(m.toolCalls?.length ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}),
      })
    else messages.push({ role: 'tool', tool_call_id: m.callId, content: JSON.stringify(m.result) })
  }
  const body: any = { model, messages }
  if (req.tools?.length) body.tools = req.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }))
  if (req.json) body.response_format = { type: 'json_object' }
  const url = 'https://api.groq.com/openai/v1/chat/completions'
  const headers = { authorization: `Bearer ${key}` }
  let data: any
  try {
    data = await post(url, headers, body)
  } catch (e) {
    // Groq's strict JSON mode sometimes rejects a good answer; ask again without it (the prompt still asks for JSON).
    if (!(req.json && e instanceof ProviderError && /generate JSON/i.test(e.message))) throw e
    delete body.response_format
    data = await post(url, headers, body)
  }
  const msg = data.choices?.[0]?.message
  if (!msg) throw new ProviderError('no answer', false)
  const toolCalls: AiToolCall[] = (msg.tool_calls ?? []).map((c: any) => {
    let args: Record<string, unknown> = {}
    try {
      args = JSON.parse(c.function.arguments || '{}')
    } catch {
      /* the agent loop reports bad arguments back to the model */
    }
    return { id: c.id ?? newCallId(), name: c.function.name, args }
  })
  return { text: (msg.content ?? '').trim(), toolCalls }
}
