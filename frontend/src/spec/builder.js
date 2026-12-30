/**
 * The Spec & Pola editor: plain DOM and SVG, mounted into one element by
 * pages/Spec.jsx.
 *
 * Why not React components: while anything is dragged, the drawing is
 * redrawn on every pointer move from one mutable document, and undo keeps
 * whole-document snapshots. Here that is a few string templates and one
 * innerHTML. React would want the document copied on every move.
 *
 * The page owns loading and saving. This file owns the sheet while it is
 * open.
 *
 *   mountSpecBuilder(root, opts) -> { destroy, getDoc, replaceDoc, setSaveState }
 *     opts.doc         the sheet, or null for a new one
 *     opts.sticker     the style's SPEC sticker. When given, the sticker is
 *                      read-only and always the style's own.
 *     opts.tab         'spec' or 'pola', the tab to open on
 *     opts.loose       a sheet with no style: offers the worked example
 *     opts.related     the same garment's sheets in other seasons, to start from
 *     opts.readOnly    the sheet to look at: the sizes, the two tabs, the zoom,
 *                      Export and Print answer, and nothing else does
 *     opts.onChange()  after every change; the page reads getDoc() to save
 *     opts.onStartFrom(sheetId)  "start from another season's sheet"
 *
 * The prototype this grew from, with the reasoning behind the grading and
 * the letters, is in the spec-builder folder next to this repository.
 */
import './builder.css';
import {
  SIZES, RULES, GROUPS, num, fr, gradingContext, graded, cmpLetter, letterSeq, nextLetter,
} from './grading.js';
import {
  PX_CM, TEMPLATES, LIBRARY, paramDef, newPiece, paramValue, outlinePath, edgePath,
  edgeLengths, freeGeom, templateGeom,
} from './pieces.js';
import { STICKERS, exampleDoc } from './example.js';

const W = 1280; const H = 860; const MIDLINE = 640;
const VIEWS = {
  front: { x: 330, y: 230, title: 'FRONT · TAMPAK DEPAN' },
  back: { x: 950, y: 230, title: 'BACK · TAMPAK BELAKANG' },
};
const PARTS = [
  { key: 'body', name: 'Body', opts: [['pullover', 'Pullover'], ['cardigan', 'Cardigan']] },
  { key: 'neck', name: 'Neck', opts: [['crew', 'Crew'], ['v', 'V-neck'], ['mock', 'Mock'], ['turtle', 'Turtle']] },
  { key: 'sleeve', name: 'Sleeve length', opts: [['ls', 'L/S'], ['34', '3/4'], ['ss', 'S/S']] },
  { key: 'cut', name: 'Sleeve cut', opts: [['setin', 'Set-in'], ['raglan', 'Raglan']] },
  { key: 'hem', name: 'Hem', opts: [['rib', 'Rib'], ['slit', 'Rib + belahan']] },
  { key: 'cuff', name: 'Cuff', opts: [['rib', 'Rib'], ['none', 'None']] },
];
const PART_NAMES = { body: 'Body', neck: 'Neck', sleeve: 'Sleeve', cuff: 'Cuff', hem: 'Hem' };
const PENS = ['#111827', '#1d4ed8', '#dc2626', '#15803d'];
const NOTE_FONT = {
  hand: '14px "Marker Felt","Chalkboard SE","Bradley Hand","Segoe Print","Comic Sans MS",cursive',
  print: 'bold 12.5px "Arial Narrow","Helvetica Neue",Arial,sans-serif',
};
const VAL_FONT = 'bold 13.5px "Arial Narrow","Helvetica Neue",Arial,sans-serif';
const CAP_FONT = 'bold 10px "Arial Narrow","Helvetica Neue",Arial,sans-serif';
// Where the pieces worked out from the spec sit until somebody moves them.
const POS = {
  front: { x: 90, y: 130 }, back: { x: 470, y: 130 }, sleeve: { x: 860, y: 130 },
  neck: { x: 90, y: 660 }, placket: { x: 470, y: 660 },
};
const AUTO_IDS = ['front', 'back', 'sleeve', 'neck', 'placket'];

/* ---------- helpers ---------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const r1 = (v) => Math.round(v * 10) / 10;
const fin = Number.isFinite;
const rp = (q) => ({ x: r1(q.x), y: r1(q.y) });
const f2 = (p) => `${r1(p.x)},${r1(p.y)}`;
const S = (v) => r1(v * PX_CM);
const snap = (v, free) => (free ? r1(v) : Math.round(v * 2) / 2);   // ½ cm unless Alt
function today() {
  const d = new Date(); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return m ? `${d} ${MON[m - 1]} ${y}` : String(s);
}
let measureCtx = null;
function textW(s, font) {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(s).width;
}
function wrapPx(text, maxW, font) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (line && textW(t, font) > maxW) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

/* ---------- the document ---------- */
export function blankDoc() {
  return {
    v: 1, example: false, hand: true,
    header: { cat: '', season: '', content: '', gauge: '', style: '', no: '', channel: '', name: '' },
    garment: { body: 'pullover', neck: 'crew', sleeve: 'ls', cut: 'setin', hem: 'rib', cuff: 'rib' },
    items: [], pola: {}, polaHide: {}, gauge: { st: '', row: '' }, revisions: [], baseline: null,
  };
}

/** A pola started from scratch: the pieces worked out from the (empty) spec
 * would only be grey guesses, so they start hidden. */
export function scratchPolaDoc() {
  const d = blankDoc();
  for (const id of AUTO_IDS) d.polaHide[id] = true;
  return d;
}

export function normalizeDoc(s) {
  const b = blankDoc();
  const src = s && typeof s === 'object' ? s : {};
  const out = {
    ...b, ...src,
    header: { ...b.header, ...(src.header || {}) },
    garment: { ...b.garment, ...(src.garment || {}) },
    gauge: { ...b.gauge, ...(src.gauge || {}) },
  };
  out.items = (src.items || []).filter((i) => i && i.id && i.kind);
  for (const it of out.items) {
    it.tab = it.tab || 'spec';
    if (it.kind === 'pom') {
      it.ov = it.ov || {};
      it.lab = it.lab || { dx: 10, dy: -14 };
      if (!RULES[it.type]) it.type = 'lain';
      if (!fin(it.tm)) it.tm = 0.5;
      if (!fin(it.tp)) it.tp = 0.5;
    } else if (it.kind === 'piece') {
      it.tab = 'pola';
      if (!TEMPLATES[it.tpl]) it.tpl = 'rect';
      it.p = it.p || {}; it.ov = it.ov || {}; it.o = it.o || {};
      it.grade = !!it.grade;
      if (it.tpl === 'free' && !(Array.isArray(it.pts) && it.pts.length >= 3)) it.pts = clone(TEMPLATES.free.pts);
      if (it.tpl !== 'free') it.pts = null;
      it.name = it.name ?? TEMPLATES[it.tpl].title; it.qty = it.qty ?? '×1'; it.note = it.note ?? '';
      if (!fin(it.x)) it.x = 100;
      if (!fin(it.y)) it.y = 100;
    }
  }
  out.pola = src.pola || {};
  out.polaHide = src.polaHide || {};
  out.revisions = src.revisions || [];
  return out;
}

const pieceSig = (it) => JSON.stringify([it.tpl, it.p, it.ov, it.o, it.grade, it.pts]);

/** What a revision is compared against: every measurement's S/M value, every
 * pola piece's numbers, and the parts. */
export function snapshotBase(st) {
  const items = {}; const pieces = {};
  for (const it of st.items) {
    if (it.kind === 'pom') {
      items[it.id] = { letter: it.letter, name: it.caption || RULES[it.type]?.name || it.type, value: it.value };
    } else if (it.kind === 'piece') {
      pieces[it.id] = { name: it.name, sig: pieceSig(it), p: { ...it.p } };
    }
  }
  return { items, pieces, garment: clone(st.garment) };
}

export function exampleState() {
  const d = normalizeDoc(exampleDoc(blankDoc, uid));
  d.baseline = snapshotBase(d);
  return d;
}

/* ---------- drawing defs ---------- */
const RIBP = (id, rot) => `<pattern id="${id}" width="5" height="10" patternUnits="userSpaceOnUse"${rot ? ` patternTransform="rotate(${rot})"` : ''}><path d="M2.5,-2 V12" stroke="#9ca3af" stroke-width=".9"/></pattern>`;
const MARK = (id, colour, tick) => (tick
  ? `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M5,0 V10" stroke="${colour}" stroke-width="1.4"/></marker>`
  : `<marker id="${id}" viewBox="0 0 10 10" refX="9.6" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0.5,1.2 L9.6,5 L0.5,8.8" fill="none" stroke="${colour}" stroke-width="1.4"/></marker>`);
const DEFS = `<defs>${MARK('sb-arr', '#111827')}${MARK('sb-arrS', '#2f6b5c')}${MARK('sb-tick', '#2563eb', 1)}${MARK('sb-tickE', '#94a3b8', 1)}${MARK('sb-tickD', '#d97706', 1)}${MARK('sb-tickX', '#7c3aed', 1)}${RIBP('sb-ribV', 0)}${RIBP('sb-ribL60', 30)}${RIBP('sb-ribR60', -30)}${RIBP('sb-ribL40', 50)}${RIBP('sb-ribR40', -50)}</defs>`;

/* The garment, built from its parts. Units are the drawing's, not cm. */
const G = { NH: 38, SX: 112, SY: 16, AX: 118, AY: 120, HX: 116, HY: 330, RIB: 26 };
function neckDrop(g, back) { return back ? 10 : ({ crew: 34, v: 100, mock: 20, turtle: 20 }[g.neck] ?? 34); }
function neckSeam(g, back) { // from (NH,0) round the neckline to (-NH,0)
  const { NH } = G; const d = neckDrop(g, back);
  if (g.neck === 'v' && !back) return `L0,${d} L${-NH},0`;
  return `C${NH},${r1(d * 0.7)} ${r1(NH * 0.55)},${d} 0,${d} C${r1(-NH * 0.55)},${d} ${-NH},${r1(d * 0.7)} ${-NH},0`;
}
function bodyPath(g, back) {
  const { NH, SX, SY, AX, AY, HX, HY } = G; const neck = neckSeam(g, back);
  if (g.cut === 'raglan') return `M${-NH},0 L${-AX},${AY} L${-HX},${HY} L${HX},${HY} L${AX},${AY} L${NH},0 ${neck} Z`;
  return `M${-NH},0 L${-SX},${SY} C${-SX + 3},58 ${-AX + 2},98 ${-AX},${AY} L${-HX},${HY} L${HX},${HY} L${AX},${AY} C${AX - 2},98 ${SX - 3},58 ${SX},${SY} L${NH},0 ${neck} Z`;
}
function neckPart(g, back) {
  const { NH } = G; const d = neckDrop(g, back);
  if (g.neck === 'mock' || g.neck === 'turtle') {
    const h = g.neck === 'mock' ? 24 : 50;
    return { d: `M${-NH},0 L${-NH + 3},${-h} L${NH - 3},${-h} L${NH},0 ${neckSeam(g, back)} Z`, rib: true, fold: g.neck === 'turtle' ? -h / 2 : null };
  }
  const t = back ? 6 : 9; const o = 6;
  if (g.neck === 'v' && !back) return { d: `M${NH},0 L0,${d} L${-NH},0 L${-NH + o},-3 L0,${d - t - 6} L${NH - o},-3 Z` };
  const di = d - t;
  return { d: `M${NH},0 ${neckSeam(g, back)} L${-NH + o},-3 C${-NH + o},${r1(di * 0.6)} ${r1(-(NH - o) * 0.55)},${di} 0,${di} C${r1((NH - o) * 0.55)},${di} ${NH - o},${r1(di * 0.6)} ${NH - o},-3 Z` };
}
function sleeveGeom(g, side) { // side -1 = left on the drawing, +1 = right
  const Sp = { x: side * G.SX, y: G.SY }; const A = { x: side * G.AX, y: G.AY };
  const ss = g.sleeve === 'ss'; const ang = ss ? 40 : 60; const rad = (ang * Math.PI) / 180;
  const len = { ls: 262, 34: 178, ss: 70 }[g.sleeve] ?? 262; const hw = { ls: 25, 34: 31, ss: 46 }[g.sleeve] ?? 25;
  const d = { x: side * Math.cos(rad), y: Math.sin(rad) }; const p = { x: -side * d.y, y: side * d.x };
  const M = { x: (Sp.x + A.x) / 2, y: (Sp.y + A.y) / 2 }; const C = { x: M.x + d.x * len, y: M.y + d.y * len };
  const Co = { x: C.x - p.x * hw, y: C.y - p.y * hw }; const Ci = { x: C.x + p.x * hw, y: C.y + p.y * hw };
  const cl = g.cuff === 'rib' ? (ss ? 12 : 24) : 0;
  const Co2 = { x: Co.x + d.x * cl, y: Co.y + d.y * cl }; const Ci2 = { x: Ci.x + d.x * cl, y: Ci.y + d.y * cl };
  return { S: Sp, A, Co, Ci, Co2, Ci2, cl, ang };
}
function sleevePath(g, q, side) {
  const { AX, SX, NH, SY } = G;
  if (g.cut === 'raglan') {
    const N = { x: side * (NH + 1), y: 1 }; const T = { x: side * (SX - 6), y: SY + 4 };
    return `M${f2(N)} L${f2(T)} L${f2(q.Co)} L${f2(q.Ci)} L${f2(q.A)} Z`;
  }
  return `M${f2(q.S)} L${f2(q.Co)} L${f2(q.Ci)} L${f2(q.A)} C${side * (AX - 2)},98 ${side * (SX - 3)},58 ${f2(q.S)} Z`;
}

