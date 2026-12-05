import { db, FieldValue } from "../../config/firebaseAdmin.js";
import { withRetry } from "../../utils/retry.js";

const userDoc = (uid) => db.collection("users").doc(uid);
// Dedupes Real-time Developer Notifications and verify-purchase calls so the
// same event/token is never processed twice.
const notificationEventDoc = (eventId) => db.collection("playNotificationEvents").doc(eventId);
// Maps a purchase token to the uid it was first activated for, so the same
// token can never be used to grant Pro to a second, different account.
const purchaseTokenDoc = (tokenHash) => db.collection("playPurchaseTokens").doc(tokenHash);
const transactionDoc = (uid, transactionId) =>
  userDoc(uid).collection("subscriptionTransactions").doc(transactionId);

const toNumberOrNull = (value) => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeStatus = (value) => {
  if (value === "pro" || value === "expired") return value;
  return "free";
};

function normalizeSnapshotData(data = {}) {
  const subscription = data.subscription ?? {};
  return {
    status: normalizeStatus(data.subscription_status),
    planType: subscription.planType === "yearly" ? "yearly" : subscription.planType === "monthly" ? "monthly" : null,
    startDate: toNumberOrNull(subscription.startDate),
    expiryDate: toNumberOrNull(subscription.expiryDate),
    transactionId: subscription.transactionId ?? null,
    orderId: subscription.orderId ?? null,
    purchaseToken: subscription.purchaseToken ?? null,
    productId: subscription.productId ?? null,
    basePlanId: subscription.basePlanId ?? null,
    currentPeriodStart: toNumberOrNull(subscription.currentPeriodStart),
    currentPeriodEnd: toNumberOrNull(subscription.currentPeriodEnd),
    cancelAtPeriodEnd: Boolean(subscription.cancelAtPeriodEnd),
    lastPaymentStatus: subscription.lastPaymentStatus ?? null,
    updatedAt: subscription.updatedAt ?? null,
  };
}

export async function getSubscriptionSnapshot(uid) {
  return withRetry(async () => {
    const snap = await userDoc(uid).get();
    const data = snap.exists ? snap.data() : {};
    return normalizeSnapshotData(data);
  });
}

const defaultSubscriptionFields = () => ({
  planType: null,
  startDate: null,
  expiryDate: null,
  transactionId: null,
  orderId: null,
  purchaseToken: null,
  productId: null,
  basePlanId: null,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  lastPaymentStatus: null,
  updatedAt: FieldValue.serverTimestamp(),
});

/** Ensure new users have subscription fields; never overwrite existing Pro state. */
export async function ensureUserSubscriptionDefaults(uid) {
  return withRetry(async () => {
    await db.runTransaction(async (tx) => {
      const ref = userDoc(uid);
      const snap = await tx.get(ref);

      if (!snap.exists) {
        tx.set(ref, {
          subscription_status: "free",
          subscription: defaultSubscriptionFields(),
        });
        return;
      }

      const data = snap.data();
      const patch = {};

      if (data.subscription_status === undefined || data.subscription_status === null) {
        patch.subscription_status = "free";
      }

      const hasPaidSubscription =
        data.subscription_status === "pro" || data.subscription_status === "expired";
      if (
        (!data.subscription || typeof data.subscription !== "object") &&
        !hasPaidSubscription
      ) {
        patch.subscription = defaultSubscriptionFields();
      }

      if (Object.keys(patch).length === 0) return;
      tx.set(ref, patch, { merge: true });
    });
  });
}

