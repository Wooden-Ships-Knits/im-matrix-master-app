import { Fragment, memo, useEffect, useId, useRef, useState } from 'react';
import { Camera, GripVertical, Shirt, ImagePlus, Star, Plus, X, Check, StickyNote, Lock, LockOpen, FlaskConical } from 'lucide-react';
import PhotoViewer, { usePhotoPeek } from '../components/PhotoViewer.jsx';
import TagMore, { TAG_ROOM, oneLine, tagIsLong } from './TagMore.jsx';
import { commaDecimal } from '../format.js';
import { serverText } from '../i18n/index.js';
import { effectiveChannel } from '../channel.js';
import { plyBadge, yarnBadge } from '../yarn.js';
import { similarShort, similarText } from '../similarlist.js';

/**
 * One style, as the Matrix Master and Sales History sheets draw it.
 *
 * Shared by the printed sheet and the Matrix screen so the thing the team
 * arranges is the thing that comes out of the printer. Two layouts of the
 * same card would drift within a week.
 *
 * Editing is the only difference between the two: pass onEdit and the band,
 * the highlight, the note, the colourway tag and the photo can be changed
 * from the card. The eleven attribute rows cannot, in either place — they are
 * typed in the style editor's Index Matrix section, which is their one home.
 * Everything else — the photo, the name, the colourways, the step chips, the
 * sales table, the repeat colouring — is the same code in both places.
 */

/**
 * How many characters of note fit on a card before it is folded away.
 *
 * At the Matrix's 160px a line holds about thirty, so this is two
 * lines and a bit — enough that most notes ("DISCUSS WITH PB", "Repeat 000
 * + SY") are never folded, and the paragraphs always are.
 */
const LONG_NOTE = 64;

// The note panel's width plus the gap it leaves, for working out
// whether it still fits to the right of the card.
const PANEL_PX = 276;

// Sold quantity for one colourway on one channel.
export const qty = (style, colour, channel) => style.sales?.[colour]?.[channel] ?? null;

export const sum = (style, channel) => {
  const values = style.colorways
    .map((c) => qty(style, c, channel))
    .filter((v) => v != null);
  return values.length ? values.reduce((a, b) => a + Number(b), 0) : null;
};

export const cell = (v) => (v == null ? '' : Number(v).toLocaleString('en-US'));

/**
 * The Matrix Master colouring: two facts crossed.
 *
 *                     sold >= threshold      sold < threshold
 *   repeating           good (green)           drop (blue)
 *   not repeating       add  (red)             — nothing
 *
 * "Repeating" means the same garment runs again a year later in the same
 * half of the year (F26 -> F27), which the product link answers.
 *
 * Returns null — no colour at all — whenever the question cannot be
 * answered: no threshold set, or no sales fetched. Colouring an unknown
 * green or red is worse than leaving it plain, because a colour reads as
 * a decision somebody made.
 *
 * Here rather than on the printed sheet because the sheet is drawn in two
 * places now — Sales Historical shows it on screen — and the same card
 * marked differently in each would be the worst of both.
 */
export const repeatVerdict = (repeating, sold, threshold) => {
  if (!threshold || sold == null) return null;
  const above = Number(sold) >= Number(threshold);
  if (repeating && above) return 'good';
  if (!repeating && above) return 'add';
  if (repeating && !above) return 'drop';
  return null;
};

/**
 * Let a multi-colour name wrap at its separators.
 *
 * "DARKEST INDIGO/RED/TWILIGHT SKY" breaks fine at the spaces, but
 * "WHITE/CASHEW/KHAKI" is one unbreakable word to the browser and runs
 * straight out of a 20mm card into the next one. A zero-width space after
 * each "/" gives it somewhere to break — at the separator, which is where a
 * person would break it too, rather than mid-word.
 *
 * The character is invisible and copies as nothing, so the name still reads
 * and still pastes cleanly. Written as an escape because this is a JS string;
 * in JSX text it would print literally.
 */
