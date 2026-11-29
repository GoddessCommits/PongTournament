---
session: 0a82de00-aab7-497c-9c3f-7d302821e7c9
date: 2026-11-26
cwd: /Users/roby/Developer/future-apps/PongTournament
tool: claude-code
written_at: 2026-11-27T02:34:42
---

## Key takeaways
- **React StrictMode in dev caused UI duplicates:** In `npm run dev`, React runs effects twice. If the Firebase listener snapshot is stale during the second mount tick, it can show duplicate players locally even if the database is correct. Fix: register one tick later to avoid the synchronous write conflict.
- **Firebase `get()` includes pending writes:** Checks for existing names using `get()` saw the client's own uncommitted entry, causing false "name taken" rejections. Fixes must check before writing or exclude self.
- **Host score label bug:** The guest screen displayed its own name next to the host's score (left side). Labels must be tied to physical sides (Left=Host, Right=Guest) on both screens.
- **Identity ceiling:** Enforcing unique names is fragile at the boundary. Two simultaneous joins with the same name can slip through. Push-key identity is a safer long-term solution but was deferred.
- **Forfeit logic:** 10-second grace period works for disconnected clients; host refresh safety requires transactional writes for start time and status.

## Steps done
- Implemented groups 1–5 from the initial analysis (paddle offset, non-authoritative guest, match end atomicity, completion screen order, disconnect fixes, mouse guard, forfeit, synced start, identity checks, standings/history, DB rules, lint).
- Added `src/tournament.ts` with round-robin generator and forfeit logic.
- Added `src/engine/netSync.ts` for authoritative sync logic and tests.
- Created `e2e/multiplayer.mjs` (headless Chrome test via Playwright) for regression testing.
- Fixed lobby duplicate display bug by delaying host registration to avoid StrictMode race conditions.
- Fixed score label orientation on guest screen.
- Added `.firebaserc` for CLI project resolution.
- Updated `docs/overview.md` with status and "Multiplayer, as-built" details.

## Open next steps
- Commit the updated `docs/overview.md`.
- Run `firebase deploy --only hosting,database,functions`.
- Evaluate if push-key identity is needed to prevent same-name collisions in production.
- Monitor latency; consider WebRTC if it feels laggy post-fixes.
