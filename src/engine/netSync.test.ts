import { expect, test } from 'vitest';
import { GameEngine } from './GameEngine';
import { applyRemoteState } from './netSync';

const noop = { onScore: () => {}, onMatchEnd: () => {} };

test('host places the guest paddle at the exact top y the guest sent', () => {
    const engine = new GameEngine(noop);
    applyRemoteState(engine, { paddleRight: 100 }, true, false);
    expect(engine.rightPaddle.y).toBe(100);
});

test('guest places the host paddle at the exact top y the host sent', () => {
    const engine = new GameEngine(noop);
    applyRemoteState(engine, { paddleLeft: 100 }, false, false);
    expect(engine.leftPaddle.y).toBe(100);
});

test('guest applies a host paddle at the top edge (y = 0)', () => {
    const engine = new GameEngine(noop);
    applyRemoteState(engine, { paddleLeft: 0 }, false, false);
    expect(engine.leftPaddle.y).toBe(0);
});

test('non-authoritative engine moves the ball but never scores or bounces off paddles', () => {
    let scored = false;
    const engine = new GameEngine({ onScore: () => { scored = true; }, onMatchEnd: () => {} });
    engine.authoritative = false;
    engine.ball.x = -20; // already past the left edge: authoritative engine would award a point
    engine.ball.vx = -4;
    engine.ball.vy = 0;
    engine.step(1, 0);
    expect(scored).toBe(false);
    expect(engine.scores).toEqual({ left: 0, right: 0 });
    expect(engine.ball.x).toBe(-24);
});

test('ball exposes its current speed multiplier so the host can send effective velocity', () => {
    const engine = new GameEngine(noop);
    expect(engine.ball.speed).toBe(1);
    engine.ball.increaseSpeed();
    expect(engine.ball.speed).toBeCloseTo(1.05);
});
