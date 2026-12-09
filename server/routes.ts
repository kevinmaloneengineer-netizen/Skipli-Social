/**
 * Every server route, as plain Request → Response. Used by the dev server
 * (server/vitePlugin.ts) and by the production server on Heroku (server/main.ts).
 */
import { handleAi } from './ai/http'
import { handleApi } from './api'
import { handleGoogleAuth } from './google/oauth'
import { handlePublishDue } from './jobs/publishDue'

export async function route(pathname: string, request: Request): Promise<Response | null> {
  let m: RegExpMatchArray | null
  if ((m = pathname.match(/^\/api\/ai\/([\w-]+)$/))) return handleAi(m[1], request)
  if ((m = pathname.match(/^\/api\/auth\/google\/([\w-]+)$/))) return handleGoogleAuth(m[1], request)
  if (pathname === '/api/cron/publish-due') return handlePublishDue(request)
  if ((m = pathname.match(/^\/api\/(rpc|media\/upload|access\/[\w-]+|login\/[\w-]+)$/))) return handleApi(m[1], request)
  if (pathname.startsWith('/api/')) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } })
  return null
}
