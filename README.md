# Scanify

**AI-powered health product scanner.** Scan a food barcode or a medicine label with your phone camera and get instant nutrition, safety and health insights.

Built as a mobile-first web app (PWA) and packaged for Android with Capacitor.

## Live Demo

Website and APK download: [scannify.me](https://scannify.me/)

## Features

- Barcode scanning for food products with nutrition analysis, health score, allergen and risk alerts
- OCR-based medicine label scanning with safety information
- Manual entry and image upload as alternatives to live camera scanning
- Scan history and profile with usage stats
- Firebase authentication with secure session cookies
- Free scan quota and Pro subscription via Google Play Billing
- Offline-friendly UI with a dedicated no-internet screen

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Mobile | Capacitor (Android) |
| Backend | Node.js, Express |
| Database / Auth | Firebase (Firestore, Authentication) |
| Payments | Google Play Billing |
| Testing | Vitest, Playwright |

## Project Structure

```
Scanify/
├── frontend/   # React app + Capacitor Android project
└── backend/    # Express API (Firestore, auth, subscriptions, scan quota)
```

## Getting Started

### Prerequisites

- Node.js 18+
- A Firebase project (Authentication + Firestore enabled)

### Backend

```bash
cd backend
cp .env.example .env     # fill in your own Firebase and Play Billing values
npm install
npm run dev
```

The API runs on `http://localhost:8080` by default.

### Frontend

```bash
cd frontend
cp .env.example .env     # fill in your own Firebase web config
npm install
npm run dev
```

### Android build

```bash
cd frontend
npm run build
npx cap sync android
npx cap open android
```

You will need your own signing keystore and `google-services.json`. These are intentionally not part of this repository.

## Documentation

- [Backend README](backend/README.md): API and Firestore schema
- [Subscription system](backend/SUBSCRIPTION_SYSTEM.md)
- [Scan quota system](backend/SCAN_QUOTA_SYSTEM.md)

## Team

- **Manish Kumar**: Backend and database ([GitHub](https://github.com/Manishyv65))
- **Gaurav Raj**: Android app and frontend ([GitHub](https://github.com/Gauravraaz70))
