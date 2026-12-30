/**
 * The IM Sheet's rows and columns: a season laid out the way its IM MASTER
 * workbook is.
 *
 * Asked for on 12 Dec 2026: "we will list it out like the template of IM
 * MASTER each season with our proper data ... we will show it like the IM
 * excel file where the breakdown each style is percolor and per size."
 *
 * Held here rather than in the page because this is the part that can be
 * quietly wrong — which rows a style takes, in what order, and which table
 * each column is read from — and none of it needs a browser to check
 * (frontend/test/sheet.test.mjs).
 *
 * THE ROWS. The workbook is one row per SIZE x COLOURWAY. Read off S27's
 * own sheet, style 795 has four sizes and two colours and takes eight rows:
 * both colours of X/S, then both of S/M, then M/L, then X/L. Size on the
 * outside, colour on the inside. `expandRows` multiplies them back out of
 * what the server sends, which is each style once with its sizes and its
 * colours beside it (backend/app/im_sheet.py).
 *
 * THE COLUMNS. In the workbook's order, under the workbook's own headings
 * where it has one, so a figure can be found here where the eye already
 * looks for it there. Each says which of the three things it belongs to:
 *
 *   style    written again on every row of the garment
 *   size     changes with the size — the weights and every cost off them
 *   colour   changes with the colour — the tag colour and its yarns
 *
 * Nothing is worked out here. A cell is a stored value or one of the
 * costing views' figures, formatted.
 *
 * TYPING INTO IT. Since 14 Dec 2026 the superadmin account types into the
 * sheet ("i expect they can input data from here but only by the Super
 * admin role"). A column that can be typed into says so with `edit`: which
 * of the three things the value is stored on — so how many rows one edit
 * changes — what kind of value it takes, and how to read it back out of a
 * row as it was typed rather than as it is printed. Only what is STORED has
 * one. A landed cost or a margin is worked out by the costing and has no
 * cell in the database to type into (backend/app/im_sheet_edit.py, whose
 * list of columns the tests hold against this one).
 */
import { ESTIMATED, band, idr, num, pct, usd } from './costing.js';
import { compare, passesFilters } from './attrs.js';
import { minutesIdr } from './parameters.js';
import { similarText } from './similarlist.js';

/** One row per size x colour, sizes outermost, in the order they arrive. */
export const expandRows = (styles) => {
  const rows = [];
  (styles || []).forEach((style) => {
    // A style nobody has given a size, or a colour, still takes a row —
    // with those cells blank, which is what the workbook does with a style
    // that is half entered. Leaving it out would make the count a lie.
    const sizes = style.sizes?.length ? style.sizes : [null];
    const colours = style.colorways?.length ? style.colorways : [null];
    sizes.forEach((size, si) => {
      colours.forEach((cw, ci) => {
        rows.push({ style, size, cw, key: `${style.id}:${si}:${ci}` });
      });
    });
  });
  return rows;
};

/**
 * Where one garment ends and the next begins, and where one size of it
 * does: the two rules the sheet draws across itself, and the shading that
 * makes a garment's rows read as one block.
 *
 * Worked out from the rows being DRAWN, not carried on the row from
 * `expandRows`: once a search has taken rows out, the first row of a style
 * on screen is whichever of its rows is left, and a rule that only the
 * original first row could draw would be missing from most of them.
 */
export const markRows = (rows) => {
  let shade = true;
  return rows.map((r, i) => {
    const prev = rows[i - 1];
    const newStyle = !prev || prev.style.id !== r.style.id;
    if (newStyle) shade = !shade;
    return { newStyle, newSize: newStyle || prev.size !== r.size, shade };
  });
};

/* ---- what a cell says ------------------------------------------------ */
// Blank, not a dash. A sheet of 150 columns with a dash in every empty
// cell is a sheet of dashes; the workbook leaves them empty and so does
// this.
const blank = (v) => v === null || v === undefined || v === '';
const text = (v) => (blank(v) ? '' : String(v));
const f = (fmt, ...more) => (v) => (blank(v) ? '' : fmt(v, ...more));
const fKg = (v) => (blank(v) ? '' : String(Number(Number(v).toFixed(4))));
const fNum = f(num, 2);
const fInt = f(num, 0);
const fIdr = f(idr);
const fUsd = f(usd, 2);
const fUsd4 = f(usd, 4);
const fPct = f(pct, 1);
const fPct2 = f(pct, 2);
// The workbook writes a yarn's share as a fraction (0.9793) and the
// database as a percentage (97.9339). Said as a percentage, to two places,
// which is what somebody reading a BOM expects to see.
const fShare = (v) => (blank(v) ? '' : `${Number(Number(v).toFixed(2))}%`);
const tick = (v) => (v === true ? 'X' : '');

/** The yarn in one slot of a colour, or undefined. */
const yarnAt = (cw, slot) => (cw?.yarns || []).find((y) => y.slot === slot);

/**
 * What the costing leaned on for this size, in a line.
 *
 * The figures in the cost columns are the costing view's, and the view
 * fills a gap with an estimate where it has one and leaves a hole where it
 * does not. A cost that looks typed and was guessed is the thing the
 * workbook cannot tell you; this column is where the sheet does.
 */
export const costingNote = (size) => {
  if (!size) return '';
  const said = [];
  const est = (size.estimated || []).map((k) => ESTIMATED[k] || k);
  if (est.length) said.push(`estimated: ${est.join(', ')}`);
  if ((size.missing || []).length) said.push(`missing: ${size.missing.join(', ')}`);
  return said.join(' · ');
};

/* ---- the sections ---------------------------------------------------- */
// The workbook's own left-to-right: what the row is, how it is knitted,
// what each colour is made of, what it weighs, how long it takes, how it is
// packed, what it costs, what it costs to land, and what it sells for.
export const IM_GROUPS = [
  ['code', 'Code'],
  ['knit', 'Construction'],
  ['yarn', 'Yarn, by colour'],
  ['colour', 'Colour'],
  ['weight', 'Weights'],
  ['make', 'Knitting & operations'],
  ['pack', 'Packing & box'],
  ['cost', 'Costs'],
  ['duty', 'Duty & freight'],
  ['price', 'Prices & margins'],
];

