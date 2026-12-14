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
    says: 'Measurements, gauge, construction, ply, sleeve and length' },
  { key: 'yarn', label: 'Yarn',
    says: 'Composition and care, tension, total ends, colour sequence' },
  { key: 'operations', label: 'Operations', says: 'Each operation and its minutes' },
  { key: 'packaging', label: 'Packaging', says: 'Bagging, packing and the box' },
  { key: 'shipping', label: 'Shipping',
    says: 'HS code, duty category, ship via, hang tag' },
  { key: 'costing', label: 'Sizes & costing',
    says: 'The sizes, their weights, and the costing figures' },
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
