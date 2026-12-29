/**
 * Placement's rows.
 *
 * Placement and the Matrix Master are one running order (29 Dec 2026: "the
 * re-ordering should change the order of matrix master"). What Placement
 * adds is where each row ends: "the first row can be 8 but the second row
 * can be 7". So a collection keeps a list of row sizes, collections.
 * placement_rows, and the order is read into them from left to right and
 * top to bottom. The Matrix Master reads the same order and ignores them.
 *
 * A row past the end of the list holds MAX_PER_ROW.
 */
export const MAX_PER_ROW = 8;

const fit = (n) => Math.min(MAX_PER_ROW, Math.max(1, Math.round(Number(n)) || MAX_PER_ROW));

/** How many the row at `at` may hold. */
export const sizeAt = (sizes, at) => fit(sizes?.[at] ?? MAX_PER_ROW);

/** `ids` cut into rows. */
export const rowsOf = (ids, sizes) => {
  const out = [];
  for (let from = 0; from < (ids || []).length;) {
    const size = sizeAt(sizes, out.length);
    out.push(ids.slice(from, from + size));
    from += size;
  }
  return out;
};

// Nothing said about rows that hold the most there is, nor about rows
// that are not there: null is a block nobody has customized.
const tidy = (sizes) => {
  const out = sizes.map(fit);
  while (out.length && out[out.length - 1] === MAX_PER_ROW) out.pop();
  return out.length ? out : null;
};

/** The sizes with the row at `at` holding `n`. The styles flow on. */
export const resized = (ids, sizes, at, n) => {
  const now = rowsOf(ids, sizes).map((_, i) => sizeAt(sizes, i));
  if (at < 0 || at >= now.length) return tidy(now);
  now[at] = fit(n);
  return tidy(now.slice(0, rowsOf(ids, now).length));
};

/**
 * `id` put at the end of the row at `at`, which grows by one while the row
 * it came from gives one up. No other row changes. Null when there is no
 * room, or nothing would move.
 */
export const putInRow = (ids, sizes, id, at) => {
  const rows = rowsOf(ids, sizes);
  const from = rows.findIndex((r) => r.includes(id));
  if (from < 0 || !rows[at] || from === at || rows[at].length >= MAX_PER_ROW) return null;
  const next = rows.map((r) => r.filter((x) => x !== id));
  next[at].push(id);
  const last = rows.length - 1;
  const kept = next.map((r, i) => ({
    ids: r,
    // The last row is the only one that can be short of its size.
    size: i === last ? Math.max(sizeAt(sizes, i), r.length) : r.length,
  })).filter((r) => r.ids.length);
  return { ids: kept.flatMap((r) => r.ids), sizes: tidy(kept.map((r) => r.size)) };
};
