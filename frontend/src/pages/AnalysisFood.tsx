import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, RotateCcw, Clock, AlertTriangle, Flame,
  Search, Database, Loader2, PackageX, Sparkles, Star,
  BarChart3, Microscope, Heart, ShieldCheck, CheckCircle, XCircle,
  ChevronDown, ChevronUp
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { lookupBarcode, type ProductData, type LookupStatus } from "@/lib/barcodeApi";
import { scanStorage, type ScanRecord } from "@/lib/scanStorage";
import { toast } from "sonner";
import { useNavigationGuard } from "@/contexts/NavigationGuardContext";
import { backendApi } from "@/lib/backendApi";

/* ── Helpers ── */
const gradeColors: Record<string, string> = {
  a: "text-green-400 border-green-400",
  b: "text-lime-400 border-lime-400",
  c: "text-amber-400 border-amber-400",
  d: "text-orange-400 border-orange-400",
  e: "text-red-400 border-red-400",
};
const gradeRingColors: Record<string, string> = {
  a: "stroke-green-400",
  b: "stroke-lime-400",
  c: "stroke-amber-400",
  d: "stroke-orange-400",
  e: "stroke-red-400",
};
const gradeLabels: Record<string, string> = {
  a: "Excellent", b: "Good", c: "Average", d: "Poor", e: "Bad"
};

function classifyIngredient(name: string): "good" | "moderate" | "bad" {
  const lower = name.toLowerCase();
  const badKeywords = ["artificial", "high fructose", "hydrogenated", "msg", "aspartame", "saccharin", "bha", "bht", "sodium nitrate", "sodium benzoate"];
  const moderateKeywords = ["sugar", "salt", "palm", "corn syrup", "dextrose", "maltodextrin", "starch", "colour", "color", "flavour", "flavor", "stabilizer", "emulsifier", "acidity regulator", "preservative"];
  if (badKeywords.some(k => lower.includes(k))) return "bad";
  if (moderateKeywords.some(k => lower.includes(k))) return "moderate";
  return "good";
}

function getRiskFactors(product: ProductData): string[] {
  const risks: string[] = [];
  const n = product.nutrition;
  if (parseFloat(n.sugar) > 15) risks.push("Very high sugar content");
  if (parseFloat(n.saturatedFat) > 5) risks.push("High saturated fat");
  if (parseFloat(n.sodium) > 1.5) risks.push("High sodium content");
  if (parseFloat(n.salt) > 2) risks.push("High salt content");
  if (product.novaGroup === 4) risks.push("Ultra-processed food");
  if (product.additives.length > 5) risks.push("Many additives present");
  if (product.allergens.length > 2) risks.push("Multiple allergens");
  return risks;
}

function getGoodPoints(product: ProductData): string[] {
  const goods: string[] = [];
  const n = product.nutrition;
  if (parseFloat(n.protein) > 10) goods.push("High protein content");
  if (n.fiber !== "N/A" && parseFloat(n.fiber) > 3) goods.push("Good fiber source");
  if (parseFloat(n.sodium) < 0.3) goods.push("Low sodium");
  if (parseFloat(n.sugar) < 5) goods.push("Low sugar");
  if (parseFloat(n.saturatedFat) < 1.5) goods.push("Low saturated fat");
  if (product.novaGroup <= 2 && product.novaGroup > 0) goods.push("Minimally processed");
  if (product.dietary.organic) goods.push("Organic product");
  if (goods.length === 0) goods.push("Moderate nutritional profile");
  return goods;
}

/* ── Loading Screen ── */
const LoadingScreen = ({ status }: { status: LookupStatus }) => (
  <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6">
    <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
      <Search className="w-6 h-6 text-primary" />
    </div>
    <div className="text-center space-y-2">
      <p className="font-display font-bold text-lg text-foreground">
        {status === "searching_off" ? "Searching databases…" : "Checking additional sources…"}
      </p>
      <p className="text-sm text-muted-foreground">
        {status === "searching_off" ? "Querying primary database" : "Almost there…"}
      </p>
    </div>
  </div>
);

