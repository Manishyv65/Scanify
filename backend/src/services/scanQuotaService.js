import {
  getScanQuotaSnapshot,
  sweepMonthlyScanQuotaResets,
  watchScanQuota,
} from "../db/repositories/userRepository.js";

export async function fetchScanQuota(uid) {
  return getScanQuotaSnapshot(uid);
}

let sweepInProgress = false;
export async function runScanQuotaResetSweep() {
  if (sweepInProgress) return 0;
  sweepInProgress = true;
  try {
    return await sweepMonthlyScanQuotaResets();
  } finally {
    sweepInProgress = false;
  }
}

export function streamScanQuota(uid, handlers) {
  return watchScanQuota(uid, handlers);
}
