import * as functions from "firebase-functions/v1";   // v7 keeps the v1 API here (pubsub.schedule)
import * as admin from "firebase-admin";

admin.initializeApp();

// Firebase RTDB keys cannot contain ., $, #, [, ], / or ASCII control chars, and cannot be empty.
// Percent-encoding `%` first keeps normal names unchanged while avoiding key collisions.
export function sanitizeRtdbKey(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) return "_unknown";
    let encoded = "";
    for (const ch of trimmed) {
        const code = ch.charCodeAt(0);
        if (
            ch === "%" ||
            ch === "." ||
            ch === "$" ||
            ch === "#" ||
            ch === "[" ||
            ch === "]" ||
            ch === "/" ||
            code <= 0x1f ||
            code === 0x7f
        ) {
            encoded += `%${code.toString(16).toUpperCase().padStart(2, "0")}`;
        } else {
            encoded += ch;
        }
    }
    return encoded.slice(0, 768);
}

// Scheduled function to run every day at midnight
export const dailyCleanup = functions.pubsub.schedule("every 24 hours").onRun(async () => {
    const db = admin.database();

    // 1. Read all lobbies to aggregate leaderboard stats
    const lobbiesRef = db.ref("lobbies");
    const snapshot = await lobbiesRef.once("value");
    const lobbies = snapshot.val();

    if (!lobbies) {
        console.log("No lobbies to clean up.");
        return null;
    }

    type Lobby = { players?: unknown; winner?: unknown };
    const leaderboardUpdates = new Map<string, number>();

    // 2. Only lobbies nobody is connected to any more are counted and removed.
    // Players are removed from `players` on disconnect, so a lobby with players is live, whatever the hour.
    const abandoned = (Object.entries(lobbies) as [string, Lobby][]).filter(([, lobby]) => !lobby.players);
    if (abandoned.length === 0) {
        console.log("No abandoned lobbies to clean up.");
        return null;
    }

    abandoned.forEach(([, lobby]) => {
        if (typeof lobby.winner === "string" && lobby.winner.trim()) {
            const safeKey = sanitizeRtdbKey(lobby.winner);
            leaderboardUpdates.set(safeKey, (leaderboardUpdates.get(safeKey) ?? 0) + 1);
        }
    });

    // 3. Update Global Leaderboard (only if there are wins to record)
    if (leaderboardUpdates.size > 0) {
        const leaderboardRef = db.ref("leaderboard");

        await leaderboardRef.transaction((currentLeaderboard) => {
            const board: Record<string, number> =
                currentLeaderboard && typeof currentLeaderboard === "object"
                    ? currentLeaderboard
                    : {};

            for (const [playerKey, wins] of leaderboardUpdates.entries()) {
                const existing = Object.prototype.hasOwnProperty.call(board, playerKey)
                    ? Number(board[playerKey]) || 0
                    : 0;
                board[playerKey] = existing + wins;
            }
            return board;
        });

        console.log("Leaderboard updated with new wins:", Object.fromEntries(leaderboardUpdates));
    }

    // 4. Remove the abandoned lobbies only
    const removals: Record<string, null> = {};
    abandoned.forEach(([id]) => { removals[id] = null; });
    await lobbiesRef.update(removals);
    console.log(`Removed ${abandoned.length} abandoned lobbies.`);

    return null;
});