// Widths in px. The table is laid out fixed (styles.css, .ims) so a column
// is as wide when row 2,000 scrolls in as it was on row 1 — an auto layout
// would resize under the reader every time a longer value arrived.
//
// Every heading carries a funnel since 12 Dec 2026 ("make the header
// filterable"), which takes 23px of it. The narrow columns are that much
// wider than a figure needs, so the heading still fits beside it.
const W = { tiny: 84, num: 116, short: 124, text: 170, long: 250 };

const col = (key, label, group, of, cell, { num: isNum = false, w, edit = null, note = null, low = null } = {}) => ({
  key, label, group, of, cell, num: isNum, w: w || (isNum ? W.num : W.text), edit, note, low,
});
// `low` answers the row's margin and the season's threshold when the one is
// under the other, and null when it is not, or when either is missing. The
// margin to two places: 46.49% is under 46.5%, and the cell says 46.5%. Set
// on the Parameter page, "Margin threshold" (30 Dec 2026).
const under = (pick, least) => (r) => (
  r.size && band(pick(r.size), least) === 'low' ? [fPct2(pick(r.size)), fPct(least)] : null);
// Three readers, one per table. A row with no size or no colour answers
// blank rather than throwing.
const S = (pick) => (r) => pick(r.style);
const Z = (pick) => (r) => (r.size ? pick(r.size, r.style) : '');
const C = (pick) => (r) => (r.cw ? pick(r.cw, r.style) : '');

/* ---- what can be typed into ------------------------------------------ */
// `on` is where the value is stored, and so how far one edit reaches:
//   style    every row of the garment
//   size     every colour of that size
//   colour   every size of that colour
// `kind` is what the cell takes — text, num, int (a whole number), choice
// (one of `choices`) or flag (ticked or not). `raw` reads the value out of
// a row as it would be typed: 63.5, not "$63.50".
const ed = (on, kind, raw, more = {}) => ({ on, kind, raw, ...more });
const eS = (field, kind = 'text') => ed('style', kind, (r) => r.style[field]);
const eZ = (field, kind = 'num') => ed('size', kind, (r) => r.size?.[field]);
const eC = (field, kind = 'text') => ed('colour', kind, (r) => r.cw?.[field]);

// Where a garment or one colour of it is sold. backend/app/repo.py's
// WHS_CHANNELS, and the tests hold the two against each other.
export const SELL_CHANNELS = ['BOTH', '000 ONLY', 'SY ONLY'];

/**
 * The two columns that stay put while the rest scrolls: which garment and
 * size the row is, and which colour. They are the workbook's DESCRIPTION
 * and WS TAG COLOR, moved to the left edge the way the team freezes panes.
 */
export const FROZEN = [
  // "ALEX STRIPED CREW COTTON - X/S": the name and the size in one cell,
  // which is how the workbook writes it.
  col('description', 'DESCRIPTION', 'code', 'style',
    (r) => (r.size ? `${r.style.style_name} - ${r.size.size}` : r.style.style_name),
    { w: 300 }),
  col('colour', 'WS TAG COLOR', 'code', 'colour', C((c) => text(c.ws_tag_color)),
    { w: 190 }),
];

// A value the costing reads off the STYLE and the sheet prints on a size's
// row — the box, the admin %, the yarn. The size's costing row where there
// is one (an estimate shows there and nowhere else), the style's stored
// value where the style has no size yet.
const boxOf = (r, costed, stored) => {
  const v = r.size?.[costed];
  return blank(v) ? r.style[stored] : v;
};

/**
 * Every column the season's sheet has, in the workbook's order.
 *
 * `data` is what the server sent: the season supplies three cells of the
 * code, `max_slot` says how many yarn slots to draw, and `operations` which
 * operations anybody typed minutes for.
 */
