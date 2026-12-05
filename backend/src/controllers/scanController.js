import {
  clearScans,
  getScans,
  recordScan,
  removeScan,
  streamScans,
} from "../services/scanService.js";
import { fetchScanQuota, streamScanQuota } from "../services/scanQuotaService.js";

export async function postScan(req, res) {
  const scan = await recordScan(req.user.uid, req.validatedBody);
  res.status(201).json({
    success: true,
    data: scan,
  });
}

export async function listScans(req, res) {
  const scans = await getScans(req.user.uid, req.validatedQuery);
  res.json({
    success: true,
    data: scans,
  });
}

export async function deleteScan(req, res) {
  await removeScan(req.user.uid, req.validatedParams.scanId);
  res.json({
    success: true,
  });
}

export async function deleteAllScans(req, res) {
  await clearScans(req.user.uid);
  res.json({
    success: true,
  });
}

export async function streamScanEvents(req, res) {
  const limit = req.validatedQuery.limit;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (records) => {
    res.write(`event: scans\n`);
    res.write(`data: ${JSON.stringify(records)}\n\n`);
  };

  const unsubscribe = streamScans(req.user.uid, {
    limit,
    onChange: send,
    onError: () => {
      res.write(`event: error\n`);
      res.write(`data: {"message":"scan stream failed"}\n\n`);
    },
  });

  req.on("close", () => {
    unsubscribe();
    res.end();
  });
}

export async function getScanQuota(req, res) {
  const quota = await fetchScanQuota(req.user.uid);
  res.json({
    success: true,
    data: quota,
  });
}

export async function streamQuota(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (payload) => {
    res.write("event: quota\n");
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  const unsubscribe = streamScanQuota(req.user.uid, {
    onChange: send,
    onError: () => {
      res.write("event: error\n");
      res.write('data: {"message":"scan quota stream failed"}\n\n');
    },
  });

  req.on("close", () => {
    unsubscribe();
    res.end();
  });
}
