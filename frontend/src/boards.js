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
 *
 * `soon` is a board whose page is not built yet: a place kept for it.
 *
 * `was` is what a board was called before, latest first when there are
 * several. The order somebody dragged their cards into is stored by label,
 * so without it a new name sends the card to the end of its row
 * (orderBoards).
 */

/**
 * The sheets of the Matrix, plus the one matrix that is its own screen.
 *
 * In the order the work goes, asked for on 29 Dec 2026: Rep Color beside
 * Shopify, Placement and Line Sheet together, Pricing much later.
 */
export const MATRICES = [
  { art: 'master', sheet: '', label: 'Master',
    find: 'matrix sheet styles garments attributes layout' },
  { art: 'syav', sheet: 'syav', label: 'SY-AV',
    find: 'availability web store shopify colours colors photos' },
  // 000-AV until 28 Dec 2026, then Rep Color Matrix for a day.
  { art: '000av', sheet: '000av', label: 'Rep Color', was: ['Rep Color Matrix', '000-AV'],
    find: 'matrix 000 000-av availability wholesale whs colours colors photos' },
  // The colours above the thin black rule on the Matrix card: what the
  // sales reps carry, laid out for the line sheet. Called Sales Rep
  // until 28 Dec 2026.
  { art: 'rep', sheet: 'rep', label: 'Placement', was: 'Sales Rep',
    find: 'sales rep reps representative representatives sample samples carry black line' },
  // Two places kept for matrices that are not built yet (ComingSoon.jsx):
  // "even if you don't have shoot matrix, you should have the placeholder
  // for it". `soon` marks the card; take it off when the page is real.
  { art: 'linesheet', page: '/line-sheet', label: 'Line Sheet', soon: true,
    find: 'linesheet buyer buyers customer customers' },
  // The Shoot sheet hidden on 23 Dec 2026 ("let's hide shoot matrix for
  // now") still opens at /matrix?sheet=shoot; this card does not go there.
  { art: 'shoot', page: '/shoot-matrix', label: 'Shoot Matrix', soon: true,
    find: 'photo photos photograph photography photoshoot camera' },
  { art: 'pricing', sheet: 'pricing', label: 'Pricing',
    find: 'price prices cost money retail wholesale sale faf fah' },
  // Not a sheet of the Matrix page but a matrix all the same: it asks for
  // a period as well as a season, which is a form rather than a tab, so it
  // keeps the screen it already had.
  { art: 'sales', page: '/report', label: 'Historical', was: ['Historical Matrix', 'Sales Historical'],
    find: 'matrix sales history historical sold quantity report figures' },
  // The season summary, a panel over this page (Home.jsx) and not a page of
  // its own. In the corner of every screen from 30 Dec 2026 to the day after:
  // "instead of in the header, summary will be behind the widget".
  { art: 'summary', page: '/?open=summary', label: 'Summary',
    find: 'season count counts counting total totals styles sku skus year years compare repeat' },
  // A board of its own, not a view of anything: a scratch sheet to work an
  // arrangement out on before it goes on a real one. It sat above the
  // Matrix sheets until 7 Dec 2026, where it pushed the sheet down the
  // screen on every tab for the sake of a panel most people never opened.
  { art: 'playground', page: '/playground', label: 'Playground',
    find: 'playground board scratch scratchpad compare arrange try draft rough' },
];

/**
 * The IM row: the sheet, what it is costed with, and where it goes next.
 * It started as the indexes, was Misc. from 9 Dec and is **IM** on screen
 * since 29 Dec 2026, when the team gave it this order and Browse and
 * Margins came off it.
 *
 * The export keeps its name, and so does the key the card order is stored
 * under: renaming either would throw away the order every person has
 * already dragged their cards into, which is a real cost for a word that
 * is only written in one place.
 */
export const INDEXES = [
  // The season laid out the way its IM MASTER workbook is: one row per
  // size and colour of a style, under the workbook's own headings. Read
  // only — it is the workbook to look things up in, filled from the app.
  { page: '/im-sheet', label: 'IM', was: 'IM Sheet',
    find: 'im sheet master excel workbook spreadsheet rows sku breakdown per-size weights' },
  // The constants a season is costed with — the figures the workbook keeps
  // above its header row. Asked for on 14 Dec 2026.
  { page: '/parameters', label: 'Parameter',
    find: 'parameter parameters setting settings constant constants formula exchange rate labour duty' },
  // Which styles go to the shop. The screen before the connection: the
  // list is the part worth arguing about, and it can be argued about now.
  { page: '/salesforce', label: 'Salesforce Sync',
    find: 'salesforce sync shop store upload send push ecommerce variants sf' },
  // In a row of its own, Planning, until 29 Dec 2026.
  { page: '/release-plan', label: 'Release Plan',
    find: 'release plan dates launch drop calendar blast schedule when' },
  // MASTER DATA PLANNING's rows: release, stock, photos, prices, sizes (MasterData.jsx).
  { page: '/master-data', label: 'Master Data',
    find: 'master data planning list styles length width dimensions tinggi lebar measurements release status stock' },
  // Three cards hidden on 29 Dec 2026, not deleted. The pages still open at
  // their addresses, and the Matrix cards carry the tracking chips; take
  // the comment off to bring a card back.
  // { page: '/checklist', label: 'Tracking Admin', was: 'Checklist',
  //   find: 'checklist check list tick ticks done prepared preparation hanging pb progress' },
  // { page: '/margins', label: 'Margins',
  //   find: 'margin margins costing cost landed target excel check checks estimate review' },
  // { page: '/browse', label: 'Browse',
  //   find: 'browse edit look up lookup list index styles numbers name' },
];

