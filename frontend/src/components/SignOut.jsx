import { LogOut } from 'lucide-react';
import { signOut } from '../session.js';

/**
 * The way out, at the right of the band.
 *
 * It mattered most for a guest: a guest session is kept in the browser
 * like any other, so somebody who clicked "Continue as guest" once was
 * a guest for twelve hours with no way back to the password short of
 * clearing site data.
 *
 * No confirmation. Signing out costs a password to undo, and the pages
 * that hold unsaved work do not show this button.
 */
export default function SignOut() {
  return (
    <button type="button" className="band-out" onClick={signOut}
      title="Sign out of PDM" aria-label="Sign out">
      <LogOut size={15} />
      <span>Sign out</span>
    </button>
  );
}
