/**
 * Pieces per box taken from a style packed before (sections/SimilarPacking.jsx).
 *
 * Kept apart from the panel so the copying, which is the part that writes,
 * can be tested without a browser. A match's boxes come from the server as
 * `[{size, pcs_per_box}]`; this style's sizes are the form's `sizes`.
 */

const sameSize = (a, b) => String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase();

/** The match's figure for one size, or null when it has none. */
export const boxFor = (pcs, size) => {
  const hit = (pcs || []).find((p) => sameSize(p.size, size));
  return hit && hit.pcs_per_box != null ? Number(hit.pcs_per_box) : null;
};

/**
 * This style's sizes with the match's pieces per box put in. A size the
 * match has no figure for keeps what it had, and a size the match has that
 * this style does not is left out: Use fills boxes, it never adds a size.
 */
export const applyPacking = (sizes, pcs) => (sizes || []).map((x) => {
  const n = boxFor(pcs, x.size);
  return n == null ? x : { ...x, pcs_per_box: n };
});

/** This style's sizes the match has no figure for. */
export const missingSizes = (sizes, pcs) => (
  (sizes || []).filter((x) => boxFor(pcs, x.size) == null).map((x) => x.size));

/**
 * Whether the boxes already hold this match's figures: every size the two
 * share is the same, and they share at least one.
 */
export const packingInUse = (sizes, pcs) => {
  const shared = (sizes || []).filter((x) => boxFor(pcs, x.size) != null);
  return shared.length > 0 && shared.every(
    (x) => x.pcs_per_box != null && x.pcs_per_box !== ''
      && Number(x.pcs_per_box) === boxFor(pcs, x.size));
};

/** What the boxes hold now, size by size: what Undo puts back after a Use. */
export const packingSnapshot = (sizes) => (
  (sizes || []).map((x) => ({ size: x.size, pcs_per_box: x.pcs_per_box ?? null })));

/**
 * Put back what a snapshot held, empty boxes included (which applyPacking,
 * filling only what a match has, would skip). A size added since keeps
 * what it has.
 */
export const restorePacking = (sizes, before) => (sizes || []).map((x) => {
  const was = (before || []).find((b) => sameSize(b.size, x.size));
  return was ? { ...x, pcs_per_box: was.pcs_per_box } : x;
});
