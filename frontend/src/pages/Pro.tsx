import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  Crown,
  Infinity as InfinityIcon,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  Replace,
  Check,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import { useScanReports } from "@/hooks/useScanReports";
import {
  backendApi,
  type SubscriptionSnapshot,
  type SubscriptionStatus,
} from "@/lib/backendApi";
import PlayBilling, { hashAccountId, type PlayPurchaseResult } from "@/lib/playBilling";
import BottomNav from "@/components/BottomNav";
import ProOnboarding from "@/components/ProOnboarding";

// Session-level cache, tracked alongside the uid it belongs to so a stale
// snapshot from a previous account never briefly renders as the current
// user's Pro/subscription status after a different account signs in
// during the same app session.
let cachedSubscriptionSnapshot: SubscriptionSnapshot | null = null;
let cachedSubscriptionSnapshotUid: string | null = null;

const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const proFeatures = [
  {
    icon: InfinityIcon,
    title: "Unlimited scans",
    desc: "Scan as many food and medicine products as you need.",
  },
  {
    icon: CalendarDays,
    title: "Daily report generation",
    desc: "Get smart summaries of each day's nutrition and medicine scans.",
  },
  {
    icon: CalendarRange,
    title: "Weekly report generation",
    desc: "Track patterns and identify your weekly health trends.",
  },
  {
    icon: CalendarClock,
    title: "Monthly report generation",
    desc: "Review long-term progress with AI-powered monthly insights.",
  },
  {
    icon: Replace,
    title: "Food alternatives",
    desc: "Get recommendation and replacement suggestions for better choices.",
  },
];

type ReportPeriod = "daily" | "weekly" | "monthly";

