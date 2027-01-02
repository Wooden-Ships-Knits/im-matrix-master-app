/**
 * The Operations section's arithmetic, apart from its markup so it can be
 * run by the test rather than read.
 *
 * `minutes` is what the operation is given, the season's standard while it is
 * empty, and what the labour cost is built from. What it took when it was
 * timed (`actual_minutes`) is the Time Testing page's since 30 Dec 2026, and
 * nothing here reads it.
 */
const blank = (v) => v === '' || v == null;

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

/** Minutes this style set for itself, away from the season's standard. */
export const targetChanged = (o) => !blank(o.minutes)
  && o.default_minutes != null
  && Number(o.minutes) !== Number(o.default_minutes);

/**
 * The minutes the operation is given: its own, or the season's standard
 * while its box is empty. null where there is neither.
 */
export const targetOf = (o) => {
  if (!blank(o.minutes)) return Number(o.minutes);
  return o.default_minutes != null ? Number(o.default_minutes) : null;
};

/** The minutes of the style's operations, standards included. */
export const opsTotal = (rows) => (rows || []).reduce(
  (total, o) => total + (targetOf(o) ?? 0), 0);
