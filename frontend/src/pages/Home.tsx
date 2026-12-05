import { Navigate, type NavigateOptions, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Camera, Pill, History, Settings, LogOut, Shield, Bell, ChevronRight, TrendingUp, Sparkles, ScanLine, Zap, Crown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { computeSummaryFromScans, scanStorage, timeAgo } from "@/lib/scanStorage";
import BottomNav from "@/components/BottomNav";
import HomeSearchBar from "@/components/HomeSearchBar";
import { ProfilePhotoAvatar } from "@/components/ProfilePhotoAvatar";

const stagger = {
  animate: { transition: { staggerChildren: 0.04 } },
};
const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.14, ease: [0.22, 1, 0.36, 1] as const } },
};

const Home = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [greeting, setGreeting] = useState("Hello");

  // SWR: Initialize state from snapshot immediately
  const [scanData, setScanData] = useState(() => {
    const snapshot = scanStorage.getSummarySnapshot();
    return {
      recentScans: scanStorage.getCached(4),
      totalScans: snapshot.totalScans,
      foodCount: snapshot.foodScans,
      medCount: snapshot.medicineScans,
    };
  });

  const navigateWithTransition = (path: string, options?: NavigateOptions) => {
    navigate(path, { replace: true, ...options });
  };

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening");
  }, []);

  useEffect(() => {
    if (!user) return;

    let isMounted = true;
    const syncFromCache = () => {
      if (!isMounted) return;
      const records = scanStorage.getCached(200);
      const summary = computeSummaryFromScans(records);
      const recent = records.slice(0, 4);

      setScanData((prev) => {
        const isSameRecent =
          prev.recentScans.length === recent.length &&
          prev.recentScans.every((scan, index) => scan.id === recent[index]?.id);

        if (
          isSameRecent &&
          prev.totalScans === summary.totalScans &&
          prev.foodCount === summary.foodScans &&
          prev.medCount === summary.medicineScans
        ) {
          return prev;
        }

        return {
          recentScans: recent,
          totalScans: summary.totalScans,
          foodCount: summary.foodScans,
          medCount: summary.medicineScans,
        };
      });
    };

    syncFromCache();
    const stopLocal = scanStorage.subscribeLocal(syncFromCache);

    return () => {
      isMounted = false;
      stopLocal();
    };
  }, [user]);

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigateWithTransition("/");
  };

  const userName = user?.displayName || user?.email?.split("@")[0] || "User";
  const { recentScans, totalScans, foodCount, medCount } = scanData;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />

      {/* App Bar */}
      <motion.header
        initial={{ y: 0, opacity: 1 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0 }}
        className="sticky top-0 z-50 bg-card/90 backdrop-blur-xl border-b border-border/50 safe-x"
      >
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <motion.div
              whileTap={{ scale: 0.9 }}
              onClick={() => navigateWithTransition("/profile")}
              className="h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-primary/40 shadow-lg"
            >
              <ProfilePhotoAvatar
                imageUrl={user.photoURL}
                displayName={user.displayName}
                email={user.email}
                imgClassName="border-0 object-cover"
                fallbackClassName="gradient-primary text-base text-primary-foreground"
              />
            </motion.div>
            <div>
              <p className="text-[11px] text-muted-foreground font-medium">{greeting}</p>
              <p className="font-display font-bold text-base text-foreground leading-tight">{userName} 👋</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <motion.button
              whileTap={{ scale: 0.85 }}
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 transition-colors touch-target"
            >
              <Bell className="w-5 h-5 text-muted-foreground" />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.85 }}
              onClick={handleLogout}
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-destructive/20 transition-colors touch-target"
            >
              <LogOut className="w-5 h-5 text-muted-foreground" />
            </motion.button>
          </div>
        </div>
      </motion.header>

      <main className="flex-1 overflow-y-auto px-4 pb-24 safe-x">
        <motion.div variants={stagger} initial="initial" animate="animate">

          <motion.div variants={fadeUp} className="mt-4">
            <HomeSearchBar />
          </motion.div>

          <motion.div variants={fadeUp} className="mt-4">
            <div className="rounded-3xl gradient-primary glow-primary p-6 relative overflow-hidden">
              <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-primary-foreground/10" />
              <div className="absolute right-8 -bottom-2 w-16 h-16 rounded-full bg-primary-foreground/5" />
              <div className="absolute right-4 top-4 opacity-20">
                <ScanLine className="w-16 h-16 text-primary-foreground" />
              </div>

              <div className="relative z-10">
                <div className="flex items-center gap-2 mb-1.5">
                  <div>
                    <Sparkles className="w-4 h-4 text-primary-foreground" />
                  </div>
                  <p className="text-[10px] font-black text-primary-foreground/80 uppercase tracking-[0.15em]">AI Powered Scanner</p>
                </div>
                <p className="font-display font-bold text-xl text-primary-foreground leading-tight">Scan any product<br/>instantly</p>
                <p className="text-xs text-primary-foreground/60 mt-1.5">Food nutrition • Medicine safety</p>

                <motion.button
                  whileTap={{ scale: 0.93 }}
                  whileHover={{ scale: 1.02 }}
                  onClick={() => navigateWithTransition("/scan")}
                  className="mt-4 px-6 py-3 bg-primary-foreground rounded-2xl font-display font-bold text-sm text-primary flex items-center gap-2.5 shadow-lg"
                >
                  <Camera className="w-5 h-5" />
                  Scan Product
                </motion.button>
              </div>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="mt-6">
            <h2 className="font-display text-sm font-bold text-muted-foreground uppercase tracking-wider mb-3">Quick Actions</h2>
            <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: <Camera className="w-6 h-6" />, title: "Scan Food", desc: "Nutrition analysis", gradient: "gradient-primary", glow: "glow-primary", path: "/scan/food", emoji: "🍽️" },
                  { icon: <Pill className="w-6 h-6" />, title: "Scan Medicine", desc: "Safety & interactions", gradient: "gradient-secondary", glow: "glow-secondary", path: "/scan/medicine", emoji: "💊" },
                  { icon: <Crown className="w-6 h-6" />, title: "Go Pro", desc: "Starts at ₹19/mo", gradient: "", glow: "", path: "/pro", emoji: "👑" },
                  { icon: <History className="w-6 h-6" />, title: "History", desc: `${totalScans} scans`, gradient: "", glow: "", path: "/history", emoji: "📋" },
                  { icon: <Settings className="w-6 h-6" />, title: "Settings", desc: "Preferences", gradient: "", glow: "", path: "/profile", emoji: "⚙️" },
                ].map((action) => (
                <motion.button
                    key={action.title}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => navigateWithTransition(action.path)}
                    className={`p-4 rounded-2xl border border-border/50 text-left transition-all touch-target relative overflow-hidden ${
                      action.gradient
                        ? `${action.gradient} text-primary-foreground ${action.glow}`
                      : "bg-card/80 backdrop-blur-sm"
                  }`}
                >
                  <div className="text-2xl mb-2">{action.emoji}</div>
                  <p className="font-display font-bold text-sm">{action.title}</p>
                  <p className={`text-[11px] mt-0.5 ${action.gradient ? "opacity-70" : "text-muted-foreground"}`}>{action.desc}</p>
                  <ChevronRight className={`absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 ${action.gradient ? "opacity-40" : "text-muted-foreground/40"}`} />
                </motion.button>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="mt-6">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Total Scans", value: totalScans, icon: <Zap className="w-4 h-4" />, color: "text-primary" },
                { label: "Food Items", value: foodCount, icon: <Camera className="w-4 h-4" />, color: "text-green-400" },
                { label: "Medicines", value: medCount, icon: <Pill className="w-4 h-4" />, color: "text-secondary" },
              ].map((s) => (
                <div key={s.label} className="bg-card/60 border border-border/40 rounded-2xl p-3 text-center backdrop-blur-sm">
                  <div className={`flex justify-center mb-1 ${s.color}`}>{s.icon}</div>
                  <p className="font-display font-bold text-xl text-foreground">{s.value}</p>
                  <p className="text-[10px] text-muted-foreground font-medium">{s.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="mt-5">
            <div className="p-4 rounded-2xl bg-card/60 border border-border/40 backdrop-blur-sm relative overflow-hidden">
              <div className="absolute -right-3 -bottom-3 opacity-5">
                <Shield className="w-20 h-20 text-primary" />
              </div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl gradient-primary flex items-center justify-center">
                  <Shield className="w-4 h-4 text-primary-foreground" />
                </div>
                <h3 className="font-display font-bold text-sm text-foreground">Daily Health Tip</h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed pl-12">
                Always check medication expiry dates before consumption. Scanify can automatically track and remind you about expiring medications.
              </p>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="mt-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold text-muted-foreground uppercase tracking-wider">Recent Scans</h2>
              {recentScans.length > 0 && (
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => navigateWithTransition("/history")}
                  className="text-xs text-primary font-bold touch-target flex items-center gap-0.5"
                >
                  View All <ChevronRight className="w-3.5 h-3.5" />
                </motion.button>
              )}
            </div>

            {recentScans.length === 0 ? (
              <div className="rounded-2xl bg-card/60 border border-border/40 border-dashed p-8 text-center backdrop-blur-sm">
                <div className="w-14 h-14 rounded-full bg-muted/30 flex items-center justify-center mx-auto mb-3">
                  <ScanLine className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="font-display font-bold text-sm text-foreground">No scans yet</p>
                <p className="text-xs text-muted-foreground mt-1">Scan a product to see it here</p>
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => navigateWithTransition("/scan")}
                  className="mt-3 px-5 py-2.5 gradient-primary rounded-xl font-display font-bold text-xs text-primary-foreground"
                >
                  Start Scanning
                </motion.button>
              </div>
            ) : (
              <div className="space-y-2">
                <AnimatePresence>
                  {recentScans.map((scan, i) => (
                    <motion.button
                      key={scan.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: Math.min(i, 3) * 0.015, duration: 0.18 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => navigateWithTransition("/history")}
                      className="w-full p-3.5 rounded-2xl bg-card/60 border border-border/40 backdrop-blur-sm flex items-center gap-3 touch-target"
                    >
                      <div className="w-11 h-11 rounded-xl bg-muted/40 flex items-center justify-center text-xl shrink-0">
                        {scan.icon}
                      </div>
                      <div className="flex-1 text-left min-w-0">
                        <p className="font-semibold text-foreground text-sm truncate">{scan.name}</p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            scan.type === "food" ? "bg-primary/15 text-primary" : "bg-secondary/15 text-secondary"
                          }`}>
                            {scan.type === "food" ? "Food" : "Medicine"}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{timeAgo(scan.timestamp)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-xs font-bold ${
                          scan.score === "Caution" ? "text-accent" : "text-green-400"
                        }`}>{scan.score}</span>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                      </div>
                    </motion.button>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </motion.div>

          <motion.div variants={fadeUp} className="mt-5 mb-2">
            <div className="p-4 rounded-2xl bg-card/60 border border-border/40 backdrop-blur-sm relative overflow-hidden">
              <div className="absolute -right-3 -bottom-3 opacity-5">
                <TrendingUp className="w-20 h-20 text-secondary" />
              </div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-xl gradient-secondary flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-primary-foreground" />
                </div>
                <h3 className="font-display font-bold text-sm text-foreground">Your Activity</h3>
              </div>
              <div className="pl-12 flex gap-8">
                {[
                  { value: totalScans, label: "Total", color: "text-foreground" },
                  { value: foodCount, label: "Food", color: "text-primary" },
                  { value: medCount, label: "Medicine", color: "text-secondary" },
                ].map((item) => (
                  <div key={item.label}>
                    <p className={`font-display font-bold text-2xl ${item.color}`}>{item.value}</p>
                    <p className="text-[10px] text-muted-foreground font-medium">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </main>

      <BottomNav />
    </div>
  );
};

export default Home;
