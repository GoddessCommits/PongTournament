import { describe, expect, test, vi } from 'vitest';
import { GameEngine } from './GameEngine';
import { Paddle } from './Paddle';
import { DEFAULT_CONFIG, PlayerSide } from './types';

const noop = { onScore: () => {}, onMatchEnd: () => {} };

describe('Paddle frame-rate independence', () => {
    test('Paddle.update scales movement by dt so 2x0.5 steps equal 1x1.0 step', () => {
        const p60 = new Paddle(PlayerSide.LEFT, DEFAULT_CONFIG);
        const p120 = new Paddle(PlayerSide.LEFT, DEFAULT_CONFIG);

        p60.setVelocity(1);
        p60.update(DEFAULT_CONFIG, 1);

        p120.setVelocity(1);
        p120.update(DEFAULT_CONFIG, 0.5);
        p120.update(DEFAULT_CONFIG, 0.5);

        expect(p120.y).toBeCloseTo(p60.y);
    });

    test('Paddle.moveTo scales movement by dt', () => {
        const p60 = new Paddle(PlayerSide.RIGHT, DEFAULT_CONFIG);
        const p120 = new Paddle(PlayerSide.RIGHT, DEFAULT_CONFIG);

        p60.moveTo(0, DEFAULT_CONFIG, 1);
        p120.moveTo(0, DEFAULT_CONFIG, 0.5);
        p120.moveTo(0, DEFAULT_CONFIG, 0.5);

        expect(p120.y).toBeCloseTo(p60.y);
    });
});

describe('GameEngine dt clamping and lifecycle', () => {
    test('step clamps extreme dt spikes to prevent tunneling', () => {
        const engine = new GameEngine(noop);
        engine.authoritative = false;
        const startX = engine.ball.x;
        engine.ball.vx = 6;
        engine.ball.vy = 0;

        engine.step(100, 0);

        // MAX_DT is 3, so ball moves at most 6 * 3 = 18px instead of 600px
        expect(engine.ball.x - startX).toBe(18);
    });

    test('endGame sets state to ENDED, keeps it after stop(), and blocks restart until reset()', () => {
        const onMatchEnd = vi.fn();
        const engine = new GameEngine({ onScore: () => {}, onMatchEnd });
        engine.state = 'PLAYING';

        engine.endGame(PlayerSide.LEFT);
        expect(engine.state).toBe('ENDED');
        expect(onMatchEnd).toHaveBeenCalledWith(PlayerSide.LEFT);

        // Cleanup calls stop(); ENDED must not be overwritten with LOBBY
        engine.stop();
        expect(engine.state).toBe('ENDED');

        // start() should not resume a finished match
        engine.start();
        expect(engine.state).toBe('ENDED');

        // reset() explicitly returns to LOBBY
        engine.reset();
        expect(engine.state).toBe('LOBBY');
    });
});
