import React, { useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { ref, onValue, update, set, push, get, runTransaction, onDisconnect, goOffline, goOnline } from 'firebase/database';
import { OnlineManager } from './OnlineManager';
import { PlayerSide } from '../engine/types';
import { SpectatorView } from './SpectatorView';
import { TournamentResults } from './TournamentResults';
import { MatchCompletionScreen } from './MatchCompletionScreen';
import { generateRoundMatches, forfeitWinner, standings, totalRounds as roundsFor } from '../tournament';
import type { Match } from '../tournament';

interface OnlineTournamentControllerProps {
    lobbyId: string;
    playerName: string;
    isHost: boolean;
    onExit: () => void;
}

export const OnlineTournamentController: React.FC<OnlineTournamentControllerProps> = ({
    lobbyId,
    playerName,
    isHost,
    onExit
}) => {
    const [bracket, setBracket] = useState<Match[]>([]);
    const [history, setHistory] = useState<Match[]>([]); // finished rounds, archived by the host
    const [tournamentWinner, setTournamentWinner] = useState<string | null>(null);
    const [matchJustCompleted, setMatchJustCompleted] = useState<{ winner: PlayerSide, p1: string, p2: string } | null>(null);
    const [currentRound, setCurrentRound] = useState(0);
    const [totalRounds, setTotalRounds] = useState(0);
    const [playerNames, setPlayerNames] = useState<string[]>([]);
    const [roundComplete, setRoundComplete] = useState(false);
    const [completedMatchIds, setCompletedMatchIds] = useState<Set<string>>(new Set());

    const [status, setStatus] = useState<'LOBBY' | 'STARTED' | 'COMPLETE'>('LOBBY');
    const [players, setPlayers] = useState<{ id: string; name: string }[]>([]);
    const onExitRef = useRef(onExit);
    useEffect(() => { onExitRef.current = onExit; }, [onExit]);

    // Any P1 (Match Authority) calls this to report result
    const handleMatchEnd = (matchId: string, winnerName: string) => {
        // 1. Update Local State (Optimistic)
        // Track locally to prevent infinite loop immediately
        setCompletedMatchIds(prev => new Set(prev).add(matchId));

        const matchIndex = bracket.findIndex(m => m.id === matchId);
        if (matchIndex === -1) return;

        const updatedBracket = [...bracket];
        updatedBracket[matchIndex] = { ...updatedBracket[matchIndex], winner: winnerName };
        setBracket(updatedBracket);

        // 2. Update Firebase (Specific Match Only)
        // This allows multiple matches to finish simultaneously without overwriting each other
        const updates: Record<string, string> = { [`bracket/${matchIndex}/winner`]: winnerName };

        // gamestate is kept: the guest reads the final score from it. dailyCleanup wipes it.
        update(ref(db, `lobbies/${lobbyId}`), updates);
    };

    // Host Logic: Monitor Bracket for Round Completion
    useEffect(() => {
        if (!isHost || bracket.length === 0) return;
        if (status === 'COMPLETE') return;

        // Check if all matches in the current round are finished
        // Note: 'bracket' in state is just the current round's matches
        const allMatchesFinished = bracket.every(m => m.winner !== undefined);

        // If all finished, but we haven't flagged it yet
        if (allMatchesFinished && !roundComplete) {
            console.log("All matches finished - Host advancing state");

            if (currentRound < totalRounds - 1) {
                update(ref(db, `lobbies/${lobbyId}`), {
                    roundComplete: true
                });
            } else {
                update(ref(db, `lobbies/${lobbyId}`), {
                    status: 'COMPLETE',
                    winner: standings([...history, ...bracket])[0]?.name ?? null
                });
            }
        }
    }, [bracket, history, isHost, roundComplete, status, lobbyId, currentRound, totalRounds]);

    useEffect(() => {


        // Listen to everything important
        // Listen for specific fields to avoid 'gamestate' noise (which updates 30fps)

        // 1. Status
        const statusUnsub = onValue(ref(db, `lobbies/${lobbyId}/status`), (snapshot) => {
            const val = snapshot.val();
            if (val) setStatus(prev => prev !== val ? val : prev);
        });

        // 2. Bracket
        const bracketUnsub = onValue(ref(db, `lobbies/${lobbyId}/bracket`), (snapshot) => {
            const val = snapshot.val();
            if (val) {
                setBracket(prev => JSON.stringify(prev) !== JSON.stringify(val) ? val : prev);
            }
        });

        // 2b. History: { r0: Match[], r1: Match[], ... }
        const historyUnsub = onValue(ref(db, `lobbies/${lobbyId}/history`), (snapshot) => {
            const val = snapshot.val() as Record<string, Match[]> | null;
            const flat = val ? Object.keys(val).sort().flatMap(k => val[k]) : [];
            setHistory(prev => JSON.stringify(prev) !== JSON.stringify(flat) ? flat : prev);
        });

        // 3. Winner
        const winnerUnsub = onValue(ref(db, `lobbies/${lobbyId}/winner`), (snapshot) => {
            const val = snapshot.val();
            if (val) setTournamentWinner(prev => prev !== val ? val : prev);
        });

        // 4. Players
        const playersUnsub = onValue(ref(db, `lobbies/${lobbyId}/players`), (snapshot) => {
            const data = snapshot.val();
            if (data) {
                // Use Firebase push keys as stable IDs to avoid dedup collisions
                // when players share the same name
                const entries = Object.entries(data) as [string, { name: string }][];
                entries.sort((a, b) => a[0].localeCompare(b[0]));
                const newPlayers = entries.map(([key, p]) => ({ id: key, name: p.name }));
                setPlayers(prev => JSON.stringify(prev) !== JSON.stringify(newPlayers) ? newPlayers : prev);
            }
        });

        // 5. Current Round
        const roundUnsub = onValue(ref(db, `lobbies/${lobbyId}/currentRound`), (snapshot) => {
            const val = snapshot.val();
            if (typeof val === 'number') setCurrentRound(val);
        });

        // 6. Total Rounds
        const totalRoundsUnsub = onValue(ref(db, `lobbies/${lobbyId}/totalRounds`), (snapshot) => {
            const val = snapshot.val();
            if (typeof val === 'number') setTotalRounds(val);
        });

        // 7. Player Names
        const playerNamesUnsub = onValue(ref(db, `lobbies/${lobbyId}/playerNames`), (snapshot) => {
            const val = snapshot.val();
            if (val) setPlayerNames(val);
        });

        // 8. Round Complete
        const roundCompleteUnsub = onValue(ref(db, `lobbies/${lobbyId}/roundComplete`), (snapshot) => {
            setRoundComplete(snapshot.val() === true);
        });

        return () => {
            statusUnsub();
            bracketUnsub();
            historyUnsub();
            winnerUnsub();
            playersUnsub();
            roundUnsub();
            totalRoundsUnsub();
            playerNamesUnsub();
            roundCompleteUnsub();
        };
    }, [lobbyId]);

    // Register Player in Lobby
    useEffect(() => {
        let cancelled = false;
        let myRef: ReturnType<typeof push> | null = null;

        const register = () => {
            if (cancelled) return;
            myRef = push(ref(db, `lobbies/${lobbyId}/players`));
            set(myRef, { name: playerName, joinedAt: Date.now() });
            onDisconnect(myRef).remove(); // gone on network loss
        };

        if (isHost) {
            // Create the lobby only if it does not exist: a host refresh must not reset a running tournament
            runTransaction(ref(db, `lobbies/${lobbyId}/status`), (current) => current ?? 'LOBBY');
            // Next tick, not now: a write issued between this component's unsubscribe and resubscribe of the
            // `players` listener (React StrictMode does that in the same tick) leaves the new listener with a
            // stale snapshot that still contains the removed entry. Deferring means the cancelled first run never writes.
            setTimeout(register, 0);
        } else {
            // Check BEFORE registering: get() would otherwise include our own pending entry and report it as taken
            get(ref(db, `lobbies/${lobbyId}`)).then((snap) => {
                if (cancelled) return;
                if (!snap.exists()) {
                    alert(`Lobby ${lobbyId} not found`);
                    onExitRef.current();
                    return;
                }
                // ponytail: names are the player identity in the bracket, so they must be unique per lobby.
                // Two people joining with the same name in the same instant can still slip through.
                const taken = Object.values<{ name: string }>(snap.val().players ?? {}).some(p => p.name === playerName);
                if (taken) {
                    alert(`The name "${playerName}" is already taken in this lobby`);
                    onExitRef.current();
                    return;
                }
                register();
            });
        }

        return () => {
            cancelled = true;
            if (myRef) set(myRef, null); // gone on leaving or unmount
        };
    }, [lobbyId, playerName, isHost]);

    // Start Tournament (Host Only)
    const handleStartTournament = () => {
        if (!isHost) return;

        const names = players.map(p => p.name);
        if (names.length < 2) {
            alert("Need at least 2 players!");
            return;
        }

        // Generate first round of rotating pairs
        const firstRound = generateRoundMatches(names, 0);

        update(ref(db, `lobbies/${lobbyId}`), {
            bracket: firstRound,
            currentRound: 0,
            totalRounds: roundsFor(names.length),
            playerNames: names,
            status: 'STARTED'
        });
    };

    const handleStartNextRound = () => {
        if (!isHost) return;

        // Generate next round
        const nextRound = generateRoundMatches(playerNames, currentRound + 1);
        update(ref(db, `lobbies/${lobbyId}`), {
            [`history/r${currentRound}`]: bracket,
            bracket: nextRound,
            currentRound: currentRound + 1,
            roundComplete: false
        });
    };



    // Find the player's current match (first uncompleted match they're in)
    const myMatch = bracket.find(m =>
        !m.winner && !completedMatchIds.has(m.id) && (m.p1 === playerName || m.p2 === playerName)
    );

    // Forfeit: opponent gone from the lobby for 10s -> I win and write the result myself
    useEffect(() => {
        if (!myMatch || status !== 'STARTED') return;
        if (!forfeitWinner(myMatch, playerName, players.map(p => p.name))) return;
        const match = myMatch;
        const timer = setTimeout(() => {
            setMatchJustCompleted({ winner: match.p1 === playerName ? PlayerSide.LEFT : PlayerSide.RIGHT, p1: match.p1, p2: match.p2 });
            handleMatchEnd(match.id, playerName);
        }, 10000);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myMatch?.id, players, playerName, status]);

    if (status === 'LOBBY') {
        return (
            <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 560, margin: '2rem auto 0' }}>
                <h2 className="neon-heading" style={{ fontSize: '1.35rem', color: 'var(--text-primary)' }}>
                    Lobby Code:{' '}
                    <span style={{
                        fontFamily: 'var(--font-display)',
                        color: '#00f0ff',
                        letterSpacing: '0.14em',
                        textShadow: '0 0 14px rgba(0, 240, 255, 0.7)'
                    }}>
                        {lobbyId}
                    </span>
                </h2>
                <div className="neon-subcard" style={{ margin: '1.75rem auto', maxWidth: 420 }}>
                    <h3 className="neon-heading" style={{ fontSize: '0.95rem', color: '#e879f9', marginBottom: '1rem' }}>
                        Connected Players ({players.length})
                    </h3>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                        {players.map(p => (
                            <li key={p.id} className="neon-list-item" style={{ justifyContent: 'center' }}>
                                {p.name}
                            </li>
                        ))}
                    </ul>
                </div>
                {isHost ? (
                    <button
                        onClick={handleStartTournament}
                        className="neon-btn neon-btn-green"
                        style={{ fontSize: '1.05rem', padding: '0.95rem 2.2rem' }}
                    >
                        Start Tournament
                    </button>
                ) : (
                    <p style={{ color: '#67e8f9', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                        Waiting for host to start...
                    </p>
                )}
                <div style={{ marginTop: '1.75rem', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
                    {isHost && (
                        <button
                            onClick={() => {
                                if (confirm('Are you sure? This will wipe all data.')) {
                                    set(ref(db, `lobbies/${lobbyId}`), null);
                                }
                            }}
                            className="neon-btn neon-btn-danger"
                        >
                            Reset Lobby
                        </button>
                    )}
                    <button onClick={onExit} className="neon-btn">Leave</button>
                </div>
            </div>
        );
    }



    // Shown before the next-match lookup: once my match has a winner it is no longer 'my match'
    if (matchJustCompleted) {
        return (
            <MatchCompletionScreen
                winner={matchJustCompleted.winner}
                player1Name={matchJustCompleted.p1}
                player2Name={matchJustCompleted.p2}
                onContinue={() => {
                    setMatchJustCompleted(null);
                    // After countdown, component will re-render and find next match or spectate
                }}
            />
        );
    }

    if (tournamentWinner) {
        return (
            <TournamentResults
                matches={[...history, ...bracket]}
                onExit={onExit}
            />
        );
    }

    if (bracket.length === 0) {
        return <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 500, margin: '2rem auto', color: '#67e8f9' }}>Initializing Bracket...</div>;
    }

    // Show "Round Complete" screen if waiting for next round
    if (roundComplete) {
        return (
            <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 620, margin: '2rem auto 0' }}>
                <h1 className="neon-heading" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', color: '#ffd700', textShadow: '0 0 18px rgba(255, 215, 0, 0.5)' }}>
                    🎉 Round {currentRound + 1} Complete! 🎉
                </h1>
                <p style={{ fontSize: '1.25rem', margin: '1.5rem 0', color: 'var(--text-muted)' }}>
                    All matches finished!
                </p>
                {isHost ? (
                    <button
                        onClick={handleStartNextRound}
                        className="neon-btn neon-btn-green"
                        style={{ fontSize: '1.1rem', padding: '0.95rem 2.2rem' }}
                    >
                        Start Round {currentRound + 2}
                    </button>
                ) : (
                    <p style={{ fontSize: '1.1rem', color: '#67e8f9', letterSpacing: '0.06em' }}>
                        Waiting for host to start next round...
                    </p>
                )}
                <div style={{ marginTop: '1.75rem', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
                    <button
                        onClick={() => {
                            goOffline(db);
                            setTimeout(() => goOnline(db), 100);
                        }}
                        className="neon-btn neon-btn-cyan"
                        style={{ fontSize: '0.85rem', padding: '0.55rem 1rem' }}
                    >
                        ⟳ Reconnect
                    </button>
                    <button onClick={onExit} className="neon-btn">Leave</button>
                </div>
            </div>
        );
    }



    if (status === 'COMPLETE') {
        return (
            <TournamentResults
                matches={[...history, ...bracket]}
                onExit={onExit}
            />
        );
    }

    if (!myMatch) {
        // Player has no more matches - check if tournament is complete
        // Check if all matches in the current *bracket* are done
        const allMatchesComplete = bracket.every(m => m.winner !== undefined);

        if (allMatchesComplete) {
            // Even if last round, wait for Host to flag 'COMPLETE' status
            // This prevents premature or stuck screens if sync is lagging
            return (
                <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 560, margin: '2rem auto 0' }}>
                    <h2 className="neon-heading" style={{ color: '#00f0ff' }}>Round Finished!</h2>
                    <p style={{ color: 'var(--text-muted)' }}>Waiting for host...</p>
                    <div style={{ marginTop: '1.75rem', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
                        <button
                            onClick={() => {
                                goOffline(db);
                                setTimeout(() => goOnline(db), 100);
                            }}
                            className="neon-btn neon-btn-cyan"
                            style={{ fontSize: '0.85rem', padding: '0.55rem 1rem' }}
                        >
                            ⟳ Reconnect
                        </button>
                        <button onClick={onExit} className="neon-btn">Leave</button>
                    </div>
                </div>
            );
        }

        // Player finished their matches but tournament not done - spectate
        // Filter out matches the player just completed locally
        const ongoingMatch = bracket.find(m => !m.winner && !completedMatchIds.has(m.id));
        if (ongoingMatch) {
            return (
                <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                    <h2 className="neon-heading" style={{ color: '#e879f9', marginBottom: '0.35rem' }}>Your Matches Complete!</h2>
                    <p style={{ color: 'var(--text-muted)', margin: '0.5rem 0 1.25rem' }}>
                        Waiting for other matches to finish...
                    </p>
                    <h3 className="neon-heading" style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>Ongoing Match</h3>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', margin: '0.5rem 0 1.25rem', color: '#00f0ff', textShadow: '0 0 12px rgba(0, 240, 255, 0.5)' }}>
                        {ongoingMatch.p1} vs {ongoingMatch.p2}
                    </div>
                    <SpectatorView
                        lobbyId={lobbyId}
                        matchId={ongoingMatch.id}
                        player1Name={ongoingMatch.p1}
                        player2Name={ongoingMatch.p2}
                    />
                </div>
            );
        }

        return <div className="neon-panel" style={{ textAlign: 'center', maxWidth: 460, margin: '2rem auto', color: '#67e8f9' }}>Waiting...</div>;
    }

    const isP1 = myMatch.p1 === playerName;

    // Safety check: don't render if match already has a winner
    if (myMatch.winner) {
        return <div style={{ textAlign: 'center', marginTop: '2rem' }}>Match complete, waiting for round...</div>;
    }

    // Active Player - render their match
    return (
        <OnlineManager
            lobbyId={lobbyId}
            matchId={myMatch.id}
            // If I am P1 -> LEFT host. If P2 -> RIGHT guest.
            playerSide={isP1 ? PlayerSide.LEFT : PlayerSide.RIGHT}
            playerName={playerName}
            // Determine opponent name
            opponentName={isP1 ? myMatch.p2 : myMatch.p1}
            // Game End handled by OnlineManager internal UI flow usually,
            // but we also need onMatchComplete
            onGameEnd={() => { /* Do nothing, wait for bracket update */ }}

            // Only P1 (Authority) writes result
            onMatchComplete={(winnerSide: PlayerSide) => {
                // IMPORTANT: Both players track this locally to stop the rendering loop immediately
                setCompletedMatchIds(prev => new Set(prev).add(myMatch.id));

                // Show completion screen locally for visual feedback
                setMatchJustCompleted({
                    winner: winnerSide,
                    p1: myMatch.p1,
                    p2: myMatch.p2
                });

                const wName = winnerSide === PlayerSide.LEFT ? myMatch.p1 : myMatch.p2;
                if (isP1) {
                    handleMatchEnd(myMatch.id, wName);
                }
            }}
        />
    );
};