export const buildColumns = (data) => {
  const season = data?.season || {};
  const slots = Math.max(0, Number(data?.max_slot) || 0);
  const ops = data?.operations || [];
  const perHour = Number(season.labour_idr_per_hour) || null;

  const yarn = [];
  for (let n = 1; n <= slots; n += 1) {
    yarn.push(
      col(`c${n}_pct`, `C${n}Y%`, 'yarn', 'colour',
        C((c) => fShare(yarnAt(c, n)?.percent)),
        { num: true, w: W.tiny + 8, edit: ed('colour', 'num', (r) => yarnAt(r.cw, n)?.percent) }),
      col(`c${n}_ends`, `C${n} ENDS`, 'yarn', 'colour',
        C((c) => fNum(yarnAt(c, n)?.ends)),
        { num: true, w: W.tiny + 8, edit: ed('colour', 'num', (r) => yarnAt(r.cw, n)?.ends) }),
      // The name IS the line: typed into an empty slot it makes the line,
      // and emptied it takes the line away (im_sheet_edit.py, _set_yarn).
      col(`c${n}_color`, `COLOR${n}`, 'yarn', 'colour',
        C((c) => text(yarnAt(c, n)?.color)),
        { w: 210, edit: ed('colour', 'text', (r) => yarnAt(r.cw, n)?.color, { pool: 'yarn' }) }),
    );
  }

  return [
    // -- the code: K 58 C 3 W 795 -000 --
    col('cat', 'CAT', 'code', 'style', () => text(season.cat_code), { w: W.tiny }),
    col('season_no', 'SEASON', 'code', 'style', () => text(season.season_number), { w: W.tiny + 12 }),
    col('content', 'CONTENT', 'code', 'style', S((s) => text(s.content)),
      { w: W.tiny + 20, edit: eS('content') }),
    col('gauge', 'GAUGE', 'code', 'style', S((s) => text(s.gauge)),
      { w: W.tiny + 6, edit: eS('gauge') }),
    col('letter', 'STYLE', 'code', 'style', () => text(season.style_letter), { w: W.tiny }),
    col('number', '#', 'code', 'style', S((s) => text(s.style_number)),
      { num: true, w: W.tiny, edit: eS('style_number', 'int') }),
    col('whs_code', 'WHS', 'code', 'style', S((s) => text(s.whs_code)),
      { w: W.tiny + 6, edit: eS('whs_code') }),
    col('cc', 'CC', 'code', 'style', S((s) => text(s.cc_marker)),
      { w: W.short, edit: eS('cc_marker') }),
    col('collection', 'COLLECTION', 'code', 'style', S((s) => text(s.collection))),
    // Which finishing this row is costed on. The workbook has one row per
    // size and colour, so one finishing is the row (im_sheet.py).
    col('finishing', 'FINAL FINISHING CATEGORY', 'code', 'size', Z((z) => text(z.variant)),
      { w: W.short }),
    col('sells', 'SOLD IN', 'code', 'style', S((s) => text(s.whs_channel)),
      { w: W.short, edit: ed('style', 'choice', (r) => r.style.whs_channel, { choices: SELL_CHANNELS }) }),
    col('size', 'SIZE', 'code', 'size', Z((z) => text(z.size)), { w: W.tiny }),

    // -- how it is knitted --
    col('care', 'COMPOSITION & CARE LABEL', 'knit', 'style', S((s) => text(s.composition_care)),
      { w: W.long, edit: eS('composition_care') }),
    col('ends', 'TTL ENDS', 'knit', 'style', S((s) => text(s.total_ends)),
      { w: W.short, edit: eS('total_ends') }),
    col('gauge_full', 'GAUGE (MACHINE)', 'knit', 'style', S((s) => text(s.gauge_detail)),
      { w: W.short, edit: eS('gauge_detail') }),
    // A colour can carry its own sequence; where it does not, the style's.
    // Typed here it is the COLOUR's own — emptied, the style's shows again.
    col('sequence', 'COLOR SEQUENCE', 'knit', 'colour',
      (r) => text(r.cw?.color_sequence || r.style.color_sequence),
      { w: W.long, edit: eC('color_sequence') }),

    // -- what each colour is made of --
    ...yarn,

    // -- the colour itself --
    col('cw_whs', 'WHS (COLOUR)', 'colour', 'colour', C((c) => text(c.whs_channel)),
      { w: W.short, edit: ed('colour', 'choice', (r) => r.cw?.whs_channel, { choices: SELL_CHANNELS }) }),
    col('reps', 'REPS COLOR?', 'colour', 'colour', C((c) => tick(c.reps_color)),
      { w: W.short, edit: ed('colour', 'flag', (r) => r.cw?.reps_color) }),
    col('restrict', 'SELL RESTRICTION', 'colour', 'colour', C((c) => text(c.sell_restriction)),
      { edit: eC('sell_restriction') }),

    // -- what it weighs --
    col('pre_wt', 'PRE COMPONENT WT (PC WT)', 'weight', 'size', Z((z) => fKg(z.pre_wt)),
      { num: true, w: 136, edit: eZ('pre_wt') }),
    col('wt_low', 'LOW TOLERANCE', 'weight', 'size', Z((z) => fKg(z.wt_low_tolerance)), { num: true }),
    col('wt_high', 'HIGH TOLERANCE', 'weight', 'size', Z((z) => fKg(z.wt_high_tolerance)), { num: true }),
    col('dist_wt', 'DISTRIBUTION WT', 'weight', 'size', Z((z) => fKg(z.dist_wt)),
      { num: true, w: 136, edit: eZ('dist_wt') }),
    col('pricing_wt', 'WT FOR PRICING INFO', 'weight', 'size', Z((z) => fKg(z.pricing_wt)), { num: true }),
    col('fin_wt', 'FINISHED KGS / ITEM', 'weight', 'size', Z((z) => fKg(z.fin_wt)),
      { num: true, edit: eZ('fin_wt') }),

    // -- how long it takes --
    col('vendor', 'PRODUCTION VENDOR', 'make', 'style', () => text(season.default_production_vendor)),
    col('min_prod', 'MINUTES PER PC — PROD LINE', 'make', 'style',
      S((s) => fNum(s.knit_minutes_prod)), { num: true, w: 136, edit: eS('knit_minutes_prod', 'num') }),
    col('min_dev', 'MINUTES PER PC — DEV', 'make', 'style',
      S((s) => fNum(s.knit_minutes_dev)), { num: true, w: 136, edit: eS('knit_minutes_dev', 'num') }),
    col('min_breakdown', 'MINUTES PER PC WITH BREAKDOWN', 'make', 'style',
      S((s) => text(s.knit_minutes_breakdown)), { w: W.long, edit: eS('knit_minutes_breakdown') }),
    col('knit_min', 'KNITTING MINUTES (COSTED)', 'make', 'size', Z((z) => fNum(z.knit_min)),
      { num: true, w: 136 }),
    // One column per operation somebody typed minutes for, printed as what
    // it costs — 26,074 for 26 minutes of LINK, the workbook's own
    // =(26/60)*($FQ$55*$FQ$54). What is stored, and typed, is the minutes;
    // the labour rate is the season's (pages/Parameter.jsx). A season with
    // no rate has nothing to multiply by, so it prints the minutes.
    ...ops.map((o) => col(`op_${o.code}`, `${o.name} (${perHour ? 'IDR' : 'MIN'})`, 'make', 'style',
      S((s) => (perHour ? fIdr(minutesIdr(s.ops?.[o.code], perHour)) : fNum(s.ops?.[o.code]))),
      { num: true, w: 128,
        note: (r) => (blank(r.style.ops?.[o.code]) ? '' : `${num(r.style.ops[o.code])} minutes`),
        edit: { ...ed('style', 'num', (r) => r.style.ops?.[o.code]), says: 'the minutes' } })),
    col('op_min', 'OPERATION MINUTES (COSTED)', 'make', 'size', Z((z) => fNum(z.op_min)),
      { num: true, w: 136 }),
    col('home_price', 'FINISHING BAWA PULANG', 'make', 'style',
      S((s) => fIdr(s.finishing_home_price_idr)),
      { num: true, w: 136, edit: eS('finishing_home_price_idr', 'num') }),
    col('home_min', 'WAKTU FINISHING (MENIT)', 'make', 'style',
      S((s) => fNum(s.finishing_home_minutes)),
      { num: true, w: 136, edit: eS('finishing_home_minutes', 'num') }),
    col('embro_price', 'HARGA EMBROIDERY', 'make', 'style',
      S((s) => fIdr(s.embroidery_price_idr)),
      { num: true, w: 136, edit: eS('embroidery_price_idr', 'num') }),
    col('embro_min', 'WAKTU EMBRO (MENIT)', 'make', 'style',
      S((s) => fNum(s.embroidery_minutes)),
      { num: true, w: 136, edit: eS('embroidery_minutes', 'num') }),

    // -- how it is packed --
    // Worked out from the season, not typed (backend/app/repo.py,
    // HANG_TAGS) — so it has no `edit`. Nor has how it is bagged, packed
    // and shipped, which is the same on every style (FIXED), nor the box, which
    // a style is given when it is made (BOX). Only PCS / BOX is typed.
    col('hang_tag', 'HANG TAG INSTRUCTIONS', 'pack', 'style', S((s) => text(s.hang_tag)),
      { w: W.long }),
    col('bagging', 'BAGGING METHOD', 'pack', 'style', S((s) => text(s.bagging_method))),
    col('polybag', 'POLY BAG STICKER', 'pack', 'style', S((s) => text(s.polybag_sticker)),
      { w: W.long }),
    col('packing', 'PACKING METHOD', 'pack', 'style', S((s) => text(s.packing_method))),
    col('ship', 'SHIP VIA', 'pack', 'style', S((s) => text(s.ship_via))),
    col('in_box', 'PACKING METHOD IN BOX', 'pack', 'style', S((s) => text(s.packing_in_box))),
    col('special', 'SPECIAL CUSTOMER ORDER INSTRUCTIONS', 'pack', 'style',
      S((s) => text(s.special_instructions)), { w: W.long }),
    col('box_label', 'BOX LABELING', 'pack', 'style', S((s) => text(s.box_labeling)),
      { w: W.long }),
    // The box is the STYLE's: the costing reads one box for the garment and
    // the sheet prints it on each size's row. So it is read off the size's
    // costing row where there is one — which is where an estimated box
    // shows — and off the style where the style has no size yet.
    col('box_l', 'BOX LENGTH', 'pack', 'size', (r) => fNum(boxOf(r, 'box_l', 'box_length_cm')),
      { num: true }),
    col('box_d', 'BOX DEPTH', 'pack', 'size', (r) => fNum(boxOf(r, 'box_d', 'box_depth_cm')),
      { num: true }),
    col('box_h', 'BOX HEIGHT', 'pack', 'size', (r) => fNum(boxOf(r, 'box_h', 'box_height_cm')),
      { num: true }),
    col('pcs', 'PCS / BOX', 'pack', 'size', Z((z) => fInt(z.pcs_per_box)),
      { num: true, edit: eZ('pcs_per_box', 'int') }),
    col('based_body', 'BASED BODY', 'pack', 'style', S((s) => text(s.based_body)),
      { edit: eS('based_body') }),
    // Picked in ProtoTap and the style editor, several of them, so not here.
    // All on one line, "F26 A, F25 B"; one to a line under the pointer.
    col('similar_style', 'SIMILAR STYLE', 'pack', 'style',
      S((s) => similarText(s.similar_style_past)),
      { w: 440, note: S((s) => similarText(s.similar_style_past, ',\n')) }),
    col('box_wt', 'EMPTY BOX WT', 'pack', 'size', Z((z) => fKg(z.empty_box_wt)), { num: true }),
    col('gross', 'GROSS KG / FULL BOX', 'pack', 'size', Z((z) => fNum(z.gross_kg)), { num: true }),
    col('lbs', 'ACTUAL WT LBS / ITEM', 'pack', 'size', Z((z) => fKg(z.lbs_per_item)), { num: true }),
    col('vol_box', 'VOLUMETRIC KG FULL BOX', 'pack', 'size', Z((z) => fNum(z.volumetric_kg_box)),
      { num: true }),
    col('vol_item', 'VOLUMETRIC KG / ITEM', 'pack', 'size', Z((z) => fKg(z.volumetric_kg_item)),
      { num: true }),

    // -- what it costs --
    // The yarn the style is costed with, and its admin %: the style's own,
    // read the way the box is.
    col('material', 'MATERIAL', 'cost', 'size', (r) => text(boxOf(r, 'material_name', 'material')),
      { edit: ed('style', 'text', (r) => boxOf(r, 'material_name', 'material')) }),
    col('material_price', 'MATERIAL PRICE / KG (IDR)', 'cost', 'size',
      Z((z) => fIdr(z.material_price_idr)), { num: true, w: 136 }),
    col('vendor_price', 'VENDOR PRICE (IDR)', 'cost', 'size', Z((z) => fIdr(z.vendor_idr)),
      { num: true, w: 136 }),
    col('raw', 'RAW MATERIALS BY WT (IDR)', 'cost', 'size', Z((z) => fIdr(z.raw_idr)),
      { num: true, w: 136 }),
    col('knit_price', 'KNITTING PRICE (IDR)', 'cost', 'size', Z((z) => fIdr(z.knit_idr)),
      { num: true, w: 136 }),
    col('ops_price', 'OPERATIONS (IDR)', 'cost', 'size', Z((z) => fIdr(z.ops_idr)),
      { num: true, w: 136 }),
    col('total', 'TOTAL ALL COSTS', 'cost', 'size', Z((z) => fUsd(z.total_usd)), { num: true }),
    col('admin_pct', 'ADMIN %', 'cost', 'size', (r) => fNum(boxOf(r, 'admin_pct', 'admin_pct')),
      { num: true, edit: ed('style', 'num', (r) => boxOf(r, 'admin_pct', 'admin_pct')) }),
    col('admin', 'ADMIN. (IDR)', 'cost', 'size', Z((z) => fIdr(z.admin_idr)), { num: true }),
    col('labels', 'LABELS & TAG COST (IDR)', 'cost', 'size', Z((z) => fIdr(z.labels_idr)),
      { num: true, w: 136 }),
    col('recv', 'RECEIVING COST IN BALI', 'cost', 'size', Z((z) => fUsd(z.recv_usd)),
      { num: true, w: 136 }),
    col('recv_sell', 'RECEIVING COST — SELLING PRICE', 'cost', 'size',
      Z((z) => fUsd(z.recvsell_usd)), { num: true, w: 146 }),
    col('extra', 'EXTRA CHARGES - BOXES', 'cost', 'size', Z((z) => fUsd4(z.extra_usd)),
      { num: true, w: 136 }),
    col('pack_fee', 'PACKAGING FEE', 'cost', 'size', Z((z) => fUsd4(z.pack_usd)), { num: true }),
    col('cost_note', 'COSTED FROM', 'cost', 'size', Z((z) => costingNote(z)), { w: W.long }),

    // -- what it costs to land --
    // The duty category follows the content code, or the yarn, and the
    // tariff category follows it (repo.duty_for): neither is typed.
    col('duty_cat', 'DUTY CATEG', 'duty', 'size',
      (r) => text(r.size?.duty_category || r.style.duty_category),
      { w: W.short }),
    col('tariff', 'TARIFF CATEGORY', 'duty', 'style', S((s) => text(s.hs_code)),
      { w: 130 }),
    col('declared', 'DECLARED VALUE', 'duty', 'size',
      (r) => fUsd(boxOf(r, 'declared_usd', 'declared_value_usd')),
      { num: true, edit: ed('style', 'num', (r) => boxOf(r, 'declared_usd', 'declared_value_usd')) }),
    col('duty_rate', 'DUTY RATE', 'duty', 'size', Z((z) => fPct2(z.duty_rate)), { num: true }),
    col('duty_tax', 'DUTY TAX', 'duty', 'size', Z((z) => fUsd(z.duty_tax)), { num: true }),
    col('duty_usa', 'DUTY TO USA (WHS 000)', 'duty', 'size', Z((z) => fUsd(z.duty_usd)),
      { num: true, w: 128 }),
    col('customs', 'CUSTOMS', 'duty', 'size', Z((z) => fUsd(z.customs_usd)), { num: true }),
    col('dhl', 'DHL AIR FRT / ITEM', 'duty', 'size', Z((z) => fUsd(z.dhl_air_usd)), { num: true }),
    col('dhl_vol', 'DHL VOLUMETRIC AIR FRT / ITEM', 'duty', 'size', Z((z) => fUsd(z.frt_usd)),
      { num: true, w: 146 }),
    col('sea_c', 'SEA-C FRT / ITEM', 'duty', 'size', Z((z) => fUsd4(z.sea_c_usd)), { num: true }),
    col('sea_p', 'SEA-P FRT / ITEM', 'duty', 'size', Z((z) => fUsd4(z.sea_p_usd)), { num: true }),
    col('outgoing', 'OUTGOING FREIGHT', 'duty', 'size', Z((z) => fUsd(z.outf_usd)), { num: true }),
    col('landed', 'DHL LANDED VOLUMETRIC AIR COST', 'duty', 'size', Z((z) => fUsd(z.landed_usd)),
      { num: true, w: 146 }),
    col('landed_sy1', 'LANDED — SY ONLY, 1 PC', 'duty', 'size', Z((z) => fUsd(z.sy1_usd)),
      { num: true, w: 136 }),
    col('landed_sy2', 'LANDED — SY ONLY, 2 PCS', 'duty', 'size', Z((z) => fUsd(z.sy2_usd)),
      { num: true, w: 136 }),

    // -- what it sells for --
    col('whls', 'WHLS LINE PRICE', 'price', 'size',
      (r) => fUsd(r.size?.whls ?? r.style.whls_line_price_usd),
      { num: true, edit: ed('style', 'num', (r) => r.size?.whls ?? r.style.whls_line_price_usd) }),
    col('whls_reps', 'WHLS AFTER REPS COMMISSION', 'price', 'size',
      Z((z) => fUsd(z.whls_after_commission)), { num: true, w: 146 }),
    col('whls_margin', 'WHLS MARGIN', 'price', 'size', Z((z) => fPct(z.margin_whls)),
      { num: true, low: under((z) => z.margin_whls, season.min_whls_margin) }),
    col('retail', 'FINAL RETAIL PRICE', 'price', 'size',
      (r) => fUsd(r.size?.retail ?? r.style.whls_retail_price_usd),
      { num: true, edit: ed('style', 'num', (r) => r.size?.retail ?? r.style.whls_retail_price_usd) }),
    col('markup', 'FINAL MARK UP', 'price', 'size', Z((z) => fNum(z.final_mark_up)), { num: true }),
    col('retail_margin', 'RETAIL MARGIN (SY, 1 PC)', 'price', 'size',
      Z((z) => fPct(z.margin_retail_1pc)),
      { num: true, w: 136, low: under((z) => z.margin_retail_1pc, season.min_retail_margin) }),
    col('sy_retail', 'SY RETAIL PRICE', 'price', 'style', S((s) => fUsd(s.sy_retail_price_usd)),
      { num: true, edit: eS('sy_retail_price_usd', 'num') }),
    col('sale', 'SALE PRICE', 'price', 'style', S((s) => fUsd(s.final_sale_price_usd)),
      { num: true, edit: eS('final_sale_price_usd', 'num') }),
    col('sample', 'FINAL SAMPLE PRICE', 'price', 'style', S((s) => fUsd(s.final_sample_price_usd)),
      { num: true, edit: eS('final_sample_price_usd', 'num') }),
    col('repeat_note', 'SIMILAR & REPEAT PRICE', 'price', 'style',
      S((s) => text(s.similar_repeat_price_note)),
      { w: W.long, edit: eS('similar_repeat_price_note') }),
    col('pack_volume', 'PACKING VOLUME', 'price', 'size', Z((z) => fNum(z.packing_volume)),
      { num: true }),
  ];
};

