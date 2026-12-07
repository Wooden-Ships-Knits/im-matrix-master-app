/**
 * The playground: a scratch arrangement of style cards.
 *
 * The sheets are the running order the team has agreed on. This is the
 * table they agree on it AT — search a style, drop it on the board, push
 * the cards around until the grouping looks right. Nothing here changes a
 * sheet, a number, or a style; moving a card on the board moves nothing
 * anywhere else, which is the whole reason it can be moved freely.
 *
 * KEPT IN THE BROWSER, not on the server.
 * .........................................................................
 * One board per season, in localStorage. It survives a reload and a
 * restart, and it belongs to ONE PERSON ON ONE MACHINE: a colleague opening
 * the playground sees their own, and clearing browser data clears it. That
 * is the trade for having no table, no migration and nothing to deploy —
 * and it is the right one while this is a scratch board rather than a
 * document the team hands round.
 *
 * If it ever has to be shared, the shape below is already the shape of the
 * table: a row per card, holding the season, the style and its place in the
 * order. Everything that touches storage is in this file, so that change is
 * this file and an API call, not the widget.
 *
 * WHAT A CARD HOLDS
 * .........................................................................
 * The light style row the search returns, not an id. A board of ids would
 * need a fetch per card before it could draw anything, and there is no
 * endpoint that takes a list of ids. The cost is that a style RENAMED after
 * it was added keeps its old name on the board until it is added again —
 * refreshCards below fixes that for free for any style the Matrix screen
 * has already loaded, which is every style of the season being viewed.
 */

/** Where one season's board lives. */
const keyFor = (season) => `pdm.playground.${season || 'none'}`;

/**
 * How many cards a board may hold.
 *
 * Not a storage limit — localStorage would take thousands. It is what the
 * board is FOR: a handful of styles being compared. Past about this many
 * it is a sheet, and the sheets already exist and are ordered properly.
 */
export const MAX_CARDS = 60;

/** How wide the cards are drawn. The board is read at arm's length as
 *  often as up close, and a board of forty wants smaller cards than a
 *  board of six. */
export const CARD_SIZES = ['small', 'medium', 'large'];
export const CARD_PX = { small: 120, medium: 165, large: 230 };

/** Only what the board draws, so a stored card cannot carry a whole row. */
const slim = (s) => ({
  id: s.id,
  name: s.name,
  image_path: s.image_path ?? null,
  season: s.season ?? null,
  collection: s.collection ?? null,
  colorway_count: s.colorway_count ?? (s.colorways || []).length ?? null,
});

/** One season's board, or an empty one. Never throws: a board that cannot
 *  be read is a board that was never there, and a corrupt key must not
 *  take the Matrix screen down with it. */
export function readBoard(season) {
  try {
    const raw = window.localStorage.getItem(keyFor(season));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Anything without an id cannot be drawn, moved or removed.
    return parsed.filter((c) => c && c.id != null).slice(0, MAX_CARDS);
  } catch {
    return [];
  }
}

/** Store one season's board. Quiet on failure — a full or blocked
 *  localStorage must not break the arrangement on screen, which is the
 *  thing the person is actually working in. */
export function writeBoard(season, cards) {
  try {
    if (!cards.length) window.localStorage.removeItem(keyFor(season));
    else window.localStorage.setItem(keyFor(season), JSON.stringify(cards));
    return true;
  } catch {
    return false;
  }
}

/** The board with this style on the end, or unchanged if it is already
 *  there. One card per style: the board says where a style sits, and two
 *  cards for one style would be two answers. */
export function addCard(cards, style) {
  if (!style || style.id == null) return cards;
  if (cards.some((c) => c.id === style.id)) return cards;
  if (cards.length >= MAX_CARDS) return cards;
  return [...cards, slim(style)];
}

export function removeCard(cards, id) {
  return cards.filter((c) => c.id !== id);
}

/**
 * Pick a card up and put it down on another one.
 *
 * The same two lines the sheets use (Matrix.jsx `move`): taken out, then
 * put back at the index the target now sits at. Dropping a card on itself
 * is not a move.
 */
export function moveCard(cards, fromId, toId) {
  if (fromId === toId) return cards;
  const next = [...cards];
  const from = next.findIndex((c) => c.id === fromId);
  const to = next.findIndex((c) => c.id === toId);
  if (from < 0 || to < 0) return cards;
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

/**
 * Take the name and photo again from rows the screen already has.
 *
 * A stored card is a copy, and a copy goes stale — renamed, reshot. The
 * Matrix screen has loaded every style of the season being viewed, so for
 * those the fresh version is already in memory and costs nothing. A card
 * from another season is left exactly as it was: there is nothing to read
 * it from, and a blank card would be worse than an old name.
 *
 * Returns the SAME array when nothing changed, so it can be called on
 * every render without setting state in a loop.
 */
export function refreshCards(cards, rows) {
  if (!cards.length || !rows?.length) return cards;
  const byId = new Map(rows.map((r) => [r.id, r]));
  let moved = false;
  const next = cards.map((c) => {
    const row = byId.get(c.id);
    if (!row) return c;
    const fresh = slim({ ...row, colorway_count: (row.colorways || []).length });
    if (fresh.name === c.name && fresh.image_path === c.image_path
        && fresh.collection === c.collection
        && fresh.colorway_count === c.colorway_count) return c;
    moved = true;
    return fresh;
  });
  return moved ? next : cards;
}