/* ---------- the editor ---------- */
export function mountSpecBuilder(root, opts = {}) {
  let state = normalizeDoc(opts.doc || blankDoc());
  const ui = {
    tab: opts.tab === 'pola' ? 'pola' : 'spec', size: 'S/M', tool: 'select',
    sel: null, part: null, piece: null, vtx: null, placing: null,
    pen: '#1d4ed8', zoom: 0, bannerHidden: false,
  };
  const locked = !!opts.sticker;
  const readOnly = !!opts.readOnly;
  const hist = { past: [], future: [] };
  let drag = null; let dragSpec = null; let typingCk = false; let statusT = 0;
  let printRoot = null; let printPage = null;

  root.innerHTML = `
<div class="sb${readOnly ? ' sb-read' : ''}">
  <header class="sb-top">
    <div class="sb-sticker" title="${locked ? 'The SPEC sticker, read from the style. Change the style to change it.' : 'The SPEC sticker'}">
      <input data-hk="cat" placeholder="CAT" style="width:42px">
      <input data-hk="season" placeholder="SEAS" style="width:50px">
      <input data-hk="content" placeholder="CONT" style="width:58px">
      <input data-hk="gauge" placeholder="GG" style="width:40px">
      <input data-hk="style" placeholder="STY" style="width:44px">
      <input data-hk="no" placeholder="#" style="width:50px">
      <select data-hk="channel"><option value="">channel?</option><option>000</option><option>000+SY</option><option>SY ONLY</option></select>
      <input data-hk="name" placeholder="STYLE NAME" class="sb-nm">
      <span class="sb-sz" data-el="stickerSize">- S/M</span>
    </div>
    <div class="sb-sizes" data-el="sizes"></div>
    <div class="sb-actions">
      <span class="sb-save" data-el="save"></span>
      <button type="button" class="sb-btn" data-act="undo" title="Undo (⌘Z)">↶</button>
      <button type="button" class="sb-btn" data-act="redo" title="Redo (⇧⌘Z)">↷</button>
      <button type="button" class="sb-btn" data-act="export" title="Download this sheet as a .json file">Export</button>
      <button type="button" class="sb-btn" data-act="import" title="Open a .json file exported before, in place of this sheet">Import</button>
      <input type="file" data-el="importFile" accept=".json,application/json" hidden>
      <button type="button" class="sb-btn sb-primary" data-act="print">Print A4</button>
    </div>
  </header>
  <div class="sb-main">
    <aside class="sb-left" data-el="left"></aside>
    <section class="sb-center">
      <div class="sb-tabs" data-el="tabs">
        <button type="button" data-tab="spec">Spec</button>
        <button type="button" data-tab="pola">Pola · parts</button>
        <span class="sb-status" data-el="status"></span>
        <span class="sb-zoom"><button type="button" data-zoom="-" title="Zoom out">−</button><span class="sb-zoomv" data-el="zoomv">Fit</span><button type="button" data-zoom="+" title="Zoom in">+</button><button type="button" data-zoom="fit">Fit</button></span>
      </div>
      <div data-el="banner"></div>
      <div class="sb-paper" data-el="paper"><svg class="sb-canvas" data-el="canvas" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div class="sb-hint" data-el="hint"></div>
    </section>
    <aside class="sb-right">
      <section data-el="inspector"></section>
      <section><h3 data-el="tableTitle"></h3><div data-el="mtable"></div></section>
      <section><h3>Revisions</h3><div data-el="revs"></div></section>
    </aside>
  </div>
</div>`;
  const E = {};
  root.querySelectorAll('[data-el]').forEach((n) => { E[n.dataset.el] = n; });
  const $$ = (sel, el = root) => el.querySelectorAll(sel);
  const byId = (id) => state.items.find((i) => i.id === id);
  const ctx = () => gradingContext(state);

  function applySticker() {
    if (locked) state.header = { ...state.header, ...opts.sticker };
  }
  applySticker();

  /* ---- saving is the page's; this only says something changed ---- */
  function changed() { if (opts.onChange && !readOnly) opts.onChange(); }
  function status(msg, bad) {
    E.status.textContent = msg;
    E.status.className = `sb-status${bad ? ' sb-bad' : ''}`;
    clearTimeout(statusT);
    if (!bad) statusT = setTimeout(() => { if (E.status.textContent === msg) E.status.textContent = ''; }, 4000);
  }

  /* ---- undo / redo: whole-document snapshots ---- */
  function checkpoint() {
    hist.past.push(JSON.stringify(state));
    if (hist.past.length > 200) hist.past.shift();
    hist.future.length = 0;
  }
  function jumped() {
    if (ui.sel && !byId(ui.sel)) ui.sel = null;
    ui.vtx = null;
    applySticker(); renderAll(); changed();
  }
  function undo() {
    if (!hist.past.length) { status('Nothing to undo'); return; }
    hist.future.push(JSON.stringify(state)); state = JSON.parse(hist.past.pop()); jumped();
  }
  function redo() {
    if (!hist.future.length) { status('Nothing to redo'); return; }
    hist.past.push(JSON.stringify(state)); state = JSON.parse(hist.future.pop()); jumped();
  }

  /* ---- letters ---- */
  function anchorOf(it) {
    if (it.kind === 'pom') return it.a;
    if (it.kind === 'stroke') return { x: it.pts[0][0], y: it.pts[0][1] };
    return { x: it.x, y: it.y };
  }
  function viewOf(it) { return it.tab === 'pola' ? 'pola' : (anchorOf(it).x < MIDLINE ? 'front' : 'back'); }
  function letterRange(view) {
    const ls = state.items
      .filter((i) => i.tab === 'spec' && i.letter && (i.kind === 'pom' || i.kind === 'note') && viewOf(i) === view)
      .map((i) => i.letter).sort(cmpLetter);
    if (!ls.length) return '';
    return ls.length === 1 ? ls[0] : `${ls[0]} – ${ls[ls.length - 1]}`;
  }

  /* ---- the garment drawing ---- */
  function garmentSVG(view, live) {
    const g = state.garment; const back = view === 'back'; const o = VIEWS[view];
    const on = (k) => (live && ui.part === k ? ' sb-on' : '');
    const P = (k, d, style) => `<path class="sb-pt${on(k)}" data-part="${k}" d="${d}"${style ? ` style="${style}"` : ''}/>`;
    let s = `<g transform="translate(${o.x},${o.y})">`;
    for (const side of [-1, 1]) {
      const q = sleeveGeom(g, side);
      s += P('sleeve', sleevePath(g, q, side));
      if (q.cl) s += P('cuff', `M${f2(q.Co)} L${f2(q.Co2)} L${f2(q.Ci2)} L${f2(q.Ci)} Z`, `fill:url(#sb-rib${side < 0 ? 'L' : 'R'}${q.ang})`);
    }
    s += P('body', bodyPath(g, back));
    s += P('hem', `M${-G.HX},${G.HY - G.RIB} L${G.HX},${G.HY - G.RIB} L${G.HX},${G.HY} L${-G.HX},${G.HY} Z`, 'fill:url(#sb-ribV)');
    if (g.hem === 'slit') s += `<path class="sb-deco" d="M${-G.HX},${G.HY - 18} L${-G.HX + 6},${G.HY} M${G.HX},${G.HY - 18} L${G.HX - 6},${G.HY}"/>`;
    if (!back && g.body === 'cardigan') {
      const top = neckDrop(g, false) + (g.neck === 'v' ? -2 : 2);
      s += P('body', `M-7,${top} L7,${top} L7,${G.HY} L-7,${G.HY} Z`);
      for (let y = top + 22; y < G.HY - 12; y += 44) s += `<circle class="sb-btn-dot" cx="0" cy="${y}" r="3.4"/>`;
    }
    const nk = neckPart(g, back);
    s += P('neck', nk.d, nk.rib ? 'fill:url(#sb-ribV)' : '');
    if (nk.fold != null) s += `<path class="sb-deco" d="M${-G.NH + 2},${nk.fold} L${G.NH - 2},${nk.fold}"/>`;
    if (!back && !nk.rib) s += `<path class="sb-deco sb-thin" d="M${-G.NH + 6},-3 Q0,9 ${G.NH - 6},-3"/>`;
    return `${s}</g>`;
  }

  /* ---- what sits on the drawing ---- */
  const circR = (l) => (!l ? 0 : l.length > 2 ? 12 : l.length > 1 ? 10.5 : 9);
  function circ(l, x, y) {
    if (!l) return '';
    return `<circle class="sb-ltr" cx="${r1(x)}" cy="${r1(y)}" r="${circR(l)}"/><text class="sb-ltr-t${l.length > 1 ? ' sb-sm' : ''}" x="${r1(x)}" y="${r1(y + 3.7)}" text-anchor="middle">${esc(l)}</text>`;
  }
  const hd = (h, p, cls = '') => `<circle class="sb-hd ${cls}" data-h="${h}" cx="${r1(p.x)}" cy="${r1(p.y)}" r="6"/>`;
  function pomMid(it) {
    return it.c
      ? { x: 0.25 * it.a.x + 0.5 * it.c.x + 0.25 * it.b.x, y: 0.25 * it.a.y + 0.5 * it.c.y + 0.25 * it.b.y }
      : { x: (it.a.x + it.b.x) / 2, y: (it.a.y + it.b.y) / 2 };
  }
  function pomPath(it) { return it.c ? `M${f2(it.a)} Q${f2(it.c)} ${f2(it.b)}` : `M${f2(it.a)} L${f2(it.b)}`; }
  function pomLabel(it, size, c) {
    const g = graded(it, size, c);
    if (!fin(g.v)) return { t: g.norule ? `type ${size}` : '?', cls: ' sb-miss' };
    return { t: `${fr(g.v)} (${fr(g.v - it.tm)}–${fr(g.v + it.tp)})`, cls: g.manual ? ' sb-man' : '' };
  }
  function pomSVG(it, sel, c, size) {
    const m = pomMid(it); const lx = r1(m.x + it.lab.dx); const ly = r1(m.y + it.lab.dy);
    const { t, cls } = pomLabel(it, size, c);
    const r = circR(it.letter) || 4; const end = !!it.lab.end;
    const tx = end ? -(r + 4) : r + 4; const anc = end ? 'end' : 'start';
    const tw = Math.max(it.caption ? textW(it.caption, CAP_FONT) : 0, textW(t, VAL_FONT)) + 4;
    const d = pomPath(it); const mk = sel ? 'sb-arrS' : 'sb-arr';
    let s = `<g class="sb-pom${sel ? ' sb-sel' : ''}" data-id="${it.id}"><path class="sb-hit" d="${d}"/><path class="sb-ln" d="${d}" marker-start="url(#${mk})" marker-end="url(#${mk})"/>`;
    if (Math.hypot(it.lab.dx, it.lab.dy) > 30) s += `<line class="sb-lead" x1="${r1(m.x)}" y1="${r1(m.y)}" x2="${lx}" y2="${ly}"/>`;
    s += `<g class="sb-lab" data-h="lab" transform="translate(${lx},${ly})"><rect class="sb-labhit" x="${r1(end ? -(r + 4 + tw) : -r)}" y="${it.caption ? -15 : -11}" width="${r1(tw + 2 * r + 4)}" height="${it.caption ? 31 : 22}"/>${circ(it.letter, 0, 0)}`;
    if (it.caption) s += `<text class="sb-cap" x="${tx}" y="-2.5" text-anchor="${anc}">${esc(it.caption)}</text><text class="sb-val${cls}" x="${tx}" y="11.5" text-anchor="${anc}">${esc(t)}</text>`;
    else s += `<text class="sb-val${cls}" x="${tx}" y="4.8" text-anchor="${anc}">${esc(t)}</text>`;
    s += '</g>';
    if (sel) { s += hd('a', it.a) + hd('b', it.b); if (it.c) s += hd('c', it.c, 'sb-ctl'); }
    return `${s}</g>`;
  }
  function noteSVG(it, sel) {
    const r = circR(it.letter); const hand = state.hand !== false; const font = hand ? NOTE_FONT.hand : NOTE_FONT.print;
    const lines = wrapPx(it.text || 'Type a note…', it.w, font);
    const lh = hand ? 16 : 15; const tx = r1(it.x + (r ? r + 6 : 0));
    let s = `<g class="sb-note${sel ? ' sb-sel' : ''}${it.text ? '' : ' sb-empty'}" data-id="${it.id}">`;
    if (it.anchor) s += `<line class="sb-lead2" x1="${it.x}" y1="${it.y}" x2="${it.anchor.x}" y2="${it.anchor.y}"/><circle class="sb-dot" cx="${it.anchor.x}" cy="${it.anchor.y}" r="2.6"/>`;
    s += `<rect class="sb-nhit" x="${r1(it.x - (r || 3) - 4)}" y="${r1(it.y - 13)}" width="${r1(it.w + (r ? 2 * r + 6 : 3) + 8)}" height="${lines.length * lh + 9}" rx="4"/>`;
    s += circ(it.letter, it.x, it.y - 1);
    s += `<text class="sb-nt ${hand ? 'sb-hand' : 'sb-print-t'}" x="${tx}" y="${r1(it.y + 4)}">${lines.map((l, i) => `<tspan x="${tx}" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('')}</text>`;
    if (sel) {
      if (it.anchor) s += hd('anc', it.anchor);
      s += `<rect class="sb-hd sb-sq sb-ew" data-h="nw" x="${r1(tx + it.w + 2)}" y="${r1(it.y - 7)}" width="7" height="14" rx="2"/>`;
    }
    return `${s}</g>`;
  }
  function stickerSVG(it, sel) {
    const { x, y, w, h } = it; const cx = r1(x + w / 2); const cy = r1(y + h / 2);
    let s = `<g class="sb-stk${sel ? ' sb-sel' : ''}" data-id="${it.id}">`;
    if (it.type === 'embro') s += `<ellipse class="sb-zone" cx="${cx}" cy="${cy}" rx="${r1(w / 2)}" ry="${r1(h / 2)}"/>`;
    else if (it.type === 'pocket') s += `<rect class="sb-pkt" x="${x}" y="${y}" width="${w}" height="${h}"/><rect class="sb-pkt" x="${x}" y="${y}" width="${w}" height="${r1(Math.min(10, h / 4))}" style="fill:url(#sb-ribV)"/>`;
    else if (it.type === 'label') s += `<rect class="sb-lbl" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    else if (it.type === 'ok' || it.type === 'no') s += `<rect class="sb-nhit" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`;
    else s += `<rect class="sb-zone" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    const ty = it.type === 'pocket' ? cy + 7 : cy + 4;
    s += `<text class="sb-stk-t sb-t-${esc(it.type)}" x="${cx}" y="${r1(ty)}" text-anchor="middle">${esc(it.text)}</text>`;
    if (sel) s += `<rect class="sb-hd sb-sq" data-h="rs" x="${r1(x + w - 5)}" y="${r1(y + h - 5)}" width="10" height="10"/>`;
    return `${s}</g>`;
  }
  function smooth(pts) {
    if (!pts.length) return '';
    let d = `M${pts[0][0]},${pts[0][1]}`;
    if (pts.length === 1) return `${d} l0.1,0.1`;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const [x, y] = pts[i]; const [x2, y2] = pts[i + 1];
      d += ` Q${x},${y} ${r1((x + x2) / 2)},${r1((y + y2) / 2)}`;
    }
    const l = pts[pts.length - 1];
    return `${d} L${l[0]},${l[1]}`;
  }
  function strokeSVG(it, sel) {
    const d = smooth(it.pts);
    return `<g class="sb-stroke${sel ? ' sb-sel' : ''}" data-id="${it.id}"><path class="sb-hit" d="${d}"/><path class="sb-pen" d="${d}" style="stroke:${esc(it.color)};stroke-width:${it.w}"/></g>`;
  }
  function itemsSVG(tab, o) {
    const order = { piece: -1, sticker: 0, stroke: 1, pom: 2, note: 3 }; const c = ctx();
    const isSel = (i) => (!o.print && i.id === ui.sel ? 1 : 0);
    return state.items.filter((i) => i.tab === tab)
      .sort((a, b) => (isSel(a) - isSel(b)) || (order[a.kind] - order[b.kind]))
      .map((it) => {
        const sel = !!isSel(it);
        if (it.kind === 'pom') return pomSVG(it, sel, c, o.size);
        if (it.kind === 'note') return noteSVG(it, sel);
        if (it.kind === 'sticker') return stickerSVG(it, sel);
        if (it.kind === 'stroke') return strokeSVG(it, sel);
        if (it.kind === 'piece') return pieceSVG(customModel(it, o.size, c), { x: it.x, y: it.y }, sel, o);
        return '';
      }).join('');
  }
  function specInner(o) {
    let s = '';
    for (const k of ['front', 'back']) {
      const v = VIEWS[k]; const rng = letterRange(k);
      s += `<text class="sb-vtitle" x="${v.x}" y="30" text-anchor="middle">${v.title}</text>`;
      if (rng) s += `<text class="sb-vsub" x="${v.x}" y="48" text-anchor="middle">UKURAN: ${esc(rng)}</text>`;
      s += garmentSVG(k, !o.print);
    }
    s += `<line class="sb-divider" x1="${MIDLINE}" y1="16" x2="${MIDLINE}" y2="${H - 16}"/>`;
    return s + itemsSVG('spec', o);
  }

  /* ---- pola: the pieces worked out from the spec ---- */
  const EST = (v) => ({ v, src: 'e' }); // worked out from other measurements
  const DEF = (v) => ({ v, src: 'd' }); // not measured: shape only
  function measure(type, view, size, c, pick) {
    let list = state.items.filter((i) => i.kind === 'pom' && i.tab === 'spec' && i.type === type);
    if (!list.length) return null;
    const mine = view ? list.filter((i) => viewOf(i) === view) : list;
    const src = mine.length ? 'm' : 'o';
    if (mine.length) list = mine;
    list = list.slice().sort((a, b) => Math.min(a.a.y, a.b.y) - Math.min(b.a.y, b.b.y));
    const it = pick === 'last' ? list[list.length - 1] : list[0];
    const v = graded(it, size, c).v;
    return fin(v) ? { v, src, letter: it.letter } : null;
  }
  function dimText(mv, kind) {
    if (!mv) return '';
    if (mv.src === 'd') return '? cm';
    let t = `${mv.src === 'm' || mv.src === 'x' ? '' : '≈'}${fr(mv.v)} cm`;
    const st = num(state.gauge.st); const rw = num(state.gauge.row);
    if (kind === 'w' && fin(st) && st > 0) t += ` · ${Math.round((mv.v * st) / 10)} jarum`;
    if (kind === 'h' && fin(rw) && rw > 0) t += ` · ${Math.round((mv.v * rw) / 10)} baris`;
    return t;
  }
  const dimCls = (mv) => ({ d: ' sb-d', m: '', x: ' sb-x' }[mv.src] ?? ' sb-e');
  function dimSVG(d, mv) {
    if (!mv) return '';
    const cls = dimCls(mv);
    const mk = { ' sb-d': 'sb-tickD', ' sb-e': 'sb-tickE', ' sb-x': 'sb-tickX' }[cls] || 'sb-tick';
    const tr = d.rot ? ` transform="rotate(${d.rot} ${d.tx} ${d.ty})"` : '';
    return `<line class="sb-dim${cls}" x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" marker-start="url(#${mk})" marker-end="url(#${mk})"/><text class="sb-dim-t${cls}" x="${d.tx}" y="${d.ty}" text-anchor="middle"${tr}>${esc(d.prefix + dimText(mv, d.kind))}</text>`;
  }
  function specPieces(size) {
    const c = ctx(); const g = state.garment; const out = [];
    const m = (t, view, pick) => measure(t, view, size, c, pick);
    let frontLen = null;
    for (const view of ['front', 'back']) {
      const chest = m('lebar', view, 'first') || DEF(52);
      const hem = m('lebar', view, 'last') || chest;
      let len = m('tinggi', view);
      if (len && len.src === 'o') len = EST(len.v + (view === 'back' ? 2 : -2));
      len = len || DEF(62);
      if (view === 'front') frontLen = len;
      const curve = m('armlengkung', view);
      const arm = m('armlurus', view) || (curve ? EST(curve.v * 0.92) : DEF(21));
      const sh = m('bahubahu', view) || DEF(Math.max(chest.v - 10, 30));
      const nw = m('leher', view) || DEF(17);
      const nd = view === 'front'
        ? (m('neckdrop', 'front') || DEF({ crew: 8, v: 20, mock: 5, turtle: 5 }[g.neck] ?? 8))
        : (m('turunleher', 'back') || DEF(2.5));
      const rib = m('rib', view) || DEF(6);
      const slit = g.hem === 'slit' ? (m('belahan', view) || DEF(4)) : null;
      const cardi = view === 'front' && g.body === 'cardigan';
      out.push({
        id: view, auto: true, tpl: 'body', title: view === 'front' ? 'BADAN DEPAN' : 'BADAN BELAKANG',
        qty: cardi ? '×2 · kiri + kanan, dibelah di tengah' : '×1',
        vals: { chest, hem, len, arm, sh, nw, nd, rib },
        o: { neck: g.neck === 'v' && view === 'front' ? 'v' : 'round', cut: g.cut, cardigan: cardi, slit: slit ? slit.v : 0 },
        note: slit ? `belahan ${dimText(slit, 'h')}` : '',
      });
    }
    const sh = m('bahubahu'); const armL = m('armlurus') || m('armlengkung');
    let len = m('tangan') || m('raglan');
    if (!len) {
      const cb = m('cb');
      len = cb ? EST(cb.v - (sh ? sh.v : 40) / 2) : DEF({ ls: 58, 34: 44, ss: 20 }[g.sleeve] ?? 58);
    }
    const lt = m('ltangan');
    const top = lt ? { ...lt, v: lt.v * 2 } : armL ? EST(armL.v * 2 * 0.9) : DEF(36);
    const lc = m('lmanset');
    const cuff = lc ? { ...lc, v: lc.v * 2 } : DEF(g.sleeve === 'ss' ? top.v * 0.85 : top.v * 0.5);
    const rib = g.cuff === 'rib' ? (m('manset') || DEF(g.sleeve === 'ss' ? 2.5 : 6)) : { v: 0, src: 'd' };
    const capv = Math.min(g.cut === 'raglan' ? (armL ? armL.v : 21) + 2 : (armL ? armL.v : 21) * 0.55, len.v * 0.7);
    out.push({
      id: 'sleeve', auto: true, tpl: 'sleeve', title: 'TANGAN', qty: '×2',
      vals: { top, cuff, len, cap: armL ? EST(capv) : DEF(capv), rib }, o: { cut: g.cut }, note: '',
    });
    const collar = g.neck === 'mock' || g.neck === 'turtle';
    const h = m('plaket') || DEF({ crew: 3, v: 3, mock: 7, turtle: 18 }[g.neck] ?? 3);
    out.push({
      id: 'neck', auto: true, tpl: 'band', title: collar ? 'KERAH' : 'PLAKET LEHER', qty: '×1',
      vals: { len: DEF(40), h }, o: {}, note: 'panjang ikut keliling leher (belum ada di spec)',
    });
    if (g.body === 'cardigan') {
      out.push({
        id: 'placket', auto: true, tpl: 'placket', title: 'PLAKET DEPAN', qty: '×2',
        vals: { len: frontLen, h: DEF(3) }, o: {}, note: '',
      });
    }
    return out;
  }
  const shownAuto = (size) => specPieces(size).filter((p) => !state.polaHide[p.id]);

  /* ---- pola: one piece, from the spec or from scratch ---- */
  function customModel(it, size, c) {
    if (it.tpl === 'free') return { id: it.id, tpl: 'free', pts: it.pts, title: it.name, qty: it.qty, note: it.note, vals: {}, o: it.o };
    const vals = {};
    for (const [k] of TEMPLATES[it.tpl].params) vals[k] = paramValue(it, k, size, c);
    return { id: it.id, tpl: it.tpl, title: it.name, qty: it.qty, note: it.note, vals, o: it.o };
  }
  function geomOf(m) {
    if (m.tpl === 'free') return freeGeom(m.pts);
    const v = {};
    for (const [k, mv] of Object.entries(m.vals)) v[k] = mv.v;
    return templateGeom(m.tpl, v, m.o || {});
  }
  function pieceSVG(m, pos, sel, o) {
    const geo = geomOf(m);
    const attr = m.auto ? `data-piece="${m.id}"` : `data-id="${m.id}"`;
    let s = `<g class="sb-piece${m.auto ? '' : ' sb-custom'}${sel ? ' sb-sel' : ''}" ${attr} transform="translate(${pos.x},${pos.y})">`;
    s += `<path class="sb-pc" d="${outlinePath(geo.pts)}"/>`;
    if (geo.rib) s += `<path class="sb-pc-rib" d="${outlinePath(geo.rib)}" style="fill:url(#sb-ribV)"/>`;
    s += geo.extra;
    for (const d of geo.dims) {
      const mv = d.key === '@w' ? { v: geo.box.x1 - geo.box.x0, src: 'm' }
        : d.key === '@h' ? { v: geo.box.y1 - geo.box.y0, src: 'm' } : m.vals[d.key];
      if (d.key === 'rib' && !(mv && mv.v > 0)) continue;
      s += dimSVG(d, mv);
    }
    s += `<text class="sb-pc-t" x="${geo.tx}" y="${geo.ty}" text-anchor="middle">${esc(m.title || '')}</text><text class="sb-pc-q" x="${geo.tx}" y="${r1(geo.ty + 16)}" text-anchor="middle">${esc(m.qty || '')}</text>`;
    if (m.note) s += `<text class="sb-pc-n" x="${geo.tx}" y="${r1(geo.noteY ?? geo.ty + 32)}" text-anchor="middle">${esc(m.note)}</text>`;
    if (sel && !o.print && m.tpl === 'free') {
      const pts = m.pts;
      s += pts.map((_, i) => `<path class="sb-edge" data-edge="${i}" d="${edgePath(pts, i)}"/>`).join('');
      s += edgeLengths(pts).map((e) => `<text class="sb-elen" x="${S(e.mid[0])}" y="${r1(S(e.mid[1]) - 5)}" text-anchor="middle">${fr(Math.round(e.len * 4) / 4)}</text>`).join('');
      s += pts.map((q, i) => `<circle class="sb-vx${q[2] ? ' sb-smooth' : ''}${ui.vtx === i ? ' sb-on' : ''}" data-vx="${i}" cx="${S(q[0])}" cy="${S(q[1])}" r="5.5"/>`).join('');
    }
    return `${s}</g>`;
  }
  function gridSVG() {
    let minor = ''; let major = '';
    for (let x = 0; x <= W; x += 25) (x % 50 ? (minor += `M${x},0V${H}`) : (major += `M${x},0V${H}`));
    for (let y = 0; y <= H; y += 25) (y % 50 ? (minor += `M0,${y}H${W}`) : (major += `M0,${y}H${W}`));
    return `<path class="sb-grid-minor" d="${minor}"/><path class="sb-grid-major" d="${major}"/>`;
  }
  function gaugeLine() {
    const st = num(state.gauge.st); const rw = num(state.gauge.row);
    if ((fin(st) && st > 0) || (fin(rw) && rw > 0)) {
      return `Gauge ${fin(st) ? fr(st) : '?'} jarum / 10 cm · ${fin(rw) ? fr(rw) : '?'} baris / 10 cm. Rough counts: check with the pola team.`;
    }
    return 'Add a gauge (jarum and baris per 10 cm) on the right to get needle and row counts.';
  }
  function polaInner(o) {
    let s = o.print ? '' : gridSVG();
    s += `<text class="sb-vtitle" x="40" y="36">POLA · ${esc(state.header.name || 'UNTITLED')} · ${esc(o.size)}</text>`;
    s += `<text class="sb-vsub" x="40" y="56">${esc(gaugeLine())}</text>`;
    s += '<text class="sb-vsub sb-light" x="40" y="74">Blue = measured · grey ≈ worked out from other measurements · orange ? = not measured yet · purple = typed for this size · 1 grid square = 5 cm</text>';
    s += shownAuto(o.size).map((p) => pieceSVG(p, state.pola[p.id] || POS[p.id], !o.print && ui.piece === p.id, o)).join('');
    return s + itemsSVG('pola', o);
  }

  /* ---- rendering ---- */
  function svgPt(e) {
    const svg = E.canvas; const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: q.x, y: q.y };
  }
  function renderCanvas() {
    const svg = E.canvas;
    svg.innerHTML = DEFS + (ui.tab === 'spec' ? specInner({ size: ui.size }) : polaInner({ size: ui.size }));
    svg.classList.toggle('sb-placing', !!ui.placing);
    svg.dataset.tool = ui.tool;
    svg.style.width = ui.zoom ? `${Math.round(W * ui.zoom)}px` : '100%';
  }
  function renderHeader() {
    for (const el of $$('[data-hk]')) {
      if (locked || readOnly) { if (el.tagName === 'SELECT') el.disabled = true; else el.readOnly = true; }
      if (document.activeElement !== el) el.value = state.header[el.dataset.hk] ?? '';
    }
    E.stickerSize.textContent = `- ${ui.size}`;
  }
  function renderSizes() {
    E.sizes.innerHTML = SIZES.map((s) => `<button type="button" data-size="${s}" class="${s === ui.size ? 'sb-on' : ''}">${s}${s === 'S/M' ? '<small>base</small>' : ''}</button>`).join('');
  }
  function stepLabel(r) {
    if (r.up === null) return 'manual';
    if (typeof r.up === 'function') return 'rule';
    return r.up === 0 ? '±0' : `+${fr(r.up)}`;
  }
  function paletteHTML() {
    const by = {};
    for (const [k, r] of Object.entries(RULES)) (by[r.grp] ||= []).push([k, r]);
    return GROUPS.filter((g) => by[g]).map((g) => `<div class="sb-pg"><div class="sb-pg-h">${g}</div>${by[g].map(([k, r]) => `<button type="button" class="sb-chip" draggable="true" data-kind="pom" data-type="${k}" title="${esc(`${r.name}: ${r.desc}`)}"><span class="sb-chip-n">${esc(r.short || r.name)}</span><span class="sb-chip-s">${esc(stepLabel(r))}</span></button>`).join('')}</div>`).join('');
  }
  function iconSVG(tpl) {
    const t = TEMPLATES[tpl];
    let geo;
    if (tpl === 'free') geo = freeGeom(t.pts);
    else {
      const v = {};
      for (const [k, , d] of t.params) v[k] = d;
      const o = {};
      for (const [k, , choices] of t.opts || []) o[k] = choices[0][0];
      geo = templateGeom(tpl, v, o);
    }
    const xs = geo.pts.map((p) => p[0]); const ys = geo.pts.map((p) => p[1]);
    const x0 = Math.min(...xs) * PX_CM; const y0 = Math.min(...ys) * PX_CM;
    const w = Math.max(...xs) * PX_CM - x0; const h = Math.max(...ys) * PX_CM - y0;
    const pad = Math.max(w, h) * 0.08; const sw = Math.max(w, h) / 18;
    return `<svg width="26" height="22" viewBox="${r1(x0 - pad)} ${r1(y0 - pad)} ${r1(w + 2 * pad)} ${r1(h + 2 * pad)}" aria-hidden="true"><path d="${outlinePath(geo.pts)}" fill="none" stroke="currentColor" stroke-width="${r1(sw)}" stroke-linejoin="round"/></svg>`;
  }
  function libraryHTML() {
    return `<div class="sb-chips">${LIBRARY.map((k) => {
      const t = TEMPLATES[k];
      return `<button type="button" class="sb-chip sb-wide" draggable="true" data-kind="piece" data-type="${k}" title="${esc(`${t.name}: ${t.sub}`)}"><span>${iconSVG(k)}</span><span class="sb-chip-n" style="flex:1">${esc(t.name)}<br><span class="sb-chip-s">${esc(t.sub)}</span></span></button>`;
    }).join('')}</div>`;
  }
  const marksHTML = () => `<section><h3>Notes &amp; marks</h3><div class="sb-chips">
    <button type="button" class="sb-chip" draggable="true" data-kind="note" data-type="note"><span class="sb-chip-n">Note</span><span class="sb-chip-s">${ui.tab === 'spec' ? 'next letter' : ''}</span></button>
    ${Object.entries(STICKERS).map(([k, s]) => `<button type="button" class="sb-chip" draggable="true" data-kind="sticker" data-type="${k}"><span class="sb-chip-n">${esc(s.name)}</span></button>`).join('')}
  </div></section>`;
  const toolsHTML = () => `<section><h3>Tools</h3>
    <div class="sb-seg"><button type="button" data-tool="select">Select</button><button type="button" data-tool="pen">Pen</button><button type="button" data-tool="erase">Eraser</button></div>
    <div class="sb-trow">Ink ${PENS.map((p) => `<button type="button" class="sb-sw" data-pen="${p}" style="background:${p}" title="${p}"></button>`).join('')}</div>
    <div class="sb-trow">Notes look <span class="sb-seg"><button type="button" data-hand="1">Handwritten</button><button type="button" data-hand="0">Print</button></span></div>
    ${ui.tab === 'spec' ? '<button type="button" class="sb-link" data-act="reletter">Re-letter A, B, C… in reading order</button>' : ''}
  </section>`;
  function renderLeft() {
    if (ui.tab === 'spec') {
      E.left.innerHTML = `<section><h3>Parts<small>Pick a style for each part, or click the part on the drawing</small></h3><div data-el="parts"></div></section>
        <section><h3>Measurements<small>Drag onto the drawing (or click, then click the drawing)</small></h3>${paletteHTML()}</section>${marksHTML()}${toolsHTML()}`;
    } else {
      E.left.innerHTML = `<section><h3>Pieces<small>Drag onto the sheet to build the pola from scratch (or click, then click the sheet)</small></h3>${libraryHTML()}</section>
        <section><h3>From the spec<small>Worked out from the measurements. Untick to hide; click one on the sheet to make it editable.</small></h3><ul class="sb-shows" data-el="shows"></ul></section>${marksHTML()}${toolsHTML()}`;
    }
    renderParts(); renderShows(); renderTools();
  }
  const partActive = (k) => ui.part === k || (ui.part === 'sleeve' && k === 'cut');
  function partRow(p, on) {
    return `<div class="sb-part${on ? ' sb-on' : ''}"><div class="sb-part-h">${p.name}</div><div class="sb-opts">${p.opts.map(([v, l]) => `<button type="button" class="sb-opt${state.garment[p.key] === v ? ' sb-on' : ''}" data-pk="${p.key}" data-pv="${v}">${l}</button>`).join('')}</div></div>`;
  }
  function renderParts() {
    const el = E.left.querySelector('[data-el=parts]');
    if (el) el.innerHTML = PARTS.map((p) => partRow(p, partActive(p.key))).join('');
  }
  function renderShows() {
    const el = E.left.querySelector('[data-el=shows]');
    if (!el) return;
    el.innerHTML = specPieces('S/M').map((p) => `<li><label class="sb-chk" style="margin:0"><input type="checkbox" data-show="${p.id}"${state.polaHide[p.id] ? '' : ' checked'}> ${esc(p.title)} <span class="sb-muted">${esc(p.qty.split(' ')[0])}</span></label></li>`).join('');
  }
  function renderTools() {
    for (const b of $$('[data-tool]')) b.classList.toggle('sb-on', b.dataset.tool === ui.tool);
    for (const b of $$('.sb-trow [data-pen]')) b.classList.toggle('sb-on', b.dataset.pen === ui.pen);
    for (const b of $$('[data-hand]')) b.classList.toggle('sb-on', (b.dataset.hand === '1') === (state.hand !== false));
    for (const b of $$('[data-tab]')) b.classList.toggle('sb-on', b.dataset.tab === ui.tab);
    for (const c of $$('.sb-chip')) {
      c.classList.toggle('sb-placing', !!ui.placing && ui.placing.kind === c.dataset.kind && ui.placing.type === c.dataset.type);
    }
    E.zoomv.textContent = `${Math.round((ui.zoom || E.paper.clientWidth / W) * 100)}%`;
    renderHint();
  }
  function renderHint() {
    const el = E.hint; const it = ui.sel ? byId(ui.sel) : null;
    if (ui.placing) {
      const p = ui.placing;
      const n = p.kind === 'pom' ? RULES[p.type].name : p.kind === 'note' ? 'a note' : p.kind === 'piece' ? TEMPLATES[p.type].name : STICKERS[p.type].name;
      el.innerHTML = `Click on the ${ui.tab === 'spec' ? 'drawing' : 'sheet'} to place <b>${esc(n)}</b> · <kbd>Esc</kbd> cancels`;
    } else if (ui.tool === 'pen') el.innerHTML = '<b>Pen</b>: draw anywhere, like on the paper spec. To delete a line, switch to Select and click it, or use the Eraser.';
    else if (ui.tool === 'erase') el.innerHTML = '<b>Eraser</b>: drag over pen lines to remove them.';
    else if (it && it.kind === 'piece' && it.tpl === 'free') el.innerHTML = 'Drag the round points to shape the piece (they snap to ½ cm; hold <kbd>Alt</kbd> for finer) · double-click an edge to add a point · <kbd>Del</kbd> removes the point you clicked';
    else if (ui.tab === 'spec') el.innerHTML = 'Click a part of the garment to change it · drag a measurement from the left onto the drawing · drag the round ends to fit · <kbd>Shift</kbd> keeps a line straight';
    else el.innerHTML = 'Drag pieces from the left to build the pola, then type their sizes on the right · the size picked on top is the one drawn · drag a piece to arrange the sheet';
  }
  function renderBanner() {
    const btn = (act, label, extra = '') => `<button type="button" class="sb-btn" data-act="${act}"${extra}>${label}</button>`;
    let h = '';
    if (state.example && !ui.bannerHidden) {
      h = `<div class="sb-banner"><span>Example copied from the photo of the <b>AUTUMN LEAF CREW CHUNKY · S/M</b> paper spec. The numbers were read off a phone photo, so check them against the paper.</span><span class="sb-banner-act">${btn('hide-banner', 'Hide')}</span></div>`;
    } else if (readOnly) {
      h = '';
    } else if (ui.tab === 'spec' && !state.items.some((i) => i.tab === 'spec' && i.kind !== 'stroke')) {
      const rel = (opts.related || []).slice(0, 3).map((r) => btn('from', `Start from ${esc(r.season || '')} · ${esc(r.name || r.title)}`, ` data-sheet="${r.sheet_id}"`)).join('');
      h = `<div class="sb-banner sb-info"><span>Empty spec. Pick the parts on the left, then drag measurements onto the drawing and type the S/M sizes.${rel ? ' Or start from the same garment in another season:' : ''}</span><span class="sb-banner-act">${rel}${opts.loose ? btn('example', 'Load the worked example') : ''}</span></div>`;
    } else if (ui.tab === 'pola' && !state.items.some((i) => i.kind === 'piece') && !shownAuto('S/M').length) {
      h = '<div class="sb-banner sb-info"><span>Build the pola from scratch: drag a piece from the left onto the sheet, then type its sizes on the right. The pieces worked out from the spec can be shown again on the left.</span></div>';
    }
    E.banner.innerHTML = h;
  }

  /* ---- the inspector ---- */
  function inspPom(it) {
    const r = RULES[it.type]; const c = ctx();
    const options = GROUPS.map((gp) => `<optgroup label="${gp}">${Object.entries(RULES).filter(([, x]) => x.grp === gp).map(([k, x]) => `<option value="${k}"${k === it.type ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
    const sizes = SIZES.map((s) => {
      if (s === 'S/M') return `<label class="sb-fld sb-base">S/M<input data-el2="value" data-f="value" value="${esc(it.value)}" inputmode="decimal" placeholder="cm"></label>`;
      const ov = it.ov[s] ?? ''; const a = graded(it, s, c, true);
      return `<label class="sb-fld">${s}<input data-f="ov" data-size="${s}" class="${String(ov).trim() ? 'sb-ov' : ''}" value="${esc(ov)}" inputmode="decimal" placeholder="${fin(a.v) ? fr(a.v) : a.norule ? 'type' : ''}"></label>`;
    }).join('');
    return `<div class="sb-ins-h"><span class="sb-badge">${esc(it.letter || '·')}</span>Measurement</div>
  <div class="sb-g2"><label class="sb-fld">Letter<input data-f="letter" value="${esc(it.letter)}" maxlength="4"></label><label class="sb-fld">Caption on drawing<input data-f="caption" value="${esc(it.caption)}" placeholder="TINGGI, RELAX…"></label></div>
  <label class="sb-fld">Point of measure<select data-f="type">${options}</select></label>
  <div class="sb-g4">${sizes}</div>
  <div class="sb-rule">Grading St2: ${esc(r.desc)}${r.guess ? '<span class="sb-tag">assumption</span>' : ''}<div class="sb-muted">X/S, M/L and X/L fill in from S/M. Type in a size to override it (purple).</div></div>
  <div class="sb-g2"><label class="sb-fld">Tolerance −<input data-f="tm" value="${fr(it.tm)}" inputmode="decimal"></label><label class="sb-fld">Tolerance +<input data-f="tp" value="${fr(it.tp)}" inputmode="decimal"></label></div>
  <label class="sb-chk"><input type="checkbox" data-f="curve"${it.c ? ' checked' : ''}> Curved line (ikut lengkungan)</label>
  <label class="sb-chk"><input type="checkbox" data-f="end"${it.lab.end ? ' checked' : ''}> Label text on the left</label>
  <button type="button" class="sb-danger" data-act="del">Delete measurement</button>`;
  }
  function inspNote(it) {
    return `<div class="sb-ins-h"><span class="sb-badge">${esc(it.letter || '·')}</span>Note</div>
  <label class="sb-fld">Letter <span class="sb-muted">(empty = general note)</span><input data-f="letter" value="${esc(it.letter)}" maxlength="4"></label>
  <label class="sb-fld">Text<textarea data-el2="text" data-f="text" placeholder="e.g. PLAKET LEHER TIDAK BOLEH BERGELOMBANG">${esc(it.text)}</textarea></label>
  <label class="sb-chk"><input type="checkbox" data-f="pointer"${it.anchor ? ' checked' : ''}> Arrow pointing at the drawing</label>
  <label class="sb-fld">Width<input type="range" min="80" max="480" step="10" data-f="w" value="${it.w}"></label>
  <button type="button" class="sb-danger" data-act="del">Delete note</button>`;
  }
  function inspSticker(it) {
    return `<div class="sb-ins-h">${esc(STICKERS[it.type]?.name || 'Mark')}</div>
  <label class="sb-fld">Text<input data-f="text" value="${esc(it.text)}"></label>
  <p class="sb-muted sb-small">Drag the corner square to resize.</p>
  <button type="button" class="sb-danger" data-act="del">Delete</button>`;
  }
  function inspStroke(it) {
    return `<div class="sb-ins-h">Pen line</div><div class="sb-trow">Ink ${PENS.map((p) => `<button type="button" class="sb-sw${it.color === p ? ' sb-on' : ''}" data-act="stroke-color" data-color="${p}" style="background:${p}"></button>`).join('')}</div><button type="button" class="sb-danger" data-act="del">Delete line</button>`;
  }
  function inspPart(k) {
    const tips = {
      body: 'Body measurements: tinggi, lebar badan / dada / pinggang, bahu ke bahu, relax body.',
      neck: 'Neck: lebar leher, neck drop, tinggi plaket leher.',
      sleeve: 'L/S vs 3/4 and S/S changes how panjang tangan, center back and relax under arm grade.',
      cuff: 'Cuff: tinggi and lebar manset. Rib up to 10 cm stays the same in every size.',
      hem: 'Hem: tinggi rib bawah and belahan.',
    };
    const rows = PARTS.filter((p) => p.key === k || (k === 'sleeve' && p.key === 'cut'));
    return `<div class="sb-ins-h">Part · ${esc(PART_NAMES[k] || k)}</div>${rows.map((p) => partRow(p, true)).join('')}<p class="sb-muted sb-small">${tips[k] || ''}</p>`;
  }
  function paramPlaceholder(it, key, size) {
    const mv = paramValue({ ...it, ov: {} }, key, size, ctx());
    return mv.src === 'd' ? '' : fr(mv.v);
  }
  function inspPiece(it) {
    const t = TEMPLATES[it.tpl];
    let body = '';
    if (it.tpl === 'free') {
      const geo = freeGeom(it.pts);
      const v = ui.vtx != null && it.pts[ui.vtx] ? it.pts[ui.vtx] : null;
      body = `<div class="sb-rule">${fr(geo.box.x1 - geo.box.x0)} × ${fr(geo.box.y1 - geo.box.y0)} cm, ${it.pts.length} points. The same in every size.<div class="sb-muted">Drag the round points on the sheet. Double-click an edge to add a point; a filled point is a curve, a hollow one a corner.</div></div>
      ${v ? `<div class="sb-g2"><label class="sb-fld">Point ${ui.vtx + 1} · x (cm)<input data-f="vx" value="${fr(v[0])}" inputmode="decimal"></label><label class="sb-fld">y (cm)<input data-f="vy" value="${fr(v[1])}" inputmode="decimal"></label></div>` : ''}
      <div class="sb-row-btns">${v ? `<button type="button" class="sb-btn" data-act="vsmooth">${v[2] ? 'Make it a corner' : 'Make it a curve'}</button><button type="button" class="sb-btn" data-act="vdel"${it.pts.length <= 3 ? ' disabled' : ''}>Delete point</button>` : '<span class="sb-muted sb-small">Click a point to change it.</span>'}</div>
      <div class="sb-row-btns"><button type="button" class="sb-btn" data-act="pflip">Flip left–right</button></div>`;
    } else {
      const rows = t.params.map(([k, label, , rule, factor]) => {
        const r = rule ? RULES[rule] : null;
        const tip = r ? `${r.name}${factor && factor !== 1 ? ` ×${factor}` : ''}: ${r.desc}` : 'No grading rule: the same in every size unless typed';
        const cells = SIZES.map((s) => {
          if (s === 'S/M') return `<td class="${ui.size === s ? 'sb-cur' : ''}"><input class="sb-base" data-f="pval" data-key="${k}" value="${esc(it.p[k] ?? '')}" inputmode="decimal" placeholder="cm"></td>`;
          const typed = it.ov?.[s]?.[k] ?? '';
          return `<td class="${ui.size === s ? 'sb-cur' : ''}"><input data-f="pov" data-size="${s}" data-key="${k}" class="${String(typed).trim() ? 'sb-ov' : ''}" value="${esc(typed)}" inputmode="decimal" placeholder="${paramPlaceholder(it, k, s)}"></td>`;
        }).join('');
        return `<tr><td class="sb-l" title="${esc(tip)}">${esc(label)}</td>${cells}</tr>`;
      }).join('');
      const optsH = (t.opts || []).map(([k, label, choices]) => `<label class="sb-fld">${esc(label)}<select data-f="popt" data-key="${k}">${choices.map(([v, l]) => `<option value="${v}"${(it.o[k] || choices[0][0]) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`).join('');
      body = `<table class="sb-pgrid"><thead><tr><th class="sb-l">cm</th>${SIZES.map((s) => `<th class="${ui.size === s ? 'sb-cur' : ''}">${s}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <label class="sb-chk"><input type="checkbox" data-f="pgrade"${it.grade ? ' checked' : ''}> Grade X/S, M/L, X/L from S/M (Grading St2)</label>
      <p class="sb-muted sb-small" style="margin:0 0 8px">Type S/M; the other sizes fill in. Type in a size to override it (purple). Hover a name for its rule.</p>
      ${optsH ? `<div class="sb-g2">${optsH}</div>` : ''}
      <div class="sb-row-btns"><button type="button" class="sb-btn" data-act="pfree" title="Turn the outline into points you can drag. The numbers stop driving it.">Edit the outline by hand</button></div>`;
    }
    return `<div class="sb-ins-h">Pola piece · ${esc(t.name)}</div>
  <div class="sb-g2"><label class="sb-fld">Name on the pola<input data-f="pname" value="${esc(it.name)}"></label><label class="sb-fld">Pieces<input data-f="pqty" value="${esc(it.qty)}" placeholder="×2"></label></div>
  ${body}
  <label class="sb-fld">Note on the piece<input data-f="pnote" value="${esc(it.note)}" placeholder="e.g. rib 1x1, tension 7"></label>
  <div class="sb-row-btns"><button type="button" class="sb-btn" data-act="pdup">Duplicate</button></div>
  <button type="button" class="sb-danger" data-act="del">Delete piece</button>`;
  }
  function inspPola() {
    const sel = ui.piece ? specPieces(ui.size).find((p) => p.id === ui.piece) : null;
    const gauge = `<div class="sb-ins-h">Pola · gauge</div>
  <div class="sb-g2"><label class="sb-fld">Jarum per 10 cm<input data-f="gst" value="${esc(state.gauge.st)}" inputmode="decimal" placeholder="e.g. 35"></label><label class="sb-fld">Baris per 10 cm<input data-f="grow" value="${esc(state.gauge.row)}" inputmode="decimal" placeholder="e.g. 48"></label></div>
  <p class="sb-muted sb-small">With a gauge every width shows jarum and every length shows baris. Rough: no shaping yet. The pola team's tension notation (e.g. "7/4.3–4.4 CM") still needs explaining before this can stand in for the paper pola.</p>`;
    if (!sel) return `${gauge}<p class="sb-muted sb-small">Click a piece on the sheet to see or change its sizes. Drag a piece from the left to start one from scratch.</p>`;
    const lines = geomOf(sel).dims.map((d) => {
      const mv = sel.vals[d.key];
      return mv && !(d.key === 'rib' && !(mv.v > 0)) ? `<li>${esc(d.prefix + dimText(mv, d.kind))}</li>` : '';
    }).join('');
    return `${gauge}<div class="sb-rule"><b>${esc(sel.title)}</b> ${esc(sel.qty)} · from the spec<ul>${lines}${sel.note ? `<li>${esc(sel.note)}</li>` : ''}</ul></div>
  <div class="sb-row-btns"><button type="button" class="sb-btn sb-primary" data-act="pcopy" title="An editable copy in its place, with the spec's numbers for every size">Make it editable</button><button type="button" class="sb-btn" data-act="phide">Hide</button></div>
  <p class="sb-muted sb-small">A piece from the spec follows the measurements. Make it editable to change its numbers or its outline by hand; the copy keeps today's sizes.</p>`;
  }
  function inspHelp() {
    return `<div class="sb-ins-h">How it works</div><div class="sb-help sb-small"><ol>
  <li><b>Parts</b> on the left: body, neck, sleeve, hem, cuff. Or click a part on the drawing.</li>
  <li><b>Drag a measurement</b> onto the drawing, drag its round ends to the right spots and type the S/M size. X/S, M/L, X/L and the tolerance fill in from the Grading St2 standard.</li>
  <li><b>Notes &amp; marks</b>: a note takes the next letter; intarsia / embro areas; ✓ benar / ✗ salah. The <b>Pen</b> draws freely, like on the paper.</li>
  <li><b>Pola · parts</b> breaks the garment into panels with their sizes, and builds a pola from scratch: drag pieces in and type their sizes.</li>
  <li><b>Save revision</b> when the spec changes: it lists what changed, like the SPEC &amp; POLA UPDATE sheet.</li></ol>
  <p class="sb-muted"><kbd>Del</kbd> delete · <kbd>⌘Z</kbd> undo · <kbd>⇧⌘Z</kbd> redo · <kbd>Esc</kbd> deselect · <kbd>P</kbd> pen · <kbd>V</kbd> select</p></div>`;
  }
  function renderInspector() {
    const it = ui.sel ? byId(ui.sel) : null;
    let h;
    if (it) {
      h = it.kind === 'pom' ? inspPom(it) : it.kind === 'note' ? inspNote(it)
        : it.kind === 'sticker' ? inspSticker(it) : it.kind === 'piece' ? inspPiece(it) : inspStroke(it);
    } else if (ui.tab === 'pola') h = inspPola();
    else if (ui.part) h = inspPart(ui.part);
    else h = inspHelp();
    E.inspector.innerHTML = h;
  }

  /* ---- the tables on the right ---- */
  function tableHTML(print) {
    const c = ctx(); const rows = state.items.filter((i) => i.kind === 'pom').sort((a, b) => cmpLetter(a.letter, b.letter));
    if (!rows.length) return print ? '' : `<p class="sb-muted sb-small">No measurements yet.${readOnly ? '' : ' Drag one from the left onto the drawing.'}</p>`;
    let h = `${print ? '<h4>Measurements (cm)</h4>' : ''}<table class="sb-mt"><thead><tr><th></th><th class="sb-l">Measure</th>${SIZES.map((s) => `<th class="${s === ui.size ? 'sb-cur' : ''}${s === 'S/M' ? ' sb-base' : ''}">${s}</th>`).join('')}<th>Tol</th></tr></thead><tbody>`;
    for (const it of rows) {
      const r = RULES[it.type];
      h += `<tr data-row="${it.id}" class="${!print && ui.sel === it.id ? 'sb-sel' : ''}"><td><span class="sb-lt">${esc(it.letter || '·')}</span></td><td class="sb-l">${esc(it.caption || r.short || r.name)}${it.caption && !print ? `<div class="sb-sub">${esc(r.short || r.name)}</div>` : ''}</td>`;
      for (const s of SIZES) {
        const g = graded(it, s, c);
        h += `<td class="${s === ui.size ? 'sb-cur' : ''}${g.manual ? ' sb-man' : ''}${fin(g.v) ? '' : ' sb-miss'}">${fin(g.v) ? fr(g.v) : g.norule ? 'type' : '–'}</td>`;
      }
      h += `<td class="sb-tol">${it.tm === it.tp ? `±${fr(it.tm)}` : `−${fr(it.tm)} +${fr(it.tp)}`}</td></tr>`;
    }
    return `${h}</tbody></table>`;
  }
  function piecesTableHTML(print) {
    const c = ctx();
    const groups = [];
    const bySize = Object.fromEntries(SIZES.map((s) => [s, Object.fromEntries(shownAuto(s).map((p) => [p.id, p]))]));
    for (const p of shownAuto('S/M')) groups.push({ key: p.id, auto: true, title: p.title, qty: p.qty, at: (s) => bySize[s][p.id], tpl: p.tpl });
    for (const it of state.items.filter((i) => i.kind === 'piece')) {
      groups.push({ key: it.id, auto: false, title: it.name, qty: it.qty, at: (s) => customModel(it, s, c), tpl: it.tpl });
    }
    if (!groups.length) return print ? '' : `<p class="sb-muted sb-small">No pieces yet.${readOnly ? '' : ' Drag one from the left onto the sheet.'}</p>`;
    const cell = (mv, s) => {
      if (!mv) return `<td class="${s === ui.size ? 'sb-cur' : ''}">–</td>`;
      const cls = mv.src === 'd' ? ' sb-dflt' : mv.src === 'x' ? ' sb-man' : '';
      return `<td class="${s === ui.size ? 'sb-cur' : ''}${cls}">${mv.src === 'd' ? '?' : (mv.src === 'e' || mv.src === 'o' ? '≈' : '') + fr(mv.v)}</td>`;
    };
    let h = `${print ? '<h4>Pieces (cm)</h4>' : ''}<table class="sb-mt"><thead><tr><th class="sb-l">Piece</th>${SIZES.map((s) => `<th class="${s === ui.size ? 'sb-cur' : ''}${s === 'S/M' ? ' sb-base' : ''}">${s}</th>`).join('')}</tr></thead><tbody>`;
    for (const g of groups) {
      const sel = !print && (g.auto ? ui.piece === g.key : ui.sel === g.key);
      h += `<tr class="sb-grp${sel ? ' sb-sel' : ''}" data-prow="${g.key}" data-auto="${g.auto ? 1 : 0}"><td colspan="5">${esc(g.title)} <span class="sb-muted">${esc(String(g.qty || '').split(' ')[0])}${g.auto ? ' · from the spec' : ''}</span></td></tr>`;
      if (g.tpl === 'free') {
        const b = freeGeom(g.at('S/M').pts).box;
        h += `<tr><td class="sb-l">Lebar × tinggi</td><td colspan="4">${fr(b.x1 - b.x0)} × ${fr(b.y1 - b.y0)} (every size)</td></tr>`;
        continue;
      }
      for (const [k, label] of TEMPLATES[g.tpl].params) {
        const vals = SIZES.map((s) => g.at(s)?.vals?.[k]);
        if (k === 'rib' && vals.every((v) => !v || !(v.v > 0))) continue;
        h += `<tr><td class="sb-l">${esc(label)}</td>${vals.map((mv, i) => cell(mv, SIZES[i])).join('')}</tr>`;
      }
    }
    return `${h}</tbody></table>`;
  }
  function renderTable() {
    E.tableTitle.textContent = ui.tab === 'spec' ? 'Measurements · all sizes' : 'Pieces · all sizes (cm)';
    E.mtable.innerHTML = ui.tab === 'spec' ? tableHTML(false) : piecesTableHTML(false);
  }

  /* ---- revisions: what changed and when, like the SPEC & POLA UPDATE sheet ---- */
  const fmtV = (v) => (fin(num(v)) ? fr(num(v)) : '–');
  const optName = (p, v) => (p.opts.find((o) => o[0] === v) || [v, v])[1];
  function pendingChanges() {
    const b = state.baseline;
    if (!b) return null;
    const out = []; const nm = (it) => it.caption || RULES[it.type]?.name || it.type;
    for (const it of state.items) {
      if (it.kind !== 'pom') continue;
      const o = b.items[it.id];
      if (!o) { out.push(`${it.letter} ${nm(it)}: new, ${fmtV(it.value)}`); continue; }
      const x = num(o.value); const y = num(it.value);
      if (!(x === y || (!fin(x) && !fin(y)))) out.push(`${it.letter} ${nm(it)}: ${fmtV(o.value)} → ${fmtV(it.value)}`);
    }
    for (const [id, o] of Object.entries(b.items)) if (!byId(id)) out.push(`${o.letter} ${o.name}: removed`);
    for (const p of PARTS) if (b.garment[p.key] !== state.garment[p.key]) out.push(`${p.name}: ${optName(p, b.garment[p.key])} → ${optName(p, state.garment[p.key])}`);
    const bp = b.pieces || {};
    for (const it of state.items) {
      if (it.kind !== 'piece') continue;
      const o = bp[it.id];
      if (!o) { out.push(`Pola: + ${it.name || 'piece'}`); continue; }
      if (o.sig === pieceSig(it)) continue;
      const diffs = Object.keys(it.p || {}).filter((k) => (o.p || {})[k] !== it.p[k])
        .map((k) => `${paramDef(it.tpl, k)?.[1] || k} ${fmtV(o.p[k])} → ${fmtV(it.p[k])}`);
      out.push(`Pola ${it.name}: ${diffs.length ? diffs.join(', ') : 'shape changed'}`);
    }
    for (const [id, o] of Object.entries(bp)) if (!byId(id)) out.push(`Pola: − ${o.name || 'piece'}`);
    return out;
  }
  function revisionsHTML(print) {
    const list = state.revisions.map((r) => `<li><b>${esc(fmtDate(r.date))}</b>${esc(r.note || '')}${r.changes && r.changes.length ? `<ul>${r.changes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`).join('');
    return `${print ? '<h4>Revisions</h4>' : ''}<ol class="sb-revs">${list || '<li class="sb-muted">No revisions yet.</li>'}</ol>`;
  }
  const revNote = () => E.revs.querySelector('[data-el2=revNote]');
  function renderRevisions() {
    const keep = revNote() ? revNote().value : ''; const pend = pendingChanges();
    const pendH = pend === null ? 'The first revision keeps today’s sheet as the starting point.'
      : pend.length ? `<b>Changed since the last revision:</b><ul>${pend.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : 'No changes since the last revision.';
    E.revs.innerHTML = `<div class="sb-rev-new"><input data-el2="revNote" placeholder="What changed and why (optional)"><button type="button" class="sb-btn" data-act="rev">Save revision</button></div>
  <div class="sb-pending">${pendH}</div>${revisionsHTML(false)}`;
    revNote().value = keep;
  }
  function saveRevision() {
    const note = revNote().value.trim(); const pend = pendingChanges();
    if (pend && !pend.length && !note) { status('Nothing changed since the last revision'); return; }
    checkpoint();
    state.revisions.unshift({ date: today(), note: note || (pend === null ? 'Spec created' : ''), changes: pend || [] });
    state.baseline = snapshotBase(state);
    revNote().value = '';
    renderRevisions(); changed(); status('Revision saved');
  }

  function renderAll() {
    renderHeader(); renderSizes(); renderParts(); renderShows(); renderTools(); renderBanner();
    renderCanvas(); renderInspector(); renderTable(); renderRevisions();
  }
  function switchTab(tab) {
    ui.tab = tab; ui.sel = null; ui.piece = null; ui.part = null; ui.placing = null; ui.vtx = null;
    renderLeft(); renderAll();
  }

  /* ---- actions ---- */
  function place(spec, p) {
    if (spec.kind === 'pom' && ui.tab !== 'spec') { status('Measurements go on the Spec drawing'); return; }
    if (spec.kind === 'piece' && ui.tab !== 'pola') { status('Pieces go on the Pola sheet'); return; }
    checkpoint();
    let it;
    if (spec.kind === 'pom') {
      const r = RULES[spec.type]; const L = 55; const { o } = r;
      const a = o === 'v' ? { x: p.x, y: p.y - L } : o === 'h' ? { x: p.x - L, y: p.y } : { x: p.x + 30, y: p.y - 48 };
      const b = o === 'v' ? { x: p.x, y: p.y + L } : o === 'h' ? { x: p.x + L, y: p.y } : { x: p.x - 30, y: p.y + 48 };
      it = {
        id: uid(), kind: 'pom', tab: 'spec', letter: nextLetter(state.items), type: spec.type, caption: '', value: '',
        tm: r.tol[0], tp: r.tol[1], ov: {}, a: rp(a), b: rp(b), c: null,
        lab: o === 'v' ? { dx: 12, dy: 0 } : { dx: -24, dy: -16 },
      };
    } else if (spec.kind === 'note') {
      it = { id: uid(), kind: 'note', tab: ui.tab, letter: ui.tab === 'spec' ? nextLetter(state.items) : '', x: r1(p.x), y: r1(p.y), w: 220, text: '', anchor: null };
    } else if (spec.kind === 'piece') {
      it = newPiece(spec.type, uid(), 0, 0);
      const box = freeGeomBox(customModel(it, 'S/M', ctx()));
      it.x = r1(p.x - S((box.x0 + box.x1) / 2)); it.y = r1(p.y - S((box.y0 + box.y1) / 2));
    } else {
      const st = STICKERS[spec.type];
      it = { id: uid(), kind: 'sticker', tab: ui.tab, type: spec.type, x: r1(p.x - st.w / 2), y: r1(p.y - st.h / 2), w: st.w, h: st.h, text: st.text };
    }
    state.items.push(it);
    ui.sel = it.id; ui.part = null; ui.piece = null; ui.vtx = null; ui.tool = 'select'; ui.placing = null;
    renderAll(); changed();
    const f = E.inspector.querySelector('[data-el2=value], [data-el2=text]');
    if (f) f.focus();
  }
  function freeGeomBox(m) { return freeGeom(geomOf(m).pts).box; }
  function deleteSel() {
    const it = ui.sel ? byId(ui.sel) : null;
    if (!it) return;
    if (it.kind === 'piece' && it.tpl === 'free' && ui.vtx != null) { deletePoint(it); return; }
    checkpoint();
    state.items = state.items.filter((i) => i.id !== ui.sel);
    ui.sel = null; ui.vtx = null;
    renderAll(); changed();
  }
  function deletePoint(it) {
    if (it.pts.length <= 3) { status('A piece needs at least three points'); return; }
    checkpoint();
    it.pts.splice(ui.vtx, 1);
    ui.vtx = null;
    renderCanvas(); renderInspector(); renderTable(); renderRevisions(); changed();
  }
  function reletter() {
    checkpoint();
    const pos = (i) => (i.kind === 'pom' ? { x: pomMid(i).x + i.lab.dx, y: pomMid(i).y + i.lab.dy } : { x: i.x, y: i.y });
    const list = state.items.filter((i) => i.tab === 'spec' && (i.kind === 'pom' || (i.kind === 'note' && i.letter)));
    list.sort((a, b) => {
      const va = viewOf(a) === 'front' ? 0 : 1; const vb = viewOf(b) === 'front' ? 0 : 1;
      if (va !== vb) return va - vb;
      const pa = pos(a); const pb = pos(b); const ra = Math.round(pa.y / 40); const rb = Math.round(pb.y / 40);
      return ra - rb || pa.x - pb.x;
    });
    const seq = letterSeq();
    for (const it of list) it.letter = seq.next().value;
    renderAll(); changed(); status('Letters redone in reading order');
  }
  /** An editable copy of a piece from the spec, with the spec's number for
   * every size, in the same place; the spec's own piece is hidden. */
  function makeEditable(id) {
    const at = Object.fromEntries(SIZES.map((s) => [s, specPieces(s).find((p) => p.id === id)]));
    const sm = at['S/M'];
    if (!sm) return;
    checkpoint();
    const pos = state.pola[id] || POS[id];
    const it = newPiece(sm.tpl, uid(), pos.x, pos.y);
    it.name = sm.title; it.qty = sm.qty; it.grade = true;
    it.o = { ...it.o, ...sm.o };
    for (const [k] of TEMPLATES[sm.tpl].params) {
      const mv = sm.vals[k];
      it.p[k] = mv && mv.src !== 'd' ? fr(mv.v) : '';
    }
    const c = ctx();
    for (const s of SIZES) {
      if (s === 'S/M') continue;
      for (const [k] of TEMPLATES[sm.tpl].params) {
        const want = at[s]?.vals[k];
        if (!want || want.src === 'd') continue;
        const got = paramValue(it, k, s, c);
        if (Math.abs(got.v - want.v) > 0.01) (it.ov[s] ||= {})[k] = fr(want.v);
      }
    }
    state.items.push(it);
    state.polaHide[id] = true;
    ui.piece = null; ui.sel = it.id; ui.vtx = null;
    renderAll(); changed(); status(`${sm.title} is editable now`);
  }
  function toFree(it) {
    const geo = geomOf(customModel(it, 'S/M', ctx()));
    checkpoint();
    it.pts = geo.pts.map(([x, y, sm]) => [r1(x), r1(y), sm ? 1 : 0]);
    it.tpl = 'free'; it.grade = false; it.ov = {};
    ui.vtx = null;
    renderAll(); changed(); status('Drag the points to change the outline');
  }
  function doExport() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(state.header.name || 'spec').replace(/[^\w\- ]+/g, '').trim() || 'spec'} - spec.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function replaceDoc(doc, msg) {
    checkpoint();
    state = normalizeDoc(doc);
    applySticker();
    ui.sel = null; ui.part = null; ui.piece = null; ui.vtx = null; ui.bannerHidden = false;
    renderLeft(); renderAll(); changed();
    if (msg) status(msg);
  }
  function onImport(e) {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      const s = JSON.parse(t);
      if (!s || s.v !== 1 || !Array.isArray(s.items)) throw new Error('not a Spec & Pola file');
      replaceDoc(s, `Opened ${f.name}. Undo brings the old sheet back.`);
    }).catch((err) => status(`Import failed: ${err.message}`, true)).finally(() => { e.target.value = ''; });
  }
  function stickerHTML(withSize) {
    const h = state.header;
    const cells = [h.cat, h.season, h.content, h.gauge, h.style, h.no, h.channel, (h.name || '') + (withSize ? ` - ${ui.size}` : '')];
    return `<table class="sb-psticker"><tr>${cells.map((x, i) => `<td class="${i === 7 ? 'sb-nm' : ''}">${esc(x)}</td>`).join('')}</tr></table>`;
  }
  function printDone() {
    document.body.classList.remove('sb-printing');
    if (printPage) { printPage.remove(); printPage = null; }
    if (printRoot) printRoot.innerHTML = '';
    window.removeEventListener('afterprint', printDone);
  }
  function doPrint() {
    const o = { size: ui.size, print: true };
    // The printed copy has its own ids: two <pattern id="sb-ribV"> in one
    // page and the print resolves url(#…) to the hidden one.
    const own = (html) => html.replace(/ id="/g, ' id="p-').replace(/url\(#/g, 'url(#p-');
    if (!printRoot) {
      printRoot = document.createElement('div');
      printRoot.className = 'sb-printroot';
      document.body.appendChild(printRoot);
    }
    const pieces = piecesTableHTML(true);
    printRoot.innerHTML = own(`<section class="sb-page">${stickerHTML(true)}<svg class="sb-psvg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${DEFS}${specInner(o)}</svg><div class="sb-pcols"><div>${tableHTML(true)}</div><div>${revisionsHTML(true)}</div></div></section>`
      + `<section class="sb-page">${stickerHTML(false)}<svg class="sb-psvg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${DEFS}${polaInner(o)}</svg>${pieces ? `<div class="sb-pcols" style="grid-template-columns:1fr"><div>${pieces}</div></div>` : ''}<p class="sb-pnote">Pola sizes for ${esc(ui.size)}. ≈ = worked out from other measurements, ? = not measured yet.</p></section>`);
    if (!printPage) {
      printPage = document.createElement('style');
      printPage.textContent = '@page { size: A4 portrait; margin: 8mm; }';
      document.head.appendChild(printPage);
    }
    document.body.classList.add('sb-printing');
    window.addEventListener('afterprint', printDone);
    setTimeout(() => window.print(), 60);
  }

  /* ---- pointer: move, handles, points, pen, eraser ---- */
  function eraseAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const g = el && el.closest ? el.closest('[data-id]') : null;
    if (!g) return;
    const it = byId(g.dataset.id);
    if (!it || it.kind !== 'stroke') return;
    if (!drag.erased) { checkpoint(); drag.erased = true; }
    state.items = state.items.filter((i) => i !== it);
    renderCanvas();
  }
  function onDown(e) {
    if (readOnly || e.button !== 0) return;
    // Every press re-renders the canvas, so the browser never fires dblclick:
    // a second press close in time and place counts as the double-click.
    const dbl = lastDown && e.timeStamp - lastDown.t < 400
      && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 6;
    lastDown = dbl ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (dbl && addPointAt(e)) return;
    const svg = E.canvas; const p = svgPt(e);
    if (ui.placing) { const spec = ui.placing; ui.placing = null; place(spec, p); return; }
    if (ui.tool === 'pen') {
      checkpoint();
      const s = { id: uid(), kind: 'stroke', tab: ui.tab, color: ui.pen, w: 2.2, pts: [[r1(p.x), r1(p.y)]] };
      state.items.push(s);
      drag = { mode: 'pen', id: s.id };
      svg.setPointerCapture(e.pointerId); renderCanvas(); return;
    }
    if (ui.tool === 'erase') { drag = { mode: 'erase', erased: false }; svg.setPointerCapture(e.pointerId); eraseAt(e); return; }
    const t = e.target;
    const iEl = t.closest('[data-id]'); const hEl = t.closest('[data-h]'); const vEl = t.closest('[data-vx]');
    const pcEl = t.closest('[data-piece]'); const ptEl = t.closest('[data-part]');
    if (iEl && byId(iEl.dataset.id)) {
      const it = byId(iEl.dataset.id); const changedSel = ui.sel !== it.id;
      ui.sel = it.id; ui.part = null; ui.piece = null;
      if (changedSel) ui.vtx = null;
      if (vEl && it.kind === 'piece') {
        ui.vtx = +vEl.dataset.vx;
        drag = { mode: 'vertex', id: it.id, i: ui.vtx, start: p, orig: [...it.pts[ui.vtx]], moved: false };
        renderInspector(); renderHint();
      } else {
        drag = { mode: hEl ? 'handle' : 'item', h: hEl ? hEl.dataset.h : null, id: it.id, start: p, orig: clone(it), moved: false };
        if (changedSel) { renderParts(); renderInspector(); renderTable(); renderHint(); }
      }
    } else if (pcEl) {
      const id = pcEl.dataset.piece;
      ui.piece = id; ui.sel = null; ui.part = null; ui.vtx = null;
      drag = { mode: 'piece', id, start: p, orig: clone(state.pola[id] || POS[id] || { x: 0, y: 0 }), moved: false };
      renderInspector(); renderTable(); renderHint();
    } else if (ptEl) {
      ui.part = ptEl.dataset.part; ui.sel = null; ui.piece = null; ui.vtx = null;
      renderParts(); renderInspector(); renderTable(); renderHint();
    } else if (ui.sel || ui.part || ui.piece) {
      ui.sel = null; ui.part = null; ui.piece = null; ui.vtx = null;
      renderParts(); renderInspector(); renderTable(); renderHint();
    }
    svg.setPointerCapture(e.pointerId);
    renderCanvas();
  }
  function onMove(e) {
    if (!drag) return;
    const p = svgPt(e);
    if (drag.mode === 'pen') {
      const s = byId(drag.id); const l = s.pts[s.pts.length - 1];
      if (Math.hypot(p.x - l[0], p.y - l[1]) >= 1.5) { s.pts.push([r1(p.x), r1(p.y)]); renderCanvas(); }
      return;
    }
    if (drag.mode === 'erase') { eraseAt(e); return; }
    const dx = p.x - drag.start.x; const dy = p.y - drag.start.y;
    if (!drag.moved) { if (Math.hypot(dx, dy) < 2) return; checkpoint(); drag.moved = true; }
    if (drag.mode === 'piece') { state.pola[drag.id] = { x: r1(drag.orig.x + dx), y: r1(drag.orig.y + dy) }; renderCanvas(); return; }
    const it = byId(drag.id); const o = drag.orig; const mv = (q) => ({ x: r1(q.x + dx), y: r1(q.y + dy) });
    if (!it) return;
    if (drag.mode === 'vertex') {
      it.pts[drag.i] = [snap(o[0] + dx / PX_CM, e.altKey), snap(o[1] + dy / PX_CM, e.altKey), o[2]];
      renderCanvas(); return;
    }
    if (drag.mode === 'item') {
      if (it.kind === 'pom') { it.a = mv(o.a); it.b = mv(o.b); if (o.c) it.c = mv(o.c); }
      else if (it.kind === 'stroke') it.pts = o.pts.map(([x, y]) => [r1(x + dx), r1(y + dy)]);
      else { it.x = r1(o.x + dx); it.y = r1(o.y + dy); }
    } else {
      const { h } = drag;
      if (h === 'a' || h === 'b') {
        const q = mv(o[h]);
        if (e.shiftKey) {
          const other = it[h === 'a' ? 'b' : 'a'];
          if (Math.abs(q.x - other.x) < Math.abs(q.y - other.y)) q.x = other.x; else q.y = other.y;
        }
        it[h] = q;
      } else if (h === 'c') it.c = mv(o.c);
      else if (h === 'lab') it.lab = { ...o.lab, dx: r1(o.lab.dx + dx), dy: r1(o.lab.dy + dy) };
      else if (h === 'anc') it.anchor = mv(o.anchor);
      else if (h === 'rs') { it.w = Math.max(16, r1(o.w + dx)); it.h = Math.max(12, r1(o.h + dy)); }
      else if (h === 'nw') it.w = Math.max(60, r1(o.w + dx));
    }
    renderCanvas();
  }
  function onUp() {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode === 'pen') {
      const s = byId(d.id);
      if (s && s.pts.length === 1) s.pts.push([s.pts[0][0] + 0.1, s.pts[0][1] + 0.1]);
      changed(); renderCanvas(); return;
    }
    if (d.moved || d.erased) {
      changed(); renderCanvas(); renderRevisions();
      if (d.mode === 'vertex') { renderInspector(); renderTable(); }
    }
  }
  let lastDown = null;
  function addPointAt(e) {
    const it = ui.sel ? byId(ui.sel) : null;
    if (!it || it.kind !== 'piece' || it.tpl !== 'free') return false;
    const edge = e.target.closest ? e.target.closest('[data-edge]') : null;
    if (!edge) return false;
    const i = +edge.dataset.edge; const p = svgPt(e);
    checkpoint();
    it.pts.splice(i + 1, 0, [snap((p.x - it.x) / PX_CM, e.altKey), snap((p.y - it.y) / PX_CM, e.altKey), 0]);
    ui.vtx = i + 1;
    renderCanvas(); renderInspector(); renderTable(); renderRevisions(); changed();
    return true;
  }

  /* ---- typing in the inspector ---- */
  function refreshPlaceholders(it) {
    const c = ctx();
    for (const el of $$('[data-f=ov]', E.inspector)) {
      const a = graded(it, el.dataset.size, c, true);
      el.placeholder = fin(a.v) ? fr(a.v) : a.norule ? 'type' : '';
    }
    for (const el of $$('[data-f=pov]', E.inspector)) el.placeholder = paramPlaceholder(it, el.dataset.key, el.dataset.size);
  }
  function onInspInput(e) {
    const { f } = e.target.dataset;
    if (!f) return;
    if (f === 'gst' || f === 'grow') {
      if (!typingCk) { checkpoint(); typingCk = true; }
      state.gauge[f === 'gst' ? 'st' : 'row'] = e.target.value;
      renderCanvas(); renderTable(); changed(); return;
    }
    const it = ui.sel ? byId(ui.sel) : null;
    const v = e.target.value;
    if (it && it.kind === 'piece') {
      if (!['pname', 'pqty', 'pnote', 'pval', 'pov', 'vx', 'vy'].includes(f)) return;
      if (!typingCk) { checkpoint(); typingCk = true; }
      if (f === 'pname') it.name = v;
      else if (f === 'pqty') it.qty = v;
      else if (f === 'pnote') it.note = v;
      else if (f === 'pval') it.p[e.target.dataset.key] = v;
      else if (f === 'pov') {
        const { size, key } = e.target.dataset;
        (it.ov[size] ||= {})[key] = v;
        e.target.classList.toggle('sb-ov', !!v.trim());
      } else if ((f === 'vx' || f === 'vy') && ui.vtx != null && it.pts[ui.vtx]) {
        const n = num(v);
        if (fin(n)) it.pts[ui.vtx][f === 'vx' ? 0 : 1] = n;
      }
      renderCanvas(); renderTable();
      if (f === 'pval') refreshPlaceholders(it);
      if (f === 'pval' || f === 'pov') renderRevisions();
      changed(); return;
    }
    if (!it || !['letter', 'caption', 'value', 'ov', 'tm', 'tp', 'text', 'w'].includes(f)) return;
    if (!typingCk) { checkpoint(); typingCk = true; }
    if (f === 'letter') {
      it.letter = v.toUpperCase().replace(/\s+/g, '');
      const b = E.inspector.querySelector('.sb-badge');
      if (b) b.textContent = it.letter || '·';
    } else if (f === 'caption') it.caption = v;
    else if (f === 'value') it.value = v;
    else if (f === 'ov') { it.ov[e.target.dataset.size] = v; e.target.classList.toggle('sb-ov', !!v.trim()); }
    else if (f === 'tm' || f === 'tp') { const n = num(v); if (fin(n)) it[f] = n; }
    else if (f === 'text') it.text = v;
    else if (f === 'w') it.w = +v;
    renderCanvas(); renderTable();
    if (f === 'value' || f === 'caption' || f === 'letter') renderRevisions();
    if (f === 'value') refreshPlaceholders(it);
    changed();
  }
  function onInspChange(e) {
    const { f } = e.target.dataset; const it = ui.sel ? byId(ui.sel) : null;
    if (!f || !it) return;
    if (f === 'type') {
      checkpoint(); it.type = e.target.value;
      const r = RULES[it.type]; it.tm = r.tol[0]; it.tp = r.tol[1];
      renderAll(); changed();
    } else if (f === 'curve') {
      checkpoint();
      if (e.target.checked) {
        const m = { x: (it.a.x + it.b.x) / 2, y: (it.a.y + it.b.y) / 2 };
        const dx = it.b.x - it.a.x; const dy = it.b.y - it.a.y; const L = Math.hypot(dx, dy) || 1;
        it.c = { x: r1(m.x - (dy / L) * 24), y: r1(m.y + (dx / L) * 24) };
      } else it.c = null;
      renderCanvas(); changed();
    } else if (f === 'end') { checkpoint(); it.lab.end = e.target.checked; renderCanvas(); changed(); }
    else if (f === 'pointer') { checkpoint(); it.anchor = e.target.checked ? { x: r1(it.x + 40), y: r1(it.y + 60) } : null; renderCanvas(); changed(); }
    else if (f === 'popt') { checkpoint(); it.o = { ...it.o, [e.target.dataset.key]: e.target.value }; renderCanvas(); renderTable(); renderRevisions(); changed(); }
    else if (f === 'pgrade') { checkpoint(); it.grade = e.target.checked; renderCanvas(); renderInspector(); renderTable(); renderRevisions(); changed(); }
  }

  /* ---- wiring ---- */
  const onHeaderInput = (e) => {
    const el = e.target;
    if (!el.dataset.hk || locked) return;
    if (!typingCk) { checkpoint(); typingCk = true; }
    state.header[el.dataset.hk] = el.value;
    if (ui.tab === 'pola') renderCanvas();
    changed();
  };
  const onFocusIn = () => { typingCk = false; };
  function onClick(e) {
    const t = e.target;
    const size = t.closest('[data-size]');
    if (size && E.sizes.contains(size)) {
      ui.size = size.dataset.size;
      renderHeader(); renderSizes(); renderCanvas(); renderTable(); renderInspector();
      return;
    }
    const tab = t.closest('[data-tab]');
    if (tab) { switchTab(tab.dataset.tab); return; }
    const z = t.closest('[data-zoom]');
    if (z) {
      const cur = ui.zoom || (E.paper.clientWidth / W);
      ui.zoom = z.dataset.zoom === 'fit' ? 0 : Math.min(2.5, Math.max(0.5, cur * (z.dataset.zoom === '+' ? 1.2 : 1 / 1.2)));
      renderTools(); renderCanvas(); return;
    }
    if (readOnly && !t.closest('[data-act=export], [data-act=print], [data-act=hide-banner]')) return;
    const tool = t.closest('[data-tool]');
    if (tool) { ui.tool = tool.dataset.tool; ui.placing = null; renderTools(); renderCanvas(); return; }
    const pen = t.closest('.sb-trow [data-pen]');
    if (pen) { ui.pen = pen.dataset.pen; ui.tool = 'pen'; renderTools(); renderCanvas(); return; }
    const hand = t.closest('[data-hand]');
    if (hand) { checkpoint(); state.hand = hand.dataset.hand === '1'; renderTools(); renderCanvas(); changed(); return; }
    const opt = t.closest('.sb-opt[data-pk]');
    if (opt) {
      ui.part = opt.dataset.pk === 'cut' ? 'sleeve' : opt.dataset.pk;
      if (state.garment[opt.dataset.pk] !== opt.dataset.pv) { checkpoint(); state.garment[opt.dataset.pk] = opt.dataset.pv; changed(); }
      renderAll(); return;
    }
    const chip = t.closest('.sb-chip');
    if (chip) {
      const spec = { kind: chip.dataset.kind, type: chip.dataset.type };
      const same = ui.placing && ui.placing.kind === spec.kind && ui.placing.type === spec.type;
      ui.placing = same ? null : spec; ui.tool = 'select';
      renderTools(); renderCanvas(); return;
    }
    const row = t.closest('[data-row]');
    if (row) { ui.sel = row.dataset.row; ui.part = null; ui.piece = null; ui.vtx = null; renderAll(); return; }
    const prow = t.closest('[data-prow]');
    if (prow) {
      if (prow.dataset.auto === '1') { ui.piece = prow.dataset.prow; ui.sel = null; } else { ui.sel = prow.dataset.prow; ui.piece = null; }
      ui.vtx = null; renderAll(); return;
    }
    const b = t.closest('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act; const it = ui.sel ? byId(ui.sel) : null;
    if (a === 'undo') undo();
    else if (a === 'redo') redo();
    else if (a === 'export') doExport();
    else if (a === 'import') E.importFile.click();
    else if (a === 'print') doPrint();
    else if (a === 'example') replaceDoc(exampleState(), 'The worked example. Undo brings the empty sheet back.');
    else if (a === 'from') { if (opts.onStartFrom) opts.onStartFrom(Number(b.dataset.sheet)); }
    else if (a === 'hide-banner') { ui.bannerHidden = true; renderBanner(); }
    else if (a === 'del') deleteSel();
    else if (a === 'stroke-color' && it) { checkpoint(); it.color = b.dataset.color; renderCanvas(); renderInspector(); changed(); }
    else if (a === 'rev') saveRevision();
    else if (a === 'reletter') reletter();
    else if (a === 'pcopy' && ui.piece) makeEditable(ui.piece);
    else if (a === 'phide' && ui.piece) { checkpoint(); state.polaHide[ui.piece] = true; ui.piece = null; renderAll(); changed(); }
    else if (a === 'pfree' && it) toFree(it);
    else if (a === 'pdup' && it) {
      checkpoint();
      const copy = { ...clone(it), id: uid(), x: r1(it.x + 30), y: r1(it.y + 30) };
      state.items.push(copy); ui.sel = copy.id; ui.vtx = null;
      renderAll(); changed();
    } else if (a === 'pflip' && it && it.pts) {
      checkpoint();
      const b0 = freeGeom(it.pts).box;
      it.pts = it.pts.map(([x, y, s]) => [r1(b0.x0 + b0.x1 - x), y, s]).reverse();
      ui.vtx = null; renderCanvas(); renderInspector(); renderRevisions(); changed();
    } else if (a === 'vsmooth' && it && it.pts && ui.vtx != null) {
      checkpoint();
      const q = it.pts[ui.vtx]; q[2] = q[2] ? 0 : 1;
      renderCanvas(); renderInspector(); renderTable(); renderRevisions(); changed();
    } else if (a === 'vdel' && it && it.pts && ui.vtx != null) deletePoint(it);
  }
  function onLeftChange(e) {
    const id = e.target.dataset.show;
    if (!id) return;
    checkpoint();
    if (e.target.checked) delete state.polaHide[id]; else state.polaHide[id] = true;
    if (!e.target.checked && ui.piece === id) ui.piece = null;
    renderCanvas(); renderInspector(); renderTable(); renderBanner(); changed();
  }
  function onDragStart(e) {
    const c = e.target.closest ? e.target.closest('.sb-chip') : null;
    if (!c) return;
    dragSpec = { kind: c.dataset.kind, type: c.dataset.type };
    e.dataTransfer.setData('text/plain', JSON.stringify(dragSpec));
    e.dataTransfer.effectAllowed = 'copy';
  }
  const onDragEnd = () => { dragSpec = null; };
  const onDragOver = (e) => { if (dragSpec) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } };
  function onDrop(e) {
    e.preventDefault();
    if (readOnly) return;
    let spec = dragSpec;
    try { const t = e.dataTransfer.getData('text/plain'); if (t) spec = JSON.parse(t); } catch { /* keep dragSpec */ }
    dragSpec = null;
    if (spec && spec.kind) place(spec, svgPt(e));
  }
  function onKey(e) {
    if (readOnly || !root.isConnected) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase();
    if (mod && k === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === 'y' && !typing) { e.preventDefault(); redo(); return; }
    if (typing || mod) return;
    if (e.key === 'Escape') { ui.placing = null; ui.sel = null; ui.part = null; ui.piece = null; ui.vtx = null; ui.tool = 'select'; renderAll(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel) { e.preventDefault(); deleteSel(); }
    else if (k === 'p') { ui.tool = 'pen'; ui.placing = null; renderTools(); renderCanvas(); }
    else if (k === 'v') { ui.tool = 'select'; renderTools(); renderCanvas(); }
    else if (k === 'e') { ui.tool = 'erase'; ui.placing = null; renderTools(); renderCanvas(); }
  }
  const onResize = () => { if (!ui.zoom) E.zoomv.textContent = `${Math.round((E.paper.clientWidth / W) * 100)}%`; };

  for (const el of $$('[data-hk]')) el.addEventListener('input', onHeaderInput);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('click', onClick);
  root.addEventListener('dragstart', onDragStart);
  root.addEventListener('dragend', onDragEnd);
  E.left.addEventListener('change', onLeftChange);
  E.paper.addEventListener('dragover', onDragOver);
  E.paper.addEventListener('drop', onDrop);
  E.canvas.addEventListener('pointerdown', onDown);
  E.canvas.addEventListener('pointermove', onMove);
  E.canvas.addEventListener('pointerup', onUp);
  E.canvas.addEventListener('pointercancel', onUp);
  E.inspector.addEventListener('input', onInspInput);
  E.inspector.addEventListener('change', onInspChange);
  E.importFile.addEventListener('change', onImport);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  renderLeft();
  renderAll();

  return {
    /** The sheet as it stands, a copy safe to send. */
    getDoc: () => clone(state),
    /** Replace the sheet (another season's, an import); undo brings it back. */
    replaceDoc,
    /** The page's word on saving, shown next to the buttons. */
    setSaveState(text, bad) {
      E.save.textContent = text || '';
      E.save.className = `sb-save${bad ? ' sb-bad' : ''}`;
    },
    destroy() {
      // The root outlives the editor (React mounts twice in development), so
      // what was hung on it comes off, or a second editor answers every click.
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('click', onClick);
      root.removeEventListener('dragstart', onDragStart);
      root.removeEventListener('dragend', onDragEnd);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      printDone();
      if (printRoot) { printRoot.remove(); printRoot = null; }
      clearTimeout(statusT);
      root.innerHTML = '';
    },
  };
}