/* ---- typing into a cell ---------------------------------------------- */

/**
 * Why this cell of this row cannot be typed into, or '' when it can.
 *
 * A sentence rather than a yes or no, because the page says it: a sheet
 * where some cells open and some do not, with nothing to say which, reads
 * as a sheet that is broken.
 */
export const whyLocked = (column, row) => {
  const e = column?.edit;
  if (!e) {
    return `${column?.label || 'This'} is not typed here — it is set automatically, worked out by the`
      + ' costing, or set on the season or on the style’s own page.';
  }
  if (e.on === 'size' && !row.size) {
    return 'This style has no sizes yet. Give it its sizes on its own page first.';
  }
  if (e.on === 'colour' && !row.cw?.id) {
    return 'This style has no colours yet. Add them on its own page first.';
  }
  return '';
};
export const canEditCell = (column, row) => Boolean(column?.edit) && whyLocked(column, row) === '';

/** How far one edit of this column reaches, in words. */
export const reachOf = (column) => ({
  style: 'every row of this style',
  size: 'every colour of this size',
  colour: 'every size of this colour',
}[column?.edit?.on] || '');

/**
 * What the box opens with: the value as it would be typed.
 *
 * 63.5 for "$63.50", 97.9339 for "97.93%", X for a tick. A figure is
 * written the short way — 0.228, not 0.22800 — so a box that is opened and
 * closed again says exactly what it opened with, and is not saved.
 */
