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
