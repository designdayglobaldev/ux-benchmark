import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { authFetch } from '@/utils/api';
import { OnboardingModal } from '@/components/OnboardingModal';

interface OnboardingContextType {
  openOnboarding: () => void;
  closeOnboarding: () => void;
  isOnboardingOpen: boolean;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(undefined);

export function OnboardingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const isAuthPage = () => {
      const path = window.location.pathname.toLowerCase();
      const authPaths = ['/login', '/signup', '/register', '/auth', '/forgot-password', '/reset-password'];
      return authPaths.some((p) => path.startsWith(p));
    };

    // If on auth page or not logged in, ensure modal is closed
    if (isAuthPage() || !user) {
      setIsOpen(false);
      return;
    }

    // Check if user has completed onboarding in PostgreSQL
    const checkStatus = async () => {
      try {
        const res = await authFetch('/onboarding/status');
        if (!res.ok) throw new Error('Failed to check onboarding status');
        const json = await res.json();

        // If user is not onboarded in database, open modal
        if (!isCancelled && json.success && !json.data?.isOnboarded) {
          timer = setTimeout(() => {
            if (!isCancelled && !isAuthPage()) {
              setIsOpen(true);
            }
          }, 600);
        }
      } catch {
        // Fallback to local check if offline
        const localStatus = localStorage.getItem(`zibo_onboarding_${user.id}`);
        if (!isCancelled && !localStatus && !isAuthPage()) {
          setIsOpen(true);
        }
      }
    };

    checkStatus();

    return () => {
      isCancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user]);

  const openOnboarding = useCallback(() => setIsOpen(true), []);
  const closeOnboarding = useCallback(() => setIsOpen(false), []);
  const value = useMemo(
    () => ({ openOnboarding, closeOnboarding, isOnboardingOpen: isOpen }),
    [openOnboarding, closeOnboarding, isOpen]
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
      <OnboardingModal
        isOpen={isOpen}
        onClose={closeOnboarding}
        onComplete={closeOnboarding}
      />
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
}

