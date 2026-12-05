import { useUserPermissions } from "@/hooks/useUserPermissions";
import { useState, useEffect, useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { LogOut, Shield, Bell, Moon, Sun, HelpCircle, Star, ChevronRight, Edit3, Info, X, Check, Camera, ExternalLink } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useScanReports } from "@/hooks/useScanReports";
import { backendApi, type ScanQuotaSnapshot } from "@/lib/backendApi";
import { toast } from "sonner";
import BottomNav from "@/components/BottomNav";
import ProOnboarding from "@/components/ProOnboarding";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { ProfilePhotoAvatar } from "@/components/ProfilePhotoAvatar";

// Session-level cache: keeps the scan quota loaded once for the lifetime of
// the app session (persists across Profile mounts / page transitions) and is
// only overwritten when a genuinely new value is fetched or pushed by
// streamScanQuota — instead of resetting to null and re-fetching (and briefly
// flashing the "15 of 15" fallback) every time the Profile page is revisited.
// Tracked alongside the uid it belongs to so it never leaks a previous
// account's quota/subscription status to a different user signed in later
// in the same app session.
let scanQuotaSessionCache: ScanQuotaSnapshot | null = null;
let scanQuotaSessionCacheUid: string | null = null;

const Profile = () => {
  const navigate = useNavigate();
  const { user, logout, refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const { isPro } = useUserPermissions();
  const { scans, summary } = useScanReports(200);
  const reportsReady = scans.length > 0 || summary.totalScans > 0;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const quotaCacheValidForUser = user?.uid && scanQuotaSessionCacheUid === user.uid;
  const [quota, setQuota] = useState<ScanQuotaSnapshot | null>(
    quotaCacheValidForUser ? scanQuotaSessionCache : null,
  );

  // Edit profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhotoURL, setEditPhotoURL] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Notification prefs
  const [notifPush, setNotifPush] = useState(true);
  const [notifExpiry, setNotifExpiry] = useState(true);

  // Dialogs
  const [showAbout, setShowAbout] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(true);
  const isProUser = isPro || quota?.subscriptionStatus === "pro";

  // Tracks the latest hasCompletedOnboarding value without forcing the
  // scan-quota stream subscription effect below to re-run on every change.
  const hasCompletedOnboardingRef = useRef(hasCompletedOnboarding);
  useEffect(() => {
    hasCompletedOnboardingRef.current = hasCompletedOnboarding;
  }, [hasCompletedOnboarding]);

  const refreshOnboardingStatus = async (allowOnboarding: boolean) => {
    const settings = await backendApi.safeRequest(() => backendApi.getUserSettings());
    const completed = Boolean(settings.hasCompletedOnboarding);
    setHasCompletedOnboarding(completed);
    setShowOnboarding(allowOnboarding && !completed);
    return settings;
  };

  useEffect(() => {
    if (user) {
      setEditName(user.displayName || "");
      setEditPhotoURL(user.photoURL || "");
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      // Signed out: drop the session-level cache so a different account
      // signing in next doesn't briefly inherit this account's quota
      // and Pro/onboarding status.
      scanQuotaSessionCache = null;
      scanQuotaSessionCacheUid = null;
      return;
    }

    let isMounted = true;
    void (async () => {
      try {
        // Fix: reuse the cached quota when we already have one for this
        // session and it belongs to this same signed-in user, instead of
        // re-fetching (and flashing the default value) on every Profile
        // mount/page transition. A cache left over from a different
        // account is treated as a miss and re-fetched.
        const cacheIsForCurrentUser = scanQuotaSessionCacheUid === user.uid;
        const nextQuota = (cacheIsForCurrentUser && scanQuotaSessionCache) || await backendApi.getScanQuota();
        const settings = await refreshOnboardingStatus(nextQuota.subscriptionStatus === "pro");
        const resolvedTheme = settings.theme === "light" ? "light" : "dark";
        const resolvedNotifPush = typeof settings.notifPush === "boolean" ? settings.notifPush : true;
        const resolvedNotifExpiry = typeof settings.notifExpiry === "boolean" ? settings.notifExpiry : true;
        if (!isMounted) return;
        setNotifPush(resolvedNotifPush);
        setNotifExpiry(resolvedNotifExpiry);
        setTheme(resolvedTheme);
        setQuota(nextQuota);
        scanQuotaSessionCache = nextQuota;
        scanQuotaSessionCacheUid = user.uid;

        // Keep the onboarding gate in sync for pro users.
        setShowOnboarding(nextQuota.subscriptionStatus === "pro" && !settings.hasCompletedOnboarding);
      } catch {
        if (!isMounted) return;
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [setTheme, user]);

  useEffect(() => {
    if (!user) return;

    const stop = backendApi.streamScanQuota((snapshot) => {
      // Fix: keep the session cache in sync so this — the actual "new
      // scan happened" update path — is the only thing that changes the
      // displayed quota after the first load.
      setQuota(snapshot);
      scanQuotaSessionCache = snapshot;
      scanQuotaSessionCacheUid = user.uid;
      if (snapshot.subscriptionStatus !== "pro") {
        setShowOnboarding(false);
        setHasCompletedOnboarding(true);
      } else if (!hasCompletedOnboardingRef.current) {
        setShowOnboarding(true);
      }
    });
    return stop;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (isProUser && !hasCompletedOnboarding) {
      setShowOnboarding(true);
      return;
    }
    if (!isProUser) {
      setShowOnboarding(false);
    }
  }, [hasCompletedOnboarding, isProUser, user]);

  const openHealthProfile = () => {
    if (!isProUser) {
      toast.error("Health Profile is available for Pro users only.");
      return;
    }
    setShowOnboarding(true);
  };

  const handleOnboardingComplete = () => {
    setHasCompletedOnboarding(true);
    setShowOnboarding(false);
    void refreshOnboardingStatus(true).catch(() => undefined);
  };

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const nextDisplayName = editName.trim();
      const nextPhotoURL = editPhotoURL.trim();
      await backendApi.safeRequest(() => backendApi.updateUserProfile({
        displayName: nextDisplayName || undefined,
        photoURL: nextPhotoURL || null,
      }));
      await refreshSession();
      setEditingProfile(false);
      toast.success("Profile updated successfully!");
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to update profile";
      toast.error(message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Please choose an image less than 5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      // Compress before sending to Firebase profile to keep payload reasonable.
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX = 256;
        let w = img.width, h = img.height;
        if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
        else { w = Math.round(w * MAX / h); h = MAX; }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL("image/jpeg", 0.8);
        setEditPhotoURL(compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const toggleNotifPush = async () => {
    const next = !notifPush;
    setNotifPush(next);
    try {
      await backendApi.safeRequest(() => backendApi.updateUserSettings({ notifPush: next }));
      toast.success(next ? "Push notifications enabled" : "Push notifications disabled");
    } catch (error: unknown) {
      setNotifPush(!next);
      const message = error instanceof Error ? error.message : "Failed to update push notifications";
      toast.error(message);
    }
  };

  const toggleNotifExpiry = async () => {
    const next = !notifExpiry;
    setNotifExpiry(next);
    try {
      await backendApi.safeRequest(() => backendApi.updateUserSettings({ notifExpiry: next }));
      toast.success(next ? "Expiry alerts enabled" : "Expiry alerts disabled");
    } catch (error: unknown) {
      setNotifExpiry(!next);
      const message = error instanceof Error ? error.message : "Failed to update expiry alerts";
      toast.error(message);
    }
  };

  const toggleThemePreference = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
  };

  const userName = editingProfile ? editName : (user.displayName || user.email?.split("@")[0] || "User");
  const photoURL = editingProfile ? editPhotoURL : (user.photoURL || "");
  const memberSince = user.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "2025";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />

      <header className="sticky top-0 z-50 bg-card/90 backdrop-blur-xl border-b border-border/50 safe-x">
        <div className="px-4 py-3">
          <h1 className="font-display font-bold text-lg text-foreground">Profile</h1>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-24 safe-x">
        {isProUser && !hasCompletedOnboarding && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="px-4 mt-4">
            <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4">
              <p className="text-sm font-bold text-foreground">Complete your health profile</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Save your health details to enable personalized analysis and alerts.
              </p>
              <button
                type="button"
                onClick={openHealthProfile}
                className="mt-3 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold active:scale-[0.98] transition-transform"
              >
                Complete Now
              </button>
            </div>
          </motion.div>
        )}

        {/* Profile Card */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="px-4 mt-5">
          <div className="rounded-3xl gradient-primary glow-primary p-5 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-primary-foreground/10" />
            <div className="absolute -right-2 -bottom-8 w-16 h-16 rounded-full bg-primary-foreground/5" />

            <div className="relative flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="relative h-[72px] w-[72px] overflow-hidden rounded-full">
                  <ProfilePhotoAvatar
                    imageUrl={photoURL}
                    displayName={editingProfile ? editName : user.displayName}
                    email={user.email}
                    imgClassName="border-[3px] border-primary-foreground/30 object-cover"
                    fallbackClassName="border-[3px] border-primary-foreground/30 bg-primary-foreground/20 text-2xl text-primary-foreground"
                  />
                </div>
                {editingProfile && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-card flex items-center justify-center border-2 border-primary shadow-lg"
                  >
                    <Camera className="w-4 h-4 text-primary" />
                  </button>
                )}
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              </div>

              <div className="flex-1 min-w-0">
                {editingProfile ? (
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Your name"
                    className="bg-primary-foreground/20 border-primary-foreground/30 text-primary-foreground placeholder:text-primary-foreground/50 font-display font-bold text-lg h-9 rounded-xl"
                  />
                ) : (
                  <p className="font-display font-bold text-xl text-primary-foreground truncate">{userName}</p>
                )}
                <p className="text-sm text-primary-foreground/70 truncate">{user.email}</p>
                <p className="text-xs text-primary-foreground/50 mt-1">Member since {memberSince}</p>
              </div>

              {editingProfile ? (
                <div className="flex gap-2">
                  <button onClick={() => setEditingProfile(false)} className="w-9 h-9 rounded-xl bg-primary-foreground/20 flex items-center justify-center">
                    <X className="w-5 h-5 text-primary-foreground" />
                  </button>
                  <button onClick={handleSaveProfile} disabled={savingProfile} className="w-9 h-9 rounded-xl bg-primary-foreground flex items-center justify-center">
                    {savingProfile ? (
                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Check className="w-5 h-5 text-primary" />
                    )}
                  </button>
                </div>
              ) : (
                <button onClick={() => setEditingProfile(true)} className="w-9 h-9 rounded-xl bg-primary-foreground/20 flex items-center justify-center">
                  <Edit3 className="w-5 h-5 text-primary-foreground" />
                </button>
              )}
            </div>

            {/* Stats Row */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                  { label: "Total Scans", value: reportsReady ? summary.totalScans : "…" },
                  { label: "Food Scans", value: reportsReady ? summary.foodScans : "…" },
                  { label: "Med Scans", value: reportsReady ? summary.medicineScans : "…" },
              ].map((s) => (
                <div key={s.label} className="bg-primary-foreground/10 rounded-xl py-2 text-center">
                  <p className="font-display font-bold text-lg text-primary-foreground">{s.value}</p>
                  <p className="text-[10px] text-primary-foreground/60">{s.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-primary-foreground/10 px-3 py-2">
              <p className="text-[11px] text-primary-foreground/85">
                {isProUser
                  ? "Scan quota: Unlimited (Pro)"
                  : `Scan quota: ${quota?.remainingScans ?? 15} of 15 remaining this month`}
              </p>
            </div>
          </div>
        </motion.div>

        {/* Notifications Section */}
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="px-4 mt-5">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">Notifications</p>
          <div className="rounded-2xl bg-card/80 border border-border/50 overflow-hidden divide-y divide-border/30">
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground">
                <Bell className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Push Notifications</p>
                <p className="text-xs text-muted-foreground">Scan results & updates</p>
              </div>
              <Switch checked={notifPush} onCheckedChange={toggleNotifPush} />
            </div>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground">
                <Shield className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Expiry Alerts</p>
                <p className="text-xs text-muted-foreground">Medicine expiry reminders</p>
              </div>
              <Switch checked={notifExpiry} onCheckedChange={toggleNotifExpiry} />
            </div>
          </div>
        </motion.div>

        {/* Preferences Section */}
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="px-4 mt-5">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">Preferences</p>
          <div className="rounded-2xl bg-card/80 border border-border/50 overflow-hidden divide-y divide-border/30">
            {isProUser && (
              <button
                onClick={openHealthProfile}
                className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-muted/30 transition-colors touch-target"
              >
                <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground"><Shield className="w-5 h-5" /></div>
                <div className="flex-1 text-left">
                  <p className="text-sm font-semibold text-foreground">Health Profile</p>
                  <p className="text-xs text-muted-foreground">Update metrics & health conditions</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>
            )}
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground">
                {theme === "dark" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold text-foreground">Dark Mode</p>
                <p className="text-xs text-muted-foreground">{theme === "dark" ? "On" : "Off"}</p>
              </div>
              <Switch checked={theme === "dark"} onCheckedChange={toggleThemePreference} />
            </div>
          </div>
        </motion.div>

        {/* Support Section */}
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="px-4 mt-5">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 px-1">Support</p>
          <div className="rounded-2xl bg-card/80 border border-border/50 overflow-hidden divide-y divide-border/30">
            <button onClick={() => setShowHelp(true)} className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-muted/30 transition-colors touch-target">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground"><HelpCircle className="w-5 h-5" /></div>
              <div className="flex-1 text-left">
                <p className="text-sm font-semibold text-foreground">Help Center</p>
                <p className="text-xs text-muted-foreground">FAQs & guides</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
            <button onClick={() => toast.success("Thank you for your support! ❤️")} className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-muted/30 transition-colors touch-target">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground"><Star className="w-5 h-5" /></div>
              <div className="flex-1 text-left">
                <p className="text-sm font-semibold text-foreground">Rate Scanify</p>
                <p className="text-xs text-muted-foreground">Coming Soon on Play Store</p>
              </div>
              <ExternalLink className="w-4 h-4 text-muted-foreground" />
            </button>
            <button onClick={() => setShowAbout(true)} className="w-full flex items-center gap-3 px-4 py-3.5 active:bg-muted/30 transition-colors touch-target">
              <div className="w-9 h-9 rounded-xl bg-muted/30 flex items-center justify-center text-muted-foreground"><Info className="w-5 h-5" /></div>
              <div className="flex-1 text-left">
                <p className="text-sm font-semibold text-foreground">About</p>
                <p className="text-xs text-muted-foreground">Version 1.1.0</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </motion.div>

        {/* Logout */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="px-4 mt-6 mb-4">
          <button
            onClick={handleLogout}
            className="w-full py-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 font-display font-bold text-sm text-destructive flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
          >
            <LogOut className="w-5 h-5" /> Sign Out
          </button>
          <p className="text-center text-[10px] text-muted-foreground mt-3">Scanify v1.1.0 • Made with ❤️ in India</p>
        </motion.div>
      </main>

      {/* Bottom Sheet Dialogs */}
      <AnimatePresence>
        {/* About Dialog */}
        {showAbout && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm" onClick={() => setShowAbout(false)}>
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 left-0 right-0 bg-card rounded-t-3xl p-6 max-h-[70vh] overflow-y-auto safe-bottom"
            >
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-4" />
              <div className="text-center mb-4">
                <div className="w-16 h-16 rounded-2xl gradient-primary glow-primary mx-auto mb-3 flex items-center justify-center">
                  <Camera className="w-8 h-8 text-primary-foreground" />
                </div>
                <h2 className="font-display font-bold text-xl text-foreground">Scanify</h2>
                <p className="text-sm text-muted-foreground mt-1">Version 1.1.0 (Build 2)</p>
              </div>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>Scanify is an AI-powered health scanning app that helps you make smarter food and medicine choices.</p>
                <div className="rounded-xl bg-muted/20 p-3 space-y-2">
                  <div className="flex justify-between"><span>Platform</span><span className="text-foreground">Android</span></div>
                  <div className="flex justify-between"><span>Framework</span><span className="text-foreground">Capacitor + React</span></div>
                  <div className="flex justify-between"><span>Database</span><span className="text-foreground">2M+ products</span></div>
                  <div className="flex justify-between"><span>AI Engine</span><span className="text-foreground">Advanced ML</span></div>
                </div>
                <p className="text-xs text-center text-muted-foreground/60 pt-2">© 2026 Scanify. All rights reserved.<br />Made with ❤️ in India</p>
              </div>
              <button onClick={() => setShowAbout(false)} className="w-full mt-4 py-3 rounded-2xl bg-primary/10 text-primary font-display font-bold text-sm">Close</button>
            </motion.div>
          </motion.div>
        )}

        {/* Help Center Dialog */}
        {showHelp && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm" onClick={() => setShowHelp(false)}>
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 left-0 right-0 bg-card rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto safe-bottom"
            >
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-4" />
              <h2 className="font-display font-bold text-lg text-foreground mb-4">Help Center</h2>
              <div className="space-y-3">
                {[
                  { q: "How do I scan a product?", a: "Tap the Scan tab, point your camera at a barcode or product, and wait for the AI to analyze it." },
                  { q: "Is my data stored?", a: "Scan history and user settings are securely stored in our Firebase backend and linked to your account." },
                  { q: "How accurate is the scanning?", a: "Our AI achieves 99.9% accuracy across 2M+ products in our database." },
                  { q: "Can I scan medicines?", a: "Yes! Switch to Medicine mode in the scanner to identify pills, check interactions, and verify dosages." },
                  { q: "How do I delete scan history?", a: "Go to History tab, swipe left on any scan, or use the clear all option." },
                ].map((faq, i) => (
                  <details key={i} className="rounded-xl bg-muted/20 border border-border/30 overflow-hidden group">
                    <summary className="px-4 py-3 text-sm font-semibold text-foreground cursor-pointer list-none flex items-center justify-between">
                      {faq.q}
                      <ChevronRight className="w-4 h-4 text-muted-foreground group-open:rotate-90 transition-transform" />
                    </summary>
                    <p className="px-4 pb-3 text-xs text-muted-foreground">{faq.a}</p>
                  </details>
                ))}
              </div>
              <button onClick={() => setShowHelp(false)} className="w-full mt-4 py-3 rounded-2xl bg-primary/10 text-primary font-display font-bold text-sm">Close</button>
            </motion.div>
          </motion.div>
        )}

        {/* Privacy Dialog */}
        {showPrivacy && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm" onClick={() => setShowPrivacy(false)}>
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 left-0 right-0 bg-card rounded-t-3xl p-6 max-h-[70vh] overflow-y-auto safe-bottom"
            >
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-4" />
              <h2 className="font-display font-bold text-lg text-foreground mb-2">Privacy & Data</h2>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>Scanify stores your scan history and preferences securely in Firebase Firestore using your authenticated user identity.</p>
                <p>Authentication data is managed by Firebase Auth and is used solely for account management.</p>
                <p>You can delete your scan history at any time from the History section.</p>
              </div>
              <button onClick={() => setShowPrivacy(false)} className="w-full mt-4 py-3 rounded-2xl bg-primary/10 text-primary font-display font-bold text-sm">Close</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <BottomNav />
      <AnimatePresence>
        {isProUser && showOnboarding && (
          <ProOnboarding onComplete={handleOnboardingComplete} />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Profile;