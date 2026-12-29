/**
 * The availability sheets' own running order.
 *
 * SY-AV and 000-AV draw the same styles as the Matrix Master and, by
 * default, in the same order: the Master is the running order the team
 * agreed on, and a sheet that opened in some other order would be a second
 * answer to the same question. But the AV sheets are worked through colour
 * by colour — shooting, checking channels — and the person doing that wants
 * the cards they are working on next to each other. So the order can be
 * dragged, per sheet, and the default is what it always was.
 *
 * How "default" is kept honest: a row's order field is null until somebody
 * places it, and a placement rewrites the WHOLE collection's positions (see
 * repo.set_av_order). A block is therefore either wholly placed or wholly
 * inherited. That matters because the two cannot be mixed sensibly — sorting
 * three placed cards against sixty-five unplaced ones puts the three on top
 * and calls the rest "last", which is not what dragging one card meant.
 *
 * The one place a mix can still happen is a style created, or moved into the
 * collection, after the block was placed. It has no number, and NULLS LAST
 * sends it to the end — the same thing matrix_order does, and the same thing
 * the person would expect of something that arrived after the arranging.
 */

// Placement ('rep') has one too since 28 Dec 2026, and for a better reason
// than either: the line sheet is laid out on it, by moving the pictures
// around until they look right side by side.
//
// Which row field each sheet arranges by. Mirrors repo.AV_ORDER_COLUMN,
// which is the half of this that writes. Shoot is absent on purpose: its
// numbers are the Master's, because the photographer carries them back to
// the Master card to find the garment.
export const AV_ORDER_KEY = {
  syav: 'syav_order', '000av': 'av000_order', rep: 'placement_order',
};

/**
 * `items` arranged for one AV sheet: placed cards in their placed order,
 * then anything unplaced in the order it arrived (which is the Matrix
 * Master's, because that is how the server sent it).
 *
 * A null `key` — Master, Pricing, Shoot — hands the list straight back.
 * Never mutates: the caller's array is the Master's order and other parts
 * of the page still read it.
 */
export const avOrdered = (items, key) => {
  if (!key || !items?.length) return items || [];
  const rank = (r) => {
    const v = r?.[key];
    return typeof v === 'number' ? v : Infinity;
  };
  // No tie-break of its own. Array#sort has been stable since ES2019, so
  // equal ranks keep the order they came in — which IS the Master's order,
  // and is exactly what an index tie-break would have computed. It had one;
  // it was removed because no test could tell the difference, and code no
  // test can reach is code nobody can be sure of.
  return [...items].sort((a, b) => rank(a) - rank(b));
};

/** Has anybody placed this block on this sheet? Decides whether the sheet
 *  offers a way back to the Matrix Master order. */
export const avPlaced = (items, key) => (
  !!key && (items || []).some((r) => typeof r?.[key] === 'number'));

/**
 * `rows` with the styles in `ids` put in that order, in the places those
 * styles already held. Every other row stays where it was.
 *
 * What the screen shows between a drag and the server's answer. It is given
 * the whole block, so a card the filter is hiding is still there when the
 * filter comes off.
 */
export const reseated = (rows, ids) => {
  const byId = new Map((rows || []).map((r) => [r.id, r]));
  const next = ids.filter((id) => byId.has(id));
  const placed = new Set(next);
  let i = 0;
  return (rows || []).map((r) => (placed.has(r.id) ? byId.get(next[i++]) : r));
};

/**
 * `ids` with `from` lifted out and dropped where `to` sits.
 *
 * Returned whole rather than as a move, for the same reason the server is
 * sent the whole block: "third" is only a position if everybody counts the
 * same way. An id that is not in the list, or a drop onto itself, comes back
 * unchanged — the caller can compare by identity to see nothing happened.
 */
export const moved = (ids, from, to) => {
  if (from === to) return ids;
  const i = ids.indexOf(from);
  const j = ids.indexOf(to);
  if (i < 0 || j < 0) return ids;
  const next = [...ids];
  next.splice(j, 0, next.splice(i, 1)[0]);
  return next;
};
