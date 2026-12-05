import { db, FieldValue } from "../../config/firebaseAdmin.js";
import { withRetry } from "../../utils/retry.js";

const settingsDoc = (uid) => db.collection("users").doc(uid).collection("settings").doc("main");

const defaultSettings = {
  theme: "dark",
  notifPush: true,
  notifExpiry: true,
  dietaryPrefs: [],
  hasCompletedOnboarding: false,
  physicalMetrics: {
    weight: "",
    height: "",
    age: "",
    gender: "Not Specified",
  },
  healthConditions: [],
  allergies: [],
};

export async function getUserSettings(uid) {
  return withRetry(async () => {
    const snap = await settingsDoc(uid).get();
    if (!snap.exists) return defaultSettings;
    const data = snap.data();
    return {
      theme: data.theme === "light" ? "light" : "dark",
      notifPush: data.notifPush !== false,
      notifExpiry: data.notifExpiry !== false,
      dietaryPrefs: Array.isArray(data.dietaryPrefs) ? data.dietaryPrefs : [],
      hasCompletedOnboarding: data.hasCompletedOnboarding === true,
      physicalMetrics:
        data.physicalMetrics && typeof data.physicalMetrics === "object"
          ? {
              weight: typeof data.physicalMetrics.weight === "string" ? data.physicalMetrics.weight : "",
              height: typeof data.physicalMetrics.height === "string" ? data.physicalMetrics.height : "",
              age: typeof data.physicalMetrics.age === "string" ? data.physicalMetrics.age : "",
              gender: typeof data.physicalMetrics.gender === "string" ? data.physicalMetrics.gender : "Not Specified",
            }
          : defaultSettings.physicalMetrics,
      healthConditions: Array.isArray(data.healthConditions) ? data.healthConditions : [],
      allergies: Array.isArray(data.allergies) ? data.allergies : [],
    };
  });
}

export async function upsertUserSettings(uid, patch) {
  return withRetry(async () => {
    await settingsDoc(uid).set(
      {
        ...patch,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return getUserSettings(uid);
  });
}
