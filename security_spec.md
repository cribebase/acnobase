# ACNOBASE Security Specification (Phase 0 — Payload-First TDD)

## 1. Core Data Invariants
1. **Strict Private Ownership**: Every folder, file, upload session, device session, storage ledger event, and user profile belongs to exactly one `ownerId` (`request.auth.uid`). Administrators **cannot** read private `/files` or `/folders` content metadata.
2. **Email Verification Gate**: All mutating operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be changed after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Admin Isolation**: Only a verified administrator (`request.auth.token.email == "cribebase@gmail.com" && request.auth.token.email_verified == true` or active `/adminUsers/{uid}`) can approve payments, publish announcements, update `systemSettings`, update `storageUsage.quotaBytes`, or view `adminAuditLogs`.
5. **No Self-Approval Payments**: Users can only create `paymentApplications` with `status == 'pending'`; only admins can transition `pending -> approved` or `pending -> rejected`. Terminal states (`approved`, `rejected`) are locked against further non-admin edits.
6. **Zero Phone Enumeration**: `/phoneLookup/{phoneHash}` forbids `list` queries and restricts `get` to the owner. Recipient lookup runs through the rate-limited server endpoint `/api/shares/resolve-phone`.
7. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` against `request.auth.uid` (no blanket `allow list: if isSignedIn()`).
8. **No Shadow Fields**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`, and every `update` uses action-based `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User File Read**: User B attempts `get /files/{userAFileId}` -> `PERMISSION_DENIED`.
2. **Admin Private File Snooping**: Admin attempts `list /files` -> `PERMISSION_DENIED`.
3. **Self-Approved Payment**: User A creates `paymentApplications` with `status: "approved"` -> `PERMISSION_DENIED`.
4. **Shadow Role Escalation**: User A creates `/users/{uid}` with `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Quota Forgery**: User A updates `/storageUsage/{uid}` to set `quotaBytes: 999999999999` -> `PERMISSION_DENIED`.
6. **Owner Spoofing**: User A creates `/folders/f1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A creates `/folders/<1500-char-junk>` -> `PERMISSION_DENIED`.
8. **Phone Directory Scraping**: User A runs `list /phoneLookup` -> `PERMISSION_DENIED`.
9. **Spoofed Admin Email**: Unverified token (`email_verified: false`) with email `cribebase@gmail.com` writes `/announcements` -> `PERMISSION_DENIED`.
10. **Blanket Folder List**: User A queries `list /folders` without `where("ownerId", "==", uid)` -> `PERMISSION_DENIED`.
11. **Terminal Payment Reopen**: User A modifies an `approved` payment application back to `pending` -> `PERMISSION_DENIED`.
12. **Client Timestamp Tampering**: User A creates `/files/f1` with `createdAt: "2020-01-01"` -> `PERMISSION_DENIED`.
