import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useNavigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { UserRoleProvider } from "@/contexts/UserRoleContext";
import { GlobalErrorBoundary } from "@/components/guards/GlobalErrorBoundary";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { useEffect, useState, lazy, Suspense } from "react";
import { NavigationGuardProvider, useNavigationGuard } from "./contexts/NavigationGuardContext";
import { useAuth } from "@/contexts/AuthContext";
import { scanStorage } from "@/lib/scanStorage";
import { TabsProvider } from "@/contexts/TabsContext";
import { LifecycleManager } from "@/lib/lifecycleManager";
import { PageLoadingFallback } from "@/components/ui/PageLoadingFallback";

import { Wifi, WifiOff } from "lucide-react";
import NoInternet from "./pages/NoInternet";

// Route-level code splitting: each page becomes its own chunk, fetched on
// first navigation instead of all being bundled into one large initial
// chunk. Behavior is unchanged other than a brief Suspense fallback while a
// not-yet-visited route's chunk downloads.
const Index = lazy(() => import("./pages/Index.tsx"));
const Auth = lazy(() => import("./pages/Auth.tsx"));
const Home = lazy(() => import("./pages/Home.tsx"));
const Scan = lazy(() => import("./pages/Scan.tsx"));
const ScanFood = lazy(() => import("./pages/ScanFood.tsx"));
const ScanMedicine = lazy(() => import("./pages/ScanMedicine.tsx"));
const AnalysisFood = lazy(() => import("./pages/AnalysisFood.tsx"));
const AnalysisMedicine = lazy(() => import("./pages/AnalysisMedicine.tsx"));
const History = lazy(() => import("./pages/History.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const Pro = lazy(() => import("./pages/Pro.tsx"));
const Onboarding = lazy(() => import("./pages/Onboarding.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

const queryClient = new QueryClient();
export { queryClient }; // Export for use in LifecycleManager

/* Android Back Button */
function AndroidBackHandler() {
  const navigate = useNavigate();
  const location = useLocation();
  const { checkGuard } = useNavigationGuard();

  useEffect(() => {
    let listenerHandle: PluginListenerHandle | null = null;
    let cancelled = false;

    const init = async () => {
      const handle = await CapacitorApp.addListener("backButton", async ({ canGoBack }) => {
        const canExit = await checkGuard();
        if (!canExit) return;

        if (canGoBack) {
          const path = location.pathname;
          if (path === "/analysis/food" || path === "/analysis/medicine") {
            navigate("/scan", { replace: true });
          } else if (path === "/onboarding") {
            navigate("/profile", { replace: true });
          } else if (path === "/profile") {
            navigate("/home", { replace: true });
          } else if (path !== "/home") {
            navigate("/home", { replace: true });
          } else {
            CapacitorApp.exitApp();
          }
        } else {
          CapacitorApp.exitApp();
        }
      });
      if (cancelled) {
        await handle.remove();
      } else {
        listenerHandle = handle;
      }
    };

    void init();

    return () => {
      cancelled = true;
      if (listenerHandle) void listenerHandle.remove();
    };
  }, [navigate, checkGuard, location.pathname]);

  return null;
}

/* Network Guard Overlay */
function NetworkGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [isOnline, setIsOnline] = useState(true);
  const isScanRoute = location.pathname === "/scan" || location.pathname.startsWith("/scan/");

  useEffect(() => {
    let listener: PluginListenerHandle | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const updateStatus = async () => {
      try {
        const status = await Network.getStatus();
        setIsOnline(status.connected);
      } catch {
        setIsOnline(true);
      }
    };

    const init = async () => {
      await updateStatus();
      const handle = await Network.addListener("networkStatusChange", (status) => {
        setIsOnline(status.connected);
      });
      if (cancelled) {
        await handle.remove();
        return;
      }
      listener = handle;
      interval = setInterval(updateStatus, 15000);
    };

    init();

    return () => {
      cancelled = true;
      if (listener) void listener.remove();
      if (interval) clearInterval(interval);
    };
  }, []);

  return (
    <div className="relative">
      {children}
      {!isOnline && isScanRoute && (
        <div className="fixed inset-0 z-[100] bg-background/85 backdrop-blur-sm transition-all duration-300 animate-in fade-in">
          <NoInternet />
        </div>
      )}
      <div
        className={`pointer-events-none fixed left-1/2 -translate-x-1/2 transition-all duration-300 ${
          isOnline ? "z-40 opacity-40 scale-95" : "z-[120] opacity-100 scale-100"
        }`}
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
      >
        <div
          className={`w-8 h-8 flex items-center justify-center rounded-full backdrop-blur-sm transition-all duration-300
          ${
            isOnline
              ? "bg-green-500/45 shadow-sm"
              : "bg-red-500/90 animate-pulse shadow-lg shadow-red-500/40"
          }`}
        >
          {isOnline ? <Wifi className="w-4 h-4 text-white" /> : <WifiOff className="w-4 h-4 text-white" />}
        </div>
      </div>
    </div>
  );
}

/* App Content */
function AppContent() {
  const location = useLocation();
  const { user } = useAuth();

  // Keep a single scan stream and hydrate cache once per signed-in user,
  // so Profile/Pro read the same real-time source as History without tab-switch refetches.
  useEffect(() => {
    if (!user?.uid) {
      scanStorage.clearCache();
      return;
    }

    let isMounted = true;
    let stop: (() => void) | null = null;
    const hydrateAndSubscribe = async () => {
      try {
        await scanStorage.getAll(400);
      } catch (error: unknown) {
        if (!isMounted) return;
        console.error("[AppContent] Failed to hydrate scan cache.", error);
      }
      if (!isMounted) return;
      stop = scanStorage.subscribe(
        () => undefined,
        (error) => {
          if (!isMounted) return;
          console.error("[AppContent] Scan stream disconnected.", error);
        },
        400,
      );
    };
    void hydrateAndSubscribe();

    return () => {
      isMounted = false;
      stop?.();
      scanStorage.clearCache();
    };
  }, [user?.uid]);

  return (
    <div className="min-h-screen bg-background">
        <Suspense fallback={<PageLoadingFallback />}>
        <Routes location={location}>
          <Route path="/index.html" element={<Navigate to="/" replace />} />
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/home" element={<Home />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/scan/food" element={<ScanFood />} />
          <Route path="/scan/medicine" element={<ScanMedicine />} />
          <Route path="/pro" element={<Pro />} />
          <Route path="/onboarding" element={<Onboarding />} />

          <Route
            path="/profile"
            element={<Profile />}
          />

          <Route
            path="/analysis/food"
            element={<AnalysisFood />}
          />
          <Route
            path="/analysis/medicine"
            element={<AnalysisMedicine />}
          />

          <Route path="/history" element={<History />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
    </div>
  );
}

/* Main App */
const App = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AuthProvider>
          <ThemeProvider>
            <UserRoleProvider>
              <TabsProvider>
                <NavigationGuardProvider>
                  <AppRoot />
                </NavigationGuardProvider>
              </TabsProvider>
            </UserRoleProvider>
          </ThemeProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function AppRoot() {
  const RouterComponent = Capacitor.isNativePlatform() ? HashRouter : BrowserRouter;

  useEffect(() => {
    void LifecycleManager.init();
  }, []);

  return (
    <GlobalErrorBoundary>
        <RouterComponent>
          <AndroidBackHandler />
          <NetworkGuard>
            <AppContent />
          </NetworkGuard>
        </RouterComponent>
    </GlobalErrorBoundary>
  );
}

export default App;
