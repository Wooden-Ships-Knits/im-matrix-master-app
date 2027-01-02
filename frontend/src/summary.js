/**
 * The season summary: how many styles and colours a season has, against the
 * same season one and two years before it.
 *
 * It is the team's own SUMMARY MASTER workbook (30 Dec 2026: "just follow
 * what is in the spreadsheet"), which was counted by hand: the same blocks,
 * the same rows and the same order, warehouse 000 on one side and SY on the
 * other. Here the counts are made from the rows the Matrix draws, so they
 * are never older than the Matrix is.
 */
import { avColorways } from './channel.js';

/** The two sides of the page, as avColorways knows them. */
export const SIDES = ['000', 'sy'];

/** F27 is read against F26 and F25: the same half of the year, going back. */
export const yearsBack = (code, count = 3) => {
  const m = /^([A-Z]+)(\d{2})$/.exec(String(code || ''));
  if (!m) return code ? [code] : [];
  return Array.from({ length: count },
    (_, i) => `${m[1]}${String((Number(m[2]) - i + 100) % 100).padStart(2, '0')}`);
};

/** ESSENTIALS - GRASSY in F25 is ESSENTIALS GRASSY in F26. */
export const collectionKey = (name) => String(name || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/**
 * The workbook's blocks, in its order. One with `parts` is the sum of them.
 * `from` is the season's own collections a block is taken out of, in the
 * years they had other names: LOVE was in TRANSITION in S26.
 */
const FALL = [
  { name: 'ESSENTIALS COTTON' },
  { name: 'WINTER BEACH', from: ['ESSENTIALS COTTON'] },
  { name: 'AMERICANA FALL', from: ['ESSENTIALS COTTON'] },
  { name: 'ESSENTIALS GRASSY' },
  { name: 'GAME DAY' },
  { name: 'FALL', parts: ['FALL BABE', 'HALLOWEEN', 'COZY', 'THANKSGIVING'] },
  { name: 'LUXE', parts: ['CHRISTMAS GRASSY', 'CHRISTMAS COTTON', 'CHEERS', 'SKI & SNOW'] },
];
const SPRING = [
  { name: 'ESSENTIALS' },
  { name: 'SPRING ONE', parts: ['LOVE', 'FRESH START', 'LUCKY'], from: ['TRANSITION', 'SPRING DAYS'] },
  { name: 'SPRING TWO', parts: ['SPRING DAYS', 'EASTER', 'CINCO', 'SAIL AWAY'], from: ['SPRING DAYS'] },
  { name: 'AMERICANA', from: ['SUMMER'] },
  { name: 'BEACH' },
  { name: 'SUMMER' },
];
export const sheetOf = (season) => (String(season || '').toUpperCase().startsWith('S') ? SPRING : FALL);

/** The other names the workbooks give the same page. */
const SAME = { VALENTINES: 'LOVE', VDAY: 'LOVE', SPOOKY: 'HALLOWEEN', 'PUMPKIN SEASON': 'FALL BABE',
  'WHISKEY WEATHER': 'COZY', BLOSSOM: 'SPRING DAYS', LAKE: 'SAIL AWAY', 'XMAS GRASSY': 'CHRISTMAS GRASSY',
  'XMAS COTTON': 'CHRISTMAS COTTON', 'SKI SNOW': 'SKI & SNOW', TRANSITION: 'SPRING ONE' };

/**
 * Left out altogether (30 Dec 2026: "remove YR and SALE. it is not needed").
 * Many of their styles stand in a real collection of the season as well, and
 * were counted twice.
 */
const LEFT_OUT = new Set(['YR', 'SALE']);
const counts = (row) => !LEFT_OUT.has(collectionKey(row?.collection));

/** Every name a style can be counted under, by the key it is looked up with. */
const namesOf = (sheet) => new Map(sheet
  .flatMap((b) => [b.name, ...(b.parts || [])]).map((n) => [collectionKey(n), n]));
const nameIn = (names, typed) => {
  const key = collectionKey(typed);
  return names.get(key) || names.get(collectionKey(SAME[key]));
};

/** The names the workbook has inside one of the season's own collections. */
export const partsOf = (season, collection) => {
  const sheet = sheetOf(season);
  const key = collectionKey(collection);
  if (!key) return [];
  const inside = sheet.filter((b) => collectionKey(b.name) === key || b.from?.includes(key));
  const names = inside.flatMap((b) => b.parts || [b.name]);
  return names.length > 1 ? names : [];
};

/** Every name on the workbook's pages, for the store's own field. */
export const pagesOf = (season) => sheetOf(season).flatMap((b) => b.parts || [b.name]);

/**
 * The blocks a style is counted in on one side. A side's own names are what
 * was typed for it: `collection_part` for 000, `collection_sy` for the store,
 * which goes by 000's when it has none. A style moved to another collection
 * since is counted where it is now, not where its old part was. What the
 * workbook has no page for (a spring's GAME DAY) is counted under its own name.
 */
export const pagesFor = (row, side, sheet) => {
  const names = namesOf(sheet);
  const typed = (text) => [...new Set(String(text || '').split(',')
    .map((n) => nameIn(names, n)).filter(Boolean))];
  if (side === 'sy') {
    const own = typed(row?.collection_sy);
    if (own.length) return own;
  }
  const main = nameIn(names, row?.collection);
  const parts = typed(row?.collection_part);
  if (!main) return parts.length ? parts : [String(row?.collection || '').replace(/\s*\(\d+\)$/, '')];
  const key = collectionKey(row.collection);
  const home = new Set(sheet.filter((b) => b.name === main || b.parts?.includes(main) || b.from?.includes(key))
    .flatMap((b) => [b.name, ...(b.parts || [])]));
  return parts.some((n) => home.has(n)) ? parts : [main];
};

/**
 * Grassy, cotton or both. YST and POODLE are the grassy yarns, YCA and YAC
 * the cotton and mercer ones. A style with no yarn typed in yet is read from
 * its name, which ends COTTON or MERCER when it is one.
 */
export const yarnOf = (row) => {
  const typed = String(row?.yarn_type || '').toUpperCase();
  const cotton = /YCA|YAC/.test(typed);
  const grassy = /YST|YP|POODLE/.test(typed);
  if (cotton && grassy) return 'mixed';
  if (cotton) return 'cotton';
  if (grassy) return 'grassy';
  return /\b(COTTON|MERCER)\b/.test(String(row?.name || '').toUpperCase()) ? 'cotton' : 'grassy';
};

/**
 * One of five, so that the five add up to the styles. bodyTypesOf is not
 * this: a V cardigan is two of its types. What opens all the way down the
 * front is a cardigan, which is how the workbook counts a zip hoodie, a
 * jacket and a blazer; a shell is a tank.
 */
export const garmentOf = (row) => {
  const name = String(row?.name || '').toUpperCase();
  if (/\b(VEST|WAISTCOAT)\b/.test(name)) return 'vest';
  if (/\bCARDI(GAN)?\b|\b(JACKET|BLAZER)\b/.test(name)
    || (/\bZIP\b.*\bHOODIE\b/.test(name) && !/\bHALF ZIP\b/.test(name))) return 'cardigan';
  if (/\b(TANK|SHELL)\b/.test(name)) return 'tank';
  if (/\b(TEE|HALF SLEEVE|SHORT SLEEVE|SLEEVELESS)\b/.test(name)
    || /half|short|sleeveless/i.test(String(row?.sleeve_length || ''))) return 'tee';
  return 'pullover';
};

/** The rows under a block's own number, in the workbook's order. */
export const LINES = [
  { key: 'repeat', label: 'Repeat' },
  { key: 'fresh', label: 'New' },
  { key: 'grassy', label: 'Grassy / Poodle', starts: true },
  { key: 'cotton', label: 'Cotton / Mercer' },
  { key: 'mixed', label: 'Mixed yarns' },
  { key: 'pullover', label: 'Pullover', starts: true },
  { key: 'vest', label: 'Vest' },
  { key: 'tank', label: 'Tank' },
  { key: 'tee', label: 'Tee (half sleeve, sleeveless)' },
  { key: 'cardigan', label: 'Cardigan' },
  { key: 'own', label: 'Styles not in other collections', starts: true },
  { key: 'skus', label: 'All SKU' },
  { key: 'ownSkus', label: 'SKU not in other collections' },
  { key: 'average', label: 'Average SKU per style' },
];
/** The grand total has the same rows, two of them under other names. */
export const TOTAL_LABELS = { own: 'Unique styles', ownSkus: 'Unique SKU' };

const COUNTS = LINES.map((l) => l.key).filter((k) => k !== 'average');

/**
 * One cell column: the places on a page, counted. A place is a style on one
 * block, with the colours it has on that side; `first` is false when a block
 * above has it already, which is what "not in other collections" leaves out.
 * `repeats` is false when the season before is not in the app: then nobody
 * can say what came back, and nought would be a wrong answer.
 */
export const tally = (places, repeats = true) => {
  const n = { styles: 0, ...Object.fromEntries(COUNTS.map((k) => [k, 0])) };
  for (const { row, colours, first } of places) {
    n.styles += 1;
    n.skus += colours;
    if (first) { n.own += 1; n.ownSkus += colours; }
    n[row.last_season ? 'repeat' : 'fresh'] += 1;
    n[yarnOf(row)] += 1;
    n[garmentOf(row)] += 1;
  }
  if (!repeats) { n.repeat = null; n.fresh = null; }
  n.average = n.styles ? n.skus / n.styles : null;
  return n;
};

/**
 * Where every style stands on one side. A style is on a side when it has a
 * colour there, which is the rule 000 - AV and SY - AV go by. The blocks are
 * gone through in the workbook's order, so a style on two is `first` on the
 * upper one: that is how the workbook takes its doubles out.
 */
export const placesOn = (rows, side, sheet) => {
  const order = sheet.flatMap((b) => [...(b.parts || []), b.name]);
  const at = (name) => { const i = order.indexOf(name); return i < 0 ? order.length : i; };
  return (rows || []).filter(counts).flatMap((row) => {
    const colours = avColorways(row, side).length;
    if (!colours) return [];
    return pagesFor(row, side, sheet).sort((a, b) => at(a) - at(b))
      .map((name, i) => ({ row, colours, name, first: i === 0 }));
  });
};

/**
 * The whole page: the workbook's blocks, then any collection it has no page
 * for, then the grand total. `seasons` is newest first, each { code, rows,
 * repeats }, with rows null for a season the app does not have. A block with
 * nothing in it in any of the three years is left out.
 */
export const summaryBlocks = (seasons) => {
  const sheet = sheetOf(seasons[0]?.code);
  const columns = SIDES.flatMap((side) => seasons.map(({ rows, repeats }) => (
    rows ? { places: placesOn(rows, side, sheet), repeats } : null)));
  const block = (key, name, level, keep) => ({ key, name, level,
    cells: columns.map((c) => c && tally(c.places.filter(keep), c.repeats)) });
  const known = new Set(sheet.flatMap((b) => [b.name, ...(b.parts || [])]));
  const extra = new Map();
  for (const c of columns) for (const { name } of c?.places || []) {
    if (!known.has(name) && !extra.has(collectionKey(name))) extra.set(collectionKey(name), name);
  }
  return [
    ...sheet.flatMap((b) => [
      block(b.name, b.name, 0, (p) => p.name === b.name || !!b.parts?.includes(p.name)),
      ...(b.parts || []).map((n) => block(n, n, 1, (p) => p.name === n)),
    ]),
    ...[...extra].map(([key, name]) => block(`x:${key}`, name, 0, (p) => collectionKey(p.name) === key)),
    block('all', null, 0, () => true),
  ].filter((b) => b.name === null || b.cells.some((c) => c?.styles));
};

/** Styles with colours on neither side, which no column can count. */
export const unplaced = (rows) => (rows || [])
  .filter((r) => counts(r) && SIDES.every((side) => !avColorways(r, side).length)).length;
