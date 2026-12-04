# PsychoCare – Psychotherapy Department Management System (Full Project Documentation)

**PsychoCare** is a hospital Psychotherapy Department operations platform built with **React 19, Vite, JavaScript (JSX), Tailwind CSS v4, Lucide React, Recharts, jsPDF, and Firebase (Authentication, Cloud Firestore, Firebase Storage, and Security Rules)**.

All forms, tables, counters, appointments, clinical records, billing entries, PDF exports, and analytics charts persist directly in Cloud Firestore and Firebase Storage under strict role-based security rules.

---

## 1. Technology Stack & Firebase Environment

### Frontend Stack
- **Framework**: React 19 (`JSX`) on Vite 8
- **Styling**: Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`) with clinical slate/teal palette and `Plus Jakarta Sans`, `DM Sans`, and `JetBrains Mono` typography
- **Icons & Charts**: `lucide-react` and `recharts`
- **PDF Generation**: `jspdf` + `jspdf-autotable`

### Backend & Connected Firebase Project
- **Firebase Project ID**: `fiery-sunbeam-l4cnq`
- **Firestore Database ID**: `ai-studio-1cd17bba-ea63-46da-87f2-f6fcc9600ee0`
- **Firebase Storage Bucket**: `fiery-sunbeam-l4cnq.firebasestorage.app`
- **Authentication Providers**: Google Sign-In (`signInWithPopup`) and Email/Password (`signInWithEmailAndPassword` — requires Email/Password enabled in Firebase Console → Authentication → Sign-in method)
- **Configuration File**: `firebase-applet-config.json` (with `VITE_FIREBASE_*` environment variable fallback documented in `.env.example`)

---

## 2. Complete Project Directory & File Structure

```text
/
├── .env.example                       # Environment variable template for standalone Firebase setup
├── firebase-applet-config.json        # Active AI Studio Firebase web configuration
├── firebase-blueprint.json            # Full JSON entity & Firestore path blueprint
├── firestore.rules                    # Strict RBAC & clinician-scoped Firestore security rules
├── firestore.rules.test.ts            # Security rules test suite reference
├── firestore.indexes.json             # Composite Firestore indexes for scoped queries
├── storage.rules                      # Restricted Firebase Storage rules (10 MB limit, safe MIME types)
├── security_spec.md                   # Security design specification
├── eslint.config.js                   # ESLint configuration including @firebase/eslint-plugin-security-rules
├── index.html                         # HTML entry point loading /src/main.jsx and Google Fonts
├── README.md                          # Quickstart & deployment notes
├── full project.md                    # Complete system, module, main & admin page documentation
└── src/
    ├── main.jsx                       # React root wrapped with ErrorBoundary, ToastProvider, AuthProvider
    ├── App.jsx                        # Auth gate, role-based route protection, and module router
    ├── index.css                      # Global Tailwind styles
    ├── assets/images/                 # Login clinic architectural image asset
    ├── context/
    │   ├── AuthContext.jsx            # Auth session, Firestore user profile, and departmentSettings loader
    │   └── ToastContext.jsx           # Global toast notifications
    ├── firebase/
    │   ├── firebaseConfig.js          # Centralized Firebase v9+ SDK initialization & testConnection()
    │   ├── collections.js             # Collection constants, ROLES, and hasModuleAccess() RBAC matrix
    │   ├── auth.js                    # Login, password reset/change, bootstrap admin & staffInvites matching
    │   ├── firestore.js               # CRUD helpers, atomic getNextSequenceId(), writeAuditLog(), error parser
    │   └── storage.js                 # Scoped patient file upload, protected blob download, and delete
    ├── services/
    │   ├── patientService.js          # Patient CRUD, duplicate phone check, visits, restricted emergency contact
    │   ├── appointmentService.js      # Atomic /therapistSlots slot-locked booking, rescheduling, and follow-ups
    │   ├── staffService.js            # Staff directory, /staffInvites creation, and user role/status updates
    │   ├── assessmentService.js       # PHQ-9, GAD-7, and clinical intake assessments (clinician-scoped)
    │   ├── treatmentPlanService.js    # Structured treatment plans & review history tracking
    │   ├── therapySessionService.js   # SOAP/DAP/BIRP sessions, clinical notes + amendments, group therapy
    │   ├── paymentService.js          # Manual billing, automatic balance computation, installments, refunds
    │   ├── documentService.js         # Firebase Storage metadata & audited protected document downloads
    │   └── reportService.js           # Live Firestore KPI & Recharts aggregator, audit logs, settings persistence
    ├── components/
    │   ├── charts/DashboardCharts.jsx # 6 Recharts visualizations (registrations, appointments, revenue, workload, categories, payments)
    │   ├── common/
    │   │   ├── ConfirmDialog.jsx      # Reusable confirmation modal
    │   │   ├── DataTable.jsx          # Searchable, sortable, paginated data table
    │   │   ├── ErrorBoundary.jsx      # Application error boundary with Firestore error formatting
    │   │   ├── Modal.jsx              # Accessible dialog wrapper
    │   │   └── StatusText.jsx         # Clean status label indicator
    │   └── layout/AppShell.jsx        # Responsive dark-navy sidebar, top bar, profile trigger, and navigation
    ├── utils/
    │   ├── formatters.js              # Currency (INR), dates, age-from-DOB, phone normalization, time math
    │   └── pdfGenerator.js            # jsPDF exporters (Complete Patient Record, Receipt, Assessment, Plan, Session, Note)
    └── pages/
        ├── auth/
        │   ├── LoginPage.jsx          # Split-screen hospital login (Google OAuth, Email/Password, Forgot Password)
        │   ├── PendingActivationPage.jsx # Hold screen for uninvited/inactive logins
        │   └── UserProfileModal.jsx   # Display name editor and email/password change dialog
        ├── admin/
        │   ├── DashboardPage.jsx      # Role-adaptive Main & Admin Operations Dashboard
        │   ├── AuditLogsPage.jsx      # Immutable security & clinical audit trail viewer
        │   └── UserAccessPage.jsx     # Admin role assignment, staff linking, and account activation console
        ├── patients/
        │   ├── RegistrationCounterPage.jsx # Main Patient Registration Counter (New / Existing / Walk-in + Queue)
        │   ├── PatientsPage.jsx       # Filterable Patient Registry (All / New / Existing / Walk-in / Active / Archived)
        │   └── PatientProfilePage.jsx # 10-Tab Patient Profile + selective PDF report exporter
        ├── appointments/
        │   ├── AppointmentsPage.jsx   # List, Daily, Weekly, and Waiting Queue views with slot locking
        │   └── FollowUpsPage.jsx      # Patient follow-up scheduler & recall status tracker
        ├── staff/
        │   └── StaffPage.jsx          # Staff & Therapist directory, workload counter, working hours & leave
        ├── assessments/
        │   └── AssessmentsPage.jsx    # PHQ-9 / GAD-7 scoring, clinical intake, and longitudinal comparison
        ├── treatmentPlans/
        │   └── TreatmentPlansPage.jsx # Structured goals, modalities, review history, and PDF export
        ├── therapySessions/
        │   ├── TherapySessionsPage.jsx # SOAP / DAP / BIRP therapy session logger + PDF export
        │   ├── ClinicalNotesPage.jsx  # Draft / Finalized clinical notes with immutable amendment history
        │   └── GroupTherapyPage.jsx   # Therapy group cohorts, group sessions, and confidential attendance
        ├── billing/
        │   └── BillingPage.jsx        # Manual billing ledger, installments, refunds, and PDF receipts
        ├── documents/
        │   └── DocumentsPage.jsx      # Firebase Storage private document vault with classification filters
        ├── reports/
        │   └── ReportsPage.jsx        # Live department KPI summary cards, charts, date filters & CSV export
        └── settings/
            └── SettingsPage.jsx       # Department identity, default fee/duration, ID prefix & notification prefs
