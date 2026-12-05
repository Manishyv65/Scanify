import React, { createContext, useContext, useState, useCallback } from "react";

interface TabState {
  isVisible: boolean;
}

interface TabsContextType {
  tabStates: Record<string, TabState>;
  setTabVisible: (path: string, visible: boolean) => void;
}

const TabsContext = createContext<TabsContextType | null>(null);

export const TabsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tabStates, setTabStates] = useState<Record<string, TabState>>({});

  const setTabVisible = useCallback((path: string, visible: boolean) => {
    setTabStates(prev => ({
      ...prev,
      [path]: { isVisible: visible }
    }));
  }, []);

  return (
    <TabsContext.Provider value={{ tabStates, setTabVisible }}>
      {children}
    </TabsContext.Provider>
  );
};

export const useTabState = (path: string) => {
  const context = useContext(TabsContext);
  if (!context) throw new Error("useTabState must be used within TabsProvider");

  return {
    isVisible: context.tabStates[path]?.isVisible ?? false,
    setVisible: (visible: boolean) => context.setTabVisible(path, visible)
  };
};
