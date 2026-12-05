// OCR Utilities for Medicine Label Scanning
// Uses Tesseract.js for text recognition with image preprocessing

import Tesseract from "tesseract.js";

export interface OCRResult {
  rawText: string;
  medicineName: string | null;
  confidence: number;
  allCandidates: string[];
}

// Common medicine-related noise words to filter out
const NOISE_WORDS = new Set([
  "tablets", "tablet", "capsules", "capsule", "mg", "ml", "gm", "mcg",
  "syrup", "injection", "cream", "ointment", "gel", "drops", "suspension",
  "each", "contains", "composition", "manufactured", "marketed", "batch",
  "mfg", "exp", "date", "price", "mrp", "net", "qty", "weight", "volume",
  "store", "below", "keep", "away", "children", "dosage", "dose", "take",
  "doctor", "advice", "prescription", "drug", "medicine", "use", "only",
  "for", "oral", "external", "not", "the", "and", "with", "this", "that",
  "pack", "strip", "box", "blister", "schedule", "caution", "warning",
  "side", "effects", "ingredients", "inactive", "active", "excipients",
  "usp", "nf", "bp", "ip", "i.p", "u.s.p", "b.p",
]);

// Known suffixes that indicate drug forms
const FORM_SUFFIXES = /\b(tablets?|caps?|capsules?|syrup|injection|cream|gel|ointment|drops?|suspension|solution|powder|inhaler|spray|patch|suppository|lozenges?)\b/gi;

// Dosage patterns to strip
const DOSAGE_PATTERN = /\b\d+\.?\d*\s*(mg|ml|mcg|gm|g|%|iu|units?)\b/gi;

// Patterns that look like medicine names (capitalized words, possibly hyphenated)
const MEDICINE_NAME_PATTERN = /^[A-Z][a-zA-Z]+(?:[\s-][A-Z][a-zA-Z]+)*$/;

/**
 * Preprocess an image for better OCR accuracy
 * - Convert to grayscale
 * - Enhance contrast
 * - Sharpen
 */
export function preprocessImage(source: HTMLVideoElement | HTMLImageElement | ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  let w: number, h: number;
  if (source instanceof HTMLVideoElement) {
    w = source.videoWidth;
    h = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    w = source.naturalWidth;
    h = source.naturalHeight;
  } else {
    w = source.width;
    h = source.height;
  }

  // Scale up small images for better OCR
  const scale = Math.max(1, Math.min(2, 1500 / Math.max(w, h)));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);

  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  // Get image data for processing
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Convert to grayscale and enhance contrast
  for (let i = 0; i < data.length; i += 4) {
    // Grayscale
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];

    // Contrast enhancement (stretch histogram)
    const enhanced = Math.min(255, Math.max(0, (gray - 128) * 1.5 + 128));

    // Simple threshold for cleaner text
    const final = enhanced > 140 ? 255 : enhanced < 80 ? 0 : enhanced;

    data[i] = final;
    data[i + 1] = final;
    data[i + 2] = final;
  }

  ctx.putImageData(imageData, 0, 0);

  // Apply slight sharpening via unsharp mask technique
  // Draw slightly blurred version and subtract
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = canvas.width;
  tempCanvas.height = canvas.height;
  const tempCtx = tempCanvas.getContext("2d")!;
  tempCtx.filter = "blur(1px)";
  tempCtx.drawImage(canvas, 0, 0);

  ctx.globalCompositeOperation = "difference";
  ctx.globalAlpha = 0.15;
  ctx.drawImage(tempCanvas, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1.0;

  return canvas;
}

/**
 * Extract the most likely medicine name from OCR text
 */
