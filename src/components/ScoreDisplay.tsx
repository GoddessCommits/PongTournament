import React from 'react';

interface ScoreDisplayProps {
    leftScore: number;
    rightScore: number;
    player1Name?: string;
    player2Name?: string;
}

export const ScoreDisplay: React.FC<ScoreDisplayProps> = ({
    leftScore,
    rightScore,
    player1Name = "Player 1",
    player2Name = "Player 2"
}) => {
    return (
        <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '1.1rem 1.75rem',
            pointerEvents: 'none',
            zIndex: 2
        }}>
            {/* Top-center score & match status */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '1.25rem',
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(2.2rem, 5vw, 3.6rem)',
                    fontWeight: 900,
                    lineHeight: 1
                }}>
                    <span style={{
                        color: '#e879f9',
                        textShadow: '0 0 14px rgba(232, 121, 249, 0.85), 0 0 28px rgba(217, 70, 239, 0.45)'
                    }}>
                        {leftScore}
                    </span>
                    <div style={{
                        width: 2,
                        height: '2.5rem',
                        background: 'linear-gradient(180deg, rgba(0, 240, 255, 0.7), rgba(232, 121, 249, 0.7))',
                        boxShadow: '0 0 8px rgba(168, 85, 247, 0.6)'
                    }} />
                    <span style={{
                        color: '#00f0ff',
                        textShadow: '0 0 14px rgba(0, 240, 255, 0.85), 0 0 28px rgba(0, 240, 255, 0.45)'
                    }}>
                        {rightScore}
                    </span>
                </div>
                <div style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '0.68rem',
                    letterSpacing: '0.2em',
                    textTransform: 'uppercase',
                    color: 'rgba(138, 160, 199, 0.8)'
                }}>
                    Match Status: <strong style={{ color: '#00f0ff' }}>In Progress</strong>
                </div>
            </div>

            {/* Bottom corner player nameplates (DOM order preserved for selectors) */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '1rem'
            }}>
                <div style={{ textAlign: 'left' }}>
                    <span style={{
                        display: 'block',
                        fontFamily: 'var(--font-display)',
                        fontSize: 'clamp(0.85rem, 2vw, 1.05rem)',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        color: '#f0abfc',
                        textShadow: '0 0 10px rgba(232, 121, 249, 0.7)'
                    }}>
                        {player1Name}
                    </span>
                </div>
                <div style={{ textAlign: 'right' }}>
                    <span style={{
                        display: 'block',
                        fontFamily: 'var(--font-display)',
                        fontSize: 'clamp(0.85rem, 2vw, 1.05rem)',
                        fontWeight: 700,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        color: '#67e8f9',
                        textShadow: '0 0 10px rgba(0, 240, 255, 0.7)'
                    }}>
                        {player2Name}
                    </span>
                </div>
            </div>
        </div>
    );
};
