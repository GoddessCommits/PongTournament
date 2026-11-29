# PongTournament
> React/TypeScript web Pong game with local tournaments (vs AI or round-robin) and online multiplayer lobbies via Firebase Realtime Database.

## Status
- Active again 2026-11-26 on branch `improvements`: multiplayer analysis and all five fix groups done (see "Multiplayer, as-built" below). Live on Firebase Hosting; the user deploys with `firebase deploy --only hosting,database,functions`.
- Before that: paused prototype, 23+ commits, last 2026-03-24. README is the unmodified Vite template.

## What it does
- Lobby with LOCAL / ONLINE modes (`Lobby.tsx`).
- Local: add players; 1 player = vs AI, 2+ = tournament with rotating match pairs (round-robin), AI fills the odd slot, manual round control, results screen.
- Online: create/join lobby by code, tournament controller (~500 lines), spectator view, match completion screen, score display.
- Own game engine: Ball, Paddle, AIController, GameEngine (`src/engine`).
- Scheduled Cloud Function `dailyCleanup` aggregates lobby winners into a global `leaderboard` node (simple implementation; the leaderboard UI is unclear).

## Stack
- React 19, TypeScript 5.9, Vite 7, ESLint 9.
- Firebase 12 (Realtime Database, Hosting, Cloud Functions with firebase-admin).

## Structure
- `src/` — `App.tsx`, `main.tsx`, `firebase.ts` (config, client keys in source/env; not copied), `components/`, `engine/`.
- `functions/src/index.ts` — `dailyCleanup` pubsub schedule ("every 24 hours").
- `firebase.json`, `database.rules.json`, `.firebase/` — Firebase config. `dist/` — build output (hosting public dir).
- `public/`, `docs/`.

## Multiplayer, as-built (2026-11-26)
- Host (match P1, left) is authoritative: the guest's engine has `authoritative = false`, moves paddles and extrapolates the ball from the host's effective velocity, collisions and scoring come from `applyRemoteState` (`src/engine/netSync.ts`).
- Remote paddles are top-edge y, applied directly. Host pushes the final score explicitly on match end; game state is not cleared (the guest reads the result from it).
- Start is a server-time `startAt` written once by the host (`serverNow()` in `firebase.ts`); both count down to the same instant.
- Forfeit: opponent gone from `players` for 10 s → the remaining player writes the winner. Names are the identity; uniqueness and "AI Bot" are validated at join (`src/tournament.ts`).
- Rounds are archived to `history/r<N>`, `winner` is written on completion, standings rank over all rounds.
- Tests: `npx vitest run` (engine + tournament rules), `npm run e2e` (two headless Chrome players against the live DB, needs `npm run dev`).
- Known Firebase quirk: a write between unsubscribe and resubscribe in one tick (React StrictMode in dev) leaves the listener stale; host registration is deferred one tick for that reason.

## Build & run
- `npm install`; `npm run dev` (Vite); `npm run build` (`tsc -b && vite build`); `npm run lint`; `npm run preview`.
- Deploy: via firebase CLI (hosting + functions + database rules); exact command not documented. Functions predeploy runs `npm --prefix functions run build`.

## Backend / services
- Firebase project (id in `.firebaserc` absent/unclear). Realtime Database paths: `lobbies/$lobbyId`, `leaderboard`.
- Firebase Hosting with SPA rewrite to `/index.html`.

## Open work
- Security: `lobbies/*` is still public read/write (no auth). `leaderboard` is read-only for clients.
- Identity is the display name (ceiling marked with a `ponytail:` comment): two same-name joins in the same instant can both get in. Push-key identity is the upgrade.
- `dailyCleanup` now only counts and removes lobbies with nobody connected; needs a functions deploy.
- No leaderboard UI. README is boilerplate. Layout is fixed 800x600, not mobile-friendly.
- If latency still feels bad after these fixes, next step is a WebRTC data channel with Firebase for signaling.

## Related
- [[GodinWebsite]] — showcases it in projects (`pong-preview.png`).
