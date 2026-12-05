import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

/**
 * General API-wide limiter. Generous enough to not disrupt normal usage
 * (including several users sharing one IP behind a NAT/corporate network,
 * and the app's SSE/polling streams), while bounding worst-case abuse.
 */
export const apiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: "Too many requests. Please try again later." },
  },
});

/**
 * Stricter limiter for credential-entry endpoints (login/signup/Google
 * sign-in) specifically, to slow down brute-force and credential-stuffing
 * attempts without blocking a legitimate user who mistypes a password a
 * handful of times.
 */
export const authRateLimiter = rateLimit({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { message: "Too many attempts. Please try again later." },
  },
});
