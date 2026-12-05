# Scanify Backend (Firestore + Express)

This backend handles **all user data reads/writes** and keeps Firestore stats pre-aggregated.

## API base

- Local default: `http://localhost:8080`
- Authenticated `/api/*` endpoints use the HTTP-only session cookie set by `/api/auth/*`

## Firestore schema design

```
users/{userId}
  uid: string
  email: string
  name: string (displayName || "Anonymous")
  createdAt: serverTimestamp
  lastLogin: serverTimestamp
  totalScans: number
  lastScanAt: serverTimestamp | null

  scanEvents/{scanId}
    userId: string
    itemId: string
    timestamp: number (ms)
    type: "food" | "medicine"
    name: string
    score: string
    icon: string
    details: map

  statsSummary/main
    totalScans: number
    foodScans: number
    medicineScans: number
    updatedAt: serverTimestamp

  statsDaily/{YYYY-MM-DD}
    dateKey: string
    totalScans: number
    foodScans: number
    medicineScans: number
    hourly: map<"00".."23", number>
    updatedAt: serverTimestamp

  statsWeekly/{YYYY-Www}
    weekKey: string
    totalScans: number
    foodScans: number
    medicineScans: number
    updatedAt: serverTimestamp

  statsMonthly/{YYYY-MM}
    monthKey: string
    totalScans: number
    foodScans: number
    medicineScans: number
    updatedAt: serverTimestamp

  settings/main
    theme: "dark" | "light"
    notifPush: boolean
    notifExpiry: boolean
    dietaryPrefs: string[]
    updatedAt: serverTimestamp
```

### Why this structure

- Scan events are append-only docs for history.
- User root doc is updated on every successful login with uid/email/name and lastLogin.
- User root doc tracks progress counters (`totalScans`, `lastScanAt`) with atomic increments.
- Daily/weekly/monthly docs are pre-aggregated for low-read reporting.
- Writes use `FieldValue.increment()` to avoid race conditions.
- Per-user partitioning avoids global write hotspots.

## Endpoints

### Health

- `GET /health`

### Scans

- `POST /api/scans`
  - Body: `itemId`, `type`, `name`, `score`, `icon`, optional `details`, optional `timestamp`
  - Writes scan event + atomically updates daily/weekly/monthly/summary counters
- `GET /api/scans?limit=120`
- `DELETE /api/scans/:scanId`
- `DELETE /api/scans` (clear all user scans + reset aggregates)

### Reports

- `GET /api/reports/daily?date=YYYY-MM-DD`
- `GET /api/reports/weekly?week=YYYY-Www`
- `GET /api/reports/monthly?month=YYYY-MM`
- `GET /api/reports/summary`

### User settings

- `GET /api/user/settings`
- `PUT /api/user/settings`
  - Body (partial): `theme`, `notifPush`, `notifExpiry`, `dietaryPrefs`

## Run locally

1. Install backend dependencies:
   - `npm --prefix backend install`
2. Configure env:
   - Copy `backend/.env.example` to `backend/.env`
   - Set `FRONTEND_ORIGIN` to your frontend URL. For multiple origins, use a comma-separated list and put the production frontend first.
   - Set `FIREBASE_SERVICE_ACCOUNT_KEY` (full service account JSON string, one line)
3. Start backend:
   - `npm run backend:dev`
4. Start frontend with backend URL:
   - Set `VITE_BACKEND_URL=http://localhost:8080` in root `.env`
   - Run `npm run dev`

## Production notes

- `GET /` returns a live status JSON response for Render/browser checks.
- When frontend and backend are on different domains, auth cookies require HTTPS and `SameSite=None`, which this backend enables automatically in production.
- In production, set:
  - `FRONTEND_ORIGIN=https://<your-frontend-domain>`
  - `VITE_BACKEND_URL=https://scanify-backend-l2wj.onrender.com`

## Manual API test (with Firebase ID token)

```bash
curl -X POST http://localhost:8080/api/scans \
  -H "Authorization: Bearer <ID_TOKEN>" \
  -H "Content-Type: application/json" \
  -d "{\"itemId\":\"123456789\",\"type\":\"food\",\"name\":\"Sample\",\"score\":\"80/100\",\"icon\":\"🍽️\",\"timestamp\":1735689600000}"
```

## Frontend integration example

`src/lib/backendApi.ts` provides authenticated API calls and retry handling. Example:

```ts
await backendApi.recordScan({
  itemId: "123456789",
  type: "food",
  name: "Product name",
  score: "76/100",
  icon: "🍽️",
  timestamp: Date.now(),
  details: { calories: 120 },
});

const daily = await backendApi.getDailyReport();
console.log(daily.totalScans, daily.hourlyBreakdown);
```
