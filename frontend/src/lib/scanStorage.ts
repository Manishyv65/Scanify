import { backendApi, type BackendScanRecord, type ScanQuotaSnapshot, type SummaryReport } from "@/lib/backendApi";

export interface ScanRecord {
  id: string;
  name: string;
  type: "food" | "medicine";
  score: string;
  icon: string;
  timestamp: number;
  details: {
    calories?: number;
    protein?: string;
    carbs?: string;
    fat?: string;
    sugar?: string;
    fiber?: string;
    sodium?: string;
    cholesterol?: string;
    saturatedFat?: string;
    salt?: string;
    allergens?: string[];
    dosage?: string;
    sideEffects?: string[];
    interactions?: string[];
    healthScore?: number;
    ingredients?: string[];
  };
}

const defaultSummary: SummaryReport = {
  totalScans: 0,
  foodScans: 0,
  medicineScans: 0,
};

let scanCache: ScanRecord[] = [];
const cachedSlicesByLimit = new Map<number, ScanRecord[]>();
let cacheGeneration = 0;

type ScanCacheListener = () => void;
const scanCacheListeners = new Set<ScanCacheListener>();

function updateScanCache(records: ScanRecord[]) {
  scanCache = records;
  cachedSlicesByLimit.clear();
  scanCacheListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore listener failures to keep cache updates resilient.
    }
  });
}

function toScanRecord(record: BackendScanRecord): ScanRecord {
  return {
    id: record.id,
    name: record.name,
    type: record.type,
    score: record.score,
    icon: record.icon,
    timestamp: Number(record.timestamp),
    details: (record.details ?? {}) as ScanRecord["details"],
  };
}

export type LocalSummary = SummaryReport;

export type LocalNutritionTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  sugar: number;
  fiber: number;
  sodium: number;
  cholesterol: number;
  saturatedFat: number;
  salt: number;
};

export type LocalPeriodReport = {
  totalScans: number;
  foodScans: number;
  medicineScans: number;
  nutrition: LocalNutritionTotals;
  ingredients: { ingredient: string; count: number }[];
};

const emptyNutrition = (): LocalNutritionTotals => ({
  calories: 0,
  protein: 0,
  carbs: 0,
  fats: 0,
  sugar: 0,
  fiber: 0,
  sodium: 0,
  cholesterol: 0,
  saturatedFat: 0,
  salt: 0,
});

const toNumber = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const match = value.match(/-?\d+(\.\d+)?/);
  if (!match) return 0;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : 0;
};

function isSameLocalDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function computeSummaryFromScans(scans: ScanRecord[]): LocalSummary {
  let food = 0;
  let med = 0;
  scans.forEach((s) => {
    if (s.type === "food") food += 1;
    else med += 1;
  });
  return { totalScans: scans.length, foodScans: food, medicineScans: med };
}

