/**
 * Plain Request → Response handler for /api/ai/*, so the same code runs in the
 * Vite dev server (server/ai/vitePlugin.ts) and as Vercel functions (api/ai/*).
 */
import { captions, chat, plan, replies } from './handlers'
import { AiUnavailableError } from './providers'
import { AiGuardError, clampBody, guardAi } from './guard'

const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

export async function handleAi(action: string, request: Request): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' })
  if (!['captions', 'chat', 'plan', 'replies'].includes(action)) return json(404, { error: 'Unknown AI action.' })
  try {
    await guardAi(request)
  } catch (e) {
    if (e instanceof AiGuardError) return json(e.status, { error: e.message })
    throw e
  }
  let body: any
  try {
    const text = await request.text()
    if (text.length > 400_000) return json(413, { error: 'That’s too much to send at once.' })
    body = clampBody(JSON.parse(text))
  } catch {
    return json(400, { error: 'Invalid JSON body.' })
  }
  try {
    if (action === 'captions') return json(200, await captions(body))
    if (action === 'chat') return json(200, await chat(body))
    if (action === 'plan') return json(200, await plan(body))
    if (action === 'replies') return json(200, await replies(body))
    return json(404, { error: 'Unknown AI action.' })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error(`[ai] ${action} error: ${message}`)
    // Don't leak provider details to the browser; the server log has them.
    return json(e instanceof AiUnavailableError ? 503 : 502, {
      error: e instanceof AiUnavailableError && message.startsWith('AI is not set up') ? message : 'Skipli AI is busy right now. Please try again in a moment.',
    })
  }
}