/* ── Not Found Screen ── */
const NotFoundScreen = ({
  barcode,
  onRetry,
  offline,
}: {
  barcode: string;
  onRetry: () => void;
  offline?: boolean;
}) => (
  <div className="flex-1 flex flex-col items-center justify-center px-6 text-center relative overflow-hidden">

    {/* 🌌 Animated Background Layers */}
    <div className="absolute inset-0 pointer-events-none">
      <div className="absolute w-80 h-80 bg-primary/20 blur-3xl rounded-full top-10 left-1/2 -translate-x-1/2 animate-pulse" />
      <div className="absolute w-60 h-60 bg-purple-500/20 blur-3xl rounded-full bottom-10 right-10 animate-pulse" />
      <div className="absolute w-40 h-40 bg-blue-500/20 blur-3xl rounded-full top-1/3 left-10 animate-pulse" />
    </div>

    {/* 💎 Glass 3D Card */}
    <motion.div
      initial={{ opacity: 0, scale: 0.85, rotateX: 25 }}
      animate={{ opacity: 1, scale: 1, rotateX: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="relative z-10 w-full max-w-sm rounded-3xl p-6 backdrop-blur-xl border border-white/10 bg-white/5 shadow-[0_25px_70px_rgba(0,0,0,0.5)]"
    >

      {/* 🔍 Floating Icon */}
      <motion.div
        animate={{ y: [0, -12, 0], rotate: [0, 6, -6, 0] }}
        transition={{ repeat: Infinity, duration: 3 }}
        className="w-24 h-24 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-primary/30 to-purple-500/30 flex items-center justify-center shadow-2xl"
      >
        <PackageX className="w-12 h-12 text-white drop-shadow-xl" />
      </motion.div>

      {/* 🧠 Title */}
      <motion.h2
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-xl font-bold text-white mb-2"
      >
        {offline ? "You're Offline" : "Product Not Found"}
      </motion.h2>

      {/* 💬 Description */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
        className="text-sm text-white/70 mb-2"
      >
        {offline
          ? "Please check your connection and try again."
          : "We couldn’t locate this product in our database."}
      </motion.p>

      {/* 💥 YOUR LINE (UPGRADED STYLE) */}
      {!offline && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="mb-4 px-3 py-2 rounded-xl bg-white/10 border border-white/10 backdrop-blur-sm"
        >
          <p className="text-xs text-white/80 font-medium">
            🙏 Sorry for the inconvenience caused.  
            <br />
            <span className="text-primary font-semibold">
              This issue will be resolved very soon.
            </span>
          </p>
        </motion.div>
      )}

      {/* 🚀 Trust Line */}
      {!offline && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="text-xs text-primary font-semibold mb-4"
        >
          🚀 Our system is learning fast — it may appear shortly.
        </motion.p>
      )}

      {/* 🔢 Barcode */}
      {!offline && (
        <div className="mb-5">
          <span className="px-3 py-1 rounded-full bg-white/10 text-xs text-white/60 font-mono">
            {barcode}
          </span>
        </div>
      )}

      {/* ⚡ Action Button */}
      <motion.button
        whileTap={{ scale: 0.92 }}
        whileHover={{ scale: 1.05 }}
        onClick={onRetry}
        className="w-full py-3 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 relative overflow-hidden"
        style={{
          background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
        }}
      >
        {/* shimmer */}
        <span className="absolute inset-0 bg-white/10 animate-[shimmer_2s_infinite]" />
        <RotateCcw className="w-4 h-4 relative z-10" />
        <span className="relative z-10">
          {offline ? "Retry" : "Scan Again"}
        </span>
      </motion.button>
    </motion.div>

    {/* ✨ Floating Particles */}
    <motion.div
      className="absolute bottom-10 flex gap-2"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.4 }}
    >
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className="w-2 h-2 rounded-full bg-primary"
          animate={{
            y: [0, -12, 0],
            opacity: [0.3, 1, 0.3],
          }}
          transition={{
            duration: 1.5,
            repeat: Infinity,
            delay: i * 0.2,
          }}
        />
      ))}
    </motion.div>
  </div>
);

