import { useState } from 'react';
import { LogIn, Eye } from 'lucide-react';
import { api } from '../api.js';
import { writeSession } from '../session.js';
import { APP_NAME, APP_NAME_FULL } from '../components/Wordmark.jsx';

/**
 * The way in. A name and a password, or look without either.
 *
 * Both are checked by the server — neither is in this bundle, and a guest is
 * refused by the API rather than by a hidden button.
 *
 * The name decides what the account may do, so it is asked for first and is
 * what the box opens on. One message covers a wrong name and a wrong
 * password: told apart, they say which half to keep guessing at.
 */
export default function Login({ onSignedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const enter = async (fn) => {
    setBusy(true);
    setError('');
    try {
      const session = await fn();
      writeSession(session);
      onSignedIn(session);
    } catch (err) {
      setError(err.message || 'Could not sign in');
      setBusy(false);
    }
  };

  return (
    <main className="login-wrap">
      <form
        className="card card-pad login-card"
        onSubmit={(e) => { e.preventDefault(); enter(() => api.login(username, password)); }}
      >
        <h1 className="login-logo">{APP_NAME}</h1>
        {APP_NAME_FULL && <p className="login-expand">{APP_NAME_FULL}</p>}
        <p className="card-sub">PT In Fashion — knitwear style master data</p>

        <label className="login-label" htmlFor="user">Username</label>
        <input
          id="user"
          className="input"
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          spellCheck="false"
          value={username}
          placeholder="e.g. dani"
          onChange={(e) => { setUsername(e.target.value); setError(''); }}
        />

        <label className="login-label" htmlFor="pw">Password</label>
        <input
          id="pw"
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); setError(''); }}
        />

        {error && <p className="login-error" role="alert">{error}</p>}

        <button type="submit" className="btn btn-save login-go"
          disabled={busy || !username || !password}>
          <LogIn size={16} /> {busy ? 'Signing in…' : 'Sign in'}
        </button>

        <div className="login-or"><span>or</span></div>

        <button type="button" className="btn-chip login-guest" disabled={busy}
          onClick={() => enter(() => api.guest())}>
          <Eye size={15} /> Continue as guest
        </button>
        <p className="login-note">
          A guest can browse the styles. Adding, editing and the Matrix,
          Tracking Admin and Historical Matrix screens need an account.
        </p>
      </form>
    </main>
  );
}
