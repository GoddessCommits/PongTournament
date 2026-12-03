import { GameEngine } from './GameEngine';
import { PlayerSide } from './types';

export interface SyncState {
    ball?: { x: number; y: number; vx: number; vy: number };
    score?: { left: number; right: number };
    paddleLeft?: number;
    paddleRight?: number;
    startAt?: number; // server-time ms, written once by the host
}

// Applies a snapshot received from the other player to the local engine.
// Host only accepts the guest's paddle; guest accepts everything the host sends.
export function applyRemoteState(engine: GameEngine, data: SyncState, isHost: boolean, isVsAI: boolean) {
    if (isHost) {
        if (!isVsAI && typeof data.paddleRight === 'number') {
            engine.rightPaddle.y = data.paddleRight; // already clamped by the sender; value is the top edge
        }
        return;
    }

    if (data.ball) {
        const lerp = 0.8;
        engine.ball.x += (data.ball.x - engine.ball.x) * lerp;
        engine.ball.y += (data.ball.y - engine.ball.y) * lerp;
        engine.ball.vx = data.ball.vx;
        engine.ball.vy = data.ball.vy;
    }
    if (data.score) {
        engine.scores = data.score;
        if (engine.state === 'PLAYING') {
            if (data.score.left >= engine.config.winningScore) {
                engine.endGame(PlayerSide.LEFT);
            } else if (data.score.right >= engine.config.winningScore) {
                engine.endGame(PlayerSide.RIGHT);
            }
        }
    }
    if (typeof data.paddleLeft === 'number') engine.leftPaddle.y = data.paddleLeft;
}
