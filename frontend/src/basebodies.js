/**
 * The Base Bodies page's filtering, kept out of the page so it can be
 * tested (frontend/test/sheet.test.mjs).
 *
 * The server sends every base body with every style built on it
 * (backend/app/similar.py, base_bodies). The page filters that here
 * rather than asking again on every key typed: the whole book is about
 * 1,300 styles, so the answer is instant and the server is asked once.
 */

/**
 * The bodies that answer to `q`, with only the styles of `season`.
 *
 * Every word typed has to be in the body's name, as it is compared or as
 * it is written anywhere ("raglan" finds every raglan body; "ava raglan"
 * narrows to Ava's). A body left with no styles in the season is dropped.
 */
export const filterBodies = (groups, { q = '', season = '' } = {}) => {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const g of groups || []) {
    if (words.length) {
      const hay = `${g.key} ${(g.spellings || []).join(' ')}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
    }
    const styles = season ? g.styles.filter((s) => s.season === season) : g.styles;
    if (!styles.length) continue;
    out.push(styles === g.styles ? g : { ...g, styles, count: styles.length });
  }
  return out;
};

/** The groups in the order asked for: most styles, or by name. */
export const sortBodies = (groups, by = 'count') => {
  const list = [...(groups || [])];
  if (by === 'name') {
    list.sort((a, b) => a.body.localeCompare(b.body, undefined, { sensitivity: 'base' }));
  } else {
    list.sort((a, b) => b.count - a.count
      || a.body.localeCompare(b.body, undefined, { sensitivity: 'base' }));
  }
  return list;
};

/** The lowest and highest wholesale price among some styles, or null. */
export const priceRange = (styles) => {
  const prices = (styles || []).map((s) => s.whls_line_price_usd)
    .filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  if (!prices.length) return null;
  return [Math.min(...prices), Math.max(...prices)];
};
