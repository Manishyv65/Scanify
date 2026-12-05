import { getSubscriptionStatus } from "../services/subscriptionService.js";
import { AppError } from "../utils/errors.js";

export async function requirePro(req, _res, next) {
  const snapshot = await getSubscriptionStatus(req.user.uid);
  if (snapshot.status !== "pro") {
    throw new AppError("This feature requires an active Pro subscription.", 403, {
      code: "PRO_REQUIRED",
      subscriptionStatus: snapshot.status,
    });
  }
  next();
}
