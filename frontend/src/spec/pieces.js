/**
 * Pola pieces: the panels a garment is knitted in, drawn to scale.
 *
 * Every piece is a closed outline of points [x, y, smooth] in cm, measured
 * from the piece's own top-left corner with y going down. The outline bends
 * through a smooth point (a Catmull-Rom curve); a corner stays sharp.
 *
 * A template turns a few numbers (lebar dada, tinggi, armhole…) into that
 * outline. A free shape is just the points, dragged by hand. The pieces
 * worked out from the spec use the same templates, so a piece from the spec
 * and one built from scratch are drawn, and edited, the same way.
 *
 * No DOM and no state here, so node can test it (frontend/test/spec.test.mjs).
 */
import { graded, num } from './grading.js';

export const PX_CM = 5; // on the pola sheet 1 cm is 5 drawing units

const r1 = (v) => Math.round(v * 10) / 10;
const S = (v) => r1(v * PX_CM);
const fin = Number.isFinite;

/*
 * A template's numbers: [key, label, default (cm, S/M), grading rule, factor].
 *   - The rule is a key of RULES in grading.js; null means every size is the
 *     same unless typed.
 *   - The factor scales the rule. A sleeve panel is twice the spec's flat
 *     "lebar tangan", so it grows twice the step.
 *   - `kind` says how the number is knitted: 'w' across the needles (jarum),
 *     'h' along the rows (baris).
 */
export const TEMPLATES = {
  body: {
    name: 'Body panel', sub: 'badan depan / belakang', title: 'BADAN', qty: '×1', grade: true,
    params: [
      ['chest', 'Lebar dada', 52, 'lebar', 1, 'w'],
      ['hem', 'Lebar bawah', 52, 'lebar', 1, 'w'],
      ['len', 'Tinggi', 62, 'tinggi', 1, 'h'],
      ['arm', 'Armhole', 21, 'armlurus', 1, 'h'],
      ['sh', 'Bahu ke bahu', 42, 'bahubahu', 1, 'w'],
      ['nw', 'Lebar leher', 17, 'leher', 1, 'w'],
      ['nd', 'Turun leher', 8, 'neckdrop', 1, 'h'],
      ['rib', 'Rib bawah', 6, 'rib', 1, 'h'],
    ],
    opts: [
      ['neck', 'Neck', [['round', 'Round'], ['v', 'V']]],
      ['cut', 'Armhole', [['setin', 'Set-in'], ['raglan', 'Raglan']]],
    ],
  },
  sleeve: {
    name: 'Sleeve', sub: 'tangan', title: 'TANGAN', qty: '×2', grade: true,
    params: [
      ['top', 'Lebar atas', 36, 'ltangan', 2, 'w'],
      ['cuff', 'Lebar manset', 20, 'lmanset', 2, 'w'],
      ['len', 'Panjang', 58, 'tangan', 1, 'h'],
      ['cap', 'Tinggi kop', 12, null, 1, 'h'],
      ['rib', 'Rib manset', 6, 'manset', 1, 'h'],
    ],
    opts: [['cut', 'Cut', [['setin', 'Set-in'], ['raglan', 'Raglan']]]],
  },
  band: {
    name: 'Neck band / collar', sub: 'plaket leher / kerah', title: 'PLAKET LEHER', qty: '×1', grade: true, rib: true,
    params: [
      ['len', 'Panjang', 40, null, 1, 'w'],
      ['h', 'Tinggi', 3, 'plaket', 1, 'h'],
    ],
  },
  placket: {
    name: 'Front placket', sub: 'plaket depan', title: 'PLAKET DEPAN', qty: '×2', grade: true, rib: true,
    params: [
      ['len', 'Panjang', 60, 'tinggi', 1, 'h'],
      ['h', 'Lebar', 3, null, 1, 'w'],
    ],
  },
  pocket: {
    name: 'Pocket', sub: 'saku', title: 'SAKU', qty: '×2', grade: false,
    params: [
      ['w', 'Lebar', 14, null, 1, 'w'],
      ['h', 'Tinggi', 15, null, 1, 'h'],
      ['rib', 'Rib atas', 2, null, 1, 'h'],
    ],
  },
  rect: {
    name: 'Rectangle', sub: 'persegi', title: 'PANEL', qty: '×1', grade: false,
    params: [['w', 'Lebar', 30, null, 1, 'w'], ['h', 'Tinggi', 20, null, 1, 'h']],
  },
  trap: {
    name: 'Trapezoid', sub: 'trapesium', title: 'PANEL', qty: '×1', grade: false,
    params: [
      ['top', 'Lebar atas', 24, null, 1, 'w'],
      ['bottom', 'Lebar bawah', 34, null, 1, 'w'],
      ['h', 'Tinggi', 24, null, 1, 'h'],
    ],
  },
  free: {
    name: 'Free shape', sub: 'bentuk bebas, tarik titiknya', title: 'PANEL', qty: '×1', grade: false,
    params: [],
    pts: [[0, 0, 0], [24, 0, 0], [30, 12, 1], [24, 24, 0], [0, 24, 0]],
  },
};
export const LIBRARY = ['body', 'sleeve', 'band', 'placket', 'pocket', 'rect', 'trap', 'free'];

