import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { backendApi } from "@/lib/backendApi";
import { useAuth } from "@/contexts/AuthContext";

type Theme = "dark" | "light";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("scanify-theme") === "light" ? "light" : "dark";
    }
    return "dark";
  });
  const allowThemeSyncRef = useRef(false);
  const syncedThemeRef = useRef<Theme>("dark");
  const currentThemeRef = useRef(theme);

  useEffect(() => {
    currentThemeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") {
      root.classList.add("light");
    } else {
      root.classList.remove("light");
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("scanify-theme", theme);
    }
  }, [theme]);

  useEffect(() => {
    if (!user?.uid) {
      allowThemeSyncRef.current = false;
      syncedThemeRef.current = currentThemeRef.current;
      return;
    }

    let active = true;
    void (async () => {
      allowThemeSyncRef.current = false;
      try {
        const settings = await backendApi.getUserSettings();
        if (!active) return;
        const resolvedTheme = settings.theme === "light" ? "light" : "dark";
        syncedThemeRef.current = resolvedTheme;
        setThemeState(resolvedTheme);
      } catch {
        if (!active) return;
        syncedThemeRef.current = currentThemeRef.current;
      } finally {
        if (active) {
          allowThemeSyncRef.current = true;
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!allowThemeSyncRef.current || !user?.uid) {
      return;
    }

    if (theme === syncedThemeRef.current) {
      return;
    }

    syncedThemeRef.current = theme;
    void backendApi.updateUserSettings({ theme }).catch((error: unknown) => {
      console.error("[ThemeContext] Failed to sync theme preference.", error);
    });
  }, [theme, user?.uid]);

  const toggleTheme = useCallback(() => setThemeState((t) => (t === "dark" ? "light" : "dark")), []);
  const setTheme = useCallback((t: Theme) => setThemeState(t), []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
