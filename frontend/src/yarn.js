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

// Cotton is the house yarn and the name says so; grassy is what is left
// when the name claims neither. Checked in this order — "instead" in the
// rule means mercer wins — though on 1674 styles no name holds both.
export const yarnOf = (name) => {
  const n = String(name || '').toUpperCase();
  if (n.includes('MERCER')) return 'mercer';
  if (n.includes('COTTON')) return 'cotton';
  return 'grassy';
};

// The order they are offered in on the bar: most of the book, then the
// two that are worth picking out.
export const YARN_KINDS = ['cotton', 'mercer', 'grassy'];

export const YARN_LABEL = { cotton: 'COTTON', mercer: 'MERCER', grassy: 'GRASSY' };

// COTTON is not written on the card. It is a thousand of the sixteen
// hundred styles, so a badge saying it would be a badge on nearly every
// photograph saying what nearly every photograph already says — and the
// two that are not cotton would stop standing out, which is the whole
// job of the badge.
export const yarnBadge = (name) => {
  const kind = yarnOf(name);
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
  return (items || []).filter((r) => want.has(yarnOf(r?.name)));
};
