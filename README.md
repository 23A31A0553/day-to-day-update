# Hourly Intake / Output Chart

Responsive full-stack clinical fluid intake, urine output, and vitals tracking web application built with **React (Vite)** and **Firebase Firestore** (Firebase Web SDK), ready for instant deployment on **Vercel**.

## Features
- **IST (`Asia/Kolkata`) 24-Hour Clinical Cycle:** Runs from **07:00 AM to 07:00 AM** the next morning. Entries between 12:00 AM and 06:59 AM IST automatically belong to the chart started at 07:00 AM the previous morning.
- **Hospital Medical Chart Layout:** Title `HOURLY INTAKE / OUTPUT CHART`, editable `Date` (`DD/MM/YYYY`) synced with the Calendar Date Picker, editable `Patient name` (defaults to `Sawan`), live IST clock, active-hour highlight, 24 hourly rows, and summary footer (`Total Intake:`, `Total Urine Output:`, `Weight:`).
- **Real-Time Cumulative Totals & Auto-Save:** Instant running totals (`INTAKE TOTAL`, `OUTPUT TOTAL`), debounced auto-save to Firebase Firestore, plus manual `Save Report`.
- **Exports:** Download formatted `IO_Chart_<PatientName>_<YYYY-MM-DD>` reports as **Excel (`.xlsx`)**, **PDF (`.pdf`)**, or **PNG (`.png`)**, or print directly (`A4` portrait).

## Firebase Setup
1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Cloud Firestore** (Start in test mode, or configure Firestore Security Rules).
3. Register a **Web App** (`</>`) in Project Settings and copy your Firebase config values.
4. Copy `.env.example` to `.env` (already created at `.env`) and fill in:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_FIREBASE_MEASUREMENT_ID=...
   ```

## Local Development
```bash
npm install
npm run dev
```

## Deploy to Vercel
1. Push this repository to GitHub (or deploy via `npx vercel`).
2. Import the project in the **Vercel Dashboard** (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist`).
3. Add all `VITE_FIREBASE_*` environment variables in **Vercel Project Settings → Environment Variables**.
4. Deploy.