export function computePeriodReportFromScans(scans: ScanRecord[]): LocalPeriodReport {
  const nutrition = emptyNutrition();
  let food = 0;
  let med = 0;
  const ingredientCounts = new Map<string, number>();

  scans.forEach((s) => {
    if (s.type === "food") food += 1;
    else med += 1;

    const d = s.details ?? {};
    nutrition.calories += toNumber(d.calories);
    nutrition.protein += toNumber(d.protein);
    nutrition.carbs += toNumber(d.carbs);
    nutrition.fats += toNumber(d.fat);
    nutrition.sugar += toNumber(d.sugar);
    nutrition.fiber += toNumber(d.fiber);
    nutrition.sodium += toNumber(d.sodium);
    nutrition.cholesterol += toNumber(d.cholesterol);
    nutrition.saturatedFat += toNumber(d.saturatedFat);
    nutrition.salt += toNumber(d.salt);

    const ingredients = Array.isArray(d.ingredients) ? d.ingredients : [];
    ingredients.forEach((raw) => {
      const key = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!key) return;
      ingredientCounts.set(key, (ingredientCounts.get(key) ?? 0) + 1);
    });
  });

  const ingredients = Array.from(ingredientCounts.entries())
    .map(([ingredient, count]) => ({ ingredient, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50);

  return {
    totalScans: scans.length,
    foodScans: food,
    medicineScans: med,
    nutrition,
    ingredients,
  };
}

export function sliceScansForToday(scans: ScanRecord[], now = Date.now()): ScanRecord[] {
  return scans.filter((s) => isSameLocalDay(s.timestamp, now));
}

export function sliceScansForThisWeek(scans: ScanRecord[], now = Date.now()): ScanRecord[] {
  const end = new Date(now);
  const start = new Date(now);
  start.setDate(end.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  const startMs = start.getTime();
  return scans.filter((s) => s.timestamp >= startMs && s.timestamp <= now);
}

export function sliceScansForThisMonth(scans: ScanRecord[], now = Date.now()): ScanRecord[] {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
  return scans.filter((s) => s.timestamp >= start && s.timestamp <= now);
}

export const scanStorage = {
  clearCache(): void {
    cacheGeneration += 1;
    updateScanCache([]);
  },

  async getAll(limit = 120): Promise<ScanRecord[]> {
    const generation = cacheGeneration;
    const records = await backendApi.getScans(limit);
    const mapped = records.map(toScanRecord);
    if (generation === cacheGeneration) {
      updateScanCache(mapped);
    }
    return mapped;
  },

  getCached(limit = 120): ScanRecord[] {
    if (limit >= scanCache.length) {
      return scanCache;
    }
    const existing = cachedSlicesByLimit.get(limit);
    if (existing) {
      return existing;
    }
    const nextSlice = scanCache.slice(0, limit);
    cachedSlicesByLimit.set(limit, nextSlice);
    return nextSlice;
  },

  subscribeLocal(listener: ScanCacheListener) {
    scanCacheListeners.add(listener);
    return () => {
      scanCacheListeners.delete(listener);
    };
  },

  subscribe(
    onScans: (records: ScanRecord[]) => void,
    onError?: (error: Error) => void,
    limit = 120,
  ) {
    const generation = cacheGeneration;
    return backendApi.streamScans(
      (records) => {
        if (generation !== cacheGeneration) return;
        const mapped = records.map(toScanRecord);
        updateScanCache(mapped);
        onScans(mapped);
      },
      onError,
      limit,
    );
  },

  async getById(id: string): Promise<ScanRecord | undefined> {
    const records = await this.getAll(200);
    return records.find((scan) => scan.id === id);
  },

  async save(record: ScanRecord, options?: { itemId?: string }): Promise<void> {
    const generation = cacheGeneration;
    await backendApi.recordScan({
      idempotencyKey: record.id,
      itemId: options?.itemId ?? record.name,
      type: record.type,
      name: record.name,
      score: record.score,
      icon: record.icon,
      details: record.details,
      timestamp: record.timestamp,
    });
    if (generation === cacheGeneration) {
      updateScanCache([record, ...scanCache.filter((cached) => cached.id !== record.id)]);
    }
  },

  async delete(id: string): Promise<void> {
    const generation = cacheGeneration;
    await backendApi.deleteScan(id);
    if (generation === cacheGeneration) {
      updateScanCache(scanCache.filter((record) => record.id !== id));
    }
  },

  async clear(): Promise<void> {
    const generation = cacheGeneration;
    await backendApi.clearScans();
    if (generation === cacheGeneration) {
      updateScanCache([]);
    }
  },

  async getByType(type: "food" | "medicine"): Promise<ScanRecord[]> {
    const records = await this.getAll(200);
    return records.filter((record) => record.type === type);
  },

  async getSummary(): Promise<SummaryReport> {
    try {
      const summary = await backendApi.getSummary();
      if (typeof window !== "undefined") {
        localStorage.setItem("scanify-summary-snapshot", JSON.stringify(summary));
      }
      return summary;
    } catch {
      return this.getSummarySnapshot();
    }
  },

  getSummarySnapshot(): SummaryReport {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("scanify-summary-snapshot");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          return defaultSummary;
        }
      }
    }
    return defaultSummary;
  },

  async getDailyReport(date?: string) {
    return backendApi.getDailyReport(date);
  },

  async getWeeklyReport(week?: string) {
    return backendApi.getWeeklyReport(week);
  },

  async getMonthlyReport(month?: string) {
    return backendApi.getMonthlyReport(month);
  },

  async getScanQuota(): Promise<ScanQuotaSnapshot> {
    return backendApi.getScanQuota();
  },

  subscribeScanQuota(onQuota: (quota: ScanQuotaSnapshot) => void, onError?: (error: Error) => void) {
    return backendApi.streamScanQuota(onQuota, onError);
  },

  async purgeDemo(): Promise<void> {
    // No-op: legacy demo purge retained for compatibility.
  },
};

export function timeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
