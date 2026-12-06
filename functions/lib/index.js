"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.dailyCleanup = void 0;
exports.sanitizeRtdbKey = sanitizeRtdbKey;
const functions = __importStar(require("firebase-functions/v1")); // v7 keeps the v1 API here (pubsub.schedule)
const admin = __importStar(require("firebase-admin"));
admin.initializeApp();
// Firebase RTDB keys cannot contain ., $, #, [, ], / or ASCII control chars, and cannot be empty.
// Percent-encoding `%` first keeps normal names unchanged while avoiding key collisions.
function sanitizeRtdbKey(name) {
    const trimmed = name.trim();
    if (!trimmed)
        return "_unknown";
    let encoded = "";
    for (const ch of trimmed) {
        const code = ch.charCodeAt(0);
        if (ch === "%" ||
            ch === "." ||
            ch === "$" ||
            ch === "#" ||
            ch === "[" ||
            ch === "]" ||
            ch === "/" ||
            code <= 0x1f ||
            code === 0x7f) {
            encoded += `%${code.toString(16).toUpperCase().padStart(2, "0")}`;
        }
        else {
            encoded += ch;
        }
    }
    return encoded.slice(0, 768);
}
// Scheduled function to run every day at midnight
exports.dailyCleanup = functions.pubsub.schedule("every 24 hours").onRun(async () => {
    const db = admin.database();
    // 1. Read all lobbies to aggregate leaderboard stats
    const lobbiesRef = db.ref("lobbies");
    const snapshot = await lobbiesRef.once("value");
    const lobbies = snapshot.val();
    if (!lobbies) {
        console.log("No lobbies to clean up.");
        return null;
    }
    const leaderboardUpdates = new Map();
    // 2. Only lobbies nobody is connected to any more are counted and removed.
    // Players are removed from `players` on disconnect, so a lobby with players is live, whatever the hour.
    const abandoned = Object.entries(lobbies).filter(([, lobby]) => !lobby.players);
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
            const board = currentLeaderboard && typeof currentLeaderboard === "object"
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
    const removals = {};
    abandoned.forEach(([id]) => { removals[id] = null; });
    await lobbiesRef.update(removals);
    console.log(`Removed ${abandoned.length} abandoned lobbies.`);
    return null;
});
//# sourceMappingURL=index.js.map