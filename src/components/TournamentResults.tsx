import React from 'react';
import { standings } from '../tournament';
import type { Match } from '../tournament';

interface TournamentResultsProps {
    matches: Match[]; // every round of the tournament
    onExit: () => void;
}

export const TournamentResults: React.FC<TournamentResultsProps> = ({
    matches,
    onExit
}) => {
    const leaderboard = standings(matches);
    const winner = leaderboard[0]?.name ?? '—';

    return (
        <div className="neon-panel" style={{
            textAlign: 'center',
            padding: '2.25rem',
            maxWidth: '720px',
            margin: '0 auto'
        }}>
            <h1 className="neon-heading" style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)', marginBottom: '0.75rem', color: '#e879f9', textShadow: '0 0 16px rgba(232, 121, 249, 0.55)' }}>
                🏆 Tournament Complete! 🏆
            </h1>

            <div style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(2.2rem, 6vw, 3.6rem)',
                margin: '1.25rem 0 0.35rem',
                color: '#ffd700',
                fontWeight: 900,
                textShadow: '0 0 24px rgba(255, 215, 0, 0.65)'
            }}>
                {winner}
            </div>
            <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#00f0ff', textShadow: '0 0 12px rgba(0, 240, 255, 0.6)', marginBottom: '2.25rem' }}>
                Champion!
            </p>

            <h2 className="neon-heading" style={{ fontSize: '1.35rem', marginBottom: '1rem', color: 'var(--text-primary)' }}>
                Final Standings
            </h2>

            <table className="neon-table">
                <thead>
                    <tr>
                        <th style={{ textAlign: 'left' }}>Rank</th>
                        <th style={{ textAlign: 'left' }}>Player</th>
                        <th style={{ textAlign: 'center' }}>Wins</th>
                    </tr>
                </thead>
                <tbody>
                    {leaderboard.map(({ name: player, wins }, index) => (
                        <tr
                            key={player}
                            style={{
                                backgroundColor: index === 0 ? 'rgba(255, 215, 0, 0.08)' : 'transparent'
                            }}
                        >
                            <td>
                                {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}`}
                            </td>
                            <td style={{
                                fontWeight: index === 0 ? 'bold' : 'normal',
                                color: index === 0 ? '#ffd700' : 'inherit'
                            }}>
                                {player}
                            </td>
                            <td style={{ textAlign: 'center', fontFamily: 'var(--font-display)', color: '#67e8f9' }}>
                                {wins}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <button
                onClick={onExit}
                className="neon-btn neon-btn-cyan"
                style={{ marginTop: '2.5rem', padding: '0.95rem 2.2rem', fontSize: '1rem' }}
            >
                Return to Home Page
            </button>
        </div>
    );
};
