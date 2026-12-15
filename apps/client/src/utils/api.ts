import axios from 'axios';
import { supabase } from '@/lib/supabase';

function resolveApiBaseUrl(): string {
  let base = import.meta.env.PROD
    ? '/api/v1'
    : (import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1');
  base = base.replace(/\/+$/, '');
  if (!base.endsWith('/api/v1')) {
    base = `${base}/api/v1`;
  }
  return base;
}

export const API_BASE_URL = resolveApiBaseUrl();

export const API_ORIGIN = import.meta.env.PROD
  ? window.location.origin
  : API_BASE_URL.replace(/\/api\/v1$/, '');

export async function getAuthAccessToken(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  } catch (err) {
    console.warn('[API Auth] Error retrieving session:', err);
    return null;
  }
}

export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAuthAccessToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE_URL}${normalizedPath}`;
  return fetch(url, { ...init, headers });
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically inject Supabase JWT Bearer token into all outgoing API requests
api.interceptors.request.use(async (config) => {
  const token = await getAuthAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Normalize API errors without breaking existing axios error consumers
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error)) {
      const serverMessage =
        (error.response?.data as { message?: string; error?: string } | undefined)?.message ||
        (error.response?.data as { message?: string; error?: string } | undefined)?.error;
      if (serverMessage && typeof serverMessage === 'string') {
        error.message = serverMessage;
      }
    }
    return Promise.reject(error);
  }
);

export default api;

