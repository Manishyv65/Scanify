import React, { createContext, useContext, useRef } from "react";

type NavigationGuard = {
  onBackPress: () => Promise<boolean> | boolean;
};

interface NavigationGuardContextType {
  registerGuard: (guard: NavigationGuard) => void;
  unregisterGuard: () => void;
  checkGuard: () => Promise<boolean>;
}

const NavigationGuardContext = createContext<NavigationGuardContextType | null>(null);

export const NavigationGuardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const guardRef = useRef<NavigationGuard | null>(null);

  const registerGuard = (guard: NavigationGuard) => {
    guardRef.current = guard;
  };

  const unregisterGuard = () => {
    guardRef.current = null;
  };

  const checkGuard = async () => {
    if (!guardRef.current) return true;
    return await guardRef.current.onBackPress();
  };

  return (
    <NavigationGuardContext.Provider value={{ registerGuard, unregisterGuard, checkGuard }}>
      {children}
    </NavigationGuardContext.Provider>
  );
};

export const useNavigationGuard = () => {
  const context = useContext(NavigationGuardContext);
  if (!context) {
    throw new Error("useNavigationGuard must be used within a NavigationGuardProvider");
  }
  return context;
};
