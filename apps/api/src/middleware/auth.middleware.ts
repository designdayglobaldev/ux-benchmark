import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { prisma } from '../db/prisma';

export interface AuthenticatedUser {
  id: string;
  email?: string;
  role?: string;
}

interface CachedTokenEntry {
  user: AuthenticatedUser;
  expiresAt: number;
}

const TOKEN_CACHE_TTL_MS = 60_000; // 60 seconds
const TOKEN_CACHE_MAX_SIZE = 2000;
const tokenCache = new Map<string, CachedTokenEntry>();

let supabaseAuthClient: SupabaseClient | null = null;

function getSupabaseAuthClient(): SupabaseClient | null {
  if (supabaseAuthClient) return supabaseAuthClient;
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  supabaseAuthClient = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return supabaseAuthClient;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function decodeExpMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Cryptographically verifies a Supabase JWT via Supabase Auth (signature, exp, revocation)
 * with a short bounded TTL cache to avoid per-request Auth latency.
 */
export async function verifySupabaseToken(token: string): Promise<AuthenticatedUser | null> {
  if (!token || token.split('.').length !== 3) return null;

  const expMs = decodeExpMs(token);
  const now = Date.now();
  if (expMs !== null && expMs <= now) {
    return null;
  }

  const cacheKey = hashToken(token);
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }
  if (cached) {
    tokenCache.delete(cacheKey);
  }

  const client = getSupabaseAuthClient();
  if (!client) {
    console.error('[Auth] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY; cannot verify JWT.');
    return null;
  }

  try {
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user?.id) {
      return null;
    }

    const verifiedUser: AuthenticatedUser = {
      id: data.user.id,
      email: data.user.email,
      role: (data.user.app_metadata?.role as string | undefined) || data.user.role,
    };

    if (tokenCache.size >= TOKEN_CACHE_MAX_SIZE) {
      const oldestKey = tokenCache.keys().next().value;
      if (oldestKey) tokenCache.delete(oldestKey);
    }

    const ttlExpiry = now + TOKEN_CACHE_TTL_MS;
    tokenCache.set(cacheKey, {
      user: verifiedUser,
      expiresAt: expMs !== null ? Math.min(ttlExpiry, expMs) : ttlExpiry,
    });

    return verifiedUser;
  } catch (err) {
    console.warn('[Auth] Token verification failed:', err);
    return null;
  }
}

/**
 * Global non-blocking authentication middleware.
 * Populates req.user only when a cryptographically valid Supabase Bearer JWT is provided.
 */
export async function authenticateUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const verified = await verifySupabaseToken(token);
        if (verified) {
          (req as any).user = verified;
        }
      }
      // Never fall back to spoofable headers when a Bearer header was supplied
      return next();
    }

    // Explicit opt-in dev-only fallback (never active in production)
    if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_USER_HEADER === 'true') {
      const headerUserId = req.headers['x-user-id'] as string | undefined;
      if (headerUserId) {
        (req as any).user = { id: headerUserId };
      }
    }
  } catch (err) {
    console.warn('[Auth] authenticateUser error:', err);
  }
  return next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!(req as any).user?.id) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'You must be signed in to perform this action',
    });
  }
  return next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.id as string | undefined;
    if (!userId) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    const user = await prisma.clientUser.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role !== 'ADMIN') {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Admin access required',
      });
    }

    return next();
  } catch (err) {
    console.error('[Auth] requireAdmin error:', err);
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Authorization check failed' });
  }
}
