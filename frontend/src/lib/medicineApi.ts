// Medicine Lookup Service
// Priority: openFDA (primary) → RxNorm (fallback)

export interface MedicineData {
  name: string;
  genericName: string;
  brand: string;
  uses: string[];
  dosage: string;
  warnings: string[];
  sideEffects: string[];
  interactions: string[];
  ingredients: string[];
  drugClass: string;
  alternatives: string[];
  source: "openfda" | "rxnorm" | "none";
  found: boolean;
}

// In-memory cache
const cache = new Map<string, { data: MedicineData; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30;

function getCached(name: string): MedicineData | null {
  const key = name.toLowerCase().trim();
  const entry = cache.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data;
  cache.delete(key);
  return null;
}

function setCache(name: string, data: MedicineData) {
  cache.set(name.toLowerCase().trim(), { data, timestamp: Date.now() });
}

/** Extract bullet points from openFDA text blobs */
function extractLines(text: string | undefined, max = 8): string[] {
  if (!text) return [];
  return text
    .replace(/<[^>]*>/g, "") // strip HTML tags
    .split(/[\n•●-]/)
    .map((s) => s.replace(/^\d+\.\s*/, "").trim())
    .filter((s) => s.length > 5 && s.length < 300)
    .slice(0, max);
}

function extractFirst(arr: string[] | undefined): string {
  if (!arr || arr.length === 0) return "";
  return arr[0];
}

// ---------- openFDA ----------
async function queryOpenFDA(name: string): Promise<Partial<MedicineData> | null> {
  try {
    if (!navigator.onLine) return null;
    const encoded = encodeURIComponent(name);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(
        `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encoded}"+openfda.generic_name:"${encoded}"&limit=1`,
        { signal: controller.signal }
      );
      if (!res.ok) return null;
      const json = await res.json();
      const results = json.results;
      if (!results || results.length === 0) return null;

    const r = results[0];
    const openfda = r.openfda || {};

    const uses = extractLines(extractFirst(r.indications_and_usage) || extractFirst(r.purpose));
    const dosage = extractFirst(r.dosage_and_administration) || "";
    const warnings = extractLines(extractFirst(r.warnings) || extractFirst(r.warnings_and_cautions));
    const sideEffects = extractLines(extractFirst(r.adverse_reactions));
    const interactions = extractLines(extractFirst(r.drug_interactions));
    const ingredients = extractLines(
      extractFirst(r.active_ingredient) || extractFirst(r.inactive_ingredient)
    );

    const brandName = openfda.brand_name?.[0] || name;
    const genericName = openfda.generic_name?.[0] || "";
    const drugClass = openfda.pharm_class_epc?.[0] || openfda.pharm_class_moa?.[0] || "";

    // Determine if we got meaningful data
    const hasMeaningful = uses.length > 0 || dosage.length > 10 || sideEffects.length > 0;
    if (!hasMeaningful) return null;

      return {
      name: brandName,
      genericName,
      brand: brandName,
      uses,
      dosage: dosage
        .replace(/<[^>]*>/g, "")
        .split(/[\n•]/)
        .filter((s) => s.trim().length > 5)
        .slice(0, 3)
        .join(". ")
        .slice(0, 200),
      warnings,
      sideEffects,
      interactions,
      ingredients,
      drugClass,
      source: "openfda" as const,
      found: true,
      };
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}

// ---------- RxNorm ----------
async function queryRxNorm(name: string): Promise<Partial<MedicineData> | null> {
  try {
    if (!navigator.onLine) return null;
    const encoded = encodeURIComponent(name);

    // Step 1: Get RxCUI
    const cuiController = new AbortController();
    const cuiTimeout = setTimeout(() => cuiController.abort(), 10000);
    let cuiRes: Response;
    try {
      cuiRes = await fetch(
        `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encoded}&search=2`,
        { signal: cuiController.signal }
      );
    } finally {
      clearTimeout(cuiTimeout);
    }
    if (!cuiRes.ok) return null;
    const cuiJson = await cuiRes.json();

    const rxcui =
      cuiJson.idGroup?.rxnormId?.[0] || null;

    if (!rxcui) {
      // Try approximate match
      const approxController = new AbortController();
      const approxTimeout = setTimeout(() => approxController.abort(), 10000);
      let approxRes: Response;
      try {
        approxRes = await fetch(
          `https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${encoded}&maxEntries=1`,
          { signal: approxController.signal }
        );
      } finally {
        clearTimeout(approxTimeout);
      }
      if (!approxRes.ok) return null;
      const approxJson = await approxRes.json();
      const candidate = approxJson.approximateGroup?.candidate?.[0];
      if (!candidate?.rxcui) return null;
      return queryRxNormDetails(candidate.rxcui, name);
    }

    return queryRxNormDetails(rxcui, name);
  } catch {
    return null;
  }
}

async function queryRxNormDetails(
  rxcui: string,
  originalName: string
): Promise<Partial<MedicineData> | null> {
  try {
    // Get related drugs (ingredients + brand names)
    const relController = new AbortController();
    const relTimeout = setTimeout(() => relController.abort(), 10000);
    let relRes: Response;
    try {
      relRes = await fetch(
        `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/related.json?tty=IN+BN`,
        { signal: relController.signal }
      );
    } finally {
      clearTimeout(relTimeout);
    }
    if (!relRes.ok) return null;
    const relJson = await relRes.json();

    const groups = relJson.relatedGroup?.conceptGroup || [];
    let genericName = "";
    const alternatives: string[] = [];

    for (const group of groups) {
      const props = group.conceptProperties || [];
      for (const p of props) {
        if (group.tty === "IN" && !genericName) {
          genericName = p.name || "";
        }
        if (group.tty === "BN" && p.name) {
          alternatives.push(p.name);
        }
      }
    }

    // Get drug class
    const classController = new AbortController();
    const classTimeout = setTimeout(() => classController.abort(), 10000);
    let classRes: Response;
    try {
      classRes = await fetch(
        `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/class.json`,
        { signal: classController.signal }
      );
    } finally {
      clearTimeout(classTimeout);
    }
    let drugClass = "";
    if (classRes.ok) {
      const classJson = await classRes.json();
      const concepts = classJson.rxclassDrugInfoList?.rxclassDrugInfo || [];
      if (concepts.length > 0) {
        drugClass = concepts[0].rxclassMinConceptItem?.className || "";
      }
    }

    return {
      name: originalName,
      genericName,
      brand: alternatives[0] || originalName,
      alternatives: alternatives.slice(0, 5),
      drugClass,
      source: "rxnorm" as const,
      found: true,
    };
  } catch {
    return null;
  }
}

// ---------- Merge logic ----------
function mergeResults(
  primary: Partial<MedicineData> | null,
  fallback: Partial<MedicineData> | null,
  originalName: string
): MedicineData {
  const empty: MedicineData = {
    name: originalName,
    genericName: "",
    brand: "",
    uses: [],
    dosage: "",
    warnings: [],
    sideEffects: [],
    interactions: [],
    ingredients: [],
    drugClass: "",
    alternatives: [],
    source: "none",
    found: false,
  };

  if (!primary && !fallback) return empty;

  const base = { ...empty, ...(fallback || {}), ...(primary || {}) };

  // Merge arrays – don't overwrite good data
  if (primary && fallback) {
    base.alternatives = [
      ...new Set([...(primary.alternatives || []), ...(fallback.alternatives || [])]),
    ].slice(0, 6);
    if (!base.genericName && fallback.genericName) base.genericName = fallback.genericName;
    if (!base.drugClass && fallback.drugClass) base.drugClass = fallback.drugClass;
    base.source = "openfda";
  }

  base.found = true;
  return base as MedicineData;
}

// ---------- Public API ----------
export type MedicineLookupStatus =
  | "idle"
  | "searching_fda"
  | "searching_rxnorm"
  | "done"
  | "not_found";

export interface MedicineLookupCallbacks {
  onStatusChange: (status: MedicineLookupStatus) => void;
}

export async function lookupMedicine(
  name: string,
  callbacks?: MedicineLookupCallbacks
): Promise<MedicineData & { offline?: boolean }> {
  const trimmed = name.trim();
  if (!trimmed) {
    callbacks?.onStatusChange("not_found");
    return mergeResults(null, null, name);
  }

  if (!navigator.onLine) {
    callbacks?.onStatusChange("not_found");
    return { ...mergeResults(null, null, trimmed), offline: true };
  }

  const cached = getCached(trimmed);
  if (cached) {
    callbacks?.onStatusChange("done");
    return cached;
  }

  // Primary: openFDA
  callbacks?.onStatusChange("searching_fda");
  const fdaResult = await queryOpenFDA(trimmed);

  let rxResult: Partial<MedicineData> | null = null;

  if (!fdaResult || !fdaResult.uses?.length) {
    // Fallback: RxNorm
    callbacks?.onStatusChange("searching_rxnorm");
    rxResult = await queryRxNorm(trimmed);
  }

  const merged = mergeResults(fdaResult, rxResult, trimmed);

  if (merged.found) {
    setCache(trimmed, merged);
    callbacks?.onStatusChange("done");
    return merged;
  }

  callbacks?.onStatusChange("not_found");
  return merged;
}
