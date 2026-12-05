import React, { useState } from 'react';
import { isReservedName } from '../tournament';

interface LobbyProps {
    onStartTournament: (players: string[]) => void;
    onStartOnlineGame: (lobbyId: string, playerName: string, isHost: boolean) => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onStartTournament, onStartOnlineGame }) => {
    const [players, setPlayers] = useState<string[]>([]);
    const [newPlayerName, setNewPlayerName] = useState('');
    const [mode, setMode] = useState<'LOCAL' | 'ONLINE'>('LOCAL');
    const [onlineName, setOnlineName] = useState('');
    const [lobbyCode, setLobbyCode] = useState('');

    const addPlayer = () => {
        if (newPlayerName.trim()) {
            setPlayers([...players, newPlayerName.trim()]);
            setNewPlayerName('');
        }
    };

    const removePlayer = (index: number) => {
        setPlayers(players.filter((_, i) => i !== index));
    };

    const handleStart = () => {
        if (players.length >= 1) {
            onStartTournament(players);
        }
    };

    const nameOk = () => {
        if (!onlineName.trim()) return false;
        if (isReservedName(onlineName)) { alert('That name is reserved for the AI'); return false; }
        return true;
    };

    const handleCreateLobby = () => {
        if (!nameOk()) return;
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        // Host is true
        onStartOnlineGame(code, onlineName, true);
    };

    const handleJoinLobby = () => {
        if (!nameOk() || !lobbyCode.trim()) return;
        // Host is false
        onStartOnlineGame(lobbyCode, onlineName, false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            addPlayer();
        }
    };

    return (
        <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 640, margin: '0 auto' }}>
            <h2 className="neon-heading" style={{ color: '#e879f9', textShadow: '0 0 12px rgba(232, 121, 249, 0.5)', marginBottom: '1.5rem' }}>
                Tournament Lobby
            </h2>

            <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <button
                    onClick={() => setMode('LOCAL')}
                    className={`neon-btn ${mode === 'LOCAL' ? 'neon-btn-cyan' : ''}`}
                >
                    Local Tournament
                </button>
                <button
                    onClick={() => setMode('ONLINE')}
                    className={`neon-btn ${mode === 'ONLINE' ? 'neon-btn-magenta' : ''}`}
                >
                    Online Multiplayer
                </button>
            </div>

            {mode === 'LOCAL' ? (
                <>
                    <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem' }}>Add players (1 vs AI, or 2+ for Tournament)</p>
                    <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', margin: '1.5rem 0', flexWrap: 'wrap' }}>
                        <input
                            type="text"
                            className="neon-input"
                            value={newPlayerName}
                            onChange={(e) => setNewPlayerName(e.target.value)}
                            placeholder="Enter player name"
                            onKeyDown={handleKeyDown}
                        />
                        <button className="neon-btn neon-btn-cyan" onClick={addPlayer}>Add Player</button>
                    </div>

                    <div style={{ margin: '1.5rem 0', minHeight: '100px' }}>
                        {players.length === 0 ? (
                            <p style={{ color: 'var(--text-muted)' }}>No players added yet.</p>
                        ) : (
                            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                {players.map((p, i) => (
                                    <li key={i} className="neon-list-item">
                                        <span>{p}</span>
                                        <button
                                            onClick={() => removePlayer(i)}
                                            className="neon-btn neon-btn-danger"
                                            style={{ marginLeft: '1rem', padding: '0.25rem 0.65rem', fontSize: '0.8rem' }}
                                        >
                                            ✕
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <button
                        onClick={handleStart}
                        disabled={players.length < 1}
                        className="neon-btn neon-btn-cyan"
                        style={{ fontSize: '1.05rem', padding: '0.9rem 2.2rem' }}
                    >
                        {players.length === 1 ? 'Start vs AI' : 'Start Tournament'}
                    </button>
                </>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.75rem' }}>
                    <div>
                        <h3 className="neon-heading" style={{ fontSize: '0.95rem', color: '#67e8f9', marginBottom: '0.6rem' }}>Your Name</h3>
                        <input
                            type="text"
                            className="neon-input"
                            value={onlineName}
                            onChange={(e) => setOnlineName(e.target.value)}
                            placeholder="Enter your name"
                            style={{ textAlign: 'center' }}
                        />
                    </div>

                    <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
                        <div className="neon-subcard" style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '1rem', justifyContent: 'space-between' }}>
                            <h3 className="neon-heading" style={{ fontSize: '0.95rem', color: '#4ade80', marginBottom: 0 }}>Create Lobby</h3>
                            <button
                                onClick={handleCreateLobby}
                                disabled={!onlineName}
                                className="neon-btn neon-btn-green"
                                style={{ padding: '0.95rem' }}
                            >
                                Create New Game
                            </button>
                        </div>

                        <div className="neon-subcard" style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <h3 className="neon-heading" style={{ fontSize: '0.95rem', color: '#67e8f9', marginBottom: 0 }}>Join Lobby</h3>
                            <input
                                type="text"
                                className="neon-input"
                                placeholder="Lobby Code"
                                value={lobbyCode}
                                onChange={(e) => setLobbyCode(e.target.value.toUpperCase())}
                                style={{ textAlign: 'center', letterSpacing: '0.12em' }}
                            />
                            <button
                                onClick={handleJoinLobby}
                                disabled={!onlineName || !lobbyCode}
                                className="neon-btn neon-btn-cyan"
                                style={{ padding: '0.95rem' }}
                            >
                                Join Game
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
