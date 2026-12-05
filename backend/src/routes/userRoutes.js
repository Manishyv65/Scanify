import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateBody } from "../middleware/validate.js";
import { updateSettingsSchema } from "../validators/userSchemas.js";
import { updateProfileSchema } from "../validators/authSchemas.js";
import {
  getProfile,
  getSettings,
  updateProfile,
  updateSettings,
} from "../controllers/userController.js";

const router = Router();

router.get("/profile", asyncHandler(getProfile));
router.put("/profile", validateBody(updateProfileSchema), asyncHandler(updateProfile));
router.get("/settings", asyncHandler(getSettings));
router.put("/settings", validateBody(updateSettingsSchema), asyncHandler(updateSettings));

export default router;
