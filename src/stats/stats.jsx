import React from 'react';
import './stats.css';

function formatTime(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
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
        <div className="col-12 col-lg-6 content-panel">
          <h2>Websocket Placeholder(s):</h2>
          <p>Leaderboard (Time)</p>
          <p>Leaderboard (Moves)</p>
          <p>Chart (Time)</p>
          <p>Chart (Moves)</p>
        </div>

        <section className="col-12 col-lg-6 content-panel" aria-labelledby="personal-stats-heading">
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