const Pro = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { scans, summary, today, week, month } = useScanReports(400);
  const reportsReady = scans.length > 0 || summary.totalScans > 0;
  const [selectedReportPeriod, setSelectedReportPeriod] = useState<ReportPeriod>("daily");
  const subscriptionCacheValidForUser = Boolean(user?.uid && cachedSubscriptionSnapshotUid === user.uid);
  const [subscription, setSubscription] = useState<SubscriptionSnapshot | null>(
    subscriptionCacheValidForUser ? cachedSubscriptionSnapshot : null,
  );
  const [loadingSubscription, setLoadingSubscription] = useState(!subscriptionCacheValidForUser);
  const [checkoutPlan, setCheckoutPlan] = useState<"monthly" | "yearly" | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(true);
  const prevStreamStatusRef = useRef<SubscriptionStatus | null>(null);

  const refreshOnboardingStatus = async (allowOnboarding: boolean) => {
    const settings = await backendApi.safeRequest(() => backendApi.getUserSettings());
    const completed = Boolean(settings.hasCompletedOnboarding);
    setHasCompletedOnboarding(completed);
    setShowOnboarding(allowOnboarding && !completed);
  };

  useEffect(() => {
    if (!user) return;

    void (async () => {
      try {
        await backendApi.safeRequest(async () => {
          await refreshOnboardingStatus(subscription?.status === "pro");
        });
      } catch (err) {
        console.error("Failed to check onboarding status", err);
      }
    })();
  }, [user, subscription?.status]);


  const isPro = subscription?.status === "pro";
  const payments = subscription?.payments;
  const canCheckout = payments == null || payments.checkoutReady;

  useEffect(() => {
    if (!isPro) {
      setShowOnboarding(false);
      setHasCompletedOnboarding(true);
    }
  }, [isPro]);

  useEffect(() => {
    if (!user) {
      // Signed out: drop the session-level cache so a different account
      // signing in next doesn't briefly inherit this account's Pro status.
      cachedSubscriptionSnapshot = null;
      cachedSubscriptionSnapshotUid = null;
      return;
    }

    let isMounted = true;
    void (async () => {
      try {
        await backendApi.safeRequest(async () => {
          const sub = await backendApi.getSubscriptionStatus();
          if (!isMounted) return;
          cachedSubscriptionSnapshot = sub;
          cachedSubscriptionSnapshotUid = user.uid;
          setSubscription(sub);
          prevStreamStatusRef.current = sub.status;
        });
      } catch {
        if (!isMounted) return;
      } finally {
        if (isMounted) setLoadingSubscription(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const stop = backendApi.streamSubscriptionStatus(
      (next) => {
        const prev = prevStreamStatusRef.current;
        prevStreamStatusRef.current = next.status;
        setSubscription((prevSnap) => {
          const resolved = {
            ...next,
            payments: prevSnap?.payments ?? next.payments,
          };
          cachedSubscriptionSnapshot = resolved;
          cachedSubscriptionSnapshotUid = user.uid;
          return resolved;
        });
        if (next.status === "pro" && (prev === "free" || prev === "expired")) {
          toast.success("Your Pro subscription is active.");
        }
      },
      () => {
        // Non-blocking stream failures are tolerated; manual refresh still works.
      },
    );
    return stop;
  }, [user]);

  const planCards = useMemo(
    () => [
      {
        planType: "monthly" as const,
        title: "Monthly",
        currentPrice: "₹19",
        originalPrice: "₹39",
        suffix: "/mo",
        note: "Best to start",
        offerLabel: "Early Bird Offer",
      },
      {
        planType: "yearly" as const,
        title: "Yearly",
        currentPrice: "₹149",
        originalPrice: "₹390",
        suffix: "/yr",
        note: "Save more long term",
        offerLabel: "Early Bird Offer",
      },
    ],
    [],
  );

  const isAndroidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

  const applyVerifiedSubscription = async () => {
    const sub = await backendApi.safeRequest(() => backendApi.getSubscriptionStatus());
    cachedSubscriptionSnapshot = sub;
    cachedSubscriptionSnapshotUid = user?.uid ?? null;
    setSubscription(sub);
    prevStreamStatusRef.current = sub.status;
    await refreshOnboardingStatus(sub.status === "pro");
    return sub;
  };

  const verifyPurchaseWithBackend = async (purchase: PlayPurchaseResult, silent = false) => {
    await backendApi.safeRequest(() =>
      backendApi.verifyPlayPurchase({
        purchaseToken: purchase.purchaseToken,
        productId: purchase.productId ?? undefined,
      }),
    );
    await applyVerifiedSubscription();
    if (!silent) toast.success("Payment successful. Pro is unlocked.");
  };

  // On app start / resume, check for a purchase Play already knows about
  // that this device's backend record doesn't yet reflect — covers the app
  // being killed mid-purchase before verification completed, and restoring
  // Pro after a reinstall or on a new device signed into the same account.
  useEffect(() => {
    if (!user || !isAndroidNative) return;
    let cancelled = false;

    void (async () => {
      try {
        const { purchases } = await PlayBilling.queryPurchases();
        for (const purchase of purchases) {
          if (cancelled) return;
          if (purchase.purchaseState !== "purchased") continue;
          try {
            await verifyPurchaseWithBackend(purchase, true);
          } catch (err) {
            console.error("Failed to restore/verify existing Play purchase", err);
          }
        }
      } catch (err) {
        console.error("Failed to query existing Play purchases", err);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isAndroidNative]);

  // A purchase can also complete outside an explicit purchase() call (e.g.
  // resumed by Play after the app process was killed) — the native plugin
  // surfaces those as an event so they still get verified.
  useEffect(() => {
    if (!isAndroidNative) return;
    const listenerPromise = PlayBilling.addListener("purchaseUpdate", (purchase) => {
      if (purchase.purchaseState !== "purchased") return;
      void verifyPurchaseWithBackend(purchase, true).catch((err) => {
        console.error("Failed to verify purchase update", err);
      });
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAndroidNative]);

  const openCheckout = async (planType: "monthly" | "yearly") => {
    if (payments && !payments.checkoutReady) {
      toast.error("Payments are not configured. Set up Google Play Billing in backend/.env and restart the API.");
      return;
    }
    if (!isAndroidNative) {
      toast.error("Purchases are only available in the Scanify Android app.");
      return;
    }
    const plan = payments?.plans[planType];
    if (!plan) {
      toast.error("This plan is not available right now.");
      return;
    }

    try {
      setCheckoutPlan(planType);
      const obfuscatedAccountId = await hashAccountId(user.uid);
      const purchase = await PlayBilling.purchase({
        productId: plan.productId,
        basePlanId: plan.basePlanId,
        obfuscatedAccountId,
      });

      if (purchase.purchaseState === "pending") {
        toast("Payment pending — Pro will activate once Google confirms it.");
        return;
      }

      try {
        await verifyPurchaseWithBackend(purchase);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not verify payment.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not complete purchase.";
      if (message !== "Purchase canceled.") {
        toast.error(message);
      }
    } finally {
      setCheckoutPlan(null);
    }
  };

  const proExpiryLabel =
    isPro && subscription?.expiryDate
      ? new Date(subscription.expiryDate).toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : null;
  const selectedReport =
    selectedReportPeriod === "daily"
      ? today
      : selectedReportPeriod === "weekly"
        ? week
        : month;

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />

      <header className="sticky top-0 z-50 bg-card/90 backdrop-blur-xl border-b border-border/50 safe-x">
        <div className="px-4 py-3 flex items-center justify-between">
          <h1 className="font-display font-bold text-lg text-foreground">Scanify Pro</h1>
          <div className="w-9 h-9 rounded-xl gradient-secondary flex items-center justify-center shadow-lg">
            <Crown className="w-5 h-5 text-primary-foreground" />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-24 safe-x">
        {isPro && !hasCompletedOnboarding && (
          <motion.div {...fadeUp} className="px-4 mt-4">
            <div className="rounded-2xl border border-amber-300/40 bg-amber-500/10 p-4">
              <p className="text-sm font-bold text-foreground">Complete your health profile</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Finish onboarding to get personalized health alerts and recommendations.
              </p>
              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                className="mt-3 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold active:scale-[0.98] transition-transform"
              >
                Complete Now
              </button>
            </div>
          </motion.div>
        )}

        <motion.div {...fadeUp} className="px-4 mt-4">
          <div className="rounded-3xl gradient-primary glow-primary p-6 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-primary-foreground/10" />
            <div className="absolute right-8 bottom-0 w-16 h-16 rounded-full bg-primary-foreground/5" />
            <div className="absolute right-4 top-4 opacity-20">
              <Sparkles className="w-14 h-14 text-primary-foreground" />
            </div>

            <div className="relative z-10">
              <p className="text-[10px] font-black text-primary-foreground/80 uppercase tracking-[0.15em]">
                Premium Subscription
              </p>
              <p className="font-display font-bold text-2xl text-primary-foreground mt-1">
                {loadingSubscription ? "Checking subscription..." : isPro ? "Pro is Active" : "Starts from ₹39/month"}
              </p>
              <p className="text-xs text-primary-foreground/70 mt-2">
                {isPro
                  ? "Billed securely through Google Play. Renew anytime to extend your access."
                  : "Unlock premium insights and reports, billed securely through Google Play."}
              </p>
              {proExpiryLabel && (
                <p className="text-xs font-semibold text-primary-foreground/90 mt-2">Access through {proExpiryLabel}</p>
              )}
              {isPro ? (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {planCards.map((plan) => (
                    <button
                      key={plan.planType}
                      type="button"
                      onClick={() => void openCheckout(plan.planType)}
                      disabled={checkoutPlan !== null || !canCheckout}
                      className="px-4 py-3 bg-primary-foreground rounded-2xl font-display font-bold text-left text-sm text-primary shadow-lg active:scale-[0.98] transition-transform disabled:opacity-70"
                    >
                      <div>{checkoutPlan === plan.planType ? "Opening…" : `Extend — ${plan.title}`}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-lg leading-none">{plan.currentPrice}</span>
                        <span className="text-xs font-medium opacity-70 line-through">{plan.originalPrice}</span>
                        <span className="text-xs opacity-80">{plan.suffix}</span>
                      </div>
                      <div className="mt-2 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        {plan.offerLabel}
                      </div>
                      <div className="mt-2 text-xs opacity-80">{plan.note}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {planCards.map((plan) => (
                    <button
                      key={plan.planType}
                      type="button"
                      onClick={() => void openCheckout(plan.planType)}
                      disabled={checkoutPlan !== null || !canCheckout}
                      className="px-4 py-3 bg-primary-foreground rounded-2xl font-display font-bold text-left text-sm text-primary shadow-lg active:scale-[0.98] transition-transform disabled:opacity-70"
                    >
                      <div>{checkoutPlan === plan.planType ? "Opening…" : `Upgrade — ${plan.title}`}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="text-lg leading-none">{plan.currentPrice}</span>
                        <span className="text-xs font-medium opacity-70 line-through">{plan.originalPrice}</span>
                        <span className="text-xs opacity-80">{plan.suffix}</span>
                      </div>
                      <div className="mt-2 inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        {plan.offerLabel}
                      </div>
                      <div className="mt-2 text-xs opacity-80">{plan.note}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>

        <motion.div {...fadeUp} className="px-4 mt-5">
          <div className="rounded-2xl bg-card/70 border border-border/50 p-4 backdrop-blur-sm">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Your usage</p>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <p className="font-display font-bold text-2xl text-foreground">{reportsReady ? summary.totalScans : "…"}</p>
                <p className="text-xs text-muted-foreground">Total scans completed</p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/scan")}
                className="px-4 py-2 rounded-xl bg-primary/15 text-primary text-xs font-bold active:scale-[0.98] transition-transform"
              >
                Scan Now
              </button>
            </div>
          </div>
        </motion.div>

        <motion.div {...fadeUp} className="px-4 mt-4">
          {isPro ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "daily", label: "Today", value: reportsReady ? today.totalScans : "…" },
                  { key: "weekly", label: "This Week", value: reportsReady ? week.totalScans : "…" },
                  { key: "monthly", label: "This Month", value: reportsReady ? month.totalScans : "…" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedReportPeriod(item.key as ReportPeriod)}
                    className={`rounded-2xl border p-3 text-center backdrop-blur-sm transition-colors ${
                      selectedReportPeriod === item.key
                        ? "bg-primary/15 border-primary/40"
                        : "bg-card/70 border-border/50"
                    }`}
                  >
                    <p className="font-display font-bold text-lg text-foreground">{item.value}</p>
                    <p className="text-[10px] text-muted-foreground">{item.label}</p>
                  </button>
                ))}
              </div>

              <div className="mt-3 rounded-2xl bg-card/70 border border-border/50 p-4 backdrop-blur-sm">
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Total Nutrition Consumed</p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {selectedReportPeriod === "daily"
                    ? "Daily"
                    : selectedReportPeriod === "weekly"
                      ? "Weekly"
                      : "Monthly"}{" "}
                  report totals are summed from your saved history.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Calories</p>
                    <p className="font-display font-bold text-base">{Math.round(selectedReport?.nutrition.calories ?? 0)} kcal</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Protein</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.protein ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Carbs</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.carbs ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Fats</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.fats ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Sugar</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.sugar ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Fiber</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.fiber ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Sodium</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.sodium ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Cholesterol</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.cholesterol ?? 0).toFixed(1)} mg</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Saturated Fat</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.saturatedFat ?? 0).toFixed(1)} g</p>
                  </div>
                  <div className="rounded-xl bg-muted/30 px-3 py-2">
                    <p className="text-[10px] text-muted-foreground uppercase">Salt</p>
                    <p className="font-display font-bold text-base">{(selectedReport?.nutrition.salt ?? 0).toFixed(1)} g</p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-card/70 border border-border/50 p-4 text-center backdrop-blur-sm">
              <p className="text-sm font-semibold text-foreground">Daily, weekly, and monthly reports are Pro-only.</p>
              <p className="text-xs text-muted-foreground mt-1">Upgrade to activate detailed report counters.</p>
            </div>
          )}
        </motion.div>

        <motion.div {...fadeUp} className="px-4 mt-6">
          <h2 className="font-display text-sm font-bold text-muted-foreground uppercase tracking-wider mb-3">Pro Features</h2>
          <div className="space-y-2">
            {proFeatures.map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl bg-card/70 border border-border/50 p-4 backdrop-blur-sm flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <feature.icon className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <p className="font-display font-bold text-sm text-foreground">{feature.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{feature.desc}</p>
                </div>
                <Check className="w-4 h-4 text-green-500 shrink-0 mt-1" />
              </div>
            ))}
          </div>
        </motion.div>
      </main>

      <BottomNav />
      <AnimatePresence>
        {isPro && !hasCompletedOnboarding && showOnboarding && (
          <ProOnboarding
            onComplete={() => {
              setHasCompletedOnboarding(true);
              setShowOnboarding(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Pro;
