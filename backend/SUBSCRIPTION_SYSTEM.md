# Subscription system (Google Play Billing + Firestore)

## Behaviour

- **Subscription**: user purchases a **monthly** or **yearly** base plan via the native Google Play Billing Library (Android app), configured in Play Console as one subscription product (`scanify_pro` by default) with `monthly` and `yearly` base plans.
- **Activation**: after purchase, the app submits the purchase token (`POST /api/subscription/verify-purchase`), which verifies it server-side against the Play Developer API (`purchases.subscriptionsv2.get`), acknowledges it (required within 3 days or Google auto-refunds), and activates Pro.
- **Ongoing sync**: Real-time Developer Notifications (Pub/Sub push → `POST /api/subscription/rtdn`) notify the backend of renewals, cancellations, grace period, account hold, and expiration. Every notification re-fetches the authoritative state from Google rather than trusting the notification payload — this uniformly handles all subscription state transitions with one code path.
- **Idempotency / anti-fraud**: `playNotificationEvents` (by event id) dedupes RTDN processing; `playPurchaseTokens` (by hashed token) ties each purchase token to the one account that claimed it, rejecting attempts to reuse a token across accounts. Purchases are also matched against a hash of the purchasing account's uid (`obfuscatedAccountId`), verified against Play's `externalAccountIdentifiers`.
- **Firestore** (`users/{uid}`): `subscription_status` (`free | pro | expired`), `subscription` (plan, dates, `orderId`, `purchaseToken`, `productId`, `basePlanId`, etc.) — this shape is unchanged from before the Google Play Billing migration; only the payment-provider-specific fields changed.
- **Restore / resume**: the app queries existing Play purchases on launch (`queryPurchases()` in the native plugin) and resubmits any not yet reflected in the backend — covers reinstalls, new devices, and the app being killed mid-purchase.

## API

| Method | Path | Auth |
|--------|------|------|
| GET | `/api/subscription/status` | Yes |
| GET | `/api/subscription/stream` | Yes (SSE) |
| POST | `/api/subscription/verify-purchase` | Yes — body: `purchaseToken`, `productId` |
| POST | `/api/subscription/rtdn` | No — Google Cloud Pub/Sub push, verified via OIDC bearer token instead of Firebase auth |

## Real-time Developer Notifications setup

1. Play Console → Monetization setup → set a Cloud Pub/Sub topic for RTDN.
2. In Google Cloud Console, create a **push subscription** on that topic pointing at `https://<your-backend>/api/subscription/rtdn`, with authentication enabled.
3. Put the push subscription's service-account email in `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL` — the endpoint verifies every request's OIDC token against it.

## Environment variables

See `backend/.env.example` for `GOOGLE_PLAY_*` and Firebase settings.

## Production notes

- Serve the API over **HTTPS**.
- `GOOGLE_PLAY_SERVICE_ACCOUNT_KEY` needs Play Console API access (Setup → API access) with order/subscription management permission — never expose it to the client.
- Prices are configured entirely in Play Console (per base plan) — this backend has no amount/currency configuration of its own.
- Keep `FRONTEND_ORIGIN` aligned with your deployed web app for cookies/CORS (unrelated to Billing, unchanged by this migration).
