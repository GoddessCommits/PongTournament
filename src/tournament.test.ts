import { expect, test } from 'vitest';
import { forfeitWinner, generateRoundMatches, isReservedName, secondsUntil, standings, totalRounds } from './tournament';

const match = { id: 'r0_m0', p1: 'Ann', p2: 'Bob' };

test('opponent missing from the lobby forfeits the match to me', () => {
    expect(forfeitWinner(match, 'Ann', ['Ann', 'Cid'])).toBe('Ann');
    expect(forfeitWinner(match, 'Bob', ['Bob'])).toBe('Bob');
});

test('no forfeit while the opponent is present or is the AI', () => {
    expect(forfeitWinner(match, 'Ann', ['Ann', 'Bob'])).toBeNull();
    expect(forfeitWinner({ id: 'x', p1: 'Ann', p2: 'AI Bot' }, 'Ann', ['Ann'])).toBeNull();
});

test('names that would be mistaken for the AI are reserved', () => {
    expect(isReservedName('AI Bot')).toBe(true);
    expect(isReservedName('  ai bot 2 ')).toBe(true);
    expect(isReservedName('Ann')).toBe(false);
});

test('countdown seconds round up and never go negative', () => {
    expect(secondsUntil(5000, 0)).toBe(5);
    expect(secondsUntil(4100, 0)).toBe(5);
    expect(secondsUntil(0, 2000)).toBe(0);
});

test('standings count wins across all rounds, most wins first, AI excluded', () => {
    const matches = [
        { id: 'r0_m0', p1: 'Ann', p2: 'Bob', winner: 'Bob' },
        { id: 'r0_m1', p1: 'Cid', p2: 'AI Bot', winner: 'AI Bot' },
        { id: 'r1_m0', p1: 'Ann', p2: 'Cid', winner: 'Cid' },
        { id: 'r1_m1', p1: 'Bob', p2: 'AI Bot', winner: 'Bob' },
        { id: 'r2_m0', p1: 'Bob', p2: 'Cid' }, // unfinished
    ];
    expect(standings(matches)).toEqual([
        { name: 'Bob', wins: 2 },
        { name: 'Cid', wins: 1 },
        { name: 'Ann', wins: 0 },
    ]);
});

test('standings of nothing is empty', () => {
    expect(standings([])).toEqual([]);
});

test.each([2, 3, 4, 5, 6])('round robin with %i players: every pair meets exactly once, AI is never p1', (n) => {
    const names = Array.from({ length: n }, (_, i) => `P${i}`);
    const rounds = totalRounds(n);
    const pairs = new Map<string, number>();
    for (let r = 0; r < rounds; r++) {
        for (const m of generateRoundMatches(names, r)) {
            expect(m.p1).not.toBe('AI Bot');
            const key = [m.p1, m.p2].sort().join('|');
            pairs.set(key, (pairs.get(key) ?? 0) + 1);
        }
    }
    const field = n % 2 ? n + 1 : n;
    expect(pairs.size).toBe(field * (field - 1) / 2);
    expect([...pairs.values()].every(c => c === 1)).toBe(true);
});