export function extractMedicineName(rawText: string): { name: string | null; candidates: string[] } {
  if (!rawText || rawText.trim().length < 2) return { name: null, candidates: [] };

  // Split into lines and clean each
  const lines = rawText
    .split(/[\n\r]+/)
    .map(l => l.trim())
    .filter(l => l.length > 2);

  const candidates: { text: string; score: number }[] = [];

  for (const line of lines) {
    // Clean the line
    const cleaned = line
      .replace(DOSAGE_PATTERN, " ")
      .replace(FORM_SUFFIXES, " ")
      .replace(/[^a-zA-Z\s\-']/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (cleaned.length < 3) continue;

    // Split into words and filter noise
    const words = cleaned.split(/\s+/).filter(w => {
      if (w.length < 3) return false;
      if (NOISE_WORDS.has(w.toLowerCase())) return false;
      return true;
    });

    if (words.length === 0) continue;

    // Reconstruct candidate
    const candidate = words.slice(0, 3).join(" "); // Max 3 words for a medicine name
    if (candidate.length < 3) continue;

    // Score the candidate
    let score = 0;

    // Bonus: starts with uppercase
    if (/^[A-Z]/.test(candidate)) score += 3;

    // Bonus: all-caps (brand names often are)
    if (candidate === candidate.toUpperCase() && candidate.length > 3) score += 4;

    // Bonus: appears early in text (medicine name usually at top of label)
    const lineIndex = lines.indexOf(line);
    score += Math.max(0, 5 - lineIndex);

    // Bonus: looks like a proper name
    if (MEDICINE_NAME_PATTERN.test(candidate)) score += 2;

    // Bonus: reasonable length for a medicine name
    if (candidate.length >= 4 && candidate.length <= 30) score += 2;

    // Penalty: too many words
    if (words.length > 3) score -= 2;

    // Penalty: contains only very common words
    const allCommon = words.every(w => NOISE_WORDS.has(w.toLowerCase()));
    if (allCommon) score -= 10;

    candidates.push({ text: candidate, score });
  }

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  // Deduplicate
  const seen = new Set<string>();
  const unique = candidates.filter(c => {
    const key = c.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const allCandidates = unique.slice(0, 5).map(c => c.text);
  const bestName = allCandidates[0] || null;

  return { name: bestName, candidates: allCandidates };
}

/**
 * Run OCR on a video frame or image
 */
// Reuse a single Tesseract worker across calls instead of spawning a brand
// new one (which loads the WASM engine + language data from scratch) on
// every single recognizeText() call — this was the dominant cause of lag
// during live/continuous OCR scanning, since recognizeText() is invoked
// repeatedly (every ~1.8-3s) while a scan is in progress.
let workerPromise: ReturnType<typeof Tesseract.createWorker> | null = null;
let currentOnProgress: ((progress: number) => void) | null = null;

async function getOcrWorker() {
  if (!workerPromise) {
    workerPromise = Tesseract.createWorker("eng", 1, {
      logger: (m) => {
        if (m.status === "recognizing text" && currentOnProgress) {
          currentOnProgress(m.progress);
        }
      },
    });
  }
  return workerPromise;
}

export async function recognizeText(
  source: HTMLVideoElement | HTMLImageElement | ImageBitmap,
  onProgress?: (progress: number) => void
): Promise<OCRResult> {
  // Preprocess the image
  const processedCanvas = preprocessImage(source);

  // Convert canvas to blob for Tesseract
  const blob = await new Promise<Blob>((resolve) => {
    processedCanvas.toBlob((b) => resolve(b!), "image/png");
  });

  // Run Tesseract OCR on the shared worker
  const worker = await getOcrWorker();
  currentOnProgress = onProgress ?? null;

  let result;
  try {
    result = await worker.recognize(blob);
  } catch (err) {
    // Self-heal: if the shared worker ends up in a bad state, drop it so
    // the next call spins up a fresh one instead of failing indefinitely.
    workerPromise = null;
    throw err;
  } finally {
    currentOnProgress = null;
  }

  const rawText = result.data.text;
  const confidence = result.data.confidence;

  // Extract medicine name
  const { name, candidates } = extractMedicineName(rawText);

  return {
    rawText,
    medicineName: name,
    confidence,
    allCandidates: candidates,
  };
}

/**
 * Quick OCR scan of a video frame (lower quality but faster)
 * Used for real-time scanning loop
 */
export async function quickScanFrame(video: HTMLVideoElement): Promise<OCRResult | null> {
  if (video.readyState < 2) return null;

  // Capture center region of the video (where label likely is)
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;

  const vw = video.videoWidth;
  const vh = video.videoHeight;

  // Crop to center 70% of the frame
  const cropX = Math.round(vw * 0.15);
  const cropY = Math.round(vh * 0.15);
  const cropW = Math.round(vw * 0.7);
  const cropH = Math.round(vh * 0.7);

  canvas.width = cropW;
  canvas.height = cropH;
  ctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  // Create bitmap for preprocessing
  const bitmap = await createImageBitmap(canvas);

  try {
    const result = await recognizeText(bitmap);
    // Only return if we have a reasonable medicine name with good confidence
    if (result.medicineName && result.confidence > 40) {
      return result;
    }
    return null;
  } catch {
    return null;
  }
}
