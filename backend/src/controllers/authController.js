import {
  cookieOptions,
  getUserFromIdToken,
  getUserFromSessionCookie,
  loginWithEmail,
  loginWithGoogle,
  revokeUserSessions,
  signupWithEmail,
  syncUserLoginRecord,
} from "../services/authService.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

const SESSION_COOKIE = env.SESSION_COOKIE_NAME;

export async function login(req, res) {
  const { email, password } = req.validatedBody;
  const { sessionCookie, idToken } = await loginWithEmail(email, password);

  res.cookie(SESSION_COOKIE, sessionCookie, cookieOptions());
  const user = await getUserFromSessionCookie(sessionCookie);
  if (!user) {
    throw new AppError("Unable to create user session.", 401);
  }
  await syncUserLoginRecord(user);
  res.json({ success: true, data: { user, accessToken: idToken } });
}

export async function signup(req, res) {
  const { email, password, name } = req.validatedBody;
  const { sessionCookie, idToken } = await signupWithEmail(email, password, name);

  res.cookie(SESSION_COOKIE, sessionCookie, cookieOptions());
  const user = await getUserFromSessionCookie(sessionCookie);
  if (!user) {
    throw new AppError("Unable to create user session.", 401);
  }
  await syncUserLoginRecord(user);
  res.status(201).json({ success: true, data: { user, accessToken: idToken } });
}

export async function googleLogin(req, res) {
  const { idToken, requestUri } = req.validatedBody;
  const fallbackOrigin = req.get("origin");
  const { sessionCookie, idToken: accessToken } = await loginWithGoogle(idToken, requestUri ?? fallbackOrigin);

  res.cookie(SESSION_COOKIE, sessionCookie, cookieOptions());
  const user = await getUserFromSessionCookie(sessionCookie);
  if (!user) {
    throw new AppError("Unable to create user session.", 401);
  }
  await syncUserLoginRecord(user);
  res.json({ success: true, data: { user, accessToken } });
}

export async function currentSession(req, res) {
  const sessionCookie = req.cookies?.[SESSION_COOKIE];
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : null;
  const user = (await getUserFromSessionCookie(sessionCookie)) ?? (await getUserFromIdToken(bearerToken));

  if (!user) {
    return res.status(401).json({
      success: false,
      error: { message: "Unauthorized session." },
    });
  }

  return res.json({ success: true, data: { user } });
}

export async function logout(req, res) {
  if (req.user?.uid) {
    await revokeUserSessions(req.user.uid);
  }

  const isProduction = env.NODE_ENV === "production";
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  });

  res.json({ success: true });
}
