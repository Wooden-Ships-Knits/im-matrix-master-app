/**
 * Costing, as the screens show it: numbers, margins against the season's
 * targets, and what an estimate is.
 *
 * Every figure comes from the server (v_style_costing, migration 0039).
 * Nothing here costs anything; it only formats and compares.
 */

export const usd = (v, dp = 2) => {
  if (v == null) return '—';
  const n = Number(v);
  return `${n < 0 ? '−' : ''}$${Math.abs(n).toFixed(dp)}`;
};
// Rupiah as whole numbers, grouped the way the rest of the app groups
// (en-US): 67,268 — a dot would read as a decimal point next to the dollars.
export const idr = (v) => (v == null ? '—' : Math.round(Number(v)).toLocaleString('en-US'));
export const kg = (v) => (v == null ? '—' : Number(v).toFixed(3));
export const num = (v, dp = 2) => (v == null ? '—' : String(Number(Number(v).toFixed(dp))));
export const pct = (v, dp = 1) => (v == null ? '—' : `${(Number(v) * 100).toFixed(dp)}%`);

/**
 * Where a margin sits against the season's band: 'low' under the minimum,
 * 'high' over the maximum, 'ok' between, null when there is no margin or
 * no band. The target itself is shown, not judged: 49% against a 48% target
 * is fine; the band is what the sheet headers say is acceptable.
 */
export function band(margin, min, max) {
  if (margin == null) return null;
  const m = Number(margin);
  if (min != null && m < Number(min)) return 'low';
  if (max != null && m > Number(max)) return 'high';
  return min == null && max == null ? null : 'ok';
}

export const BAND_LABEL = { low: 'Below the minimum', ok: 'Within the band', high: 'Above the maximum' };

/** The margin a price typed on screen would give, before it is saved. */
export const marginAt = (cost, price) => (
  cost == null || price == null || price === '' || Number(price) === 0
    ? null : 1 - Number(cost) / Number(price));

// What the view calls each estimated input, in words.
export const ESTIMATED = {
  pre_wt: 'weight', dist_wt: 'distribution weight', fin_wt: 'finished weight', pcs: 'pcs / box',
  box: 'box', material: 'material', knit_min: 'knitting minutes', operations: 'operations',
  admin_pct: 'admin %', takehome: 'take-home price', duty_category: 'duty category',
  whls: 'WHLS price', retail: 'retail price',
};

export const FIELD_LABEL = {
  pre_component_wt_kg: 'Weight (pre-component)', finished_wt_kg: 'Finished weight',
  pcs_per_box: 'Pcs / box', box_length_cm: 'Box length', box_depth_cm: 'Box depth',
  box_height_cm: 'Box height', empty_box_wt_kg: 'Empty box', material_id: 'Material',
  knit_minutes: 'Knitting minutes', admin_pct: 'Admin %', finishing_home_price_idr: 'Take-home price',
  duty_category: 'Duty category', whls_line_price_usd: 'WHLS price',
  whls_retail_price_usd: 'Retail price',
};

export const fieldLabel = (f) => FIELD_LABEL[f] || (f.startsWith('op:') ? `Operation ${f.slice(3)}` : f);

/** Where an estimate came from, in one line. */
export function basisText(e) {
  const b = e.basis || {};
  if (b.from) return `${e.method}: ${b.from}`;
  if (b.group) {
    const where = b.season && b.season !== 'all' ? ` in ${b.season}` : '';
    return `${e.method}: ${b.n} styles alike by ${b.level} (${b.group})${where}`;
  }
  if (b.from_size) return `${e.method}: from ${b.from_size} × ${b.ratio}`;
  if (b.finished_kg != null) return `${e.method}: the style's own ${b.finished_kg} kg`;
  if (b.yarn) return `${e.method}: ${b.yarn} styles are category ${e.value}`;
  if (b.markup) return `${e.method}: WHLS $${b.whls} × ${b.markup}`;
  return e.method;
}

/** Landed and SY landed, as the season's recipe builds them, in words. */
const ROLE = {
  recv: 'receiving', extra: 'box + plastic', pack: 'packaging', duty: 'duty',
  duty_sy: 'duty (SY rate)', customs: 'customs', frt: 'DHL freight', outf: 'outgoing freight',
  offset: 'offset', flat: 'SY shipping',
};

export function recipeText(recipe, key) {
  const parts = (recipe && recipe[key]) || [];
  return parts.map((p, i) => {
    const sign = p.sign < 0 ? '−' : '+';
    const word = ROLE[p.role] || p.role;
    if (i === 0) return p.sign < 0 ? `− ${word}` : word;
    return ` ${sign} ${word}`;
  }).join('');
}

/** The finishing each channel sells this style with: FAF, FAH, or both / not said. */
export function chosenText(row) {
  const out = [];
  if (row.chosen_000) out.push('000');
  if (row.chosen_sy) out.push('SY');
  return out.length ? `sold ${row.variant} on ${out.join(' & ')}` : null;
}
