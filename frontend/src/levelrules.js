import { useEffect, useLayoutEffect } from 'react';

/**
 * The thin black rule, straight across a row of cards.
 *
 * The rule sits under the sample colour — the one the garment is shown in —
 * and the workbook draws it straight across the sheet. A sheet is read by
 * running an eye along it, and a rule that steps up and down from card to
 * card is a rule you have to find on each one.
 *
 * The band BELOW it has had this since it was built, by count: every card in
 * a row pads to the most rows any of them needs (`rowMainRows` in
 * SheetCard.jsx), which lines the red rule up. Counting cannot do the black
 * one, because what throws it off is not how many rows there are:
 *
 *  - **The style's name wraps.** "STAR SLOUCHY EMBROIDERED CREW COTTON" is
 *    three lines where its neighbour is two, which puts everything under it
 *    — the repeat line, the tag, the colours, the rule — 16px lower. This is
 *    the one that does it, on a season of real names.
 *  - **A colourway name wraps.** "KHAKI/BREAKER WHITE MYKONOS/VERDIGRIS" is
 *    one colourway and two lines tall.
 *  - **A card has two sample colours.** 163 styles do.
 *
 * So this measures, in two places, and the rule lands level whichever of the
 * three it was:
 *
 *  1. the name is padded until every card's colour block STARTS at the same
 *     height — that catches anything above it, not only the name;
 *  2. the sample band is padded until every card's is the same HEIGHT.
 *
 * A row is the cards that share a top edge. Grid items in one row do, so
 * there is nothing to work out from the column count — the browser has
 * already decided, and asking it is both simpler and right when the track
 * list is `auto-fill` and changes with the window.
 *
 * The slack lands under the name and above the rule, which is where the
 * card already has its quiet space. Nothing is written to a style: this is
 * two inline styles on two elements, undone and redone on every layout.
 *
 * A MARGIN under the name, not padding. `.sheet-name` reserves two lines
 * with a min-height, and with border-box sizing padding is absorbed into
 * that reserve — a one-line name took the padding and did not move an inch,
 * which is a quiet half-fix that looks like a flaky one.
 */

/** Below half a pixel is rounding, and writing it churns the layout. */
const NUDGE = 0.5;

/**
 * Level the rules inside one grid.
 *
 * Cleared first, in a pass of its own: padding left over from the last
 * layout measures as the card's own shape, so without the clear a row could
 * only ever grow — a long-named card dragged out of a row would leave the
 * gap it made behind it for ever.
 *
 * Then every measurement is taken before any is written. Mixing the two
 * makes the browser lay the page out once per card instead of once per
 * grid, which on a block of forty is the difference between nothing and a
 * stutter on every keystroke in the search box.
 */
export const levelRules = (grid) => {
  if (!grid) return;
  const cards = grid.querySelectorAll('.sheet-card');
  if (!cards.length) return;

  for (const card of cards) {
    const name = card.querySelector('.sheet-name');
    if (name) name.style.marginBottom = '';
    const band = card.querySelector('.band-sample');
    if (band) band.style.minHeight = '';
  }

  const seen = [];
  for (const card of cards) {
    const top = card.getBoundingClientRect().top;
    // With the Colorways switch off there are none, and what the names
    // would push out of line is the ticks or the attribute rows.
    const first = card.querySelector('ul.sheet-colours')
      || card.querySelector('.sheet-steps, .sheet-attrs');
    const band = card.querySelector('ul.band-sample');
    seen.push({
      row: Math.round(card.offsetTop),
      name: card.querySelector('.sheet-name'),
      // Where the colours begin, measured from the top of the card.
      start: first ? first.getBoundingClientRect().top - top : null,
      band,
      height: band ? band.getBoundingClientRect().height : null,
    });
  }

  const lowest = new Map();    // the latest any card's colours start
  const tallest = new Map();   // the tallest sample band
  for (const { row, start, height } of seen) {
    if (start != null) lowest.set(row, Math.max(lowest.get(row) ?? 0, start));
    if (height != null) tallest.set(row, Math.max(tallest.get(row) ?? 0, height));
  }

  for (const { row, name, start, band, height } of seen) {
    if (name && start != null) {
      const gap = lowest.get(row) - start;
      name.style.marginBottom = gap > NUDGE ? `${gap}px` : '';
    }
    if (band) {
      const want = tallest.get(row);
      // Only the short ones are told anything. Writing the tallest card's
      // own height back on it would freeze its band at a measurement, so a
      // colour added to it afterwards would have nowhere to go.
      band.style.minHeight = want > height + NUDGE ? `${want}px` : '';
    }
  }
};

/**
 * Keep them level, for as long as the grid is on screen.
 *
 * Three things move the rule, and each is watched where it happens:
 *
 *  - the cards change — a colour added, a card dragged, the search narrowing
 *    the block. Every one of those is a render, so the layout effect runs
 *    with no dependency list rather than a list that would have to be kept
 *    in step with everything a card can draw.
 *  - the window changes width and the grid rewraps, which makes different
 *    rows out of the same cards.
 *  - the webfont arrives after first paint and every line changes height,
 *    which is exactly when a name starts or stops wrapping.
 *
 * The observer watches WIDTH only. Levelling changes the grid's height,
 * which would fire the observer, which would level again: the resize loop
 * the browser warns about. Width is what rewraps the rows and the one
 * thing this cannot itself change.
 */
export function useLevelRules(ref) {
  useLayoutEffect(() => { levelRules(ref.current); });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let was = el.clientWidth;
    const watch = new ResizeObserver(() => {
      const now = el.clientWidth;
      if (now === was) return;
      was = now;
      levelRules(el);
    });
    watch.observe(el);
    let live = true;
    document.fonts?.ready.then(() => { if (live) levelRules(el); });
    return () => { live = false; watch.disconnect(); };
  }, []);
}
