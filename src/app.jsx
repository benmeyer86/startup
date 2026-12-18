import React from 'react';
import 'bootstrap/dist/css/bootstrap.min.css';
import './app.css';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { Login } from './login/login';
import { Play } from './play/play';
import { Stats } from './stats/stats';

export default function App() {
  const [user, setUser] = React.useState(null);

  React.useEffect(() => {
    const controller = new AbortController();

    async function restoreSession() {
      try {
        const response = await fetch('/api/auth/me', {
          signal: controller.signal,
          credentials: 'same-origin',
        });
        if (response.status === 401 || response.status === 404) {
          setUser(null);
          return;
        }
        if (!response.ok) {
          throw new Error(`Could not restore the login session (${response.status}).`);
        }

        const result = await response.json();
        if (typeof result.username !== 'string' || !result.username) {
          throw new Error('The server returned an invalid login session.');
        }
        setUser(result.username);
      } catch (error) {
        if (!(error instanceof Error) || error.name !== 'AbortError') {
          console.error(
            error instanceof Error ? error.message : 'Could not restore the login session.',
          );
        }
      }
    }

    restoreSession();
    return () => controller.abort();
  }, []);

  return (
    <BrowserRouter>
      <div className="body bg-dark text-light">
        <header>
          <nav className="container">
            <NavLink to="/stats">Stats</NavLink>
            <NavLink to="">Play</NavLink>
            <NavLink className="profile-link" to="/login">
              <img
                src="/default_account.png"
                alt="Profile image"
              />
              <span>{user || 'Log in'}</span>
            </NavLink>
          </nav>
        </header>

        <Routes>
          <Route path='/' element={<Play user={user} />} exact />
          <Route path='/login' element={<Login user={user} setUser={setUser} />} />
          <Route path='/stats' element={<Stats user={user} />} />
          <Route path='*' element={<NotFound />} />
        </Routes>

        <footer>
          <div className="container footer-content">
            <p>Benjamin Meyers CS 260 Startup - <a href="https://github.com/benmeyer86/startup">Github link</a></p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

function NotFound() {
  return <main className="container-fluid bg-secondary text-center">404: Page not found</main>;
}