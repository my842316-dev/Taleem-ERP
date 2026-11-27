# TaleemCore ERP Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Master Source of Truth (`/institutes/{instituteId}`)**: Every student, teacher, attendance, periodic mark, result, fee, salary, and certificate document belongs to an existing `/institutes/{instituteId}` document and inherits its `ownerUid` and `allowedEmails` access list.
2. **Verified Identity Only**: Unauthenticated requests and users without `request.auth.token.email_verified == true` have zero read or write access to any document.
3. **Multi-Tenant PII Isolation**: No signed-in user can read, list, create, update, or delete an institute or any subcollection record unless `ownerUid == request.auth.uid`, their verified email is listed in `allowedEmails`, or they are the bootstrapped runtime admin.
4. **Immutable Ownership & Timestamps**: `ownerUid` and `createdAt` cannot be modified after creation (`incoming().ownerUid == existing().ownerUid`, `incoming().createdAt == existing().createdAt`). `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Bounded Arrays & Strict String Limits**: Every array (`allowedEmails`, `classes`, `sections`, `subjects`, `terms`, `sessions`, `entries`, and StudentPortal history arrays) has an explicit `.size() <= MAX` cap and element type check; every string field has an explicit `.size() <= MAX` cap; every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128`).
6. **Zero `get()`/`exists()` inside `allow list`**: Collection `list` queries enforce access directly on `resource.data` (`ownerUid`, `allowedEmails`, or `portalEmail`) so Firestore never performs O(n) lookup explosions.
7. **Read-Only Student Portal Isolation (`/studentPortals/{portalId}`)**: Students whose verified Google email matches `portalEmail` can only read their own scoped `StudentPortal` snapshot and can never read other students' PII, faculty salaries, or institute credentials, nor create/update/delete any record.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/institutes/al-noor` or `/studentPortals/p1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: `request.auth.token.email == 'my842316@gmail.com'` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant List Scraping**: Authenticated user `evil@example.com` running `list` on `/institutes`, `/institutes/al-noor/students`, or `/studentPortals` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Creating/updating an institute, student, or studentPortal with an extra `"isSuperAdmin": true` field -> rejected by `hasOnly(...)` / `affectedKeys().hasOnly(...)` -> `PERMISSION_DENIED`.
5. **Owner Hijacking on Create**: Creating `/institutes/my-school` with `ownerUid: "victim_uid"` -> rejected (`incoming().ownerUid == request.auth.uid`) -> `PERMISSION_DENIED`.
6. **Owner Hijacking on Update**: Updating `/institutes/my-school` to change `ownerUid` -> rejected (`incoming().ownerUid == existing().ownerUid`) -> `PERMISSION_DENIED`.
7. **Orphan Subcollection Write**: Creating `/institutes/nonexistent-id/students/1001` or `/studentPortals/nonexistent-id__stu_1001` -> rejected by Master Gate `get(/institutes/nonexistent-id)` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/institutes/bad$id/students/..%2Fetc` -> rejected by `isValidId()` (`^[a-zA-Z0-9_-]+$`) -> `PERMISSION_DENIED`.
9. **Client-Spoofed Timestamp**: Creating/updating a record with `createdAt: "2020-01-01"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Negative / Invalid Financial Values**: Creating a fee or salary with `amount: -500` or `netPaid: -1` -> `PERMISSION_DENIED`.
11. **Oversized Array / String DoS**: Writing `classes` with 100 entries or a `name` > 120 chars or `bFormDataUrl` > 350KB -> `PERMISSION_DENIED`.
12. **Student Self-Grade Modification**: Authenticated student (`portalEmail == request.auth.token.email`) attempting `update` or `delete` on `/studentPortals/{portalId}` -> rejected by `hasInstituteAccess` -> `PERMISSION_DENIED`.
