export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  metadata: {
    creationTime: string | null;
    lastSignInTime: string | null;
  };
}

export interface UserSettings {
  theme: "dark" | "light";
  notifPush: boolean;
  notifExpiry: boolean;
  dietaryPrefs: string[];
  hasCompletedOnboarding: boolean;
  physicalMetrics?: {
    weight: string;
    height: string;
    age: string;
    gender: string;
  };
  healthConditions?: string[];
  allergies?: string[];
}

export interface BackendScanRecord {
  id: string;
  userId: string;
  itemId: string;
  timestamp: number;
  type: "food" | "medicine";
  name: string;
  score: string;
  icon: string;
  details?: Record<string, unknown>;
}

export interface SummaryReport {
  totalScans: number;
  foodScans: number;
  medicineScans: number;
}

export interface DailyReport extends SummaryReport {
  date: string;
  hourlyBreakdown: Record<string, number>;
}

export interface WeeklyReport extends SummaryReport {
  week: string;
}

export interface MonthlyReport extends SummaryReport {
  month: string;
}

export interface NutritionBreakdown {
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
}

export interface IngredientEntry {
  ingredient: string;
  count: number;
}

export interface PremiumReportData extends SummaryReport {
  nutrition: NutritionBreakdown;
  ingredients: IngredientEntry[];
}

export interface PremiumDailyReport extends PremiumReportData {
  date: string;
  hourlyBreakdown: Record<string, number>;
}

export interface PremiumWeeklyReport extends PremiumReportData {
  week: string;
}

export interface PremiumMonthlyReport extends PremiumReportData {
  month: string;
}

export type SubscriptionStatus = "free" | "pro" | "expired";

/** Server-reported Google Play Billing config readiness (optional on SSE payloads; preserved client-side). */
export interface PlayBillingReadiness {
  checkoutReady: boolean;
  webhookReady: boolean;
  missingServiceAccount: boolean;
  missingRtdnServiceAccountEmail: boolean;
  plans: {
    monthly: { productId: string; basePlanId: string };
    yearly: { productId: string; basePlanId: string };
  };
}

export interface SubscriptionSnapshot {
  status: SubscriptionStatus;
  planType: "monthly" | "yearly" | null;
  startDate: number | null;
  expiryDate: number | null;
  transactionId: string | null;
  orderId: string | null;
  purchaseToken: string | null;
  productId: string | null;
  basePlanId: string | null;
  currentPeriodStart: number | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  lastPaymentStatus: string | null;
  updatedAt: unknown;
  payments?: PlayBillingReadiness;
}

export interface ScanQuotaSnapshot {
  freeLimit: number;
  usedScans: number;
  remainingScans: number | null;
  subscriptionStatus: "free" | "pro" | "expired";
  monthKey: string;
  lastResetDate: string;
  unlimited: boolean;
}

const DEFAULT_BACKEND_URL = "https://scanify-backend-l2wj.onrender.com";
const DEFAULT_BACKEND_HOST = "scanify-backend-l2wj.onrender.com";
const API_DEBUG_LOGS = import.meta.env.VITE_DEBUG_API === "true";
const ACCESS_TOKEN_STORAGE_KEY = "scanify_access_token";

function isNativeRuntime(): boolean {
  const maybeCapacitor = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(maybeCapacitor?.isNativePlatform?.());
}

function normalizeBaseUrl(value?: string): string {
  const raw = (value ?? "").trim();
  const typoSafe = raw
    .replace(/onrendey\.com/gi, "onrender.com")
    .replace(/onrender\.con/gi, "onrender.com");
  const resolved = typoSafe.length > 0 ? typoSafe : DEFAULT_BACKEND_URL;

  try {
    const parsed = new URL(resolved);
    const hostname = parsed.hostname.toLowerCase();
    const isLocalhostLike =
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";

    // Android/iOS app builds cannot call localhost backend endpoints.
    if (isNativeRuntime() && isLocalhostLike) {
      return DEFAULT_BACKEND_URL;
    }

    if (isNativeRuntime() && parsed.protocol !== "https:") {
      return DEFAULT_BACKEND_URL;
    }

    // Pin release mobile builds to the canonical backend host to avoid
    // future env typos causing DNS failures like "onrendey.com".
    if (import.meta.env.PROD && isNativeRuntime() && hostname !== DEFAULT_BACKEND_HOST) {
      return DEFAULT_BACKEND_URL;
    }

    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return DEFAULT_BACKEND_URL;
  }
}

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_BACKEND_URL);
const REQUEST_TIMEOUT_MS = 15000;
let inMemoryAccessToken: string | null = null;

function canUseLocalStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function setAccessToken(token: string | null): void {
  const next = token && token.trim().length > 0 ? token.trim() : null;
  inMemoryAccessToken = next;
  if (!canUseLocalStorage()) return;
  if (next) {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, next);
  } else {
    window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  }
}

export function getAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (!canUseLocalStorage()) return null;
  const stored = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  if (!stored) return null;
  inMemoryAccessToken = stored;
  return stored;
}

export function clearAccessToken(): void {
  setAccessToken(null);
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function requestWithRetry<T>(path: string, init: RequestInit, retries = 2): Promise<T> {
  let lastError: unknown;
  const requestUrl = `${API_BASE_URL}${path}`;
  const method = (init.method ?? "GET").toUpperCase();
  const maxRetries = ["GET", "HEAD", "OPTIONS"].includes(method) ? retries : 0;

  if (API_DEBUG_LOGS) {
    console.info("[backendApi] request", {
      url: requestUrl,
      method: init.method ?? "GET",
      hasBody: Boolean(init.body),
    });
  }

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const token = getAccessToken();
      const response = await fetchWithTimeout(requestUrl, {
        credentials: "include",
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init.headers ?? {}),
        },
      });

      if (response.status === 401) {
        throw new Error("UNAUTHORIZED");
      }

      const body = (await response.json().catch(() => null)) as
        | {
            success?: boolean;
            data?: T;
            error?: { message?: string };
          }
        | null;

      if (!response.ok || !body?.success) {
        const message = body?.error?.message ?? `Request failed (${response.status}).`;
        throw new Error(message);
      }

      if (API_DEBUG_LOGS) {
        console.info("[backendApi] response", {
          url: requestUrl,
          status: response.status,
          ok: response.ok,
        });
      }

      return body.data as T;
    } catch (error) {
      if (error instanceof Error && error.message === "UNAUTHORIZED") {
        // Do not retry on 401, let the auth provider handle session refresh
        throw error;
      }

      if (error instanceof DOMException && error.name === "AbortError") {
        lastError = new Error(`Request timed out (${requestUrl}). Please check internet or backend URL.`);
      } else {
        const reason = error instanceof Error ? error.message : String(error);
        lastError = new Error(reason);
      }
      if (attempt === maxRetries) {
        break;
      }
      if (API_DEBUG_LOGS) {
        console.warn("[backendApi] retry", {
          url: requestUrl,
          attempt: attempt + 1,
        });
      }
      await sleep(120 * 2 ** attempt);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Unexpected network error.");
}

