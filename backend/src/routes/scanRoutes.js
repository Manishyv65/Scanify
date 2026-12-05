import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateBody, validateParams, validateQuery } from "../middleware/validate.js";
import {
  deleteScanParamsSchema,
  listScansQuerySchema,
  recordScanSchema,
} from "../validators/scanSchemas.js";
import {
  deleteAllScans,
  deleteScan,
  getScanQuota,
  listScans,
  postScan,
  streamQuota,
  streamScanEvents,
} from "../controllers/scanController.js";

const router = Router();

router.post("/", validateBody(recordScanSchema), asyncHandler(postScan));
router.get("/quota", asyncHandler(getScanQuota));
router.get("/quota/stream", asyncHandler(streamQuota));
router.get("/", validateQuery(listScansQuerySchema), asyncHandler(listScans));
router.get("/stream", validateQuery(listScansQuerySchema), asyncHandler(streamScanEvents));
router.delete("/:scanId", validateParams(deleteScanParamsSchema), asyncHandler(deleteScan));
router.delete("/", asyncHandler(deleteAllScans));

export default router;
