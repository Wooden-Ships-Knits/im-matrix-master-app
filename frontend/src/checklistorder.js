import { compare } from './attrs.js';

/** The orders the Checklist can be read in. Color Sequence uses the second. */
export const CHECKLIST_ORDERS = [
  // As the server sends it, so a row is found by looking at the Matrix.
  { key: 'matrix', label: 'Same as the Matrix' },
  { key: 'name', label: 'A to Z' },
  { key: 'collection', label: 'A to Z by collection' },
];

/**
 * The rows in one of those orders, as a new list.
 *
 * By collection keeps the collections in the season's own order, which is
 * the one the rows arrive in, and sorts the styles inside each.
 */
export const inOrder = (rows, order) => {
  const list = [...(rows || [])];
  const byName = (a, b) => compare(a.name || '', b.name || '');
  if (order === 'name') return list.sort(byName);
  if (order !== 'collection') return list;
  const place = new Map();
  for (const r of list) if (!place.has(r.collection)) place.set(r.collection, place.size);
  return list.sort((a, b) => (
    place.get(a.collection) - place.get(b.collection) || byName(a, b)));
};