```

---

## 3. Roles & Module Access Matrix (RBAC)

Defined centrally in `src/firebase/collections.js` and enforced server-side in `firestore.rules`.

### Bootstrapping & Account Lifecycle
1. **Bootstrapped Super Admin**: Signing in with `harivasan133@gmail.com` or `psychocare@gamil.com` automatically creates `/users/{uid}` as `Super Admin` (`isActive: true`), registers `/admins/{uid}`, and initializes default `/departmentSettings/general` (no email verification required).
2. **Email Verification Policy**:
   - **Admin & Staff Accounts**: Do **not** require Firebase email verification to sign in or access their authorized portals once created or activated.
3. **Pre-Invited & Admin-Created Users**: Admins can either create Email/Password logins directly in **User Access** (`adminCreateUserAccount`) or pre-authorize a Google login via `/staffInvites/{emailLower}` in **Staff & Therapists**.
4. **Uninvited Logins**: Any user without an admin-created profile or invite enters `role: "Pending"` (`isActive: false`) and is routed to `PendingActivationPage` until an Admin assigns their role in **User Access**.
5. **No Self-Escalation**: Firestore rules block any user from changing their own `role`, `isActive`, or `/admins/{uid}` document.

### Role-to-Module Access Matrix

| Module Key | Route Label | Super / Dept Admin | Dept Head | Receptionist | Therapists (3 Clinical Roles)* | Billing Staff |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `dashboard` | Dashboard | Full | Full | Front Desk | Clinician View | Billing View |
| `registration` | Registration Counter | Yes | — | Yes | Yes | — |
| `patients` | Patients & 10-Tab Profile | Full | Read/Oversight | Demographics + Appts | Clinical + Demographics | Limited + Billing |
| `appointments` | Appointments | Yes | Yes | Yes | Yes | — |
| `followUps` | Follow-ups | Yes | Yes | Yes | Yes | — |
| `staff` | Staff & Therapists | Full CRUD | View | View | View | — |
| `assessments` | Assessments | Full | Dept-Wide Read | — | Own (`therapistUid`) | — |
| `treatmentPlans` | Treatment Plans | Full | Dept-Wide Read | — | Own (`therapistUid`) | — |
| `therapySessions` | Therapy Sessions | Full | Dept-Wide Read | — | Own (`therapistUid`) | — |
| `clinicalNotes` | Clinical Notes | Full | Dept-Wide Read | — | Own (`therapistUid`) | — |
| `groupTherapy` | Group Therapy | Full | Dept-Wide Read | — | Own (`therapistUid`) | — |
| `billing` | Billing & Payments | Full + Refund | Read | Create / Installment | — | Full + Refund |
| `documents` | Documents Vault | All Classes | Dept + Clinical | Dept Staff Docs | Dept + Clinical | Dept Staff Docs |
| `reports` | Reports & Analytics | Full | Full | — | — | Financial + Basic |
| `auditLogs` | Audit Logs | Yes | Yes | — | — | — |
| `userAccess` | User Access | Yes | — | — | — | — |
| `settings` | Department Settings | Yes | — | — | — | — |

*\*Clinical Therapist Roles: `Psychotherapist`, `Clinical Psychologist`, `Psychiatrist`.*

---

## 4. Main Pages – Full Details

### 4.1 Separated Staff & Admin URLs (`src/utils/portalRoutes.js`, `src/pages/auth/LoginPage.jsx`, `PendingActivationPage.jsx`, `UserProfileModal.jsx`)
- **Two Separate URL Portals**:
  1. **Main Staff Page URL (`/`, `/staff`, `/staff/*`)**: Teal-accented portal for Receptionists, Psychotherapists, Clinical Psychologists, Psychiatrists, Billing Staff, and Department Heads. Signs in via Google or Email/Password (no email verification required) and opens the **Staff Main Portal** defaulting to `/staff/registration` (**Main Registration Counter**), with clean deep-link URLs (`/staff/patients`, `/staff/patients/:id`, `/staff/appointments`, `/staff/therapists`, `/staff/billing`, etc.).
  2. **Separate Admin Page URL (`/admin`, `/admin/*`)**: Slate-navy executive portal restricted to `Super Admin` and `Department Admin`, using **Email & Password authentication only** (Google Sign-In is disabled on `/admin`). Verifies admin role on login (non-admin accounts are blocked from `/admin` and directed back to `/staff`) and opens the **Admin Portal** defaulting to `/admin/dashboard` with **Staff Management** (`/admin/staff`), **User Access** (`/admin/user-access`), **Audit Logs** (`/admin/audit-logs`), **Reports** (`/admin/reports`), and **Department Settings** (`/admin/settings`).
- **Pending Activation Gate**: Uninvited or inactive accounts (`isActive: false` or `role: "Pending"`) cannot mount `AppShell` or query clinical data; they see their status, **Check Activation Status**, and **Sign Out**.
- **User Profile, Email & Password Self-Service Modal**: Accessible from the sidebar footer, Admin User Access, or Department Settings; displays current role/status, allows updating display name in `/users/{uid}`, and allows Email/Password Admins/Staff to reauthenticate and change their own login email or password.

### 4.2 Main Operations Dashboard (`src/pages/admin/DashboardPage.jsx`)
Role-adaptive command center backed by `fetchDashboardMetrics()` in `src/services/reportService.js`.

- **Toolbar Controls**:
  - Live search input filtering today's schedule by patient name, Patient ID (`PC-...`), or therapist name.
  - Date range filter (`from` / `to` + `Clear`) scoping KPI counts and chart series.
  - Manual **Refresh** button re-querying Firestore collections.
- **Role-Tailored KPI Grid**:
  - *All Authorized Roles*: **Total Registered Patients** (with new today subtext), **Existing / Walk-in** counts (with waiting today subtext), **Today's Appointments** (with completed count).
  - *Non-Billing Roles*: **Cancelled / No Show** counts and **Pending Follow-ups**.
  - *Admins, Department Head & Clinicians*: **Active Treatment Plans** and **Active Therapists** (clinician queries are scoped by `therapistUid` to satisfy Firestore list rules).
  - *Admins, Department Head, Reception & Billing*: **Today's Collections**, **Period Collections**, and **Outstanding Balances** (in INR).
- **Live Operational Panels**:
  - **Today's Appointment Schedule** (or matching search results): Lists up to 8 appointments with clickable patient names opening the Patient Profile, time slots, consultation type, therapist name, and status.
  - **Today's Walk-in Waiting Queue**: Live list of today's `visits` with `waitingStatus === 'Waiting'` and quick link to the Registration Counter.
  - **Pending Follow-ups**: Recall list filtered to the signed-in therapist (for clinicians) or department-wide (for front desk/admin).
- **Analytics Charts (`src/components/charts/DashboardCharts.jsx`)**:
  1. **Monthly Patient Registrations** (BarChart — last 6 active months)
  2. **Daily Appointment Statistics** (LineChart — Total vs. Completed vs. Cancelled/No Show)
  3. **Monthly Revenue Collections** (BarChart — INR collections, shown for billing-authorized roles)
  4. **Therapist Workload** (Horizontal BarChart — appointments per clinician)
  5. **Patient Category Distribution** (Donut PieChart — New vs. Existing vs. Walk-in)
  6. **Payment Status Distribution** (Donut PieChart — Paid vs. Partially Paid vs. Unpaid vs. Refunded)

### 4.3 Main Counter – Patient Registration Counter (`src/pages/patients/RegistrationCounterPage.jsx`)
Front-desk intake hub supporting three registration modes and live walk-in queue management:

1. **New Patient Mode**:
   - Captures Full Name (`*`), Mobile Number (`*`), Date of Birth (auto-calculates Age in years), Age, Gender, Email, Registration Date, Address, Assigned Therapist, Consent Status (`Consented`, `Pending`, `Withdrawn`), Referral Source, Reason for Visit, and **Emergency Contact** (Name, Relationship, Phone).
   - **Duplicate Mobile Check (`onBlur`)**: Queries `patients` by normalized phone number (`checkDuplicatePatient`). Displays matching existing patient records with an **Open Existing** shortcut and requires explicit checkbox confirmation before creating a separate record sharing a phone number.
   - **Atomic Sequential Patient ID**: Uses a Firestore transaction on `/counters/patients` (`getNextSequenceId`) to assign IDs formatted `{prefix}-{YYYY}-{0001}` (e.g., `PC-2026-0001`).
   - **Restricted Emergency Contact Isolation**: Stores emergency contact info separately in `/patients/{patientId}/restricted/emergency` (blocked from `Billing Staff` in Firestore rules).
2. **Existing Patient Mode**:
   - Instant client-side search across Patient ID, full name, and mobile number.
   - Quick actions per patient row: **Add Walk-in Visit** (creates a `WALK_IN` record in `/visits`), **Book Appointment** (hands off patient directly into the Appointments booking modal), and **Profile** (opens the 10-tab record).
3. **Walk-in Patient Mode**:
   - Registers a new walk-in patient (`registrationType: 'Walk-in'`) and atomically writes a corresponding `/visits` queue entry with `waitingStatus: 'Waiting'`.
4. **Confirmation Banner & Live Daily Walk-in Queue**:
   - Upon saving, displays the assigned Patient ID with direct **Create Appointment** and **Open Profile** buttons.
   - Right-hand column displays today's walk-in visits with inline dropdown status updates (`Waiting` → `With Therapist` → `Completed` / `Left`).

### 4.4 Patient Directory & 10-Tab Patient Profile (`PatientsPage.jsx`, `PatientProfilePage.jsx`)
- **Patient Registry (`PatientsPage.jsx`)**: Filter tabs (`All Patients`, `New Patients`, `Existing Patients`, `Walk-in Patients`, `Active`, `Archived`), searchable `DataTable`, and Admin/Receptionist Archive/Restore confirmation dialogs.
- **10-Tab Patient Profile (`PatientProfilePage.jsx`)**:
  1. **Personal Info**: Editable demographics, consent status, assigned therapist, and restricted emergency contact card.
  2. **Medical History**: Presenting reason, referral source, and medical/psychiatric background summary.
  3. **Appointments**: Chronological appointment history for the patient.
  4. **Assessments** *(Clinical & Admin/Dept Head only)*: Logged psychological assessments, scores, and interpretations.
  5. **Treatment Plans** *(Clinical & Admin/Dept Head only)*: Goals, modalities, review dates, and status.
  6. **Therapy Sessions** *(Clinical & Admin/Dept Head only)*: Session dates, types, formats (SOAP/DAP/BIRP), and interventions.
  7. **Clinical Notes** *(Clinical & Admin/Dept Head only)*: Progress/session/review notes and discharge summaries.
  8. **Payments** *(Billing-authorized & Admin/Dept Head only)*: Receipt numbers, payment methods, paid amounts, and balances.
  9. **Documents**: Private Firebase Storage attachments with audited blob download button.
  10. **Follow-ups**: Scheduled follow-up dates, assigned therapist, remarks, and status.
- **Selective PDF Patient Record Exporter**: Modal allowing authorized users to filter by date range and toggle sections (automatically omitting clinical or billing sections the current role is unauthorized to view) and write an audit entry (`PDF_EXPORT_PATIENT_RECORD`) on download.

---

## 5. Admin Pages – Full Details

Admin capabilities span `Super Admin` and `Department Admin` (with read-only oversight for `Department Head` on Dashboard, Reports, and Audit Logs).

### 5.1 Admin Dashboard (`src/pages/admin/DashboardPage.jsx`)
When signed in as `Super Admin` or `Department Admin`, the dashboard unlocks **all** operational, clinical, staff, and financial metrics simultaneously:
- Full KPI visibility across patient intake, walk-in queue, appointment completion/cancellation/no-show rates, active treatment plans, active clinician count, follow-up backlog, daily/period INR collections, and outstanding patient balances.
- All 6 Recharts visualizations rendered together (`showClinicalAndStaff={true}` and `showBilling={true}`).
- Date-range filtering and search across all department clinicians' schedules.

### 5.2 User Access & Security Control (`src/pages/admin/UserAccessPage.jsx`)
Exclusively accessible to `Super Admin` and `Department Admin` (`isAdminRole()`).
- **User Accounts Table**: Lists every `/users` document with Display Name, Email, Assigned Role, Linked Staff ID, Account Status (`Active` / `Inactive`), and last updated timestamp.
- **Manage Role Modal**:
  - Assigns any of the 8 active roles (`Super Admin`, `Department Admin`, `Department Head`, `Receptionist`, `Psychotherapist`, `Clinical Psychologist`, `Psychiatrist`, `Billing Staff`) or reverts an account to `Pending`.
  - Links a user login to a Staff Directory profile (`STF-YYYY-001`).
  - Toggles `isActive` (immediately revoking or granting module access on next refresh/rule evaluation).
  - Automatically synchronizes `/admins/{uid}` (creates when promoted to active Admin; deletes when demoted or deactivated) and logs `USER_ROLE_UPDATED` in `auditLogs`.

### 5.3 Staff & Therapist Management (`src/pages/staff/StaffPage.jsx`)
- **Directory Tabs**: Switch between **All Staff** and **Clinical Therapists**.
- **Live Workload Calculation**: Computes total non-cancelled appointments per staff member directly from Firestore `appointments`.
- **Add / Edit Staff Modal** *(Admin write access; Reception/Clinicians/Dept Head read-only)*:
  - Generates atomic Staff IDs (`STF-YYYY-001`) via `/counters/staff`.
  - Captures Full Name, Designation, Department, Qualification, Specialisation, Phone, Email, Joining Date, Working Hours, Hospital Role, Account Status (`Active`, `Inactive`, `On Leave`), and comma-separated Leave Dates (`YYYY-MM-DD`).
  - Automatically writes `/staffInvites/{emailLower}` so the staff member receives their designated role on first Google Sign-In.

### 5.4 Department Settings (`src/pages/settings/SettingsPage.jsx`)
Exclusively accessible to `Super Admin` and `Department Admin`. Persists configuration to `/departmentSettings/general` and logs `DEPARTMENT_SETTINGS_UPDATED`:
- **Department Identity**: Department Name, Contact Phone, Contact Email, Hospital Location / Address (used dynamically in AppShell breadcrumbs and jsPDF report headers).
- **Operational Defaults**: Default Appointment Duration in minutes (used by Appointments booking), Default Consultation Fee in INR (prefilled in Billing), and Patient ID Prefix (used by Registration Counter).
- **Notification Preferences**: Toggles for walk-in waiting alerts, follow-up due highlights, and finalized clinical note amendment audit logging.

### 5.5 Immutable Security & Clinical Audit Trail (`src/pages/admin/AuditLogsPage.jsx`)
Accessible to `Super Admin`, `Department Admin`, and `Department Head`.
- Queries up to 200 most recent events ordered descending by `timestamp` from `/auditLogs` (which Firestore rules protect as **create-only / immutable** — no updates or deletes allowed even by Admins).
- Searchable table displaying Timestamp, Action code (e.g., `PATIENT_REGISTERED`, `APPOINTMENT_CREATED`, `STAFF_CREATED`, `USER_ROLE_UPDATED`, `PAYMENT_RECORDED`, `PAYMENT_REFUNDED`, `PDF_EXPORT_RECEIPT`, `PDF_EXPORT_PATIENT_RECORD`, `CLINICAL_NOTE_AMENDED`, `DOCUMENT_UPLOADED`, `DOCUMENT_DOWNLOADED`), Actor Email & Role, Resource Collection, Patient ID, and Details.

### 5.6 Reports & Department Analytics (`src/pages/reports/ReportsPage.jsx`)
Accessible to `Super Admin`, `Department Admin`, `Department Head`, and `Billing Staff` (financial/basic view).
- **Date Range Filtering & Live Refresh**: Aggregates real-time metrics from Firestore.
- **4 Summary Breakdown Cards**:
  - *Patient Reports*: Total, New Today, Walk-ins, Active/Archived split.
  - *Appointment Reports*: Today's Schedule, Completed, Cancelled, No-Show.
  - *Clinical & Staff* *(hidden for Billing-only role)*: Active Therapists, Assessments Logged, Active/Completed Plans, Pending Follow-ups.
  - *Financial Reports*: Today's Collection, Period Collections, Outstanding Dues.
- **CSV Export**: Downloads `PsychoCare_Department_Report_YYYY-MM-DD.csv` with all live summary metrics, plus renders `DashboardCharts`.

---

## 6. Clinical, Scheduling, Billing & Document Modules

| Module | Key Features & Workflow |
| :--- | :--- |
| **Appointments** (`AppointmentsPage.jsx`) | Four views (`List`, `Daily`, `Weekly`, `Waiting Queue`). Uses `runTransaction` with `/therapistSlots/{therapistId}_{date}_{HH-MM}` locks to prevent double-booking; automatically releases slots when status changes to `Cancelled` or `No Show`. Includes Quick Add Patient inside the booking modal. |
| **Follow-ups** (`FollowUpsPage.jsx`) | Schedules patient recalls (`FUP-...`), tracks `Pending`, `Completed`, `Missed`, and `Rescheduled` statuses, and syncs directly with dashboard recall alerts. |
| **Psychological Assessments** (`AssessmentsPage.jsx`) | Built-in **PHQ-9** (9 items, 0–3 scale) and **GAD-7** (7 items, 0–3 scale) scoring plus general clinical intake. Supports Draft/Submitted status (Submitted assessments lock for clinicians), longitudinal multi-assessment comparison per patient, and Assessment PDF export. No automated diagnosis is generated—clinicians enter interpretation manually. |
| **Treatment Plans** (`TreatmentPlansPage.jsx`) | Tracks concerns, short-term & long-term goals, measurable objectives, therapy methods (CBT, DBT, Psychodynamic, ACT, etc.), interventions, session frequency, and append-only `reviewHistory`. Supports PDF export. |
| **Therapy Sessions** (`TherapySessionsPage.jsx`) | Logs individual/group/online/assessment sessions linked to treatment plans with structured **SOAP**, **DAP**, or **BIRP** fields, interventions used, patient response, next session date, and PDF export. Draft sessions can be edited; Completed sessions lock for non-admin clinicians. |
| **Clinical Notes** (`ClinicalNotesPage.jsx`) | Supports Progress, Session, Observation, Review, and Discharge Summary notes. Draft notes can be edited or finalized; once **Finalized**, content changes require an **Amendment Reason** which appends an immutable entry to `amendments[]` and logs `CLINICAL_NOTE_AMENDED`. Supports PDF export. |
| **Group Therapy** (`GroupTherapyPage.jsx`) | Manages therapy cohorts (`therapyGroups`), group session topics/notes (`groupSessions`), and per-patient attendance records (`groupAttendance`) stored individually for confidentiality. |
| **Manual Billing & Payments** (`BillingPage.jsx`) | Generates sequential receipt numbers (`RCP-YYYY-0001`), computes balances (`roundCurrency(totalAmount - amountPaid)` validated within `±0.01` in Firestore rules), auto-assigns status (`Paid`, `Partially Paid`, `Unpaid`, `Refunded`), supports multi-installment additions (`paymentHistory[]`), authorized refunds with reason logging (`Admin` / `Billing Staff`), and official PDF payment receipts. |
| **Documents Vault** (`DocumentsPage.jsx`) | Uploads files (max 10 MB; PDF, images, plain text, Word docs) to Firebase Storage under `/patients/{patientId}/{documentId}/{fileName}` with classification (`Clinical Only`, `Department Staff`, `Restricted Admin`) and audited blob download. |

---

## 7. Firestore Collections & Security Architecture

### Active Collections (`src/firebase/collections.js`)
1. `users` — Authenticated profiles, roles, `isActive`, `staffId`
2. `admins` — Trusted Admin UID registry
3. `staffInvites` — Email-keyed pre-authorized staff role invitations
4. `staff` — Staff & clinical therapist directory (`STF-...`)
5. `counters` — Atomic sequential ID generators (`patients`, `appointments`, `staff`, `receipts`, `assessments`, `treatmentPlans`, `therapySessions`, `clinicalNotes`, `followUps`, `therapyGroups`, etc.)
6. `patients` — Patient master records (`PC-...`)
7. `patients/{patientId}/restricted/emergency` — Restricted emergency contact subcollection
8. `appointments` — Scheduled & walk-in appointments (`APT-...`)
9. `therapistSlots` — Atomic slot lock documents (`{therapistId}_{date}_{HH-MM}`)
10. `visits` — Walk-in waiting queue & visit check-ins
11. `assessments` — Psychological assessments (`ASM-...`, clinician-scoped)
12. `treatmentPlans` — Clinical treatment plans (`PLN-...`, clinician-scoped)
13. `therapySessions` — SOAP/DAP/BIRP session logs (`SES-...`, clinician-scoped)
14. `clinicalNotes` — Draft/Finalized notes + amendments (`NOT-...`, clinician-scoped)
15. `payments` — Manual billing ledger, installments & refunds (`pay_...`, `RCP-...`)
16. `followUps` — Recall follow-ups (`FUP-...`)
17. `therapyGroups` — Group therapy cohorts
18. `groupSessions` — Group session records (clinician-scoped)
19. `groupAttendance` — Confidential per-patient group attendance (clinician-scoped)
20. `documents` — Metadata for Firebase Storage files
21. `referrals` — Patient referral records
22. `discharges` — Discharge summaries (clinician-scoped)
23. `notifications` — User-scoped notifications
24. `auditLogs` — Immutable audit trail (create-only; updates & deletes denied)
25. `departmentSettings` — Department-wide configuration (`general`)

### Security & Rules Highlights
- **Firestore (`firestore.rules`)**: Validated with `@firebase/eslint-plugin-security-rules` (0 errors/warnings) and deployed to database `ai-studio-1cd17bba-ea63-46da-87f2-f6fcc9600ee0`. Default deny-all fallback (`match /{document=**}`), strict schema & field-type validation per collection, no client-side role self-escalation, and `therapistUid == request.auth.uid` scoping on clinical collections.
- **Storage (`storage.rules`)**: Default deny-all, requires verified authenticated user, enforces 10 MB max file size, and restricts uploads to PDFs, images, plain text, and Word documents under `/patients/{patientId}/{documentId}/{fileName}`.
- **Composite Indexes (`firestore.indexes.json`)**: Covers `patients`, `appointments`, `assessments`, `treatmentPlans`, `therapySessions`, `clinicalNotes`, `payments`, and `followUps` queries.
