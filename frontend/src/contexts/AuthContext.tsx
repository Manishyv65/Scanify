import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  backendApi,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  type AuthUser,
} from "@/lib/backendApi";

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isHydrated: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};

const emitAuthChanged = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("scanify-auth-changed"));
  }
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const readStoredUser = (): AuthUser | null => {
    if (typeof window === "undefined") return null;
    const saved = localStorage.getItem("scanify-user-snapshot");
    if (!saved) return null;
    try {
      return JSON.parse(saved) as AuthUser;
    } catch {
      localStorage.removeItem("scanify-user-snapshot");
      return null;
    }
  };

  const [user, setUser] = useState<AuthUser | null>(() => {
    return readStoredUser();
  });
  const hadInitialSnapshotRef = useRef(user !== null);
  const sessionGenerationRef = useRef(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [loading, setLoading] = useState(() => !hadInitialSnapshotRef.current && Boolean(getAccessToken()));

  const refreshSession = useCallback(async () => {
    const generation = ++sessionGenerationRef.current;
    try {
      const { user: sessionUser } = await backendApi.getSession();
      if (sessionGenerationRef.current !== generation) return;
      setUser(sessionUser);
      if (typeof window !== "undefined") {
        localStorage.setItem("scanify-user-snapshot", JSON.stringify(sessionUser));
      }
    } catch {
      if (sessionGenerationRef.current !== generation) return;
      setUser(null);
      clearAccessToken();
      if (typeof window !== "undefined") {
        localStorage.removeItem("scanify-user-snapshot");
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const hasToken = Boolean(getAccessToken());
      if (!hasToken && !hadInitialSnapshotRef.current) {
        if (active) {
          setLoading(false);
          setIsHydrated(true);
        }
        return;
      }

      await refreshSession();
      if (active) {
        setLoading(false);
        setIsHydrated(true);
      }
    })();

    return () => {
      active = false;
      sessionGenerationRef.current += 1;
    };
  }, [refreshSession]);

  const signInWithEmail = async (email: string, password: string) => {
    sessionGenerationRef.current += 1;
    await backendApi.safeRequest(async () => {
      const { user: sessionUser, accessToken } = await backendApi.login(email, password);
      if (accessToken) setAccessToken(accessToken);
      setUser(sessionUser);
      if (typeof window !== "undefined") {
        localStorage.setItem("scanify-user-snapshot", JSON.stringify(sessionUser));
      }
      emitAuthChanged();
    });
  };

  const signUpWithEmail = async (email: string, password: string, name: string) => {
    sessionGenerationRef.current += 1;
    await backendApi.safeRequest(async () => {
      const { user: sessionUser, accessToken } = await backendApi.signup(email, password, name);
      if (accessToken) setAccessToken(accessToken);
      setUser(sessionUser);
      if (typeof window !== "undefined") {
        localStorage.setItem("scanify-user-snapshot", JSON.stringify(sessionUser));
      }
      emitAuthChanged();
    });
  };

  const signInWithGoogle = async (idToken: string) => {
    sessionGenerationRef.current += 1;
    await backendApi.safeRequest(async () => {
      const { user: sessionUser, accessToken } = await backendApi.googleLogin(idToken);
      if (accessToken) setAccessToken(accessToken);
      setUser(sessionUser);
      if (typeof window !== "undefined") {
        localStorage.setItem("scanify-user-snapshot", JSON.stringify(sessionUser));
      }
      emitAuthChanged();
    });
  };

  const logout = async () => {
    sessionGenerationRef.current += 1;
    try {
      await backendApi.logout();
    } finally {
      clearAccessToken();
    }
    setUser(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("scanify-user-snapshot");
    }
    emitAuthChanged();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isHydrated,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
