import { db, FieldValue } from "../../config/firebaseAdmin.js";
import { withRetry } from "../../utils/retry.js";

const userDoc = (uid) => db.collection("users").doc(uid);
const scanAuditDoc = (uid, scanId) => userDoc(uid).collection("scanQuotaAudit").doc(scanId);
const safeDocIdSegment = (value) => encodeURIComponent(String(value ?? ""));
const productIndexDoc = (uid, monthKey, productKey) =>
  userDoc(uid)
    .collection("productScanIndex")
    .doc(`${safeDocIdSegment(monthKey)}_${safeDocIdSegment(productKey)}`);
const scanEventsCollection = (uid) => userDoc(uid).collection("scanEvents");
const currentMonthKey = () => {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}`;
};
const normalizeText = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const isLikelyBarcode = (value) => /^\d{8,14}$/.test(String(value ?? "").trim());
const monthRange = (monthKey) => {
  const [year, month] = String(monthKey)
    .split("-")
    .map((part) => Number(part));
  const start = Date.UTC(year, month - 1, 1);
  const end = Date.UTC(year, month, 1);
  return { start, end };
};
const canonicalProductKeyFromEvent = (data = {}, fallbackId = "") => {
  const type = data.type === "medicine" ? "medicine" : "food";
  const nameKey = normalizeText(data.nameKey ?? data.name);
  const itemId = normalizeText(data.itemId);
  const productKey = normalizeText(data.productKey);

  if (type === "food") {
    if (itemId && isLikelyBarcode(itemId)) return `food:barcode:${itemId}`;
    if (productKey) return `food:key:${productKey}`;
    if (nameKey) return `food:name:${nameKey}`;
    if (itemId) return `food:item:${itemId}`;
    return `food:fallback:${fallbackId}`;
  }

  if (productKey) return `medicine:key:${productKey}`;
  if (itemId) return `medicine:item:${itemId}`;
  if (nameKey) return `medicine:name:${nameKey}`;
  return `medicine:fallback:${fallbackId}`;
};

async function distinctProductsForMonth(uid, monthKey) {
  const { start, end } = monthRange(monthKey);
  const snap = await scanEventsCollection(uid)
    .where("timestamp", ">=", start)
    .where("timestamp", "<", end)
    .select("productKey", "itemId", "name")
    .get();

  const unique = new Set();
  snap.docs.forEach((doc) => {
    const data = doc.data() ?? {};
    unique.add(canonicalProductKeyFromEvent(data, doc.id));
  });
  return unique.size;
}

export async function upsertUserOnLogin({ uid, email, displayName }) {
  return withRetry(async () => {
    await db.runTransaction(async (tx) => {
      const ref = userDoc(uid);
      const snap = await tx.get(ref);
      const existingCreatedAt = snap.exists ? (snap.get("createdAt") ?? null) : null;
      const existingSubscriptionStatus = snap.exists ? snap.get("subscription_status") : null;
      const existingSubscription = snap.exists ? snap.get("subscription") : null;
      const existingMonthlyScanCount = snap.exists ? snap.get("monthly_scan_count") : null;
      const existingLastResetDate = snap.exists ? snap.get("last_reset_date") : null;

      const payload = {
        uid,
        email: email ?? "",
        name: displayName || "Anonymous",
        createdAt: existingCreatedAt ?? FieldValue.serverTimestamp(),
        lastLogin: FieldValue.serverTimestamp(),
        subscription_status:
          existingSubscriptionStatus === "pro" || existingSubscriptionStatus === "expired"
            ? existingSubscriptionStatus
            : "free",
        subscription: existingSubscription ?? {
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
        },
        monthly_scan_count: Number.isFinite(Number(existingMonthlyScanCount))
          ? Number(existingMonthlyScanCount)
          : 0,
        last_reset_date: typeof existingLastResetDate === "string" ? existingLastResetDate : currentMonthKey(),
      };

      if (snap.exists) {
        tx.set(ref, payload, { merge: true });
        return;
      }

      tx.set(ref, {
        ...payload,
        totalScans: 0,
        lastScanAt: null,
      });
    });
  });
}

export async function upsertUserProfileFields({ uid, email, displayName }) {
  return withRetry(async () => {
    await db.runTransaction(async (tx) => {
      const ref = userDoc(uid);
      const snap = await tx.get(ref);
      const existingCreatedAt = snap.exists ? (snap.get("createdAt") ?? null) : null;

      tx.set(
        ref,
        {
          uid,
          email: email ?? "",
          name: displayName || "Anonymous",
          createdAt: existingCreatedAt ?? FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });
  });
}

export async function incrementUserProgress(uid) {
  return withRetry(async () => {
    await userDoc(uid).set(
      {
        totalScans: FieldValue.increment(1),
        lastScanAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

export async function getScanQuotaSnapshot(uid) {
  return withRetry(async () => {
    const [snap, usedScans] = await Promise.all([userDoc(uid).get(), distinctProductsForMonth(uid, currentMonthKey())]);
    const data = snap.exists ? snap.data() : {};
    const monthKey = currentMonthKey();
    const subscriptionStatus =
      data.subscription_status === "pro" || data.subscription_status === "expired"
        ? data.subscription_status
        : "free";
    const freeLimit = 15;

    // Only write back when the recomputed values actually differ from what's
    // already stored — this is a read endpoint, and writing unconditionally
    // on every call adds needless Firestore writes (and would also
    // needlessly re-trigger any active watchScanQuota listener for this
    // user).
    const currentCount = Number(data.monthly_scan_count ?? 0);
    const currentResetDate = data.last_reset_date;
    if (currentCount !== usedScans || currentResetDate !== monthKey) {
      await userDoc(uid).set(
        {
          monthly_scan_count: usedScans,
          last_reset_date: monthKey,
        },
        { merge: true },
      );
    }

    return {
      freeLimit,
      usedScans: Math.max(0, usedScans),
      remainingScans: subscriptionStatus === "pro" ? null : Math.max(0, freeLimit - Math.max(0, usedScans)),
      subscriptionStatus,
      monthKey,
      lastResetDate: monthKey,
      unlimited: subscriptionStatus === "pro",
    };
  });
}

export async function consumeScanQuota(uid, { scanId, productKey, nameKey }) {
  return withRetry(async () => {
    return db.runTransaction(async (tx) => {
      const userRef = userDoc(uid);
      const auditRef = scanAuditDoc(uid, scanId);
      const monthKey = currentMonthKey();
      const productRef = productIndexDoc(uid, monthKey, productKey);
      const nameRef = nameKey ? productIndexDoc(uid, monthKey, `name_${nameKey}`) : null;
      const [userSnap, auditSnap, productSnap, nameSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(auditRef),
        tx.get(productRef),
        nameRef ? tx.get(nameRef) : Promise.resolve(null),
      ]);
      if (auditSnap.exists) {
        return { duplicate: true };
      }

      const data = userSnap.exists ? userSnap.data() : {};
      const subscriptionStatus =
        data.subscription_status === "pro" || data.subscription_status === "expired"
          ? data.subscription_status
          : "free";
      const previousCount = Math.max(0, Number(data.monthly_scan_count ?? 0));
      const freeLimit = 15;
      const isKnownProduct =
        productSnap.exists ||
        Boolean(nameSnap?.exists);

      if (subscriptionStatus !== "pro" && !isKnownProduct && previousCount >= freeLimit) {
        return {
          blocked: true,
          quota: {
            freeLimit,
            usedScans: previousCount,
            remainingScans: 0,
            subscriptionStatus,
            monthKey,
            lastResetDate: monthKey,
            unlimited: false,
          },
        };
      }

      const shouldConsumeQuota = subscriptionStatus !== "pro" && !isKnownProduct;
      const nextCount = shouldConsumeQuota ? previousCount + 1 : previousCount;
      tx.set(
        userRef,
        {
          monthly_scan_count: nextCount,
          last_reset_date: monthKey,
          totalScans: FieldValue.increment(1),
          lastScanAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      tx.set(
        productRef,
        {
          productKey,
          firstSeenAt: FieldValue.serverTimestamp(),
          firstSeenMonth: monthKey,
          lastSeenAt: FieldValue.serverTimestamp(),
          scans: FieldValue.increment(1),
        },
        { merge: true },
      );
      if (nameRef && nameKey) {
        tx.set(
          nameRef,
          {
            productKey: `name_${nameKey}`,
            firstSeenAt: FieldValue.serverTimestamp(),
            firstSeenMonth: monthKey,
            lastSeenAt: FieldValue.serverTimestamp(),
            scans: FieldValue.increment(1),
          },
          { merge: true },
        );
      }
      tx.set(
        auditRef,
        {
          scanId,
          monthKey,
          createdAt: FieldValue.serverTimestamp(),
          subscriptionStatus,
          productKey,
          nameKey: nameKey ?? null,
          uniqueDeduction: shouldConsumeQuota,
        },
        { merge: true },
      );

      return {
        blocked: false,
        duplicate: false,
        quota: {
          freeLimit,
          usedScans: nextCount,
          remainingScans: subscriptionStatus === "pro" ? null : Math.max(0, freeLimit - nextCount),
          subscriptionStatus,
          monthKey,
          lastResetDate: monthKey,
          unlimited: subscriptionStatus === "pro",
        },
      };
    });
  });
}

export async function sweepMonthlyScanQuotaResets() {
  return withRetry(async () => {
    const monthKey = currentMonthKey();
    const usersRef = db.collection("users");
    let updatedCount = 0;
    while (true) {
      const snap = await usersRef
        .where("monthly_scan_count", ">", 0)
        .where("last_reset_date", "<", monthKey)
        .limit(200)
        .get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach((doc) => {
        batch.set(
          doc.ref,
          {
            monthly_scan_count: 0,
            last_reset_date: monthKey,
          },
          { merge: true },
        );
      });
      await batch.commit();
      updatedCount += snap.size;
      if (snap.size < 200) break;
    }
    return updatedCount;
  });
}

export function watchScanQuota(uid, { onChange, onError }) {
  return userDoc(uid).onSnapshot(
    async (snap) => {
      const data = snap.exists ? snap.data() : {};
      const monthKey = currentMonthKey();
      const usedScans = await distinctProductsForMonth(uid, monthKey);
      const subscriptionStatus =
        data.subscription_status === "pro" || data.subscription_status === "expired"
          ? data.subscription_status
          : "free";
      const freeLimit = 15;

      // Only write back when the recomputed values actually differ from
      // what's already stored. Writing unconditionally here re-triggers
      // this same onSnapshot listener on every single invocation (Firestore
      // notifies listeners on any write to the watched document, including
      // ones made by this callback itself), causing an infinite read-write
      // loop for as long as the stream connection stays open.
      const currentCount = Number(data.monthly_scan_count ?? 0);
      const currentResetDate = data.last_reset_date;
      if (currentCount !== usedScans || currentResetDate !== monthKey) {
        await userDoc(uid).set(
          {
            monthly_scan_count: usedScans,
            last_reset_date: monthKey,
          },
          { merge: true },
        );
      }

      onChange({
        freeLimit,
        usedScans,
        remainingScans: subscriptionStatus === "pro" ? null : Math.max(0, freeLimit - usedScans),
        subscriptionStatus,
        monthKey,
        lastResetDate: monthKey,
        unlimited: subscriptionStatus === "pro",
      });
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}
