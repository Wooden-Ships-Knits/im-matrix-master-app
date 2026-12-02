/**
 * The colours the sheet carries meaning in, and the team's own tuning of them.
 *
 * Every mark on a card says something by being a particular colour — pink is
 * wholesale, red is SY, green is a new colour, grey is a row nobody has
 * spoken for. Those colours come from the workbook, which is where the
 * meanings come from too, and the workbook was never designed for a screen:
 * its light pink (FF99FF) comes to 1.87:1 against white, which is a name you
 * hunt for rather than read. Somebody has to be able to say "that one is too
 * bright" and fix it, without a release.
 *
 * ONE LIST, THREE READERS. Until this file the hexes were written out in
 * styles.css (what the card draws), in LegendKey.jsx (what the key shows) and
 * in the test (which compared the two). A colour changed in one and not the
 * others left the key quietly describing something the card no longer drew —
 * which happened the same day light pink was darkened. Now the stylesheet
 * holds the DEFAULT, this holds the same value as data plus whatever the team
 * has adjusted, and the key reads it from here.
 *
 * HOW A CHANGE REACHES THE CARD: as an inline custom property on <html>.
 * `--pen-lightpink` is already what every rule uses, so setting it on the
 * root re-colours the card, the key, the print preview and the printed page
 * at once, with nothing to pass down and no component to re-render.
 *
 * PER BROWSER, not per team. This is how somebody is reading the sheet, like
 * the zoom on the design sheets and which bands are shown — not a fact about
 * the range. Two people can disagree about a hue and both be right, and
 * neither should be able to recolour the other's screen. The cost is that a
 * tuning does not travel: moving it to the server (one app_meta row) is the
 * day somebody asks for exactly that.
 */

const KEY = 'im-master:palette';

/**
 * Every colour that can be adjusted, in the order the key lists them.
 *
 *   token  the CSS custom property, WITHOUT the leading --. The name the
 *          stylesheet already uses; this file invents nothing.
 *   value  the default, which MUST be what styles.css says. The test
 *          compares the two, because a default that has drifted is a
 *          "Put back" button that puts back the wrong colour.
 *   label  what it means, in the key's own words.
 *   group  which heading of the key it belongs under.
 */
export const PALETTE = [
  { token: 'chan-000', value: '#ED70F8', group: 'The number', label: '000 only' },
  { token: 'chan-sy', value: '#EA3323', group: 'The number', label: 'SY only' },

  { token: 'ring-orange', value: '#DE8344', group: 'Above the photo',
    label: 'Ran in the two previous seasons' },
  { token: 'ring-yellow', value: '#FFFF54', group: 'Above the photo',
    label: 'Not sure it is a repeat' },

  { token: 'pen-green', value: '#4FAE5B', group: 'Colourway font colour',
    label: 'New colour' },
  { token: 'pen-magenta', value: '#EA35F7', group: 'Colourway font colour',
    label: 'New colour, 000 only' },
  { token: 'pen-lightpink', value: '#E27FD5', group: 'Colourway font colour',
    label: 'Repeat colour, 000 only' },
  { token: 'pen-blue', value: '#2A64F6', group: 'Colourway font colour',
    label: 'Discontinued colour for SY' },
  { token: 'pen-purple', value: '#8C1AF5', group: 'Colourway font colour',
    label: 'Year round colour' },
  { token: 'pen-red', value: '#EA3323', group: 'Colourway font colour',
    label: 'Hold colour for SY' },

  { token: 'lit-grey', value: '#D9D9D9', group: 'Colourway row',
    label: 'Nothing said about it' },
  { token: 'lit-yellow', value: '#FFFF54', group: 'Colourway row',
    label: 'Marked by hand — not final' },

  { token: 'hl-green', value: '#75FB4C', group: 'Marked by hand',
    label: 'Green bar' },
  { token: 'hl-amber', value: '#F5C342', group: 'Marked by hand',
    label: 'Amber bar' },
  { token: 'hl-blue', value: '#68C8FA', group: 'Marked by hand',
    label: 'Blue bar' },
  { token: 'band-purple', value: '#8D3AF6', group: 'Marked by hand',
    label: 'Purple band' },

  { token: 'mark-good', value: '#B7FD4F', group: 'Sales verdicts',
    label: 'Over the threshold, repeating' },
  { token: 'mark-add', value: '#EA3323', group: 'Sales verdicts',
    label: 'Over the threshold, not repeating' },
  { token: 'mark-drop', value: '#75FBFD', group: 'Sales verdicts',
    label: 'Under the threshold, repeating' },
];

export const DEFAULTS = Object.fromEntries(
  PALETTE.map((c) => [c.token, c.value]));

/** Only the tokens above may be set, so a stray key cannot write CSS. */
const known = (token) => Object.hasOwn(DEFAULTS, token);

/** Six-digit hex only — what <input type="color"> gives, and nothing else.
    This value is written into a style attribute, so it is checked rather
    than trusted even though it comes from this browser's own storage. */
const HEX = /^#[0-9a-fA-F]{6}$/;

let shown = read();

function read() {
  try {
    const raw = window.localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved)
      .filter(([token, hex]) => known(token) && HEX.test(String(hex))));
  } catch { return {}; }
}

/** What the team has changed, token -> hex. Defaults are NOT in here: an
    empty object is "nothing adjusted", which is what most browsers have. */
export const readPalette = () => shown;

/** The colour something is drawn in now — the adjustment, or the default. */
export const colourOf = (token) => shown[token] || DEFAULTS[token] || null;

/** Whether this one has been moved off its default. */
export const isTuned = (token) => Boolean(shown[token]);

// Who to tell when a colour moves. The card needs nobody — the custom
// property does that — but the key draws the chips, so it has to re-render.
const listeners = new Set();
export const watchPalette = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * Put the adjustments on <html>, and take back the ones that are gone.
 *
 * Called at boot (main.jsx) before React renders, so nothing is painted in
 * the old colour and swapped, and again on every change.
 */
export const applyPalette = () => {
  const root = document.documentElement;
  for (const { token } of PALETTE) {
    if (shown[token]) root.style.setProperty(`--${token}`, shown[token]);
    // Removed rather than set back to the default: the stylesheet is the
    // default, and an inline copy of it would survive the next change to it.
    else root.style.removeProperty(`--${token}`);
  }
};

const save = (next) => {
  shown = next;
  try {
    if (Object.keys(next).length) {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(KEY);
    }
  } catch { /* a browser that will not store it still shows this session */ }
  applyPalette();
  for (const fn of listeners) fn();
};

/** Adjust one. A hex equal to the default clears the adjustment instead of
    storing it, so "changed" always means "different". */
export const setColour = (token, hex) => {
  if (!known(token) || !HEX.test(String(hex))) return;
  const next = { ...shown };
  if (hex.toUpperCase() === String(DEFAULTS[token]).toUpperCase()) delete next[token];
  else next[token] = hex;
  save(next);
};

export const resetColour = (token) => {
  if (!shown[token]) return;
  const next = { ...shown };
  delete next[token];
  save(next);
};

export const resetPalette = () => save({});
