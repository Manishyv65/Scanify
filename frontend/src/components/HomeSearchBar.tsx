import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X, Loader2, Apple, Pill, Clock, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { scanStorage, type ScanRecord } from "@/lib/scanStorage";
import { sanitizeSearchQuery } from "@/lib/security";

interface FoodResult {
  type: "food";
  source: "api";
  name: string;
  brand: string;
  barcode: string;
  image: string;
}

interface MedicineResult {
  type: "medicine";
  source: "api";
  name: string;
  genericName: string;
}

interface HistoryResult {
  type: "history";
  source: "local";
  record: ScanRecord;
}

type SearchResult = FoodResult | MedicineResult | HistoryResult;

// ── Persistent API result cache ──
const apiCache = new Map<string, { results: (FoodResult | MedicineResult)[]; ts: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function getCachedAPI(key: string): (FoodResult | MedicineResult)[] | null {
  const entry = apiCache.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.results;
  apiCache.delete(key);
  return null;
}

function setCachedAPI(key: string, results: (FoodResult | MedicineResult)[]) {
  apiCache.set(key, { results, ts: Date.now() });
}

interface OpenFoodFactsSearchProduct {
  product_name?: string;
  brands?: string;
  code?: string;
  image_front_small_url?: string;
}

// ── API helpers with AbortSignal ──
async function searchFoodAPI(query: string, signal?: AbortSignal): Promise<FoodResult[]> {
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=5&fields=product_name,brands,code,image_front_small_url`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    return (json.products || [])
      .filter((p: OpenFoodFactsSearchProduct) => p.product_name)
      .slice(0, 4)
      .map((p: OpenFoodFactsSearchProduct) => ({
        type: "food" as const,
        source: "api" as const,
        name: p.product_name || "",
        brand: p.brands || "",
        barcode: p.code || "",
        image: p.image_front_small_url || "",
      }));
  } catch (e) {
    if (e?.name === "AbortError") return [];
    return [];
  }
}

interface OpenFdaSearchResult {
  openfda?: {
    brand_name?: string[];
    generic_name?: string[];
  };
}

async function searchMedicineAPI(query: string, signal?: AbortSignal): Promise<MedicineResult[]> {
  try {
    const res = await fetch(
      `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encodeURIComponent(query)}"&limit=4`,
      { signal }
    );
    if (!res.ok) return [];
    const json = await res.json();
    return (json.results || []).slice(0, 4).map((r: OpenFdaSearchResult) => ({
      type: "medicine" as const,
      source: "api" as const,
      name: r.openfda?.brand_name?.[0] || query,
      genericName: r.openfda?.generic_name?.[0] || "",
    }));
  } catch (e) {
    if (e?.name === "AbortError") return [];
    return [];
  }
}

function searchLocalHistory(query: string): HistoryResult[] {
  const q = query.toLowerCase();
  return scanStorage
    .getCached(200)
    .filter((r) => r.name.toLowerCase().includes(q))
    .slice(0, 4)
    .map((record) => ({ type: "history" as const, source: "local" as const, record }));
}

