import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// VITE_BASE_PATH lets the app be served under a sub-path (e.g. /social/)
// once it lives inside the shared Skipli dashboard.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const raw = env.VITE_BASE_PATH || '/'
  const base = raw.endsWith('/') ? raw : `${raw}/`
  return {
    base,
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 3300 },
    preview: { port: 3300 },
  }
})
