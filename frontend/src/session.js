/**
 * Who is using the app, for as long as the browser remembers.
 *
 * The token is opaque here: it is signed by the server with the password, so
 * the page cannot mint one and cannot read anything out of it that the server
 * did not put there. The role is kept alongside only so the UI knows what to
 * show — every actual refusal happens at the API.
 *
 * Which is the point: hiding a button is a courtesy, not a control. A guest
 * who finds the Matrix screen anyway gets a 403 from the server rather than a
 * silent failure.
 */
const KEY = 'im-master:session';

/**
 * Fired when the server rejects the token we are holding.
 *
 * The session is read once when the app mounts, so a tab left open past the
 * expiry goes on showing the operator's screens while every write comes back
 * 401 — which reads as "the delete button is broken", not "sign in again".
 * This is how the app finds out it has been signed out.
 */
export const SESSION_EXPIRED = 'im-master:session-expired';

export const readSession = () => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed?.token || !parsed?.role) return null;
    // Expired sessions are dropped here so the app asks again rather than
    // sending a token every call just to be told it is stale.
    if (parsed.expires && parsed.expires * 1000 < Date.now()) return null;
    return parsed;
  } catch { return null; }
};

export const writeSession = (session) => {
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session));
    else window.localStorage.removeItem(KEY);
  } catch { /* a session that cannot be remembered still works for this tab */ }
};

export const isOperator = (session) => session?.role === 'operator';

/**
 * Sign out, on purpose.
 *
 * The same ending as an expired token, so it travels the same wire: the
 * app is already listening for SESSION_EXPIRED to put the login screen
 * back, and a second path to the same place is a second path to get
 * wrong. The difference is only in who decided.
 *
 * Nothing is revoked server-side, because there is nothing to revoke —
 * the token is signed, not stored, and it dies on its own twelve hours
 * in. Signing out is this browser forgetting it.
 *
 * The chosen season stays. It is how the team works, not who they are,
 * and making the next person pick it again would be a small theft.
 */
export const signOut = () => {
  writeSession(null);
  window.dispatchEvent(new Event(SESSION_EXPIRED));
};
