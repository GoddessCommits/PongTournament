import React, { useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { ref, onValue, update, set, push, get, runTransaction, onDisconnect, goOffline, goOnline } from 'firebase/database';
import { OnlineManager } from './OnlineManager';
import { PlayerSide } from '../engine/types';
import { SpectatorView } from './SpectatorView';
import { TournamentResults } from './TournamentResults';
import { MatchCompletionScreen } from './MatchCompletionScreen';
import { AI_NAME, forfeitWinner } from '../tournament';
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
        const updates: any = {};
        updates[`bracket/${matchIndex}/winner`] = winnerName;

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
                    status: 'COMPLETE'
                });
            }
        }
    }, [bracket, isHost, roundComplete, status, lobbyId, currentRound, totalRounds]);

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
            winnerUnsub();
            playersUnsub();
            roundUnsub();
            totalRoundsUnsub();
            playerNamesUnsub();
            roundCompleteUnsub();
        };
    }, [lobbyId]);

    // Reset completed matches when round changes
    useEffect(() => {
        setCompletedMatchIds(new Set());
    }, [currentRound]);

    // Register Player in Lobby
    useEffect(() => {
        const statusRef = ref(db, `lobbies/${lobbyId}/status`);
        if (isHost) {
            // Create the lobby only if it does not exist: a host refresh must not reset a running tournament
            runTransaction(statusRef, (current) => current ?? 'LOBBY');
        } else {
            get(ref(db, `lobbies/${lobbyId}`)).then((snap) => {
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
                }
            });
        }

        const playersRef = ref(db, `lobbies/${lobbyId}/players`);
        const newPlayerRef = push(playersRef);

        // set player info
        set(newPlayerRef, {
            name: playerName,
            joinedAt: Date.now()
        });

        // Remove on disconnect (clean up)
        onDisconnect(newPlayerRef).remove();

        return () => {
            // Also remove if component unmounts (e.g. user leaves manually)
            set(newPlayerRef, null);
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

        // Calculate total rounds needed for round-robin
        // With even players: need N-1 rounds
        // With odd players: AI Bot is added (making it even), so need N rounds
        const totalRoundsNeeded = names.length % 2 === 0 ? names.length - 1 : names.length;

        update(ref(db, `lobbies/${lobbyId}`), {
            bracket: firstRound,
            currentRound: 0,
            totalRounds: totalRoundsNeeded,
            playerNames: names,
            status: 'STARTED'
        });
    };

    // Helper function to generate one round of matches with rotating pairs
    // Uses the "Circle Method" to ensure everyone plays everyone once without duplicates
    const generateRoundMatches = (playerNames: string[], roundNumber: number): Match[] => {
        let players = [...playerNames];
        // If odd, add AI Bot to make it even for the pairing algorithm
        if (players.length % 2 !== 0) {
            players.push(AI_NAME);
        }

        const n = players.length;
        const matches: Match[] = [];
        const pivot = players[0];
        const others = players.slice(1);
        const m = others.length;

        // Rotate the 'others' part based on round number
        const rotated = [];
        for (let i = 0; i < m; i++) {
            rotated.push(others[(i + roundNumber) % m]);
        }

        // Helper to safely add match with Human as P1
        const addMatch = (id: string, p1: string, p2: string) => {
            if (p1 === AI_NAME) {
                matches.push({ id, p1: p2, p2: p1 }); // Swap: Human becomes P1
            } else {
                matches.push({ id, p1, p2 });
            }
        };

        // Pair pivot with the last element of the rotated list
        addMatch(`r${roundNumber}_m0`, pivot, rotated[m - 1]);

        // Pair the rest: rotated[0] vs rotated[m-2], rotated[1] vs rotated[m-3], etc.
        for (let i = 0; i < (n / 2) - 1; i++) {
            addMatch(`r${roundNumber}_m${i + 1}`, rotated[i], rotated[m - 2 - i]);
        }

        return matches;
    };

    const handleStartNextRound = () => {
        if (!isHost) return;

        // Generate next round
        const nextRound = generateRoundMatches(playerNames, currentRound + 1);
        update(ref(db, `lobbies/${lobbyId}`), {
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
            <div style={{ textAlign: 'center', marginTop: '4rem' }}>
                <h2>Lobby Code: <span style={{ fontFamily: 'monospace', color: '#646cff' }}>{lobbyId}</span></h2>
                <div style={{ margin: '2rem auto', maxWidth: 400, background: '#222', padding: '1rem', borderRadius: 8 }}>
                    <h3>Connected Players ({players.length})</h3>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {players.map(p => (
                            <li key={p.id} style={{ padding: '0.5rem', borderBottom: '1px solid #333' }}>
                                {p.name}
                            </li>
                        ))}
                    </ul>
                </div>
                {isHost ? (
                    <button
                        onClick={handleStartTournament}
                        style={{ fontSize: '1.2rem', padding: '1rem 2rem', background: '#28a745' }}
                    >
                        Start Tournament
                    </button>
                ) : (
                    <p>Waiting for host to start...</p>
                )}
                <div style={{ marginTop: '2rem' }}>
                    {isHost && (
                        <button
                            onClick={() => {
                                if (confirm('Are you sure? This will wipe all data.')) {
                                    set(ref(db, `lobbies/${lobbyId}`), null);
                                }
                            }}
                            style={{ background: '#dc3545', marginRight: '1rem' }}
                        >
                            Reset Lobby
                        </button>
                    )}
                    <button onClick={onExit} style={{ background: '#555' }}>Leave</button>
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
                bracket={bracket}
                onExit={onExit}
            />
        );
    }

    if (bracket.length === 0) {
        return <div style={{ textAlign: 'center', marginTop: '2rem' }}>Initializing Bracket...</div>;
    }

    // Show "Round Complete" screen if waiting for next round
    if (roundComplete) {
        return (
            <div style={{ textAlign: 'center', marginTop: '4rem' }}>
                <h1 style={{ fontSize: '3rem', color: '#ffd700' }}>
                    🎉 Round {currentRound + 1} Complete! 🎉
                </h1>
                <p style={{ fontSize: '1.5rem', margin: '2rem 0', color: '#888' }}>
                    All matches finished!
                </p>
                {isHost ? (
                    <button
                        onClick={handleStartNextRound}
                        style={{
                            fontSize: '1.5rem',
                            padding: '1rem 2rem',
                            background: '#28a745',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer'
                        }}
                    >
                        Start Round {currentRound + 2}
                    </button>
                ) : (
                    <p style={{ fontSize: '1.2rem', color: '#646cff' }}>
                        Waiting for host to start next round...
                    </p>
                )}
                <div style={{ marginTop: '2rem' }}>
                    <button
                        onClick={() => {
                            goOffline(db);
                            setTimeout(() => goOnline(db), 100);
                        }}
                        style={{ fontSize: '0.9rem', padding: '0.5rem 1rem', background: '#555', marginRight: '1rem' }}
                    >
                        ⟳ Reconnect
                    </button>
                    <button onClick={onExit} style={{ background: '#333' }}>Leave</button>
                </div>
            </div>
        );
    }



    if (status === 'COMPLETE') {
        return (
            <TournamentResults
                bracket={bracket}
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
                <div style={{ textAlign: 'center', marginTop: '4rem' }}>
                    <h2>Round Finished!</h2>
                    <p style={{ color: '#888' }}>Waiting for host...</p>
                    <div style={{ marginTop: '2rem' }}>
                        <button
                            onClick={() => {
                                goOffline(db);
                                setTimeout(() => goOnline(db), 100);
                            }}
                            style={{ fontSize: '0.9rem', padding: '0.5rem 1rem', background: '#555', marginRight: '1rem' }}
                        >
                            ⟳ Reconnect
                        </button>
                        <button onClick={onExit} style={{ background: '#333' }}>Leave</button>
                    </div>
                </div>
            );
        }

        // Player finished their matches but tournament not done - spectate
        // Filter out matches the player just completed locally
        const ongoingMatch = bracket.find(m => !m.winner && !completedMatchIds.has(m.id));
        if (ongoingMatch) {
            return (
                <div style={{ textAlign: 'center', marginTop: '2rem' }}>
                    <h2>Your Matches Complete!</h2>
                    <p style={{ color: '#888', margin: '2rem 0' }}>
                        Waiting for other matches to finish...
                    </p>
                    <h3>Ongoing Match</h3>
                    <div style={{ fontSize: '1.5rem', margin: '1rem 0', color: '#646cff' }}>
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

        return <div style={{ textAlign: 'center', marginTop: '2rem' }}>Waiting...</div>;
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
