/**
 * New or Repeat: the label on the card, as a filter on the Matrix.
 *
 * Asked for by Paola on 2 Jan 2027: "filter new and repeat styles", for
 * every season.
 *
 * The card prints one of two words, off last_season: EXACT REPEAT when the
 * garment ran in an earlier season, NEW when it did not (SheetCard.jsx). It
 * is worked out and never stored, so no style is without one. A repeat that
 * comes back in a new colour is still a repeat: the colour is what is new,
 * and it is said in the colour's own pen.
 */
export const isRepeat = (r) => Boolean(r?.last_season);

export const NEW_REPEAT = [
  { key: 'new', label: 'NEW', title: 'Styles that did not run in any earlier season' },
  { key: 'repeat', label: 'REPEAT', title: 'Styles that ran in an earlier season, also with new colours' },
];

/** The styles any of the ticks lets through; nothing ticked is all of them,
 *  like yarnKept. */
export const newRepeatKept = (items, picked) => {
  if (!picked?.length) return items || [];
  return (items || []).filter((r) => picked.includes(isRepeat(r) ? 'repeat' : 'new'));
};
