// Barcode Product Lookup Service
// Priority: Open Food Facts (primary)

export interface NutritionData {
  calories: number;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  sugar: string;
  sodium: string;
  saturatedFat: string;
  salt: string;
  healthScore: number;
}

export interface DietaryInfo {
  vegetarian: boolean | null;
  vegan: boolean | null;
  glutenFree: boolean | null;
  dairyFree: boolean | null;
  nutFree: boolean | null;
  organic: boolean;
}

export interface ProductData {
  name: string;
  brand: string;
  image: string;
  barcode: string;
  category: string;
  nutrition: NutritionData;
  allergens: string[];
  ingredients: string[];
  ingredientsText: string;
  additives: string[];
  novaGroup: number;
  nutriscoreGrade: string;
  labels: string[];
  dietary: DietaryInfo;
  found: boolean;
}

// In-memory cache
const cache = new Map<string, { data: ProductData; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30;

function getCached(barcode: string): ProductData | null {
  const entry = cache.get(barcode);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data;
  cache.delete(barcode);
  return null;
}

function setCache(barcode: string, data: ProductData) {
  cache.set(barcode, { data, timestamp: Date.now() });
}

function calculateHealthScore(n: NutritionData, nutriscoreGrade: string): number {
  const nutriscoreMap: Record<string, number> = { a: 90, b: 75, c: 55, d: 35, e: 15 };
  if (nutriscoreGrade && nutriscoreMap[nutriscoreGrade.toLowerCase()]) {
    return nutriscoreMap[nutriscoreGrade.toLowerCase()];
  }
  let score = 60;
  if (n.calories < 100) score += 10;
  else if (n.calories > 400) score -= 15;
  const sugar = parseFloat(n.sugar) || 0;
  if (sugar < 5) score += 10;
  else if (sugar > 20) score -= 15;
  if ((parseFloat(n.fiber) || 0) > 5) score += 10;
  if ((parseFloat(n.sodium) || 0) > 1) score -= 10;
  if ((parseFloat(n.saturatedFat) || 0) > 5) score -= 10;
  return Math.max(5, Math.min(100, score));
}

interface OpenFoodFactsProductLike {
  labels_tags?: string[];
  ingredients_text?: string;
  allergens_tags?: string[];
}

function parseDietary(p: OpenFoodFactsProductLike): DietaryInfo {
  const tags = (p.labels_tags || []).map((t: string) => t.toLowerCase());
  const ingredientsLower = (p.ingredients_text || "").toLowerCase();
  const allergenTags = (p.allergens_tags || []).map((t: string) => t.toLowerCase());

  const hasAllergen = (keyword: string) => allergenTags.some((a: string) => a.includes(keyword));
  const hasIngredient = (keyword: string) => ingredientsLower.includes(keyword);

  const dairyKeywords = ["milk", "cream", "butter", "cheese", "whey", "casein", "lactose"];
  const nutKeywords = ["nut", "almond", "cashew", "pecan", "walnut", "pistachio", "hazelnut", "peanut"];
  const meatKeywords = ["meat", "chicken", "beef", "pork", "fish", "lamb", "turkey", "bacon", "ham", "gelatin"];
  const glutenKeywords = ["wheat", "barley", "rye", "oat", "gluten"];

  const containsDairy = hasAllergen("milk") || dairyKeywords.some(k => hasIngredient(k));
  const containsNuts = hasAllergen("nut") || nutKeywords.some(k => hasIngredient(k));
  const containsMeat = meatKeywords.some(k => hasIngredient(k));
  const containsGluten = hasAllergen("gluten") || glutenKeywords.some(k => hasIngredient(k));
  const containsAnimal = containsMeat || containsDairy || hasIngredient("egg") || hasIngredient("honey");

  return {
    vegetarian: containsMeat ? false : (tags.some((t: string) => t.includes("vegetarian")) ? true : !containsMeat),
    vegan: containsAnimal ? false : (tags.some((t: string) => t.includes("vegan")) ? true : null),
    glutenFree: !containsGluten,
    dairyFree: !containsDairy,
    nutFree: !containsNuts,
    organic: tags.some((t: string) => t.includes("organic") || t.includes("bio")),
  };
}

// ---------- Open Food Facts ----------
async function queryOpenFoodFacts(barcode: string): Promise<ProductData | null> {
  try {
    if (!navigator.onLine) return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`, { signal: controller.signal });
      if (!res.ok && res.status !== 404) return null;
      const json = await res.json();
      if (!json.product || json.status === 0) return null;

      const p = json.product;
      const nut = p.nutriments || {};

    const nutriscoreGrade = p.nutriscore_grade || p.nutrition_grades || "";
    const novaGroup = p.nova_group || 0;

    const nutrition: NutritionData = {
      calories: Math.round(nut["energy-kcal_100g"] || nut["energy-kcal"] || 0),
      protein: (nut.proteins_100g ?? nut.proteins ?? 0).toFixed(1),
      carbs: (nut.carbohydrates_100g ?? nut.carbohydrates ?? 0).toFixed(1),
      fat: (nut.fat_100g ?? nut.fat ?? 0).toFixed(1),
      fiber: nut.fiber_100g != null ? nut.fiber_100g.toFixed(1) : "N/A",
      sugar: (nut.sugars_100g ?? nut.sugars ?? 0).toFixed(1),
      sodium: (nut.sodium_100g ?? nut.sodium ?? 0).toFixed(1),
      saturatedFat: (nut["saturated-fat_100g"] ?? 0).toFixed(1),
      salt: (nut.salt_100g ?? nut.salt ?? 0).toFixed(1),
      healthScore: 0,
    };

    nutrition.healthScore = calculateHealthScore(nutrition, nutriscoreGrade);

    const allergens: string[] = [];
    if (p.allergens_tags) {
      p.allergens_tags.forEach((tag: string) => {
        const clean = tag.replace("en:", "").replace(/-/g, " ");
        allergens.push(clean.charAt(0).toUpperCase() + clean.slice(1));
      });
    }

    const ingredients: string[] = [];
    if (p.ingredients) {
      p.ingredients.forEach((ing: { text: string }) => {
        if (ing.text) ingredients.push(ing.text);
      });
    } else if (p.ingredients_text) {
      p.ingredients_text.split(",").forEach((s: string) => {
        const t = s.trim();
        if (t) ingredients.push(t);
      });
    }

    const ingredientsText = p.ingredients_text || p.ingredients_text_en || ingredients.join(", ");

    const additives: string[] = [];
    if (p.additives_tags) {
      p.additives_tags.slice(0, 15).forEach((tag: string) => {
        additives.push(tag.replace("en:", "").toUpperCase());
      });
    }

    const labels: string[] = [];
    if (p.labels_tags) {
      p.labels_tags.slice(0, 8).forEach((tag: string) => {
        const clean = tag.replace("en:", "").replace(/-/g, " ");
        labels.push(clean.charAt(0).toUpperCase() + clean.slice(1));
      });
    }

      return {
      name: p.product_name || p.product_name_en || "Unknown Product",
      brand: p.brands || "",
      image: p.image_front_url || p.image_url || "",
      barcode,
      category: p.categories?.split(",")[0]?.trim() || "Food",
      nutrition,
      allergens,
      ingredients,
      ingredientsText,
      additives,
      novaGroup,
      nutriscoreGrade,
      labels,
      dietary: parseDietary(p),
      found: true,
      };
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}

// ---------- Public API ----------
export type LookupStatus = "idle" | "searching_off" | "searching_fallback" | "done" | "not_found";

export interface LookupCallbacks {
  onStatusChange: (status: LookupStatus) => void;
}

export async function lookupBarcode(
  barcode: string,
  callbacks?: LookupCallbacks
): Promise<ProductData & { offline?: boolean }> {
  const cached = getCached(barcode);
  if (cached) {
    callbacks?.onStatusChange("done");
    return cached;
  }

  if (!navigator.onLine) {
    callbacks?.onStatusChange("not_found");
    return {
      ...emptyProduct(barcode),
      offline: true,
    };
  }

  callbacks?.onStatusChange("searching_off");
  const offResult = await queryOpenFoodFacts(barcode);
  if (offResult) {
    setCache(barcode, offResult);
    callbacks?.onStatusChange("done");
    return offResult;
  }

  callbacks?.onStatusChange("not_found");
  return emptyProduct(barcode);
}

function emptyProduct(barcode: string): ProductData {
  return {
    name: "Unknown Product",
    brand: "",
    image: "",
    barcode,
    category: "Unknown",
    nutrition: {
      calories: 0, protein: "0", carbs: "0", fat: "0",
      fiber: "0", sugar: "0", sodium: "0", saturatedFat: "0",
      salt: "0", healthScore: 0,
    },
    allergens: [],
    ingredients: [],
    ingredientsText: "",
    additives: [],
    novaGroup: 0,
    nutriscoreGrade: "",
    labels: [],
    dietary: { vegetarian: null, vegan: null, glutenFree: null, dairyFree: null, nutFree: null, organic: false },
    found: false,
  };
}