export const draftOf = (column, row) => {
  const e = column?.edit;
  if (!e) return '';
  const v = e.raw(row);
  if (e.kind === 'flag') return v === true ? 'X' : '';
  if (blank(v)) return '';
  if (e.kind === 'num' || e.kind === 'int') {
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : String(v);
  }
  return String(v);
};

/**
 * What to send the server for one cell (api.setImSheetCell).
 *
 * The size by its code and the colour by its id, and each only for a
 * column that is stored there — the server reads neither otherwise. The
 * heading rides along so a refusal can name the cell the way it is read.
 */
export const cellTarget = (column, row, value) => {
  const on = column.edit.on;
  return {
    style_id: row.style.id,
    key: column.key,
    label: column.label,
    value: column.edit.kind === 'flag' ? value === 'X' || value === true : value,
    ...(on === 'size' ? { size: row.size.size } : {}),
    ...(on === 'colour' ? { colorway_id: row.cw.id } : {}),
  };
};

/**
 * The next cell along this row that can be typed into, for Tab.
 *
 * `step` is 1 or -1, and the answer is a column key — or null at the end
 * of the row, where Tab closes the box and stops.
 */
export const nextEditable = (columns, row, key, step) => {
  let i = columns.findIndex((c) => c.key === key);
  if (i < 0) return null;
  for (i += step; i >= 0 && i < columns.length; i += step) {
    if (canEditCell(columns[i], row)) return columns[i].key;
  }
  return null;
};

