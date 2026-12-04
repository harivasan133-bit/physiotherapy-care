# PsychoCare Security Specification & Threat Model

## 1. Data Invariants

1. **Identity & Role Integrity**: Users cannot self-assign administrative or clinical roles on `/users/{userId}` or `/admins/{adminId}`. Only verified Super Admins / Department Admins (or the bootstrapped project owner `harivasan133@gmail.com` with `email_verified == true`) can create or modify roles and account activation states.
2. **PII & Restricted Contact Isolation**: Patient emergency contacts are stored in `/patients/{patientId}/restricted/emergency`, isolated from general patient listing and accessible only to Admin, Department Head, and Clinicians (plus creation during intake).
3. **Clinical Confidentiality**: Receptionists and Billing Staff cannot read, list, create, or modify `assessments`, `treatmentPlans`, `therapySessions`, `clinicalNotes`, `therapyGroups`, `groupSessions`, `groupAttendance`, or `discharges`. Therapists only access clinical records assigned to their `therapistUid` (while Admins and Department Heads have department-wide review access).
4. **Amendment & Finalized Record Integrity**: Once a `clinicalNote` or `discharge` reaches `status == 'Finalized'`, direct overwriting of content without preserving audit history or non-admin modification is blocked; every sensitive operation and PDF download creates an immutable `auditLogs` entry (`update, delete: if false`).
5. **Financial Integrity**: `payments` records require `totalAmount >= 0`, `amountPaid >= 0`, `amountPaid <= totalAmount`, and `balance == totalAmount - amountPaid`. Only Admin, Receptionist, and Billing Staff can record payments.
6. **Atomic Conflict Prevention**: Therapist appointment slots are locked atomically via `/therapistSlots/{slotKey}` inside Firestore transactions to prevent double-booking.
7. **Temporal & ID Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), string fields have explicit `.size()` caps, and `createdAt` / `updatedAt` use server `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Privilege Escalation (Create User)**: Unprivileged user creates `/users/{uid}` with `role: 'Super Admin', isActive: true` -> `PERMISSION_DENIED`.
2. **Role Tampering (Update User)**: Active Receptionist updates own `/users/{uid}` to `role: 'Department Admin'` -> `PERMISSION_DENIED`.
3. **Email Spoofing**: Unverified token (`email_verified: false`) with admin email attempts write -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Valid receptionist creates `/patients/{id}` with extra undocumented field `isAdminApproved: true` -> `PERMISSION_DENIED` (blocked by `hasOnly()`).
5. **Receptionist Clinical Snooping**: Receptionist calls `get` or `list` on `/clinicalNotes/{id}` or `/assessments/{id}` -> `PERMISSION_DENIED`.
6. **Billing Staff Treatment Plan Tampering**: Billing Staff attempts `create` or `update` on `/treatmentPlans/{id}` -> `PERMISSION_DENIED`.
7. **Cross-Therapist Clinical Access**: Therapist A queries `/therapySessions` belonging to Therapist B -> `PERMISSION_DENIED`.
8. **Negative / Overpaid Billing Fraud**: Billing Staff creates `/payments/{id}` with `amountPaid: -500` or `amountPaid > totalAmount` -> `PERMISSION_DENIED`.
9. **Audit Log Deletion / Tampering**: User or Admin attempts `update` or `delete` on `/auditLogs/{id}` -> `PERMISSION_DENIED`.
10. **Finalized Note Silent Overwrite**: Therapist attempts to directly overwrite `content` on a `Finalized` clinical note without admin/amendment path -> `PERMISSION_DENIED`.
11. **ID Poisoning / Resource Exhaustion**: Authenticated user writes `/patients/{2000-char-id}` or 2MB string in `fullName` -> `PERMISSION_DENIED`.
12. **Timestamp Backdating**: Authenticated user creates `/appointments/{id}` with forged client `createdAt` instead of server `request.time` -> `PERMISSION_DENIED`.
