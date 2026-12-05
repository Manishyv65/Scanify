import { db } from "../../config/firebaseAdmin.js";
import { withRetry } from "../../utils/retry.js";

const userDoc = (uid) => db.collection("users").doc(uid);
const scansCollection = (uid) => userDoc(uid).collection("scanEvents");

export async function createScanEvent(uid, scanEvent) {
  return withRetry(async () => {
    const ref = scansCollection(uid).doc(scanEvent.id);
    await ref.set(scanEvent);
    return scanEvent;
  });
}

export async function listScanEvents(uid, { limit }) {
  return withRetry(async () => {
    const snapshot = await scansCollection(uid)
      .orderBy("timestamp", "desc")
      .limit(limit)
      .get();

    return snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        timestamp: Number(data.timestamp),
      };
    });
  });
}

export async function getScanEventById(uid, scanId) {
  return withRetry(async () => {
    const doc = await scansCollection(uid).doc(scanId).get();
    if (!doc.exists) return null;
    return {
      id: doc.id,
      ...doc.data(),
      timestamp: Number(doc.data().timestamp),
    };
  });
}

export async function deleteScanEvent(uid, scanId) {
  return withRetry(async () => {
    await scansCollection(uid).doc(scanId).delete();
  });
}

export async function deleteAllScanEvents(uid) {
  return withRetry(async () => {
    const col = scansCollection(uid);
    while (true) {
      const batchSnapshot = await col.limit(250).get();
      if (batchSnapshot.empty) break;

      const batch = db.batch();
      batchSnapshot.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  });
}

export function watchScanEvents(uid, { limit = 120, onChange, onError }) {
  const query = scansCollection(uid)
    .orderBy("timestamp", "desc")
    .limit(limit);

  return query.onSnapshot(
    (snapshot) => {
      const records = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          timestamp: Number(data.timestamp),
        };
      });
      onChange(records);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}
