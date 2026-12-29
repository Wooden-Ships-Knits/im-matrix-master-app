/**
 * Which sections still have a yellow box in them.
 *
 * Asked for on 10 Dec 2026: "if the yellow highlight exist in that
 * section, make the selection on that section got yellow highlight" — on
 * the tiles in Windows View and on the dock in Tablet View. So the backlog
 * can be read off the nine buttons without opening each one.
 *
 * Worked out from the form, not looked for on screen: only one section is
 * drawn at a time, so the other eight have no boxes to look at. That makes
 * this file a MIRROR of what the sections paint, and a mirror drifts — so
 * frontend/test/sheet.test.mjs reads every `wanted=` and every MarkedField
 * out of the nine section files and fails if one of them is not known
 * here. Add a yellow box to a section and that is the test that says to
 * come and tell this file.
 *
 * Three ways a section asks, and they are the sections' own three:
 *
 *   ASKED    a plain key on the form, yellow while it is empty
 *            (`ask`, components/ui.jsx)
 *   MARKED   a figure that is entered and then checked, yellow for
 *            whoever's turn it is (MarkedField; cellState in session.js)
 *   MORE     everything that is not one key — a box per size, a box per
 *            colour, a price that is only asked where the style sells
 *
 * And two that are NOT mirrors: a colour's yarn lines (bomState, below)
 * and an operation's Actual minutes (actualState, ops.js). Each section
 * draws its boxes from that function itself, so the button and the boxes
 * read one answer and there is nothing to drift.
 *
 * Costing and Salesforce Sync ask for nothing: the costing is worked out,
 * and the Salesforce list stores nothing. Operations asked for nothing
 * until 11 Dec 2026 — an empty Target still means "use the standard" and
 * is never yellow; it is the Actual that asks.
 */
import { canConfirm, canEditSections, canNameColorways, cellState } from './session.js';
import { gradedSizes } from './grading.js';
import { similarAnswered, similarNames } from './similarlist.js';
import { KNIT_PANELS, actualState, panelMissing } from './ops.js';

// 0 is an answer. The same reading as `ask`: a box weighing 0 kg has
// been filled in.
const blank = (v) => v === '' || v == null;

// The two points every garment is measured at. PackagingSection draws
// the grid from its own copy of this list; the suite holds the two equal.
export const POMS = ['Lebar / Width', 'Tinggi / Length'];

export const ASKED = {
  // Not construction, here or on the yarn, nor tension: they are the same
  // on every style (fixed.js) and are never empty.
  measurements: ['gauge', 'matrix_construction',
    'based_body', 'bottom_type', 'bottom_rib',
    'similar_style_past', 'distressed', 'sleeve_category', 'sleeve_length',
    'length_category', 'ply', 'yarn_type'],
  // Packaging asks for the dimensions, the weight and the pieces per box
  // (MORE, below): the rest of it is set automatically (fixed.js).
  // Shipping asks for nothing: all of it but the note is set automatically
  // (hangtag.js, fixed.js, customs.js), and an empty note is not a gap.
  pricing: ['sample_price'],
};

export const MARKED = {
  yarn: ['material', 'total_ends', 'composition_care', 'color_sequence'],
  // On Yarn until 28 Dec 2026.
  operations: ['knit_minutes_dev'],
};
// All of them are filed under this one word in field_marks, whichever
// section draws them: moving a box must not undo the checks made on it.
const FILED = 'yarn';

/* What is stored for each point of measure, by size — built the way the
   grid builds it, last row wins, so the two cannot read one style two
   ways. */
const measured = (form) => {
  const map = {};
  for (const m of form.measurements || []) {
    if (!map[m.pom]) map[m.pom] = {};
    if (m.size) map[m.pom][m.size] = m.value_cm;
  }
  return map;
};

/* The top of Packaging: the S/M weight the other sizes follow, and a box for
   every point of measure at every size the garment is graded to. Is any of
   them empty? */
const unmeasured = (form) => {
  const sm = (form.sizes || []).find((x) => x.size === 'S/M');
  if (blank(sm?.weight_kg)) return true;
  const map = measured(form);
  return POMS.some((pom) => gradedSizes(form.no_xl)
    .some((size) => blank(map[pom]?.[size])));
};

/* ---- a colour's yarn lines: entered, then checked ----
   Asked for on 10 Dec 2026: "when the Colorways has no yarn line, mark it
   as Yellow. when entered, it goes white. then later for checker, it goes
   yellow." The Yarn section's rule on a list instead of a box, and ONE
   state for the colour's whole list: a BOM is right or wrong as a list —
   60/40 is not two figures somebody can check one at a time. */

