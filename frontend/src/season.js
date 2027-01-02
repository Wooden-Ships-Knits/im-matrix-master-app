/**
 * Which season the app is pointed at, and what that season looks like.
 *
 * Every screen in PDM reads one season at a time — the Matrix sheets, the
 * checklist, the reports, a new style's code — and until now each one asked
 * again. It is asked once at the front door and remembered here; the pages
 * take their starting season from this instead of putting the question a
 * fourth time. They each keep their own picker, so a page can still be
 * pointed somewhere else for a moment, and picking there moves the whole
 * app rather than only that screen.
 *
 * It also decides the palette. A season code is S or F and two digits, so
 * the first letter already says spring or fall; the app goes fresh or warm
 * to match. That is the cheapest possible reminder of which season's
 * numbers are on screen — cheaper than reading the code in the corner, and
 * it is there on every screen whether or not the code is.
 *
 * Remembered in localStorage rather than in a React state at the top: the
 * pages are separate chunks reached by their own addresses, and a reload on
 * /matrix has to land in the same season as the tab that opened it.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'im-master:season';

/**
 * What the letter in front of a season code means. One list — the printed
 * sheet takes it from here rather than keeping a second copy, which is why
 * these are the capitals paper wants; the screen lowers them with CSS.
 */
export const SEASON_WORD = { S: 'SPRING', F: 'FALL' };

/**
 * 'spring', 'fall', or '' for no season and for a code that is neither.
 * Empty is a real answer: with nothing chosen the app wears its own
 * colours, and a season nobody planned for must not pick a palette at
 * random.
 */
export const seasonTheme = (code) => {
  const first = String(code || '').trim().charAt(0).toUpperCase();
  if (first === 'S') return 'spring';
  if (first === 'F') return 'fall';
  return '';
};

/** 'S27' reads as 'SPRING 27'. An unknown letter keeps its own code. */
export const seasonName = (code) => {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return '';
  const word = SEASON_WORD[clean[0]];
  return word ? `${word} ${clean.slice(1)}` : clean;
};

/**
 * The season to open on when this browser has not chosen one.
 *
 * The newest season somebody is really working in. The newest codes are made
 * ahead of the work, with a style or two in them, and how many of those
 * there are keeps changing: this was "the third one down" until S29 was
 * made and the third one down became S28, with 3 styles (28 Dec 2026).
 *
 * `seasons` is newest first, as the server sends it. Third from the top is
 * still the answer when no season has that many, or the server is an older
 * one that does not send the count.
 */
export const IN_WORK = 20;
export const openingSeason = (seasons = []) => (
  seasons.find((s) => s.styles >= IN_WORK)
    || seasons[Math.min(2, seasons.length - 1)])?.code || '';

export const readSeason = () => {
  try { return window.localStorage.getItem(KEY) || ''; } catch { return ''; }
};

// Everything on screen that shows the season at once, in this tab. The
// storage event only fires in OTHER tabs, so without this the hero would
// keep the old name until a reload.
const watchers = new Set();

/**
 * How long the app takes to change colour, and the attribute that lets it.
 *
 * Nothing transitions its colours normally: a sheet is a few thousand cells
 * and a transition on every one of them is paid for on every hover. The
 * attribute is on for half a second either side of a season change and the
 * stylesheet hangs one broad rule off it, so the fade costs nothing the
 * rest of the time.
 */
export const SHIFT_MS = 460;
const SHIFT_ATTR = 'data-season-shift';
let shiftTimer = null;

/**
 * `fade` is false for a season the app chose rather than the person —
 * the front door's opening pick. There is nothing to fade FROM there:
 * the page has just appeared, and a colour wash a moment after it draws
 * reads as a glitch rather than as an answer to a click.
 */
export const writeSeason = (code, { fade = true } = {}) => {
  const next = String(code || '').trim().toUpperCase();
  if (next === readSeason()) return;   // no fade for choosing what is chosen
  try {
    if (next) window.localStorage.setItem(KEY, next);
    else window.localStorage.removeItem(KEY);
  } catch { /* a season that cannot be remembered still works for this page */ }
  applySeasonTheme(next, fade);
  for (const fn of watchers) fn();
};

/**
 * Paint the season onto the document. An attribute on <html> rather than a
 * class on a wrapper, so the palette reaches the page background and the
 * print sheet too, neither of which sits inside the app's own tree.
 */
export const applySeasonTheme = (code, fade = false) => {
  const theme = seasonTheme(code);
  const root = document.documentElement;
  // The first paint of a page load must not fade: there is nothing to fade
  // from, and the app would arrive one colour and settle into another.
  if (fade) {
    root.setAttribute(SHIFT_ATTR, '');
    // Flush that rule into the current style before the colours change.
    // Set both in one go and a browser is entitled to see a single recalc
    // with no previous value to transition from, and simply snap.
    void root.offsetHeight;      // eslint-disable-line no-unused-expressions
    clearTimeout(shiftTimer);
    shiftTimer = setTimeout(() => root.removeAttribute(SHIFT_ATTR), SHIFT_MS);
  }
  if (theme) root.setAttribute('data-season', theme);
  else root.removeAttribute('data-season');
};

const subscribe = (fn) => {
  watchers.add(fn);
  // Another tab changing the season changes it here too — two tabs showing
  // two seasons in two palettes is exactly the confusion this is meant to
  // remove.
  const fromOtherTab = (e) => {
    if (e.key !== KEY) return;
    applySeasonTheme(readSeason(), true);
    fn();
  };
  window.addEventListener('storage', fromOtherTab);
  return () => {
    watchers.delete(fn);
    window.removeEventListener('storage', fromOtherTab);
  };
};

/** The chosen season, re-rendering whatever reads it when it changes. */
export const useSeason = () => useSyncExternalStore(subscribe, readSeason,
  () => '');
