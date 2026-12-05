import { google } from "googleapis";
import { env } from "./env.js";

let cachedClient = null;
let cachedCredentialsRaw = null;

/**
 * Reads the Google Play service account JSON. Falls back to the Firebase
 * service account if a dedicated one isn't configured — many teams grant
 * their existing Firebase Admin service account "Financial data" /
 * "Manage orders and subscriptions" access in Play Console instead of
 * creating a separate one. A dedicated GOOGLE_PLAY_SERVICE_ACCOUNT_KEY
 * (least-privilege, scoped only to Play Console API access) is recommended
 * for production.
 */
function getServiceAccountJson() {
  const raw = env.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY || env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (!parsed.client_email || !parsed.private_key) return null;
    if (parsed.private_key) {
      parsed.private_key = String(parsed.private_key).replace(/\\n/g, "\n");
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Lazily creates (and caches) the Android Publisher API client. Returns
 * null if the service account isn't configured. */
export function getAndroidPublisher() {
  const raw = env.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY || env.FIREBASE_SERVICE_ACCOUNT_KEY || null;
  if (cachedClient && raw === cachedCredentialsRaw) return cachedClient;

  const credentials = getServiceAccountJson();
  if (!credentials) return null;

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });

  cachedClient = google.androidpublisher({ version: "v3", auth });
  cachedCredentialsRaw = raw;
  return cachedClient;
}

export function isGooglePlayBillingConfigured() {
  return Boolean(getServiceAccountJson()) && Boolean(env.GOOGLE_PLAY_PACKAGE_NAME);
}
