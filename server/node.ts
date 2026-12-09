/** Node http ⇄ web Request/Response. */
import type { IncomingMessage, ServerResponse } from 'node:http'

const MAX_BODY = 40 * 1024 * 1024

export async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > MAX_BODY) throw new Error('Body too large')
    chunks.push(c as Buffer)
  }
  const headers = new Headers()
  for (const k of ['content-type', 'cookie', 'x-forwarded-proto', 'authorization']) if (req.headers[k]) headers.set(k, String(req.headers[k]))
  const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0]
  return new Request(`${proto}://${req.headers.host ?? 'localhost'}${req.url}`, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  })
}

export async function sendResponse(response: Response, res: ServerResponse) {
  res.statusCode = response.status
  response.headers.forEach((v, k) => res.setHeader(k, v))
  res.end(Buffer.from(await response.arrayBuffer()))
}