export const paramDef = (tpl, key) => (TEMPLATES[tpl]?.params || []).find((p) => p[0] === key);

/** A new piece from the library, with the template's numbers filled in. */
export function newPiece(tpl, id, x, y) {
  const t = TEMPLATES[tpl];
  const p = {};
  for (const [k, , d] of t.params) p[k] = String(d);
  const o = {};
  for (const [k, , choices] of t.opts || []) o[k] = choices[0][0];
  return {
    id, kind: 'piece', tab: 'pola', tpl, name: t.title, qty: t.qty, note: '',
    x: r1(x), y: r1(y), p, ov: {}, o, grade: !!t.grade,
    pts: t.pts ? t.pts.map((q) => [...q]) : null,
  };
}

/**
 * One number of a piece in one size: { v, src }.
 *   src 'x' typed for that size by hand, 'm' typed (S/M or graded from it),
 *   'd' nothing typed, so the template's default stands in (shape only).
 */
export function paramValue(piece, key, size, c) {
  const def = paramDef(piece.tpl, key);
  const typed = piece.ov?.[size]?.[key];
  if (size !== 'S/M' && typed != null && String(typed).trim() !== '' && fin(num(typed))) {
    return { v: num(typed), src: 'x' };
  }
  const base = num(piece.p?.[key]);
  if (!fin(base)) return { v: def ? def[2] : 0, src: 'd' };
  if (size === 'S/M' || !piece.grade || !def || !def[3]) return { v: base, src: 'm' };
  const k = def[4] || 1;
  const g = graded({ type: def[3], value: base / k }, size, c);
  return fin(g.v) ? { v: g.v * k, src: 'm' } : { v: base, src: 'm' };
}

/* ---- geometry ---- */
function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u; const b = 3 * u * u * t; const cc = 3 * u * t * t; const d = t * t * t;
  return [a * p0[0] + b * p1[0] + cc * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + cc * p2[1] + d * p3[1]];
}

/** The Bezier control points of edge i -> i+1 (null for a straight edge). */
function edgeCtl(pts, i) {
  const n = pts.length;
  const at = (j) => pts[((j % n) + n) % n];
  const p0 = at(i - 1); const p1 = at(i); const p2 = at(i + 1); const p3 = at(i + 2);
  if (!p1[2] && !p2[2]) return null;
  const c1 = p1[2] ? [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6] : [p1[0], p1[1]];
  const c2 = p2[2] ? [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6] : [p2[0], p2[1]];
  return [c1, c2];
}

