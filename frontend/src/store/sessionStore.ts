import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Capacitor } from '@capacitor/core';
import { AuthUser, SubscriptionStatus, SubscriptionSnapshot } from '@/lib/backendApi';

interface SessionState {
  user: AuthUser | null;
  role: SubscriptionStatus;
  subscription: SubscriptionSnapshot | null;
  hasCompletedOnboarding: boolean;
  isHydrated: boolean;

  // Actions
  setSession: (user: AuthUser | null, role: SubscriptionStatus, sub: SubscriptionSnapshot | null, onboarding: boolean) => void;
  setRole: (role: SubscriptionStatus, sub: SubscriptionSnapshot | null) => void;
  setOnboarding: (completed: boolean) => void;
  setHydrated: (hydrated: boolean) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
        user: null,
        role: 'free',
        subscription: null,
        hasCompletedOnboarding: false,
        isHydrated: true,

      setSession: (user, role, sub, onboarding) => set({
        user,
        role,
        subscription: sub,
        hasCompletedOnboarding: onboarding,
        isHydrated: true
      }),

      setRole: (role, sub) => set({ role, subscription: sub }),

      setOnboarding: (completed) => set({ hasCompletedOnboarding: completed }),

      setHydrated: (hydrated) => set({ isHydrated: hydrated }),

      clearSession: () => set({
        user: null,
        role: 'free',
        subscription: null,
        hasCompletedOnboarding: false,
        isHydrated: true,
      }),
    }),
    {
      name: 'scanify-session-storage',
      storage: createJSONStorage(() => {
        if (Capacitor.isNativePlatform()) {
          // In a real production app, we would use a Capacitor-specific storage plugin here
          // but for the architecture, we use localStorage as the base
          return localStorage;
        }
        return localStorage;
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
