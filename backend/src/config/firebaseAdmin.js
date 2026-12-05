import admin from "firebase-admin";
import { env } from "./env.js";

const getCredential = () => {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw new Error(
      "Missing FIREBASE_SERVICE_ACCOUNT_KEY. Set the full Firebase service account JSON string in environment variables.",
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      "Invalid FIREBASE_SERVICE_ACCOUNT_KEY. It must be valid JSON on one line.",
    );
  }

  if (!parsed.client_email || !parsed.private_key || !parsed.project_id) {
    throw new Error(
      "Invalid FIREBASE_SERVICE_ACCOUNT_KEY. Required fields: project_id, client_email, private_key.",
    );
  }

  if (parsed.private_key) {
    parsed.private_key = String(parsed.private_key).replace(/\\n/g, "\n");
  }
  return admin.credential.cert(parsed);
};

const app =
  admin.apps.length > 0
    ? admin.app()
    : admin.initializeApp({
        credential: getCredential(),
        projectId: env.FIREBASE_PROJECT_ID || undefined,
        storageBucket: env.FIREBASE_STORAGE_BUCKET || undefined,
      });

export const db = admin.firestore(app);
export const adminAuth = admin.auth(app);
export const { FieldValue } = admin.firestore;