/** A closed outline of [x, y, smooth] points in cm, as an SVG path in drawing units. */
export function outlinePath(pts) {
  if (!pts || pts.length < 2) return '';
  let d = `M${S(pts[0][0])},${S(pts[0][1])}`;
  for (let i = 0; i < pts.length; i += 1) {
    const p2 = pts[(i + 1) % pts.length];
    const ctl = edgeCtl(pts, i);
    d += ctl
      ? ` C${S(ctl[0][0])},${S(ctl[0][1])} ${S(ctl[1][0])},${S(ctl[1][1])} ${S(p2[0])},${S(p2[1])}`
      : ` L${S(p2[0])},${S(p2[1])}`;
  }
  return `${d} Z`;
}

/** Edge i -> i+1 on its own, as an SVG path in drawing units. */
export function edgePath(pts, i) {
  const p1 = pts[i]; const p2 = pts[(i + 1) % pts.length];
  const ctl = edgeCtl(pts, i);
  return ctl
    ? `M${S(p1[0])},${S(p1[1])} C${S(ctl[0][0])},${S(ctl[0][1])} ${S(ctl[1][0])},${S(ctl[1][1])} ${S(p2[0])},${S(p2[1])}`
    : `M${S(p1[0])},${S(p1[1])} L${S(p2[0])},${S(p2[1])}`;
}

/** Each edge's length in cm and its middle point, curves included. */
export function edgeLengths(pts) {
  return pts.map((p1, i) => {
    const p2 = pts[(i + 1) % pts.length];
    const ctl = edgeCtl(pts, i);
    if (!ctl) {
      return { len: Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), mid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2] };
    }
    let len = 0; let prev = [p1[0], p1[1]];
    for (let k = 1; k <= 24; k += 1) {
      const q = bez(p1, ctl[0], ctl[1], p2, k / 24);
      len += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      prev = q;
    }
    return { len, mid: bez(p1, ctl[0], ctl[1], p2, 0.5) };
  });
}

