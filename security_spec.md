# Security Specification: IP Phone Document Management & Smart Search System

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document (`YearEntry`, `DocumentFile`, `PhoneRecord`, `UploadBatch`) lives under `/users/{userId}/...` and carries an immutable `ownerId` matching both `{userId}` and `request.auth.uid`.
2. **Verified Email Requirement**: Unverified accounts (`email_verified != true`) are denied all read/write access.
3. **Referential Integrity (Master Gate)**: A `PhoneRecord` cannot be created unless its referenced parent `DocumentFile` (`documentId`) already exists under `/users/{userId}/documents/{documentId}`.
4. **Original Document Preservation**: `DocumentFile`, `PhoneRecord`, and `UploadBatch` collections forbid `delete` operations (`allow delete: if false`). Core immutable fields (`ownerId`, `sha256`, `documentId`, `createdAt`/`uploadedAt`) cannot be altered after creation.
5. **Temporal Integrity**: `createdAt`/`uploadedAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Bounded Payloads**: All string fields, list fields (`sheetNames`), and document IDs have explicit maximum length/size checks and regex constraints.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read**: User B attempts `get` on `/users/UserA/documents/doc_1`. -> Expected: `PERMISSION_DENIED`.
2. **Cross-Tenant List**: User B attempts `list` on `/users/UserA/records`. -> Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `years/2026`. -> Expected: `PERMISSION_DENIED`.
4. **OwnerId Spoofing on Create**: User A sets `ownerId: "UserB"` when creating `/users/UserA/documents/doc_1`. -> Expected: `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User A includes an unexpected key `isAdmin: true` in `PhoneRecord` create payload. -> Expected: `PERMISSION_DENIED`.
6. **Orphaned Record Injection**: User A creates a `PhoneRecord` referencing non-existent `documentId: "missing_doc"`. -> Expected: `PERMISSION_DENIED`.
7. **Original Document Deletion**: User A attempts `delete` on `/users/UserA/documents/doc_1`. -> Expected: `PERMISSION_DENIED`.
8. **Immutable SHA-256 Tampering**: User A attempts `update` on `DocumentFile` changing `sha256` alongside `category`. -> Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A supplies a backdated `createdAt` instead of `request.time`. -> Expected: `PERMISSION_DENIED`.
10. **ID Poisoning**: User A attempts `create` with a 200-character or slash-containing `docId`. -> Expected: `PERMISSION_DENIED`.
11. **Oversized String Exhaustion**: User A submits a 20KB `rawTextPreview` exceeding `maxLength: 8000`. -> Expected: `PERMISSION_DENIED`.
12. **Unbounded Array Injection**: User A submits 60 items in `sheetNames` exceeding `size() <= 50`. -> Expected: `PERMISSION_DENIED`.