// A number as the server will hand it back: "60", "60.0" and 60 are one
// answer, and a list must not read as edited because it was reloaded.
const figure = (v) => {
  if (blank(v) || String(v).trim() === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : String(v).trim();
};

/* The mark's key: the colour's name, as every other screen matches a
   colour (colorway_links, the photo routes, save_style). A colour with no
   name has no key, so it cannot be confirmed until it has one. */
export const bomKey = (cw) => String(cw?.name || '').trim().toUpperCase();

/**
 * What a colour's yarn lines SAY, as one text — the value a confirmation
 * is taken at, so a list edited since no longer matches the one that was
 * approved and wants a look again (migration 0050, `value`).
 *
 * Only what a save keeps: a line with no yarn is dropped by write_style,
 * and `note` is not stored at all. Order counts — it is the slot.
 */
export const bomSignature = (lines) => (lines || [])
  .filter((ln) => String(ln?.yarn ?? '').trim() !== '')
  .map((ln) => [String(ln.yarn).trim().toUpperCase(), figure(ln.percent),
    figure(ln.ends), String(ln.component || '').trim().toLowerCase()].join('|'))
  .join('\n');

/** empty | entered | wanted | confirmed, for this account (cellState). */
export const bomState = (cw, session, marks) => {
  const value = bomSignature(cw?.bom);
  const key = bomKey(cw);
  const mark = key
    ? marks?.find((m) => m.section === 'bom' && m.field === key) : null;
  // Nothing entered cannot be confirmed, whatever a stale mark says.
  const confirmed = !!mark && value !== '' && String(mark.value) === value;
  return cellState(session, { filled: value !== '', confirmed });
};

/** Are its similar styles still waiting for a yes? The approval is taken at
 *  what they say, so changing them asks for another (repo.SIMILAR_PENDING). */
export const similarWaits = (form, marks) => {
  if (!similarAnswered(form.similar_style_past)) return false;
  const mark = marks?.find(
    (m) => m.section === 'measurements' && m.field === 'similar_style_past');
  return !mark || String(mark.value) !== similarNames(form.similar_style_past).join('\n');
};

const MORE = {
  // Similar styles nobody has approved, for an account that approves.
  measurements: (form, session, marks) => canConfirm(session) && similarWaits(form, marks),
  // A colour with no name, one that was substituted and does not say
  // why, or one whose yarn lines are this account's turn: none entered,
  // or entered and not yet checked by the account that checks.
  bom: (form, session, marks) => (form.colorways || []).some(
    (cw) => blank(cw.name) || (!!cw.sub_to && blank(cw.sub_reason))
      || bomState(cw, session, marks) === 'wanted'),
  // An operation's Actual minutes: empty on an operation the style uses,
  // or entered and not yet checked by the account that checks. And a panel
  // the knitting minutes are still short of.
  operations: (form, session, marks) => (form.operations || []).some(
    (o) => actualState(o, session, marks) === 'wanted')
    || KNIT_PANELS.some(([key]) => panelMissing(form, key)),
  // The dimensions and the weight, and pieces per box, a box per size.
  packaging: (form) => unmeasured(form)
    || (form.sizes || []).some((x) => blank(x.pcs_per_box)),
  // A price is asked only where the style sells. The box for a channel
  // it does not go to is shut, and a shut box asks for nothing.
  pricing: (form) => (!!form.sell_000 && blank(form.wholesale_price))
    || (!!form.sell_sy && blank(form.retail_price)),
};

/* MarkedField's own reading: confirmed means confirmed AT THIS VALUE, so
   a figure edited since it was checked wants a look again. */
const markedWants = (keys, form, session, marks) => keys.some((key) => {
  const value = form[key];
  const mark = marks?.find((m) => m.section === FILED && m.field === key);
  const confirmed = !!mark && String(mark.value) === String(value ?? '');
  return cellState(session, { filled: !blank(value), confirmed }) === 'wanted';
});

/**
 * Is anything in this section yellow, for this account?
 *
 * A section the account cannot type in is never yellow, whatever is empty
 * in it: its boxes are shut and keep the app's grey (styles.css,
 * `.sec-body:disabled`), and a box you cannot type in is not asking.
 */
export const sectionWants = (key, form, { session = null, marks = null } = {}) => {
  if (!form) return false;
  if (!canEditSections(session)) {
    // One box in one section is open to an account that fills no section
    // in: a colour's name, on the BOM, for the operator (10 Dec 2026). It
    // is yellow while it is empty like any other box that account may
    // type in, so the button has to say so too. Nothing else in the
    // section asks that account for anything — the yarn lines are shut.
    return key === 'bom' && canNameColorways(session)
      && (form.colorways || []).some((cw) => blank(cw.name));
  }
  if ((ASKED[key] || []).some((k) => blank(form[k]))) return true;
  if (MARKED[key] && markedWants(MARKED[key], form, session, marks)) return true;
  return MORE[key] ? MORE[key](form, session, marks) : false;
};
