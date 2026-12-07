import { useEffect, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronUp, KeyRound, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { DEFAULTS, PALETTE, colourOf, isTuned, readPalette,
         resetColour, resetPalette, setColour, watchPalette } from '../palette.js';

/**
 * The key to the Layout sheet — what the colours and marks on a card mean.
 *
 * The sheet carries meaning in colour: a repeat is tinted, a highlight pen is
 * a colour someone chose by hand, a colourway mark is a dot. All of it is
 * obvious to whoever applied it and to nobody else, so the page has to say so
 * somewhere. It floats under the TBD tray rather than sitting in the page,
 * because it is read while looking at a card, not before scrolling to one.
 *
 * ---------------------------------------------------------------------
 * TO FILL IT IN: write the rows into LEGEND below. That array is the whole
 * contents — nothing else in this file needs touching, and nothing reads it
 * from the database. One object per row:
 *
 *   heading  a divider label. On its own: { heading: 'The number' }, or
 *            with a `note` for a plain sub-line under it.
 *   sub      on a heading, makes it a sub-heading under the section
 *            above it. Without it a heading IS a section — darker,
 *            with a rule under it.
 *   also     on a heading, a second band name under the first with an "&"
 *            between them. For two bands that take the SAME keys: listing
 *            them twice says they might differ.
 *   swatch   a colour chip. Any CSS colour.
 *   round    draw the chip as a circle, for the keys that ARE circles.
 *   ring     a colour drawn as a ring OUTSIDE the chip, for a key that
 *            is a ring rather than a fill. Pair it with a `swatch` for
 *            what sits inside, usually '#fff'.
 *   cross    draw a black X through the chip, for the keys the card marks
 *            with one.
 *   mark     a character or two in a chip, for a key that is a mark rather
 *            than a colour. Use one of swatch or mark, not both.
 *   label    what it means. Short — it sits on one line. Not the name
 *            of the colour: the chip beside it already shows that.
 *   note     optional second line. Used by nothing at the moment — one
 *            line per key is the rule, and a key that needs two lines
 *            is usually a label that has not been cut down yet.
 *
 * The colours below are the card's own, taken from styles.css. If one of them
 * changes there, change it here too — a legend that disagrees with the sheet
 * is worse than no legend.
 * --------------------------------------------------------------------- */

// NO HEXES HERE ANY MORE — 2 Dec 2026. A key row names the CSS token the
// card draws it in (`token: 'chan-000'`) and the chip is filled from
// palette.js, which holds the default and whatever the team has adjusted.
//
// They used to be written out as hex, in this file, beside the same hex in
// styles.css. The two drifted the first time a colour was tuned: light pink
// was darkened for legibility and this file went on showing the old one, so
// the panel that explains the sheet was describing a colour the sheet had
// stopped drawing. A key cannot disagree with the card about a colour it
// reads off the card.
//
// Black stays a literal: it is the ink everything else is an exception to,
// there is no --pen-black, and nothing is gained by making the colour of
// plain text adjustable.
const BLACK = '#1b1b1b';

// The pens the first two bands offer, written once and used in both. A
// colour changed here changes in both places, which is the point: the same
// pen must not come to mean two things in two bands.
//
// Read down the column and the four are one rule stated twice — two pens
// for a colour that sells on both channels, two more for the same two
// states when it sells on 000 only. The channels are written "000 + SY" in
// both, in that order, so the pair reads as one phrase.
//
// No row names its own colour. The chip beside it IS the colour, and
// "Green — new colour" spends the line saying what the reader can already
// see instead of what it means. So the label is the meaning, straight.
const BAND_PENS = [
  { key: 'pen-green-both', token: 'pen-green', label: 'New colour — 000 + SY' },
  { key: 'pen-black-both', swatch: BLACK, label: 'Repeat colour — 000 + SY' },
  { key: 'pen-magenta', token: 'pen-magenta', label: 'New colour, 000 only' },
  { key: 'pen-lightpink', token: 'pen-lightpink',
    label: 'Repeat colour, 000 only' },
];

export const LEGEND = [
  { heading: 'The number' },
  { key: 'chan-000', token: 'chan-000', label: '000 only' },
  { key: 'chan-sy', token: 'chan-sy', label: 'SY only' },
  // A style with no channel recorded is drawn the same as BOTH — both
  // cells are white — so one key covers the two.
  { key: 'chan-both', swatch: '#fff', label: 'Both channels' },

  { heading: 'Above the photo' },
  // Crossed, because a filled dot on a card carries an X — the mark the
  // Matrix Master workbook puts in it. The hollow one below does not: there
  // is nothing to mark where the garment did not sell.
  { key: 'dot-000', token: 'chan-000', round: true, cross: true,
    label: 'Repeat, sold 000 last season' },
  { key: 'dot-sy', token: 'chan-sy', round: true, cross: true,
    label: 'Repeat, sold SY last season' },
  { key: 'dot-off', swatch: '#fff', round: true,
    label: 'Repeat, but not on that channel' },
  // The ring is read off the season links, not applied by hand.
  //
  // THE RING ALONE — no fill, no cross. It used to be drawn round a filled
  // 000 dot, on the reasoning that a filled dot is the only kind the card
  // rings. But that put two facts in one chip: the fill and the cross are
  // "sold 000 last season", which already has its own row three lines up,
  // and the colour had to be picked arbitrarily because the ring means the
  // same on either channel. What this row names is the ring, so the ring is
  // all it draws — the same way the yellow one below it is drawn.
  //
  // On a card the two arrive together, and the popup shows both rows: the
  // dot's own, then this. Repeating the fill here said the first thing
  // twice and the second thing once.
  { key: 'dot-ring', swatch: '#fff', round: true,
    ringToken: 'ring-orange',
    label: 'Ran in the two previous seasons' },
  // Reserved, and NOT DRAWN YET. --ring-yellow and .sheet-next-dot.ring-yellow
  // exist in styles.css, but nothing sets the class: what makes a past season
  // confirmed is still open (docs/caveats.md §10). Listed here because the
  // meaning is settled even though the mark is not.
  { swatch: '#fff', round: true, ringToken: 'ring-yellow',
    label: 'Not sure it is a repeat' },
  // No circles at all is itself the answer, and the most common one.
  { mark: '—', label: 'No circles: not a repeat' },

  // Set out by band rather than as one list of four, because WHICH pens can
  // appear differs: the first two bands take all four, the third takes two.
  // Someone reading the third band should not have to work out for
  // themselves that the two pink rows are not about it.
  //
  // Two facts crossed, not four unrelated pens: is the colour new or a
  // repeat, and does it sell on 000 only. Green/black is the first fact;
  // pink/light pink is that same fact with the second one added.
  // One title over all three bands. They are three readings of the same
  // thing — what colour a colourway's name is written in — and without it
  // the numbered headings look like three unrelated sections.
  { heading: 'Colourway font colour' },
  // One heading over both, not two headings with the same four keys under
  // each. The bands take an identical set, and printing it twice invites
  // the reader to hunt for the difference — and leaves two lists to keep
  // in step the next time a pen changes.
  { heading: '1 · Above the black rule — SAMPLE COLOUR', sub: true,
    also: '2 · Between the two rules' },
  ...BAND_PENS,
  // Two pens, not four: the band is SY-ONLY by position, so a pen saying
  // "000 only" would contradict the band it is written in.
  { heading: '3 · Below the red rule — SY-ONLY', sub: true },
  { key: 'pen-green-sy', token: 'pen-green', label: 'New colour' },
  { key: 'pen-black-sy', swatch: BLACK, label: 'Repeat colour' },

  // The pens that are not part of the grid. Green/black/pink/light pink
  // answer two questions about every colour; these three say one particular
  // thing about one colour, which is why they are listed apart rather than
  // repeated under each band.
  //
  // Where the card offers them (ZONE_PENS in SheetCard.jsx): purple between
  // the rules, red and blue below the red rule, all three in the sample
  // band. Which fits what they mean — two of the three are about SY, and SY
  // is the band under the red rule.
  { heading: 'Misc', sub: true },
  { key: 'pen-blue', token: 'pen-blue', label: 'Discontinued colour for SY' },
  { key: 'pen-purple', token: 'pen-purple', label: 'Year round colour' },
  { key: 'pen-red', token: 'pen-red', label: 'Hold colour for SY' },

  // Grey is the row as it arrives; yellow is somebody marking it. The
  // two swapped round on 1 Dec 2026 — see DEFAULT_COLORWAY_HIGHLIGHT
  // in SheetCard.jsx for why.
  { heading: 'Colourway row' },
  { key: 'lit-grey', token: 'lit-grey', label: 'Nothing said about it' },
  { key: 'lit-yellow', token: 'lit-yellow',
    label: 'Marked by hand — not final' },

  { heading: 'At the foot' },
  { swatch: '#1b1b1b', label: 'Step done' },
  { swatch: '#fff', label: 'Step not done yet' },

  // ------------------------------------------------------------------
  // The five hand marks — the band, its star and the three highlighter
  // colours — are NOT written here, and were five blank rows waiting to
  // be filled in for as long as this file has existed.
  //
  // They cannot be: they mean whatever the team decided this season, and
  // a line in a source file is one meaning for every season there will
  // ever be. They come from mark_notes instead, per season, typed by
  // whoever applied them — see MARKED_BY_HAND below and the popup that
  // shows them on hover (mark-peek, Matrix.jsx).
  // ------------------------------------------------------------------
];

/**
 * The hand marks, for the "Marked by hand" section. Order and swatch only
 * — the meaning is this season's and comes from the server.
 *
 * Kept in step with MARK_KEYS in SheetCard.jsx, which is the list the
 * server will accept a note for.
 */
export const MARKED_BY_HAND = [
  { key: 'band-purple', token: 'band-purple', label: 'Purple band' },
  { key: 'band-star', mark: '\u2605', label: 'Star on the band' },
  { key: 'hl-green', token: 'hl-green', label: 'Green highlight' },
  { key: 'hl-amber', token: 'hl-amber', label: 'Amber highlight' },
  { key: 'hl-blue', token: 'hl-blue', label: 'Blue highlight' },
];

/**
 * Every row a mark on a card can point at, by key.
 *
 * The key IS the legend. A popup showing one of these shows the same chip
 * and the same words the panel shows, because it is the same row — two
 * texts for one mark would drift the first time either was reworded.
 */
export const MARK_LOOKUP = Object.fromEntries(
  [...LEGEND, ...MARKED_BY_HAND]
    .filter((r) => r.key).map((r) => [r.key, r]));

/** The chip a key is drawn with, filled from the palette like the panel's. */
export const markFill = (row) => (row?.token ? colourOf(row.token) : row?.swatch);
export const markRing = (row) => (row?.ringToken ? colourOf(row.ringToken) : row?.ring);

/* ---------------------------------------------------------------------
 * ALL FOUR ARE DRAWN, and none of them is chosen — 2 Dec 2026.
 *
 * penOf() in SheetCard.jsx crosses the two facts the workbook's own key
 * crosses, and reads both off the data:
 *
 *   new or repeat   new_colorways, which matrix_rows works out in SQL by
 *                   matching the colour against earlier seasons of the
 *                   same product
 *   000 only        the colourway's whs_channel — or the style's, where
 *                   the colour is silent and the garment sells one way
 *                   only (effectiveChannel). 4,601 colourways came from
 *                   Salesforce with it filled in, 2,281 of them 000 only.
 *
 * So nobody can paint a name a colour the data contradicts. Magenta was a
 * hand pen until that day and is not offered any more: it is this grid's
 * pink, and one fact with two sources is a fact that disagrees with
 * itself. Nothing was lost — not one of the 4,601 rows carried a hand pen.
 *
 * There is no SY pen in the grid because the workbook has none: a colour
 * sold on SY alone sits below the red rule, where the band says it. Which
 * is why penOf will not draw the 000 pair in that band.
 *
 * The three Misc pens below ARE applied by hand, and nothing derives them,
 * so this legend is the only place their meaning is written down. They are
 * not part of the grid: the grid answers two questions about every colour,
 * and these say one particular thing about one colour.
 *
 * The four rows above, and the three below, are the workbook's own words —
 * read off the key in rows 2-6 of a printed page, in the colours it writes
 * them in (notebooks/legend_colors.py).
 * ------------------------------------------------------------------- */

/* ---------------------------------------------------------------------
 * The Sales Historical key.
 *
 * A different sheet, so a different key: the sales cards carry no
 * circles, no sample band and no checklist, and they carry two things
 * the layout sheet does not — a frame round the photo and a highlight
 * behind the name, which are the repeat verdict asked of one channel
 * each.
 *
 * Same three colours on both surfaces, listed twice on purpose: the
 * colour says WHAT and the surface says WHICH CHANNEL, so a reader who
 * saw one list would have no way to learn the second half. Drawn as the
 * card draws them — a ring for the frame, a fill for the highlight.
 *
 * Colours from --mark-good / --mark-add / --mark-drop in styles.css, by
 * name rather than by value — see the note above BAND_PENS.
 * --------------------------------------------------------------------- */

export const SALES_LEGEND = [
  { heading: 'Frame round the photo — SY' },
  { swatch: '#fff', ringToken: 'mark-good', label: 'Over the threshold, repeating' },
  { swatch: '#fff', ringToken: 'mark-add', label: 'Over the threshold, not repeating' },
  { swatch: '#fff', ringToken: 'mark-drop', label: 'Under the threshold, repeating' },

  { heading: 'Behind the name — WHS 000' },
  { token: 'mark-good', label: 'Over the threshold, repeating' },
  { token: 'mark-add', label: 'Over the threshold, not repeating' },
  { token: 'mark-drop', label: 'Under the threshold, repeating' },
  // Nothing marked is the commonest case and reads as an oversight
  // unless the key says otherwise. Three different silences, one row:
  // what they have in common is that the question cannot be answered.
  { mark: '—', label: 'Unmarked: under and not repeating, no threshold, or nothing fetched' },

  // The channel pills came off the cards on 30 Nov — the number already
  // says it. Which only holds while something says what the number says.
  { heading: 'The number' },
  { token: 'chan-000', label: '000 only' },
  { token: 'chan-sy', label: 'SY only' },
  { swatch: '#fff', label: 'Both channels' },

  // The same pens as the Matrix sheet, because it is the same colourway:
  // a name written in red there and black here would read as two
  // different things. So the same rows, from the same arrays — a pen
  // added to the Matrix key appears here without anyone remembering to
  // copy it.
  //
  // Listed once rather than per band. The Matrix splits them three ways
  // because WHICH pens a band can take differs; the sales card has no
  // bands at all, just a table of colourways, so every pen can appear
  // against any row and a band heading here would be describing a
  // sheet the reader is not looking at.
  //
  // Pink and light pink included: both are drawn, and on this sheet as
  // much as on the Matrix — penOf is one function and the colourway is
  // one colourway (see the note below LEGEND).
  { heading: 'Colourway name' },
  ...BAND_PENS,
  { token: 'pen-blue', label: 'Discontinued colour for SY' },
  { token: 'pen-purple', label: 'Year round colour' },
  { token: 'pen-red', label: 'Hold colour for SY' },
];

// An empty key still shows, as a panel saying it is not filled in yet, so it
// is visible that the thing exists. Flip this to true and the whole widget
// stays off the page until LEGEND has rows in it.
const HIDE_WHEN_EMPTY = false;

const OPEN_KEY = 'im-master:legend-open';

/**
 * `rows` is which key to draw — LEGEND for the layout sheet, which is
 * the default, or SALES_LEGEND for the sales one. Two sheets, two sets
 * of marks; one component, because the panel and its behaviour are the
 * same thing in both places.
 *
 * `flow` puts it in the page above the sheet instead of floating over
 * it. It hovered so it would be beside the card being read; what it was
 * actually beside was whichever cards it happened to cover, which is
 * the complaint. In the page it covers nothing — and it starts shut, a
 * bar the height of its own title, because a key open by default would
 * push the sheet down to explain marks nobody has asked about yet.
 */
export default function LegendKey({ title = 'Legend', rows = LEGEND, flow = false,
  // This season's hand marks: {mark: note}. Given one, the key grows a
  // "Marked by hand" section; given onMarkNote as well, the notes can be
  // written here. The sheet is where they are read — on hover — and this
  // is where they are set down, which is what a key is for.
  markNotes = null, onMarkNote = null }) {
  const [open, setOpen] = useState(!flow);
  // Adjusting the colours, rather than reading what they mean. The same
  // panel either way: the thing you are tuning is the key's own chip, so
  // showing the two at once would be the same list twice.
  const [tuning, setTuning] = useState(false);
  // Which colours have been moved. The card does not need telling — it
  // draws from the custom property — but these chips do.
  const tuned = useSyncExternalStore(watchPalette, readPalette, readPalette);

  // Remembered per browser, like the TBD tray: a panel someone collapsed
  // should stay collapsed. It is a convenience, not state anything relies
  // on — a browser that refuses to store it just starts open.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(OPEN_KEY);
      if (saved !== null) setOpen(saved === '1');
    } catch { /* starts open */ }
  }, []);

  const toggle = () => {
    setOpen((was) => {
      try { window.localStorage.setItem(OPEN_KEY, was ? '0' : '1'); } catch { /* fine */ }
      return !was;
    });
  };

  if (HIDE_WHEN_EMPTY && rows.length === 0) return null;

  // The rows are written flat — a heading, then the keys it covers —
  // and were drawn flat: every heading a line of its own, every key a
  // line of its own. Thirty keys came out as a wall with more white in
  // it than ink.
  //
  // Gathered into sections here, each with its keys and any bands under
  // it, so a section is one block that can be kept whole while the
  // browser pours them into columns. A sub-heading has to travel with
  // the section it belongs to: "3 · BELOW THE RED RULE" at the top of
  // the next column, under nothing, is a band of a sheet the reader has
  // lost track of.
  const sections = [];
  for (const row of rows) {
    const last = sections[sections.length - 1];
    if (row.heading && row.sub && last) last.subs.push({ ...row, keys: [] });
    else if (row.heading) sections.push({ ...row, keys: [], subs: [] });
    else {
      if (!sections.length) sections.push({ heading: null, keys: [], subs: [] });
      const into = sections[sections.length - 1];
      const band = into.subs[into.subs.length - 1];
      (band || into).keys.push(row);
    }
  }

  // One heading, drawn the same whether it names a section or a band.
  const headingOf = (b) => (
    <span className={`legend-group${b.sub ? ' sub' : ''}`}>
      {b.heading}
      {b.also && (
        <>
          <span className="legend-group-amp">&amp;</span>
          {b.also}
        </>
      )}
      {b.note && <span className="legend-group-note">{b.note}</span>}
    </span>
  );

  // A row names the card's own token; a few name a plain colour, because
  // white and black are not adjustable and never drift.
  const fillOf = (row) => (row.token ? colourOf(row.token) : row.swatch);
  const ringOf = (row) => (row.ringToken ? colourOf(row.ringToken) : row.ring);

  const keysOf = (b) => (b.keys.length > 0 && (
    <span className="legend-keys">
      {b.keys.map((row, j) => (
        <span className="legend-item" key={`${row.label}-${j}`}>
          {row.mark
            ? <span className="legend-mark" aria-hidden="true">{row.mark}</span>
            : <span className={`legend-swatch${row.round ? ' round' : ''}`
                + `${row.cross ? ' crossed' : ''}`}
                aria-hidden="true"
                style={{
                  background: fillOf(row) || 'transparent',
                  // Outside the chip, like the card's own ring, so it
                  // reads as a ring and not a thick border.
                  ...(ringOf(row) ? { boxShadow: `0 0 0 2px ${ringOf(row)}` } : null),
                }} />}
          <span className="legend-label">{row.label}</span>
          {row.note && <span className="legend-note">{row.note}</span>}
        </span>
      ))}
    </span>
  ));

  // Grouped as PALETTE is written, so the adjust list reads in the same
  // order as the key it is adjusting.
  const tunable = [];
  for (const colour of PALETTE) {
    const last = tunable[tunable.length - 1];
    if (last && last.name === colour.group) last.colours.push(colour);
    else tunable.push({ name: colour.group, colours: [colour] });
  }
  const moved = Object.keys(tuned).length;

  return (
    <aside className={`legend-key${open ? '' : ' shut'}${flow ? ' in-flow' : ''}`} aria-label="What the marks on a card mean">
      {/* Two controls, so two buttons: a button inside a button is not
          markup a browser will give you. */}
      <div className="legend-bar">
        <button type="button" className="legend-head" onClick={toggle} aria-expanded={open}>
          <KeyRound size={15} />
          <span className="legend-title">{title}</span>
          {!open && <ChevronUp size={15} />}
        </button>
        {open && (
          <>
            <button type="button"
              className={`legend-gear${tuning ? ' on' : ''}`}
              aria-pressed={tuning}
              title={tuning ? 'Back to what the marks mean'
                : 'Adjust these colours'}
              onClick={() => setTuning((was) => !was)}>
              <SlidersHorizontal size={14} />
              {moved > 0 && <i className="legend-gear-dot" aria-hidden="true" />}
            </button>
            <button type="button" className="legend-shut" title="Close"
              aria-label="Close" onClick={toggle}>
              <ChevronDown size={15} />
            </button>
          </>
        )}
      </div>

      {open && tuning && (
        <div className="legend-body">
          <div className="legend-list legend-tune">
            {tunable.map((group) => (
              <div className="legend-block" key={group.name}>
                <span className="legend-group">{group.name}</span>
                {group.colours.map((colour) => (
                  <label className="legend-tune-row" key={colour.token}>
                    {/* The browser's own picker: hue, saturation and
                        lightness, an eyedropper on most of them, and
                        nothing for this app to maintain. */}
                    <input type="color" className="legend-tune-dab"
                      value={colourOf(colour.token)}
                      aria-label={colour.label}
                      onChange={(e) => setColour(colour.token, e.target.value)} />
                    <span className="legend-label">{colour.label}</span>
                    {isTuned(colour.token) && (
                      <button type="button" className="legend-tune-back"
                        title={`Put it back to ${DEFAULTS[colour.token]}`}
                        aria-label={`Put ${colour.label} back`}
                        onClick={() => resetColour(colour.token)}>
                        <RotateCcw size={11} />
                      </button>
                    )}
                  </label>
                ))}
              </div>
            ))}
          </div>
          {moved > 0 && (
            <button type="button" className="btn-chip ghost legend-tune-all"
              onClick={resetPalette}>
              <RotateCcw size={12} />
              {`Put all ${moved} back`}
            </button>
          )}
        </div>
      )}

      {open && !tuning && (
        <div className="legend-body">
          {rows.length === 0 ? (
            <p className="legend-empty">Not filled in yet.</p>
          ) : (
            <ul className="legend-list">
              {sections.map((sec, i) => (
                // The heading is the identity here — there is no id to
                // key on, and these are written by hand, not reordered
                // at runtime.
                <li key={`${sec.heading || 'keys'}-${i}`} className="legend-block">
                  {sec.heading && headingOf(sec)}
                  {keysOf(sec)}
                  {sec.subs.map((band, j) => (
                    <span className="legend-band" key={`${band.heading}-${j}`}>
                      {headingOf(band)}
                      {keysOf(band)}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}

          {markNotes && (
            <div className="legend-hand">
              <span className="legend-group">Marked by hand</span>
              {MARKED_BY_HAND.map((m) => (
                <label className="legend-hand-row" key={m.key}>
                  {m.mark
                    ? <span className="legend-mark" aria-hidden="true">{m.mark}</span>
                    : <span className="legend-swatch" aria-hidden="true"
                        style={{ background: colourOf(m.token) }} />}
                  <span className="legend-label">{m.label}</span>
                  {onMarkNote ? (
                    <input type="text" className="legend-hand-note"
                      value={markNotes[m.key] || ''}
                      placeholder="What it means this season"
                      aria-label={`What ${m.label} means`}
                      maxLength={80}
                      // On blur, not on every keystroke: this is one row in
                      // a table every card on the sheet reads, and a write
                      // per character would be a write per character.
                      onChange={(e) => onMarkNote(m.key, e.target.value, false)}
                      onBlur={(e) => onMarkNote(m.key, e.target.value, true)} />
                  ) : (
                    <span className={`legend-hand-said${markNotes[m.key] ? '' : ' is-blank'}`}>
                      {markNotes[m.key] || 'Not said yet'}
                    </span>
                  )}
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
