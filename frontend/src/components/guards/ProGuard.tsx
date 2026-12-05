import React from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useUserRole } from "@/contexts/UserRoleContext";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect } from "react";
import { GlobalLoading } from "@/components/ui/GlobalLoading";

export const ProGuard = ({ children }: { children: React.ReactNode }) => {
  const { role, isLoading, hasCompletedOnboarding } = useUserRole();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/auth", { replace: true });
    }
  }, [authLoading, user, navigate]);

  if (isLoading || authLoading) {
    return <GlobalLoading isLoading={true} />;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (role !== "pro") {
    return <Navigate to="/pro" replace />;
  }

  if (!hasCompletedOnboarding) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};
