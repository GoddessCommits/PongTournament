import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../engine/GameEngine';
import { PlayerSide } from '../engine/types';
import { ScoreDisplay } from './ScoreDisplay';
import { serverNow } from '../firebase';
import { secondsUntil } from '../tournament';

interface GameScreenProps {
    onMatchEnd: (winner: PlayerSide) => void;
    isAiOpponent?: boolean;
    player1Name?: string;
    player2Name?: string;
    // Hybrid: External engine support
    engine?: GameEngine;
    externalScores?: { left: number; right: number };
    // For online mode: which side is this player controlling
    playerSide?: PlayerSide;
    // Online: server-time instant the match starts. null = not scheduled yet. undefined = local 5s countdown.
    startAt?: number | null;
}

export const GameScreen: React.FC<GameScreenProps> = ({
    onMatchEnd,
    isAiOpponent = false,
    player1Name = "Player 1",
    player2Name = "Player 2",
    engine: externalEngine,
    externalScores,
    playerSide,
    startAt
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const localEngineRef = useRef<GameEngine | null>(null);

    // Callback ref
    const onMatchEndRef = useRef(onMatchEnd);
    useEffect(() => {
        onMatchEndRef.current = onMatchEnd;
    }, [onMatchEnd]);

    const [localScores, setLocalScores] = useState({ left: 0, right: 0 });
    const [countdown, setCountdown] = useState<number | null>(startAt === undefined ? 5 : null);

    const displayScores = externalScores || localScores;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        let activeEngine: GameEngine;

        if (externalEngine) {
            // USAGE: External (Online)
            activeEngine = externalEngine;
        } else {
            // USAGE: Local (Create our own)
            // Prevent re-creation if already exists
            if (!localEngineRef.current) {
                localEngineRef.current = new GameEngine({
                    onScore: (left, right) => setLocalScores({ left, right }),
                    onMatchEnd: (winner) => {
                        onMatchEndRef.current(winner);
                    },
                });

                if (isAiOpponent) {
                    localEngineRef.current.enableAI(PlayerSide.RIGHT);
                }
            }
            activeEngine = localEngineRef.current;
        }

        // Attach Canvas
        const ctx = canvas.getContext('2d');
        if (ctx) {
            activeEngine.attachCanvas(ctx);
            // Don't start immediately - wait for countdown
        }

        let countdownInterval: ReturnType<typeof setInterval> | undefined;
        if (startAt === undefined) {
            // Local: own 5 second countdown
            let remaining = 5;
            countdownInterval = setInterval(() => {
                remaining -= 1;
                if (remaining <= 0) {
                    clearInterval(countdownInterval);
                    setCountdown(null);
                    activeEngine.start();
                } else {
                    setCountdown(remaining);
                }
            }, 1000);
        } else if (startAt !== null) {
            // Online: both players count down to the same server instant
            const tick = () => {
                const s = secondsUntil(startAt, serverNow());
                setCountdown(s);
                if (s === 0) {
                    if (countdownInterval !== undefined) {
                        clearInterval(countdownInterval);
                    }
                    activeEngine.start();
                    return true;
                }
                return false;
            };
            if (!tick()) {
                countdownInterval = setInterval(tick, 250);
            }
        }

        // Handle Input
        const validKeys = new Set(['w', 's', 'ArrowUp', 'ArrowDown']);
        const pressedKeys = new Set<string>();

        const updatePaddleVelocity = () => {
            // In online mode, player controls their assigned side
            // In local mode, player 1 controls left, player 2 controls right
            if (playerSide) {
                // Online mode: control assigned paddle
                let velocity = 0;
                if (pressedKeys.has('w') || pressedKeys.has('ArrowUp')) velocity -= 1;
                if (pressedKeys.has('s') || pressedKeys.has('ArrowDown')) velocity += 1;
                activeEngine.setPaddleVelocity(playerSide, velocity);
            } else {
                // Local mode: traditional controls
                // Player 1 (Left) - W/S
                let v1 = 0;
                if (pressedKeys.has('w')) v1 -= 1;
                if (pressedKeys.has('s')) v1 += 1;
                activeEngine.setPaddleVelocity(PlayerSide.LEFT, v1);

                // Player 2 (Right) - Arrows (only if not AI)
                if (!isAiOpponent) {
                    let v2 = 0;
                    if (pressedKeys.has('ArrowUp')) v2 -= 1;
                    if (pressedKeys.has('ArrowDown')) v2 += 1;
                    activeEngine.setPaddleVelocity(PlayerSide.RIGHT, v2);
                }
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (validKeys.has(e.key)) {
                if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                }
                pressedKeys.add(e.key);
                updatePaddleVelocity();
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (validKeys.has(e.key)) {
                pressedKeys.delete(e.key);
                updatePaddleVelocity();
            }
        };

        // Mouse control only when actively playing on a single-paddle machine (online or vs AI),
        // scoped to the canvas so moving the cursor outside or during 2P local keyboard play doesn't hijack P1.
        const allowMouseControl = Boolean(playerSide) || isAiOpponent;
        const handleMouseMove = (e: MouseEvent) => {
            if (!allowMouseControl || activeEngine.state !== 'PLAYING') return;
            const rect = canvas.getBoundingClientRect();
            if (rect.height <= 0) return;
            const y = ((e.clientY - rect.top) / rect.height) * activeEngine.config.canvasHeight;
            activeEngine.setPaddlePosition(playerSide ?? PlayerSide.LEFT, y);
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        if (allowMouseControl) {
            canvas.addEventListener('mousemove', handleMouseMove);
        }

        return () => {
            // Cleanup countdown interval
            clearInterval(countdownInterval);

            // Detach and Stop explicitly
            activeEngine.stop();
            activeEngine.detachCanvas();

            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            if (allowMouseControl) {
                canvas.removeEventListener('mousemove', handleMouseMove);
            }

            // If local, we might allow it to persist in ref or clear it. 
            // Clearing it allows restart on remount.
            if (!externalEngine) {
                localEngineRef.current = null;
            }
        };
    }, [externalEngine, isAiOpponent, playerSide, startAt]);

    return (
        <div style={{ position: 'relative', width: 800, height: 600, margin: '0 auto', border: '2px solid #333' }}>
            <ScoreDisplay
                leftScore={displayScores.left}
                rightScore={displayScores.right}
                player1Name={player1Name}
                player2Name={player2Name}
            />
            <canvas
                ref={canvasRef}
                width={800}
                height={600}
                style={{ width: '100%', height: '100%', cursor: (playerSide || isAiOpponent) ? 'none' : 'default' }}
            />
            {startAt === null && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, 0.7)', fontSize: '2rem', color: '#aaa', zIndex: 10 }}>
                    Waiting for opponent…
                </div>
            )}
            {countdown !== null && countdown > 0 && (
                <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0, 0, 0, 0.7)',
                    fontSize: '120px',
                    fontWeight: 'bold',
                    color: '#fff',
                    textShadow: '0 0 20px rgba(100, 108, 255, 0.8)',
                    pointerEvents: 'none',
                    zIndex: 10
                }}>
                    {countdown}
                </div>
            )}
        </div>
    );
};
