// Security rules check: every write the app makes must pass, abuse must not.
// Runs against the Realtime Database emulator with database.rules.json:
//   npx firebase emulators:exec --only database --project demo-pong "node e2e/rules.mjs"
import { initializeApp } from "firebase/app";
import { getDatabase, connectDatabaseEmulator, ref, set, update, push, runTransaction } from "firebase/database";

const db = getDatabase(initializeApp({ projectId: "demo-pong", databaseURL: "http://127.0.0.1:9000?ns=demo-pong-default-rtdb" }));
connectDatabaseEmulator(db, "127.0.0.1", 9000);

let failed = 0;
const allowed = async (label, write) => {
    try { await write(); console.log("ok    allowed:", label); }
    catch (e) { failed++; console.log("FAIL  refused:", label, "-", e.code || e.message); }
};
const refused = async (label, write) => {
    try { await write(); failed++; console.log("FAIL  allowed:", label); }
    catch { console.log("ok    refused:", label); }
};

const L = "lobby1", G = `lobbies/${L}/matches/m1/gamestate`;
const round0 = [{ id: "r0m0", p1: "Ana", p2: "Bo" }];
const round1 = [{ id: "r1m0", p1: "Bo", p2: "Ana" }];

// the app's own writes, in the order a tournament makes them (OnlineTournamentController, OnlineManager)
const me = push(ref(db, `lobbies/${L}/players`));
await allowed("join: add a player", () => set(me, { name: "Ana", joinedAt: Date.now() }));
await allowed("join: second player", () => set(push(ref(db, `lobbies/${L}/players`)), { name: "Bo", joinedAt: Date.now() }));
await allowed("join: status if missing", () => runTransaction(ref(db, `lobbies/${L}/status`), (c) => c ?? "LOBBY"));
await allowed("host starts the tournament", () => update(ref(db, `lobbies/${L}`), {
    bracket: round0, currentRound: 0, totalRounds: 2, playerNames: ["Ana", "Bo"], status: "STARTED" }));
await allowed("game: schedule startAt", () => runTransaction(ref(db, `${G}/startAt`), (c) => c ?? Date.now() + 5000));
await allowed("game: host sync", () => update(ref(db, G), {
    ball: { x: 400, y: 300, vx: 6, vy: -3 }, score: { left: 1, right: 0 }, paddleLeft: 250 }));
await allowed("game: host sync vs AI", () => update(ref(db, G), { paddleRight: 260 }));
await allowed("game: guest paddle", () => update(ref(db, G), { paddleRight: 270 }));
await allowed("game: final score", () => update(ref(db, G), { score: { left: 5, right: 2 } }));
await allowed("match winner", () => update(ref(db, `lobbies/${L}`), { "bracket/0/winner": "Ana" }));
await allowed("round complete", () => update(ref(db, `lobbies/${L}`), { roundComplete: true }));
await allowed("next round", () => update(ref(db, `lobbies/${L}`), {
    "history/r0": [{ ...round0[0], winner: "Ana" }], bracket: round1, currentRound: 1, roundComplete: false }));
await allowed("tournament complete", () => update(ref(db, `lobbies/${L}`), { status: "COMPLETE", winner: "Ana" }));
await allowed("player leaves", () => set(me, null));
await allowed("host closes the lobby", () => set(ref(db, `lobbies/${L}`), null));

// abuse the old open rules allowed
await refused("overwrite a whole lobby", () => set(ref(db, "lobbies/x"), { status: "LOBBY", junk: "x".repeat(1000) }));
await refused("write outside lobbies", () => set(ref(db, "leaderboard/me"), 999));
await refused("invalid status", () => set(ref(db, "lobbies/y/status"), "HACKED"));
await refused("player with extra fields", () => set(ref(db, "lobbies/y/players/p"), { name: "x", joinedAt: 1, admin: true }));
await refused("player name over 40 characters", () => set(ref(db, "lobbies/y/players/p"), { name: "x".repeat(41), joinedAt: 1 }));

console.log(failed ? `\n${failed} rule check(s) failed` : "\nall rule checks passed");
process.exit(failed ? 1 : 0);
