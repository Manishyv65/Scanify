import { db, FieldValue } from "../../config/firebaseAdmin.js";
import { makeHourlyBreakdown } from "../../utils/dateBuckets.js";
import { withRetry } from "../../utils/retry.js";

const userDoc = (uid) => db.collection("users").doc(uid);
const summaryDoc = (uid) => userDoc(uid).collection("statsSummary").doc("main");
const dailyDoc = (uid, dateKey) => userDoc(uid).collection("statsDaily").doc(dateKey);
const weeklyDoc = (uid, weekKey) => userDoc(uid).collection("statsWeekly").doc(weekKey);
const monthlyDoc = (uid, monthKey) => userDoc(uid).collection("statsMonthly").doc(monthKey);
const nutritionFields = [
  "calories",
  "protein",
  "carbs",
  "fats",
  "sugar",
  "fiber",
  "sodium",
  "cholesterol",
  "saturatedFat",
  "salt",
];

const parseNumberFromUnknown = (value) => {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const match = value.match(/-?\d+(\.\d+)?/);
  if (!match) return 0;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : 0;
};

const nutritionFromDetails = (details = {}, delta = 1) => ({
  calories: parseNumberFromUnknown(details?.calories) * delta,
  protein: parseNumberFromUnknown(details?.protein) * delta,
  carbs: parseNumberFromUnknown(details?.carbs) * delta,
  fats: parseNumberFromUnknown(details?.fat ?? details?.fats) * delta,
  sugar: parseNumberFromUnknown(details?.sugar) * delta,
  fiber: parseNumberFromUnknown(details?.fiber) * delta,
  sodium: parseNumberFromUnknown(details?.sodium) * delta,
  cholesterol: parseNumberFromUnknown(details?.cholesterol) * delta,
  saturatedFat: parseNumberFromUnknown(details?.saturatedFat) * delta,
  salt: parseNumberFromUnknown(details?.salt) * delta,
});

const normalizeIngredientKey = (value) => {
  if (!value) return "";
  return String(value).trim().toLowerCase().replace(/\s+/g, " ");
};

const typeFields = (type) => ({
  foodScans: type === "food" ? 1 : 0,
  medicineScans: type === "medicine" ? 1 : 0,
});

