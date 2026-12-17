# Firestore Security Specification (Verdant Clash 3D)

## 1. Data Invariants
1. **Users (`/users/{userId}`)**: Contains private PII (`email`). Only the verified owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own profile; `list` and `delete` are denied to prevent enumeration or accidental profile wipe. `uid` and `email` must match `request.auth`.
2. **Online Presence (`/presence/{userId}`)**: Contains zero PII (no `email`). Only verified users can view active players (`get`/`list` require `isVerifiedUser()`), and a user may only `create`, `update`, or `delete` their own presence doc (`request.auth.uid == userId`) with server-verified `lastActiveAt == request.time`, deck size === 6, and valid status/map/hero enums.
3. **Battle Invites (`/invites/{inviteId}`)**: Only the sender (`fromUid`) or recipient (`toUid`) may read (`get` or `list` filtered on `resource.data.fromUid == request.auth.uid || resource.data.toUid == request.auth.uid`). Sender cannot invite themselves (`fromUid != toUid`). State transitions are strictly gated: `pending -> accepted` (recipient only, atomically accompanied by `matches/{matchId}` via `existsAfter`), `pending -> declined` (recipient only), `pending -> cancelled` (sender only). Terminal states (`accepted`, `declined`, `cancelled`) are locked against further updates.
4. **Multiplayer Matches (`/matches/{matchId}`)**: Only `hostUid` or `guestUid` can read (`get` or `list` evaluating `resource.data`), create (guest accepting an existing pending invite), or update. Once `status` reaches `'finished'` or `'aborted'`, terminal state locking blocks any subsequent mutation. Only allowed action keys may be updated per role (host coordinates/HP, guest coordinates, or finishing the match).
5. **Match Events (`/matches/{matchId}/events/{eventId}`)**: Protected by the Master Gate `get()` on parent `/matches/{matchId}`. Only an active participant (`hostUid` or `guestUid`) may read or append events while `match.status == 'active'`, with `senderUid == request.auth.uid` and `createdAt == request.time`. Events are immutable (no update or delete).

## 2. "Dirty Dozen" Adversarial Payloads
1. **Unverified / Unauthenticated Read on `/users/otherUid`**: Missing auth or `email_verified == false` -> `PERMISSION_DENIED`.
2. **PII Leak Attempt (`list /users`)**: Enumerating `/users` collection -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on `/users/{uid}`**: Adding `isAdmin: true` or `role: 'superadmin'` -> `PERMISSION_DENIED` (`hasOnly` & `isValidUserProfile`).
4. **ID Poisoning on `/presence/{1.5kb_string}`**: Non-alphanumeric or oversized document ID -> `PERMISSION_DENIED` (`isValidId`).
5. **Presence Spoofing (`create /presence/otherUid`)**: Creating another user's presence entry -> `PERMISSION_DENIED`.
6. **Self-Invite (`create /invites/{id}` where `fromUid == toUid`)**: Challenging yourself -> `PERMISSION_DENIED`.
7. **Invite State Shortcut (`update /invites/{id}` to `accepted` without batch-creating `matches/{matchId}`)**: Missing `existsAfter` match doc -> `PERMISSION_DENIED`.
8. **Sender Self-Accept (`update /invites/{id}` from `fromUid` to `accepted`)**: Sender forging recipient acceptance -> `PERMISSION_DENIED`.
9. **Terminal Invite Re-open (`update /invites/{id}` from `declined` back to `pending`)**: Violating terminal state lock -> `PERMISSION_DENIED`.
10. **Blanket Match Scrape (`list /matches` without participant filter)**: Reading non-participant match -> `PERMISSION_DENIED` (`resource.data.hostUid == uid || resource.data.guestUid == uid`).
11. **Post-Finish Match Tamper (`update /matches/{id}` when `status == 'finished'`)**: Changing `winnerUid` after match ended -> `PERMISSION_DENIED`.
12. **Subcollection Orphan/Impersonation (`create /matches/{id}/events/{ev}` with `senderUid != auth.uid` or non-participant)**: Failing Master Gate or identity check -> `PERMISSION_DENIED`.
