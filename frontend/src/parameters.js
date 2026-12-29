/**
 * The Parameter page's arithmetic (pages/Parameter.jsx): what is typed
 * against what is stored, and what a minute of work comes to.
 *
 * Figures travel as text. 0.0035 is stored, 0.35 is shown with a % beside
 * it, and moving the point on the text — rather than multiplying — is what
 * keeps 0.2875 from coming back as 28.749999999999996.
 */

/** Move the decimal point of a number written as text. */
export const shift = (said, places) => {
  const m = /^([-+]?)(\d*)\.?(\d*)$/.exec(String(said ?? '').trim());
  if (!m || (m[2] === '' && m[3] === '')) return String(said ?? '');
  const digits = m[2] + m[3];
  const at = m[2].length + places;
  const whole = at > 0 ? digits.padEnd(at, '0').slice(0, at) : '';
  const rest = at > 0 ? digits.slice(at) : '0'.repeat(-at) + digits;
  const left = whole.replace(/^0+(?=\d)/, '') || '0';
  const right = rest.replace(/0+$/, '');
  return (m[1] === '-' ? '-' : '') + left + (right ? `.${right}` : '');
};

export const shown = (field, stored) => (
  stored == null ? '' : field.pct ? shift(stored, 2) : String(stored));
export const stored = (field, typed) => {
  const t = String(typed ?? '').trim();
  return t === '' ? null : field.pct ? shift(t, -2) : t;
};

const same = (a, b) => (a == null || b == null ? a == b : Number(a) === Number(b));

/** The figures whose box says something other than what is stored. */
export const changedOf = (fields, values, draft) => fields.filter((f) => (
  f.key in draft && !same(stored(f, draft[f.key]), values[f.key] ?? null)));

/**
 * What an operation costs, in rupiah — the workbook's own formula:
 * =(26/60)*($FQ$55*$FQ$54). `perHour` is the labour rate times its
 * multiplier. null where there is nothing to work it out from.
 */
export const minutesIdr = (minutes, perHour) => {
  if (minutes == null || minutes === '' || perHour == null || perHour === '') return null;
  const v = (Number(minutes) / 60) * Number(perHour);
  return Number.isFinite(v) ? v : null;
};
