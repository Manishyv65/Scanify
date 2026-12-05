import { app } from "./app.js";
import { env } from "./config/env.js";
import { startSubscriptionExpiryJob } from "./services/subscriptionExpiryJob.js";
import { startScanQuotaResetJob } from "./services/scanQuotaResetJob.js";

const PORT = process.env.PORT || env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Scanify backend listening on port ${PORT}`);

  startSubscriptionExpiryJob();
  startScanQuotaResetJob();
});