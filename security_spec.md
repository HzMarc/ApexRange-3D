# Security Specification — ApexRange 3D Firestore Rules

## 1. Data Invariants
1. A `/users/{userId}` document belongs exclusively to the verified authenticated user whose `request.auth.uid == userId`.
2. Unauthenticated users and users with `email_verified == false` cannot read, create, update, or delete any `/users/{userId}` document.
3. User PII (`email`, `uid`, `photoUrl`) and private settings (`settings`) are strictly owner-only (`allow list: if false;` prevents user scraping/enumeration).
4. Optional `progression` map on `/users/{userId}` is bounded (`unlockedAchievements.size() <= 24`, `completedDailyIds.size() <= 6`, non-negative integer metrics).
5. `/leaderboardProfiles/{userId}` stores **zero PII** (no `email`, `photoUrl`, or `settings`) and requires `isPublic == true`. Only authenticated users can read/list it, and only the verified owner (`isOwner(userId)`) can create, update, or delete their own entry.
6. Document `uid` and `createdAt` (on `/users`) are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
7. No arbitrary shadow/ghost fields (such as `isAdmin`, `role`, `isVerified`) are allowed in document writes (`hasOnly`).
8. Optional `settings` map is strictly bounded by type, enum allowlists, and numeric ranges.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/users/userA)` or `list(/leaderboardProfiles)` with `request.auth == null` -> DENIED.
2. **User Scraping / List Enumeration**: `list(/users)` as signed-in `userA` -> DENIED (`allow list: if false`).
3. **Cross-User PII Read**: `get(/users/userB)` as `userA` -> DENIED (`userId != request.auth.uid`).
4. **Unverified Email Write**: `create(/users/userA)` or `create(/leaderboardProfiles/userA)` with `request.auth.token.email_verified == false` -> DENIED.
5. **Identity Spoofing on Create**: `create(/users/userA)` or `create(/leaderboardProfiles/userA)` with `uid: "userB"` -> DENIED (`data.uid == request.auth.uid`).
6. **Shadow / Ghost Field Injection**: `create` or `update` including `{ isAdmin: true }` or `{ email: "leak@x.com" }` on `/leaderboardProfiles` -> DENIED (`hasOnly` + `affectedKeys().hasOnly`).
7. **Oversized Document ID Poisoning**: `create(/users/aaaa...200chars)` -> DENIED (`isValidId` max 128 chars).
8. **Oversized String / Resource Exhaustion**: `update(/users/userA)` or `/leaderboardProfiles/userA` with `nickname` > 32 chars -> DENIED.
9. **Client Timestamp Forgery**: `create` or `update` with client-supplied past/future `updatedAt` (`!= request.time`) -> DENIED.
10. **Immortal Field Mutation**: `update(/users/userA)` attempting to alter `createdAt` or `uid`, or `update(/leaderboardProfiles/userA)` altering `uid` -> DENIED.
11. **Negative / Invalid Type / Out-of-Range Poisoning**: `update` with `rankScore: 9999` (max 1000), `xp: -50`, or `"hacked"` -> DENIED.
12. **Unbounded Array / Map Poisoning**: `update` with `unlockedAchievements.size() > 24`, `completedDailyIds.size() > 6`, or `sessionScores.size() > 40` -> DENIED.
