import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateQuery } from "../middleware/validate.js";
import { requirePro } from "../middleware/requirePro.js";
import {
  dailyReportQuerySchema,
  monthlyReportQuerySchema,
  weeklyReportQuerySchema,
} from "../validators/reportSchemas.js";
import {
  getDaily,
  getMonthly,
  getSummary,
  getWeekly,
} from "../controllers/reportController.js";

const router = Router();

router.get("/daily", asyncHandler(requirePro), validateQuery(dailyReportQuerySchema), asyncHandler(getDaily));
router.get("/weekly", asyncHandler(requirePro), validateQuery(weeklyReportQuerySchema), asyncHandler(getWeekly));
router.get("/monthly", asyncHandler(requirePro), validateQuery(monthlyReportQuerySchema), asyncHandler(getMonthly));
router.get("/summary", asyncHandler(getSummary));

export default router;