export async function reserveNotificationEvent(eventId, eventType) {
  return withRetry(async () => {
    return db.runTransaction(async (tx) => {
      const ref = notificationEventDoc(eventId);
      const snap = await tx.get(ref);
      if (snap.exists) {
        return false;
      }
      tx.set(ref, {
        eventId,
        eventType,
        receivedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
  });
}

/**
 * Claims a purchase token for a uid. Returns "claimed" the first time,
 * "owned" if this uid already owns it (safe to keep processing — renewals
 * and repeated RTDNs reuse the same token), or "conflict" if a *different*
 * uid already owns it (reject — prevents one purchase token being used to
 * grant Pro to more than one account).
 */
export async function claimPurchaseToken(tokenHash, uid) {
  return withRetry(async () => {
    return db.runTransaction(async (tx) => {
      const ref = purchaseTokenDoc(tokenHash);
      const snap = await tx.get(ref);
      if (!snap.exists) {
        tx.set(ref, { uid, claimedAt: FieldValue.serverTimestamp() });
        return "claimed";
      }
      const existingUid = snap.data()?.uid;
      return existingUid === uid ? "owned" : "conflict";
    });
  });
}

export async function updateSubscriptionState(uid, nextState) {
  return withRetry(async () => {
    const normalized = {
      status: normalizeStatus(nextState.status),
      planType: nextState.planType === "yearly" ? "yearly" : nextState.planType === "monthly" ? "monthly" : null,
      startDate: toNumberOrNull(nextState.startDate),
      expiryDate: toNumberOrNull(nextState.expiryDate),
      transactionId: nextState.transactionId ?? null,
      orderId: nextState.orderId ?? null,
      purchaseToken: nextState.purchaseToken ?? null,
      productId: nextState.productId ?? null,
      basePlanId: nextState.basePlanId ?? null,
      currentPeriodStart: toNumberOrNull(nextState.currentPeriodStart),
      currentPeriodEnd: toNumberOrNull(nextState.currentPeriodEnd),
      cancelAtPeriodEnd: Boolean(nextState.cancelAtPeriodEnd),
      lastPaymentStatus: nextState.lastPaymentStatus ?? null,
    };

    await userDoc(uid).set(
      {
        subscription_status: normalized.status,
        subscription: {
          ...normalized,
          updatedAt: FieldValue.serverTimestamp(),
        },
      },
      { merge: true },
    );
  });
}

export async function logSubscriptionTransaction(uid, transaction) {
  return withRetry(async () => {
    const txId = String(transaction.id ?? transaction.transactionId ?? `tx_${Date.now()}`);
    await transactionDoc(uid, txId).set(
      {
        ...transaction,
        id: txId,
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export async function markSubscriptionExpiredIfDue(uid, nowMs = Date.now()) {
  return withRetry(async () => {
    return db.runTransaction(async (tx) => {
      const ref = userDoc(uid);
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const data = normalizeSnapshotData(snap.data());
      if (data.status !== "pro") return data;
      if (!data.expiryDate || data.expiryDate > nowMs) return data;

      const next = {
        ...data,
        status: "expired",
        lastPaymentStatus: "expired",
      };
      tx.set(
        ref,
        {
          subscription_status: "expired",
          subscription: {
            ...next,
            updatedAt: FieldValue.serverTimestamp(),
          },
        },
        { merge: true },
      );
      return next;
    });
  });
}

export async function expireOverdueSubscriptions(nowMs = Date.now()) {
  return withRetry(async () => {
    const usersRef = db.collection("users");
    let expiredCount = 0;

    while (true) {
      const snap = await usersRef
        .where("subscription_status", "==", "pro")
        .where("subscription.expiryDate", "<=", nowMs)
        .limit(200)
        .get();

      if (snap.empty) break;

      const batch = db.batch();
      snap.docs.forEach((doc) => {
        batch.set(
          doc.ref,
          {
            subscription_status: "expired",
            subscription: {
              lastPaymentStatus: "expired",
              updatedAt: FieldValue.serverTimestamp(),
            },
          },
          { merge: true },
        );
      });
      await batch.commit();
      expiredCount += snap.size;

      if (snap.size < 200) break;
    }

    return expiredCount;
  });
}

export function watchSubscription(uid, { onChange, onError }) {
  return userDoc(uid).onSnapshot(
    (snap) => {
      const data = snap.exists ? snap.data() : {};
      onChange(normalizeSnapshotData(data));
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}
