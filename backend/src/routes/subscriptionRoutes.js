import { Router } from "express";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getStatus, streamStatus, verifyPurchase } from "../controllers/subscriptionController.js";
import { verifyPlayPurchaseSchema } from "../validators/subscriptionSchemas.js";

const router = Router();

router.get("/status", asyncHandler(getStatus));
router.get("/stream", asyncHandler(streamStatus));
router.post("/verify-purchase", validateBody(verifyPlayPurchaseSchema), asyncHandler(verifyPurchase));

export default router;
