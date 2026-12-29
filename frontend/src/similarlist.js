/**
 * The styles a style is similar to: a repeat, a neckline variant, a swapped
 * base body. Up to six of them since 29 Dec 2026, kept one to a line in the
 * one field there was (backend/app/repo.py, similar_list).
 */
export const SIMILAR_MAX = 6;

const tidy = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** The names in it, in order, none of them blank and none twice. */
export const similarNames = (value) => {
  const seen = new Set();
  return String(value ?? '').split('\n').map(tidy).filter((name) => {
    const key = name.toUpperCase();
    if (!name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** The field with one more name in it. Full, or there already: unchanged. */
export const addSimilar = (value, name) => {
  const names = similarNames(value);
  if (names.length >= SIMILAR_MAX) return names.join('\n');
  return similarNames([...names, name].join('\n')).join('\n');
};

/** The field without one name. */
export const dropSimilar = (value, name) => similarNames(value)
  .filter((n) => n.toUpperCase() !== tidy(name).toUpperCase()).join('\n');

/** What a row of a card has room for: the first, and how many more. */
export const similarShort = (value) => {
  const names = similarNames(value);
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] || '');
};

/** A dash or a question mark says "none", which nobody has to approve. */
export const similarAnswered = (value) => {
  const names = similarNames(value);
  return names.length > 0 && !(names.length === 1 && ['-', 'N', '?'].includes(names[0].toUpperCase()));
};