// ── Component ──
const HomeSearchBar = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [localResults, setLocalResults] = useState<HistoryResult[]>([]);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const queryRef = useRef("");
  const requestGenerationRef = useRef(0);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Show local results INSTANTLY on every keystroke, debounce API calls
  const handleQueryChange = useCallback((value: string) => {
    const sanitized = sanitizeSearchQuery(value);
    setQuery(sanitized);
    const trimmed = sanitized.trim();
    const requestGeneration = ++requestGenerationRef.current;
    queryRef.current = trimmed;

    if (trimmed.length < 2) {
      setResults([]);
      setLocalResults([]);
      setLoading(false);
      setError(false);
      abortRef.current?.abort();
      clearTimeout(debounceRef.current);
      return;
    }

    // Instant local results
    const local = searchLocalHistory(trimmed);
    setLocalResults(local);
    setResults(local); // show local immediately

    // Check cache before debouncing
    const cached = getCachedAPI(trimmed.toLowerCase());
    if (cached) {
      clearTimeout(debounceRef.current);
      abortRef.current?.abort();
      const historyNames = new Set(local.map((r) => r.record.name.toLowerCase()));
      const unique = cached.filter((c) => !historyNames.has(c.name.toLowerCase()));
      setResults([...local, ...unique.slice(0, 6)]);
      setLoading(false);
      return;
    }

    // Debounced API search (300ms)
    setLoading(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchAPIResults(trimmed, local, requestGeneration);
    }, 300);
  }, []);

  const fetchAPIResults = useCallback(async (
    q: string,
    local: HistoryResult[],
    requestGeneration: number,
  ) => {
    // Abort previous request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(false);

    try {
      const [foodResults, medResults] = await Promise.all([
        searchFoodAPI(q, controller.signal),
        searchMedicineAPI(q, controller.signal),
      ]);

      if (
        controller.signal.aborted ||
        requestGenerationRef.current !== requestGeneration ||
        queryRef.current !== q
      ) return;

      const apiResults: (FoodResult | MedicineResult)[] = [...foodResults, ...medResults];
      setCachedAPI(q.toLowerCase(), apiResults);

      const historyNames = new Set(local.map((r) => r.record.name.toLowerCase()));
      const unique = apiResults.filter((r) => !historyNames.has(r.name.toLowerCase()));

      setResults([...local, ...unique.slice(0, 6)]);
    } catch {
      setError(true);
      setResults(local);
    } finally {
      if (
        !controller.signal.aborted &&
        requestGenerationRef.current === requestGeneration &&
        queryRef.current === q
      ) {
        setLoading(false);
      }
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      clearTimeout(debounceRef.current);
    };
  }, []);

  const handleResultClick = (result: SearchResult) => {
    setFocused(false);
    setQuery("");
    setResults([]);

    if (result.type === "history") {
      // Navigate to correct analysis page with the record data
      if (result.record.type === "food") {
        navigate("/analysis/food", { state: { barcode: result.record.id } });
      } else {
        navigate("/analysis/medicine", { state: { record: result.record } });
      }
    } else if (result.type === "food") {
      // Pass barcode via state so AnalysisFood can look it up
      navigate("/analysis/food", { state: { barcode: result.barcode } });
    } else {
      // Pass medicine name via state for AnalysisMedicine
      navigate("/analysis/medicine", { state: { medicineName: result.name } });
    }
  };

  const showDropdown = focused && query.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative">
      {/* Search Input */}
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border transition-all duration-200 ${
          focused
            ? "border-primary/50 bg-card shadow-md shadow-primary/5"
            : "border-border/50 bg-card/60 backdrop-blur-sm"
        }`}
      >
        <Search className={`w-[18px] h-[18px] shrink-0 transition-colors ${focused ? "text-primary" : "text-muted-foreground"}`} />
        <input
          ref={inputRef}
          type="text"
          placeholder="Search food or medicine..."
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => setFocused(true)}
          className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 outline-none"
        />
        {loading && <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />}
        {query && !loading && (
          <button
            onClick={() => { setQuery(""); setResults([]); setLocalResults([]); inputRef.current?.focus(); }}
            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-muted/50 active:scale-90 transition-all"
          >
            <X className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
        )}
      </div>

      {/* Dropdown Results */}
      <AnimatePresence>
        {showDropdown && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-border/50 bg-card shadow-xl shadow-black/10 overflow-hidden max-h-[60vh] overflow-y-auto"
          >
            {error && (
              <div className="px-4 py-3 flex items-center gap-2 text-xs text-muted-foreground border-b border-border/30">
                <AlertCircle className="w-3.5 h-3.5 text-accent" />
                <span>Couldn't reach external databases. Showing local results.</span>
              </div>
            )}

            {results.length > 0 ? (
              <div className="py-1">
                {results.map((result, i) => (
                  <button
                    key={`${result.type}-${i}`}
                    onClick={() => handleResultClick(result)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/40 active:bg-muted/60 active:scale-[0.99] transition-all text-left"
                  >
                    {result.type === "history" ? (
                      <>
                        <div className="w-9 h-9 rounded-xl bg-muted/40 flex items-center justify-center text-base shrink-0">
                          {result.record.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{result.record.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Clock className="w-3 h-3 text-muted-foreground" />
                            <span className="text-[10px] text-muted-foreground">From history</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              result.record.type === "food" ? "bg-primary/15 text-primary" : "bg-secondary/15 text-secondary"
                            }`}>
                              {result.record.type === "food" ? "Food" : "Medicine"}
                            </span>
                          </div>
                        </div>
                      </>
                    ) : result.type === "food" ? (
                      <>
                        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 overflow-hidden">
                          {result.image ? (
                            <img src={result.image} alt="" className="w-9 h-9 rounded-xl object-cover" />
                          ) : (
                            <Apple className="w-4 h-4 text-primary" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{result.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {result.brand && <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">{result.brand}</span>}
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary/15 text-primary">Food</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="w-9 h-9 rounded-xl bg-secondary/10 flex items-center justify-center shrink-0">
                          <Pill className="w-4 h-4 text-secondary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{result.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {result.genericName && <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">{result.genericName}</span>}
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-secondary/15 text-secondary">Medicine</span>
                          </div>
                        </div>
                      </>
                    )}
                  </button>
                ))}
              </div>
            ) : !loading ? (
              <div className="px-4 py-8 text-center">
                <Search className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                <p className="text-sm font-semibold text-foreground">No results found</p>
                <p className="text-xs text-muted-foreground mt-0.5">Try a different search term</p>
              </div>
            ) : null}

            {loading && results.length === 0 && (
              <div className="py-2 px-4 space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 py-2">
                    <div className="w-9 h-9 rounded-xl bg-muted/40 animate-pulse" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-2/3 bg-muted/40 rounded animate-pulse" />
                      <div className="h-2.5 w-1/3 bg-muted/30 rounded animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HomeSearchBar;
