import axios from 'axios'
import { supabase } from './supabase'

let installed = false

function isApiRequestUrl(url: string): boolean {
  if (!url) return false
  if (url.startsWith('/api/')) return true

  const envApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000')
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '')

  try {
    const parsed = new URL(url, window.location.origin)
    const isSameOriginApi =
      parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')
    const isConfiguredApi =
      parsed.origin === new URL(envApiUrl).origin && parsed.pathname.startsWith('/api/')
    return isSameOriginApi || isConfiguredApi
  } catch {
    return false
  }
}

async function getAccessToken(): Promise<string | null> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    return session?.access_token ?? null
  } catch {
    return null
  }
}

/**
 * Automatically injects the Supabase JWT Bearer token into every admin fetch/axios
 * request targeting our backend API (/api/*), without touching third-party URLs.
 */
export function installAdminAuthFetch(): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  const originalFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url

    if (isApiRequestUrl(url)) {
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined)
      )
      if (!headers.has('Authorization')) {
        const token = await getAccessToken()
        if (token) {
          headers.set('Authorization', `Bearer ${token}`)
        }
      }
      return originalFetch(input, { ...init, headers })
    }

    return originalFetch(input, init)
  }

  axios.interceptors.request.use(async (config) => {
    const targetUrl = config.baseURL
      ? `${config.baseURL.replace(/\/+$/, '')}/${(config.url || '').replace(/^\/+/, '')}`
      : config.url || ''
    if (isApiRequestUrl(targetUrl) && !config.headers?.Authorization) {
      const token = await getAccessToken()
      if (token) {
        config.headers = config.headers ?? ({} as typeof config.headers)
        config.headers.Authorization = `Bearer ${token}`
      }
    }
    return config
  })
}
