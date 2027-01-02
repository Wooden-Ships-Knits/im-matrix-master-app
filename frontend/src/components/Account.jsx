import { useEffect, useRef, useState } from 'react';
import { KeyRound, LogOut, UserRound } from 'lucide-react';
import { api } from '../api.js';
import { readSession, signOut } from '../session.js';

/**
 * Who is signed in, at the right of the band — and what they can do about it.
 *
 * It was a Sign out button alone. That answered "how do I get out" and not
 * "who am I", which became the question the moment there were four accounts
 * instead of one shared password: the three colours on the editor's fields
 * mean different things to an editor and to a checker, and the first thing
 * somebody does when a screen will not let them type is wonder who the app
 * thinks they are.
 *
 * So the name is the control, and the way out is inside it. A guest reads
 * "Guest" and gets the same menu without the password half — there is no
 * account behind a guest session to change.
 */
export default function Account() {
  const session = readSession();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const box = useRef(null);

  // Pointer and keyboard both, because this sits in the band over every
  // screen: a menu that eats the next click somewhere else is worse than
  // no menu.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  if (!session) return null;
  const guest = session.role === 'guest';
  const name = session.username || (guest ? 'Guest' : '');

  return (
    <div className="acct" ref={box}>
      <button type="button" className="band-out acct-who"
        aria-expanded={open} aria-haspopup="menu"
        title={`Signed in as ${name} — ${session.role}`}
        onClick={() => { setOpen((was) => !was); setChanging(false); }}>
        <UserRound size={15} aria-hidden="true" />
        <span className="acct-name">{name}</span>
      </button>

      {open && (
        <div className="acct-menu" role="menu">
          {/* The role, said in full. "Editor" and "checker" differ by one
              button on one screen, and which one you are is the answer to
              why a field will not take typing. */}
          <p className="acct-role">{name} · {session.role}</p>

          {changing ? (
            <ChangePassword onDone={() => { setChanging(false); setOpen(false); }}
              onCancel={() => setChanging(false)} />
          ) : (
            <>
              {!guest && (
                <button type="button" className="acct-item" role="menuitem"
                  onClick={() => setChanging(true)}>
                  <KeyRound size={15} aria-hidden="true" /> Change password
                </button>
              )}
              <button type="button" className="acct-item danger" role="menuitem"
                onClick={signOut}>
                <LogOut size={15} aria-hidden="true" /> Sign out
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The current password is asked for again.
 *
 * A session is twelve hours long and lives in the browser, so a screen
 * somebody walked away from is enough to take an account over — and this is
 * the one form that would let whoever found it keep the account. The server
 * asks for the same thing; this is so the answer comes back before the
 * typing rather than after it.
 */
function ChangePassword({ onDone, onCancel }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const go = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (next !== again) { setError('Those two do not match'); return; }
    setBusy(true);
    setError('');
    try {
      await api.changePassword(current, next);
      setDone(true);
      // Left on screen for a moment: a form that vanishes the instant it
      // works looks like a form that did nothing.
      setTimeout(onDone, 1400);
    } catch (err) {
      setError(err.message || 'Could not change it');
      setBusy(false);
    }
  };

  if (done) {
    return <p className="acct-done">Password changed. You stay signed in.</p>;
  }

  return (
    <form className="acct-form" onSubmit={go}>
      <label className="acct-label" htmlFor="acct-now">Current password</label>
      <input id="acct-now" className="input" type="password" autoFocus
        autoComplete="current-password" value={current} disabled={busy}
        onChange={(e) => { setCurrent(e.target.value); setError(''); }} />

      <label className="acct-label" htmlFor="acct-new">New password</label>
      <input id="acct-new" className="input" type="password"
        autoComplete="new-password" value={next} disabled={busy}
        onChange={(e) => { setNext(e.target.value); setError(''); }} />

      <label className="acct-label" htmlFor="acct-again">New password again</label>
      <input id="acct-again" className="input" type="password"
        autoComplete="new-password" value={again} disabled={busy}
        onChange={(e) => { setAgain(e.target.value); setError(''); }} />

      {error && <p className="acct-error" role="alert">{error}</p>}

      <div className="acct-actions">
        <button type="button" className="btn-chip ghost" onClick={onCancel}
          disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-save acct-go"
          disabled={busy || !current || !next || !again}>
          {busy ? 'Changing…' : 'Change it'}
        </button>
      </div>
    </form>
  );
}
