# 🚀 Scanify — AI-Powered Health Product Scanner

**Version:** 1.0.0 (2026)
**Platform:** Web (PWA) + Android (Capacitor)
**App ID:** com.scanify.app

---

## 📌 Project Overview

Scanify is an AI-powered mobile-first application that allows users to scan **food products and medicines** using their device camera (barcode scanning & OCR). It retrieves and displays **detailed nutritional, safety, and health insights** from multiple public databases.

**Primary Users:**

* Health-conscious consumers
* Patients
* Caregivers

---

## ❗ Problem Statement

Consumers lack quick and accessible tools to understand:

* Food ingredients & nutrition
* Medicine safety & interactions

Challenges:

* Labels are difficult to read
* Data is complex
* Requires expert knowledge

👉 Scanify solves this using **instant AI-powered scanning + analysis**

---

## 🎯 Objectives

* Scan food barcodes and analyze nutrition
* Scan medicine labels using OCR
* Provide health scores & risk alerts
* Detect allergens and dietary compatibility
* Store scan history and user settings in backend Firestore
* Provide smooth mobile-first UX
* Support camera + manual + image upload input

---

## 🏗️ System Architecture

```
CLIENT (React SPA)
│
├── Pages: Landing | Auth | Scanner | Profile
├── Service Layer (frontend):
│     backendApi.ts
│     barcodeApi.ts
│     medicineApi.ts
│     ocrUtils.ts
│     firebase.ts
│
├── Scanify Backend (Express + Firebase Admin)
│     ├── Controller → Service → Repository layers
│     ├── Auth middleware (Firebase ID token verification)
│     ├── Scan write/read APIs
│     ├── Daily/Weekly/Monthly report APIs
│     └── Firestore atomic aggregate updates
│
└── External APIs / Services
      ├── Open Food Facts
      ├── OpenFDA
      ├── RxNorm
      ├── Firebase Auth
      └── Firestore
```

---

## ⚙️ Workflow / How It Works

### 🥗 Food Scan Flow

```
Scan → Barcode Detection
   → API Fetch → Data Parsing
   → Health Score Calculation
   → Save via Backend API → Display Analysis
```

Detailed Steps:

* BarcodeDetector / html5-qrcode
* API: Open Food Facts
* Extract:

  * Nutrition
  * Ingredients
  * Allergens
* Health Score (0–100)
* Save event via backend API to Firestore

---

### 💊 Medicine Scan Flow

```
Scan → Barcode Try → OCR Fallback
   → Text Processing → Name Extraction
   → API Lookup → Merge Data
   → Save via Backend API → Display Analysis
```

Detailed Steps:

* OCR: Tesseract.js
* Image preprocessing:

  * Grayscale
  * Contrast enhancement
  * Sharpening
* APIs:

  * OpenFDA (primary)
  * RxNorm (fallback)
* Extract:

  * Uses
  * Dosage
  * Side effects
  * Interactions

---

## 🎨 Frontend

* React 18 + TypeScript
* Vite 5
* Tailwind CSS + Design System
* shadcn/ui + Radix UI
* Framer Motion
* React Router v6
* React Query

### Design Highlights:

* Dark-first theme
* Gradient UI
* Mobile-first UX
* Safe area support
* Touch optimized

### Pages:

```
/                 Landing
/auth             Login/Register
/home             Dashboard
/scan             Scanner
/scan/food        Food Scan
/scan/medicine    Medicine Scan
/analysis/food    Food Results
/analysis/medicine Medicine Results
/history          Scan History
/profile          User Profile
```

---

## ⚡ Backend

* ✅ Custom backend in `backend/` (Express + Firebase Admin)
* ✅ All user data writes/reads routed through backend endpoints
* ✅ Firebase Auth token verification in backend middleware
* ✅ Firestore pre-aggregated stats with atomic increments

---

## 🗄️ Database (Firestore)

Scan events, user settings, and pre-aggregated reports are stored in Firestore.

Detailed schema and endpoint docs are in:

* `backend/README.md`

---

## 🛠️ Technologies

