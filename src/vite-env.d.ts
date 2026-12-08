/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BASE_PATH?: string
  readonly VITE_API_MODE?: 'mock' | 'http'
  /** "live" = real AI through /api/ai/* (needs GEMINI_API_KEY or GROQ_API_KEY); default "mock". */
  readonly VITE_AI_MODE?: 'mock' | 'live'
  readonly VITE_GOOGLE_MODE?: 'mock' | 'live'
}
