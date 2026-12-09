/**
 * Size grading. Only S/M is measured; the rest follow it.
 *
 * The sheet says so in its own formulas: M/L is =S/M*1.1 and X/L is =M/L*1.1,
 * so 1.21 of S/M. X/S is the one that varies — both 0.9 and 0.92 appear, per
 * style, in every season — so the style carries its own factor.
 *
 * Shared because S/M is entered on the Matrix screen and the graded sizes are
 * shown on the Yarn screen; both need the same arithmetic. The Costing input
 * card grades the pre-component weight (pre_wt_kg) the same way: the sheet's
 * PRE COMPONENT WT column follows the same ratios on 99% of its rows.
 */
export const SIZE_ORDER = ['X/S', 'S/M', 'M/L', 'X/L'];

/**
 * The sizes a style is actually made in.
 *
 * Every style starts at X/S; the X/L box in the editor says where it stops.
 * Ticked — `no_xl` false, which is all 1,675 styles today — it runs to X/L;
 * unticked it stops at M/L and the Pricing Matrix card prints NO X/L.
 *
 * One list, so the readout beside the box and the measurement columns on the
 * Index Matrix cannot disagree about how many sizes a garment comes in.
 *
 * NOT read from style_sizes. That table holds weights and pieces per box, and
 * every one of its 834 rows is S/M — an artefact of the import, not a
 * statement that 834 garments are made in one size. Reading it is what left
 * the measurement grid with a single column on every style in the database.
 */
export const gradedSizes = (noXl) => (
  noXl ? SIZE_ORDER.filter((s) => s !== 'X/L') : [...SIZE_ORDER]);

const GRADE = { 'S/M': 1, 'M/L': 1.1, 'X/L': 1.21 };

export const gradeOf = (size, xsFactor) =>
  (size === 'X/S' ? Number(xsFactor) : GRADE[size]);

/** Sizes in the order the sizes table gives, falling back to SIZE_ORDER. */
export function orderSizes(sizes, order = SIZE_ORDER) {
  const seq = order && order.length ? order : SIZE_ORDER;
  return [...sizes].sort((a, b) => seq.indexOf(a.size) - seq.indexOf(b.size));
}

/**
 * Re-grade every size off S/M. Returns a new sizes array; it never mutates.
 *
 * Only ever called from an edit, never on load — some styles were adjusted by
 * hand in the sheet and recomputing them on open would quietly change them.
 */
export function regradeSizes(sizes, smValue, factor, key = 'weight_kg') {
  return sizes.map((x) => {
    if (x.size === 'S/M') return { ...x, [key]: smValue };
    if (smValue === '' || smValue == null) return { ...x, [key]: '' };
    const k = gradeOf(x.size, factor);
    if (!k) return x;
    return { ...x, [key]: Number((Number(smValue) * k).toFixed(5)) };
  });
}

/**
 * Pieces per box follow S/M too: two more in an X/S box, two fewer in M/L,
 * four fewer in X/L. Measured on the IM MASTER (4 Dec 2026, 1,443 styles):
 * 89%, 93% and 92% of rows. The rest are heavy pieces packed by hand, so a
 * size that does not follow is kept as typed until S/M is changed again.
 */
export const PCS_STEP = { 'X/S': 2, 'S/M': 0, 'M/L': -2, 'X/L': -4 };

export function regradePcs(sizes, smPcs) {
  return sizes.map((x) => {
    if (x.size === 'S/M') return { ...x, pcs_per_box: smPcs };
    if (smPcs === '' || smPcs == null) return { ...x, pcs_per_box: '' };
    const step = PCS_STEP[x.size];
    if (step == null) return x;
    return { ...x, pcs_per_box: Math.max(1, Math.round(Number(smPcs)) + step) };
  });
}

/** True when a size's pieces per box do not follow S/M — packed by hand. */
export function offPcs(sizes) {
  const sm = sizes.find((x) => x.size === 'S/M');
  const n = sm && sm.pcs_per_box !== '' && sm.pcs_per_box != null ? Number(sm.pcs_per_box) : null;
  if (n == null) return false;
  return sizes.some((x) => x.size !== 'S/M' && PCS_STEP[x.size] != null
    && x.pcs_per_box !== '' && x.pcs_per_box != null
    && Number(x.pcs_per_box) !== Math.max(1, n + PCS_STEP[x.size]));
}

/** True when a stored weight does not follow the ratios — a hand adjustment. */
export function offRatio(sizes, factor, key = 'weight_kg') {
  const sm = sizes.find((x) => x.size === 'S/M');
  const w = sm && sm[key] !== '' && sm[key] != null ? Number(sm[key]) : null;
  if (w == null) return false;
  return sizes.some((x) => {
    const k = gradeOf(x.size, factor);
    if (!k || x.size === 'S/M' || x[key] === '' || x[key] == null) return false;
    return Math.abs(Number(x[key]) - w * k) > 0.0005;
  });
}
