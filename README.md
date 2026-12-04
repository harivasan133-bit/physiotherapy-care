# PsychoCare – Psychotherapy Department Management System

Hospital Psychotherapy Department operations platform built with React, Vite, Tailwind CSS, Recharts, jsPDF, and Firebase (Authentication, Cloud Firestore, Firebase Storage, and Security Rules).

## Project Structure

- `src/firebase/`
  - `firebaseConfig.js` — Centralized Firebase modular SDK v9+ initialization (`firebase-applet-config.json` + `VITE_FIREBASE_*` fallback) and `testConnection()` check.
  - `collections.js` — Collection names, RBAC role constants, and module access matrix.
  - `auth.js` — Google Sign-In, Email/Password sign-in, password reset/change, and role-checked user profile provisioning.
  - `firestore.js` — Firestore helpers, atomic sequential ID counters (`counters/*`), audit log writer (`auditLogs/*`), and error normalization.
  - `storage.js` — Scoped Firebase Storage uploads and downloads (`patients/{patientId}/{category}/{docId}_{file}`).
- `src/services/` — Domain modules for patients, appointments (with atomic `/therapistSlots` booking locks), staff, psychological assessments, treatment plans, therapy sessions, clinical notes, group therapy, billing/payments, documents, and reporting.
- `src/pages/` & `src/components/` — Role-aware UI modules, registration counter, 10-tab patient profile, charts, and PDF report/receipt generators.
- `firestore.rules` & `storage.rules` — Strict role-based and clinician-scoped security rules (never `allow read, write: if true`).
- `firestore.indexes.json` — Composite index definitions for scoped clinical queries.

## Firebase Setup & Deployment Notes

1. **Connected Firebase Project**: Configured via `firebase-applet-config.json` (`fiery-sunbeam-l4cnq`, named Firestore database `ai-studio-1cd17bba-ea63-46da-87f2-f6fcc9600ee0`). For standalone environments, copy `.env.example` to `.env` and populate `VITE_FIREBASE_*` variables.
2. **Authentication Providers**: Google Sign-In works immediately. To use Hospital Email & Password login, enable **Email/Password** in **Firebase Console → Authentication → Sign-in method**.
3. **Storage Rules & Composite Indexes**: Firestore rules (`firestore.rules`) are deployed automatically. When deploying outside AI Studio or configuring Storage/indexes, run:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
4. **Role Assignment**: Newly signed-in users without a pre-created `/staffInvites/{email}` invitation enter a `Pending` state until an active Department Admin or Super Admin assigns their role in **User Access** or creates an invite in **Staff & Therapists**.

## Local Commands

```bash
npm install
npm run dev
npm run build
npx eslint firestore.rules storage.rules
```
