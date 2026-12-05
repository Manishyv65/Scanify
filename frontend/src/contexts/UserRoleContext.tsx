import React, { createContext, useContext, useEffect, useCallback, useState } from "react";
import { useAuth } from "./AuthContext";
import {
  backendApi,
  type SubscriptionSnapshot,
  type SubscriptionStatus,
} from "@/lib/backendApi";
import { useSessionStore } from "@/store/sessionStore";

interface UserRoleContextType {
  role: SubscriptionStatus;
  subscription: SubscriptionSnapshot | null;
  hasCompletedOnboarding: boolean;
  refreshRole: () => Promise<void>;
  isLoading: boolean;
}

const UserRoleContext = createContext<UserRoleContextType | undefined>(undefined);

export const UserRoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading, isHydrated: authHydrated } = useAuth();
  const {
    role,
    subscription,
    hasCompletedOnboarding,
    setRole,
    setOnboarding,
    clearSession,
    isHydrated,
  } = useSessionStore();
  const [refreshing, setRefreshing] = useState(false);

  const refreshRole = useCallback(async () => {
    if (!user) {
      clearSession();
      return;
    }

    setRefreshing(true);
    try {
      await backendApi.safeRequest(async () => {
        const [sub, settings] = await Promise.all([
          backendApi.getSubscriptionStatus(),
          backendApi.getUserSettings(),
        ]);

        setRole(sub.status, sub);
        setOnboarding(Boolean(settings.hasCompletedOnboarding));
      });
    } catch (error) {
      console.error("Failed to refresh user role:", error);
    } finally {
      setRefreshing(false);
    }
  }, [clearSession, setOnboarding, setRole, user]);

  useEffect(() => {
    if (!user) {
      if (!authLoading) {
        clearSession();
      }
      return;
    }

    let isMounted = true;
    void refreshRole();

    const stop = backendApi.streamSubscriptionStatus(
      (next) => {
        if (!isMounted) return;
        setRole(next.status, next);
      },
      (err) => console.error("Subscription stream error:", err)
    );

    return () => {
      isMounted = false;
      stop();
    };
  }, [authLoading, clearSession, refreshRole, setRole, user]);

  return (
    <UserRoleContext.Provider
      value={{
        role,
        subscription,
        hasCompletedOnboarding,
        isLoading: !authHydrated || authLoading || (!isHydrated && !user) || refreshing,
        refreshRole,
      }}
    >
      {children}
    </UserRoleContext.Provider>
  );
};

export const useUserRole = () => {
  const context = useContext(UserRoleContext);
  if (context === undefined) {
    throw new Error("useUserRole must be used within a UserRoleProvider");
  }
  return context;
};
