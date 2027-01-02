/**
 * The styles a style is similar to: a repeat, a neckline variant, a swapped
 * base body. Several since 29 Dec 2026, kept one to a line in the one field
 * there was (backend/app/repo.py, similar_list), and as many as are picked
 * since 30 Dec: "so the list can increase like that". The limit is only
 * there to stop a runaway paste.
 */
export const SIMILAR_MAX = 20;

const tidy = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** A name as it is written out: "F26 CHUNKY CREW COTTON". The ones stored
 *  before 30 Dec 2026 have a dash after the season. */
export const similarSaid = (name) => tidy(name)
  .replace(/^([SF]\d{2})\s*-\s*(?=\S)/i, (_, season) => `${season.toUpperCase()} `);
const keyOf = (name) => similarSaid(name).toUpperCase();
/** A dash, an N or a question mark: somebody saying there is none. */
const isNone = (name) => ['-', 'N', '?'].includes(keyOf(name));

/** The names in it, in order, none of them blank and none twice. */
export const similarNames = (value) => {
  const seen = new Set();
  return String(value ?? '').split('\n').map(tidy).filter((name) => {
    const key = keyOf(name);
    if (!name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** The whole list on one line, as the IM Sheet has it: "F26 A, F25 B". */
export const similarText = (value, between = ', ') => (
  similarNames(value).map(similarSaid).join(between));

export const hasSimilar = (value, name) => similarNames(value).some((n) => keyOf(n) === keyOf(name));

/** The field with one more name in it. Full, or there already: unchanged.
 *  A first name takes the place of a dash; a dash never joins a name. */
export const addSimilar = (value, name) => {
  const names = similarNames(value).filter((n) => !isNone(n));
  if (names.length && isNone(name)) return names.join('\n');
  if (names.length >= SIMILAR_MAX) return names.join('\n');
  return similarNames([...names, name].join('\n')).join('\n');
};

/** The field without one name. */
export const dropSimilar = (value, name) => similarNames(value)
  .filter((n) => keyOf(n) !== keyOf(name)).join('\n');

/** What a row of a card has room for: the first, and how many more. */
export const similarShort = (value) => {
  const names = similarNames(value).map(similarSaid);
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] || '');
};

/** A dash or a question mark says "none", which nobody has to approve. */
export const similarAnswered = (value) => {
  const names = similarNames(value);
  return names.length > 0 && !(names.length === 1 && isNone(names[0]));
};
