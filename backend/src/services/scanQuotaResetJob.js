import { env } from "../config/env.js";
import { runScanQuotaResetSweep } from "./scanQuotaService.js";

export function startScanQuotaResetJob() {
  const intervalMs = env.SCAN_QUOTA_SWEEP_INTERVAL_MS;
  if (!intervalMs) return () => {};

  const run = async () => {
    try {
      await runScanQuotaResetSweep();
    } catch (error) {
      console.error("Scan quota reset sweep failed:", error);
    }
  };

  void run();
  const timer = setInterval(() => {
    void run();
  }, intervalMs);
  return () => clearInterval(timer);
}