| Category | Tech                  |
| -------- | --------------------- |
| UI       | React 18              |
| Language | TypeScript            |
| Styling  | Tailwind CSS          |
| Auth     | Firebase              |
| OCR      | Tesseract.js          |
| Scanner  | BarcodeDetector API   |
| Mobile   | Capacitor             |
| State    | React Query           |
| Forms    | React Hook Form + Zod |
| Charts   | Recharts              |

---

## 🔌 APIs & Integrations

| API             | Purpose             |
| --------------- | ------------------- |
| Open Food Facts | Food data           |
| OpenFDA         | Drug data           |
| RxNorm          | Drug classification |
| Firebase Auth   | Authentication      |
| Tesseract.js    | OCR                 |

---

## 📊 Data Flow

```
User → Scan → Processing → APIs → Result
                ↓
        Backend API (Express)
                ↓
            Firestore
```

---

## 🧩 System Design

### Core Modules:

* AuthProvider
* ThemeProvider
* Scanner
* Analysis
* History

### Service Layer:

* barcodeApi.ts
* medicineApi.ts
* ocrUtils.ts
* scanStorage.ts
* firebase.ts

---

## ✨ Features

### Core:

* Food barcode scanning
* Medicine OCR scanning
* Manual input
* Image upload
* Health score
* Allergen alerts
* Drug interaction detection

### User:

* Authentication
* Scan history
* Profile management
* Preferences

### UI/UX:

* Animations
* Responsive
* Toast notifications
* Smooth transitions

---

## 🔄 User Flow

### New User:

Landing → Auth → Dashboard → Scan → Results → History

### Returning:

Open App → Dashboard → Scan/Search

---

## 🔐 Authentication & Security

* Firebase Authentication
* Google Sign-In
* Secure API calls (HTTPS)
* Backend token verification (Firebase ID tokens)
* Server-side request validation (Zod)
* Atomic Firestore counter updates

### Limitations:

* Firebase ID token lifecycle and revocation handling depends on proper client refresh flow.

---

## 🚀 Deployment

### Backend:

```
npm --prefix backend install
npm run backend:dev
```

Set backend env (`backend/.env`) and root frontend env:

```
VITE_BACKEND_URL=http://localhost:8080
```

For production APK builds, set:

```
VITE_BACKEND_URL=https://scanify-backend-l2wj.onrender.com
VITE_DEBUG_API=false
```

### Web Frontend:

```
npm run build
```

### Android:

```
npm run build
npx cap sync android
cd android
./gradlew assembleRelease
npx cap open android
```

If you need request-level debugging in APK builds, temporarily set:

```
VITE_DEBUG_API=true
```

This logs exact backend request URLs and retry attempts from `backendApi`.

### iOS:

* Not fully configured

---

## ☁️ Infrastructure

* Frontend: Lovable Hosting
* Backend: Node.js + Express
* Auth: Firebase Auth
* Database: Firestore
* APIs: Public APIs

---

## 🧪 Testing

* Vitest
* Testing Library
* Playwright (basic)

Run:

```
npm test
```

---

## ⚠️ Error Handling

* API failures → fallback UI
* Camera denied → retry options
* OCR failure → manual entry
* Network errors → safe fallback

---

## ⚡ Performance Optimization

* In-memory caching (30 min)
* Debouncing (300ms)
* Lazy loading
* Optimized OCR preprocessing
* Animation tuning

---

## 📈 Scalability

### Current:

* Backend-scoped user partitions in Firestore
* Pre-aggregated report documents (daily/weekly/monthly)

### Future:

* Service workers
* Edge functions

---

## ⚠️ Limitations

* Requires internet
* OCR accuracy ~60–70%
* Limited regional medicine data
* No push notifications

---

## 🔮 Future Scope

* AI recommendations
* Multi-language OCR
* Medicine reminders
* Health app integration
* Offline mode
* AR scanning

---

## 🏁 Conclusion

Scanify is a **modern, scalable, health scanning app** with a Firebase-backed data layer and server-side aggregation.

### Key Strengths:

* Backend-validated scan persistence
* Barcode + OCR scanning
* Rich health insights
* Smooth UX
* Cross-platform

---

## 👨‍💻 Developer

**Gaurav Raaz**

---

## 📅 Metadata

* Version: 1.0.0
* Year: 2026

---

> Built to make health information simple, fast, and accessible for everyone.
