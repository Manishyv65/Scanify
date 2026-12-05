import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { env } from "../config/env.js";
import { getAndroidPublisher, isGooglePlayBillingConfigured } from "../config/googlePlay.js";
import {
  claimPurchaseToken,
  ensureUserSubscriptionDefaults,
  expireOverdueSubscriptions,
  getSubscriptionSnapshot,
  logSubscriptionTransaction,
  markSubscriptionExpiredIfDue,
  reserveNotificationEvent,
  updateSubscriptionState,
  watchSubscription,
} from "../db/repositories/subscriptionRepository.js";
import { db } from "../config/firebaseAdmin.js";
import { AppError } from "../utils/errors.js";

const oidcClient = new OAuth2Client();

function requireAndroidPublisher() {
  const client = getAndroidPublisher();
  if (!client) {
    throw new AppError(
      "Google Play Billing is not configured. Set GOOGLE_PLAY_SERVICE_ACCOUNT_KEY (or FIREBASE_SERVICE_ACCOUNT_KEY with Play Console access) in the backend environment.",
      503,
      { code: "GOOGLE_PLAY_NOT_CONFIGURED" },
    );
  }
  return client;
}

export function buildPaymentReadiness() {
  const configured = isGooglePlayBillingConfigured();
  return {
    checkoutReady: configured,
    webhookReady: Boolean(env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL),
    missingServiceAccount: !configured,
    missingRtdnServiceAccountEmail: configured && !env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL,
    // So the app doesn't have to hardcode product/base-plan IDs separately
    // from the backend's own configuration.
    plans: {
      monthly: { productId: env.GOOGLE_PLAY_MONTHLY_PRODUCT_ID, basePlanId: env.GOOGLE_PLAY_MONTHLY_BASE_PLAN_ID },
      yearly: { productId: env.GOOGLE_PLAY_YEARLY_PRODUCT_ID, basePlanId: env.GOOGLE_PLAY_YEARLY_BASE_PLAN_ID },
    },
  };
}

/** Maps a Play Console productId + basePlanId back to this app's plan types. */
function resolvePlanType(productId, basePlanId) {
  if (productId === env.GOOGLE_PLAY_MONTHLY_PRODUCT_ID && basePlanId === env.GOOGLE_PLAY_MONTHLY_BASE_PLAN_ID) {
    return "monthly";
  }
  if (productId === env.GOOGLE_PLAY_YEARLY_PRODUCT_ID && basePlanId === env.GOOGLE_PLAY_YEARLY_BASE_PLAN_ID) {
    return "yearly";
  }
  return null;
}

