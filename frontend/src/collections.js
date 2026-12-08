/* What order a season's collections come in, and which channel a
 * collection belongs to.
 *
 * Both answers were asked for at the 5 Dec review.
 *
 * ORDER. The collections are named after the yarn — ESSENTIALS GRASSY,
 * ESSENTIALS COTTON, LUX-CHRISTMAS GRASSY — and which yarn leads the
 * season changes with the season: grassy in fall, cotton in spring.
 * Mercer is a handful of styles in any season and goes last whatever the
 * season is. Everything else keeps the order the sheet files it in, so
 * this lifts two names and sinks one rather than re-sorting the list.
 *
 * CHANNEL. The line sheet files a garment under an internal name
 * (SPRING 1) and the store under one a shopper reads (BLOSSOM). Offered
 * in one list the store's names hide among the internal ones, so each
 * field is given its own list and each option carries the prefix the
 * team asked for: O- for warehouse zero, SY- for the store.
 */

/** Fall or spring, from the season code: F26 is fall, S27 is spring. */
export const seasonLead = (season) => (
  String(season || '').toUpperCase().startsWith('F') ? 'GRASSY'
    : String(season || '').toUpperCase().startsWith('S') ? 'COTTON'
      : null);

const rankOf = (name, lead) => {
  const n = String(name || '').toUpperCase();
  // Mercer first, so a hypothetical MERCER GRASSY sinks rather than
  // leads: the point of the rule is that mercer is never what somebody
  // is looking for.
  if (n.includes('MERCER')) return 2;
  if (lead && n.includes(lead)) return 0;
  return 1;
};

/**
 * The season's collections, the season's yarn first and mercer last.
 *
 * Array.prototype.sort is stable by specification, so inside a rank the
 * sheet's own filing order — what `sort_order` on the collections table
 * says — comes through untouched. An index tiebreak would say the same
 * thing twice.
 */
export const orderCollections = (names, season) => {
  const lead = seasonLead(season);
  return [...(names || [])].sort((a, b) => rankOf(a, lead) - rankOf(b, lead));
};

/** The prefix an option carries, saying which side of the house it is. */
export const WHS_TAG = 'O-';
export const SY_TAG = 'SY-';
