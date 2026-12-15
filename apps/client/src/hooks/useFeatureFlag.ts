import { useState, useEffect } from 'react';
import posthog from 'posthog-js';
import { API_BASE_URL } from '@/utils/api';

export interface FeatureFlagData {
  enabled: boolean;
  behavior: 'hide' | 'maintenance' | 'coming_soon';
  customMessage: string;
  isLoaded: boolean;
}

const STORAGE_KEY = 'zibo_feature_flags_cache_v2';

// Load persisted cache from localStorage so page switches never flash
const loadCachedFlags = (): Record<string, Omit<FeatureFlagData, 'isLoaded'>> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    // Ignore JSON error
  }
  return {
    'design-agent-studio': {
      enabled: false,
      behavior: 'coming_soon',
      customMessage: 'We are putting the final touches on our context-aware AI design agent. Early access is rolling out soon!',
    },
    'ai-benchmark': {
      enabled: true,
      behavior: 'maintenance',
      customMessage: 'AI Benchmark is temporarily under maintenance while we upgrade models. We will be back shortly!',
    },
    'collaborative-boards': {
      enabled: true,
      behavior: 'coming_soon',
      customMessage: 'Collaborative workspaces and live canvas are launching soon!',
    },
  };
};

let cachedFlags: Record<string, Omit<FeatureFlagData, 'isLoaded'>> = loadCachedFlags();
let hasFetchedOnce = false;
let listeners: Array<() => void> = [];

const notifyListeners = () => {
  listeners.forEach((fn) => fn());
};

let isFetching = false;

export const refreshFeatureFlags = async () => {
  if (isFetching) return;
  isFetching = true;
  try {
    const res = await fetch(`${API_BASE_URL}/feature-flags`);
    if (res.ok) {
      const data = await res.json();
      hasFetchedOnce = true;
      if (Array.isArray(data)) {
        let changed = false;
        data.forEach((f: any) => {
          if (f.key) {
            const existing = cachedFlags[f.key];
            const updated = {
              enabled: typeof f.enabled === 'boolean' ? f.enabled : false,
              behavior: f.behavior || 'coming_soon',
              customMessage: f.customMessage || '',
            };
            if (
              !existing ||
              existing.enabled !== updated.enabled ||
              existing.behavior !== updated.behavior ||
              existing.customMessage !== updated.customMessage
            ) {
              cachedFlags[f.key] = updated;
              changed = true;
            }
          }
        });
        if (changed) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedFlags));
          } catch (e) {
            // Ignore storage error
          }
        }
        notifyListeners();
      }
    }
  } catch (err) {
    console.warn('Failed to refresh feature flags from API:', err);
  } finally {
    isFetching = false;
  }
};

// Initial fetch on module load
refreshFeatureFlags();

/**
 * useFeatureFlag Hook
 * 
 * Provides:
 * - enabled: boolean
 * - behavior: 'hide' | 'maintenance' | 'coming_soon'
 * - customMessage: string
 * - isLoaded: boolean (true once cache exists or API returns, so routes can show skeleton instead of real UI)
 */
let sharedPollTimer: ReturnType<typeof setInterval> | null = null;

function ensureSharedPolling() {
  if (sharedPollTimer) return;
  sharedPollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    refreshFeatureFlags();
  }, 30_000);
}

function stopSharedPollingIfIdle() {
  if (listeners.length === 0 && sharedPollTimer) {
    clearInterval(sharedPollTimer);
    sharedPollTimer = null;
  }
}

export function useFeatureFlag(flagKey: string, defaultEnabled = false): FeatureFlagData {
  const hasPosthogKey = !!import.meta.env.VITE_POSTHOG_KEY;
  const posthogVal = hasPosthogKey ? posthog.isFeatureEnabled(flagKey) : undefined;

  const [state, setState] = useState<FeatureFlagData>(() => {
    const cached = cachedFlags[flagKey];
    if (cached) {
      return {
        ...cached,
        enabled: typeof posthogVal === 'boolean' ? posthogVal : cached.enabled,
        isLoaded: true,
      };
    }
    return {
      enabled: typeof posthogVal === 'boolean' ? posthogVal : defaultEnabled,
      behavior: 'coming_soon',
      customMessage: 'This feature is coming soon!',
      isLoaded: hasFetchedOnce,
    };
  });

  useEffect(() => {
    const update = () => {
      const ph = hasPosthogKey ? posthog.isFeatureEnabled(flagKey) : undefined;
      const cached = cachedFlags[flagKey];
      if (cached) {
        setState({
          ...cached,
          enabled: typeof ph === 'boolean' ? ph : cached.enabled,
          isLoaded: true,
        });
      } else {
        setState((prev) => ({ ...prev, isLoaded: hasFetchedOnce }));
      }
    };

    listeners.push(update);
    ensureSharedPolling();

    let unregisterPosthog: (() => void) | undefined;
    if (hasPosthogKey && posthog.onFeatureFlags) {
      unregisterPosthog = posthog.onFeatureFlags(() => {
        update();
      });
    }

    if (!hasFetchedOnce) {
      refreshFeatureFlags().then(update);
    }

    return () => {
      listeners = listeners.filter((l) => l !== update);
      stopSharedPollingIfIdle();
      if (unregisterPosthog) {
        unregisterPosthog();
      }
    };
  }, [flagKey, hasPosthogKey]);

  return state;
}
