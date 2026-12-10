/**
 * The two pens that take a colour off SY.
 *
 * From the workbook's legend (LegendKey.jsx, Misc), where they are the only
 * two marks that say a colour is NOT TO BE SOLD rather than describing it:
 *
 *     blue   discontinued colour for SY
 *     red    hold colour for SY
 *
 * Purple — "year round colour" — says the opposite and is not here.
 *
 * They were decoration until 5 Dec 2026: the Matrix card wrote the name in
 * that colour and nothing else happened. A mark meaning "do not sell this"
 * that leaves the colour sitting on the sheet of what IS for sale is a mark
 * nobody can trust, so SY-AV now drops them — and so does anything else
 * reading that endpoint, which is the point of doing it on the server.
 *
 * SY only. A colour stopped for SY can still be sold on 000, so 000-AV is
 * untouched and Shoot keeps it: it still has to be photographed.
 *
 * Kept in step with SY_STOPPED_PENS in backend/app/repo.py — that one
 * decides what comes back, this one decides how what came back is drawn,
 * and frontend/test/sheet.test.mjs fails if the two drift.
 */
export const SY_STOPPED_PENS = ['blue', 'red'];

/**
 * Whether a colourway's pen takes it off SY.
 *
 * One reading, three screens. The SY-AV sheet drops it (repo.py,
 * `_colour_filter`), the Salesforce list leaves it out of SY-AV, and the
 * style editor shuts that colour's own SY box — a mark meaning "do not
 * sell this" that leaves an SY tick on screen is the editor contradicting
 * the sheet.
 *
 * Takes the mark rather than the colourway, because the three callers hold
 * it three ways: `cw.mark` in the editor's form, `colorway_marks[name]` on
 * a Matrix row, and a column on the server.
 */
export const stoppedForSy = (mark) => SY_STOPPED_PENS.includes(mark || '');

/** What the mark says, in words, or null for a pen that says neither. */
export const SY_STOPPED_LABEL = {
  blue: 'Discontinued for SY',
  red: 'Held for SY',
};
