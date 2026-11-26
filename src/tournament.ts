export const AI_NAME = 'AI Bot';

export interface Match {
    id: string;
    p1: string;
    p2: string;
    winner?: string;
}

export function opponentOf(match: Match, me: string): string {
    return match.p1 === me ? match.p2 : match.p1;
}

// Who wins by forfeit, or null while the match should keep going.
export function forfeitWinner(match: Match, me: string, presentNames: string[]): string | null {
    const opponent = opponentOf(match, me);
    if (opponent === AI_NAME || presentNames.includes(opponent)) return null;
    return me;
}

// Anything that the AI check (`includes('AI Bot')`) would match is not a valid human name.
export function isReservedName(name: string): boolean {
    return name.toLowerCase().includes(AI_NAME.toLowerCase());
}

export function secondsUntil(startAt: number, now: number): number {
    return Math.max(0, Math.ceil((startAt - now) / 1000));
}

// Wins per human player over every match given, most wins first, then by name so the order is stable.
export function standings(matches: Match[]): { name: string; wins: number }[] {
    const wins = new Map<string, number>();
    for (const m of matches) {
        for (const p of [m.p1, m.p2]) if (p !== AI_NAME && !wins.has(p)) wins.set(p, 0);
        if (m.winner && m.winner !== AI_NAME) wins.set(m.winner, (wins.get(m.winner) ?? 0) + 1);
    }
    return [...wins].map(([name, w]) => ({ name, wins: w }))
        .sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
}

// Round-robin needs N-1 rounds for an even field; an odd field gets the AI added, so N rounds.
export function totalRounds(playerCount: number): number {
    return playerCount % 2 === 0 ? playerCount - 1 : playerCount;
}

// One round of the circle method: everyone meets everyone exactly once over totalRounds().
export function generateRoundMatches(playerNames: string[], roundNumber: number): Match[] {
    const players = [...playerNames];
    if (players.length % 2 !== 0) players.push(AI_NAME);

    const n = players.length;
    const pivot = players[0];
    const others = players.slice(1);
    const m = others.length;
    const rotated = others.map((_, i) => others[(i + roundNumber) % m]);

    const matches: Match[] = [];
    // The human is always p1: p1 hosts the match, and the AI runs on the host's engine.
    const addMatch = (id: string, p1: string, p2: string) =>
        matches.push(p1 === AI_NAME ? { id, p1: p2, p2: p1 } : { id, p1, p2 });

    addMatch(`r${roundNumber}_m0`, pivot, rotated[m - 1]);
    for (let i = 0; i < n / 2 - 1; i++) {
        addMatch(`r${roundNumber}_m${i + 1}`, rotated[i], rotated[m - 2 - i]);
    }
    return matches;
}
