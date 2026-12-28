# Security Specification — Handwritten Planner & Mood Journal

## Data Invariants
1. **Strict Ownership Isolation**: Every document lives under `/users/{userId}` and can only be read, listed, created, updated, or deleted by the verified authenticated owner (`request.auth.uid == userId` and `email_verified == true`).
2. **Immutable Identity & Timestamps**: `ownerId` and `createdAt` can never change after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
3. **Closed Schemas & Bounded Fields**: Every document rejects unexpected ("shadow") fields via `hasAll`/`hasOnly` on create and `affectedKeys().hasOnly(...)` on update, and enforces `.size()` limits on all strings and lists.
4. **Master Gate Sync**: Subcollection writes (`tasks`, `journalEntries`, `reflections`) verify the user's parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
5. **Bounded Sketch Data URLs**: Optional `sketchDataUrl` values on journal entries and reflections must be valid PNG base64 data URLs <= 250,000 characters so documents stay safely below Firestore's 1MB limit.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated `get` on `/users/alice/tasks/t1` -> **DENY**
2. Cross-user `get` by `bob` on `/users/alice/journalEntries/j1` -> **DENY**
3. Cross-user `list` by `bob` on `/users/alice/reflections` -> **DENY**
4. Unverified email user creating `/users/unverified` -> **DENY**
5. Identity spoof: `bob` creating `/users/bob/tasks/t1` with `ownerId: "alice"` -> **DENY**
6. Shadow field on create: adding `isAdmin: true` to `/users/alice` -> **DENY**
7. Shadow field on update: adding `role: "admin"` during task update -> **DENY**
8. ID poisoning: creating task with 200-char or symbol-laden `taskId` -> **DENY**
9. Value poisoning: setting `pinCode: "abc"` or `"12345"` on `/users/alice` -> **DENY**
10. Timestamp spoofing: client sending `updatedAt: 2020-01-01` instead of `request.time` -> **DENY**
11. Unbounded array: creating task with 15 items in `people` (> 10 max) -> **DENY**
12. Invalid sketch payload: setting `sketchDataUrl: "javascript:alert(1)"` or > 250KB string -> **DENY**
