import { useUserRole } from "@/contexts/UserRoleContext";

export const useUserPermissions = () => {
  const { role, subscription } = useUserRole();

  const isPro = role === "pro";
  const isFree = role === "free";
  const isExpired = role === "expired";

  return {
    isPro,
    isFree,
    isExpired,
    role,
    subscription,
    canAccessProFeatures: isPro,
  };
};
