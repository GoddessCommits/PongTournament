# PongTournament
> React/TypeScript web Pong game with local tournaments (vs AI or round-robin) and online multiplayer lobbies via Firebase Realtime Database.

## Status
- Paused/prototype that works. 23+ commits, last 2026-03-24 ("MultiplayerLobby", "optimised"); bulk of work 2026-01-22. Commit messages show debugging of multiplayer lag/AI/round sync, ending in "It works!". README is the unmodified Vite template.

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

## Build & run
- `npm install`; `npm run dev` (Vite); `npm run build` (`tsc -b && vite build`); `npm run lint`; `npm run preview`.
- Deploy: via firebase CLI (hosting + functions + database rules); exact command not documented. Functions predeploy runs `npm --prefix functions run build`.

## Backend / services
- Firebase project (id in `.firebaserc` absent/unclear). Realtime Database paths: `lobbies/$lobbyId`, `leaderboard`.
- Firebase Hosting with SPA rewrite to `/index.html`.

## Open work
- Security: database rules allow public read/write on `lobbies/*` (no auth); no rules for `leaderboard`.
- `dailyCleanup` comments say the leaderboard merge is simplistic; whether lobbies are deleted afterwards is unclear.
- README is boilerplate; no tests.
- No TODO/FIXME markers in code.

## Related
- [[GodinWebsite]] — showcases it in projects (`pong-preview.png`).