export async function incrementAggregates(uid, bucketKeys, type, details = {}, delta = 1) {
  const { dateKey, weekKey, monthKey, hourKey } = bucketKeys;
  const { foodScans, medicineScans } = typeFields(type);
  const nutritionDelta = nutritionFromDetails(details, delta);
  const ingredients = Array.isArray(details?.ingredients) ? details.ingredients : [];

  return withRetry(async () => {
    const batch = db.batch();

    batch.set(
      summaryDoc(uid),
      {
        totalScans: FieldValue.increment(delta),
        foodScans: FieldValue.increment(foodScans * delta),
        medicineScans: FieldValue.increment(medicineScans * delta),
        nutrition: {
          calories: FieldValue.increment(nutritionDelta.calories),
          protein: FieldValue.increment(nutritionDelta.protein),
          carbs: FieldValue.increment(nutritionDelta.carbs),
          fats: FieldValue.increment(nutritionDelta.fats),
          sugar: FieldValue.increment(nutritionDelta.sugar),
          fiber: FieldValue.increment(nutritionDelta.fiber),
          sodium: FieldValue.increment(nutritionDelta.sodium),
          cholesterol: FieldValue.increment(nutritionDelta.cholesterol),
          saturatedFat: FieldValue.increment(nutritionDelta.saturatedFat),
          salt: FieldValue.increment(nutritionDelta.salt),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    batch.set(
      dailyDoc(uid, dateKey),
      {
        dateKey,
        totalScans: FieldValue.increment(delta),
        foodScans: FieldValue.increment(foodScans * delta),
        medicineScans: FieldValue.increment(medicineScans * delta),
        [`hourly.${hourKey}`]: FieldValue.increment(delta),
        nutrition: {
          calories: FieldValue.increment(nutritionDelta.calories),
          protein: FieldValue.increment(nutritionDelta.protein),
          carbs: FieldValue.increment(nutritionDelta.carbs),
          fats: FieldValue.increment(nutritionDelta.fats),
          sugar: FieldValue.increment(nutritionDelta.sugar),
          fiber: FieldValue.increment(nutritionDelta.fiber),
          sodium: FieldValue.increment(nutritionDelta.sodium),
          cholesterol: FieldValue.increment(nutritionDelta.cholesterol),
          saturatedFat: FieldValue.increment(nutritionDelta.saturatedFat),
          salt: FieldValue.increment(nutritionDelta.salt),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    batch.set(
      weeklyDoc(uid, weekKey),
      {
        weekKey,
        totalScans: FieldValue.increment(delta),
        foodScans: FieldValue.increment(foodScans * delta),
        medicineScans: FieldValue.increment(medicineScans * delta),
        nutrition: {
          calories: FieldValue.increment(nutritionDelta.calories),
          protein: FieldValue.increment(nutritionDelta.protein),
          carbs: FieldValue.increment(nutritionDelta.carbs),
          fats: FieldValue.increment(nutritionDelta.fats),
          sugar: FieldValue.increment(nutritionDelta.sugar),
          fiber: FieldValue.increment(nutritionDelta.fiber),
          sodium: FieldValue.increment(nutritionDelta.sodium),
          cholesterol: FieldValue.increment(nutritionDelta.cholesterol),
          saturatedFat: FieldValue.increment(nutritionDelta.saturatedFat),
          salt: FieldValue.increment(nutritionDelta.salt),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    batch.set(
      monthlyDoc(uid, monthKey),
      {
        monthKey,
        totalScans: FieldValue.increment(delta),
        foodScans: FieldValue.increment(foodScans * delta),
        medicineScans: FieldValue.increment(medicineScans * delta),
        nutrition: {
          calories: FieldValue.increment(nutritionDelta.calories),
          protein: FieldValue.increment(nutritionDelta.protein),
          carbs: FieldValue.increment(nutritionDelta.carbs),
          fats: FieldValue.increment(nutritionDelta.fats),
          sugar: FieldValue.increment(nutritionDelta.sugar),
          fiber: FieldValue.increment(nutritionDelta.fiber),
          sodium: FieldValue.increment(nutritionDelta.sodium),
          cholesterol: FieldValue.increment(nutritionDelta.cholesterol),
          saturatedFat: FieldValue.increment(nutritionDelta.saturatedFat),
          salt: FieldValue.increment(nutritionDelta.salt),
        },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    ingredients.forEach((ingredient) => {
      const key = normalizeIngredientKey(ingredient);
      if (!key) return;
      batch.set(dailyDoc(uid, dateKey), { ingredientCounts: { [key]: FieldValue.increment(delta) } }, { merge: true });
      batch.set(weeklyDoc(uid, weekKey), { ingredientCounts: { [key]: FieldValue.increment(delta) } }, { merge: true });
      batch.set(monthlyDoc(uid, monthKey), { ingredientCounts: { [key]: FieldValue.increment(delta) } }, { merge: true });
    });

    await batch.commit();
  });
}

const toReport = (data) => ({
  totalScans: Number(data?.totalScans ?? 0),
  foodScans: Number(data?.foodScans ?? 0),
  medicineScans: Number(data?.medicineScans ?? 0),
  nutrition: {
    calories: Number(data?.nutrition?.calories ?? 0),
    protein: Number(data?.nutrition?.protein ?? 0),
    carbs: Number(data?.nutrition?.carbs ?? 0),
    fats: Number(data?.nutrition?.fats ?? 0),
    sugar: Number(data?.nutrition?.sugar ?? 0),
    fiber: Number(data?.nutrition?.fiber ?? 0),
    sodium: Number(data?.nutrition?.sodium ?? 0),
    cholesterol: Number(data?.nutrition?.cholesterol ?? 0),
    saturatedFat: Number(data?.nutrition?.saturatedFat ?? 0),
    salt: Number(data?.nutrition?.salt ?? 0),
  },
  ingredients: Object.entries(data?.ingredientCounts ?? {})
    .map(([ingredient, count]) => ({ ingredient, count: Number(count ?? 0) }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 50),
});

export async function getDailyReport(uid, dateKey) {
  return withRetry(async () => {
    const snap = await dailyDoc(uid, dateKey).get();
    const data = snap.exists ? snap.data() : {};
    return {
      date: dateKey,
      ...toReport(data),
      hourlyBreakdown: makeHourlyBreakdown(data?.hourly),
    };
  });
}

export async function getWeeklyReport(uid, weekKey) {
  return withRetry(async () => {
    const snap = await weeklyDoc(uid, weekKey).get();
    const data = snap.exists ? snap.data() : {};
    return {
      week: weekKey,
      ...toReport(data),
    };
  });
}

export async function getMonthlyReport(uid, monthKey) {
  return withRetry(async () => {
    const snap = await monthlyDoc(uid, monthKey).get();
    const data = snap.exists ? snap.data() : {};
    return {
      month: monthKey,
      ...toReport(data),
    };
  });
}

export async function getSummary(uid) {
  return withRetry(async () => {
    const snap = await summaryDoc(uid).get();
    const data = snap.exists ? snap.data() : {};
    return toReport(data);
  });
}

async function deleteCollectionDocs(collectionRef) {
  while (true) {
    const snap = await collectionRef.limit(250).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

export async function resetAggregates(uid) {
  return withRetry(async () => {
    await Promise.all([
      deleteCollectionDocs(userDoc(uid).collection("statsDaily")),
      deleteCollectionDocs(userDoc(uid).collection("statsWeekly")),
      deleteCollectionDocs(userDoc(uid).collection("statsMonthly")),
    ]);

    await summaryDoc(uid).set(
      {
        totalScans: 0,
        foodScans: 0,
        medicineScans: 0,
        nutrition: nutritionFields.reduce((acc, key) => ({ ...acc, [key]: 0 }), {}),
        ingredientCounts: {},
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}