export const backendApi = {
  // Safe Wrapper for all calls
  async safeRequest<T>(requestFn: () => Promise<T>): Promise<T> {
    try {
      return await requestFn();
    } catch (error) {
      console.error("[backendApi] safeRequest error:", error);
      throw error;
    }
  },

  async login(email: string, password: string) {
    return requestWithRetry<{ user: AuthUser; accessToken?: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  async signup(email: string, password: string, name: string) {
    return requestWithRetry<{ user: AuthUser; accessToken?: string }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    });
  },

  async googleLogin(idToken: string) {
    const requestUri = typeof window !== "undefined" ? window.location.origin : undefined;
    return requestWithRetry<{ user: AuthUser; accessToken?: string }>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken, requestUri }),
    });
  },

  async getSession() {
    return requestWithRetry<{ user: AuthUser }>("/api/auth/session", { method: "GET" });
  },

  async logout() {
    return requestWithRetry("/api/auth/logout", { method: "POST" });
  },

  async getUserProfile() {
    return requestWithRetry<AuthUser>("/api/user/profile", { method: "GET" });
  },

  async updateUserProfile(patch: { displayName?: string; photoURL?: string | null }) {
    return requestWithRetry<AuthUser>("/api/user/profile", {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  },

  async recordScan(payload: {
    idempotencyKey?: string;
    itemId: string;
    type: "food" | "medicine";
    name: string;
    score: string;
    icon: string;
    timestamp: number;
    details?: Record<string, unknown>;
  }) {
    return requestWithRetry("/api/scans", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async getScanQuota() {
    return requestWithRetry<ScanQuotaSnapshot>("/api/scans/quota", { method: "GET" });
  },

  streamScanQuota(
    onQuota: (snapshot: ScanQuotaSnapshot) => void,
    onError?: (error: Error) => void,
  ) {
    if (typeof EventSource === "undefined") {
      let stopped = false;
      let timer: ReturnType<typeof setInterval> | null = null;
      let requestInFlight = false;

      const tick = async () => {
        if (stopped || requestInFlight) return;
        requestInFlight = true;
        try {
          const next = await backendApi.getScanQuota();
          if (!stopped) onQuota(next);
        } catch (err) {
          if (!stopped && onError) onError(err instanceof Error ? err : new Error(String(err)));
        } finally {
          requestInFlight = false;
        }
      };

      void tick();
      timer = setInterval(tick, 2500);
      return () => {
        stopped = true;
        if (timer) clearInterval(timer);
      };
    }

    const source = new EventSource(`${API_BASE_URL}/api/scans/quota/stream`, { withCredentials: true });
    let closed = false;
    let errored = false;

    source.addEventListener("quota", (event) => {
      if (closed) return;
      try {
        onQuota(JSON.parse((event as MessageEvent<string>).data) as ScanQuotaSnapshot);
        // A message means the connection is healthy again; allow a future
        // drop to be reported once more instead of staying silenced.
        errored = false;
      } catch {
        if (onError) onError(new Error("Invalid scan quota stream payload."));
      }
    });

    source.addEventListener("error", () => {
      if (closed || errored) return;
      errored = true;
      // Do not close the connection here: the browser's EventSource
      // implementation automatically retries on transient network errors
      // (the exact "unstable connectivity" case this stream needs to
      // survive). Closing it here would permanently stop live quota
      // updates for the rest of the page's lifetime after any brief
      // disconnect. The explicit stop() below still closes it on unmount.
      if (onError) onError(new Error("Scan quota stream disconnected."));
    });

    return () => {
      closed = true;
      source.close();
    };
  },

  async getScans(limit = 120) {
    return requestWithRetry<BackendScanRecord[]>(`/api/scans?limit=${limit}`, { method: "GET" });
  },

  streamScans(
    onScans: (records: BackendScanRecord[]) => void,
    onError?: (error: Error) => void,
    limit = 120,
  ) {
    if (typeof EventSource === "undefined") {
      let stopped = false;
      let timer: ReturnType<typeof setInterval> | null = null;
      let lastFirstId: string | null = null;
      let requestInFlight = false;

      const tick = async () => {
        if (stopped || requestInFlight) return;
        requestInFlight = true;
        try {
          const next = await backendApi.getScans(limit);
          const nextFirstId = next[0]?.id ?? null;
          if (nextFirstId !== lastFirstId) {
            lastFirstId = nextFirstId;
            if (!stopped) onScans(next);
          }
        } catch (err) {
          if (!stopped && onError) onError(err instanceof Error ? err : new Error(String(err)));
        } finally {
          requestInFlight = false;
        }
      };

      void tick();
      timer = setInterval(tick, 2000);
      return () => {
        stopped = true;
        if (timer) clearInterval(timer);
      };
    }

    const streamUrl = `${API_BASE_URL}/api/scans/stream?limit=${limit}`;
    const source = new EventSource(streamUrl, { withCredentials: true });
    let streamClosed = false;
    let hasErrored = false;

    source.addEventListener("scans", (event) => {
      if (streamClosed) return;
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as BackendScanRecord[];
        onScans(payload);
        // A message means the connection is healthy again; allow a future
        // drop to be reported once more instead of staying silenced.
        hasErrored = false;
      } catch {
        if (onError) onError(new Error("Invalid scans stream payload."));
      }
    });

    source.addEventListener("error", () => {
      if (streamClosed || hasErrored) return;
      hasErrored = true;
      // Do not close the connection here — see streamScanQuota above for
      // why: the browser auto-retries transient drops on its own, and
      // closing would permanently stop live scan updates after any blip.
      if (onError) onError(new Error("Scan stream disconnected."));
    });

    return () => {
      streamClosed = true;
      source.close();
    };
  },

  async deleteScan(scanId: string) {
    return requestWithRetry(`/api/scans/${encodeURIComponent(scanId)}`, { method: "DELETE" });
  },

  async clearScans() {
    return requestWithRetry("/api/scans", { method: "DELETE" });
  },

  async getDailyReport(date?: string) {
    const query = date ? `?date=${encodeURIComponent(date)}` : "";
    return requestWithRetry<PremiumDailyReport>(`/api/reports/daily${query}`, { method: "GET" });
  },

  async getWeeklyReport(week?: string) {
    const query = week ? `?week=${encodeURIComponent(week)}` : "";
    return requestWithRetry<PremiumWeeklyReport>(`/api/reports/weekly${query}`, { method: "GET" });
  },

  async getMonthlyReport(month?: string) {
    const query = month ? `?month=${encodeURIComponent(month)}` : "";
    return requestWithRetry<PremiumMonthlyReport>(`/api/reports/monthly${query}`, { method: "GET" });
  },

  async getSummary() {
    return requestWithRetry<SummaryReport>("/api/reports/summary", { method: "GET" });
  },

  async getUserSettings() {
    return requestWithRetry<UserSettings>("/api/user/settings", { method: "GET" });
  },

  async updateUserSettings(patch: Partial<UserSettings>) {
    return requestWithRetry<UserSettings>("/api/user/settings", {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  },

  async getSubscriptionStatus() {
    return requestWithRetry<SubscriptionSnapshot>("/api/subscription/status", {
      method: "GET",
    });
  },

  async verifyPlayPurchase(payload: { purchaseToken: string; productId?: string }) {
    return requestWithRetry<{ duplicate: boolean }>("/api/subscription/verify-purchase", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  streamSubscriptionStatus(
    onStatus: (snapshot: SubscriptionSnapshot) => void,
    onError?: (error: Error) => void,
  ) {
    if (typeof EventSource === "undefined") {
      let stopped = false;
      let timer: ReturnType<typeof setInterval> | null = null;
      let lastStatus: SubscriptionStatus | null = null;
      let lastExpiry: number | null = null;

      const tick = async () => {
        try {
          const next = await backendApi.getSubscriptionStatus();
          if (next.status !== lastStatus || next.expiryDate !== lastExpiry) {
            lastStatus = next.status;
            lastExpiry = next.expiryDate;
            if (!stopped) onStatus(next);
          }
        } catch (err) {
          if (!stopped && onError) onError(err instanceof Error ? err : new Error(String(err)));
        }
      };

      void tick();
      timer = setInterval(tick, 3000);
      return () => {
        stopped = true;
        if (timer) clearInterval(timer);
      };
    }

    const source = new EventSource(`${API_BASE_URL}/api/subscription/stream`, {
      withCredentials: true,
    });
    let closed = false;
    let errored = false;

    source.addEventListener("subscription", (event) => {
      if (closed) return;
      try {
        onStatus(JSON.parse((event as MessageEvent<string>).data) as SubscriptionSnapshot);
        // A message means the connection is healthy again; allow a future
        // drop to be reported once more instead of staying silenced.
        errored = false;
      } catch {
        if (onError) onError(new Error("Invalid subscription stream payload."));
      }
    });

    source.addEventListener("error", () => {
      if (closed || errored) return;
      errored = true;
      // Do not close the connection here — see streamScanQuota above for
      // why: the browser auto-retries transient drops on its own. This is
      // exactly the "Pro -> Free flicker on unstable connectivity" case;
      // closing here was actively defeating the intended resilience.
      if (onError) onError(new Error("Subscription stream disconnected."));
    });

    return () => {
      closed = true;
      source.close();
    };
  },
};
