import {
  getSubscriptionStatus,
  handleDeveloperNotification,
  streamSubscriptionStatus,
  verifyAndActivatePlayPurchase,
  verifyRtdnRequest,
} from "../services/subscriptionService.js";
import { AppError } from "../utils/errors.js";

export async function verifyPurchase(req, res) {
  const data = await verifyAndActivatePlayPurchase(req.user.uid, req.validatedBody);
  res.json({
    success: true,
    data,
  });
}

export async function getStatus(req, res) {
  const status = await getSubscriptionStatus(req.user.uid);
  res.json({
    success: true,
    data: status,
  });
}

/** Google Cloud Pub/Sub push endpoint for Real-time Developer Notifications. */
export async function playRtdn(req, res) {
  await verifyRtdnRequest(req.headers.authorization);

  const message = req.body?.message;
  const dataB64 = message?.data;
  if (!dataB64 || typeof dataB64 !== "string") {
    throw new AppError("Malformed Pub/Sub push payload.", 400);
  }

  let decoded;
  try {
    decoded = JSON.parse(Buffer.from(dataB64, "base64").toString("utf8"));
  } catch {
    throw new AppError("Could not decode Pub/Sub message data.", 400);
  }

  await handleDeveloperNotification(decoded);
  // Pub/Sub push requires a 2xx response to ack the message; anything else
  // causes it to retry delivery.
  res.status(200).json({ success: true });
}

export async function streamStatus(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (payload) => {
    res.write("event: subscription\n");
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  const unsubscribe = streamSubscriptionStatus(req.user.uid, {
    onChange: send,
    onError: () => {
      res.write("event: error\n");
      res.write('data: {"message":"subscription stream failed"}\n\n');
    },
  });

  req.on("close", () => {
    unsubscribe();
    res.end();
  });
}
