import React from 'react';
import './login.css';
import { useNavigate } from 'react-router-dom';

export function Login({ user, setUser }) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [quote, setQuote] = React.useState(null);
  const [quoteError, setQuoteError] = React.useState('');
  const [quoteAttempt, setQuoteAttempt] = React.useState(0);
  const navigate = useNavigate();

  React.useEffect(() => {
    const controller = new AbortController();

    async function loadQuote() {
      setQuoteError('');
      try {
        const response = await fetch('https://zenquotes.io/api/random', {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Could not load a quote (${response.status}).`);
        }

        const result = await response.json();
        if (!Array.isArray(result) || typeof result[0]?.q !== 'string'
          || typeof result[0]?.a !== 'string') {
          throw new Error('ZenQuotes returned an invalid quote.');
        }

        setQuote({ text: result[0].q, author: result[0].a });
      } catch (quoteLoadError) {
        if (!(quoteLoadError instanceof Error) || quoteLoadError.name !== 'AbortError') {
          setQuoteError(quoteLoadError instanceof Error
            ? quoteLoadError.message
            : 'Could not load a quote.');
        }
      }
    }

    loadQuote();
    return () => controller.abort();
  }, [quoteAttempt]);

  async function submitAuth(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const endpoint = event.nativeEvent.submitter?.value === 'create'
        ? '/api/auth/create'
        : '/api/auth/login';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const responseBody = await response.text();
      let result = {};
      if (responseBody) {
        try {
          result = JSON.parse(responseBody);
        } catch {
          throw new Error(`Authentication service returned an invalid response (${response.status}).`);
        }
      }

      if (!response.ok) {
        throw new Error(result.msg || `Authentication failed (${response.status}).`);
      }
      if (typeof result.username !== 'string' || !result.username) {
        throw new Error('Authentication service did not return a username.');
      }

      setUser(result.username);
      navigate('/');
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function logoutUser() {
    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/logout', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        throw new Error(`Could not log out (${response.status}).`);
      }

      setUser(null);
      setUsername('');
      setPassword('');
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Could not log out.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="container">
      <h1>{user ? 'Account' : 'Login'}</h1>
      {user ? (
        <section>
          <p>Logged in as {user}.</p>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={logoutUser} disabled={isSubmitting}>
            Log out
          </button>
        </section>
      ) : (
        <>
          <form onSubmit={submitAuth}>
            <input
              id="username"
              name="username"
              type="text"
              placeholder="Username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
            <input
              id="password"
              name="password"
              type="password"
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            {error && <p role="alert">{error}</p>}
            <div className="login-actions">
              <button type="submit" value="login" disabled={isSubmitting}>
                Log in
              </button>
              <button type="submit" value="create" disabled={isSubmitting}>
                Create Account
              </button>
            </div>
          </form>
          <aside className="zen-quote" aria-label="Daily zen quote">
            {quote
              ? (
                <figure>
                  <blockquote>“{quote.text}”</blockquote>
                  <figcaption>— {quote.author}</figcaption>
                </figure>
              )
              : quoteError
                ? (
                  <div role="alert">
                    <p>{quoteError}</p>
                    <button
                      type="button"
                      onClick={() => setQuoteAttempt((attempt) => attempt + 1)}
                    >
                      Try quote again
                    </button>
                  </div>
                )
                : <p role="status">Loading a zen quote...</p>}
          </aside>
        </>
      )}
    </main>
  );
}