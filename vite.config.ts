import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { apiRoutes } from './server/vitePlugin'

/** Server-only settings the dev server's /api routes read from .env.local (never sent to the browser). */
const SERVER_ENV = [
  'GEMINI_API_KEY', 'GROQ_API_KEY', 'GEMINI_MODEL', 'GROQ_MODEL',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI',
  'FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_STORAGE_BUCKET', 'SESSION_SECRET', 'CRON_SECRET', 'FIREBASE_WEB_API_KEY',
]

// VITE_BASE_PATH lets the app be served under a sub-path (e.g. /social/)
// once it lives inside the shared Skipli dashboard.
export default defineConfig(({ mode, isSsrBuild }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of SERVER_ENV) if (env[key]) process.env[key] ??= env[key]
  const raw = env.VITE_BASE_PATH || '/'
  const base = raw.endsWith('/') ? raw : `${raw}/`
  return {
    base,
    plugins: [react(), tailwindcss(), apiRoutes()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 3300 },
    preview: { port: 3300 },
    // `vite build --ssr`: the Node server for Heroku (server/main.ts), the Vercel function (server/vercel.ts) and the bootstrap script.
    build: isSsrBuild
      ? { outDir: 'dist-server', emptyOutDir: true, copyPublicDir: false, rollupOptions: { input: { main: 'server/main.ts', bootstrap: 'server/bootstrap.ts', vercel: 'server/vercel.ts', publishDue: 'server/jobs/publishDueCli.ts' } } }
      : undefined,
  }
})