/**
 * What the season already says in this column, to offer while typing.
 *
 * Most of what is typed into a text column has been typed before — a
 * bagging method, a yarn colour, a content code — and half of these are
 * lists that LEARN a new spelling as a new entry. Offering the ones in use
 * is what keeps "YCA KHAKI - 749" from becoming two yarns. A yarn colour is
 * offered from every slot of every colour, not only the slot being typed.
 */
export const suggestionsFor = (column, styles, limit = 400) => {
  const e = column?.edit;
  if (!e || e.kind !== 'text') return [];
  const seen = new Set();
  const add = (v) => { if (!blank(v)) seen.add(String(v)); };
  (styles || []).forEach((style) => {
    if (e.pool === 'yarn') {
      (style.colorways || []).forEach((cw) => (cw.yarns || []).forEach((y) => add(y.color)));
    } else if (e.on === 'colour') {
      (style.colorways || []).forEach((cw) => add(e.raw({ style, size: null, cw })));
    } else {
      add(e.raw({ style, size: style.sizes?.[0] || null, cw: null }));
    }
  });
  return [...seen].sort((a, b) => compare(a, b)).slice(0, limit);
};

/** The season's data with one style replaced by the server's answer. */
export const mergeStyle = (data, style) => ({
  ...data,
  styles: (data?.styles || []).map((s) => (s.id === style.id ? style : s)),
});

/** The keys of the columns no row has anything in. */
export const bareColumns = (columns, rows) => {
  const bare = new Set(columns.map((c) => c.key));
  for (const r of rows) {
    if (bare.size === 0) break;
    for (const c of columns) {
      if (bare.has(c.key) && c.cell(r) !== '') bare.delete(c.key);
    }
  }
  return bare;
};

/**
 * What a cell says, by row and column key — worked out once and kept.
 *
 * The headings' funnels (ColumnFilter) filter on what is DRAWN, as Browse's
 * sheet does: "$63.00", not 63. That means asking every row what every
 * filtered column says, and again for each column's list of values, and a
 * rupiah figure is not free to format. So an answer is remembered against
 * its row, and the rows are the same objects until the season is loaded
 * again — at which point the WeakMap lets go of them by itself.
 */
export const reader = (columns) => {
  const by = new Map(columns.map((c) => [c.key, c]));
  const said = new WeakMap();
  return (row, key) => {
    let mine = said.get(row);
    if (!mine) { mine = new Map(); said.set(row, mine); }
    let text = mine.get(key);
    if (text === undefined) {
      const c = by.get(key);
      text = c ? c.cell(row) : '';
      mine.set(key, text);
    }
    return text;
  };
};

// The figure in a cell of figures: "$1,204.50" is 1204.5, "−$5.00" is -5,
// "28.75%" is 28.75. null where there is none to read.
const figure = (text) => {
  const digits = String(text).replace(/−/g, '-').replace(/[^0-9.-]/g, '');
  if (digits === '' || digits === '-') return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
};

/**
 * How a column's values are put in order, for its sort and for the list
 * its funnel offers.
 *
 * A column of figures by the FIGURE. The shared `compare` reads digits
 * inside text, which is right for "3B + 12GG" and wrong for rupiah: it
 * reads "1,000" as a 1 and puts it before "999". Blanks go last either
 * way round, which is `compare`'s rule and kept.
 */
export const orderOf = (column) => (a, b, dir = 'asc') => {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;
  if (column?.num) {
    const x = figure(a);
    const y = figure(b);
    if (x !== null && y !== null && x !== y) return dir === 'desc' ? y - x : x - y;
  }
  return compare(a, b, dir);
};

/**
 * The rows in the order one column puts them, or as they came.
 *
 * `sort` is { key, dir } or null. Null is the workbook's own order, which
 * is what the sheet opens in. The sort is stable, so rows that say the
 * same thing stay in that order among themselves.
 */
export const sortRows = (rows, sort, columns, textOf) => {
  const column = sort && columns.find((c) => c.key === sort.key);
  if (!column) return rows;
  const cmp = orderOf(column);
  return [...rows].sort((x, y) => cmp(textOf(x, column.key), textOf(y, column.key), sort.dir));
};

/**
 * What each column's funnel has to offer, { [key]: values }.
 *
 * Counted over the rows the OTHER columns allow, the way a spreadsheet
 * does — attrs.js's valuesFor, with this sheet's ordering — plus whatever
 * the column already keeps, or a value could be ticked off and then be
 * impossible to tick back on.
 */
export const optionsFor = (rows, columns, picks, textOf) => {
  const out = {};
  for (const c of columns) {
    const seen = new Set(Array.isArray(picks[c.key]) ? picks[c.key] : []);
    for (const r of rows) {
      if (passesFilters(r, picks, c.key, textOf)) seen.add(textOf(r, c.key));
    }
    const cmp = orderOf(c);
    out[c.key] = [...seen].sort((a, b) => cmp(a, b));
  }
  return out;
};

