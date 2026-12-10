/**
 * Which hand the app is cut for: a mouse at a desk, or a finger on a tablet.
 *
 * Asked for on 11 Dec 2026. PDM was built at a desk and is good there; the
 * data entry account works on a tablet — a Redmi Pad 2 Pro, 12.1 inches,
 * Chrome on Android — entering the Index Matrix, the BOM, the yarn and the
 * operation minutes with the garment beside it. A screen drawn for a
 * pointer asks a finger to hit things it cannot, and puts the first box
 * that account may type in a screen and a half below the top of the page.
 *
 * So there are two cuts of the same app and a switch on the front door
 * between them. It is a way of WORKING, not a fact about the style, so it
 * is kept in this browser like the season and the card order are — the
 * tablet stays a tablet and the desk stays a desk, whoever signs in.
 *
 * The stylesheet does nearly all of it: everything hangs off one attribute
 * on <html>, for the reason the season's does — the page background and
 * the bar fixed to the edge of the screen are not inside the app's tree.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'im-master:view';

/** The two cuts. `windows` is the app as it has always been. */
export const VIEWS = ['windows', 'tablet'];

/**
 * The view to draw: what this browser was told, or else what the device
 * suggests.
 *
 * Told beats guessed, always — a tablet somebody switched to the desk cut
 * stays there. The guess is only the opening offer: a screen whose main
 * pointer is a finger opens as a tablet, so the first thing the data entry
 * account sees on the tablet is already the right cut, and the switch is
 * how to disagree. Anything that is not one of the two names is no answer
 * at all, so a key left behind by an older build cannot pick a view.
 */
export const pickView = (kept, coarse) => (
  VIEWS.includes(kept) ? kept : (coarse ? 'tablet' : 'windows'));

/**
 * How far a box has to rise for the list under it to be seen.
 *
 * A Combo opens its list BELOW the box, which on glass is where the
 * keyboard is — and in Tablet View held upright, where the dock is. A list
 * of yarns drawn behind the keys is a box that seems to offer nothing.
 *
 * `bottom` is the box's lower edge and `floor` the lowest line still on
 * show, both measured down the page as it is laid out. Nothing to do is 0,
 * never a negative: this only ever moves a box up into room, it does not
 * pull one down to the edge.
 */
export const LIST_ROOM = 264;   // the list's 244px in Tablet View, and air
export const shortBelow = (bottom, floor) => (
  Number.isFinite(floor) ? Math.max(0, Math.ceil(bottom + LIST_ROOM - floor)) : 0);

/** Whether the main pointer here is a finger. Guarded: old browsers throw. */
const coarsePointer = () => {
  try { return window.matchMedia('(pointer: coarse)').matches; }
  catch { return false; }
};

export const readView = () => {
  let kept = null;
  try { kept = window.localStorage.getItem(KEY); }
  catch { /* storage refused: the device still gets to suggest */ }
  return pickView(kept, coarsePointer());
};

// Everything on screen that depends on the view, in this tab. The storage
// event only fires in OTHER tabs.
const watchers = new Set();

/**
 * Paint the view onto the document. No attribute at all for `windows`:
 * every rule written before there was a second view keeps meaning exactly
 * what it meant, with nothing to opt out of.
 */
export const applyView = (view) => {
  const root = document.documentElement;
  if (view === 'tablet') root.setAttribute('data-view', 'tablet');
  else root.removeAttribute('data-view');
};

export const writeView = (view) => {
  const next = pickView(view, false);
  try { window.localStorage.setItem(KEY, next); }
  catch { /* a view that cannot be remembered still works for this page */ }
  applyView(next);
  for (const fn of watchers) fn();
};

const subscribe = (fn) => {
  watchers.add(fn);
  const fromOtherTab = (e) => {
    if (e.key !== KEY) return;
    applyView(readView());
    fn();
  };
  window.addEventListener('storage', fromOtherTab);
  return () => {
    watchers.delete(fn);
    window.removeEventListener('storage', fromOtherTab);
  };
};

/** The view in force, re-rendering whatever reads it when it changes. */
export const useView = () => useSyncExternalStore(subscribe, readView,
  () => 'windows');
