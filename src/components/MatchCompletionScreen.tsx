import React, { useEffect, useState } from 'react';
import { PlayerSide } from '../engine/types';

interface MatchCompletionScreenProps {
    winner: PlayerSide;
    player1Name: string;
    player2Name: string;
    onContinue: () => void;
}

export const MatchCompletionScreen: React.FC<MatchCompletionScreenProps> = ({
    winner,
    player1Name,
    player2Name,
    onContinue
}) => {
    const [countdown, setCountdown] = useState(5);

    useEffect(() => {
        const interval = setInterval(() => {
            setCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(interval);
                    onContinue();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [onContinue]);

    const winnerName = winner === PlayerSide.LEFT ? player1Name : player2Name;

    return (
        <div className="neon-overlay" style={{
            position: 'fixed',
            flexDirection: 'column',
            zIndex: 1000,
            padding: '1.5rem'
        }}>
            <h1 className="neon-heading" style={{
                fontSize: 'clamp(2rem, 6vw, 3.6rem)',
                color: '#ffd700',
                marginBottom: '1.5rem',
                textShadow: '0 0 24px rgba(255, 215, 0, 0.75), 0 0 48px rgba(232, 121, 249, 0.4)'
            }}>
                🏆 {winnerName} Wins! 🏆
            </h1>

            <div className="neon-countdown" style={{ marginTop: '1rem' }}>
                {countdown}
            </div>

            <p style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#67e8f9',
                marginTop: '1.25rem'
            }}>
                Next match starting...
            </p>
        </div>
    );
};