/**
 * The rows that answer to what was typed, to the size picked, and to what
 * the headings' funnels keep.
 *
 * The search is matched against the name, the colour and the style number
 * together, and every word has to match something — "ali mint" is the MINT
 * rows of ALI.
 *
 * `picks` is { [column key]: the cell texts kept }, attrs.js's shape and
 * rule: a key that is absent is a column with no filter. `textOf` is how a
 * cell is read (`reader`), and is needed only when there are picks.
 */
export const filterRows = (rows, { find = '', size = '', picks = null, textOf = null } = {}) => {
  const words = String(find || '').toLowerCase().split(/\s+/).filter(Boolean);
  const held = Boolean(picks && textOf && Object.keys(picks).length > 0);
  if (words.length === 0 && !size && !held) return rows;
  return rows.filter((r) => {
    if (size && r.size?.size !== size) return false;
    if (held && !passesFilters(r, picks, null, textOf)) return false;
    if (words.length === 0) return true;
    const hay = [r.style.style_name, r.cw?.ws_tag_color, r.style.style_number,
      r.style.collection].filter((v) => v != null).join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
};

/**
 * The sizes the season has, in the order the size table lists them.
 *
 * Read off the rows rather than hard-coded: X/S, S/M, M/L and X/L are the
 * four today and a fifth would be a row in `sizes`, not a change here.
 */
export const sizesOf = (styles) => {
  const at = new Map();
  (styles || []).forEach((s) => (s.sizes || []).forEach((z) => {
    if (!at.has(z.size)) at.set(z.size, z.sort_order ?? 99);
  }));
  return [...at.entries()].sort((a, b) => a[1] - b[1]).map(([code]) => code);
};

/**
 * Which slice of a long list a window is showing.
 *
 * The sheet is thousands of rows of one height, so only the ones on screen
 * are drawn and the rest are two blank blocks above and below (ImSheet.jsx).
 * `over` rows either side are drawn as well, so a fast scroll does not
 * outrun the page and show white.
 */
export const windowOf = (count, rowH, scrollTop, viewH, over = 12) => {
  // Never further down than the list goes. A search can take 2,700 rows
  // away while the pane is still scrolled to where row 1,900 was; without
  // this the window would sit past the end, draw no rows at all, and hold
  // the pane down there with a blank block as tall as the rows it skipped.
  const top = Math.max(0, Math.min(scrollTop, count * rowH - viewH));
  const first = Math.max(0, Math.floor(top / rowH) - over);
  const last = Math.min(count, Math.ceil((top + viewH) / rowH) + over);
  return { first, last, above: first * rowH, below: (count - last) * rowH };
};

/* ---- importing a file back ------------------------------------------- */
// Asked for on 22 Dec 2026: "let's add button to import. but when the team
// import, we will show the summary a list of things that will be updated."
//
// The file is the sheet's own Export, edited in Excel and sent back. Each
// row is found by its ROW ID (the last column the export writes), or, in a
// file without one, by DESCRIPTION and WS TAG COLOR. Each heading is found
// by its label. Then every cell that can be typed into is compared with
// what the sheet holds now. Only a cell that says something different is
// a change, and the page lists all of them before anything is stored.

/** The heading of the column the export adds so a row can be found again. */
export const ROW_ID = 'ROW ID';
/** "2064:X/S:5531": the style, the size and the colour the row is. */
export const rowIdOf = (r) => `${r.style.id}:${r.size?.size ?? ''}:${r.cw?.id ?? ''}`;

const trimmed = (v) => (v === null || v === undefined ? '' : String(v).trim());
const loose = (v) => trimmed(v).toUpperCase().replace(/\s+/g, ' ');

/**
 * A figure read the way the server reads one (im_sheet_edit._figure): a
 * currency sign or a percent sign around it is let through. The sheet's
 * own thousands grouping (67,268) is read too, because the export writes
 * it; any other comma is NaN rather than a guess. Blank is null.
 */
export const figureOf = (value) => {
  let t = trimmed(value);
  if (t === '') return null;
  t = t.replace(/^(\$|rp\.?|idr)\s*/i, '').replace(/\s*%$/, '').trim();
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return NaN;
  return Number(t);
};
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const YES = ['x', '1', 'true', 'yes', 'y'];

/**
 * Whether what the file says in this cell is what the sheet holds now.
 *
 * Generous, because Excel rewrites what it opens: "$63.00" comes back as
 * 63, "97.93%" as 0.9793, "67,268" as 67268. The same as the printed text,
 * the same figure as the stored value, or the same figure as the printed
 * one (as a fraction, for a percentage) all count as unchanged.
 */
export const sameAsNow = (column, row, value) => {
  const printed = trimmed(column.cell(row));
  const said = trimmed(value);
  if (said === printed) return true;
  const e = column.edit;
  if (e.kind === 'flag') return YES.includes(said.toLowerCase()) === (draftOf(column, row) === 'X');
  if (e.kind === 'num' || e.kind === 'int') {
    const n = figureOf(said);
    const raw = draftOf(column, row);
    const was = raw === '' ? null : Number(raw);
    if (n === null || was === null) return n === was;
    if (Number.isNaN(n)) return false;
    if (near(n, was)) return true;
    const shown = figureOf(printed);
    if (shown === null || Number.isNaN(shown)) return false;
    return near(n, shown) || (printed.endsWith('%') && near(n * 100, shown));
  }
  if (e.kind === 'choice') return loose(said) === loose(draftOf(column, row));
  return said === trimmed(draftOf(column, row));
};

/** The same test for a column nothing is typed into: the printed text, or
 *  the printed figure however Excel rewrote it. */
export const sameAsShown = (column, row, value) => {
  const printed = trimmed(column.cell(row));
  const said = trimmed(value);
  if (said === printed) return true;
  const n = figureOf(said);
  const shown = figureOf(printed);
  if (n === null || shown === null || Number.isNaN(n) || Number.isNaN(shown)) return false;
  return near(n, shown) || (printed.endsWith('%') && near(n * 100, shown));
};

/** Which cell a change lands in, so the same cell from two rows is one change. */
const targetOf = (column, row) => ({
  style: `s${row.style.id}|${column.key}`,
  size: `z${row.style.id}|${row.size?.size}|${column.key}`,
  colour: `c${row.cw?.id}|${column.key}`,
}[column.edit.on]);

/** What to send for a value read from the file, or an error sentence. */
const valueFor = (column, said) => {
  const e = column.edit;
  if (e.kind === 'flag') return { value: YES.includes(said.toLowerCase()) };
  if (e.kind === 'num' || e.kind === 'int') {
    const n = figureOf(said);
    if (n === null) return { value: '' };
    if (Number.isNaN(n)) return { error: `${column.label} takes a number — "${said}" is not one` };
    if (e.kind === 'int' && !Number.isInteger(n)) return { error: `${column.label} takes a whole number` };
    return { value: String(n) };
  }
  if (e.kind === 'choice') {
    const up = loose(said);
    if (up && e.choices && !e.choices.includes(up)) {
      return { error: `${column.label}: "${said}" is not one of ${e.choices.join(', ')}` };
    }
    return { value: up };
  }
  return { value: said };
};

/**
 * Everything an import would do, worked out before any of it is done.
 *
 * `table` is the file as rows of text, headings first. `columns` is every
 * column of the sheet, the frozen two included, and `rows` is every row of
 * the season (not only those on screen). Answers
 *
 *   changes     one per cell that would change: the row, the column, what it
 *               says now and what the file says, and the cell to send
 *   locked      the same for styles that are locked, which are left alone
 *   problems    a value the cell cannot take, or one cell given two values
 *   unmatched   rows of the file that are not a row of this season
 *   fixed       headings the file changes that are not typed here
 *   read        how many rows of the file were read
 */
export const planImport = (table, columns, rows) => {
  const out = { changes: [], locked: [], problems: [], unmatched: [], fixed: [], read: 0 };
  const at = (table || []).slice(0, 10).findIndex((r) => (r || []).some((c) => loose(c) === 'DESCRIPTION'));
  if (at < 0) {
    out.error = 'This file has no DESCRIPTION heading. Import the file the IM page exports.';
    return out;
  }
  const heads = table[at].map(loose);
  const byLabel = new Map();
  columns.forEach((c) => { if (!byLabel.has(loose(c.label))) byLabel.set(loose(c.label), c); });
  const idAt = heads.indexOf(ROW_ID);
  const descAt = heads.indexOf('DESCRIPTION');
  const colourAt = heads.indexOf('WS TAG COLOR');
  const used = [];
  heads.forEach((h, i) => {
    const c = byLabel.get(h);
    if (!c || c.key === 'description' || c.key === 'colour') return;
    used.push({ i, column: c });
  });

  const byId = new Map(rows.map((r) => [rowIdOf(r), r]));
  const byName = new Map();
  rows.forEach((r) => {
    const k = `${loose(FROZEN[0].cell(r))}|${loose(FROZEN[1].cell(r))}`;
    byName.set(k, byName.has(k) ? null : r);   // null: two rows answer to it
  });

  const seen = new Map();          // target -> the change already made for it
  const fixedSeen = new Set();
  table.slice(at + 1).forEach((cells, n) => {
    if (!(cells || []).some((c) => trimmed(c) !== '')) return;
    out.read += 1;
    const line = at + n + 2;        // the row number Excel shows
    let row = idAt >= 0 ? byId.get(trimmed(cells[idAt])) : undefined;
    if (!row && descAt >= 0) {
      row = byName.get(`${loose(cells[descAt])}|${colourAt >= 0 ? loose(cells[colourAt]) : ''}`) || undefined;
    }
    if (!row) {
      out.unmatched.push({ line, name: trimmed(cells[descAt]), colour: colourAt >= 0 ? trimmed(cells[colourAt]) : '' });
      return;
    }
    used.forEach(({ i, column }) => {
      const said = i < cells.length ? cells[i] : undefined;
      if (said === undefined) return;               // a short row says nothing
      if (column.edit ? sameAsNow(column, row, said) : sameAsShown(column, row, said)) return;
      if (!column.edit || !canEditCell(column, row)) {
        if (!fixedSeen.has(column.key)) { fixedSeen.add(column.key); out.fixed.push(column.label); }
        return;
      }
      const v = valueFor(column, trimmed(said));
      if (v.error) { out.problems.push({ line, name: row.style.style_name, text: v.error }); return; }
      const target = targetOf(column, row);
      const change = {
        line, target, row, column,
        now: trimmed(column.cell(row)), next: trimmed(said),
        cell: cellTarget(column, row, v.value),
      };
      const before = seen.get(target);
      if (before) {
        if (trimmed(before.cell.value) !== trimmed(change.cell.value) && !before.clash) {
          before.clash = true;
          out.problems.push({
            line, name: row.style.style_name,
            text: `${column.label} is given two values for the same ${column.edit.on}: "${before.next}" on row ${before.line} and "${change.next}" on row ${line}`,
          });
        }
        return;
      }
      seen.set(target, change);
      (row.style.locked ? out.locked : out.changes).push(change);
    });
  });
  // A cell given two values is neither: which one was meant is the
  // person's to say, in the file.
  out.changes = out.changes.filter((c) => !c.clash);
  return out;
};

/* ---- the highlights, for the export ---------------------------------- */
// The colours styles.css draws them in, so the workbook matches the sheet
// (sheet.test.mjs holds the two against each other).
export const HEAD_PAINT = {
  yellow: { fill: 'F2CB45', ink: '2B2410' },
  grey: { fill: 'C8CCC9', ink: '1F2421' },
  red: { fill: 'C0392B', ink: 'FFFFFF' },
  blue: { fill: '2463B0', ink: 'FFFFFF' },
  pink: { fill: 'F4B1C8', ink: '3A1622' },
  black: { fill: '141414', ink: 'FFFFFF' },
};
export const LOW_PAINT = { fill: 'F5C9C4', ink: '9B2C22', bold: true };
export const TEMPORARY_PAINT = { fill: 'FFFF00', ink: '1B1B1B' };

/** Whether the cell holds a name that is only temporary, drawn yellow. */
export const isTemporary = (key, r) => Boolean(
  (key === FROZEN[0].key && (r.style.name_temporary || r.style.repeat_pending))
  || (key === 'based_body' && r.style.body_temporary)
  || (key === 'similar_style' && r.style.similar_pending));

/** The highlight a cell has on the sheet, or null. */
export const paintOf = (c, r) => {
  if (c.low && c.low(r)) return LOW_PAINT;
  return isTemporary(c.key, r) ? TEMPORARY_PAINT : null;
};
