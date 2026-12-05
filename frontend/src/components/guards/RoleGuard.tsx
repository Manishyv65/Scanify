import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useUserRole } from "@/contexts/UserRoleContext";
import { SubscriptionStatus } from "@/lib/backendApi";
import { GlobalLoading } from "@/components/ui/GlobalLoading";

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: SubscriptionStatus[];
  redirectTo: string;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ children, allowedRoles, redirectTo }) => {
  const { role, isLoading, hasCompletedOnboarding } = useUserRole();
  const location = useLocation();

  // 0. Handle Loading State to prevent flicker
  if (isLoading) {
    return <GlobalLoading isLoading={true} />;
  }

  // 1. Handle Onboarding Redirect for Pro users
  if (role === "pro" && !hasCompletedOnboarding && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  // 2. Role-based redirection
  if (!allowedRoles.includes(role)) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
};
