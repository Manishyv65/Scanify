import dotenv from "dotenv";

dotenv.config();

const toInt = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const frontendOrigins = String(process.env.FRONTEND_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT: Number(process.env.PORT ?? 8080),
  FRONTEND_ORIGIN: frontendOrigins.join(","),
  FRONTEND_ORIGINS: frontendOrigins,
  PRIMARY_FRONTEND_ORIGIN: frontendOrigins[0] ?? "http://localhost:5173",
  FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID ?? "",
  FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET ?? "",
  FIREBASE_AUTH_DOMAIN: process.env.FIREBASE_AUTH_DOMAIN ?? "",
  FIREBASE_MESSAGING_SENDER_ID: process.env.FIREBASE_MESSAGING_SENDER_ID ?? "",
  FIREBASE_APP_ID: process.env.FIREBASE_APP_ID ?? "",
  FIREBASE_MEASUREMENT_ID: process.env.FIREBASE_MEASUREMENT_ID ?? "",
  FIREBASE_SERVICE_ACCOUNT_KEY: process.env.FIREBASE_SERVICE_ACCOUNT_KEY,
  FIREBASE_WEB_API_KEY: process.env.FIREBASE_WEB_API_KEY ?? "",
  SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME ?? "scanify_session",
  SESSION_COOKIE_MAX_DAYS: Number(process.env.SESSION_COOKIE_MAX_DAYS ?? 5),

  // Google Play Billing. GOOGLE_PLAY_SERVICE_ACCOUNT_KEY falls back to the
  // Firebase service account if unset (see config/googlePlay.js) — set a
  // dedicated one for production (least privilege).
  GOOGLE_PLAY_PACKAGE_NAME: process.env.GOOGLE_PLAY_PACKAGE_NAME ?? "com.scanify.app",
  GOOGLE_PLAY_SERVICE_ACCOUNT_KEY: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY ?? "",
  // Product/base-plan IDs as configured in Play Console (Monetize > Products
  // > Subscriptions). Prices themselves are configured in Play Console, not
  // here — Play Billing is the single source of truth for pricing.
  GOOGLE_PLAY_MONTHLY_PRODUCT_ID: process.env.GOOGLE_PLAY_MONTHLY_PRODUCT_ID ?? "scanify_pro",
  GOOGLE_PLAY_MONTHLY_BASE_PLAN_ID: process.env.GOOGLE_PLAY_MONTHLY_BASE_PLAN_ID ?? "monthly",
  GOOGLE_PLAY_YEARLY_PRODUCT_ID: process.env.GOOGLE_PLAY_YEARLY_PRODUCT_ID ?? "scanify_pro",
  GOOGLE_PLAY_YEARLY_BASE_PLAN_ID: process.env.GOOGLE_PLAY_YEARLY_BASE_PLAN_ID ?? "yearly",
  // Email of the service account Pub/Sub uses to sign Real-time Developer
  // Notification push requests, so the RTDN endpoint can verify the OIDC
  // bearer token actually came from your Pub/Sub push subscription and not
  // an arbitrary caller. Set when you configure the push subscription.
  GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL ?? "",

  SUBSCRIPTION_SWEEP_INTERVAL_MS: Number(process.env.SUBSCRIPTION_SWEEP_INTERVAL_MS ?? 600000),
  SCAN_QUOTA_SWEEP_INTERVAL_MS: Number(process.env.SCAN_QUOTA_SWEEP_INTERVAL_MS ?? 3600000),

  // Rate limiting (abuse/DoS protection). Defaults are generous enough for
  // normal legitimate use (including several users sharing one IP behind a
  // NAT/corporate network) while still bounding worst-case abuse.
  RATE_LIMIT_WINDOW_MS: toInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  RATE_LIMIT_MAX: toInt(process.env.RATE_LIMIT_MAX, 300),
  AUTH_RATE_LIMIT_WINDOW_MS: toInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: toInt(process.env.AUTH_RATE_LIMIT_MAX, 20),

  // Per-request timeout (ms) after which an in-flight request is aborted
  // with a 503 instead of hanging indefinitely.
  REQUEST_TIMEOUT_MS: toInt(process.env.REQUEST_TIMEOUT_MS, 30000),
};

if (Number.isNaN(env.PORT)) {
  throw new Error("Invalid PORT value.");
}

if (Number.isNaN(env.SESSION_COOKIE_MAX_DAYS) || env.SESSION_COOKIE_MAX_DAYS < 1) {
  throw new Error("Invalid SESSION_COOKIE_MAX_DAYS value.");
}

if (Number.isNaN(env.SUBSCRIPTION_SWEEP_INTERVAL_MS) || env.SUBSCRIPTION_SWEEP_INTERVAL_MS < 60000) {
  throw new Error("Invalid SUBSCRIPTION_SWEEP_INTERVAL_MS value.");
}

if (Number.isNaN(env.SCAN_QUOTA_SWEEP_INTERVAL_MS) || env.SCAN_QUOTA_SWEEP_INTERVAL_MS < 60000) {
  throw new Error("Invalid SCAN_QUOTA_SWEEP_INTERVAL_MS value.");
}

if (Number.isNaN(env.RATE_LIMIT_WINDOW_MS) || env.RATE_LIMIT_WINDOW_MS < 1000) {
  throw new Error("Invalid RATE_LIMIT_WINDOW_MS value.");
}

if (Number.isNaN(env.RATE_LIMIT_MAX) || env.RATE_LIMIT_MAX < 1) {
  throw new Error("Invalid RATE_LIMIT_MAX value.");
}

if (Number.isNaN(env.AUTH_RATE_LIMIT_WINDOW_MS) || env.AUTH_RATE_LIMIT_WINDOW_MS < 1000) {
  throw new Error("Invalid AUTH_RATE_LIMIT_WINDOW_MS value.");
}

if (Number.isNaN(env.AUTH_RATE_LIMIT_MAX) || env.AUTH_RATE_LIMIT_MAX < 1) {
  throw new Error("Invalid AUTH_RATE_LIMIT_MAX value.");
}

if (Number.isNaN(env.REQUEST_TIMEOUT_MS) || env.REQUEST_TIMEOUT_MS < 1000) {
  throw new Error("Invalid REQUEST_TIMEOUT_MS value.");
}
