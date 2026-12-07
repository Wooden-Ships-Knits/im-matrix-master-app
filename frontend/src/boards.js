/**
 * The boards on the front door, and how a typed word finds one.
 *
 * Held here rather than in Home.jsx because the matching is the part worth
 * testing: somebody typing "photos" is looking for Shoot, and "price" for
 * Pricing, and neither word is on the card.
 *
 * `find` is that — the words people actually type for a board, none of them
 * on screen. It is not a tag system; it is a list of synonyms kept beside
 * the thing it names, so adding a board means adding its words in the same
 * line rather than somewhere else.
 */

/** The sheets of the Matrix, plus the one matrix that is its own screen. */
export const MATRICES = [
  { art: 'master', sheet: '', label: 'Master',
    find: 'matrix sheet styles garments attributes layout' },
  { art: 'syav', sheet: 'syav', label: 'SY-AV',
    find: 'availability web store shopify colours colors photos' },
  { art: 'pricing', sheet: 'pricing', label: 'Pricing',
    find: 'price prices cost money retail wholesale sale faf fah' },
  { art: '000av', sheet: '000av', label: '000-AV',
    find: 'availability wholesale whs colours colors photos' },
  { art: 'shoot', sheet: 'shoot', label: 'Shoot',
    find: 'photo photos photograph photography camera missing' },
  // Not a sheet of the Matrix page but a matrix all the same: it asks for
  // a period as well as a season, which is a form rather than a tab, so it
  // keeps the screen it already had.
  { art: 'sales', page: '/report', label: 'Sales Historical',
    find: 'sales history historical sold quantity report figures' },
  // A board of its own, not a view of anything: a scratch sheet to work an
  // arrangement out on before it goes on a real one. It sat above the
  // Matrix sheets until 7 Dec 2026, where it pushed the sheet down the
  // screen on every tab for the sake of a panel most people never opened.
  { art: 'playground', page: '/playground', label: 'Playground',
    find: 'playground board scratch scratchpad compare arrange try draft rough' },
];

/**
 * Not a matrix: the list of every style in the season, to look one up by
 * name or number. It is its own section because it answers a different
 * question — the matrices are what you work IN, this is what you work
 * THROUGH to find a style.
 */
export const INDEXES = [
  { page: '/browse', label: 'Browse',
    find: 'browse edit look up lookup list index styles numbers name' },
  { page: '/release-plan', label: 'Release Plan',
    find: 'release plan dates launch drop calendar blast schedule when' },
  // Read only: every style's margin against the season's band, and the
  // costing held against the IM MASTER's own figures.
  { page: '/margins', label: 'Margins',
    find: 'margin margins costing cost landed target excel check checks estimate review' },
  // The paper spec and the pola, drawn in the app: measurements graded
  // X/S-X/L, notes, revisions, and pola pieces built from scratch.
  { page: '/spec', label: 'Spec & Pola',
    find: 'spec specs pola pattern patterns measurement measurements ukuran grading size sizes gauge jarum baris panel pieces' },
];

/**
 * The colour work is its own app, on its own subdomain. Written here so
 * there is one place to change when it moves, and so the card and the
 * search box's Enter key cannot send you to two different addresses.
 */
export const COLOR_BOARD = 'https://color-board.pt-infashion.com';

export const COLOUR = [
  { label: 'Color Board', href: COLOR_BOARD,
    find: 'colour color swatches yarn palette board' },
];

/**
 * Whether one board answers to what was typed.
 *
 * Matched against the label and the hidden words together, so "av" finds
 * both availability sheets and "000" finds one of them. Every word typed
 * has to match something — two words narrow, they do not widen.
 */
export const boardHit = (board, query) => {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = `${board?.label || ''} ${board?.find || ''}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};

/**
 * A section's boards in the order somebody dragged them into.
 *
 * `order` is a list of labels, which is what a board is known by here —
 * there are no ids, and the label is the one field every board has and
 * none of them share. A board the order has never heard of (one added
 * to the app after the order was saved) sorts to the end rather than
 * vanishing: the order is a preference about a set that keeps changing
 * under it.
 */
export const orderBoards = (list, order) => {
  if (!order?.length) return list || [];
  const at = new Map(order.map((label, i) => [label, i]));
  const place = (b) => (at.has(b?.label) ? at.get(b.label) : Infinity);
  // Array#sort is stable, so boards the order does not name keep the
  // order boards.js lists them in.
  return [...(list || [])].sort((a, b) => place(a) - place(b));
};

/**
 * `moving` dropped where `onto` sits, both labels in one section.
 *
 * Returns the new list of labels, or the old one when either end is not
 * in it — a drop that cannot be read is a drop that changes nothing.
 */
export const moveBoard = (labels, moving, onto) => {
  const from = labels.indexOf(moving);
  const to = labels.indexOf(onto);
  if (from < 0 || to < 0 || from === to) return labels;
  const next = [...labels];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
};

/** The boards of one section that answer, in their own order. */
export const matchBoards = (list, query) => (
  (list || []).filter((b) => boardHit(b, query)));
