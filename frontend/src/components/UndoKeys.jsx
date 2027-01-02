import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useToast } from './ui.jsx';
import {
  ahead, depth, forget, isRedoChord, isUndoChord, redoLast, typing, undoLast,
} from '../undo.js';

/**
 * ⌘Z, once, for the whole app.
 *
 * Bound to the window rather than to any grid: the pointer is wherever the
 * card was dropped, and asking somebody to click the sheet first to give it
 * focus is asking them to click again after a click went wrong. The reflex
 * after a misdrag is the hand already on the keyboard.
 *
 * It only ever runs a step some screen recorded (see undo.js), so a screen
 * that records nothing — the print sheet, the reports, the spec builder with
 * its own document-level undo — is left entirely alone: with an empty stack
 * this hands the keystroke back to the browser untouched.
 */
export default function UndoKeys() {
  const { pathname } = useLocation();
  const toast = useToast();

  // A step belongs to the screen it happened on. Leaving that screen is the
  // end of the stack, not the start of a cross-page history: ⌘Z on the
  // colour table must never reorder a matrix block the person has left.
  useEffect(() => { forget(); return forget; }, [pathname]);

  useEffect(() => {
    const onKey = async (e) => {
      const back = isUndoChord(e);
      const forward = !back && isRedoChord(e);
      if (!back && !forward) return;
      // Never out from under a field. A text box has its own undo and it is
      // the one being asked for — this stack holds the field you left, not
      // the letter you just typed.
      if (typing(document.activeElement)) return;
      // Nothing of ours: leave the key alone.
      if (back ? !depth() : !ahead()) return;
      e.preventDefault();
      try {
        const label = back ? await undoLast() : await redoLast();
        if (label) toast(`${back ? 'Undone' : 'Redone'} — ${label}`);
      } catch (err) {
        toast(err?.message || 'Could not do that', 'error');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toast]);

  return null;
}
