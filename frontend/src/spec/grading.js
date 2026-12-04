/**
 * Spec grading: X/S, M/L and X/L worked out from the S/M measurement.
 *
 * The steps are the dev team's "Grading St2" standard
 * (GRADING SWEATER/GRADING TEMPLATE & STANDARD GRADING.xls, notes dated 2015):
 *   - `up` is added per size going up: M/L = S/M + up, X/L = S/M + 2·up;
 *   - `down` is taken off for X/S, and is the same as `up` unless given.
 * A step can be a function of the S/M value and the sheet (sleeve length,
 * body length), and `up: null` means the standard has no rule, so every
 * size is typed by hand.
 *
 * Not the weight grading in ../grading.js: that one multiplies (M/L = S/M ×
 * 1.1), this one adds centimetres.
 *
 * Plain JS with no imports, so node can test it without a build
 * (frontend/test/spec.test.mjs).
 */
export const SIZES = ['X/S', 'S/M', 'M/L', 'X/L'];
export const STEP = { 'X/S': -1, 'S/M': 0, 'M/L': 1, 'X/L': 2 };

const ls = (c) => c.g.sleeve === 'ls';

/** grp: where it sits in the palette; o: how it is drawn (v, h, diagonal);
 * tol: [minus, plus] in cm; guess: not in the standard, kept flat. */
export const RULES = {
  tinggi: { name: 'Tinggi badan', grp: 'Body', o: 'v', tol: [1, 1],
    up: (v) => (v >= 63 ? 3.25 : 2.25), desc: '+2¼ per size, +3¼ when 63 cm or longer (std A)' },
  lebar: { name: 'Lebar badan / dada / pinggang', short: 'Lebar badan', grp: 'Body', o: 'h', tol: [0.5, 0.5],
    up: 2.5, desc: '+2½ per size (std B)' },
  bahubahu: { name: 'Bahu ke bahu', grp: 'Body', o: 'h', tol: [0.5, 0.5],
    up: 2.5, desc: '+2½ per size (std D)' },
  bahu: { name: 'Lebar bahu', grp: 'Body', o: 'h', tol: [0.5, 0.5],
    up: 1.25, desc: '+1¼ per size (std E)' },
  bahuturun: { name: 'Bahu turun', grp: 'Body', o: 'v', tol: [0.5, 0.5],
    up: 0, desc: 'same in every size (std N)' },
  relaxbody: { name: 'Relax body curve', short: 'Relax body', grp: 'Body', o: 'v', tol: [0.5, 0.5],
    up: (v, c) => (c.bodyLength >= 63 ? 2 : 1), desc: '+1 per size, +2 when the body is 63 cm or longer (std L1/L2)' },
  belahan: { name: 'Belahan (slit)', short: 'Belahan', grp: 'Body', o: 'v', tol: [0.5, 0.5],
    up: 0, desc: 'kept the same in every size; not in the standard', guess: true },
  leher: { name: 'Lebar leher', grp: 'Neck', o: 'h', tol: [0.5, 0.5],
    up: 0, desc: 'same in every size (std C)' },
  neckdrop: { name: 'Neck drop (turun leher depan)', short: 'Neck drop', grp: 'Neck', o: 'v', tol: [0.5, 0.5],
    up: (v) => (v >= 7.5 ? 1 : 0), desc: 'same up to 7¼ cm, +1 per size from 7½ cm (std M)' },
  turunleher: { name: 'Turun leher belakang', short: 'Turun leher blk', grp: 'Neck', o: 'v', tol: [0.5, 0.5],
    up: 0, desc: 'same in every size (std O)' },
  plaket: { name: 'Tinggi plaket leher', short: 'Tinggi plaket', grp: 'Neck', o: 'v', tol: [0.25, 0.25],
    up: 0, desc: 'kept the same in every size; not in the standard', guess: true },
  tangan: { name: 'Panjang tangan', grp: 'Sleeve', o: 'd', tol: [0.5, 0.5],
    up: (v, c) => (ls(c) ? 2 : 1), desc: '+2 per size for L/S, +1 for 3/4 and S/S (std F1/F2)' },
  ltangan: { name: 'Lebar tangan', grp: 'Sleeve', o: 'h', tol: [0.5, 0.5],
    up: 1.25, down: 1, desc: '+1¼ per size going up, −1 for X/S (std G)' },
  armlengkung: { name: 'Lengkungan armhole', short: 'Armhole lengkung', grp: 'Sleeve', o: 'v', tol: [0.5, 0.5],
    up: 1.25, desc: '+1¼ per size (std H)' },
  armlurus: { name: 'Lurus armhole', short: 'Armhole lurus', grp: 'Sleeve', o: 'v', tol: [0.5, 0.5],
    up: 1.25, desc: '+1¼ per size (std I)' },
  cb: { name: 'Center back (tengah belakang ke ujung tangan)', short: 'Center back', grp: 'Sleeve', o: 'd', tol: [1, 1],
    up: (v, c) => (ls(c) ? 3 : 2), desc: '+3 per size for L/S, +2 for 3/4 and S/S (std J1/J2)' },
  relaxarm: { name: 'Relax under arm', grp: 'Sleeve', o: 'd', tol: [0.5, 0.5],
    up: (v, c) => (ls(c) ? 2 : 1), desc: '+2 per size for L/S, +1 for 3/4 and S/S (std K1/K2)' },
  raglan: { name: 'Panjang raglan', grp: 'Sleeve', o: 'd', tol: [1, 1],
    up: (v, c) => (ls(c) ? 3.25 : 2.25), desc: '+3¼ per size for L/S, +2¼ for 3/4 and S/S (raglan E1/E2)' },
  rib: { name: 'Tinggi rib bawah', short: 'Rib bawah', grp: 'Rib', o: 'v', tol: [0.5, 0.5],
    up: (v) => (v > 10 ? 1 : 0), desc: 'same up to 10 cm, +1 per size above 10 cm (rib rule)' },
  manset: { name: 'Tinggi manset', grp: 'Rib', o: 'v', tol: [0.5, 0.5],
    up: (v) => (v > 10 ? 1 : 0), desc: 'same up to 10 cm, +1 per size above 10 cm (cuff rule)' },
  lmanset: { name: 'Lebar manset', grp: 'Rib', o: 'h', tol: [0.5, 0.5],
    up: 1.25, down: 0, desc: '+1¼ per size going up, X/S same as S/M (rib width rule)' },
  lain: { name: 'Other (type every size)', short: 'Other', grp: 'Other', o: 'h', tol: [0.5, 0.5],
    up: null, desc: 'no rule in the standard: type X/S, M/L and X/L yourself' },
};
export const GROUPS = ['Body', 'Neck', 'Sleeve', 'Rib', 'Other'];

