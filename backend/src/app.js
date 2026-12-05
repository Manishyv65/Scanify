import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";

import { env } from "./config/env.js";
import { authenticate } from "./middleware/authenticate.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { apiRateLimiter } from "./middleware/rateLimit.js";
import { requestTimeout } from "./middleware/requestTimeout.js";
import authRoutes from "./routes/authRoutes.js";
import scanRoutes from "./routes/scanRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import subscriptionRoutes from "./routes/subscriptionRoutes.js";
import { asyncHandler } from "./utils/asyncHandler.js";
import { playRtdn } from "./controllers/subscriptionController.js";

export const app = express();
app.set("trust proxy", 1);

const allowedOrigins = new Set(
  [
    ...env.FRONTEND_ORIGINS,
    "http://localhost",
    "https://localhost",
    "http://localhost:5173",
    "http://localhost:8081",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:8081",
    "capacitor://localhost",
    "ionic://localhost",
  ],
);

const localhostOriginPattern = /^https?:\/\/localhost(?::\d+)?$/i;
const loopbackOriginPattern = /^https?:\/\/127\.0\.0\.1(?::\d+)?$/i;

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.has(origin) ||
        localhostOriginPattern.test(origin) ||
        loopbackOriginPattern.test(origin)
      ) {
        callback(null, true);
        return;
      }
      console.warn(`[CORS] blocked origin: ${origin}`);
      callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(morgan("combined"));

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(requestTimeout);

app.get("/health", (_req, res) => {
  res.json({ success: true, status: "ok" });
});

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Scanify backend is live.",
    health: "/health",
    apiBase: "/api",
  });
});

app.get("/api", (_req, res) => {
  res.json({
    success: true,
    message: "Scanify API is reachable.",
  });
});

// Google Cloud Pub/Sub push endpoint for Real-time Developer Notifications.
// Not part of the authenticated app API — Pub/Sub calls this directly and
// authenticates itself via an OIDC bearer token (verified inside the
// handler), not a Firebase session/ID token.
app.post("/api/subscription/rtdn", asyncHandler(playRtdn));

app.use("/api", apiRateLimiter);
app.use("/api/auth", authRoutes);

app.use("/api", authenticate);
app.use("/api/scans", scanRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/user", userRoutes);
app.use("/api/subscription", subscriptionRoutes);

app.use(notFound);
app.use(errorHandler);
