/* What a style is knitted in, and how heavy — both read off its NAME.
 *
 * The sheets have always said it. "MATEO MOCK NECK CHUNKY COTTON" is a
 * chunky cotton and "JULIA CREW LIGHTWEIGHT" is a 1-ply grassy, and the
 * only place either fact lives is in those words. So this reads them
 * rather than asking for a column nobody would fill in twice.
 *
 * It is a rule about a string, not about the database, which is why it
 * is a module of its own: the sheet draws it, the bar filters by it,
 * and both have to mean exactly the same thing by "cotton".
 */

/* Cotton is the house yarn and the name says so; grassy is what is left
 * when the name claims neither. Checked in this order — "instead" in the
 * rule means mercer wins — though on 1674 styles no name holds both.
 *
 * POODLE is the exception that needs a second place to look. It is the
 * only one of the four the NAME can miss: of the nine poodle styles in
 * the book, eight say POODLE in the name and one — POW POW EMBROIDERED
 * CREW CHUNKY — says it only in `styles.yarn_type`, as "YST+Poodle". Two
 * more are blends written the other way round ("POODLE + YST"), so the
 * test is "mentions poodle", not "equals POODLE".
 *
 * `type` is `styles.yarn_type` and is optional: the badge on a card and
 * the filter on the bar both have the row, and anything calling this with
 * a name alone still gets the old three answers.
 */
export const yarnOf = (name, type = '') => {
  const n = String(name || '').toUpperCase();
  // First, so a poodle blend is poodle rather than whatever else the
  // name happens to say. None of the nine says COTTON or MERCER today,
  // so this decides nothing yet — but a POODLE COTTON would be poodle,
  // which is the whole reason the filter was asked for.
  if (n.includes('POODLE') || String(type || '').toUpperCase().includes('POODLE')) {
    return 'poodle';
  }
  if (n.includes('MERCER')) return 'mercer';
  if (n.includes('COTTON')) return 'cotton';
  return 'grassy';
};

// The order they are offered in on the bar: most of the book, then the
// ones worth picking out, rarest last.
export const YARN_KINDS = ['cotton', 'mercer', 'grassy', 'poodle'];

/* A fall season puts its own yarn first — asked for on 10 Dec 2026: "for
 * season that starts with F, the order should be Grassy Cotton Poodle
 * Mercer". Grassy is what a fall season is mostly made of, and
 * collections.js already files a fall season's collections grassy first
 * and mercer last, so the bar now reads the way the sheet under it does.
 *
 * Only fall was asked for. Every other season keeps the order above, a
 * spring one included.
 *
 * The same four words either way: this moves chips, it neither adds nor
 * drops one. The test is the first letter of the season's code — F26,
 * and f26 off a link somebody typed.
 */
export const YARN_KINDS_FALL = ['grassy', 'cotton', 'poodle', 'mercer'];

export const yarnKindsFor = (season) => (
  String(season || '').trim().toUpperCase().startsWith('F')
    ? YARN_KINDS_FALL : YARN_KINDS);

export const YARN_LABEL = {
  cotton: 'COTTON', mercer: 'MERCER', grassy: 'GRASSY', poodle: 'POODLE',
};

// COTTON is not written on the card. It is a thousand of the sixteen
// hundred styles, so a badge saying it would be a badge on nearly every
// photograph saying what nearly every photograph already says — and the
// two that are not cotton would stop standing out, which is the whole
// job of the badge.
export const yarnBadge = (name, type = '') => {
  const kind = yarnOf(name, type);
  return kind === 'cotton' ? null : YARN_LABEL[kind];
};

// CHUNKY or 1 PLY, and nothing at all on a mercer: mercer is a yarn
// that comes one way, so the weight would be a word that never varies.
export const plyBadge = (name) => {
  if (yarnOf(name) === 'mercer') return null;
  return String(name || '').toUpperCase().includes('CHUNKY') ? 'CHUNKY' : '1 PLY';
};

// Nothing ticked is everything shown — the same as the search box being
// empty. A filter that starts by hiding two thirds of the season is a
// filter somebody has to undo before they can work.
export const yarnKept = (items, kinds) => {
  if (!kinds?.length) return items || [];
  const want = new Set(kinds);
  return (items || []).filter((r) => want.has(yarnOf(r?.name, r?.yarn_type)));
};
