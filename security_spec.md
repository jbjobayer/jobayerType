# Security Specification: Bornogoti Typing Studio

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the authenticated user (verified email or verified phone OTP) whose `request.auth.uid == userId`. Listing `/users` is strictly denied.
2. A `TypingSession` document at `/users/{userId}/sessions/{sessionId}` cannot exist without a valid parent `UserProfile` document at `/users/{userId}`, and `userId` in the document body must equal both the path `{userId}` and `request.auth.uid`.
3. `TypingSession` documents are immutable once created (`allow update: if false`), preventing retroactive tampering with recorded WPM or accuracy history.
4. All `createdAt` and `updatedAt` timestamps must match `request.time` (server timestamps).
5. All strings have strict `.size()` bounds, all IDs match `^[a-zA-Z0-9_\-]+$`, and all numeric metrics are bounded to realistic physical ranges.
6. A `LeaderboardEntry` document at `/leaderboard/{userId}` stores only non-PII ranking fields (`uid`, `displayName`, `bestWpm`, `bestAccuracy`, `bestLanguage`, `totalSessions`, `updatedAt`), can be listed/read by authenticated users (`isSignedIn()`), and can only be created or updated by the verified owning user whose `/users/{userId}` profile exists.
7. A `SmartLearnProfile` document at `/users/{userId}/smartLearn/{langId}` (`langId` strictly `'en'` or `'bn'`) belongs strictly to the verified owning user, requires a valid parent `/users/{userId}`, bounds `unlockedUnits` (`<= 120` strings), `keyStats` map (`<= 120` entries), `dailyStats` map (`<= 120` entries), `confusionMatrix` map (`<= 80` entries), and `targetWpm` (`10..120`), and enforces immutable `userId`, `language`, and `createdAt`.
8. A `SmartLearnHistoryEntry` document at `/users/{userId}/smartLearnHistory/{entryId}` is immutable once created (`allow update: if false`), requires `userId == request.auth.uid`, and enforces numeric/array bounds.
9. A `GameScoreRecord` document at `/users/{userId}/gameHistory/{gameId}` is immutable once created (`allow update: if false`), belongs strictly to the verified owning user whose `/users/{userId}` document exists, and bounds score, WPM, accuracy, enemies destroyed, and duration ranges.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated Profile Read**: Anonymous user attempts `get` on `/users/user_123` -> `PERMISSION_DENIED`.
2. **Cross-User Profile Read**: Authenticated User A attempts `get` on `/users/user_B` -> `PERMISSION_DENIED`.
3. **Directory Enumeration (List Users)**: Authenticated User A attempts `list` on `/users` -> `PERMISSION_DENIED`.
4. **UID Spoofing on Profile Create**: Authenticated User A attempts to create `/users/user_A` with `uid: "user_B"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Profile**: Authenticated User A creates `/users/user_A` with extra `isAdmin: true` field -> `PERMISSION_DENIED`.
6. **Immutable `createdAt` Tampering on Profile Update**: User A updates `/users/user_A` and alters `createdAt` or `uid` -> `PERMISSION_DENIED`.
7. **Unverified Email Write**: User with `email_verified: false` attempts to create a session or Smart Learn progress doc -> `PERMISSION_DENIED`.
8. **Orphaned Session/SmartLearn Creation**: User A attempts to create `/users/user_A/smartLearn/en` when `/users/user_A` does not exist -> `PERMISSION_DENIED`.
9. **ID Poisoning Attack**: User A attempts to create `/users/user_A/smartLearn/ar` or `/users/user_A/smartLearnHistory/bad$id` -> `PERMISSION_DENIED`.
10. **Numeric & Map Size Range Poisoning**: User A creates Smart Learn state with `bestWpm: 99999` or `keyStats` map exceeding 120 keys -> `PERMISSION_DENIED`.
11. **Client Timestamp Spoofing**: User A creates a Smart Learn entry with a forged past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
12. **History Mutation**: User A attempts to `update` an existing document at `/users/user_A/smartLearnHistory/h1` -> `PERMISSION_DENIED`.
13. **Cross-User Leaderboard Spoofing**: Authenticated User A attempts to write `/leaderboard/user_B` or read `/leaderboard` while unauthenticated -> `PERMISSION_DENIED`.
14. **Cross-User Smart Learn List/Read**: User A attempts `get` or `list` on `/users/user_B/smartLearn` or `/users/user_B/smartLearnHistory` -> `PERMISSION_DENIED`.
15. **Game Score Tampering / Spoofing**: User A attempts to `update` `/users/user_A/gameHistory/g1` or forge `score: 99999999` or write into `/users/user_B/gameHistory/g1` -> `PERMISSION_DENIED`.