export function bounds(pts) {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/* A dimension line, in drawing units: `key` names the number it shows,
   `kind` 'w' or 'h' how it is knitted (jarum or baris). */
const hdim = (x1, x2, y, key, kind, where, prefix) => ({
  x1: r1(x1), y1: r1(y), x2: r1(x2), y2: r1(y), tx: r1((x1 + x2) / 2),
  ty: r1(where === 'below' ? y + 15 : y - 6), rot: 0, key, kind, prefix,
});
const vdim = (x, y1, y2, key, kind, where, prefix) => ({
  x1: r1(x), y1: r1(y1), x2: r1(x), y2: r1(y2), tx: r1(where === 'left' ? x - 6 : x + 14),
  ty: r1((y1 + y2) / 2), rot: -90, key, kind, prefix,
});

function bodyGeom(v, o) {
  const W0 = Math.max(v.chest, v.hem); const cx = W0 / 2;
  const ch = v.chest / 2; const hh = v.hem / 2; const L = v.len;
  const raglan = o.cut === 'raglan';
  const A = Math.min(v.arm, L * 0.6);
  const Ay = raglan ? A + 2 : A;
  const sw = Math.min(v.sh, v.chest) / 2;
  const nw = Math.max(2, Math.min(v.nw, (raglan ? v.chest : v.sh) - 4) / 2);
  const nd = Math.min(v.nd, L * 0.5);
  const sl = 1.5;
  // Left neck point, down the left side to the hem; the right side mirrors it.
  const left = [[cx - nw, 0, 0]];
  if (raglan) left.push([cx - ch, Ay, 0]);
  else {
    const s0 = [cx - sw, sl]; const c1 = [cx - sw, A * 0.5]; const c2 = [cx - ch, A * 0.72]; const u = [cx - ch, A];
    left.push([...s0, 0], [...bez(s0, c1, c2, u, 0.4), 1], [...bez(s0, c1, c2, u, 0.8), 1], [...u, 0]);
  }
  left.push([cx - hh, L, 0]);
  const right = left.map(([x, y, s]) => [W0 - x, y, s]).reverse();
  const neck = o.neck === 'v'
    ? [[cx, nd, 0]]
    : [[cx + nw * 0.706, nd * 0.763, 1], [cx, nd, 1], [cx - nw * 0.706, nd * 0.763, 1]];
  const pts = [...left, ...right, ...neck];
  const rb = Math.min(v.rib, L * 0.3);
  const rt = ch + (hh - ch) * ((L - rb - Ay) / Math.max(L - Ay, 1));
  const rib = rb > 0 ? [[cx - rt, L - rb, 0], [cx + rt, L - rb, 0], [cx + hh, L, 0], [cx - hh, L, 0]] : null;
  const dims = [];
  dims.push(hdim(S(cx - nw), S(cx + nw), raglan ? -14 : -30, 'nw', 'w', 'above', 'leher '));
  if (!raglan) dims.push(hdim(S(cx - sw), S(cx + sw), -14, 'sh', 'w', 'above', 'bahu '));
  dims.push(vdim(S(cx), 0, S(nd), 'nd', 'h', 'right', ''));
  dims.push(hdim(S(cx - ch), S(cx + ch), S(Ay) + 22, 'chest', 'w', 'above', 'dada '));
  if (Math.abs(v.hem - v.chest) > 0.01) dims.push(hdim(S(cx - hh), S(cx + hh), S(L) + 14, 'hem', 'w', 'below', 'bawah '));
  dims.push(vdim(-18, 0, S(L), 'len', 'h', 'left', 'tinggi '));
  dims.push(vdim(S(W0) + 16, S(raglan ? 0 : sl), S(Ay), 'arm', 'h', 'right', raglan ? 'raglan ' : 'armhole '));
  if (rib) dims.push(vdim(S(W0) + 16, S(L - rb), S(L), 'rib', 'h', 'right', 'rib '));
  let extra = '';
  if (o.cardigan) extra += `<path class="sb-deco sb-cut" d="M${S(cx)},${S(nd)} L${S(cx)},${S(L)}"/>`;
  if (o.slit) {
    const sv = Math.min(o.slit, rb * 1.5 + 4);
    extra += `<path class="sb-deco" d="M${S(cx - hh) + 4},${S(L - sv)} L${S(cx - hh)},${S(L)} M${S(cx + hh) - 4},${S(L - sv)} L${S(cx + hh)},${S(L)}"/>`;
  }
  return { pts, rib, dims, extra, tx: S(cx), ty: S(Ay + (L - Ay) * 0.42) };
}

function sleeveGeom(v, o) {
  const Wt = v.top; const Wc = Math.min(v.cuff, Wt); const L = v.len;
  const cap = Math.max(0, Math.min(v.cap, L * 0.7));
  const lo = (Wt - Wc) / 2; const hi = (Wt + Wc) / 2;
  let pts;
  if (o.cut === 'raglan') {
    const f = Math.min(3, Wt / 4);
    pts = [[Wt / 2 - f, 0, 0], [Wt / 2 + f, 0, 0], [Wt, cap, 0], [hi, L, 0], [lo, L, 0], [0, cap, 0]];
  } else {
    pts = [[0, cap, 0], [Wt * 0.1675, cap * 0.256, 1], [Wt / 2, 0, 1], [Wt * 0.8325, cap * 0.256, 1], [Wt, cap, 0], [hi, L, 0], [lo, L, 0]];
  }
  const dims = [
    hdim(0, S(Wt), -14, 'top', 'w', 'above', 'atas '),
    vdim(-18, 0, S(L), 'len', 'h', 'left', 'panjang '),
    hdim(S(lo), S(hi), S(L) + 14, 'cuff', 'w', 'below', 'manset '),
    vdim(S(Wt) + 16, 0, S(cap), 'cap', 'h', 'right', 'kop '),
  ];
  let rib = null;
  if (v.rib > 0) {
    const r = Math.min(v.rib, L * 0.4);
    const xl = lo * ((L - r - cap) / Math.max(L - cap, 1));
    rib = [[xl, L - r, 0], [Wt - xl, L - r, 0], [hi, L, 0], [lo, L, 0]];
    dims.push(vdim(S(hi) + 16, S(L - r), S(L), 'rib', 'h', 'right', 'rib '));
  }
  return { pts, rib, dims, extra: '', tx: S(Wt / 2), ty: S(cap + (L - cap) * 0.38) };
}

function rectPts(w, h) { return [[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]]; }

function bandGeom(v) {
  const pts = rectPts(v.len, v.h);
  return {
    pts, rib: pts, extra: '', tx: S(v.len / 2), ty: -30, noteY: S(v.h) + 46,
    dims: [hdim(0, S(v.len), S(v.h) + 14, 'len', 'w', 'below', ''), vdim(S(v.len) + 16, 0, S(v.h), 'h', 'h', 'right', '')],
  };
}

function placketGeom(v) {
  const pts = rectPts(v.len, v.h);
  return {
    pts, rib: pts, extra: '', tx: S(v.len / 2), ty: -30, noteY: S(v.h) + 46,
    dims: [hdim(0, S(v.len), S(v.h) + 14, 'len', 'h', 'below', ''), vdim(S(v.len) + 16, 0, S(v.h), 'h', 'w', 'right', '')],
  };
}

function pocketGeom(v) {
  const r = Math.min(v.rib, v.h * 0.5);
  return {
    pts: rectPts(v.w, v.h), rib: r > 0 ? rectPts(v.w, r) : null, extra: '', tx: S(v.w / 2), ty: S(v.h * 0.62),
    dims: [hdim(0, S(v.w), S(v.h) + 14, 'w', 'w', 'below', ''), vdim(S(v.w) + 16, 0, S(v.h), 'h', 'h', 'right', '')],
  };
}

function rectGeom(v) {
  return {
    pts: rectPts(v.w, v.h), rib: null, extra: '', tx: S(v.w / 2), ty: S(v.h / 2),
    dims: [hdim(0, S(v.w), S(v.h) + 14, 'w', 'w', 'below', ''), vdim(S(v.w) + 16, 0, S(v.h), 'h', 'h', 'right', '')],
  };
}

function trapGeom(v) {
  const W0 = Math.max(v.top, v.bottom);
  const pts = [[(W0 - v.top) / 2, 0, 0], [(W0 + v.top) / 2, 0, 0], [(W0 + v.bottom) / 2, v.h, 0], [(W0 - v.bottom) / 2, v.h, 0]];
  return {
    pts, rib: null, extra: '', tx: S(W0 / 2), ty: S(v.h / 2),
    dims: [
      hdim(S((W0 - v.top) / 2), S((W0 + v.top) / 2), -14, 'top', 'w', 'above', 'atas '),
      hdim(S((W0 - v.bottom) / 2), S((W0 + v.bottom) / 2), S(v.h) + 14, 'bottom', 'w', 'below', 'bawah '),
      vdim(-18, 0, S(v.h), 'h', 'h', 'left', ''),
    ],
  };
}

/** A free shape's outline, with its overall width and height as dimensions. */
export function freeGeom(pts) {
  const b = bounds(pts);
  return {
    pts, rib: null, extra: '', tx: S((b.x0 + b.x1) / 2), ty: S((b.y0 + b.y1) / 2),
    dims: [
      hdim(S(b.x0), S(b.x1), S(b.y1) + 14, '@w', 'w', 'below', 'lebar '),
      vdim(S(b.x1) + 16, S(b.y0), S(b.y1), '@h', 'h', 'right', 'tinggi '),
    ],
    box: b,
  };
}

/** A template's outline from its numbers (cm) and options. */
export function templateGeom(tpl, v, o = {}) {
  if (tpl === 'body') return bodyGeom(v, o);
  if (tpl === 'sleeve') return sleeveGeom(v, o);
  if (tpl === 'band') return bandGeom(v);
  if (tpl === 'placket') return placketGeom(v);
  if (tpl === 'pocket') return pocketGeom(v);
  if (tpl === 'trap') return trapGeom(v);
  return rectGeom(v);
}
