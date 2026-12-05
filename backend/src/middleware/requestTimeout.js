import { env } from "../config/env.js";

/**
 * Responds with 503 if a request hasn't finished within REQUEST_TIMEOUT_MS,
 * instead of letting a stuck/slow downstream call (e.g. a hung external API
 * or database call) hold the connection open indefinitely. Does not abort
 * the in-flight handler itself (Node has no safe way to cancel arbitrary
 * async work), it only stops the client from waiting forever — the handler
 * finishing later is a no-op guarded by res.headersSent (see errorHandler).
 */
export function requestTimeout(req, res, next) {
  const timer = setTimeout(() => {
    if (res.headersSent) return;
    res.status(503).json({
      success: false,
      error: { message: "Request timed out. Please try again." },
    });
  }, env.REQUEST_TIMEOUT_MS);

  // Don't let this timer keep the process alive on its own.
  timer.unref?.();

  res.once("finish", () => clearTimeout(timer));
  res.once("close", () => clearTimeout(timer));

  next();
}
