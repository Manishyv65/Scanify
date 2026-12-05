import { env } from "../config/env.js";
import { runSubscriptionExpirySweep } from "./subscriptionService.js";

export function startSubscriptionExpiryJob() {
  const intervalMs = env.SUBSCRIPTION_SWEEP_INTERVAL_MS;
  if (!intervalMs) return () => {};

  const run = async () => {
    try {
      await runSubscriptionExpirySweep();
    } catch (error) {
      console.error("Subscription expiry sweep failed:", error);
    }
  };

  void run();
  const timer = setInterval(() => {
    void run();
  }, intervalMs);

  return () => clearInterval(timer);
}
