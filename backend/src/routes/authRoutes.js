import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateBody } from "../middleware/validate.js";
import {
  currentSession,
  googleLogin,
  login,
  logout,
  signup,
} from "../controllers/authController.js";
import {
  googleLoginSchema,
  loginSchema,
  signupSchema,
} from "../validators/authSchemas.js";
import { authenticate } from "../middleware/authenticate.js";
import { authRateLimiter } from "../middleware/rateLimit.js";

const router = Router();

router.post("/login", authRateLimiter, validateBody(loginSchema), asyncHandler(login));
router.post("/signup", authRateLimiter, validateBody(signupSchema), asyncHandler(signup));
router.post("/google", authRateLimiter, validateBody(googleLoginSchema), asyncHandler(googleLogin));
router.get("/session", asyncHandler(currentSession));
router.post("/logout", authenticate, asyncHandler(logout));

export default router;
