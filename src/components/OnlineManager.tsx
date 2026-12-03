import React, { useEffect, useRef, useState } from 'react';
import { GameScreen } from './GameScreen';
import { PlayerSide } from '../engine/types';
import { db, serverNow } from '../firebase';
import { ref, onValue, update, runTransaction } from 'firebase/database';
import { GameEngine } from '../engine/GameEngine';
import { applyRemoteState } from '../engine/netSync';
import type { SyncState } from '../engine/netSync';

interface OnlineManagerProps {
    lobbyId: string;
    matchId: string;
    playerSide: PlayerSide;
    playerName: string;
    opponentName: string;
    onGameEnd: () => void;
    onMatchComplete?: (winner: PlayerSide) => void;
}

export const OnlineManager: React.FC<OnlineManagerProps> = (props) => {
    const { lobbyId, matchId, playerSide, playerName, opponentName, onGameEnd, onMatchComplete } = props;
    const [scores, setScores] = useState({ left: 0, right: 0 });
    const [engine, setEngine] = useState<GameEngine | null>(null);
    const [startAt, setStartAt] = useState<number | null>(null);

    // Keep callbacks in refs to avoid stale closures
    const onGameEndRef = useRef(onGameEnd);
    const onMatchCompleteRef = useRef(onMatchComplete);
    useEffect(() => { onGameEndRef.current = onGameEnd; }, [onGameEnd]);
    useEffect(() => { onMatchCompleteRef.current = onMatchComplete; }, [onMatchComplete]);

    // 1. Initialize Engine (in effect to safely access refs)
    useEffect(() => {
        const isHost = playerSide === PlayerSide.LEFT;
        const e = new GameEngine({
            onScore: (l, r) => setScores({ left: l, right: r }),
            onMatchEnd: (winner) => {
                // The sync loop stops once the engine leaves PLAYING, so the host must push
                // the final score explicitly or the guest never learns the match ended.
                if (isHost) {
                    update(ref(db, `lobbies/${lobbyId}/matches/${matchId}/gamestate`), { score: e.scores });
                }
                onGameEndRef.current();
                onMatchCompleteRef.current?.(winner);
            }
        });
        e.authoritative = isHost;

        if (opponentName.includes('AI Bot') && isHost) {
            e.enableAI(PlayerSide.RIGHT);
        }
        setEngine(e);
    }, [lobbyId, matchId, opponentName, playerSide]);

    // 2. Networking Logic (Encapsulated)
    useEffect(() => {
        if (!engine) return;

        const gameStatePath = `lobbies/${lobbyId}/matches/${matchId}/gamestate`;
        const gameStateRef = ref(db, gameStatePath);
        const isHost = playerSide === PlayerSide.LEFT;
        const isVsAI = opponentName.includes('AI Bot');

        if (isHost) {
            // Schedule the start once; a host refresh keeps the original instant
            runTransaction(ref(db, `${gameStatePath}/startAt`), (cur) => cur ?? serverNow() + 5000);
        }

        // SHARED: Sync Loop (Throttle logic)
        const syncLoop = setInterval(() => {
            if (engine.state !== 'PLAYING') return;

            if (isHost) {
                const b = engine.ball;
                const updates: Partial<SyncState> = {
                    // effective velocity: the guest's ball never hits a paddle, so its own multiplier stays 1
                    ball: { x: b.x, y: b.y, vx: b.vx * b.speed, vy: b.vy * b.speed },
                    score: engine.scores,
                    paddleLeft: engine.leftPaddle.y
                };
                if (isVsAI) updates.paddleRight = engine.rightPaddle.y;
                update(gameStateRef, updates);
            } else {
                // GUEST: Only sync their own paddle
                update(gameStateRef, { paddleRight: engine.rightPaddle.y });
            }
        }, 60); // 60ms is roughly 16 ticks/sec - standard for low-bandwidth sync

        // INCOMING DATA: Listen for updates
        const unsubscribe = onValue(gameStateRef, (snapshot) => {
            const data: SyncState | null = snapshot.val();
            if (!data) return;
            if (typeof data.startAt === 'number') setStartAt(data.startAt);
            applyRemoteState(engine, data, isHost, isVsAI);
            if (!isHost && data.score) setScores({ ...data.score });
        });

        return () => {
            clearInterval(syncLoop);
            unsubscribe();
        };
    }, [engine, lobbyId, matchId, playerSide, opponentName]);

    return (
        <GameScreen
            onMatchEnd={() => { }} // Handled by engine callback
            isAiOpponent={opponentName.includes('AI Bot')}
            // Labels follow the sides: left score is always the host's (P1), whoever is looking
            player1Name={playerSide === PlayerSide.LEFT ? playerName : opponentName}
            player2Name={playerSide === PlayerSide.LEFT ? opponentName : playerName}
            engine={engine ?? undefined}
            externalScores={scores}
            playerSide={playerSide}
            startAt={startAt}
        />
    );
};