/**
 * The colour work is its own app, on its own subdomain. Written here so
 * there is one place to change when it moves, and so the card and the
 * search box's Enter key cannot send you to two different addresses.
 */
export const COLOR_BOARD = 'https://color-board.pt-infashion.com';

/**
 * The time testing app, also on its own subdomain: how long a garment takes
 * to make, picked per operation. A card on the Design row since 23 Dec 2026
 * ("add a widget portal name Time Test in Design Section").
 */
export const TIME_TEST = 'https://timetest.pt-infashion.com/';

/** Its page for a first sample, which ProtoTap opens: one piece, timed once. */
export const TIME_RECORDING = `${TIME_TEST}time-recording`;

/**
 * How the garment is drawn before it is made: the yarn it is knitted
 * from, and the spec and pola it is cut to.
 *
 * Called **Colour** until 9 Dec 2026, when it held the colour board
 * alone. Spec & Pola moved here from Misc. the same day — it was never a
 * list you work through, which is what that row was for, and it belongs
 * beside the other screen where somebody decides what the garment IS.
 *
 * Unlike the other rows, this one mixes a board inside PDM with one
 * outside it: a `href` leaves the app, a `page` does not, and Home reads
 * which it is rather than being told twice.
 */
export const DESIGN = [
  { label: 'Color Board', href: COLOR_BOARD,
    find: 'colour color swatches yarn palette board' },
  // The paper spec and the pola, drawn in the app: measurements graded
  // X/S-X/L, notes, revisions, and pola pieces built from scratch.
  // Hidden from the front door on 22 Dec 2026 ("let's hide the button to
  // go to Spec & Pola by commenting it out. just dont delete it"). The page
  // is still there at /spec; take the comment off to bring the button back.
  // { page: '/spec', label: 'Spec & Pola',
  //   find: 'spec specs pola pattern patterns measurement measurements ukuran grading size sizes gauge jarum baris panel pieces' },
  // Every style grouped by the body it is cut on, across the seasons —
  // "for example all the raglans together". From the 20 Dec 2026 meeting,
  // built on 23 Dec. Here because a base body is what the garment IS.
  { page: '/base-bodies', label: 'Base Bodies',
    find: 'base body bodies based block blocks raglan silhouette shape similar group grouped same' },
  // The design sheets (/design): which yarn sits in each knit slot, per
  // colourway, with the C1, C2 ... markers dragged onto the garment's
  // photo. Hidden from the front door since 26 Nov 2026; back on 23 Dec
  // as Diagram ("unhide design page where we drag C1 and C2 ... call it
  // Diagram"). The page itself was never gone. Color Sequence since
  // 28 Dec 2026, the name the team uses.
  { page: '/design', label: 'Color Sequence', was: 'Diagram',
    find: 'colour sequence diagram diagrams design sheet sheets slot slots c1 c2 c3 ply marker markers arrow arrows drag yoke' },
  // Leaves PDM, like the colour board: the time testing app.
  { label: 'Time Test', href: TIME_TEST,
    find: 'time test testing timetest minutes stopwatch timer operation operations pick' },
  // A new sweater, entered while it is still being developed, under a
  // temporary name. From the 20 Dec 2026 meeting, built on 24 Dec.
  { page: '/prototap', label: 'ProtoTap',
    find: 'prototap prototype prototypes dev development temporary' },
];

/**
 * The photo team's row, HD Automations on the front door. One card so far:
 * Photo Station, an app installed on a computer rather than opened here. The
 * card opens a page with the installers and how to use them, not GitHub,
 * where they are made: most of the company has no account there.
 */
export const PHOTO_ROW = [
  { page: '/photo-station', label: 'Photo Station',
    find: 'download downloads install installer app desktop mac windows upload raw jpeg repeat ssd unduh aplikasi pasang komputer foto' },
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
  // By the name it had before too, for an order saved under that one.
  const place = (b) => [b?.label].concat(b?.was)
    .map((name) => at.get(name)).find((i) => i !== undefined) ?? Infinity;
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
