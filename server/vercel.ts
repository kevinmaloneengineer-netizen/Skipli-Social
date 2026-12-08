/**
 * Vercel entry: every /api/* request is rewritten to the one function api/index.js
 * (see vercel.json) with the original path in ?__path=…, and handled here by the same
 * routes as the dev server and Heroku.
 */
import { route } from './routes'

export async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const path = url.searchParams.get('__path')
  if (path !== null) {
    url.searchParams.delete('__path')
    url.pathname = `/api/${path}`
  }
  const forwarded = path === null ? request : new Request(url, request)
  return (await route(url.pathname, forwarded)) ?? new Response('Not found', { status: 404 })
}
