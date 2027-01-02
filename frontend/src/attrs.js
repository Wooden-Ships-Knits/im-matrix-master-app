/**
 * Narrowing a sheet by what its garments ARE — 1 Ply, Raglan, Cropped.
 *
 * The pure half of it: what a cell says, how two cells order, which rows
 * a set of answers keeps, and what each attribute still has left to
 * offer. No React, so the test imports it rather than reading it out of
 * a page.
 *
 * It lived in Matrix.jsx, where the filter was born. Four more sheets
 * ask the same questions of the same rows now — SY-AV, 000-AV, Shoot and
 * Sales Historical — and a second copy of "what does this cell say" is a
 * second answer waiting to disagree with the first.
 */
import { commaDecimal, roundFixed } from './format.js';
import { tagList, tagText } from './othertags.js';

/**
 * A cell's value on the Attributes grid, as the text the cell SHOWS.
 *
 * Not the column underneath it. Weight is the reason: stored as 0.2435 and
 * shown as "0,244", a filter built on the stored number would offer a list
 * of values that appear nowhere on the screen being filtered.
 */
export const cellText = (r, key) => {
  if (key === 'name') return r.name || '';
  if (key === 'other_tags') return tagText(r.other_tags);
  if (key === 'weight_sm') return commaDecimal(roundFixed(r.weight_sm, 3));
  return String(r[key] ?? '');
};

/**
 * The values a list of ticks is held against. One to a cell, but a style has
 * several tags under Other: ticking FLAG keeps every style with that tag,
 * whatever else is on it.
 */
const valuesOf = (r, key, textOf) => {
  const tags = key === 'other_tags' && textOf === cellText ? tagList(r.other_tags) : [];
  return tags.length ? tags : [textOf(r, key)];
};

/**
 * Order two cells, for the column-header sort.
 *
 * `numeric`, so "3GG" sorts before "12GG" rather than after it — these
 * columns are full of numbers written inside words.
 *
 * Blanks go last BOTH ways, as a spreadsheet does: an empty cell is the
 * absence of an answer, not the smallest one, so it belongs at the end
 * whichever direction the answers run in. That is why the direction is
 * applied inside the comparator rather than by negating its result —
 * negating it sent every blank to the TOP of a Z-A sort, which is how this
 * was first written and what frontend/test/sheet.test.mjs now holds shut.
 */
export const compare = (a, b, dir = 'asc') => {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;
  const cmp = a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  return dir === 'desc' ? -cmp : cmp;
};

/**
 * Is this column's filter a fragment to look for rather than a list of
 * answers to keep?
 *
 * Two shapes, because the two are different questions — a list, or words:
 *
 *   ['1 PLY', '2 PLY']   EQUAL TO — the cell is one of these, exactly.
 *                        A set. It is also what the column funnel on the
 *                        Attributes grid writes when values are ticked.
 *   { has: 'cotton' }    CONTAINS — the cell has this somewhere in it.
 *                        A question, not a set: "every yarn with cotton
 *                        in it" has to keep meaning that when a style
 *                        arrives tomorrow in a cotton nobody has used
 *                        yet, which a frozen list of today's matches
 *                        would not.
 *   { not: ['cardi'] }   WITHOUT — the cell has none of these in it. It
 *                        stands beside a CONTAINS or on its own: "the
 *                        Fair Isles, without the cardigans" is one
 *                        question about one column (28 Dec 2026).
 */
export const holds = (f) => Boolean(f) && !Array.isArray(f) && typeof f.has === 'string';

/** The CONTAINS shape, so the two spellings cannot drift apart. */
export const contains = (text) => ({ has: text });

/**
 * The words a filter asks with, whichever of them it has: the one the cell
 * must hold, or null, and the ones it must not. A list of kept values asks
 * with none.
 */
export const wordsOf = (f) => (!f || Array.isArray(f) ? { has: null, not: [] }
  : { has: holds(f) ? f.has : null, not: f.not || [] });

/** And back: the filter those words make, or null when nothing is asked. */
export const fromWords = ({ has, not }) => {
  const f = { ...(has ? contains(has) : {}), ...(not?.length ? { not } : {}) };
  return Object.keys(f).length ? f : null;
};

/**
 * Does this row survive the filters?
 *
 * `filters` is { [column key]: filter } in any of the shapes
 * above. A key that is ABSENT is a column with no filter, which is not
 * the same as one keeping every value it can see today: a style added
 * tomorrow has to appear without anyone clearing anything.
 *
 * `except` leaves one column out of the question, which is how the next
 * column works out what it still has to offer.
 *
 * `textOf` is how a second table uses these rules. The Attributes grid
 * reads a row's columns; the sheet view on Browse reads a row through the
 * cell functions that DRAW it — ranges, dashes, money — and a filter has to
 * offer what the eye can see, not what the column holds. Default, and the
 * grid is untouched.
 */
export const passesFilters = (r, filters, except = null, textOf = cellText) => (
  Object.entries(filters).every(([key, f]) => {
    if (key === except || !f) return true;
    if (Array.isArray(f)) return valuesOf(r, key, textOf).some((v) => f.includes(v));
    const cell = textOf(r, key);
    // Case-folded both ways: the sheet shouts its values in capitals
    // and nobody types that way. A blank cell has nothing in it, so a
    // WITHOUT keeps it.
    const low = cell.toLowerCase();
    const { has, not } = wordsOf(f);
    return (has === null || low.includes(has.toLowerCase()))
      && !not.some((t) => low.includes(t.toLowerCase()));
  }));

/**
 * What each column has left to offer, { [key]: values }.
 *
 * Counted over the rows the OTHER columns allow, the way a spreadsheet
 * does, so narrowing one column narrows the choices in the next — plus
 * whatever this column already keeps, or a value could be ticked off and
 * then be impossible to tick back on.
 */
export const valuesFor = (rows, columns, filters, textOf = cellText) => {
  const out = {};
  for (const c of columns) {
    // Only a list of kept values can be added back to the offer; a
    // CONTAINS filter has no values of its own to put in.
    const seen = new Set(Array.isArray(filters[c.key]) ? filters[c.key] : []);
    for (const r of rows) {
      if (passesFilters(r, filters, c.key, textOf)) valuesOf(r, c.key, textOf).forEach((v) => seen.add(v));
    }
    out[c.key] = [...seen].sort((a, b) => compare(a, b));
  }
  return out;
};
