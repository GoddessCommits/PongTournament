import { expect, test } from 'vitest';
import { forfeitWinner, isReservedName, secondsUntil } from './tournament';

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