/* ── Section Card ── */
const SectionCard = ({ icon, iconBg, title, children, delay = 0 }: {
  icon: React.ReactNode; iconBg: string; title: string; children: React.ReactNode; delay?: number;
}) => (
  <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="px-4 mt-5">
    <div className="rounded-2xl bg-card/80 border border-border/50 backdrop-blur-sm p-5">
      <div className="flex items-center gap-3 mb-4">
        <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center`}>{icon}</div>
        <h3 className="font-display font-bold text-base text-foreground">{title}</h3>
      </div>
      {children}
    </div>
  </motion.div>
);

/* ── Nutrition Grid Item ── */
const NutriCell = ({ label, value, unit, color = "text-primary" }: { label: string; value: string; unit: string; color?: string }) => (
  <div className="rounded-xl bg-muted/15 border border-border/30 p-3">
    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">{label}</p>
    <p className={`font-display font-bold text-xl ${color}`}>{value}</p>
    <p className="text-[10px] text-muted-foreground">{unit}</p>
  </div>
);

/* ── Main Component ── */
const AnalysisFood = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const barcode = location.state?.barcode as string | undefined;
  const existingRecord = location.state?.record as ScanRecord | undefined;

  const [status, setStatus] = useState<LookupStatus>("idle");
  const [product, setProduct] = useState<(ProductData & { offline?: boolean }) | null>(null);
  const [showAllIngredients, setShowAllIngredients] = useState(false);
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

  useEffect(() => {
    if (existingRecord) {
      const cachedProduct: ProductData = {
        name: existingRecord.name,
        brand: "",
        image: "",
        barcode: barcode || existingRecord.id,
        category: existingRecord.type === "food" ? "Food" : "Unknown",
        nutrition: {
          calories: existingRecord.details.calories ?? 0,
          protein: existingRecord.details.protein ?? "0",
          carbs: existingRecord.details.carbs ?? "0",
          fat: existingRecord.details.fat ?? "0",
          fiber: "N/A",
          sugar: "0",
          sodium: "0",
          saturatedFat: "0",
          salt: "0",
          healthScore: existingRecord.details.healthScore ?? 0,
        },
        allergens: existingRecord.details.allergens ?? [],
        ingredients: existingRecord.details.ingredients ?? [],
        ingredientsText: (existingRecord.details.ingredients ?? []).join(", "),
        additives: [],
        novaGroup: 0,
        nutriscoreGrade: "",
        labels: [],
        dietary: {
          vegetarian: null,
          vegan: null,
          glutenFree: null,
          dairyFree: null,
          nutFree: null,
          organic: false,
        },
        found: true,
      };
      setTimedOut(false);
      setStatus("done");
      setProduct(cachedProduct);
      setPendingRecord(null);
      setPendingItemId(undefined);
      return;
    }

    if (!barcode) { navigate("/scan?mode=food"); return; }
    fetchProduct(barcode);
  }, [barcode, existingRecord, navigate]);

  const fetchProduct = async (code: string) => {
    let active = true;
    const requestId = ++requestIdRef.current;
    setProduct(null);
    setStatus("searching_off");
    setTimedOut(false);
    setPendingRecord(null);
    setPendingItemId(undefined);
    setTargetPath(null);
    setShowSavePrompt(false);

    const safetyTimeout = setTimeout(() => {
      active = false;
      if (!mountedRef.current || requestIdRef.current !== requestId) return;
      setTimedOut(true);
      setStatus("not_found");
    }, 15000);

    try {
      const data = await lookupBarcode(code, { onStatusChange: setStatus });
      clearTimeout(safetyTimeout);
      if (!mountedRef.current || !active || requestIdRef.current !== requestId) return;
      if (data.found) {
        const record: ScanRecord = {
          id: `scan_${Date.now()}`,
          timestamp: Date.now(),
          name: data.name,
          type: "food",
          score: `${data.nutrition.healthScore}/100`,
          icon: "🍽️",
          details: {
            calories: data.nutrition.calories,
            protein: data.nutrition.protein,
            carbs: data.nutrition.carbs,
            fat: data.nutrition.fat,
            sugar: data.nutrition.sugar,
            fiber: data.nutrition.fiber,
            sodium: data.nutrition.sodium,
            saturatedFat: data.nutrition.saturatedFat,
            salt: data.nutrition.salt,
            healthScore: data.nutrition.healthScore,
            allergens: data.allergens,
            ingredients: data.ingredients,
          },
        };
        setPendingRecord(record);
        setPendingItemId(code);
      }
      setProduct(data);
    } catch (err) {
      clearTimeout(safetyTimeout);
      if (!mountedRef.current || !active || requestIdRef.current !== requestId) return;
      void err;
      setStatus("not_found");
    }
  };

  const isLoading = status === "searching_off" || status === "searching_fallback";
  const notFound = status === "not_found" || (product && !product.found);

  const n = product?.nutrition;
  const healthScore = n?.healthScore || 0;
  const grade = product?.nutriscoreGrade?.toLowerCase() || "";
  const gradeColorClass = gradeColors[grade] || "text-muted-foreground border-muted-foreground";
  const gradeRingClass = gradeRingColors[grade] || "stroke-muted-foreground";

  const risks = product ? getRiskFactors(product) : [];
  const goods = product ? getGoodPoints(product) : [];

  const classifiedIngredients = product?.ingredients.map(ing => ({
    name: ing,
    rating: classifyIngredient(ing)
  })) || [];

  const visibleIngredients = showAllIngredients ? classifiedIngredients : classifiedIngredients.slice(0, 6);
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
      if (save && pendingRecord) {
        await backendApi.safeRequest(() => scanStorage.save(pendingRecord, { itemId: pendingItemId }));
        toast.success("Saved to history.");
      } else if (!save) {
        toast.success("Skipped adding to history.");
      }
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

  if (!barcode && !existingRecord) {
    return <Navigate to="/scan?mode=food" replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="safe-top" />

      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl safe-x">
        <div className="px-4 py-3 flex items-center justify-between">
          <button onClick={() => requestNavigate("/scan?mode=food")} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-muted/50 transition-colors active:scale-95">
            <ArrowLeft className="w-5 h-5 text-foreground" />
          </button>
          <h1 className="font-display font-bold text-lg text-foreground">Food Analysis</h1>
          <div className="w-10" />
        </div>
      </header>

      {isLoading && <LoadingScreen status={status} />}
      {!isLoading && (notFound || timedOut) && <NotFoundScreen barcode={barcode} onRetry={() => requestNavigate("/scan?mode=food")} offline={product?.offline || !navigator.onLine} />}

      {!isLoading && product && product.found && (
        <main className="flex-1 overflow-y-auto pb-24 safe-x">

          {/* ─── Verdict Banner (shown first) ─── */}
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: "easeOut" }} className="px-4 pt-3">
            <div className={`rounded-3xl p-5 text-center relative overflow-hidden ${
              healthScore >= 70 ? "bg-green-500/15 border border-green-500/30" :
              healthScore >= 40 ? "bg-amber-500/15 border border-amber-500/30" :
              "bg-red-500/15 border border-red-500/30"
            }`}>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
                className={`w-16 h-16 rounded-full mx-auto mb-3 flex items-center justify-center ${
                  healthScore >= 70 ? "bg-green-500/20" : healthScore >= 40 ? "bg-amber-500/20" : "bg-red-500/20"
                }`}
              >
                <span className="text-3xl">{healthScore >= 70 ? "✅" : healthScore >= 40 ? "⚠️" : "❌"}</span>
              </motion.div>
              <p className={`font-display font-black text-2xl ${
                healthScore >= 70 ? "text-green-400" : healthScore >= 40 ? "text-amber-400" : "text-red-400"
              }`}>
                {healthScore >= 70 ? "Healthy Choice" : healthScore >= 40 ? "Moderate" : "Avoid"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {healthScore >= 70 ? "This product has good nutritional value" :
                 healthScore >= 40 ? "Consume in moderation" :
                 "This product has concerning nutritional values"}
              </p>
            </div>
          </motion.div>

          {/* Product Hero */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="px-4 mt-4">
            <div className="rounded-3xl gradient-primary glow-primary p-5 relative overflow-hidden">
              <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-primary-foreground/10" />
              <div className="relative flex items-center gap-4">
                {product.image ? (
                  <img src={product.image} alt={product.name} className="w-20 h-20 rounded-2xl object-cover bg-primary-foreground/20 shadow-lg" />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-primary-foreground/20 flex items-center justify-center text-4xl">🍽️</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-display font-bold text-lg text-primary-foreground leading-tight truncate">{product.name}</p>
                  {product.brand && <p className="text-sm text-primary-foreground/70 mt-0.5 truncate">{product.brand}</p>}
                  <p className="text-xs text-primary-foreground/50 font-mono mt-1">{barcode}</p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* ─── Section 1: Nutrition Score Analysis ─── */}
          <SectionCard icon={<Star className="w-5 h-5 text-amber-400" />} iconBg="bg-amber-500/20" title="Nutrition Score Analysis" delay={0.1}>
            {/* Grade Ring */}
            <div className="flex flex-col items-center mb-5">
              <div className="relative w-36 h-36">
                <svg className="w-36 h-36 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="hsl(var(--muted)/0.2)" strokeWidth="6" />
                  <motion.circle cx="50" cy="50" r="42" fill="none" className={gradeRingClass}
                    strokeWidth="6" strokeLinecap="round" strokeDasharray={264}
                    initial={{ strokeDashoffset: 264 }}
                    animate={{ strokeDashoffset: 264 - (264 * healthScore) / 100 }}
                    transition={{ duration: 1.5, ease: "easeOut", delay: 0.3 }} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className={`font-display font-black text-5xl ${gradeColors[grade]?.split(" ")[0] || "text-foreground"}`}>
                    {grade ? grade.toUpperCase() : "?"}
                  </span>
                </div>
              </div>
              <p className="text-sm font-bold text-muted-foreground mt-2">Overall Nutritional Quality Rating</p>

              {/* Gradient Bar */}
              <div className="w-full mt-4">
                <div className="relative h-2.5 rounded-full overflow-hidden" style={{ background: "linear-gradient(to right, #ef4444, #f97316, #eab308, #84cc16, #22c55e)" }}>
                  <motion.div className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-foreground border-2 border-background shadow-lg"
                    initial={{ left: "0%" }}
                    animate={{ left: `${healthScore}%` }}
                    transition={{ duration: 1.2, ease: "easeOut", delay: 0.5 }}
                    style={{ marginLeft: "-8px" }} />
                </div>
                <div className="flex justify-between mt-1.5">
                  {["Very Bad", "Bad", "Good", "Very Good", "Excellent"].map(l => (
                    <span key={l} className="text-[9px] text-muted-foreground">{l}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Stat Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-muted/15 border border-border/30 p-4 text-center">
                <p className="font-display font-black text-2xl text-green-400">{healthScore}</p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-1">Health Score</p>
              </div>
              <div className="rounded-xl bg-muted/15 border border-border/30 p-4 text-center">
                <p className="font-display font-black text-2xl text-foreground">{risks.length}</p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-1">Risk Factors</p>
              </div>
              <div className="rounded-xl bg-muted/15 border border-border/30 p-4 text-center">
                <p className="font-display font-black text-2xl text-primary">{goods.length}</p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-1">Benefits</p>
              </div>
              <div className="rounded-xl bg-muted/15 border border-border/30 p-4 text-center">
                <p className="font-display font-black text-2xl text-accent">{product.ingredients.length}</p>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mt-1">Ingredients</p>
              </div>
            </div>
          </SectionCard>

          {/* ─── Section 2: Complete Nutritional Breakdown ─── */}
          <SectionCard icon={<BarChart3 className="w-5 h-5 text-primary" />} iconBg="bg-primary/20" title="Complete Nutritional Breakdown" delay={0.2}>
            <div className="grid grid-cols-2 gap-3">
              <NutriCell label="Calories" value={`${n?.calories || 0}`} unit="kcal" color="text-primary" />
              <NutriCell label="Total Fat" value={n?.fat || "0"} unit="g" color="text-primary" />
              <NutriCell label="Saturated Fat" value={n?.saturatedFat || "0"} unit="g" color="text-primary" />
              <NutriCell label="Carbohydrates" value={n?.carbs || "0"} unit="g" color="text-green-400" />
              <NutriCell label="Sugars" value={n?.sugar || "0"} unit="g" color="text-amber-400" />
              <NutriCell label="Fiber" value={n?.fiber || "N/A"} unit="g" color="text-primary" />
              <NutriCell label="Proteins" value={n?.protein || "0"} unit="g" color="text-primary" />
              <NutriCell label="Salt" value={n?.salt || "0"} unit="g" color="text-primary" />
              <div className="col-span-2">
                <NutriCell label="Sodium" value={n?.sodium || "0"} unit="g" color="text-amber-400" />
              </div>
            </div>
          </SectionCard>

          {/* ─── Section 3: Deep Ingredient Analysis ─── */}
          {product.ingredientsText && (
            <SectionCard icon={<Microscope className="w-5 h-5 text-purple-400" />} iconBg="bg-purple-500/20" title="Deep Ingredient Analysis" delay={0.3}>
              <div className="mb-4">
                <p className="text-xs font-bold text-foreground mb-2">Raw Ingredients List</p>
                <div className="rounded-xl bg-muted/10 border border-border/30 p-4">
                  <p className="text-sm text-muted-foreground leading-relaxed">{product.ingredientsText}</p>
                </div>
              </div>

              {/* Classified Ingredients */}
              <div className="space-y-2.5">
                {visibleIngredients.map((ing, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl bg-muted/10 border border-border/30 px-4 py-3">
                    <span className="text-sm text-foreground flex-1 mr-3">{ing.name}</span>
                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase flex items-center gap-1 shrink-0 ${
                      ing.rating === "good" ? "bg-green-500/20 text-green-400" :
                      ing.rating === "moderate" ? "bg-amber-500/20 text-amber-400" :
                      "bg-red-500/20 text-red-400"
                    }`}>
                      {ing.rating === "good" ? "✓" : ing.rating === "moderate" ? "△" : "✕"} {ing.rating}
                    </span>
                  </div>
                ))}
              </div>
              {classifiedIngredients.length > 6 && (
                <button onClick={() => setShowAllIngredients(!showAllIngredients)}
                  className="mt-3 w-full flex items-center justify-center gap-1.5 text-xs font-bold text-primary py-2">
                  {showAllIngredients ? <><ChevronUp className="w-3.5 h-3.5" /> Show Less</> : <><ChevronDown className="w-3.5 h-3.5" /> Show All ({classifiedIngredients.length})</>}
                </button>
              )}
            </SectionCard>
          )}

          {/* ─── Section 4: Allergen Warnings ─── */}
          {product.allergens.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="px-4 mt-5">
              <div className="rounded-2xl bg-destructive/10 border border-destructive/20 p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-destructive/20 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                  </div>
                  <h3 className="font-display font-bold text-base text-foreground">Allergen Warnings</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.allergens.map((a) => (
                    <span key={a} className="px-3 py-1.5 bg-destructive/20 text-destructive text-xs font-bold rounded-full border border-destructive/30">
                      ⚠️ {a}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ─── Section 5: Dietary Compatibility ─── */}
          <SectionCard icon={<Heart className="w-5 h-5 text-pink-400" />} iconBg="bg-pink-500/20" title="Dietary Compatibility Check" delay={0.4}>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Vegetarian", value: product.dietary.vegetarian, emoji: "🌱", yesText: "No meat or fish ingredients detected", noText: "Contains meat or fish products" },
                { label: "Vegan", value: product.dietary.vegan, emoji: "🌿", yesText: "No animal products detected", noText: "Contains animal products or derivatives" },
                { label: "Gluten-Free", value: product.dietary.glutenFree, emoji: "🌾", yesText: "No gluten-containing ingredients found", noText: "Contains gluten ingredients" },
                { label: "Dairy-Free", value: product.dietary.dairyFree, emoji: "🥛", yesText: "No dairy or milk detected", noText: "Contains dairy or milk derivatives" },
                { label: "Nut-Free", value: product.dietary.nutFree, emoji: "🥜", yesText: "No nuts or nut products found", noText: "Contains nuts or nut products" },
                { label: "Organic", value: product.dietary.organic, emoji: "🍃", yesText: "Organic certification found", noText: "No organic certification mentioned" },
              ].map((item) => {
                const isPositive = item.value === true;
                return (
                  <div key={item.label} className="rounded-xl bg-muted/10 border border-border/30 p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-lg">{item.emoji}</span>
                      <span className="text-xs font-bold text-foreground">{item.label}</span>
                      {isPositive ? (
                        <CheckCircle className="w-4 h-4 text-green-400 ml-auto" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400 ml-auto" />
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-snug">
                      {isPositive ? item.yesText : item.noText}
                    </p>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* ─── Section 6: Smart Health Summary ─── */}
          <SectionCard icon={<Sparkles className="w-5 h-5 text-primary" />} iconBg="bg-primary/20" title="Smart Health Summary" delay={0.45}>
            <span className="px-2.5 py-1 rounded-full bg-primary/20 text-primary text-[10px] font-black uppercase mb-4 inline-block">AI Analysis</span>

            {risks.length > 0 && (
              <div className="rounded-xl bg-red-500/10 border-l-4 border-red-500 p-4 mb-3">
                <p className="text-sm font-bold text-red-400 flex items-center gap-2 mb-2">🚨 Main Risks</p>
                <ul className="space-y-1">
                  {risks.map((r, i) => (
                    <li key={i} className="text-xs text-muted-foreground">• {r}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-xl bg-green-500/10 border-l-4 border-green-500 p-4 mb-4">
              <p className="text-sm font-bold text-green-400 flex items-center gap-2 mb-2">✅ Good Points</p>
              <ul className="space-y-1">
                {goods.map((g, i) => (
                  <li key={i} className="text-xs text-muted-foreground">• {g}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-start gap-2 mt-3 p-3 rounded-xl bg-muted/10">
              <ShieldCheck className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                <strong>Medical Disclaimer:</strong> This analysis is for informational purposes only and should not replace professional medical advice. Always consult with a qualified healthcare provider before making dietary changes.
              </p>
            </div>
          </SectionCard>

          {/* Actions */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="px-4 mt-5 mb-4 flex gap-3">
            <motion.button whileTap={{ scale: 0.96 }} onClick={() => requestNavigate("/scan?mode=food")}
              className="flex-1 py-3.5 rounded-xl bg-muted/30 font-display font-bold text-sm text-foreground flex items-center justify-center gap-2">
              <RotateCcw className="w-4 h-4" /> Scan Again
            </motion.button>
            <motion.button whileTap={{ scale: 0.96 }} onClick={() => requestNavigate("/history")}
              className="flex-1 py-3.5 rounded-xl gradient-primary font-display font-bold text-sm text-primary-foreground flex items-center justify-center gap-2">
              <Clock className="w-4 h-4" /> History
            </motion.button>
          </motion.div>
        </main>
      )}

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
              <p className="text-sm text-muted-foreground mt-1">Are you going to eat this item?</p>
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
                  className="py-2.5 rounded-xl gradient-primary text-primary-foreground font-semibold disabled:opacity-60"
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

export default AnalysisFood;
