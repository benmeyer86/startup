import React from 'react';
import './stats.css';

function formatTime(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function Leaderboard({ metric, user }) {
  const [leaderboard, setLeaderboard] = React.useState(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/leaderboard`);
    let active = true;
    let receivedLeaderboard = false;

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ type: 'getLeaderboard', metric }));
    });
    socket.addEventListener('message', (event) => {
      if (!active) return;
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'error') {
          setError(message.message || 'Could not load the leaderboard.');
        } else if (message.type === 'leaderboard' && message.metric === metric) {
          receivedLeaderboard = true;
          setLeaderboard(message);
          setError('');
        }
      } catch {
        setError('Received an invalid leaderboard response.');
      }
    });
    socket.addEventListener('error', () => {
      if (active) setError('Could not connect to the leaderboard.');
    });
    socket.addEventListener('close', () => {
      if (active && !receivedLeaderboard) {
        setError('The leaderboard connection closed.');
      }
    });

    return () => {
      active = false;
      socket.close();
    };
  }, [metric, user]);

  const isMoves = metric === 'moves';
  const title = isMoves ? 'Fewest moves leaderboard' : 'Fastest time leaderboard';
  const scoreHeading = isMoves ? 'Moves' : 'Time';

  return (
    <section className="col-12 col-md-6 content-panel" aria-label={title}>
      <h2>{title}</h2>
      {error && <p role="alert">{error}</p>}
      {!error && !leaderboard && <p role="status">Loading leaderboard...</p>}
      {leaderboard && (
        <div className="table-responsive">
          <table className="table table-sm">
            <thead>
              <tr>
                <th scope="col">Place</th>
                <th scope="col">Player</th>
                <th scope="col">{scoreHeading}</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }, (_, index) => {
                const entry = leaderboard.entries[index];
                return (
                  <tr key={`leader-${index}`}>
                    <td>{entry ? entry.rank : index + 1}</td>
                    <td>{entry?.username ?? '—'}</td>
                    <td>
                      {entry
                        ? (isMoves ? entry.score : formatTime(entry.score))
                        : '—'}
                    </td>
                  </tr>
                );
              })}
              <tr className="leaderboard-separator" aria-label="Your placement">
                <td colSpan="3">···</td>
              </tr>
              {leaderboard.userEntry && (
                <tr>
                  <td>{leaderboard.userEntry.rank}</td>
                  <td>{leaderboard.userEntry.username}</td>
                  <td>
                    {isMoves
                      ? leaderboard.userEntry.score
                      : formatTime(leaderboard.userEntry.score)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {!user && <p>Log in to see your placement when you have a score.</p>}
      {user && leaderboard && !leaderboard.userEntry
        && !leaderboard.entries.some((entry) => entry.username === user)
        && <p>Complete today&apos;s deal to join the leaderboard.</p>}
    </section>
  );
}

export function Stats({ user }) {
  const [stats, setStats] = React.useState(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (!user) {
      setStats(null);
      setError('');
      return undefined;
    }

    const controller = new AbortController();
    async function loadStats() {
      try {
        const response = await fetch('/api/stats/me', {
          signal: controller.signal,
          credentials: 'same-origin',
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.msg || `Could not load statistics (${response.status}).`);
        }

        setStats(result);
        setError('');
      } catch (loadError) {
        if (!(loadError instanceof Error) || loadError.name !== 'AbortError') {
          setError(loadError instanceof Error ? loadError.message : 'Could not load statistics.');
        }
      }
    }

    loadStats();
    return () => controller.abort();
  }, [user]);

  return (
    <main className="container">
      <h1>Statistics</h1>
      <div className="row g-4 content-grid">
        <div className="col-12">
          <h2>Today&apos;s Leaderboards</h2>
          <div className="row g-4">
            <Leaderboard metric="moves" user={user} />
            <Leaderboard metric="time" user={user} />
          </div>
        </div>

        <section className="col-12 content-panel" aria-labelledby="personal-stats-heading">
          <h2 id="personal-stats-heading">Game History</h2>
          {!user && <p>Log in to view your game statistics.</p>}
          {user && error && <p role="alert">{error}</p>}
          {user && !error && !stats && <p role="status">Loading your statistics...</p>}
          {user && stats && (
            <>
              <p>Best time: {formatTime(stats.bestTime)}</p>
              <p>Fewest moves: {stats.fewestMoves ?? '—'}</p>
              <h3 className="fs-6">Most recent 5 games:</h3>
              {stats.recentGames.length === 0
                ? <p>No games recorded yet.</p>
                : (
                  <div className="table-responsive">
                    <table className="table table-sm">
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Result</th>
                          <th scope="col">Moves</th>
                          <th scope="col">Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recentGames.map((game) => (
                          <tr key={`${game.date}-${game.completedAt}`}>
                            <td>{game.date}</td>
                            <td>{game.success ? 'Success' : 'Not completed'}</td>
                            <td>{game.fewestMoves?.moves ?? '—'}</td>
                            <td>{game.fastestTime ? formatTime(game.fastestTime.time) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