const fin = Number.isFinite;

/** "41½", "41.5", "41,5", "41 1/2" -> 41.5; anything else -> NaN. */
export function num(s) {
  if (s === null || s === undefined) return NaN;
  if (typeof s === 'number') return s;
  const t = String(s).trim().replace(',', '.');
  if (!t) return NaN;
  const g = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
  let m = /^(\d+(?:\.\d+)?)?\s*([½¼¾])$/.exec(t);
  if (m) return (m[1] ? parseFloat(m[1]) : 0) + g[m[2]];
  m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (m) return +m[1] + +m[2] / +m[3];
  m = /^(\d+)\/(\d+)$/.exec(t);
  if (m) return +m[1] / +m[2];
  const v = Number(t);
  return fin(v) ? v : NaN;
}

/** 41.5 -> "41½": quarters, the way the paper spec writes them. */
export function fr(v) {
  if (!fin(v)) return '?';
  const neg = v < 0;
  const a = Math.abs(v);
  const q = Math.round(a * 4) / 4;
  if (Math.abs(q - a) > 0.01) return (neg ? '−' : '') + String(Math.round(a * 100) / 100);
  const i = Math.floor(q);
  const f = q - i;
  const g = f === 0.25 ? '¼' : f === 0.5 ? '½' : f === 0.75 ? '¾' : '';
  return (neg ? '−' : '') + (i === 0 && g ? g : String(i) + g);
}

/** What some steps depend on: the garment's parts and its body length. */
export function gradingContext(state) {
  const lengths = state.items
    .filter((i) => i.kind === 'pom' && i.type === 'tinggi')
    .map((i) => num(i.value)).filter(fin);
  return { g: state.garment, bodyLength: lengths.length ? Math.max(...lengths) : 0 };
}

export function stepFor(rule, v, c, down) {
  const s = down && rule.down !== undefined ? rule.down : rule.up;
  return typeof s === 'function' ? s(v, c) : s;
}

/**
 * A measurement's value in one size: { v, manual?, norule? }.
 * A size typed by hand (it.ov[size]) wins unless `auto` asks for the rule's.
 */
export function graded(it, size, c, auto = false) {
  const ov = it.ov ? it.ov[size] : undefined;
  if (!auto && size !== 'S/M' && ov != null && String(ov).trim() !== '') {
    return { v: num(ov), manual: true };
  }
  const v = num(it.value);
  if (!fin(v)) return { v: NaN };
  const k = STEP[size];
  if (!k) return { v };
  const rule = RULES[it.type];
  const s = rule ? stepFor(rule, v, c, k < 0) : null;
  if (s === null || s === undefined) return { v: NaN, norule: true };
  return { v: k < 0 ? v - s : v + k * s };
}

/* ---- letters: A, B … Z, then Z1, Z2 …, the way the paper spec runs ---- */
function letterKey(l) {
  const m = /^([A-Za-z]+)(\d*)$/.exec(l || '');
  return m ? [m[1].toUpperCase(), m[2] === '' ? -1 : +m[2]] : [`~${l || ''}`, 0];
}
export function cmpLetter(a, b) {
  const A = letterKey(a);
  const B = letterKey(b);
  if (A[0] !== B[0]) return (A[0].length - B[0].length) || (A[0] < B[0] ? -1 : 1);
  return A[1] - B[1];
}
export function* letterSeq() {
  for (let c = 65; c <= 90; c += 1) yield String.fromCharCode(c);
  for (let n = 1; n < 500; n += 1) yield `Z${n}`;
}
export function nextLetter(items) {
  const used = new Set(items.map((i) => i.letter).filter(Boolean));
  for (const l of letterSeq()) if (!used.has(l)) return l;
  return '';
}
