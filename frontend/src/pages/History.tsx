import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Search, Camera, Pill, ChevronRight, Clock, ScanLine } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { scanStorage, type ScanRecord } from "@/lib/scanStorage";
import { toast } from "sonner";
import BottomNav from "@/components/BottomNav";

const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const } },
};

const History = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [scans, setScans] = useState<ScanRecord[]>(() => scanStorage.getCached(120));
  const [hydrated, setHydrated] = useState(() => scanStorage.getCached(120).length > 0);
  const [filter, setFilter] = useState<"all" | "food" | "medicine">("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  useEffect(() => {
    if (!user) return;

    let isActive = true;
    const syncFromCache = () => {
      if (!isActive) return;
      setScans(scanStorage.getCached(120));
      setHydrated(true);
    };

    syncFromCache();
    const stopLocal = scanStorage.subscribeLocal(syncFromCache);

    if (scanStorage.getCached(1).length === 0) {
      void scanStorage.getAll(120).catch((error: unknown) => {
        if (!isActive) return;
        const message = error instanceof Error ? error.message : "Failed to load history.";
        toast.error(message, { duration: 1800 });
      });
    }

    return () => {
      isActive = false;
      stopLocal();
    };
  }, [user]);

  const filtered = useMemo(() => {
    let result = filter === "all" ? scans : scans.filter((s) => s.type === filter);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q));
    }
    return result;
  }, [scans, filter, search]);

  const openCachedAnalysis = (scan: ScanRecord) => {
    if (scan.type === "food") {
      navigate("/analysis/food", {
        state: { record: scan, fromHistory: true },
      });
      return;
    }

    navigate("/analysis/medicine", {
      state: { record: scan, fromHistory: true },
    });
  };

  // Fix: previously this guard ignored `loading` and redirected to /auth
  // immediately whenever `user` was null — including during the initial
  // auth-restoration window (loading === true, user === null). That caused
  // a premature "flash" redirect to /auth followed by a bounce back once
  // the real session resolved, which also tore down and re-initialized the
  // scanStorage sync effect below. Now it waits for loading to settle,
  // matching the logic already used in the useEffect above.
  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const stats = {
    total: scans.length,
    food: scans.filter((s) => s.type === "food").length,
    medicine: scans.filter((s) => s.type === "medicine").length,
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />

      <motion.header
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.12 }}
        className="sticky top-0 z-50 bg-card/90 backdrop-blur-xl border-b border-border/50 safe-x"
      >
        <div className="px-4 py-3 flex items-center justify-between">
          <h1 className="font-display font-bold text-lg text-foreground">Scan History</h1>
        </div>
      </motion.header>

      <main className="flex-1 overflow-y-auto pb-24 safe-x">
        <motion.div {...fadeUp} className="px-4 mt-4 grid grid-cols-3 gap-2">
          {!hydrated
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="bg-card/60 border border-border/40 rounded-2xl p-3.5 text-center backdrop-blur-sm animate-pulse">
                  <div className="w-4 h-4 mx-auto rounded bg-muted/40 mb-1" />
                  <div className="h-6 bg-muted/40 rounded w-10 mx-auto mb-1" />
                  <div className="h-2.5 bg-muted/30 rounded w-12 mx-auto" />
                </div>
              ))
            : [
                { label: "Total", value: stats.total, icon: <Clock className="w-4 h-4" />, color: "text-primary" },
                { label: "Food", value: stats.food, icon: <Camera className="w-4 h-4" />, color: "text-green-400" },
                { label: "Medicine", value: stats.medicine, icon: <Pill className="w-4 h-4" />, color: "text-secondary" },
              ].map((s) => (
                <div key={s.label} className="bg-card/60 border border-border/40 rounded-2xl p-3.5 text-center backdrop-blur-sm">
                  <div className={`flex justify-center mb-1 ${s.color}`}>{s.icon}</div>
                  <p className="font-display font-bold text-xl text-foreground">{s.value}</p>
                  <p className="text-[10px] text-muted-foreground font-medium">{s.label}</p>
                </div>
              ))}
        </motion.div>

        <motion.div {...fadeUp} className="px-4 mt-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search scans..."
              className="w-full pl-10 pr-4 py-3 bg-card/60 border border-border/40 rounded-2xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 backdrop-blur-sm transition-all"
            />
          </div>
        </motion.div>

        <motion.div {...fadeUp} className="px-4 mt-3 flex gap-2">
          {(["all", "food", "medicine"] as const).map((f) => (
            <motion.button
              key={f}
              whileTap={{ scale: 0.92 }}
              onClick={() => setFilter(f)}
              className={`px-4 py-2.5 rounded-full text-xs font-bold capitalize transition-all ${
                filter === f
                  ? "gradient-primary text-primary-foreground glow-primary shadow-lg"
                  : "bg-card/60 text-muted-foreground border border-border/40"
              }`}
            >
              {f === "all" ? "All" : f === "food" ? "🍽 Food" : "💊 Medicine"}
            </motion.button>
          ))}
        </motion.div>

        <div className="px-4 mt-4 space-y-2">
          {!hydrated ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="w-full p-4 rounded-2xl bg-card/60 border border-border/40 animate-pulse">
                  <div className="h-4 bg-muted/40 rounded w-2/3 mb-2" />
                  <div className="h-3 bg-muted/30 rounded w-1/3" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-16">
              <div className="w-20 h-20 rounded-full bg-muted/20 flex items-center justify-center mx-auto mb-4">
                <ScanLine className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="font-display font-bold text-foreground text-base">
                {search ? "No results found" : "No scans yet"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {search ? "Try a different search term" : "Start scanning to build your history"}
              </p>
              {!search && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => navigate("/scan")}
                  className="mt-4 px-6 py-3 gradient-primary rounded-2xl font-display font-bold text-sm text-primary-foreground shadow-lg"
                >
                  Start Scanning
                </motion.button>
              )}
            </motion.div>
          ) : (
            <AnimatePresence>
              {filtered.map((scan, i) => (
                <motion.div
                  key={scan.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -100 }}
                  transition={{ delay: Math.min(i, 2) * 0.01, duration: 0.14 }}
                  className="w-full p-4 rounded-2xl bg-card/60 border border-border/40 backdrop-blur-sm flex items-center gap-3 touch-target"
                >
                  <button
                    type="button"
                    onClick={() => openCachedAnalysis(scan)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                  >
                    <div className="w-12 h-12 rounded-xl bg-muted/30 flex items-center justify-center text-2xl shrink-0">
                      {scan.icon}
                    </div>
                    <div className="flex-1 text-left min-w-0">
                      <p className="font-semibold text-foreground text-sm truncate">{scan.name}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          scan.type === "food" ? "bg-primary/15 text-primary" : "bg-secondary/15 text-secondary"
                        }`}>
                          {scan.type === "food" ? "Food" : "Medicine"}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{formatDate(scan.timestamp)}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        scan.score === "Caution"
                          ? "bg-accent/15 text-accent"
                          : scan.score === "Safe"
                            ? "bg-green-500/15 text-green-400"
                            : "text-primary"
                      }`}>{scan.score}</span>
                      <ChevronRight className="w-4 h-4 text-muted-foreground/40" />
                    </div>
                  </button>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
};

export default History;