function hashUid(uid) {
  return crypto.createHash("sha256").update(String(uid)).digest("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

/**
 * Maps a Play `SubscriptionPurchaseV2` subscriptionState to this app's
 * status model. Per Google's guidance: keep entitlement active during a
 * grace period (payment is being retried, don't punish the user yet);
 * revoke it during account hold (payment has definitively failed).
 */
function mapSubscriptionState(subscriptionState) {
  switch (subscriptionState) {
    case "SUBSCRIPTION_STATE_ACTIVE":
    case "SUBSCRIPTION_STATE_IN_GRACE_PERIOD":
      return { status: "pro" };
    case "SUBSCRIPTION_STATE_CANCELED":
      // Still entitled until the already-paid-for period actually ends;
      // expiryDate/cancelAtPeriodEnd communicate the rest.
      return { status: "pro", cancelAtPeriodEnd: true };
    case "SUBSCRIPTION_STATE_ON_HOLD":
    case "SUBSCRIPTION_STATE_PAUSED":
      return { status: "expired" };
    case "SUBSCRIPTION_STATE_EXPIRED":
      return { status: "expired" };
    case "SUBSCRIPTION_STATE_PENDING":
      // Purchase started but payment isn't confirmed yet — not entitled.
      return { status: "free" };
    default:
      return { status: "free" };
  }
}

/** Fetches the authoritative subscription state from Google and normalizes
 * it into this app's shape. Throws AppError if the token/product don't
 * resolve to a real, recognized purchase. */
async function fetchAuthoritativePurchase(purchaseToken) {
  const publisher = requireAndroidPublisher();
  let response;
  try {
    response = await publisher.purchases.subscriptionsv2.get({
      packageName: env.GOOGLE_PLAY_PACKAGE_NAME,
      token: purchaseToken,
    });
  } catch (err) {
    const status = err?.code === 404 || err?.response?.status === 404 ? 400 : 502;
    throw new AppError(
      status === 400 ? "Purchase token not found." : "Could not reach Google Play to verify this purchase.",
      status,
    );
  }

  const data = response.data;
  const lineItem = Array.isArray(data.lineItems) ? data.lineItems[0] : null;
  if (!lineItem) {
    throw new AppError("Purchase has no subscription line items.", 400);
  }

  const productId = lineItem.productId;
  const basePlanId = lineItem.offerDetails?.basePlanId ?? null;
  const planType = resolvePlanType(productId, basePlanId);
  if (!planType) {
    throw new AppError("Purchase does not match a known Scanify Pro plan.", 400);
  }

  const mapped = mapSubscriptionState(data.subscriptionState);
  const expiryDate = lineItem.expiryTime ? new Date(lineItem.expiryTime).getTime() : null;
  const startDate = data.startTime ? new Date(data.startTime).getTime() : Date.now();

  return {
    raw: data,
    planType,
    productId,
    basePlanId,
    status: mapped.status,
    cancelAtPeriodEnd: Boolean(mapped.cancelAtPeriodEnd),
    expiryDate,
    startDate,
    orderId: data.latestOrderId ?? null,
    acknowledged: data.acknowledgementState === "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
    obfuscatedExternalAccountId: data.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
  };
}

async function acknowledgeIfNeeded(publisher, productId, purchaseToken, alreadyAcknowledged) {
  if (alreadyAcknowledged) return;
  try {
    await publisher.purchases.subscriptions.acknowledge({
      packageName: env.GOOGLE_PLAY_PACKAGE_NAME,
      subscriptionId: productId,
      token: purchaseToken,
      requestBody: {},
    });
  } catch (err) {
    // Google returns 400 if it was *just* acknowledged by a concurrent call
    // (e.g. an RTDN arriving at the same moment) — treat that as success.
    const alreadyAckError = err?.code === 400 || err?.response?.status === 400;
    if (!alreadyAckError) throw err;
  }
}

async function applyAuthoritativeState(uid, purchaseToken, purchase, source) {
  await updateSubscriptionState(uid, {
    status: purchase.status,
    planType: purchase.planType,
    startDate: purchase.startDate,
    expiryDate: purchase.expiryDate,
    transactionId: purchase.orderId ?? purchaseToken,
    orderId: purchase.orderId,
    purchaseToken,
    productId: purchase.productId,
    basePlanId: purchase.basePlanId,
    currentPeriodStart: purchase.startDate,
    currentPeriodEnd: purchase.expiryDate,
    cancelAtPeriodEnd: purchase.cancelAtPeriodEnd,
    lastPaymentStatus: purchase.status,
  });

  await logSubscriptionTransaction(uid, {
    id: `${source}_${purchase.orderId ?? hashToken(purchaseToken).slice(0, 16)}_${Date.now()}`,
    type: source,
    orderId: purchase.orderId,
    productId: purchase.productId,
    basePlanId: purchase.basePlanId,
    planType: purchase.planType,
    status: purchase.status,
  });
}

/**
 * Called by the app right after a successful purchase/restore. Verifies the
 * purchase token server-side against Google Play, ties it to the calling
 * account, acknowledges it (required within 3 days or Play auto-refunds),
 * and activates/extends Pro accordingly.
 */
export async function verifyAndActivatePlayPurchase(uid, { purchaseToken, productId }) {
  const publisher = requireAndroidPublisher();
  await ensureUserSubscriptionDefaults(uid);

  const purchase = await fetchAuthoritativePurchase(purchaseToken);
  if (productId && productId !== purchase.productId) {
    throw new AppError("Purchase product does not match the requested plan.", 400);
  }

  // Tie the purchase to this account. A purchase made with a different
  // Google account's obfuscatedAccountId (or none at all, once the field is
  // populated by the client) cannot be claimed by a different Scanify uid.
  if (purchase.obfuscatedExternalAccountId && purchase.obfuscatedExternalAccountId !== hashUid(uid)) {
    throw new AppError("This purchase does not belong to your account.", 403);
  }

  const claim = await claimPurchaseToken(hashToken(purchaseToken), uid);
  if (claim === "conflict") {
    throw new AppError("This purchase is already linked to a different account.", 409);
  }

  await acknowledgeIfNeeded(publisher, purchase.productId, purchaseToken, purchase.acknowledged);
  await applyAuthoritativeState(uid, purchaseToken, purchase, "play_verify_purchase");

  return { duplicate: claim === "owned" };
}

export async function getSubscriptionStatus(uid) {
  await ensureUserSubscriptionDefaults(uid);
  const maybeExpired = await markSubscriptionExpiredIfDue(uid);
  const snapshot = maybeExpired ?? (await getSubscriptionSnapshot(uid));
  return {
    ...snapshot,
    payments: buildPaymentReadiness(),
  };
}

/** Verifies the OIDC bearer token Pub/Sub push subscriptions attach when
 * configured with authentication, so this endpoint can't be spoofed by an
 * arbitrary caller. */
export async function verifyRtdnRequest(authorizationHeader) {
  if (!env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL) {
    throw new AppError("Google Play RTDN endpoint is not configured.", 503);
  }
  const token = authorizationHeader?.startsWith("Bearer ") ? authorizationHeader.slice(7) : null;
  if (!token) {
    throw new AppError("Missing RTDN authorization token.", 401);
  }
  let ticket;
  try {
    ticket = await oidcClient.verifyIdToken({ idToken: token });
  } catch {
    throw new AppError("Invalid RTDN authorization token.", 401);
  }
  const payload = ticket.getPayload();
  if (!payload || payload.email !== env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL || !payload.email_verified) {
    throw new AppError("RTDN authorization token is not from the configured service account.", 401);
  }
}

async function findUidForToken(purchaseToken) {
  const snap = await db.collection("playPurchaseTokens").doc(hashToken(purchaseToken)).get();
  return snap.exists ? snap.data()?.uid ?? null : null;
}

/**
 * Handles a Real-time Developer Notification. Regardless of the specific
 * notificationType, always re-fetches the authoritative current state from
 * Google (never trusts fields on the notification itself) and mirrors it —
 * this uniformly covers renewal, cancellation, expiration, grace period,
 * account hold, and restart with one code path, per Google's own guidance.
 */
export async function handleDeveloperNotification(decodedPayload) {
  const eventId =
    decodedPayload?.subscriptionNotification?.purchaseToken
      ? `sub_${decodedPayload.subscriptionNotification.purchaseToken}_${decodedPayload.subscriptionNotification.notificationType}_${decodedPayload.eventTimeMillis ?? Date.now()}`
      : decodedPayload?.voidedPurchaseNotification?.purchaseToken
        ? `void_${decodedPayload.voidedPurchaseNotification.purchaseToken}_${decodedPayload.eventTimeMillis ?? Date.now()}`
        : `misc_${decodedPayload?.eventTimeMillis ?? Date.now()}_${Math.random().toString(36).slice(2)}`;

  const reserved = await reserveNotificationEvent(eventId, "rtdn");
  if (!reserved) {
    return { processed: true, duplicate: true };
  }

  if (decodedPayload.testNotification) {
    return { processed: true, duplicate: false, test: true };
  }

  const purchaseToken =
    decodedPayload.subscriptionNotification?.purchaseToken ??
    decodedPayload.voidedPurchaseNotification?.purchaseToken ??
    null;
  if (!purchaseToken) {
    return { processed: true, duplicate: false };
  }

  const uid = await findUidForToken(purchaseToken);
  if (!uid) {
    // We have no record of this token (e.g. the app's verify-purchase call
    // never completed) — nothing we can safely act on.
    return { processed: true, duplicate: false, unknownToken: true };
  }

  if (decodedPayload.voidedPurchaseNotification) {
    await updateSubscriptionState(uid, {
      status: "expired",
      cancelAtPeriodEnd: false,
      lastPaymentStatus: "voided",
    });
    await logSubscriptionTransaction(uid, {
      id: `voided_${purchaseToken}_${Date.now()}`,
      type: "play_rtdn_voided",
      status: "voided",
    });
    return { processed: true, duplicate: false };
  }

  const purchase = await fetchAuthoritativePurchase(purchaseToken);
  await applyAuthoritativeState(uid, purchaseToken, purchase, "play_rtdn");
  return { processed: true, duplicate: false };
}

export function streamSubscriptionStatus(uid, handlers) {
  return watchSubscription(uid, handlers);
}

let sweepInProgress = false;
export async function runSubscriptionExpirySweep() {
  if (sweepInProgress) return 0;
  sweepInProgress = true;
  try {
    return await expireOverdueSubscriptions(Date.now());
  } finally {
    sweepInProgress = false;
  }
}
