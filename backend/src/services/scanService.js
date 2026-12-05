import crypto from "node:crypto";
import {
  createScanEvent,
  deleteAllScanEvents,
  deleteScanEvent,
  getScanEventById,
  listScanEvents,
  watchScanEvents,
} from "../db/repositories/scanRepository.js";
import {
  incrementAggregates,
  resetAggregates,
} from "../db/repositories/statsRepository.js";
import { consumeScanQuota } from "../db/repositories/userRepository.js";
import { getBucketKeys } from "../utils/dateBuckets.js";
import { AppError } from "../utils/errors.js";

const makeScanId = () => `scan_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
const stableScanIdFromKey = (key) =>
  `scan_${crypto.createHash("sha256").update(String(key)).digest("hex").slice(0, 24)}`;
const monthKeyFromTimestamp = (timestampMs) => {
  const date = new Date(timestampMs);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}`;
};
const normalizeNameKey = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const normalizeProductKey = (payload) => {
  const base = payload.itemId || normalizeNameKey(payload.name) || JSON.stringify(payload.details ?? {});
  return crypto.createHash("sha256").update(String(base).trim().toLowerCase()).digest("hex").slice(0, 32);
};

export async function recordScan(uid, payload) {
  const timestamp = payload.timestamp ?? Date.now();
  const bucketKeys = getBucketKeys(timestamp);
  const productKey = normalizeProductKey(payload);
  const nameKey = normalizeNameKey(payload.name);
  const scanId = payload.idempotencyKey
    ? stableScanIdFromKey(`${uid}:${payload.idempotencyKey}`)
    : makeScanId();

  const scanEvent = {
    id: scanId,
    userId: uid,
    itemId: payload.itemId,
    timestamp,
    type: payload.type,
    name: payload.name,
    score: payload.score,
    icon: payload.icon,
    monthKey: monthKeyFromTimestamp(timestamp),
    productKey,
    nameKey,
    details: payload.details ?? {},
  };

  const existing = await getScanEventById(uid, scanEvent.id);
  if (existing) {
    return existing;
  }

  const quotaReservation = await consumeScanQuota(uid, {
    scanId: scanEvent.id,
    productKey,
    nameKey,
  });
  if (quotaReservation?.blocked) {
    throw new AppError("Monthly free scan limit reached. Upgrade to Pro for unlimited scans.", 403, {
      code: "SCAN_LIMIT_REACHED",
      quota: quotaReservation.quota,
    });
  }

  await createScanEvent(uid, scanEvent);
  await incrementAggregates(uid, bucketKeys, payload.type, payload.details ?? {}, 1);
  return scanEvent;
}

export async function getScans(uid, query) {
  return listScanEvents(uid, { limit: query.limit });
}

export async function removeScan(uid, scanId) {
  const existing = await getScanEventById(uid, scanId);
  if (!existing) {
    throw new AppError("Scan record not found.", 404);
  }

  const buckets = getBucketKeys(existing.timestamp);
  await deleteScanEvent(uid, scanId);
  await incrementAggregates(uid, buckets, existing.type, existing.details ?? {}, -1);
}

export async function clearScans(uid) {
  await deleteAllScanEvents(uid);
  await resetAggregates(uid);
}

export function streamScans(uid, options) {
  return watchScanEvents(uid, options);
}
