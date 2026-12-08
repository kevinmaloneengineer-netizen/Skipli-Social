// Vercel function for every /api/* route (vercel.json rewrites them here).
// The server code is bundled into dist-server/ by `npm run build` (vite build --ssr).
import { handle } from '../dist-server/vercel.js'

export const GET = handle
export const POST = handle
