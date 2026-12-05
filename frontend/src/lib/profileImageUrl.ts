/**
 * Returns true only for URLs safe to pass to <img src>. Avoids mounting images with empty or junk src.
 */
export function isValidProfileImageUrl(url: string | null | undefined): boolean {
  if (url == null) return false;
  const u = String(url).trim();
  if (!u) return false;
  const lower = u.toLowerCase();
  if (lower === "null" || lower === "undefined") return false;
  if (u.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getUserProfileInitial(displayName?: string | null, email?: string | null): string {
  const fromDisplay = displayName?.trim();
  if (fromDisplay) {
    const ch = Array.from(fromDisplay)[0];
    if (ch) return ch.toLocaleUpperCase();
  }
  const local = email?.split("@")[0]?.trim();
  if (local) {
    const ch = Array.from(local)[0];
    if (ch) return ch.toLocaleUpperCase();
  }
  return "?";
}
