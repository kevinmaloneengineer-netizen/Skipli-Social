import type { Plugin } from 'vite'

/**
 * Serves /api/* inside `vite` (dev). Routes load through Vite's SSR loader so server
 * code can use the app's modules (path aliases, import.meta.env) and reloads on save.
 * Production runs the same routes from server/main.ts (`npm start`).
 */
export function apiRoutes(): Plugin {
  return {
    name: 'skipli-api-routes',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { route } = (await server.ssrLoadModule('/server/routes.ts')) as typeof import('./routes')
          const { toRequest, sendResponse } = (await server.ssrLoadModule('/server/node.ts')) as typeof import('./node')
          const response = await route(new URL(req.url, 'http://x').pathname, await toRequest(req))
          if (!response) return next()
          await sendResponse(response, res)
        } catch (e) {
          server.ssrFixStacktrace(e as Error)
          console.error('[api]', e)
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'Server error' }))
        }
      })
    },
  }
}
