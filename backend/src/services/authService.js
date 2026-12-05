import { adminAuth } from "../config/firebaseAdmin.js";
import { env } from "../config/env.js";
import {
  upsertUserOnLogin,
  upsertUserProfileFields,
} from "../db/repositories/userRepository.js";
import { AppError } from "../utils/errors.js";
import { withRetry } from "../utils/retry.js";

const IDENTITY_TOOLKIT_BASE = "https://identitytoolkit.googleapis.com/v1/accounts";

const requireWebApiKey = () => {
  if (!env.FIREBASE_WEB_API_KEY) {
    throw new AppError("Backend auth is not configured. Missing FIREBASE_WEB_API_KEY.", 500);
  }
  return env.FIREBASE_WEB_API_KEY;
};

const identityToolkitRequest = async (path, payload) => {
  const key = requireWebApiKey();
  const response = await fetch(`${IDENTITY_TOOLKIT_BASE}:${path}?key=${key}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok || body?.error?.message) {
    throw body?.error?.message ?? "AUTH_REQUEST_FAILED";
  }
  return body;
};

const mapIdentityErrorToHttp = (code) => {
  switch (code) {
    case "INVALID_PASSWORD":
    case "EMAIL_NOT_FOUND":
    case "INVALID_LOGIN_CREDENTIALS":
      return new AppError("Invalid email or password.", 401);
    case "EMAIL_EXISTS":
      return new AppError("Email already in use.", 409);
    case "WEAK_PASSWORD":
      return new AppError("Password does not meet minimum requirements.", 400);
    case "INVALID_IDP_RESPONSE":
    case "INVALID_ID_TOKEN":
      return new AppError("Invalid Google identity token.", 401);
    default:
      return new AppError("Authentication failed.", 401);
  }
};

const toPublicUser = (record) => ({
  uid: record.uid,
  email: record.email ?? "",
  displayName: record.displayName ?? "",
  photoURL: record.photoURL ?? "",
  metadata: {
    creationTime: record.metadata?.creationTime ?? null,
    lastSignInTime: record.metadata?.lastSignInTime ?? null,
  },
});

const sessionExpiresInMs = env.SESSION_COOKIE_MAX_DAYS * 24 * 60 * 60 * 1000;

const createSessionCookie = async (idToken) =>
  withRetry(() => adminAuth.createSessionCookie(idToken, { expiresIn: sessionExpiresInMs }));

export async function loginWithEmail(email, password) {
  try {
    const result = await withRetry(() =>
      identityToolkitRequest("signInWithPassword", {
        email,
        password,
        returnSecureToken: true,
      }),
    );
    const sessionCookie = await createSessionCookie(result.idToken);
    return {
      sessionCookie,
      idToken: result.idToken,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw mapIdentityErrorToHttp(String(error));
  }
}

export async function signupWithEmail(email, password, name) {
  try {
    await withRetry(() => adminAuth.createUser({ email, password, displayName: name }));
    return loginWithEmail(email, password);
  } catch (error) {
    if (error?.code === "auth/email-already-exists") {
      throw new AppError("Email already in use.", 409);
    }
    throw error instanceof AppError ? error : new AppError("Sign up failed.", 400);
  }
}

function resolveGoogleRequestUri(candidateUri) {
  const fallback = env.PRIMARY_FRONTEND_ORIGIN;
  const localCandidate = String(candidateUri ?? "").trim();
  if (!localCandidate) return fallback;

  try {
    const parsed = new URL(localCandidate);
    const normalizedOrigin = parsed.origin;
    if (env.FRONTEND_ORIGINS.includes(normalizedOrigin)) {
      return normalizedOrigin;
    }

    const hostname = parsed.hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return normalizedOrigin;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

export async function loginWithGoogle(googleIdToken, requestUri) {
  try {
    const safeRequestUri = resolveGoogleRequestUri(requestUri);
    const result = await withRetry(() =>
      identityToolkitRequest("signInWithIdp", {
        postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
        requestUri: safeRequestUri,
        returnSecureToken: true,
      }),
    );
    const sessionCookie = await createSessionCookie(result.idToken);
    return {
      sessionCookie,
      idToken: result.idToken,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw mapIdentityErrorToHttp(String(error));
  }
}

export async function getUserFromSessionCookie(sessionCookie) {
  if (!sessionCookie) return null;

  try {
    const decoded = await withRetry(() => adminAuth.verifySessionCookie(sessionCookie, true));
    const userRecord = await withRetry(() => adminAuth.getUser(decoded.uid));
    return toPublicUser(userRecord);
  } catch {
    return null;
  }
}

export async function getUserFromIdToken(idToken) {
  if (!idToken) return null;

  try {
    const decoded = await withRetry(() => adminAuth.verifyIdToken(idToken, true));
    const userRecord = await withRetry(() => adminAuth.getUser(decoded.uid));
    return toPublicUser(userRecord);
  } catch {
    return null;
  }
}

export async function updateUserProfile(uid, patch) {
  const payload = {};
  if (patch.displayName !== undefined) payload.displayName = patch.displayName;
  if (patch.photoURL !== undefined) payload.photoURL = patch.photoURL;

  await withRetry(() => adminAuth.updateUser(uid, payload));
  const userRecord = await withRetry(() => adminAuth.getUser(uid));
  await upsertUserProfileFields({
    uid: userRecord.uid,
    email: userRecord.email,
    displayName: userRecord.displayName,
  });
  return toPublicUser(userRecord);
}

export async function revokeUserSessions(uid) {
  await withRetry(() => adminAuth.revokeRefreshTokens(uid));
}

export async function syncUserLoginRecord(user) {
  await upsertUserOnLogin({
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  });
}

export function cookieOptions() {
  const isProduction = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: sessionExpiresInMs,
  };
}
