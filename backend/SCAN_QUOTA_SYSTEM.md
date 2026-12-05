# Scan Quota System

## Policy

- Free users: max `15` scans per calendar month.
- Pro users (`subscription_status = pro`): unlimited scans.
- Backend is source of truth for all quota checks.

## Data fields on user

- `monthly_scan_count` (number)
- `last_reset_date` (`YYYY-MM`)
- `subscription_status` (`free | pro | expired`)

## Enforcement design

- Quota reservation is atomic via Firestore transaction in `consumeScanQuota`.
- Each scan writes an audit marker in `users/{uid}/scanQuotaAudit/{scanId}`.
- Duplicate retries with same idempotency key reuse same `scanId` and do not double-count.
- If free user reaches 15 scans, backend returns `403` with `code: SCAN_LIMIT_REACHED`.

## APIs

- `GET /api/scans/quota` -> current quota snapshot.
- `GET /api/scans/quota/stream` -> realtime quota updates (SSE, event `quota`).
- `POST /api/scans` now accepts optional `idempotencyKey`.

## Scheduled reset

- Background sweep: `startScanQuotaResetJob`.
- Interval env var: `SCAN_QUOTA_SWEEP_INTERVAL_MS` (default 1 hour).
- Sweep resets stale users where `monthly_scan_count > 0` and `last_reset_date < current YYYY-MM`.

## Frontend behavior

- Scanner page shows live remaining scans.
- UI prevents scan actions when free quota is exhausted and directs user to upgrade.
- Pro users always see unlimited scan status.
