// ── Security utilities: input sanitization, XSS prevention, validation ──
import DOMPurify from "dompurify";

/** Sanitize any string to prevent XSS — strips all HTML tags */
export function sanitize(input: string): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).trim();
}

/** Sanitize but allow safe inline HTML (bold, italic, links) */
export function sanitizeHTML(input: string): string {
  if (!input) return "";
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ["b", "i", "em", "strong", "a", "br", "p", "ul", "li"],
    ALLOWED_ATTR: ["href", "target", "rel"],
  });
}

/** Validate email format */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 255;
}

/** Validate name: letters, spaces, hyphens, apostrophes only */
export function isValidName(name: string): boolean {
  return /^[\p{L}\s'-]{1,100}$/u.test(name);
}

/** Validate password strength */
export function isValidPassword(password: string): boolean {
  return password.length >= 6 && password.length <= 128;
}

/** Validate barcode: alphanumeric, 1-50 chars */
export function isValidBarcode(input: string): boolean {
  return /^[a-zA-Z0-9-]{1,50}$/.test(input);
}

/** Validate search query: reasonable length, no script tags */
export function sanitizeSearchQuery(query: string): string {
  return sanitize(query).slice(0, 200);
}

/** Enforce HTTPS for fetch URLs in production */
export function enforceHTTPS(url: string): string {
  if (import.meta.env.PROD && url.startsWith("http://")) {
    return url.replace("http://", "https://");
  }
  return url;
}

/** Strip sensitive data from objects before logging */
export function redactSensitive(obj: Record<string, unknown>): Record<string, unknown> {
  const sensitive = ["password", "token", "secret", "apiKey", "authorization"];
  const redacted = { ...obj };
  for (const key of Object.keys(redacted)) {
    if (sensitive.some((s) => key.toLowerCase().includes(s))) {
      redacted[key] = "[REDACTED]";
    }
  }
  return redacted;
}

/** Production-safe logger — no-ops in production builds */
export const secureLog = {
  info: (...args: unknown[]) => {
    if (import.meta.env.DEV) console.info(...args);
  },
  warn: (...args: unknown[]) => {
    if (import.meta.env.DEV) console.warn(...args);
  },
  error: (...args: unknown[]) => {
    // Errors always logged but with redaction in prod
    if (import.meta.env.DEV) {
      console.error(...args);
    } else {
      console.error("[Scanify Error]", args[0] instanceof Error ? args[0].message : args[0]);
    }
  },
};
