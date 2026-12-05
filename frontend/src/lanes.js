/**
 * Splitting one style's colours down several short columns.
 *
 * The SY-AV and 000-AV sheets draw a column per style and a cell per
 * colour. A style with nine colours made a column nine cells tall, and
 * since every other style on the row is shorter, the section became one
 * tall column beside a row of stubs — and the page grew a sideways
 * scrollbar to fit it all.
 *
 * So a column is capped, and a style that does not fit runs on into the
 * next column beside it, under one number.
 *
 * EVENLY, not greedily. Filling to the cap first gives nine colours
 * 4 + 4 + 1, and the 1 is a column with a single cell in a block of
 * fours — it reads as a style of its own rather than as the tail of the
 * one before it. Spread, the same nine are 3 + 3 + 3.
 *
 * The order is kept: reading down the first column and on down the
 * second is the alphabetical order the sheet is sorted into. Nothing
 * here reorders anything.
 */

/** How many cells a column may hold before the style runs on. */
export const PER_COLUMN = 4;

/**
 * One style's colours as the columns to draw them in.
 *
 *   spread(['a'], 4)                      -> [['a']]
 *   spread(['a','b','c','d'], 4)          -> [['a','b','c','d']]
 *   spread(['a','b','c','d','e'], 4)      -> [['a','b','c'], ['d','e']]
 *
 * Five is the case worth naming: filled greedily it is 4 + 1, and what
 * is wanted is 3 + 2.
 */
export const spread = (items, per = PER_COLUMN) => {
  const all = items || [];
  const cap = Math.max(1, per);
  // A shortcut, not a rule: the loop below returns the same single
  // column for anything that fits. Checked by running both ways
  // over 1..60, so changing it cannot change a layout.
  if (all.length <= cap) return [all];
  // The fewest columns that can hold them, then shared out between
  // those columns rather than poured into them.
  //
  // The remainder goes ONE to a column, left to right. Slicing at a
  // fixed size instead leaves it all on the end — ten colours come out
  // 4 + 4 + 2 rather than 4 + 3 + 3, which is the greedy fill again
  // with an extra step.
  const columns = Math.ceil(all.length / cap);
  const small = Math.floor(all.length / columns);
  const tall = all.length % columns;          // how many get one more
  const out = [];
  let at = 0;
  for (let i = 0; i < columns; i += 1) {
    const take = small + (i < tall ? 1 : 0);
    out.push(all.slice(at, at + take));
    at += take;
  }
  return out;
};
