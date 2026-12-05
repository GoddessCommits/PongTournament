import React, { useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { ref, onValue } from 'firebase/database';
import { ScoreDisplay } from './ScoreDisplay';
import { NeonArenaRenderer } from '../engine/neonRenderer';
import { DEFAULT_CONFIG } from '../engine/types';
import type { SyncState } from '../engine/netSync';

const PADDLE_MARGIN = 20;
const MAX_DT = 3;

interface SpectatorViewProps {
    lobbyId: string;
    matchId: string;
    player1Name: string;
    player2Name: string;
}

export const SpectatorView: React.FC<SpectatorViewProps> = ({
    lobbyId,
    matchId,
    player1Name,
    player2Name
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [scores, setScores] = useState({ left: 0, right: 0 });
    const scoresRef = useRef({ left: 0, right: 0 });
    const paddlesRef = useRef<{ left: number | null; right: number | null }>({ left: null, right: null });
    const ballRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
    const rendererRef = useRef(new NeonArenaRenderer());

    // Subscribe to Firebase updates without triggering React re-renders on every 60ms frame
    useEffect(() => {
        paddlesRef.current = { left: null, right: null };
        ballRef.current = null;
        scoresRef.current = { left: 0, right: 0 };
        rendererRef.current.resetTrail();

        const gameStateRef = ref(db, `lobbies/${lobbyId}/matches/${matchId}/gamestate`);
        const unsubscribe = onValue(gameStateRef, (snapshot) => {
            const data: SyncState | null = snapshot.val();
            if (!data) return;

            if (typeof data.paddleLeft === 'number') {
                paddlesRef.current.left = data.paddleLeft;
            }
            if (typeof data.paddleRight === 'number') {
                paddlesRef.current.right = data.paddleRight;
            }
            if (data.ball) {
                const prev = ballRef.current;
                if (prev) {
                    const lerp = 0.8;
                    prev.x += (data.ball.x - prev.x) * lerp;
                    prev.y += (data.ball.y - prev.y) * lerp;
                    prev.vx = data.ball.vx;
                    prev.vy = data.ball.vy;
                } else {
                    ballRef.current = { ...data.ball };
                }
            }

            const nextScore = data.score ?? { left: 0, right: 0 };
            if (nextScore.left !== scoresRef.current.left || nextScore.right !== scoresRef.current.right) {
                scoresRef.current = { ...nextScore };
                setScores({ ...nextScore });
            }
        });
        return () => {
            unsubscribe();
        };
    }, [lobbyId, matchId]);

    // Single requestAnimationFrame loop that extrapolates ball motion between snapshots
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const { canvasWidth, canvasHeight, paddleWidth, paddleHeight, ballRadius } = DEFAULT_CONFIG;
        const rightPaddleX = canvasWidth - PADDLE_MARGIN - paddleWidth;
        const renderer = rendererRef.current;

        let animationId: number;
        let lastTime = performance.now();

        const render = (now: number) => {
            const dt = Math.min(Math.max((now - lastTime) / 16.666, 0), MAX_DT);
            lastTime = now;

            const ball = ballRef.current;
            if (ball) {
                ball.x += ball.vx * dt;
                ball.y += ball.vy * dt;
                if (ball.y - ballRadius < 0) {
                    ball.y = ballRadius;
                    ball.vy = -ball.vy;
                } else if (ball.y + ballRadius > canvasHeight) {
                    ball.y = canvasHeight - ballRadius;
                    ball.vy = -ball.vy;
                }
            }

            renderer.render(ctx, {
                width: canvasWidth,
                height: canvasHeight,
                leftPaddle: paddlesRef.current.left !== null
                    ? { x: PADDLE_MARGIN, y: paddlesRef.current.left, width: paddleWidth, height: paddleHeight }
                    : null,
                rightPaddle: paddlesRef.current.right !== null
                    ? { x: rightPaddleX, y: paddlesRef.current.right, width: paddleWidth, height: paddleHeight }
                    : null,
                ball: ball ? { x: ball.x, y: ball.y, radius: ballRadius } : null,
            });

            animationId = requestAnimationFrame(render);
        };

        animationId = requestAnimationFrame(render);

        return () => {
            cancelAnimationFrame(animationId);
        };
    }, []);

    return (
        <div className="neon-arena-shell">
            <div className="neon-side-rail neon-side-rail-left" aria-hidden="true" />
            <div className="neon-arena-frame">
                <ScoreDisplay
                    leftScore={scores.left}
                    rightScore={scores.right}
                    player1Name={player1Name}
                    player2Name={player2Name}
                />
                <canvas
                    ref={canvasRef}
                    width={DEFAULT_CONFIG.canvasWidth}
                    height={DEFAULT_CONFIG.canvasHeight}
                    style={{ width: '100%', height: '100%', display: 'block' }}
                />
                <div style={{
                    position: 'absolute',
                    bottom: 14,
                    left: 0,
                    right: 0,
                    textAlign: 'center',
                    fontFamily: 'var(--font-display)',
                    color: '#8aa0c7',
                    fontSize: '0.75rem',
                    letterSpacing: '0.16em',
                    textTransform: 'uppercase',
                    pointerEvents: 'none'
                }}>
                    Spectating - Waiting for your turn...
                </div>
            </div>
            <div className="neon-side-rail neon-side-rail-right" aria-hidden="true" />
        </div>
    );
};
