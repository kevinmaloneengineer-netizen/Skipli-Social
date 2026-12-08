/**
 * Production server (Heroku: `npm start`). Serves the built app from dist/ and the
 * /api routes. Settings come from config vars (see .env.example / DEPLOY.md).
 */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { sendResponse, toRequest } from './node'
import { route } from './routes'

const DIST = join(process.cwd(), 'dist')
const PORT = Number(process.env.PORT) || 3300
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
}

async function serveFile(pathname: string, res: import('node:http').ServerResponse): Promise<boolean> {
  const file = normalize(join(DIST, decodeURIComponent(pathname)))
  if (!file.startsWith(DIST)) return false
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return false
  res.setHeader('content-type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
  // Hashed build files never change; everything else revalidates.
  res.setHeader('cache-control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  createReadStream(file).pipe(res)
  return true
}

createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url ?? '/', 'http://x').pathname
    if (pathname.startsWith('/api/')) {
      const response = await route(pathname, await toRequest(req))
      if (response) return void (await sendResponse(response, res))
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (await serveFile(pathname, res)) return
      // Single-page app: every other page is index.html.
      if (await serveFile('/index.html', res)) return
    }
    res.statusCode = 404
    res.end('Not found')
  } catch (e) {
    console.error('[server]', e)
    if (!res.headersSent) {
      res.statusCode = 500
      res.end('Server error')
    }
  }
}).listen(PORT, () => console.log(`[server] Skipli Social on :${PORT}`))
