/**
 * Utilities to clean raw API medicine data into human-friendly bullet points.
 * No logic changes — purely presentation formatting.
 */

const JUNK_WORDS = [
  "USP", "NF", "NSAID", "BP", "IP", "EP", "PhEur",
  "active ingredient", "inactive ingredient",
  "each tablet contains", "each capsule contains",
  "contains:", "purpose:", "drug facts",
];

const JUNK_REGEX = new RegExp(
  `\\b(${JUNK_WORDS.join("|")})\\b|\\(.*?\\bUSP\\b.*?\\)`,
  "gi"
);

/** Strip technical jargon, trailing punctuation, extra whitespace */
export function cleanText(raw: string): string {
  if (!raw) return "";
  let s = raw
    .replace(JUNK_REGEX, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,;.\s-]+/, "")
    .replace(/[,;.\s]+$/, "")
    .trim();
  // Capitalize first letter
  if (s.length > 0) s = s[0].toUpperCase() + s.slice(1);
  return s;
}

/** Clean a medicine name — remove trailing 1-2 char fragments */
export function cleanName(name: string): string {
  if (!name) return "";
  return name.replace(/\s+\S{1,2}$/, "").trim();
}

/** Filter list: remove short/empty entries, clean each, dedupe */
export function cleanList(arr: string[] | undefined, minLen = 3): string[] {
  if (!arr) return [];
  const seen = new Set<string>();
  return arr
    .map(cleanText)
    .filter((s) => {
      if (s.length < minLen) return false;
      const key = s.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Break a long dosage string into short bullet-friendly lines */
export function parseDosageBullets(dosage: string | undefined): string[] {
  if (!dosage || dosage.trim().length < 5) {
    return ["Take as advised by your doctor"];
  }

  // Split on periods, semicolons, or "•" already present
  const raw = dosage
    .split(/[.;•]|\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);

  if (raw.length === 0) return ["Take as advised by your doctor"];

  return raw.slice(0, 5).map((line) => {
    let s = cleanText(line);
    // Shorten very long lines
    if (s.length > 80) s = s.slice(0, 77) + "…";
    return s;
  });
}

/** Shorten a warning/side-effect to max ~60 chars, human style */
export function shortenPhrase(text: string, max = 60): string {
  const cleaned = cleanText(text);
  if (cleaned.length <= max) return cleaned;
  // Cut at last space before limit
  const cut = cleaned.lastIndexOf(" ", max);
  return cleaned.slice(0, cut > 20 ? cut : max) + "…";
}

/** Generate a one-liner quick info from uses + drug class */
export function buildQuickInfo(
  uses: string[],
  drugClass?: string
): string {
  if (uses.length > 0) {
    const top = uses.slice(0, 3).map((u) => u.toLowerCase()).join(", ");
    return `Helps with ${top}`;
  }
  if (drugClass) return `A ${drugClass.toLowerCase()} medication`;
  return "General-purpose medicine";
}

/** Determine meal timing hint from dosage text */
export function getMealTiming(dosage: string | undefined): string {
  if (!dosage) return "Take with water";
  const d = dosage.toLowerCase();
  if (d.includes("after food") || d.includes("after meal")) return "Take after food";
  if (d.includes("before food") || d.includes("before meal") || d.includes("empty stomach"))
    return "Take on empty stomach";
  if (d.includes("with food") || d.includes("with meal")) return "Take with food";
  return "Take with a glass of water";
}
