/**
 * Plain Request → Response handler for /api/ai/*, so the same code runs in the
 * Vite dev server (server/ai/vitePlugin.ts) and as Vercel functions (api/ai/*).
 */
import { captions, chat } from './handlers'
import { AiUnavailableError } from './providers'

const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

export async function handleAi(action: string, request: Request): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'Use POST.' })
  let body: any
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'Invalid JSON body.' })
  }
  try {
    if (action === 'captions') return json(200, await captions(body))
    if (action === 'chat') return json(200, await chat(body))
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
