/**
 * Asking before unsaved work is left behind (28 Dec 2026).
 *
 * Each form used to guard the buttons it had written itself: Back asked,
 * and the logo beside it, the browser's own back button and a refresh all
 * threw the typing away in silence. The guard belongs to the PAGE being
 * left, not to the button that leaves it, so it is kept here once and a
 * link added to a header next year is guarded without anybody thinking
 * about it.
 *
 *   const leave = useLeaveGuard(dirty, setLeaving);
 *
 * While `dirty`, every way off the page is stopped and `ask(to)` is called
 * with where it was going: an address, or a number of steps through the
 * browser's history. The page shows its own question and calls `leave(to)`
 * when the answer is yes.
 *
 *   a link in the app      caught as it is pressed
 *   the browser's buttons  the step is taken back, then asked about
 *   refresh, closing       the browser's own question; a page may not word it
 *
 * A button that navigates by itself still asks by itself: nothing outside
 * the router can see a navigate() coming.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

/** '#/browse?q=a' is '/browse?q=a'. null for an address outside the app. */
export const appPath = (href) => (
  /^#\//.test(href || '') ? href.slice(1) : null);

/**
 * How many steps the browser just moved, or null when it cannot be said.
 *
 * The router numbers every entry it makes (history.state.idx). An address
 * typed by hand has no number, and is always the newest entry there is: so
 * from a page that was typed to one that was not is a step back, and to one
 * that was typed is a new step on, which is the null.
 */
export const stepsMoved = (from, to) => {
  if (!Number.isInteger(to)) return null;
  if (!Number.isInteger(from)) return -1;
  return from === to ? null : to - from;
};

/* The browser's back and forward, heard before the router hears them.
   A page's own listener is too late: for this event the browser calls the
   listeners in the order they were added, "capture" or not, and the router's
   was added as the app started. So there is one listener for the whole app,
   added as this file is read, and main.jsx reads it first. */
let onPop = null;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => onPop?.(e));
}

export function useLeaveGuard(dirty, ask) {
  const navigate = useNavigate();
  const askRef = useRef(ask);
  askRef.current = ask;
  // The answer was yes: the next step through the history is let past.
  const letGo = useRef(false);

  useEffect(() => {
    if (!dirty) return undefined;
    letGo.current = false;
    const here = window.history.state?.idx;
    // Putting the browser back where it was is itself a step, and must not
    // be asked about.
    let returning = false;

    const unload = (e) => {
      if (letGo.current) return;
      e.preventDefault(); e.returnValue = '';
    };
    const click = (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const to = appPath(a.getAttribute('href'));
      if (to === null) return;   // off the app: `unload` asks
      e.preventDefault(); e.stopPropagation();
      askRef.current(to);
    };
    const pop = (e) => {
      if (returning) { returning = false; e.stopImmediatePropagation(); return; }
      if (letGo.current) return;
      e.stopImmediatePropagation();
      const moved = stepsMoved(here, window.history.state?.idx);
      const to = moved ?? (appPath(window.location.hash) || '/');
      returning = true;
      window.history.go(moved === null ? -1 : -moved);
      askRef.current(to);
    };

    window.addEventListener('beforeunload', unload);
    onPop = pop;
    // Captured, so it is heard before the link's own handler.
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      if (onPop === pop) onPop = null;
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);

  return useCallback((to, options) => {
    letGo.current = true;
    navigate(to, options);
    // An address is gone to there and then. A step through the history
    // arrives later, and the flag has to still be up when it does.
    if (typeof to !== 'number') letGo.current = false;
  }, [navigate]);
}
