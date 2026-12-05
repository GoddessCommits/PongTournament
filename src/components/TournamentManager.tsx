import { useState } from 'react';
import { Lobby } from './Lobby';
import { OnlineTournamentController } from './OnlineTournamentController';
import { GameScreen } from './GameScreen';
import { PlayerSide } from '../engine/types';

interface Match {
    p1: string;
    p2: string;
    winner?: string;
}

export const TournamentManager = () => {
    const [phase, setPhase] = useState<'LOBBY' | 'BRACKET' | 'GAME' | 'WINNER' | 'ONLINE_GAME'>('LOBBY');
    const [, setPlayers] = useState<string[]>([]);
    const [matches, setMatches] = useState<Match[]>([]);
    const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
    const [tournamentWinner, setTournamentWinner] = useState<string | null>(null);

    const [onlineConfig, setOnlineConfig] = useState<{
        lobbyId: string;
        isHost: boolean;
        playerName: string;
    } | null>(null);

    const startTournament = (playerNames: string[]) => {
        const currentPlayers = [...playerNames];

        // Fill with AI if odd
        if (currentPlayers.length % 2 !== 0) {
            currentPlayers.push('AI Bot');
        }

        // Create first round matches
        const newMatches: Match[] = [];
        for (let i = 0; i < currentPlayers.length; i += 2) {
            newMatches.push({ p1: currentPlayers[i], p2: currentPlayers[i + 1] });
        }

        setPlayers(currentPlayers);
        setMatches(newMatches);
        setCurrentMatchIndex(0);
        setPhase('BRACKET');
    };

    const startOnlineGame = (lobbyId: string, playerName: string, isHost: boolean) => {
        setOnlineConfig({
            lobbyId,
            isHost,
            playerName
        });
        setPhase('ONLINE_GAME');
    };

    const startNextMatch = () => {
        setPhase('GAME');
    };

    const handleMatchEnd = (winnerSide: PlayerSide) => {
        const currentMatch = matches[currentMatchIndex];
        const winnerName = winnerSide === PlayerSide.LEFT ? currentMatch.p1 : currentMatch.p2;

        const updatedMatches = [...matches];
        updatedMatches[currentMatchIndex].winner = winnerName;
        setMatches(updatedMatches);

        setPhase('BRACKET'); // Go back to bracket to show progress or start next match logic
    };

    const advanceRound = () => {
        // Check if current round is finished
        if (matches.every(m => m.winner)) {
            const winners = matches.map(m => m.winner!);
            if (winners.length === 1) {
                setTournamentWinner(winners[0]);
                setPhase('WINNER');
                return;
            }

            // Create next round
            const nextRoundMatches: Match[] = [];
            for (let i = 0; i < winners.length; i += 2) {
                if (i + 1 < winners.length) {
                    nextRoundMatches.push({ p1: winners[i], p2: winners[i + 1] });
                } else {
                    nextRoundMatches.push({ p1: winners[i], p2: "AI Bot (Filler)" });
                }
            }
            setMatches(nextRoundMatches);
            setCurrentMatchIndex(0);
        } else {
            // Next match in current round
            setCurrentMatchIndex(prev => prev + 1);
        }
    };

    if (phase === 'LOBBY') {
        return <Lobby onStartTournament={startTournament} onStartOnlineGame={startOnlineGame} />;
    }

    if (phase === 'WINNER') {
        return (
            <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 600, margin: '0 auto' }}>
                <h1 className="neon-heading" style={{ color: '#ffd700', textShadow: '0 0 18px rgba(255, 215, 0, 0.6)' }}>🏆 TOURNAMENT WINNER 🏆</h1>
                <h2 className="neon-heading" style={{ fontSize: 'clamp(2.2rem, 6vw, 3.6rem)', color: '#00f0ff', textShadow: '0 0 22px rgba(0, 240, 255, 0.7)', margin: '1.5rem 0' }}>{tournamentWinner}</h2>
                <button className="neon-btn neon-btn-cyan" onClick={() => setPhase('LOBBY')}>New Tournament</button>
            </div>
        );
    }

    if (phase === 'BRACKET') {
        const currentMatch = matches[currentMatchIndex];
        if (!currentMatch) {
            return (
                <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 600, margin: '0 auto' }}>
                    <h2 className="neon-heading" style={{ color: '#00f0ff' }}>Round Complete!</h2>
                    <button className="neon-btn neon-btn-green" onClick={advanceRound}>Start Next Round</button>
                </div>
            );
        }

        if (currentMatch.winner) {
            return (
                <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 600, margin: '0 auto' }}>
                    <h2 className="neon-heading" style={{ color: '#e879f9' }}>Match Complete!</h2>
                    <h3 style={{ fontSize: '1.6rem', color: '#67e8f9', margin: '1rem 0 1.5rem' }}>Winner: {currentMatch.winner}</h3>
                    <button className="neon-btn neon-btn-cyan" onClick={advanceRound}>Continue</button>
                </div>
            );
        }

        return (
            <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 620, margin: '0 auto' }}>
                <h2 className="neon-heading" style={{ color: 'var(--text-muted)', fontSize: '1rem' }}>Next Match</h2>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.4rem, 4vw, 2rem)', margin: '1.75rem 0', fontWeight: 700 }}>
                    <span style={{ color: '#f0abfc', textShadow: '0 0 12px rgba(232, 121, 249, 0.6)' }}>{currentMatch.p1}</span>
                    <span style={{ fontSize: '0.95rem', color: 'var(--text-muted)', margin: '0 1rem' }}>VS</span>
                    <span style={{ color: '#67e8f9', textShadow: '0 0 12px rgba(0, 240, 255, 0.6)' }}>{currentMatch.p2}</span>
                </div>
                <button
                    onClick={startNextMatch}
                    className="neon-btn neon-btn-green"
                    style={{ fontSize: '1.15rem', padding: '0.95rem 2.75rem' }}
                >
                    FIGHT!
                </button>
            </div>
        );
    }

    if (phase === 'GAME') {
        const currentMatch = matches[currentMatchIndex];
        const isAi = currentMatch.p2.includes('AI') || currentMatch.p2.includes('Bot');

        return (
            <div>
                <div style={{
                    textAlign: 'center',
                    marginBottom: '1rem',
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.95rem',
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)'
                }}>
                    <span style={{ color: '#f0abfc' }}>{currentMatch.p1}</span> vs <span style={{ color: '#67e8f9' }}>{currentMatch.p2}</span>
                </div>
                <GameScreen
                    onMatchEnd={handleMatchEnd}
                    isAiOpponent={isAi}
                    player1Name={currentMatch.p1}
                    player2Name={currentMatch.p2}
                />
            </div>
        );
    }

    if (phase === 'ONLINE_GAME' && onlineConfig) {
        return (
            <OnlineTournamentController
                lobbyId={onlineConfig.lobbyId}
                isHost={onlineConfig.isHost}
                playerName={onlineConfig.playerName}
                onExit={() => setPhase('LOBBY')}
            />
        );
    }

    return null;
};
