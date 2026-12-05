import { env } from "../config/env.js";
import { getUserFromIdToken, getUserFromSessionCookie } from "../services/authService.js";
import { AppError } from "../utils/errors.js";

export async function authenticate(req, _res, next) {
  const sessionCookie = req.cookies?.[env.SESSION_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : null;

  try {
    const user =
      (await getUserFromSessionCookie(sessionCookie)) ??
      (await getUserFromIdToken(bearerToken));
    if (!user) {
      return next(new AppError("Unauthorized session.", 401));
    }
    req.user = user;
    return next();
  } catch {
    return next(new AppError("Unauthorized session.", 401));
  }
}
