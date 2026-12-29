/**
 * The Operations section's arithmetic, apart from its markup so it can be
 * run by the test rather than read.
 *
 * An operation has two figures since 11 Dec 2026. `minutes` is the TARGET:
 * what the operation is given, and what the labour cost is built from.
 * `actual_minutes` is what it took when it was timed, typed in later.
 */
import { cellState } from './session.js';

const blank = (v) => v === '' || v == null;

// A figure as the server hands it back: numeric(8,2) comes home as "30.00",
// and 30, "30" and "30.00" are one answer. A confirmation is taken at this
// text, so a reload must not read as an edit.
const figure = (v) => (blank(v) || String(v).trim() === '' ? '' : String(Number(v)));

/* ---- the knitting, panel by panel ----
   Asked for on 28 Dec 2026: the total "cant be entered but rather a sum"
   of these five, and "for what is already written there let it be". So a
   style with no panel entered keeps the total it was given, and the first
   panel typed takes over from it. The database holds the same rule
   (migration 0058); this is so the screen shows it before the save. */
export const KNIT_PANELS = [
  ['knit_left_sleeve_min', 'Left sleeve panel'],
  ['knit_right_sleeve_min', 'Right sleeve panel'],
  ['knit_front_min', 'Front panel'],
  ['knit_back_min', 'Back panel'],
  ['knit_collar_min', 'Collar placket'],
];

/** Is the total this style's panels added up, and not a figure typed before? */
export const knitSummed = (form) => KNIT_PANELS.some(([key]) => !blank(form[key]));

/** The panels added up, to two places; '' while none is entered. */
export const knitSum = (form) => (knitSummed(form)
  ? Math.round(KNIT_PANELS.reduce((t, [key]) => t + Number(form[key] || 0), 0) * 100) / 100
  : '');

/**
 * What typing a panel changes: the panel, and the total with it. Emptying
 * the last one gives back the total typed before there were panels
 * (`knit_minutes_typed`, StyleEditor toForm), or nothing.
 */
export const knitPatch = (form, key, value) => {
  const next = { ...form, [key]: value };
  return {
    [key]: value,
    knit_minutes_dev: knitSummed(next) ? knitSum(next) : (form.knit_minutes_typed ?? ''),
  };
};

/**
 * Is this panel still to be entered? An empty one is, unless the style has
 * a total from before and no panel at all: that one is left alone. Once one
 * panel is in, the other four count too, because the total is short until
 * they are. 0 is an answer: the garment does not have that panel.
 */
export const panelMissing = (form, key) => blank(form[key])
  && (knitSummed(form) || blank(form.knit_minutes_dev));

/** The knitting as the time test timed it (backend/app/time_test.py): its
    minutes added up, and each panel with its own. null while there is none. */
export const knitTimed = (form) => {
  const list = form.knit_actuals || [];
  if (!list.length) return null;
  return {
    minutes: list.reduce((t, p) => t + Number(p.minutes), 0).toFixed(2),
    panels: list.map((p) => `${p.name} ${figure(p.minutes)}`).join(', '),
  };
};

/**
 * How many columns of operations the grid is ever drawn in (styles.css,
 * .ops-grid). The section writes one caption row per column and the
 * stylesheet hides the ones a narrower grid has no column for — the captions
 * are the first items of the same grid, so they stand over the boxes without
 * a second layout that could drift from the first.
 */
export const OPS_COLUMNS = 4;

/** A target this style set for itself, away from the season's standard. */
export const targetChanged = (o) => !blank(o.minutes)
  && o.default_minutes != null
  && Number(o.minutes) !== Number(o.default_minutes);

/**
 * The minutes the operation is given: its own Target, or the season's
 * standard while the Target is empty. null where there is neither.
 */
export const targetOf = (o) => {
  if (!blank(o.minutes)) return Number(o.minutes);
  return o.default_minutes != null ? Number(o.default_minutes) : null;
};

/** An operation this style uses: one given more than 0 minutes. */
export const inUse = (o) => (targetOf(o) ?? 0) > 0;

/**
 * The rows as a save sends them: an Actual that was not changed on this
 * screen is left out, and the server then leaves the stored one alone. The
 * time test writes Actuals while an editor stands open, and a save of that
 * editor must not put back what it was opened with.
 */
export const withTypedActuals = (rows, before) => {
  const was = new Map((before || []).map((o) => [o.code, figure(o.actual_minutes)]));
  return (rows || []).map((o) => {
    if (figure(o.actual_minutes) !== (was.get(o.code) ?? '')) return o;
    const { actual_minutes: _, ...rest } = o;
    return rest;
  });
};

/* ---- the Actual: entered, then checked ----
   Asked for on 11 Dec 2026: "when empty is yellow. when it fills by role
   editor, it goes white. then the checker/reviewer screen is yellow to do
   the confirmation." The Yarn section's rule, a box per operation, filed in
   field_marks under 'operations' with the operation's code.

   Empty is yellow only on an operation the style uses: fifteen of the
   twenty-four never happen to a given garment, and a box for one of them
   is not asking for anything. */

/** What a confirmation of this operation's Actual is taken at. */
export const actualValue = (o) => figure(o?.actual_minutes);

/** empty | entered | wanted | confirmed, for this account (cellState). */
export const actualState = (o, session, marks) => {
  const value = actualValue(o);
  const mark = marks?.find((m) => m.section === 'operations' && m.field === o.code);
  // Nothing entered cannot be confirmed, whatever a stale mark says.
  const confirmed = !!mark && value !== '' && String(mark.value) === value;
  const state = cellState(session, { filled: value !== '', confirmed });
  return state === 'wanted' && value === '' && !inUse(o) ? 'empty' : state;
};

/**
 * How far the Actual is from the Target, in minutes, to two places:
 * above 0 took longer, below 0 was faster. null when there is nothing to
 * compare — not timed, no target, or the two equal.
 */
export const actualGap = (o) => {
  const target = targetOf(o);
  if (blank(o.actual_minutes) || target == null) return null;
  const gap = Math.round((Number(o.actual_minutes) - target) * 100) / 100;
  return gap === 0 || Number.isNaN(gap) ? null : gap;
};

/**
 * The section's totals.
 *
 *   target  minutes the style is given, standard or its own
 *   actual  minutes of the operations timed so far
 *   timed   how many operations have an actual
 *   due     how many could: the ones this style uses, and any timed anyway
 *
 * `timed` of `due` is there because the actual total is of the operations
 * timed SO FAR. 61 minutes against a target of 88 is one fact when every
 * operation has been timed and another when two are still to come.
 */
export const opsTotals = (rows) => {
  const list = rows || [];
  const sum = (key) => list.reduce(
    (total, o) => total + (blank(o[key]) ? 0 : Number(o[key])), 0);
  const wasTimed = (o) => !blank(o.actual_minutes);
  return {
    target: list.reduce((total, o) => total + (targetOf(o) ?? 0), 0),
    actual: sum('actual_minutes'),
    timed: list.filter(wasTimed).length,
    due: list.filter((o) => wasTimed(o) || inUse(o)).length,
  };
};
