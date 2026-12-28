/**
 * What an import can bring from a past season, one tick box each.
 *
 * Asked for on 12 Dec 2026, with the front door's "Import a style from
 * past seasons": "we could choose what to import by clicking a check box.
 * so dont necessarily bring all the information."
 *
 * The keys are the server's (backend/app/repo.py, IMPORT_PARTS) and the
 * test suite fails if the two lists drift. The words are the editor's own
 * section names wherever a part IS a section, since those are the words
 * the person ticking already uses for that screen.
 *
 * NOT here, because they are not a choice:
 *   - the name, the season and the link to the style it came from. That is
 *     what an import is; without the link it would be a retyping.
 *   - prices, the checklist, notes and pen marks. Those are this season's
 *     to decide, and are never brought (repo.py, _IMPORT_SKIP).
 */
export const IMPORT_PARTS = [
  { key: 'card', label: 'Style card',
    says: 'Warehouse, SY name, sub group, style number and code' },
  { key: 'photo', label: 'Photo', says: 'The garment’s main photo' },
  { key: 'colorways', label: 'Colourways',
    says: 'Every colour, with its tag and warehouse' },
  // Hangs off the colourways: a yarn line belongs to a colour's row.
  { key: 'bom', label: 'BOM', needs: 'colorways',
    says: 'The yarns of each colourway, and the trims' },
  { key: 'index', label: 'Index Matrix',
    says: 'Gauge, construction, ply, sleeve and length, and the dimensions' },
  { key: 'yarn', label: 'Yarn',
    says: 'Composition and care, total ends, colour sequence' },
  { key: 'operations', label: 'Operations', says: 'The knitting minutes, and each operation and its minutes' },
  { key: 'shipping', label: 'Shipping',
    says: 'HS code, duty category, ship via, hang tag' },
  { key: 'costing', label: 'Sizes & costing',
    says: 'The sizes, their weights and pieces per box, and the costing figures' },
];

export const ALL_PARTS = IMPORT_PARTS.map((p) => p.key);

/**
 * The ticked parts after one box is clicked, in the list's own order.
 *
 * Two boxes are tied. Unticking the colourways unticks the BOM with them,
 * and ticking the BOM ticks the colourways — so the pair can never be in
 * the one state the server refuses, and nobody is told "no" for a
 * combination the screen let them make.
 */
export const togglePart = (picked, key) => {
  const on = new Set(picked);
  if (on.has(key)) {
    on.delete(key);
    IMPORT_PARTS.forEach((p) => { if (p.needs === key) on.delete(p.key); });
  } else {
    on.add(key);
    const needs = IMPORT_PARTS.find((p) => p.key === key)?.needs;
    if (needs) on.add(needs);
  }
  return ALL_PARTS.filter((k) => on.has(k));
};

/**
 * Where the many-styles import opens: the same half of the year, a year
 * before (S27 opens on S26), because that is where a repeat comes from.
 * Without that season, the newest one before the target; without one of
 * those, any other. `codes` is newest first, the way the server sends them.
 */
export const defaultSource = (codes, into) => {
  const m = /^([SF])(\d{2})$/.exec(into || '');
  if (m) {
    const same = `${m[1]}${String(Number(m[2]) - 1).padStart(2, '0')}`;
    if (codes.includes(same)) return same;
  }
  const at = codes.indexOf(into);
  // A season being made is not in the list yet: the newest one before it.
  const k = seasonKey(into);
  const older = at >= 0 ? codes.slice(at + 1)
    : codes.filter((c) => k !== null && seasonKey(c) !== null && seasonKey(c) < k);
  return older[0] || codes.find((c) => c !== into) || '';
};

/** S27 before F27 before S28: a season's place in time, as a number. */
export const seasonKey = (code) => {
  const m = /^([SF])(\d{2})$/.exec(code || '');
  return m ? Number(m[2]) * 2 + (m[1] === 'F' ? 1 : 0) : null;
};

/** How much of a style comes, in the fewest words. */
export const partsLabel = (parts) => {
  if (parts.length === ALL_PARTS.length) return 'Everything';
  if (parts.length === 0) return 'Only the name';
  return `${parts.length} of ${ALL_PARTS.length} parts`;
};

/**
 * What the import is sent, from what the dialog holds.
 *
 * `picked` is {id: null | parts}: null follows `shared`, a list is that
 * style's own. `keep` puts each style in the collection it was in (made in
 * the new season if it is not there); otherwise every one goes into `into`,
 * where '' is no collection.
 */
export const importItems = (rows, picked, shared, keep, into) => rows
  .filter((r) => Object.prototype.hasOwnProperty.call(picked, r.id))
  .map((r) => ({
    id: r.id,
    parts: picked[r.id] ?? shared,
    collection: keep ? (r.collection || '') : into.trim(),
  }));
