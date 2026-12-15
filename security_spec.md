# Security Specification — ApexRange 3D Firestore Rules

## 1. Data Invariants
1. A `/users/{userId}` document belongs exclusively to the verified authenticated user whose `request.auth.uid == userId`.
2. Unauthenticated users and users with `email_verified == false` cannot read, create, update, or delete any `/users/{userId}` document.
3. User PII (`email`, `uid`, `photoUrl`) and progression (`recordsMap`, `globalStats`) are strictly owner-only (`allow list: if false;` prevents user scraping/enumeration).
4. Document `uid` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. No arbitrary shadow/ghost fields (such as `isAdmin`, `role`, `isVerified`) are allowed in document writes (`hasOnly`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/users/userA)` with `request.auth == null` -> DENIED.
2. **User Scraping / List Enumeration**: `list(/users)` as signed-in `userA` -> DENIED (`allow list: if false`).
3. **Cross-User PII Read**: `get(/users/userB)` as `userA` -> DENIED (`userId != request.auth.uid`).
4. **Unverified Email Write**: `create(/users/userA)` with `request.auth.token.email_verified == false` -> DENIED.
5. **Identity Spoofing on Create**: `create(/users/userA)` with `uid: "userB"` -> DENIED (`data.uid == request.auth.uid`).
6. **Shadow / Ghost Field Injection**: `create(/users/userA)` or `update(/users/userA)` including `{ isAdmin: true }` -> DENIED (`hasOnly` + `affectedKeys().hasOnly`).
7. **Oversized Document ID Poisoning**: `create(/users/aaaa...200chars)` -> DENIED (`isValidId` max 128 chars).
8. **Oversized String / Resource Exhaustion**: `update(/users/userA)` with `nickname` > 32 chars or `photoUrl` > 500 chars -> DENIED.
9. **Client Timestamp Forgery**: `create(/users/userA)` with client-supplied past/future `createdAt` (`!= request.time`) -> DENIED.
10. **Immortal Field Mutation**: `update(/users/userA)` attempting to alter `createdAt` or `uid` -> DENIED.
11. **Negative / Invalid Type Poisoning**: `update(/users/userA)` with `globalStats.totalScore: -50` or `"hacked"` -> DENIED.
12. **Unbounded Array / Map Poisoning**: `update(/users/userA)` with `providers.size() > 4` or `recordsMap.size() > 40` -> DENIED.