export const breakable = (text) => String(text ?? '').replace(/\//g, '/​');

// The workbook marks a style that sells through one channel only, and BOTH
// where it sells through either. A blank is the one case left unbadged: the
// workbook never filled it in, and that is not the same as "both".
export const CHANNEL_MARK = { '000 ONLY': 'whs', 'SY ONLY': 'sy', BOTH: 'both' };

// The order a click walks through, matching WHS_CHANNELS in repo.py. BOTH is
// first because it is the uncoloured cell: white, then pink, then red.
export const WHS_CHANNELS = ['BOTH', '000 ONLY', 'SY ONLY'];

/**
 * The channel one click along from this one.
 *
 * A style with no channel at all sits where BOTH sits — both cells are white —
 * so it steps to 000 ONLY rather than to BOTH, which would spend a click
 * changing nothing a person can see. The cost is that a blank, once clicked,
 * has become an answer; that is the point of clicking it.
 */
export const nextChannel = (current) => {
  const at = WHS_CHANNELS.indexOf(current);
  return WHS_CHANNELS[(at < 0 ? 0 : at) + 1] || WHS_CHANNELS[0];
};

/**
 * Number a collection's cards the way the workbook does.
 *
 * Two sequences running side by side: styles sold only on the web store get
 * their own "S" numbering, everything else shares the plain one. So a
 * collection reads 1, 2, 3, S1, 4, 5, S2, S3 — the S numbers are not gaps in
 * the main run, they are a second run.
 *
 * Worked out over the whole collection rather than a page, because a card's
 * number has to mean the same thing whichever sheet it lands on.
 *
 * Returns {style id: label}, keyed rather than positional so a page can look
 * up its own cards after the list has been cut up.
 */
// The highlighter bar. No fixed meaning — it marks whatever the collection is
// being worked through for this week — so the card only knows which colour,
// never why. Cycling through them and back to none is quicker than a picker
// when a whole block is being marked up.
export const HIGHLIGHTS = ['green', 'amber', 'blue'];

// The pen a colourway's name is written in. Same idea as the card's
// highlighter — no fixed meaning — and the same cycle back to the ordinary
// colour, so one click both marks and unmarks.
// Kept in step with COLORWAY_MARKS in backend/app/repo.py — this decides
// which pen comes next, that decides which the server accepts.
// The second bar. One colour today; kept as a list so adding another is a
// line of CSS rather than a change of shape.
export const BAND_COLOURS = ['purple'];

/**
 * The hand-applied marks a season can record a meaning for.
 *
 * These are the marks nothing derives. Everything else the card draws — the
 * number's channel colour, the repeat circles, a colourway's pen — is read
 * off the data, so its meaning is fixed and written in LegendKey.jsx. These
 * mean whatever the team decided this season, and until somebody writes it
 * down the sheet is only readable by whoever marked it up.
 *
 * Kept in step with MARK_KEYS in backend/app/repo.py.
 */
/**
 * The pens whose legend row does not depend on which band they are in.
 *
 * The four Misc pens say one particular thing about one colour, and the
 * 000-only pair names its channel outright; none of them reads differently
 * above or below a rule. Green and black do — in the SY-only band green is
 * "New colour", everywhere else "New colour — 000 + SY" — so those two are
 * keyed with their band and are not on this list.
 */
export const ONE_KEY_PENS = ['red', 'purple', 'blue', 'magenta', 'lightpink'];

export const MARK_KEYS = [
  ...BAND_COLOURS.map((c) => `band-${c}`),
  ...HIGHLIGHTS.map((c) => `hl-${c}`),
];

// What to call each one when its meaning is shown. Not the key, which is a
// colour and a bar nobody says out loud, and not the meaning, which is the
// thing being looked up.
export const MARK_LABEL = {
  ...Object.fromEntries(BAND_COLOURS.map(
    (c) => [`band-${c}`, `${c[0].toUpperCase()}${c.slice(1)} band`])),
  ...Object.fromEntries(HIGHLIGHTS.map(
    (c) => [`hl-${c}`, `${c[0].toUpperCase()}${c.slice(1)} highlight`])),
};

export const nextBand = (current) => {
  const at = BAND_COLOURS.indexOf(current);
  return at === BAND_COLOURS.length - 1 ? '' : BAND_COLOURS[at + 1];
};

// The ring round a past-season circle. Not a pen any more: orange is derived
// from the season links (ran in the two previous seasons) and nothing cycles
// through these. Yellow is reserved — it is meant to mean "ran before, but
// that past season is not confirmed", and what confirms a season is still open
// (docs/caveats.md §10). Kept in step with RING_MARKS in backend/app/repo.py.
export const RING_MARKS = ['yellow', 'orange'];

// The background behind a colourway name, as opposed to the pen it is
// written in. Kept in step with COLORWAY_HIGHLIGHTS in backend/app/repo.py.
//
// Every row has one: there is no plain white state. Clicking switches
// between the two, so this is a switch rather than a cycle — nothing
// is ever unset on screen, whatever the column holds.
//
// GREY is the row nobody has said anything about — 1 Dec 2026, when
// the colourways arrived from Salesforce. Yellow used to be that row,
// which was defensible while every colour had been typed in by hand
// and none of them was final; with 2,959 colours imported at once it
// made the whole app a wall of highlighter, and said "not final yet"
// about every colour in the database. Yellow is now the mark somebody
// applies, which is what a highlighter is for.
export const COLORWAY_HIGHLIGHTS = ['yellow', 'grey'];
export const DEFAULT_COLORWAY_HIGHLIGHT = 'grey';

export const litOf = (stored) => (
  COLORWAY_HIGHLIGHTS.includes(stored) ? stored : DEFAULT_COLORWAY_HIGHLIGHT);

export const nextColorwayHighlight = (current) => (
  litOf(current) === 'grey' ? 'yellow' : 'grey');

// The pens a person can apply by hand. Green is NOT among them any more: it
// means "this colour is new this season", which the app works out from the
// earlier seasons of the same garment, so it is not something to choose.
// Black — no pen at all — means the colour was carried over.
/**
 * The name to print on a card, for the sheet it is being printed on.
 *
 * A garment can be listed on the web store under a name of its own — the
 * store writes for a shopper and the line sheet for a buyer — and the
 * editor asks for it with a tick box, so a style either has one or has
 * nothing (migration 0035). On SY-AV, where the sheet is the store's own
 * window, the store's name is the right one to show.
 *
 * Everywhere else `style_name` stands. It is the key that sales matching,
 * season links and the SKU all read, and a sheet showing one name while
 * the system matched on another would be two answers to "which garment is
 * this". For the same reason the API sends both and swaps neither: this is
 * the one place the choice is made, and anything else reading the endpoint
 * makes it the same way.
 *
 * `channel` is the AV sheet's own — 'sy', '000', or 'all' for Shoot — and
 * null on Matrix Master and Pricing. Only 'sy' swaps.
 *
 * Lives here with the card's other worked-out facts, but the card itself
 * does not call it: the three AV sheets are drawn by Matrix.jsx's own
 * `.sy-cell` layout, not by SheetCard, and SheetCard only ever draws
 * Matrix Master and Pricing — both of which are the line sheet.
 */
export const nameOn = (style, channel = null) => (
  channel === 'sy' && style?.name_sy ? style.name_sy : style?.name);

// The three bands of the colourway list, top to bottom. Matches
// COLORWAY_ZONES in backend/app/repo.py.
export const COLORWAY_ZONES = ['sample', 'main', 'extra'];

export const zoneOf = (style, colour) => {
  const z = style?.colorway_zones?.[colour];
  return COLORWAY_ZONES.includes(z) ? z : 'main';
};

/**
 * Whether a colourway may live in this band, given what the style sells
 * through.
 *
 * The two lower bands are the two channels: between the rules is WHS 000,
 * below the red rule is SY. A style that sells through one channel only has
 * one band it can put a colour in.
 *
 * A blank channel allows both. "Not recorded" is not "neither", and 257
 * styles came from the workbook without one — locking their colourways away
 * behind a field nobody has filled in would be wrong.
 */
export const allowsZone = (style, zone) => {
  const channel = style?.whs_channel;
  if (zone === 'main') return channel !== 'SY ONLY';
  if (zone === 'extra') return channel !== '000 ONLY';
  return true;                       // the sample band is not a channel
};

/**
 * Whether a band is DRAWN on the card at all.
 *
 * allowsZone says whether a colour may live in a band; this says whether the
 * band is there to see. The difference is a style that sells through SY only:
 * the whole 000 half of the card — the sample colour above the black rule and
 * the list between the rules — is not a faded half, it is absent. What is
 * left is the SY-ONLY band under the red rule, which is the whole card.
 *
 * The other way round is narrower. A 000-only style loses the band below the
 * red rule and keeps the rest, because the sample colour and the list between
 * the rules are the 000 half, not a third thing.
 *
 * Hiding a band does not delete what is in it — `byZone` folds its colours
 * into the band that stands in its place. See `standsInFor`.
 */
export const showsZone = (style, zone) => (
  style?.whs_channel === 'SY ONLY' ? zone === 'extra' : allowsZone(style, zone));

/**
 * The band a hidden one hands its colours to.
 *
 * A band is only ever hidden because the style sells through one channel,
 * and that leaves exactly one band standing: the SY-ONLY list under the red
 * rule, or the 000 list between them. Colours filed in a band the card no
 * longer draws are shown there instead of vanishing — 301 styles are marked
 * SY ONLY and not one of them has a colour under the red rule, because the
 * bands were filled in before the channel was.
 *
 * Nothing is written. This is how the card READS the data; the stored band
 * is left alone, for the day the style sells both ways again.
 */
export const standsInFor = (style) => (
  style?.whs_channel === 'SY ONLY' ? 'extra' : 'main');

// The sample band holds the reps' colours, above the black rule: up to two
// since 23 Dec 2026 ("the Reps color ... actually can be added up to 2
// colorways"). It was one, the colour the garment is shown in. With one in
// it the band shows the colour AND its add bar; with two, the add bar goes.
export const ZONE_LIMIT = { sample: 2 };

/**
 * A card split in two, one per reps' colour (23 Dec 2026, migration 0056).
 *
 * A style whose two reps' colours each want a card of their own is drawn
 * twice side by side: "20-A" with the first reps' colour and everything
 * below the black rule, "20-B" with the second reps' colour alone. It is
 * one style: the split is how the sheet draws it. Saved (matrix_split) so
 * everybody sees the same sheet and it prints the same way.
 *
 * Only while the style HAS two reps' colours. With one, the flag waits and
 * the style is one card.
 */
export const isSplit = (style) => (
  Boolean(style?.matrix_split) && byZone(style).sample.length === 2);

/** What one half of a split card draws: its reps' colour, and on A the rest. */
export const splitBands = (bands, part) => (part === 'B'
  ? { sample: bands.sample.slice(1, 2), main: [], extra: [] }
  : { ...bands, sample: bands.sample.slice(0, 1) });

/** The cards a list of styles is drawn as, in order: two for a split style. */
export const cardsOf = (items) => (items || []).flatMap((style) => (isSplit(style)
  ? [{ style, part: 'A' }, { style, part: 'B' }]
  : [{ style, part: null }]));

/** A card's number: "20", or "20-A" and "20-B" for the halves of a split. */
export const partNumber = (number, part) => (
  part && number != null ? `${number}-${part}` : number);

// How many rows a style's main band needs. The page asks every card in a
// block and passes the largest back down as `minMainRows`, so the red rule
// lands at the same height across the block — see the prop.
export const mainRowCount = (style) => byZone(style).main.length;

/**
 * How many rows each card's main band should occupy — one figure per card,
 * worked out from the cards it is actually beside.
 *
 * The red rule under the main band has to line up with its NEIGHBOURS, and a
 * card's neighbours are the cards in the same row of the grid. Taking the
 * tallest in the whole collection instead, one style with fourteen
 * colourways stretches every card in it — including the rows above, which
 * that style is nowhere near and never seen next to.
 *
 * `columns` is how many cards the grid is fitting across, which only the
 * rendered grid knows: the track is `auto-fill`, so it changes with the
 * window. The rule therefore re-aligns when the grid rewraps. That is the
 * trade, and it is the right way round — a rule straight across a row you
 * can see beats a rule straight across a collection you have to scroll.
 *
 * Nothing measured yet (0, or the grid not laid out) means every card asks
 * for its own height and none is padded, which is the safe thing to draw
 * for the one frame before the measurement lands.
 *
 * `wide` says which cards take two columns (Extend). One that does not fit
 * at the end of a row starts the next, as the grid places it.
 */
export const rowMainRows = (items, columns, wide = []) => {
  const own = (items || []).map(mainRowCount);
  if (!(columns > 0)) return own;
  let row = 0;
  let used = 0;
  const rows = own.map((_, i) => {
    const takes = Math.min(wide[i] ? 2 : 1, columns);
    if (used + takes > columns) { row += 1; used = 0; }
    used += takes;
    return row;
  });
  return rows.map((at) => Math.max(...own.filter((_, i) => rows[i] === at)));
};

export const zoneIsFull = (bands, zone) => (
  ZONE_LIMIT[zone] != null && (bands[zone] || []).length >= ZONE_LIMIT[zone]);

// The two bands that keep themselves in alphabetical order. The sample band
// does not: it is the colour the garment is shown in, and where it sits is a
// decision rather than a letter.
export const SORTED_ZONES = ['main', 'extra'];

// localeCompare, not <, so AP·RÈS files under A with the rest of the As
// instead of after Z — a plain comparison sorts by code point.
const alphabetical = (a, b) => String(a).localeCompare(String(b));

/**
 * A style's colourways split into the three bands.
 *
 * The main and extra bands come back sorted A–Z, so a colour dropped into one
 * lands where the alphabet puts it and there is no second, invisible order to
 * disagree with. Sorting on the way out as well as on the way in means a row
 * stored out of order — by an import, or by an older version of this code —
 * still reads correctly.
 *
 * Anything with no band recorded falls into 'main', so a row the server has
 * not told us about appears somewhere rather than vanishing between the rules.
 *
 * These are the bands AS THE CARD DRAWS THEM, not as they are stored: a band
 * the style's channel hides passes its colours to the one standing in its
 * place — see standsInFor. So this is what to ask for the card, and
 * `style.colorway_zones` is what to ask for the record.
 */
export const byZone = (style) => {
  const out = { sample: [], main: [], extra: [] };
  for (const c of style?.colorways || []) out[zoneOf(style, c)].push(c);
  const kept = standsInFor(style);
  for (const z of COLORWAY_ZONES) {
    if (z === kept || showsZone(style, z) || out[z].length === 0) continue;
    out[kept] = out[kept].concat(out[z]);
    out[z] = [];
  }
  for (const z of SORTED_ZONES) out[z].sort(alphabetical);
  return out;
};

/**
 * The pens applied by hand, and what each one means.
 *
 *   red      hold colour for SY
 *   purple   year-round colour
 *   magenta  new colour, 000 only
 *   blue     discontinued colour for SY
 *
 * Nothing derives these — someone picks them by clicking a name — so this
 * comment and the Misc rows in LegendKey.jsx are the only places the
 * meanings are written down. Keep the two in step.
 *
 * Magenta is the odd one out: it answers the same two questions as the
 * green/black base (new or repeat, both channels or 000 only) rather than
 * saying something extra, which is why the legend lists it in the band grid
 * and the other three under Misc.
 */
export const COLORWAY_MARKS = ['red', 'purple', 'magenta', 'blue'];

/**
 * The pens a colour can be given by hand, in the order a click walks
 * through them.
 *
 * TWO, and both say the same KIND of thing: this colour is not to be sold
 * on SY. Red holds it, blue discontinues it, and either takes the colour
 * off the SY-AV sheet — see systop.js, and repo.py, which is what actually
 * drops it. The mark stays on the Master card, which is the point: the
 * sheet of what is for sale stops showing it, and the sheet the team works
 * on says why.
 *
 * In EVERY band, since 9 Dec 2026. They used to depend on the band — red
 * and blue below the red rule, purple between the rules — which left the
 * middle band unable to say "do not sell this on SY" at all, about colours
 * that sell on SY like any other.
 *
 * TWO PENS HAVE COME OUT OF THIS, and for the same reason both times: a
 * fact the data already holds must not also be a thing somebody paints on.
 *
 *   MAGENTA, 2 Dec 2026 — "new colour, 000 only" is two facts the data
 *   holds, so penOf reads it off the channel.
 *   PURPLE, 9 Dec 2026 — "year round colour" follows from the rollover
 *   rule, so it is not painted by hand either.
 *
 * Both stay in COLORWAY_MARKS because the server still accepts a row
 * carrying them, and a mark already written is still drawn where its band
 * allows it. One row in the whole book carries a hand pen at all, and it
 * is blue.
 *
 * The base underneath is not in here: green/black and the 000 pair are
 * read off the data — see penOf.
 */
export const HAND_PENS = ['red', 'blue'];

export const ZONE_PENS = {
  sample: HAND_PENS,
  main: HAND_PENS,
  extra: HAND_PENS,
};

export const pensFor = (zone) => ZONE_PENS[zone] || HAND_PENS;

/**
 * The pen a colourway's name is written in — TWO FACTS CROSSED.
 *
 * Straight off the workbook's own key, which every printed page carries in
 * rows 2-6 and which nothing had ever read (read_matrix.py skips those rows
 * and switches openpyxl's stylesheet off entirely). In its own colours:
 *
 *     NEW COLOR           green        00B050
 *     REPEAT COLOR        black
 *     000 ONLY COLOR      pink         FF00FF
 *     000 REPEAT COLOR    light pink   FF99FF
 *
 * So green/black answers "is this colour new to this garment", and the pink
 * pair answers the same question for a colour that goes to WHOLESALE ONLY.
 * Both halves are read off the data and neither is chosen: new/repeat comes
 * from new_colorways, which matrix_rows works out in SQL against earlier
 * seasons of the same product, and the channel from the colourway's own
 * whs_channel — or the style's, where the colour is silent and the garment
 * sells one way only (effectiveChannel).
 *
 * THERE IS NO SY PEN, and that is not an omission: a colour sold on SY and
 * nowhere else lives below the red rule, where the band it is written in
 * already says so. Which is why the 000 pens cannot apply in that band —
 * a pink name under the red rule would contradict the rule above it.
 *
 * A hand-applied pen still wins where one exists, because someone meant it.
 */
export const NAME_PENS = {
  '000 ONLY': { new: 'magenta', repeat: 'lightpink' },
  // Both channels, SY only, and nobody-has-said all read the same way. The
  // first two are the workbook's green/black; the third is not an answer,
  // and drawing it as one would be the sheet inventing a channel.
  other: { new: 'green', repeat: '' },
};

export const penOf = (style, colour, zone = null) => {
  const band = zone || zoneOf(style, colour);
  const hand = style?.colorway_marks?.[colour];
  // A hand pen shows only where its band offers it. A colour marked red below
  // the red rule and then dragged into the middle band would otherwise be the
  // one red name in a band that cannot produce one. The mark is kept, not
  // cleared — drag it back and the red returns — but it is not drawn here.
  if (hand && pensFor(band).includes(hand)) return hand;
  const channel = effectiveChannel(
    style?.colorway_channels?.[colour], style?.whs_channel);
  const pens = (band === 'extra' ? null : NAME_PENS[channel]) || NAME_PENS.other;
  return (style?.new_colorways || []).includes(colour) ? pens.new : pens.repeat;
};

export const nextColorwayMark = (current, zone = 'sample') => {
  const pens = pensFor(zone);
  const at = pens.indexOf(current);
  // A pen this band does not offer — because the colour was marked in the
  // other band and dragged across — restarts rather than cycling from a
  // position it does not have.
  return at === pens.length - 1 ? '' : pens[at + 1] || pens[0];
};

export const nextHighlight = (current) => {
  const at = HIGHLIGHTS.indexOf(current);
  return at === HIGHLIGHTS.length - 1 ? '' : HIGHLIGHTS[at + 1];
};

export const numberCards = (items) => {
  const out = {};
  let plain = 0;
  let webOnly = 0;
  for (const s of items || []) {
    out[s.id] = s.whs_channel === 'SY ONLY' ? `S${++webOnly}` : String(++plain);
  }
  return out;
};

/**
 * The attribute block under the photo, in the order the workbook lists it.
 *
 * Every row prints whether or not the style has a value, blank where it
 * does not. That is what the workbook does, and it is what keeps the block a
 * constant height — so the step chips above it line up across the page
 * however much of this is filled in.
 *
 * Weight and Printed came off on 29 Dec 2026. The weight is still entered in
 * the style editor, for the IM.
 *
 * Read only, here and on the Attributes grid. They are typed in the style
 * editor's Index Matrix section and nowhere else: the sheet is for arranging
 * and reading, and while the same fields had two editable homes two
 * people filled in whichever one they happened to be looking at.
 */
export const ATTRIBUTES = [
  // gauge_detail, not gauge: gauge is the character inside the style code.
  // The values already read "3GG", "3B + 3GG", "3GP", so nothing is
  // appended to them.
  { key: 'gauge_detail', label: 'GG (machine)', fmt: String },
  // The Matrix construction — a stitch pattern like "Sido Bolong" — not
  // the knit construction on the Yarn screen, which is MACHINE KNIT on
  // nearly every style and says nothing about this one.
  { key: 'matrix_construction', label: 'Construction', fmt: String },
  { key: 'based_body', label: 'Base body', fmt: String },
  { key: 'sleeve_category', label: 'Sleeve category', fmt: String },
  { key: 'sleeve_length', label: 'Sleeve length', fmt: String },
  // The two dimensions at S/M (28 Dec 2026). Each says which it is, since
  // two figures in centimetres under each other do not. `typed` marks the
  // two that are entered under Packaging.
  { key: 'length_sm', label: 'Tinggi S/M', typed: true,
    fmt: (v) => `Tinggi ${commaDecimal(Number(v))} cm` },
  { key: 'width_sm', label: 'Lebar S/M', typed: true,
    fmt: (v) => `Lebar ${commaDecimal(Number(v))} cm` },
  // Four values — Cropped, Super Cropped, Biasa, Long — each with a colour
  // of its own on the sheet. The colour is on the row rather than on a chip
  // inside it, so it prints as well as showing on screen.
  { key: 'length_category', label: 'Length category', fmt: String,
    swatch: true },
  // Seeded from the ends count and changeable. `from` is the fallback: left
  // empty the sheet shows total_ends, and clearing the field puts it back to
  // that rather than to nothing — so the two cannot quietly disagree while
  // still allowing a style whose ply is not simply its ends.
  //
  // total_ends is text and carries things like "1+2" on 45 styles, which the
  // smallint ply column cannot hold. Those show as they stand until someone
  // overrides them with a number.
  { key: 'ply', label: 'Ply', from: 'total_ends', fmt: (v) => `${v} Ply` },
  { key: 'yarn_type', label: 'Yarn', fmt: String },
  // The first of them and how many more, so a card keeps one line for it
  // (29 Dec 2026). All of them are in the row's title.
  { key: 'similar_style_past', label: 'Similar styles', fmt: similarShort },
];

const blank = (v) => v === null || v === undefined || v === '';

/** The rows the Matrix opens with, until somebody picks others: asked for on
 *  28 Dec 2026. The rest are a tick away, under Attributes. */
export const DEFAULT_ROWS = ['sleeve_category', 'sleeve_length', 'length_sm', 'width_sm'];

export const slug = (value) => String(value ?? '')
  .trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const attributesOf = (s) => ATTRIBUTES.map((a) => {
  // The field's own value wins; `from` names where to look when it is empty.
  const own = s[a.key];
  const raw = blank(own) && a.from ? s[a.from] : own;
  return {
    ...a,
    value: blank(raw) ? '' : a.fmt(raw),
    // The colour a value carries, for the fields that have one.
    swatchClass: a.swatch && !blank(raw) ? `swatch-${slug(raw)}` : '',
  };
});

/**
 * The two circles: which channels last season's version of this style sold
 * through. Above the photo on the Matrix card, and on Placement since
 * 29 Dec 2026, so a repeat is told by the same mark on both.
 *
 * The row was also the switch for NEED NEW PHOTO, and turned into those
 * words when it was on, so a flagged style lost its circles. The switch is
 * on the photo since 28 Dec 2026 ("on the right bottom on the image instead
 * of above the image").
 */
export function RepeatDots({ s, peekAt = () => null }) {
  // Whether this garment ran in the previous season at all — the circles say
  // where it came FROM, not where it is going. Two hollow circles would read
  // as "ran, but sold through neither channel", which is not the same as a
  // style that is new, so a style with no past-season version gets no row.
  const hasPast = s.prev_sells_sy != null || s.prev_sells_000 != null;
  return (
    <div className="sheet-next" aria-hidden="true"
      title={hasPast
        ? `Repeat of last season — SY: ${s.prev_sells_sy ? 'yes' : 'no'},`
          + ` WHS 000: ${s.prev_sells_000 ? 'yes' : 'no'}`
          + (s.past_seasons ? ` · ran in ${s.past_seasons} earlier season`
              + `${s.past_seasons === 1 ? '' : 's'}` : '')
        : undefined}>
      {/* The ring is read off the season links, not clicked on. It says
          the garment ran in BOTH of the two previous seasons, which is a
          fact about the links — so there is nothing to set, and no way for
          a hand-applied ring to disagree with the data under it.

          ONLY ON A FILLED CIRCLE. Until 5 Dec 2026 both circles took it,
          on the reasoning that running two seasons back is a property of
          the garment rather than of one channel. On screen that came out
          as an orange ring round an empty circle, which reads as a mark
          on the thing the empty circle is saying: that the garment did
          NOT sell on that channel. A ring round nothing looks like a
          ring round something.

          Nothing is lost by it. Of the 81 ringed styles, 39 have both
          circles filled and 42 have one; not one has both empty, so no
          garment loses its ring. The row's own tooltip carries the fact
          either way.

          Yellow is not drawn. It is meant to mean "ran before, but that
          past season is not confirmed", and what makes a season confirmed
          is still open (docs/caveats.md §10). */}
      {hasPast && [
        ['sy', s.prev_sells_sy, 'SY'],
        ['whs', s.prev_sells_000, 'WHS 000'],
      ].map(([channel, on, label]) => {
        const ringed = !!(s.repeats_two_past && on);
        const className = `sheet-next-dot ${channel}${on ? ' on' : ''}`
          + (ringed ? ' ring-orange' : '');
        // Said where the ring is drawn, and nowhere else — a tooltip
        // describing a ring that is not there is the same mistake in
        // words. The row above still says how many seasons it ran in.
        const title = `Last season, ${label}: ${on ? 'yes' : 'no'}`
          + (ringed ? ' — ran in the two previous seasons' : '');
        // The Legend's "Above the photo" section. The ring is its own
        // row — it says a different thing from the dot under it — so a
        // ringed dot brings up both.
        return (
          <i key={channel} className={className} title={title}
            {...peekAt(on ? (channel === 'sy' ? 'dot-sy' : 'dot-000')
                          : 'dot-off',
                       ringed && 'dot-ring')} />
        );
      })}
    </div>
  );
}

function SheetCard({
  style: s,
  view = 'matrix',
  steps = [],
  // The eleven attribute rows at the foot of the card. The printed sheet can
  // go without them — a sheet read for what is prepared does not need the
  // gauge and the ply — so the print toolbar turns them off. The checklist
  // above them switches off by being handed an empty `steps`.
  details = true,
  // The note strip under the photo. Always drawn, blank when there is
  // nothing to say, so the names line up across a row — which is exactly
  // why it wants a switch: on a sheet where six styles in two hundred
  // carry a note, the other hundred and ninety-four are paying a line of
  // card height for an empty band.
  notes = true,
  // The TAG line and the three colour bands under it. The sheet is also
  // read for the garments alone, and the colours are most of a card's
  // height. Not the sales view, where the colours are the rows of numbers.
  colorways = true,
  // Which of those rows, when the block is on. null is all of them; a
  // comma-joined list of ATTRIBUTES keys is exactly those, drawn in the
  // sheet's own order rather than the order they were ticked.
  //
  // A string rather than an array because 300 of these are memoised on a
  // shallow compare — a fresh array every render would re-render the lot.
  detailKeys = null,
  wide = false,
  // Repeat colouring, worked out by the caller: the frame is SY, the name
  // highlight is WHS 000.
  frameMark = null,
  nameMark = null,
  // Drag state and handlers, or nothing at all for a card that cannot move.
  // The handlers object is cached per row by the caller; the two LIVE flags
  // arrive as their own primitive props so one drag touches two cards.
  drag = null,
  isDragging = false,
  // Picking styles to repeat (RepeatStyles.jsx): a press anywhere on the
  // card picks it, and nothing else on it can be pressed meanwhile.
  onPick = null,
  isPicked = false,
  isOver = false,
  // Present on the Matrix screen: makes the attribute rows editable.
  onEdit = null,
  // Present on the Matrix screen for anybody who may tick: the checklist
  // chips become buttons, onStep(style, code, done). Yellow while a step
  // is waiting, grey once it is done (asked for on 22 Dec 2026). Absent —
  // on paper, on the report, for a guest — they stay the plain chips.
  onStep = null,
  // Present for the operator: a click on the name turns it into a box to
  // retype it in, onRename(style, newName) (asked for on 22 Dec 2026). The
  // same name the style editor and the IM sheet show — one database.
  onRename = null,
  // The style lock (22 Dec 2026), in the photo's top-right corner: "SHOW the
  // lock switch in matrix as well". showLock draws it — the Matrix screen
  // does, paper does not — and onLock(style, on) makes it a switch, for the
  // accounts that may lock. Without onLock it only says the style is locked.
  showLock = false,
  onLock = null,
  // Present alongside onEdit: clicking a colourway cycles its pen colour.
  onMarkColour = null,
  // Present alongside onEdit: the swatch at the row's right edge cycles the
  // background behind the name.
  onHighlightColour = null,
  // Present alongside onEdit: drag a colourway between the three bands, and
  // reorder within one. Given the whole list, in the order it should end up.
  onArrange = null,
  // How many rows the main band should occupy, whatever this style has in it.
  // The block's tallest main band, so the red rule beneath it sits at one
  // height across every card — a line that steps up and down from card to
  // card reads as a mistake rather than as a boundary.
  minMainRows = 0,
  // Present alongside onEdit: rename a colourway, add one, remove one.
  onRenameColour = null,
  onAddColour = null,
  onDeleteColour = null,
  // Present alongside onEdit: a photo can be dropped or picked on the card,
  // rather than opening each style in the editor to add one.
  onPhoto = null,
  // Present alongside onEdit: clicking the number cycles the sell channel the
  // cell is coloured by. The colour was only ever a readout of whs_channel, so
  // the cell that shows it is the natural place to change it.
  onChannel = null,
  // Hovering a hand-applied mark. Given the mark's key and the element it
  // was drawn in, or null on the way out; the caller owns the popup, because
  // .sheet-card clips its contents and 300 cards cannot each carry one.
  //
  // Only fired where there IS a mark: an empty bar means nothing was marked,
  // which needs no explaining.
  onMarkPeek = null,
  // Called on double-click, to open the style in its editor.
  onOpen = null,
  // Briefly marked when a link has brought the page to this style.
  focused = false,
  // Position in the collection, counted from 1 and continuing across pages —
  // the workbook numbers its columns the same way, and it is how a garment
  // gets referred to in the room: "number seven".
  index = null,
  // One half of a split card, 'A' or 'B', or null for a whole one (see
  // isSplit). B draws only the second reps' colour, on that colour's own
  // photo when it has one.
  part = null,
  // Present where the sheet is being arranged: the Split / Join button on
  // the photo, onSplit(style, on). Offered on a style with two reps' colours.
  onSplit = null,
  // Opens the ProtoTap form of a style still in ProtoTap (not yet Final):
  // a flask beside the lock. The Matrix passes it; paper does not.
  onProto = null,
  // Present alongside onPhoto: a photo for one colour, onColourPhoto(style,
  // colour, file). The B half's photo is its reps' colour's.
  onColourPhoto = null,
  // Present alongside onPhoto: onCrop(style, colour, photo, box, was), the
  // part of the photo to show. The colour is null for the style's own.
  onCrop = null,
}) {
  // A half card does not rearrange colours between the bands: the bands
  // it is handed are a slice, and a rebuilt list from a slice would drop
  // the colours on the other half. Join the card to move them.
  if (part) onArrange = null;
  // Only the A half adds colours: B has no bands below the rule.
  if (part === 'B') onAddColour = null;
  // The note is written in a panel beside the card rather than in the card:
  // at 160px there is no room for a usable text area, and the note is often
  // longer than anything else on the card.
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(s.notes || '');
  // A note long enough to be read beside the card rather than on it.
  // Some are a paragraph — "So pls make this update: once there were
  // OTHER new FALL colors…" — and printed in full they are three
  // times the height of the photo above them, on a sheet whose whole
  // job is to put garments next to each other.
  const longNote = (s.notes || '').trim().length > LONG_NOTE;
  // The yarn and the weight, read off the name the same way the availability
  // sheets read them, so one badge means one thing on every sheet. COTTON
  // gets no yarn badge and MERCER no weight badge — see yarn.js.
  // The two handlers every hoverable mark needs, in one place. Given no
  // keys — a bar with nothing on it, a card on paper — it hands back
  // nothing, so the element keeps no listeners it would never use.
  const peekAt = (...keys) => {
    const want = keys.filter(Boolean);
    if (!onMarkPeek || !want.length) return null;
    return {
      onMouseEnter: (e) => onMarkPeek(want, e.currentTarget),
      onMouseLeave: () => onMarkPeek(null),
    };
  };

  const wantAttrs = detailKeys === null ? null : new Set(detailKeys.split(','));
  const attrs = details
    ? attributesOf(s).filter((a) => !wantAttrs || wantAttrs.has(a.key))
    : [];
  const yarnWord = yarnBadge(s.name, s.yarn_type, s.name_temporary);
  const plyWord = plyBadge(s.name, s.name_temporary, s.ply);
  const [noteShown, setNoteShown] = useState(false);
  // Which side the panel opens on. It sits to the RIGHT of the card,
  // which is off the glass for the last column of a full-width grid —
  // and the one sheet where a note is long enough to need this is the
  // one that runs the whole width. Measured when it opens, because
  // which column a card is in is the browser's decision.
  const cardRef = useRef(null);
  const [flip, setFlip] = useState(false);
  useEffect(() => {
    if (!noteShown && !noteOpen) return;
    const box = cardRef.current?.getBoundingClientRect();
    if (box) setFlip(box.right + PANEL_PX > window.innerWidth);
  }, [noteShown, noteOpen]);

  const classes = ['sheet-card'];
  if (focused) classes.push('is-focused');
  if (wide) classes.push('is-wide');
  if (isDragging || drag?.isDragging) classes.push('dragging');
  if (isOver || drag?.isOver) classes.push('drop-here');
  if (onEdit) classes.push('is-editable');
  // Grey all over while it is locked (28 Dec 2026), on the sheet that shows
  // the lock: what is settled is told from what is not across a whole row.
  if (showLock && s.locked) classes.push('is-locked');
  // The card clips its content so long names cannot escape their column; the
  // note panel has to escape, so the clipping lifts while it is open.
  if (noteOpen || noteShown) classes.push('note-open');
  if ((noteOpen || noteShown) && flip) classes.push('note-left');

  // Opening the style is on the photo, not the whole card. The card is
  // covered in single-click controls now — the colourway pens, the
  // highlighter — and a double-click target wrapped around them means every
  // second click races a navigation. The photo is the one part with nothing
  // else to do, and it is the biggest thing to aim at.
  const open = onOpen ? () => onOpen(s) : undefined;

  // And a single click opens the PHOTO. A card is 160px wide and the photos
  // are not all the shape of its frame — the front-and-back pairs are twice
  // as wide — so the sheet shows which garment it is and this shows the
  // garment. It shares the frame with the double-click above, which is why
  // the click waits a moment before acting (usePhotoPeek).
  const peek = usePhotoPeek();

  // Adding a colourway happens in the list itself rather than in a dialog:
  // a card usually gains several at once, so the field stays open and clears
  // between them.
  // Which add-a-colourway bar is open, or false. There is one under each of
  // the two lower bands, and a shared boolean would open both at once.
  const [adding, setAdding] = useState(false);
  const [newColour, setNewColour] = useState('');

  // Dragging a colourway between the bands. The colour being dragged, and the
  // band the pointer is over — the second only so the target can show itself,
  // because an empty band is otherwise a few pixels of nothing to aim at.
  const [dragColour, setDragColour] = useState(null);
  const [dropZone, setDropZone] = useState(null);

  // Bands as the card draws them: on a one-channel style the hidden band's
  // colours are already folded into the one that is left.
  // The whole of them, and what this card draws: the same thing unless the
  // card is half of a split one. Whether a band is full is asked of the
  // whole, so the A half offers no third reps' colour.
  const allBands = byZone(s);
  const bands = part ? splitBands(allBands, part) : allBands;

  // The B half of a split card shows its reps' colour's own photo, and
  // only that. Falling back to the style's photo put the FIRST colour on
  // the second colour's card (BLACK on the SNOW MARL card, 23 Dec 2026),
  // so with no photo of its own the frame is empty and says so, and Add
  // photo there gives that colour one.
  const partColour = part === 'B' ? bands.sample[0] : null;
  const photo = partColour ? (s.colorway_photos?.[partColour] || null) : s.image_path;
  const photoLabel = partColour ? `${s.name} in ${partColour}` : s.name;
  const shot = photo ? { src: photo, label: photoLabel } : null;
  // What is ticked behind the camera on the photo, as the photo shows it.
  const flagged = !!(s.photo_tbd || s.needs_photo);
  const photoTags = (
    <>
      {s.photo_tbd && <span className="shoot-tag is-tbd">TBD</span>}
      {s.needs_photo && <span className="shoot-tag is-new">NEED NEW PHOTO</span>}
    </>
  );

  /**
   * Drop the colour being dragged into `zone`.
   *
   * Which band is the only decision: main and extra sort themselves A–Z, so
   * there is no position to aim for inside them — dropping anywhere in a band
   * means the same thing, which is why the whole band lights up rather than a
   * line between two rows.
   *
   * The whole list is rebuilt and sent, not the one move, so the server has
   * nothing to work out and the order on screen is the order stored.
   */
  const dropOn = (zone) => {
    const moving = dragColour;
    setDragColour(null);
    setDropZone(null);
    if (!moving || !onArrange) return;
    // A full band refuses the drop. Dropping the colour already in it back
    // onto itself is not a second one, so it is allowed through to the
    // no-op check below.
    if (zoneIsFull(allBands, zone) && !bands[zone].includes(moving)) return;
    // And a band this style does not sell through refuses it too — dragging
    // is the other way in, and a button that says no while a drag says yes
    // would be worse than either.
    if (!allowsZone(s, zone)) return;

    const next = { sample: [], main: [], extra: [] };
    for (const z of COLORWAY_ZONES) {
      for (const c of bands[z]) {
        if (c !== moving) next[z].push(c);     // lifted out of wherever it was
      }
    }
    next[zone].push(moving);
    for (const z of SORTED_ZONES) next[z].sort(alphabetical);

    const items = COLORWAY_ZONES.flatMap(
      (z) => next[z].map((color) => ({ color, zone: z })));
    // Nothing actually moved — dropped back where it came from.
    const was = COLORWAY_ZONES.flatMap(
      (z) => bands[z].map((c) => `${z}:${c}`)).join('|');
    if (items.map((x) => `${x.zone}:${x.color}`).join('|') === was) return;
    onArrange(s, items);
  };
  // The colourway whose delete is waiting to be confirmed. One at a time:
  // the confirm replaces that row's controls, so two at once would be two
  // rows asking the same question.
  const [confirming, setConfirming] = useState(null);

  const submitColour = async () => {
    const name = newColour.trim();
    if (!name) { setAdding(false); return; }
    // Kept open for the next one; the bar that was open stays the open one.
    setNewColour('');
    // `adding` holds which band's button is open, which is the band the
     // colour belongs in.
    await onAddColour?.(s, name, adding || 'main');
  };

  // The name being retyped. While it is, the card stops being draggable:
  // the box sits inside the card, and a press to select some of the name
  // would otherwise pick the whole card up.
  const [renaming, setRenaming] = useState(false);
  const nameRef = useRef(null);
  useEffect(() => {
    if (!renaming) return;
    nameRef.current?.focus();
    nameRef.current?.select();
  }, [renaming]);
  const commitName = (raw) => {
    setRenaming(false);
    const next = String(raw || '').replace(/\s+/g, ' ').trim().toUpperCase();
    // Emptied is not a name: put back what was there rather than ask the
    // server to refuse it.
    if (!next || next === s.name) return;
    onRename?.(s, next);
  };

  const fileId = useId();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);

  // Where a dropped or picked photo goes: the style's, or on the B half
  // the reps' colour's own.
  const putPhoto = partColour
    ? (onColourPhoto ? (st, file) => onColourPhoto(st, partColour, file) : null)
    : onPhoto;
  const takeFile = async (file) => {
    if (!file || !putPhoto || busy) return;
    setBusy(true);
    try { await putPhoto(s, file); } finally { setBusy(false); }
  };

  return (
    <div ref={cardRef} className={classes.join(' ')} data-style-id={s.id}
      {...(drag && !renaming ? drag.handlers : {})}>
      {drag && (
        <span className="sheet-drag" aria-hidden="true" title={drag.title}>
          <GripVertical size={13} />
        </span>
      )}

      {onPick && (
        <button type="button" className={`sheet-tick${isPicked ? ' on' : ''}`}
          aria-pressed={isPicked} aria-label={`Pick ${s.name}`}
          onClick={() => onPick(s)}>
          <span className="sheet-tick-box">{isPicked && <Check size={16} strokeWidth={3} />}</span>
        </button>
      )}

      {/* The channel is read off the number rather than given a badge of its
          own: the cell is already there, and a colour on it costs no height
          on a card that has to fit A4. */}
      {index != null && (() => {
        const tone = CHANNEL_MARK[s.whs_channel];
        const className = `sheet-index${tone ? ` idx-${tone}` : ''}`;
        // On paper, and on the sales sheet, it is a number. Only where the
        // Matrix is being set up does it also set the channel.
        // The Legend's "The number" section, under the pointer. White is
        // both channels AND nothing recorded — one key covers the two,
        // because the cell draws them the same.
        const peek = peekAt(tone === 'whs' ? 'chan-000'
          : tone === 'sy' ? 'chan-sy' : 'chan-both');
        if (!onChannel) {
          return <div className={className} {...peek}>{index}</div>;
        }
        return (
          <button type="button" className={`${className} idx-click`}
            title={`Sells through ${s.whs_channel || 'nothing recorded'}`
                   + ` — click for ${nextChannel(s.whs_channel)}`}
            {...peek}
            onClick={() => onChannel(s, nextChannel(s.whs_channel))}>
            {index}
            <span className="sr-only">
              {`, sells through ${s.whs_channel || 'nothing recorded'}`}
            </span>
          </button>
        );
      })()}

      {/* The hand-applied highlighter, under the number. Only interactive
          where editing is on; on paper it is just a band of colour. */}
      {/* The two hand-applied bars are Matrix Master's. The Sales History
          sheet is read for what sold, and a band nobody set while looking at
          sales numbers would only ask a question it cannot answer.

          Left in place rather than deleted: they work, and they come back by
          dropping the `view !== 'sales'` guard. The next-season circles below
          stay on both sheets — those are about where the garment is going,
          which is exactly what a sales sheet is being read to decide. */}
      {view !== 'sales' && (<>
      {/* The second bar, with its star. Always rendered, like everything
          else stacked above the photo, so a marked card and an unmarked one
          stay level. Band and star are one mark with one meaning. */}
      <div className={`sheet-band${s.matrix_band ? ` band-${s.matrix_band}` : ''}`}
        title={s.matrix_band ? 'Banded' : undefined}
        {...peekAt(s.matrix_band && `band-${s.matrix_band}`)}>
        {onEdit && (
          <button type="button" className="sheet-band-hit"
            title={s.matrix_band ? 'Click to clear this band' : 'Click to band this style'}
            aria-label={`Band ${s.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit(s, 'matrix_band', nextBand(s.matrix_band || ''));
            }}
            onDoubleClick={(e) => e.stopPropagation()} />
        )}
        {/* The star comes with the band — it is not a mark of its own, so
            there is nothing to click and nothing to keep in step. */}
        {s.matrix_band && (
          <span className="sheet-star" aria-hidden="true">
            {/* Filled, not outlined — at 9pt an outline is four hairlines and
                a hole, and the hole fills with the band behind it. */}
            <Star size={9} strokeWidth={1} fill="currentColor" />
          </span>
        )}
      </div>

      {/* Always rendered, like the row below it. On paper an unmarked bar is
          invisible but still takes its place, so a collection where one card
          is highlighted and the next is not still lines up. */}
      {(
        onEdit ? (
          <button
            type="button"
            className={`sheet-mark${s.matrix_highlight ? ` hl-${s.matrix_highlight}` : ''}`}
            title={s.matrix_highlight
              ? `Highlighted ${s.matrix_highlight} — click for the next colour`
              : 'Click to highlight'}
            aria-label={`Highlight ${s.name}`}
            {...peekAt(s.matrix_highlight && `hl-${s.matrix_highlight}`)}
            onClick={(e) => {
              e.stopPropagation();
              onEdit(s, 'matrix_highlight', nextHighlight(s.matrix_highlight || ''));
            }}
          />
        ) : (
          <div
            className={`sheet-mark${s.matrix_highlight ? ` hl-${s.matrix_highlight}` : ''}`}
            aria-hidden="true"
            {...peekAt(s.matrix_highlight && `hl-${s.matrix_highlight}`)}
          />
        )
      )}
      </>)}

      <RepeatDots s={s} peekAt={peekAt} />

      <div
        className={`sheet-photo${frameMark ? ` mark-${frameMark}` : ''}${
          shot || open ? ' can-open' : ''}${flagged ? ' has-shoot-tag' : ''}`}
        {...peek.frame(shot, open)}
        title={[shot && 'Click to see the photo',
                open && `double-click to open ${s.name}`]
          .filter(Boolean).join(' · ') || undefined}
        // Dropping a file anywhere on the frame is the quickest way through a
        // collection: no dialog, no editor, one drag per style.
        onDragOver={putPhoto ? (e) => {
          if (!e.dataTransfer.types.includes('Files')) return;   // not a card
          e.preventDefault();
          e.stopPropagation();
        } : undefined}
        onDrop={putPhoto ? (e) => {
          if (!e.dataTransfer.files?.length) return;
          e.preventDefault();
          e.stopPropagation();
          takeFile(e.dataTransfer.files[0]);
        } : undefined}>
        {photo
          ? <img src={photo} alt={photoLabel} loading="lazy" decoding="async" />
          : <Shirt size={38} strokeWidth={1.3} />}

        {(yarnWord || plyWord) && (
          <span className="sy-badges">
            {yarnWord && (<span className="sy-badge yarn">{yarnWord}</span>)}
            {plyWord && (
              <span className={`sy-badge ${plyWord === 'CHUNKY' ? 'chunky' : 'ply'}`}>
                {plyWord}
              </span>
            )}
          </span>
        )}
        {partColour && !photo && (
          <span className="sheet-photo-missing">No {partColour} photo yet</span>
        )}

        {onEdit && (
          <>
            <button type="button"
              className={`sheet-note-open${s.notes ? ' has-note' : ''}`}
              title={s.notes ? `Note: ${s.notes}` : `Add a note to ${s.name}`}
              aria-label={`Note for ${s.name}`}
              aria-expanded={noteOpen}
              onClick={(e) => { e.stopPropagation(); setNoteOpen((v) => !v); }}
              onDoubleClick={(e) => e.stopPropagation()}>
              <StickyNote size={11} strokeWidth={2.2} />
            </button>

          </>
        )}

        {showLock && (onLock || s.locked) && (
          <button type="button" role="switch" aria-checked={!!s.locked}
            className={`sheet-lock${s.locked ? ' is-locked' : ''}`}
            disabled={!onLock}
            aria-label={`${s.locked ? 'Unlock' : 'Lock'} ${s.name}`}
            title={s.locked
              ? `${s.name} is locked${onLock ? '. Press to make it editable again.' : '.'}`
              : `Lock ${s.name} so nothing on it can be changed or deleted`}
            onClick={(e) => { e.stopPropagation(); onLock?.(s, !s.locked); }}
            onDoubleClick={(e) => e.stopPropagation()}>
            {s.locked ? <Lock size={11} strokeWidth={2.4} />
              : <LockOpen size={11} strokeWidth={2.2} />}
          </button>
        )}

        {onProto && s.prototap_open && (
          <button type="button" className="sheet-proto"
            aria-label={`Open the ProtoTap of ${s.name}`}
            title={`${s.name} is still in ProtoTap. Open its form.`}
            onClick={(e) => { e.stopPropagation(); onProto(s); }}
            onDoubleClick={(e) => e.stopPropagation()}>
            <FlaskConical size={11} strokeWidth={2.2} />
          </button>
        )}

        {/* What the picture is waiting for, at its foot on the right: about
            the picture, so on the picture. A quiet camera while there is
            nothing to say; TBD in yellow and NEED NEW PHOTO in red once they
            are ticked. A click asks with both boxes (CardChange.jsx). Paper
            and an account that may not change it get the words alone. */}
        {onEdit ? (
          <button type="button" aria-haspopup="dialog"
            className={`sheet-shoot${flagged ? ' is-on' : ''}`}
            title="Photo status: TBD, Need New Photo or Extend"
            aria-label={`Photo status of ${s.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit(s, 'photo_status', {
                photo_tbd: !!s.photo_tbd, needs_photo: !!s.needs_photo, photo_extend: !!s.photo_extend,
              });
            }}
            onDoubleClick={(e) => e.stopPropagation()}>
            {flagged ? photoTags
              : <Camera size={11} strokeWidth={2.2} aria-hidden="true" />}
          </button>
        ) : flagged && (
          <span className="sheet-shoot is-on is-read">{photoTags}</span>
        )}

        {/* Split / Join, at the photo's foot on the left (asked for on 23
            Dec 2026). Offered on a style with two reps' colours; on a split
            card both halves carry Join. */}
        {onSplit && (part || allBands.sample.length === 2) && (
          <button type="button"
            className={`sheet-split${part ? ' is-split' : ''}`}
            title={part
              ? `Join ${s.name} back into one card`
              : `Split ${s.name} into two cards, one for each reps' colour`}
            onClick={(e) => { e.stopPropagation(); onSplit(s, !part); }}
            onDoubleClick={(e) => e.stopPropagation()}>
            {part ? 'Join' : 'Split'}
          </button>
        )}

        {putPhoto && (
          <>
            {/* `hidden` as well as the class — see PriceCard. Without the
                attribute this renders as a native "No file chosen" across
                the photo whenever the stylesheet has not arrived. */}
            <input
              id={fileId}
              ref={fileRef}
              hidden
              className="sheet-photo-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                takeFile(e.target.files?.[0]);
                e.target.value = '';      // so the same file can be picked again
              }}
            />
            <button
              type="button"
              className="sheet-photo-add"
              disabled={busy}
              title={photo ? `Replace the photo for ${photoLabel}`
                           : `Add a photo for ${photoLabel}`}
              onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
              // The frame opens the style on double-click; two quick clicks on
              // this button must not do that as well.
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <ImagePlus size={15} />
              {busy ? 'Uploading…' : photo ? 'Replace' : 'Add photo'}
            </button>
          </>
        )}
      </div>

      {/* No channel pill. The sales sheet used to carry one under every
          photo; the number above the photo is already coloured by the
          same channel (idx-whs / idx-sy), so the pill was the same fact
          twice and a row of card height to say it. */}

      {/* Beside the card rather than in it: at 160px there is no room to
          write in, and the photo clips its own contents. */}
      {noteOpen && (
        <div className="sheet-note-panel" onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}>
          <textarea
            autoFocus
            value={note}
            placeholder={`Note for ${s.name}`}
            aria-label={`Note for ${s.name}`}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setNote(s.notes || ''); setNoteOpen(false); }
            }}
          />
          <div className="sheet-note-actions">
            <button type="button" className="btn-chip"
              onClick={() => { onEdit(s, 'notes', note); setNoteOpen(false); }}>
              Save
            </button>
            <button type="button" className="btn-chip ghost"
              onClick={() => { setNote(s.notes || ''); setNoteOpen(false); }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Under the photo and above the name, which is where it is read: the
          note is about the garment in the picture.

          Always rendered, blank when there is nothing to say, so a card with
          a note and one without keep their names on the same line. The empty
          one shows no yellow — it holds the space and nothing else. */}
      {notes && (
      <div className={`sheet-note${s.notes ? '' : ' empty'}`
        + `${longNote ? ' is-long' : ''}`}>
        {longNote ? (
          <>
            {/* One line of it, clipped, so the card keeps its height
                and the note still says which note it is. */}
            <span className="sheet-note-line">{s.notes}</span>
            <button type="button" className="sheet-note-more"
              aria-expanded={noteShown}
              onClick={(e) => { e.stopPropagation(); setNoteShown((was) => !was); }}>
              {noteShown ? 'less' : 'see more'}
            </button>
          </>
        ) : (s.notes || '')}
      </div>
      )}

      {/* The whole note, beside the card — the same place the editor's
          own note panel opens, and for the same reason: there is no
          room on a 160px card and the card clips what overflows it. */}
      {noteShown && (
        <div className="sheet-note-panel is-read" role="note"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}>
          <p className="sheet-note-full">{s.notes}</p>
          <div className="sheet-note-actions">
            <button type="button" className="btn-chip ghost"
              onClick={() => setNoteShown(false)}>Close</button>
          </div>
        </div>
      )}

      {/* The name opens the style too, on the same double-click as the
          photo above it. The two of them are the only parts of a card with
          nothing else to do — everything between carries a control — and
          the name is the thing somebody is reading when they decide to go
          and look at the style. */}
      {/* For the operator a single click renames instead (22 Dec 2026),
          and the photo is the way in. */}
      <div className={`sheet-name${nameMark ? ` mark-${nameMark}` : ''}${
          onRename ? ' can-rename' : open ? ' can-open' : ''}${
          renaming ? ' is-renaming' : ''}`}
        onClick={onRename && !renaming
          ? (e) => { e.stopPropagation(); setRenaming(true); } : undefined}
        onDoubleClick={renaming || onRename
          ? (e) => e.stopPropagation() : open}
        title={renaming ? undefined
          : onRename ? `Click to rename ${s.name}`
          : open ? `Double-click to open ${s.name}` : undefined}>
        {renaming ? (
          <textarea ref={nameRef} className="sheet-name-input"
            defaultValue={s.name} rows={2} spellCheck={false}
            aria-label={`New name for ${s.name}`}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onInput={(e) => {
              // Upper-cased as it is typed, like the colourway names, so the
              // box shows what will be stored. The caret stays put.
              const el = e.currentTarget;
              const at = el.selectionStart;
              el.value = el.value.toUpperCase();
              el.setSelectionRange(at, at);
            }}
            onKeyDown={(e) => {
              // Enter saves — a name is one line, however it wraps.
              if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
              if (e.key === 'Escape') {
                e.currentTarget.value = s.name;
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => commitName(e.currentTarget.value)} />
        ) : (s.name_temporary || s.repeat_pending) && !nameMark
          // A prototype's temporary name is yellow until it has a final one
          // (ProtoTap), and a repeat until somebody approves it. A pen
          // colour put on by hand wins over it.
          ? <span className="is-temporary-name"
              title={s.repeat_pending ? 'A repeat, waiting for approval' : undefined}>{s.name}</span>
          : s.name}
      </div>

      {view === 'sales' ? (
        <table className="sheet-sales">
          <thead>
            <tr><th /><th>WHS 000</th><th>SY</th></tr>
          </thead>
          <tbody>
            {s.colorways.map((c) => (
              <tr key={c}>
                {/* Same pen as the Matrix sheet: it is the same colourway, and
                    a name written in red there that is black here would read
                    as two different things. */}
                <th scope="row"
                  className={penOf(s, c) ? `pen-${penOf(s, c)}` : undefined}>
                  {breakable(c)}
                </th>
                <td>{cell(qty(s, c, 'whs_000'))}</td>
                <td>{cell(qty(s, c, 'sy'))}</td>
              </tr>
            ))}
            {s.colorways.length === 0 && (
              <tr><th scope="row" className="none">no colourways</th><td /><td /></tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">TOTAL</th>
              <td>{cell(sum(s, 'whs_000'))}</td>
              <td>{cell(sum(s, 'sy'))}</td>
            </tr>
          </tfoot>
        </table>
      ) : (<>
        {/* Worked out, never set: a garment that ran in an earlier season is
            a repeat, and one that did not is new. The product link answers it.

            Read off last_season rather than is_repeat, because is_repeat is
            true of a style linked only FORWARD — 4 of the 36 in S26/BEACH —
            and something that has not run yet is not a repeat of anything. */}
        <div className={`sheet-repeat${s.last_season ? ' repeat' : ' new'}`}
          title={s.last_season
            ? `Ran before, most recently in ${s.last_season}`
            : 'No earlier season for this garment'}>
          {s.last_season ? 'EXACT REPEAT' : 'NEW'}
        </div>

        {/* What the names below are naming. The workbook prints "TAG: C1" —
            one yarn colour per garment — or "TAG: C1/C2" where a name like
            "BLUE GLEN/CASHEW" is two, or "TAG: C1 STRIPE". Without it a
            two-colour name is indistinguishable from a colour called
            "BLUE GLEN/CASHEW", and the difference decides how many yarns
            get ordered.

            Always rendered, blank when unset, so the rule beneath the sample
            band sits at one height across the block. The label only appears
            once there is something to label — a printed sheet of bare "TAG:"
            lines would be noise. */}
        {colorways && (
        <div className={`sheet-tag${s.colorway_tag ? '' : ' empty'}`}>
          {onEdit ? (
            <>
              <span className="sheet-tag-label" aria-hidden="true">TAG:</span>
              <input
                className="sheet-tag-input"
                // Keyed on the stored value so a save made elsewhere — or one
                // the server normalised — reaches an uncontrolled field.
                key={s.colorway_tag || ''}
                defaultValue={oneLine(s.colorway_tag)}
                aria-label={`Colourway tag of ${s.name}`}
                placeholder="C1"
                // A list, not a <select>: the five known schemes are offered
                // and filtered as it is typed, but a sixth can still be typed
                // straight in — and once it is, the server hands it back to
                // everyone's list. A closed menu would send the first new
                // scheme into the notes instead.
                list="colorway_tags-list"
                title={'How this style\u2019s colourways are named'
                  + ' \u2014 C1, C1/C2, C1 STRIPE'}
                onClick={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onInput={(e) => {
                  // Same as the colourway names: upper-cased as it is typed so
                  // the field shows what will be stored, caret left alone.
                  const at = e.target.selectionStart;
                  e.target.value = e.target.value.toUpperCase();
                  e.target.setSelectionRange(at, at);
                }}
                // On blur, not per keystroke — a tag is a thought, and a
                // request per character would race itself.
                onBlur={(e) => {
                  const next = e.target.value.trim().toUpperCase();
                  // Against what the box was given, not what is stored: a tag
                  // of several lines is one line in here, and only passing
                  // through it must not save it as one.
                  if (next === oneLine(s.colorway_tag).toUpperCase()) return;
                  onEdit(s, 'colorway_tag', next);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.target.blur();
                  if (e.key === 'Escape') {
                    e.target.value = oneLine(s.colorway_tag);
                    e.target.blur();
                  }
                }}
              />
            </>
          ) : s.colorway_tag ? (
            <span className="sheet-tag-value">
              <span className="sheet-tag-label">TAG:</span>
              {' '}{breakable(s.colorway_tag)}
            </span>
          ) : null}
          {tagIsLong(s.colorway_tag, TAG_ROOM.card) && <TagMore name={s.name} tag={s.colorway_tag} />}
        </div>
        )}

        {/* Three bands, ruled apart: the sample colour, the main list, and
            a third below the red rule. The band is stored per colourway, so a
            colour is dragged between them rather than being wherever it
            happens to sit in one long list.

            Each band is its own <ul> so an EMPTY one can still be dropped
            into — a single list would have no target to aim at once the last
            colour had been dragged out of a band. */}
        {/* A band this style does not sell through is not drawn, and nor is
            the rule above it — the rule belongs to the band beneath it. An
            SY-only card therefore opens straight onto the red rule with the
            SY-ONLY list under it and no 000 half above, struck out or
            otherwise. Its colours are in that list: byZone folded them in. */}
        {colorways && COLORWAY_ZONES.map((zone, zi) => {
          if (!showsZone(s, zone)) return null;
          const colours = bands[zone];
          // The rule above this band. The first band has nothing above it.
          const rule = zi === 0 ? null : (zi === 1 ? 'black' : 'red');
          // On paper a rule separating nothing from nothing is a stray line;
          // while editing it is the boundary you drag across, so it stays.
          // Boolean(), because `colours.length && …` is the NUMBER 0 for an
          // empty band, and {0 && <div/>} prints a literal 0 on the card —
          // one stray zero under every colour list on the review sheet.
          const showRule = Boolean(rule && (onEdit
            || (colours.length > 0 && (bands[COLORWAY_ZONES[zi - 1]].length > 0
                                       || zi === 2))));
          return (
            <Fragment key={zone}>
              {showRule && (
                <div className={`sheet-colour-rule ${rule}`} aria-hidden="true" />
              )}
              <ul
                className={`sheet-colours band-${zone}`
                  + (dropZone === zone ? ' drop-here' : '')}
                data-zone={zone}
                onDragOver={onArrange ? (e) => {
                  if (!dragColour) return;
                  // A full band does not light up — it would be offering a
                  // drop it is about to refuse.
                  if (zoneIsFull(allBands, zone) && !bands[zone].includes(dragColour)) return;
                  if (!allowsZone(s, zone)) return;   // nothing to light up
                  e.preventDefault();
                  e.stopPropagation();
                  setDropZone(zone);
                } : undefined}
                onDragLeave={onArrange ? () => setDropZone(null) : undefined}
                onDrop={onArrange ? (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  dropOn(zone);
                } : undefined}
              >
                {colours.map((c) => {
                  const lit = litOf(s.colorway_highlights?.[c]);
                  // Two different things: `mark` is what someone applied by
                  // hand, which is what the pen cycles through; `pen` is what
                  // the name is actually written in, which falls back to green
                  // for a colour new this season.
                  const mark = s.colorway_marks?.[c] || '';
                  const pen = penOf(s, c, zone);
                  const className = [pen && `pen-${pen}`, `lit-${lit}`,
                    dragColour === c && 'dragging',
                    // A backstop. A band the style cannot sell through is
                    // not drawn at all, so this should never fire — if it
                    // does, the colour is marked rather than passed off as
                    // belonging where it sits.
                    !allowsZone(s, zone) && 'off-channel']
                    .filter(Boolean).join(' ');
                  // Two of the Legend's sections meet on this row: the pen
                  // the name is written in, and the background it sits on.
                  // Both at once, because the row shows both at once.
                  //
                  // Black is the pen when penOf returns nothing, and the
                  // third band writes its own two keys — green there means
                  // "New colour", not "New colour — 000 + SY".
                  //
                  // The five that say one thing wherever they appear keep
                  // one key. Green and black are the grid, and the grid
                  // reads differently in the SY-only band, so those two
                  // carry the band in their key.
                  const penKey = ONE_KEY_PENS.includes(pen)
                    ? `pen-${pen}`
                    : `pen-${pen || 'black'}-${zone === 'extra' ? 'sy' : 'both'}`;
                  return (
                    <li key={c} className={className}
                      // Grey is every row until somebody marks it, so its
                      // line would be on every hover saying nothing. Only
                      // the hand-applied yellow is worth a line.
                      {...peekAt(penKey, lit === 'yellow' && 'lit-yellow')}
                      draggable={onArrange ? true : undefined}
                      onDragStart={onArrange ? (e) => {
                        // Stops the CARD being dragged instead of the row:
                        // the card is draggable too, for the grid.
                        e.stopPropagation();
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', c);
                        setDragColour(c);
                      } : undefined}
                      onDragEnd={onArrange ? () => {
                        setDragColour(null); setDropZone(null);
                      } : undefined}
                      onDragOver={onArrange ? (e) => {
                        if (!dragColour || dragColour === c) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setDropZone(zone);
                      } : undefined}
                      onDrop={onArrange ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        dropOn(zone);
                      } : undefined}>
                {onRenameColour ? (
                  <input
                    className="sheet-colour-name"
                    defaultValue={c}
                    title={c}
                    aria-label={`Colourway of ${s.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onInput={(e) => {
                      // Upper-cased as it is typed, so the field shows what will be
                      // stored. A CSS text-transform would only look right.
                      const at = e.target.selectionStart;
                      e.target.value = e.target.value.toUpperCase();
                      e.target.setSelectionRange(at, at);
                    }}
                    onBlur={(e) => {
                      const next = e.target.value.trim().toUpperCase();
                      if (!next || next === c) { e.target.value = c; return; }
                      onRenameColour(s, c, next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.target.blur();
                      if (e.key === 'Escape') { e.target.value = c; e.target.blur(); }
                    }}
                  />
                ) : breakable(c)}

                {onMarkColour && confirming !== c && (
                  <button type="button" className={`sheet-colour-pen-dot ${
                    pen ? `pen-${pen}` : 'none'}`}
                    title={pen
                      ? `Written in ${pen} — click for the next pen`
                      : 'Click to colour this name'}
                    aria-label={`Pen for ${c}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkColour(s, c, nextColorwayMark(mark, zone));
                    }}
                    onDoubleClick={(e) => e.stopPropagation()}>A</button>
                )}

                {onHighlightColour && confirming !== c && (
                  <button type="button" className="sheet-colour-lit"
                    title={`Highlighted ${lit} — click to switch to ${
                      nextColorwayHighlight(lit)}`}
                    aria-label={`Highlight ${c}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onHighlightColour(s, c, nextColorwayHighlight(lit));
                    }}
                    onDoubleClick={(e) => e.stopPropagation()} />
                )}

                {/* Removing a colourway takes its yarn lines, its operation
                    overrides and any sold quantities fetched against it —
                    so it asks first. The confirm replaces the row's other
                    controls rather than opening a dialog: the question is
                    about this row, and it is answered where it is asked. */}
                {onDeleteColour && (confirming === c ? (
                  <>
                    <button type="button" className="sheet-colour-yes"
                      title={`Remove ${c} and anything filed under it`}
                      aria-label={`Confirm removing ${c}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirming(null);
                        onDeleteColour(s, c);
                      }}
                      onDoubleClick={(e) => e.stopPropagation()}>
                      <Check size={11} strokeWidth={3} />
                    </button>
                    <button type="button" className="sheet-colour-no"
                      title="Keep it"
                      aria-label={`Keep ${c}`}
                      onClick={(e) => { e.stopPropagation(); setConfirming(null); }}
                      onDoubleClick={(e) => e.stopPropagation()}>
                      <X size={11} strokeWidth={3} />
                    </button>
                  </>
                ) : (
                  <button type="button" className="sheet-colour-del"
                    title={`Remove ${c}`}
                    aria-label={`Remove ${c}`}
                    onClick={(e) => { e.stopPropagation(); setConfirming(c); }}
                    onDoubleClick={(e) => e.stopPropagation()}>
                    <X size={10} strokeWidth={2.6} />
                  </button>
                ))}
                    </li>
                  );
                })}
                {/* One add bar under every band, each adding into the band
                    it sits under — including the sample band, above the black
                    rule. */}
                {onAddColour && !zoneIsFull(allBands, zone) && (
                <li className={`sheet-colour-add ${zone}`}>
                  {adding === zone ? (
              <input
                className="sheet-colour-name"
                autoFocus
                value={newColour}
                placeholder="Colourway name"
                aria-label={`New colourway for ${s.name}`}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setNewColour(e.target.value.toUpperCase())}
                // Enter keeps the field open for the next one; a card
                // usually gains several colours in one sitting. Escape or
                // clicking away closes it.
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); submitColour(); }
                  if (e.key === 'Escape') { setNewColour(''); setAdding(false); }
                }}
                onBlur={() => { if (!newColour.trim()) setAdding(false); }}
              />
            ) : (
              <button type="button"
                disabled={!allowsZone(s, zone)}
                title={allowsZone(s, zone)
                  ? `Add a colourway to ${s.name}`
                  : `${s.name} sells through ${s.whs_channel} — a colourway`
                    + ' here would be on the other channel'}
                aria-label={`Add a colourway to ${s.name}`}
                onClick={(e) => { e.stopPropagation(); setAdding(zone); }}
                onDoubleClick={(e) => e.stopPropagation()}>
                <Plus size={11} strokeWidth={2.6} />
              </button>
            )}
                </li>
                )}

                {/* Blank rows LAST, so the add bar sits directly under the
                    colours — at the top of the band when there are none —
                    rather than being pushed to the bottom by the padding.
                    Only the main band: the sample band is one row by
                    definition, and below the red rule a card is free to be
                    whatever height its content makes it. */}
                {zone === 'main' && Array.from(
                  { length: Math.max(0, minMainRows - colours.length) },
                  (_, i) => (
                    <li key={`pad-${i}`} className="sheet-colour-pad"
                      aria-hidden="true" />
                  ))}
              </ul>
            </Fragment>
          );
        })}

        {/* What has been prepared. Filled means done, the way the workbook
            greys a row in. */}
        {steps.length > 0 && (
          <div className="sheet-steps">
            {steps.map((st) => {
              const mark = s.steps?.[st.code];
              if (!onStep) {
                return (
                  <span key={st.code}
                    className={`sheet-step${mark ? ' done' : ''}`}
                    title={serverText(st.label)}>
                    {st.short || st.code}
                  </span>
                );
              }
              return (
                <button key={st.code} type="button"
                  className={`sheet-step is-tick${mark ? ' done' : ' is-wanted'}`}
                  aria-pressed={Boolean(mark)}
                  aria-label={`${serverText(st.label)} — ${s.name}`}
                  title={mark
                    ? `${serverText(st.label)} — done${mark.by ? ` by ${mark.by}` : ''}. Press to undo it.`
                    : `${serverText(st.label)} — not done yet. Press when it is.`}
                  onClick={(e) => { e.stopPropagation(); onStep(s, st.code, !mark); }}
                  onDoubleClick={(e) => e.stopPropagation()}>
                  {st.short || st.code}
                </button>
              );
            })}
          </div>
        )}

        {attrs.length > 0 && (
        <dl className="sheet-attrs">
          {attrs.map((a) => (
            <dd key={a.key}
              className={[a.value ? '' : 'empty', a.swatchClass]
                .filter(Boolean).join(' ') || undefined}
              title={a.key === 'similar_style_past' && a.value
                ? `${similarText(s.similar_style_past)}${s.similar_pending ? ' (waiting for approval)' : ''}`
                : a.typed ? `${a.label} — typed in the style editor, Pieces per Box`
                : `${a.label} — typed in the style editor, Index Matrix`}>
              {/* Yellow while it is still what ProtoTap brought in. */}
              {(a.key === 'based_body' && s.body_temporary)
                || (a.key === 'similar_style_past' && s.similar_pending)
                ? <span className="is-temporary-name">{a.value}</span> : a.value}
            </dd>
          ))}
        </dl>
        )}
      </>)}


      {/* Written here, drawn on the body: the card clips its contents. */}
      {peek.shot && (
        <PhotoViewer {...peek.shot} onClose={peek.close}
          crop={onCrop && !s.locked ? {
            styleId: s.id,
            wide: !!s.photo_extend,
            onSave: (box, was) => onCrop(s, partColour, peek.shot.src, box, was),
          } : null} />
      )}
    </div>
  );
}

/**
 * Memoised: the Matrix keeps 300+ of these mounted, and before this a single
 * keystroke in the search box re-rendered every one of them. The caller
 * keeps every prop identity-stable (rows are replaced only when patched,
 * handlers are stable proxies, the drag object is cached per row), so the
 * default shallow compare is exact — no custom comparator to go stale.
 */
export default memo(SheetCard);
