import { useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, RotateCcw, Clock, Share2, ShieldCheck, ShieldAlert,
  AlertTriangle, SearchX, FlaskConical, Ban, Lightbulb,
  Beaker, Timer, Zap,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { scanStorage, type ScanRecord } from "@/lib/scanStorage";
import { lookupMedicine, type MedicineData, type MedicineLookupStatus } from "@/lib/medicineApi";
import { toast } from "sonner";
import { backendApi } from "@/lib/backendApi";
import {
  cleanName, cleanList, parseDosageBullets, shortenPhrase, getMealTiming,
} from "@/lib/medicineFormatter";
import MedicineHero from "@/components/medicine/MedicineHero";
import MedicineSection, { BulletList } from "@/components/medicine/MedicineSection";
import { useNavigationGuard } from "@/contexts/NavigationGuardContext";

/* ── page ── */
const AnalysisMedicine = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const barcode = location.state?.barcode as string | undefined;
  const medicineName = location.state?.medicineName as string | undefined;
  const ocrCandidates = location.state?.ocrCandidates as string[] | undefined;
  const existingRecord = location.state?.record as ScanRecord | undefined;

  const [medicine, setMedicine] = useState<(MedicineData & { offline?: boolean }) | null>(null);
  const [status, setStatus] = useState<MedicineLookupStatus>("idle");
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const [pendingRecord, setPendingRecord] = useState<ScanRecord | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | undefined>(undefined);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [targetPath, setTargetPath] = useState<string | null>(null);
  const [savingChoice, setSavingChoice] = useState(false);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  /* ── data fetch (unchanged logic) ── */
  useEffect(() => {
    if (existingRecord) {
      setMedicine({
        name: existingRecord.name,
        genericName: "",
        brand: existingRecord.name,
        uses: [],
        dosage: existingRecord.details.dosage || "",
        warnings: [],
        sideEffects: existingRecord.details.sideEffects || [],
        interactions: existingRecord.details.interactions || [],
        ingredients: existingRecord.details.ingredients || [],
        drugClass: "",
        alternatives: [],
        source: "openfda",
        found: true,
      });
      setLoading(false);
      setStatus("done");
      setPendingRecord(null);
      setPendingItemId(undefined);
      return;
    }

    const searchTerm = medicineName || barcode;
    if (!searchTerm) {
      navigate("/scan?mode=medicine");
      return;
    }

    const doLookup = async () => {
      let active = true;
      const requestId = ++requestIdRef.current;
      setLoading(true);
      setTimedOut(false);
      setPendingRecord(null);
      setPendingItemId(undefined);
      setTargetPath(null);
      setShowSavePrompt(false);

      // 15s safety timeout to prevent infinite loading
      const safetyTimeout = setTimeout(() => {
        active = false;
        if (!mountedRef.current || requestIdRef.current !== requestId) return;
        setTimedOut(true);
        setLoading(false);
      }, 15000);

      try {
        let result = await lookupMedicine(searchTerm, { onStatusChange: setStatus });

        if (!result.found && ocrCandidates && ocrCandidates.length > 1) {
          for (let i = 1; i < ocrCandidates.length; i++) {
            setStatus("searching_fda");
            result = await lookupMedicine(ocrCandidates[i], { onStatusChange: setStatus });
            if (result.found) break;
          }
        }

        clearTimeout(safetyTimeout);
        if (!mountedRef.current || !active || requestIdRef.current !== requestId) return;
        setMedicine(result);
        setLoading(false);

        if (result.found) {
          const record: ScanRecord = {
            id: `scan_${Date.now()}`,
            name: result.name,
            type: "medicine",
            score: result.warnings.length > 2 ? "Caution" : "Safe",
            icon: "💊",
            timestamp: Date.now(),
            details: {
              dosage: result.dosage,
              sideEffects: result.sideEffects,
              interactions: result.interactions,
              ingredients: result.ingredients,
            },
          };
          setPendingRecord(record);
          setPendingItemId(searchTerm);
        }
      } catch (err) {
        clearTimeout(safetyTimeout);
        if (!mountedRef.current || !active || requestIdRef.current !== requestId) return;
        void err;
        setMedicine({ name: searchTerm, genericName: "", brand: "", uses: [], dosage: "", warnings: [], sideEffects: [], interactions: [], ingredients: [], drugClass: "", alternatives: [], source: "none", found: false, offline: !navigator.onLine });
        setLoading(false);
      }
    };

    doLookup();
  }, [barcode, medicineName, existingRecord, navigate, ocrCandidates]);

  const shouldPromptToStore = Boolean(!existingRecord && pendingRecord);

  const { registerGuard, unregisterGuard } = useNavigationGuard();

  useEffect(() => {
    if (!shouldPromptToStore) {
      unregisterGuard();
      return;
    }

    registerGuard({
      onBackPress: async () => {
        setTargetPath("__back__");
        setShowSavePrompt(true);
        return false;
      },
    });

    return () => unregisterGuard();
  }, [shouldPromptToStore, registerGuard, unregisterGuard]);

  const requestNavigate = (path: string) => {
    if (!shouldPromptToStore) {
      navigate(path);
      return;
    }
    setTargetPath(path);
    setShowSavePrompt(true);
  };

  const handleBottomNavGuard = async (path: string) => {
    if (!shouldPromptToStore) return true;
    setTargetPath(path);
    setShowSavePrompt(true);
    return false;
  };

  const handleSaveChoice = async (save: boolean) => {
    try {
      setSavingChoice(true);
      await backendApi.safeRequest(async () => {
        if (save && pendingRecord) {
          await scanStorage.save(pendingRecord, { itemId: pendingItemId });
          toast.success("Saved to history.");
        } else if (!save) {
          toast.success("Skipped adding to history.");
        }
      });
      setPendingRecord(null);
      setPendingItemId(undefined);
      setShowSavePrompt(false);
      const nextPath = targetPath;
      setTargetPath(null);
      if (nextPath === "__back__") {
        navigate(-1);
      } else if (nextPath) {
        navigate(nextPath, { replace: true });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Failed to save scan.";
      toast.error(message);
    } finally {
      setSavingChoice(false);
    }
  };

  /* ── shared header ── */
  const Header = () => (
    <>
      <div className="safe-top" />
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl safe-x">
        <div className="px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => requestNavigate("/scan?mode=medicine")}
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 transition-colors active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <h1 className="font-display font-bold text-lg text-foreground">Medicine Analysis</h1>
          <button className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 transition-colors active:scale-95">
            <Share2 className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>
      </header>
    </>
  );

  /* ── Loading ── */
  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
          <div className="w-12 h-12 rounded-2xl bg-secondary/10 border border-secondary/20 flex items-center justify-center">
            <FlaskConical className="w-6 h-6 text-secondary" />
          </div>
          <p className="text-sm text-muted-foreground font-medium">
            {status === "searching_fda" && "Searching FDA database…"}
            {status === "searching_rxnorm" && "Checking RxNorm database…"}
            {status === "idle" && "Preparing analysis…"}
          </p>
          <p className="text-xs text-muted-foreground/60">{medicineName || barcode}</p>
        </main>
        <BottomNav />
      </div>
    );
  }

  /* ── Not found / Offline / Timeout ── */
  if (!medicine?.found || timedOut) {
    const isOffline = medicine?.offline || !navigator.onLine;
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="w-20 h-20 rounded-full bg-muted/30 flex items-center justify-center">
            <SearchX className="w-9 h-9 text-muted-foreground" />
          </motion.div>
          <h2 className="font-display font-bold text-lg text-foreground">
            {isOffline ? "No Internet Connection" : timedOut ? "Request Timed Out" : "Medicine Not Found"}
          </h2>
          <p className="text-sm text-muted-foreground max-w-xs">
            {isOffline
              ? "Please check your internet connection and try again."
              : timedOut
                ? "The search took too long. Please try again."
                : <>Could not find "<span className="text-foreground font-medium">{medicineName || barcode}</span>" in our databases.</>
            }
          </p>
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => requestNavigate("/scan?mode=medicine")} className="mt-4 px-6 py-3 rounded-xl gradient-secondary font-display font-bold text-sm text-primary-foreground flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> Try Again
          </motion.button>
        </main>
        <BottomNav />
      </div>
    );
  }

  /* ── Derived data (cleaned) ── */
  const displayName = cleanName(medicine.name);
  const uses = cleanList(medicine.uses);
  const sideEffects = cleanList(medicine.sideEffects).map((s) => shortenPhrase(s));
  const warnings = cleanList(medicine.warnings).map((s) => shortenPhrase(s));
  const interactions = cleanList(medicine.interactions).map((s) => shortenPhrase(s));
  const ingredients = cleanList(medicine.ingredients);
  const alternatives = cleanList(medicine.alternatives);
  const dosageBullets = parseDosageBullets(medicine.dosage);
  const mealTiming = getMealTiming(medicine.dosage);

  const hasManyWarnings = warnings.length > 2 || interactions.length > 3;
  const isSafe = !hasManyWarnings;

  /* ── quick tips (contextual) ── */
  const tips: string[] = [
    mealTiming,
    "Store in a cool, dry place",
    interactions.length > 0
      ? `Avoid with ${interactions.slice(0, 2).join(" & ")}`
      : "Tell your doctor about other medicines you take",
    "Do not exceed the recommended dose",
  ];

  /* ── contraindications (when NOT to use) ── */
  const contraindications = warnings.length > 0
    ? warnings.slice(0, 4)
    : [
        "Allergy to any ingredient listed",
        "Consult doctor if pregnant or nursing",
      ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Header />

      <main className="flex-1 overflow-y-auto pb-24 safe-x space-y-3.5 px-4 pt-2">

        {/* 1 — Hero */}
        <MedicineHero
          name={displayName}
          genericName={medicine.genericName || undefined}
          drugClass={medicine.drugClass || undefined}
          uses={uses}
          delay={0}
        />

        {/* 2 — Composition */}
        <MedicineSection icon={Beaker} emoji="🧪" title="Composition" delay={0.08}>
          <BulletList
            items={ingredients.length > 0 ? ingredients : ["Composition details not listed"]}
          />
        </MedicineSection>

        {/* 3 — Dosage */}
        <MedicineSection icon={Timer} emoji="💊" title="Dosage" delay={0.14}>
          <ul className="space-y-2">
            {dosageBullets.map((line, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0 mt-[7px]" />
                <span className="text-[0.875rem] text-foreground leading-snug">{line}</span>
              </li>
            ))}
          </ul>
          {/* Meal timing chip */}
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20">
            <span className="text-xs">🕐</span>
            <span className="text-xs font-semibold text-foreground/90">{mealTiming}</span>
          </div>
        </MedicineSection>

        {/* 4 — Safety & Alerts */}
        <MedicineSection
          icon={isSafe ? ShieldCheck : ShieldAlert}
          emoji="⚠️"
          title="Safety"
          iconColor={isSafe ? "text-emerald-400" : "text-amber-400"}
          borderColor={isSafe ? "border-emerald-500/20" : "border-amber-500/20"}
          delay={0.2}
        >
          {/* Status badge */}
          <div className={`rounded-xl px-4 py-3 mb-4 flex items-center gap-3 ${isSafe ? "bg-emerald-500/10" : "bg-amber-500/10"}`}>
            {isSafe ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <div>
              <p className={`font-display font-bold text-sm ${isSafe ? "text-emerald-400" : "text-amber-400"}`}>
                {isSafe ? "✔ Safe for general use" : "⚠️ Use with caution"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isSafe ? "No critical warnings found" : "Check warnings below"}
              </p>
            </div>
          </div>

          {/* Side effects */}
          {sideEffects.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Side effects</p>
              <BulletList items={sideEffects} dotColor="bg-amber-400" />
            </div>
          )}

          {/* Avoid if */}
          {(warnings.length > 0 || interactions.length > 0) && (
            <div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Avoid if</p>
              <ul className="space-y-1.5">
                {[...warnings.slice(0, 3), ...interactions.slice(0, 2)].map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-destructive shrink-0 mt-[3px]" />
                    <span className="text-[0.875rem] text-foreground leading-snug">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {sideEffects.length === 0 && warnings.length === 0 && interactions.length === 0 && (
            <p className="text-sm text-emerald-400/80">No known side effects or warnings</p>
          )}
        </MedicineSection>

        {/* 5 — When NOT to use */}
        <MedicineSection icon={Ban} emoji="🚫" title="When NOT to Use" iconColor="text-destructive" delay={0.26}>
          <ul className="space-y-1.5">
            {contraindications.map((item, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-destructive shrink-0 mt-[7px]" />
                <span className="text-[0.875rem] text-foreground leading-snug">{item}</span>
              </li>
            ))}
          </ul>
        </MedicineSection>

        {/* 6 — Quick Tips */}
        <MedicineSection icon={Lightbulb} emoji="💡" title="Quick Tips" iconColor="text-accent" delay={0.32}>
          <ul className="space-y-2">
            {tips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2.5 py-1.5 px-3 rounded-xl bg-accent/5 border border-accent/10">
                <span className="text-accent text-sm shrink-0 mt-0.5">💡</span>
                <span className="text-[0.875rem] text-foreground font-medium leading-snug">{tip}</span>
              </li>
            ))}
          </ul>
        </MedicineSection>

        {/* 7 — Quick Info (replaces AI Summary) */}
        <MedicineSection icon={Zap} emoji="📌" title="Quick Info" delay={0.38}>
          <ul className="space-y-2">
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0 mt-[7px]" />
              <span className="text-[0.875rem] text-foreground leading-snug">
                {uses.length > 0
                  ? `${displayName} helps with ${uses.slice(0, 3).map((u) => u.toLowerCase()).join(", ")}`
                  : `${displayName} is a general-purpose medicine`}
              </span>
            </li>
            {medicine.drugClass && (
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0 mt-[7px]" />
                <span className="text-[0.875rem] text-foreground leading-snug">
                  Belongs to {medicine.drugClass.toLowerCase()} category
                </span>
              </li>
            )}
            {sideEffects.length > 0 && (
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-[7px]" />
                <span className="text-[0.875rem] text-foreground leading-snug">
                  May cause {sideEffects.slice(0, 2).map((s) => s.toLowerCase()).join(", ")}
                </span>
              </li>
            )}
          </ul>

          <div className="mt-4 px-3 py-2.5 rounded-xl bg-muted/20 border border-border/30">
            <p className="text-[0.75rem] text-muted-foreground leading-relaxed">
              ⚕️ For informational purposes only — not a substitute for medical advice.
            </p>
          </div>
        </MedicineSection>

        {/* Alternatives */}
        {alternatives.length > 0 && (
          <MedicineSection icon={FlaskConical} emoji="🔄" title="Alternatives" delay={0.44}>
            <div className="flex flex-wrap gap-2">
              {alternatives.map((alt, i) => (
                <span key={i} className="px-3 py-1.5 bg-muted/20 text-foreground/70 text-xs font-semibold rounded-full border border-border/30">
                  {alt}
                </span>
              ))}
            </div>
          </MedicineSection>
        )}

        {/* Actions */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="flex gap-3 pb-4"
        >
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => requestNavigate("/scan?mode=medicine")} className="flex-1 py-3.5 rounded-xl bg-muted/30 font-display font-bold text-sm text-foreground flex items-center justify-center gap-2">
            <RotateCcw className="w-4 h-4" /> Scan Again
          </motion.button>
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => requestNavigate("/history")} className="flex-1 py-3.5 rounded-xl gradient-secondary font-display font-bold text-sm text-primary-foreground flex items-center justify-center gap-2">
            <Clock className="w-4 h-4" /> History
          </motion.button>
        </motion.div>
      </main>

      <BottomNav onBeforeNavigate={handleBottomNavGuard} />
      <AnimatePresence>
        {showSavePrompt && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end justify-center p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="w-full max-w-md rounded-2xl bg-card border border-border p-5"
            >
              <p className="font-display font-bold text-base text-foreground">Store this scan in your history?</p>
              <p className="text-sm text-muted-foreground mt-1">Are you going to use this medicine?</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { void handleSaveChoice(false); }}
                  disabled={savingChoice}
                  className="py-2.5 rounded-xl bg-muted/40 text-foreground font-semibold disabled:opacity-60"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => { void handleSaveChoice(true); }}
                  disabled={savingChoice}
                  className="py-2.5 rounded-xl gradient-secondary text-primary-foreground font-semibold disabled:opacity-60"
                >
                  Yes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AnalysisMedicine;
