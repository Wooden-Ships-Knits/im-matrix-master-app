/**
 * The pure rules the printed sheet depends on.
 *
 *   node frontend/test/sheet.test.mjs        (from the project root)
 *
 * They are read out of PrintSheet.jsx and SheetCard.jsx rather than imported,
 * because those files are JSX and this needs no build step to run. The trade is that the test
 * fails loudly if a rule is renamed or moved — which is the point: these are
 * the three places where the sheet can be quietly wrong rather than broken.
 */
import fs from 'fs';

const src = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');
const cssSrcEarly = fs.readFileSync('frontend/src/styles.css', 'utf8');
const card = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const sheetSrc = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');

const cut = (text, from, to) => {
  const a = text.indexOf(from);
  const b = text.indexOf(to);
  if (a < 0 || b <= a) {
    throw new Error(`"${from}" is no longer where this test looks for it`);
  }
  return text.slice(a, b);
};
const slice = (from, to) => cut(src, from, to);

// In file order, so each slice stops where the next one starts — overlapping
// them declares the same const twice and the import fails with a syntax error
// rather than a useful message. breakable moved to SheetCard.jsx when the
// card became shared, so it is read from there.
const { verdict, byManualOrder, cutPages, breakable, numberCards,
        nextHighlight, HIGHLIGHTS,
        nextColorwayMark, COLORWAY_MARKS,
        RING_MARKS,
        nextColorwayHighlight, COLORWAY_HIGHLIGHTS, litOf,
        COLORWAY_ZONES, allowsZone, showsZone, standsInFor, mainRowCount,
        rowMainRows, byZone } = await import(
  'data:text/javascript,' + encodeURIComponent(
    // The repeat colouring moved to SheetCard.jsx on 1 Dec 2026, when
    // Sales Historical started drawing the sheet on screen: one rule,
    // both sheets. Read under its old name here so the cases below did
    // not all have to be renamed with it.
    cut(card, 'export const repeatVerdict =', 'export const breakable =')
      .replace('export const repeatVerdict =', 'const verdict =')
    + slice('const byManualOrder =', 'const cutPages')
    + slice('const cutPages =', 'const SEASON_NAMES')
    + cut(card, 'export const breakable =', 'export const CHANNEL_MARK')
      .replace('export const', 'const')
    + cut(card, 'export const CHANNEL_MARK', 'export const HIGHLIGHTS')
      .replaceAll('export const', 'const')
    + cut(card, 'export const HIGHLIGHTS', 'export const RING_MARKS')
      .replaceAll('export const', 'const')
    + cut(card, 'export const RING_MARKS', 'export const COLORWAY_HIGHLIGHTS')
      .replaceAll('export const', 'const')
    + cut(card, 'export const COLORWAY_HIGHLIGHTS', 'export const ATTRIBUTES')
      .replaceAll('export const', 'const')
    + '\nexport { verdict, byManualOrder, cutPages, breakable, numberCards,'
    + '          nextHighlight, HIGHLIGHTS,'
    + '          nextColorwayMark, COLORWAY_MARKS,'
    + '          RING_MARKS,'
    + '          nextColorwayHighlight, COLORWAY_HIGHLIGHTS, litOf,'
    + '          COLORWAY_ZONES, allowsZone, showsZone, standsInFor,'
    + '          mainRowCount, rowMainRows, byZone };'));

let fails = 0;
// JSON.stringify turns Infinity, -Infinity and NaN all into the text
// "null", so comparing the two stringified values passes an assertion that
// wanted null and got -Infinity. That is exactly the answer a guard
// against dividing by zero exists to prevent, and it let one through on
// 5 Dec 2026. Non-finite numbers are spelled out before the comparison.
const shown = (v) => (typeof v === 'number' && !Number.isFinite(v)
  ? String(v) : JSON.stringify(v));

const is = (got, want, what) => {
  const ok = shown(got) === shown(want);
  if (!ok) {
    fails += 1;
    console.log(`FAIL  ${what}\n        got  ${shown(got)}`
                + `\n        want ${shown(want)}`);
  } else {
    console.log(`ok    ${what}`);
  }
};

console.log('-- the repeat verdict, one channel, threshold 60 --');
is(verdict(true, 60, 60), 'good', 'repeating, sold exactly the threshold');
is(verdict(true, 99, 60), 'good', 'repeating, sold over');
is(verdict(false, 99, 60), 'add', 'not repeating, sold over');
is(verdict(true, 12, 60), 'drop', 'repeating, sold under');
is(verdict(false, 12, 60), null, 'not repeating, sold under leaves no mark');
is(verdict(true, 99, ''), null, 'no threshold set');
is(verdict(true, null, 60), null, 'no sales fetched');
is(verdict(true, 0, 60), 'drop', 'sold zero is an answer, not a blank');
is(verdict(false, 100, '60'), 'add', 'a threshold from the URL is a string');
is(verdict(false, 9, '60'), null, 'string threshold compares as a number');

console.log('\n-- the hand-made card order --');
const ids = (xs) => xs.map((x) => x.id);
const three = [{ id: 1 }, { id: 2 }, { id: 3 }];
is(ids(byManualOrder(three, undefined)), [1, 2, 3], 'no saved order keeps server order');
is(ids(byManualOrder(three, [])), [1, 2, 3], 'empty order keeps server order');
is(ids(byManualOrder(three, [3, 1, 2])), [3, 1, 2], 'a saved order is applied');
is(ids(byManualOrder(three, ['3', '1', '2'])), [3, 1, 2], 'ids compare as strings');
is(ids(byManualOrder(three, [3])), [3, 1, 2], 'unlisted styles follow, in server order');
is(ids(byManualOrder([{ id: 1 }, { id: 4 }], [4, 9, 1])), [4, 1],
   'an id for a style that is gone is ignored');
byManualOrder(three, [3, 1, 2]);
is(ids(three), [1, 2, 3], 'the source array is not mutated');

console.log('\n-- cutting pages by places, not by card count --');
const n = (k) => Array.from({ length: k }, (_, i) => ({ id: i + 1 }));
const shape = (pages) => pages.map((p) => p.map((x) => x.id));
const none = () => false;
is(shape(cutPages(n(4), 10, none)), [[1, 2, 3, 4]], 'fewer than one page');
is(shape(cutPages(n(10), 10, none)).length, 1, 'exactly one page');
is(shape(cutPages(n(11), 10, none)).length, 2, 'one over spills to a second');
is(shape(cutPages(n(4), 4, (x) => x.id === 2)), [[1, 2, 3], [4]],
   'a wide card takes two places');
is(shape(cutPages(n(3), 2, (x) => x.id === 1)), [[1], [2, 3]],
   'a wide card that will not fit starts the next page');
is(shape(cutPages(n(2), 1, () => true)), [[1], [2]],
   'a card wider than a whole page gets its own page rather than looping');
is(shape(cutPages([], 10, none)), [[]], 'an empty collection still prints one page');
is(shape(cutPages(n(3), 0, none)), [[1], [2], [3]], 'a nonsense page size clamps to 1');

console.log('\n-- colour names break at their separators --');
const ZWSP = '\u200B';
is(breakable('WHITE/CASHEW/KHAKI'), `WHITE/${ZWSP}CASHEW/${ZWSP}KHAKI`,
   'a break opportunity after every slash');
is(breakable('BREAKER WHITE'), 'BREAKER WHITE', 'a plain name is untouched');
is(breakable(''), '', 'empty stays empty');
is(breakable(null), '', 'null does not print "null"');
is(breakable(undefined), '', 'undefined does not print "undefined"');
is(breakable('A/B').replace(new RegExp(ZWSP, 'g'), ''), 'A/B',
   'the name reads the same once the invisible characters are dropped');

console.log('\n-- two numbering sequences, side by side --');
const s = (id, channel) => ({ id, whs_channel: channel });
const labels = (xs) => Object.values(numberCards(xs));
is(labels([s(1, 'BOTH'), s(2, '000 ONLY'), s(3, null)]),
   ['1', '2', '3'], 'everything but SY ONLY shares the plain run');
is(labels([s(1, 'SY ONLY'), s(2, 'SY ONLY')]),
   ['S1', 'S2'], 'web-store-only styles get their own run');
is(labels([s(1, 'BOTH'), s(2, 'BOTH'), s(3, '000 ONLY'),
           s(4, 'SY ONLY'), s(5, 'BOTH'), s(6, 'BOTH'),
           s(7, 'SY ONLY'), s(8, 'SY ONLY')]),
   ['1', '2', '3', 'S1', '4', '5', 'S2', 'S3'],
   'the two interleave: 1 2 3 S1 4 5 S2 S3');
is(numberCards([s(9, 'SY ONLY'), s(4, 'BOTH')]), { 9: 'S1', 4: '1' },
   'keyed by style id, so a page can look its own cards up');
is(labels([]), [], 'an empty collection numbers nothing');
is(labels(undefined), [], 'no collection at all does not throw');

console.log('\n-- the highlighter cycles back to none --');
is(HIGHLIGHTS, ['green', 'amber', 'blue'], 'three colours, in order');
is(nextHighlight(''), 'green', 'unmarked goes to the first colour');
is(nextHighlight('green'), 'amber', 'and on to the second');
is(nextHighlight('amber'), 'blue', 'and the third');
is(nextHighlight('blue'), '', 'the last clears it, so a click can undo');
is(nextHighlight(undefined), 'green', 'never set behaves as unmarked');
is(nextHighlight('purple'), 'green', 'a colour that is no longer in the palette restarts');
const walk = [];
let at = '';
for (let i = 0; i < 4; i += 1) { walk.push(at || 'none'); at = nextHighlight(at); }
is(walk, ['none', 'green', 'amber', 'blue'], 'four clicks return to where it started');

console.log('\n-- the colourway pen --');
is(COLORWAY_MARKS, ['red', 'purple', 'magenta', 'blue'], 'four pens, in order');
// The real one, sliced whole: writing the last line out here would be a
// copy of the thing under test, and a copy cannot fail with it.
const { pensFor } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(card, 'export const HAND_PENS =', 'export const NAME_PENS')
      .replaceAll('export const', 'const')
    + '\nexport { pensFor };'));
// TWO hand pens, and both say the same KIND of thing: this colour is not
// to be sold on SY. In every band since 9 Dec 2026 — they used to depend
// on the band, which left the middle one unable to say "do not sell this
// on SY" at all, about colours that sell on SY like any other.
//
// Two pens have left the HAND palette, and for the same reason both times:
// a fact the data already holds must not also be a thing somebody paints
// on. Magenta on 2 Dec ("new colour, 000 only", read off the channel) and
// purple on 9 Dec ("year round", which follows from the rollover rule).
// Both stay in COLORWAY_MARKS because the server still accepts a row
// carrying one.
is(nextColorwayMark('', 'main'), 'red', 'between the lines, the first pen is red');
is(nextColorwayMark('red', 'main'), 'blue', 'then blue');
is(nextColorwayMark('blue', 'main'), '', 'and the last clears it');
is(nextColorwayMark('purple', 'main'), 'red',
   'a stored purple is no longer a step in the cycle');
is(nextColorwayMark('magenta', 'main'), 'red', 'nor is a stored magenta');
is(nextColorwayMark('', 'extra'), 'red', 'below the red line, the same two');
is(nextColorwayMark('red', 'extra'), 'blue', 'in the same order');
is(nextColorwayMark('blue', 'extra'), '', 'then back to the automatic colour');
is(nextColorwayMark(undefined, 'extra'), 'red', 'never set behaves as unpenned');
// One list, three bands: a pen means the same thing wherever it is.
is(pensFor('sample'), pensFor('main'), 'the bands offer the same two pens');
is(pensFor('main'), pensFor('extra'), 'all three of them');
is(pensFor('nonsense'), ['red', 'blue'], 'and so does a band nobody has heard of');

// Green left the palette: it is now read off the data, not chosen.
is(COLORWAY_MARKS.includes('green'), false, 'green cannot be applied by hand');
is(/new_colorways/.test(card), true, 'the card reads which colours are new');
// Which it crosses with the channel — the other half of the workbook's
// rule, drawn since 2 Dec 2026. The grid itself is tested at the foot of
// this file, against penOf rather than against the source.
is(/new_colorways \|\| \[\]\)\.includes\(colour\) \? pens\.new : pens\.repeat/
  .test(card), true, 'and crosses it with where the colour sells');
is(/const channel = effectiveChannel\(\n\s*style\?\.colorway_channels\?\.\[colour\], style\?\.whs_channel\);/
  .test(card), true, "taking the style's channel where the colour is silent");
// A hand pen has to win, or a deliberate mark would be overwritten by a rule —
// but only where its band offers it, or a red name would appear in a band
// whose palette cannot produce one.
is(/const hand = style\?\.colorway_marks\?\.\[colour\]/.test(card), true,
   'a hand-applied pen is read first');
is(/if \(hand && pensFor\(band\)\.includes\(hand\)\) return hand;/.test(card), true,
   'and drawn only where its band offers it');
const repoPens = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/COLORWAY_MARKS = \["red", "purple", "magenta", "blue"\]/.test(repoPens), true,
   'the server stopped accepting green too');
is(/\) AS new_colorways/.test(repoPens), true, 'and computes which colours are new');
// One click per pen the BAND offers, then back to the automatic colour.
for (const [band, offered] of [['main', ['red', 'blue']],
                               ['extra', ['red', 'blue']],
                               ['sample', ['red', 'blue']]]) {
  const pens = [];
  let pen = '';
  for (let i = 0; i < offered.length + 1; i += 1) {
    pens.push(pen || 'none'); pen = nextColorwayMark(pen, band);
  }
  is(pens, ['none', ...offered], `${band}: one click per pen, then back to none`);
}

// The card decides the next pen; the server decides which it will accept. If
// those lists drift, a click is refused with no way for the operator to tell
// why — so the lists are compared rather than trusted.
const backend = fs.readFileSync('backend/app/repo.py', 'utf8')
  .match(/COLORWAY_MARKS = \[([^\]]*)\]/)[1]
  .split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
is(backend, COLORWAY_MARKS, 'the backend accepts exactly the pens the card offers');

// A CSS rule per pen, or a colour silently renders as ordinary text.
const css = fs.readFileSync('frontend/src/styles.css', 'utf8');
is(COLORWAY_MARKS.filter((m) => !css.includes(`.pen-${m}`)), [],
   'every pen has a colour to render in');

console.log('\n-- the ring round a past-season circle --');
is(RING_MARKS, ['yellow', 'orange'], 'two rings');
// The ring stopped being something you click. Orange is read off the season
// links; a circle that could also be clicked would let a hand-set ring sit
// under a derived one with nothing to say which was showing.
is(/const ringed = !!\(s\.repeats_two_past && on\);/.test(card), true,
   'orange is derived from the links');
is(/ringed \? ' ring-orange' : ''/.test(card), true,
   'and only a FILLED circle takes it');
// An empty circle says the garment did not sell on that channel. A ring
// round it reads as a mark on that, which is the opposite of what the ring
// means. The tooltip follows the ring for the same reason — words
// describing a ring that is not drawn are the same mistake said aloud.
is(/\(ringed \? ' \u2014 ran in the two previous seasons' : ''\)/.test(card), true,
   'and the tooltip says it only where the ring is');
// The key cannot show a ring the sheet never draws.
const ringLegend = fs.readFileSync('frontend/src/sections/LegendKey.jsx', 'utf8');
is(/\{ key: 'dot-ring', swatch: '#fff', round: true,\n\s*ringToken: 'ring-orange',/
   .test(ringLegend), true, 'and the legend draws that ring, and only it');
is(/\{ key: 'dot-ring'[^}]*cross/.test(ringLegend), false,
   'no cross on it \u2014 that is the dot\u2019s own row, not the ring\u2019s');
is(/\{ swatch: '#fff', round: true, ringToken: 'ring-orange'/.test(ringLegend),
   false, 'not the empty one it used to draw');
is(/nextRingMark/.test(card), false, 'nothing cycles a ring any more');
is(/sheet-next-dot[\s\S]{0,400}?<button/.test(card), false,
   'the circles are not buttons');
// Yellow has no rule to fire on yet, and must not be drawn by guesswork.
is(/ring-yellow/.test(card), false,
   'yellow is reserved, not drawn — its rule is still open');
// The backend must not accept one either.
const repoRings = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/RING_KEYS/.test(repoRings.replace(/#[^\n]*/g, '')), false,
   'the API no longer takes a written ring');
is(/\) AS repeats_two_past/.test(repoRings), true,
   'and computes the two-season repeat instead');

const ringBackend = fs.readFileSync('backend/app/repo.py', 'utf8')
  .match(/RING_MARKS = \[([^\]]*)\]/)[1]
  .split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
is(ringBackend, RING_MARKS, 'the backend accepts exactly the rings the card offers');
is(RING_MARKS.filter((m) => !css.includes(`.sheet-next-dot.ring-${m}`)), [],
   'every ring has a rule to render in');
// The ring must not be a border: a filled circle sets border-color from a
// three-class selector, which beats the ring's two and silently repaints it.
is(RING_MARKS.filter((m) => {
  const rule = css.slice(css.indexOf(`.sheet-next-dot.ring-${m}`));
  return /^[^}]*border\s*:/.test(rule.slice(0, rule.indexOf('}')));
}), [], 'no ring is drawn as a border, where the channel edge would win');

console.log('\n-- the background behind a colourway name --');
is(COLORWAY_HIGHLIGHTS, ['yellow', 'grey'], 'two backgrounds, no third');
// Grey is the row nobody has said anything about — swapped with
// yellow on 1 Dec 2026, when 2,959 colourways arrived from Salesforce
// at once and the default made the whole app a wall of highlighter
// that claimed every colour in it was "not final".
is(litOf(null), 'grey', 'a row never touched reads as grey');
is(litOf(undefined), 'grey', 'so does one with nothing stored');
is(litOf('yellow'), 'yellow', 'a stored value is used as it stands');
is(litOf('teal'), 'grey', 'a value no longer in the palette falls back');
is(nextColorwayHighlight(''), 'yellow', 'the first click marks it yellow');
is(nextColorwayHighlight('grey'), 'yellow', 'grey switches to yellow');
is(nextColorwayHighlight('yellow'), 'grey', 'and yellow back to grey');
is([nextColorwayHighlight(''), nextColorwayHighlight('grey')].includes(''), false,
   'it never switches to nothing — every row keeps a background');

const litBackend = fs.readFileSync('backend/app/repo.py', 'utf8')
  .match(/COLORWAY_HIGHLIGHTS = \[([^\]]*)\]/)[1]
  .split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
is(litBackend, COLORWAY_HIGHLIGHTS,
   'the backend accepts exactly the backgrounds the card offers');
is(COLORWAY_HIGHLIGHTS.filter((m) => !css.includes(`.sheet-colours li.lit-${m}`)), [],
   'every background has a rule to render in');
// The pen writes colour and the background writes background; if either took
// the other's property the two marks could not be seen at once.
is(COLORWAY_MARKS.filter((m) => {
  const rule = css.slice(css.indexOf(`.pen-${m}`));
  return /background/.test(rule.slice(0, rule.indexOf('}')));
}), [], 'no pen paints a background, which would hide the highlight');
// pen- and mark- must stay apart: mark- is the repeat verdict.
is(COLORWAY_MARKS.filter((m) => css.includes(`.sheet-colours li.mark-${m}`)), [],
   'no pen still answers to the verdict prefix');

// A pen rule is a single class, so any rule that also sets `color` on a
// colourway name with more than one selector will out-rank it and the pen
// silently does nothing. This is how it broke on the sales table.
const holders = ['.sheet-sales tbody th', '.sheet-colours li'];
is(holders.filter((selector) => {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) return false;
  const body = css.slice(at, css.indexOf('}', at));
  return /(^|[;{\s])color\s*:/.test(body);
}), [], 'nothing pins the colour of a colourway name over its pen');

// ---------------------------------------------------------------------------
// The typeahead's limit has to survive the trip.
//
// StyleJump asked for eight and sliced to eight, but GET /api/styles took no
// `limit` at all — so a two-letter query downloaded 803 styles (109kB) to draw
// eight lines. The client was right and nothing told it otherwise, which is
// the failure worth pinning: a query parameter FastAPI does not declare is
// dropped in silence.
const jump = fs.readFileSync('frontend/src/sections/StyleJump.jsx', 'utf8');
const route = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const repoSrc = fs.readFileSync('backend/app/repo.py', 'utf8');

const asksFor = [...jump.matchAll(/api\.listStyles\(\s*\{([^}]*)\}/g)]
  // `{ q, limit: 8 }` — shorthand and `key:` both count as asking for it.
  .flatMap((m) => m[1].split(',').map((part) => part.split(':')[0].trim()))
  .filter(Boolean)
  .filter((k, i, all) => all.indexOf(k) === i)
  .sort();
is(asksFor, ['limit', 'q'], 'the typeahead asks for a query and a limit');

const listRoute = route.slice(route.indexOf('def list_styles('));
const declared = listRoute.slice(0, listRoute.indexOf('):'));
is(asksFor.filter((k) => !new RegExp(`\\b${k}\\s*:`).test(declared)), [],
   'the route declares every parameter the typeahead sends');

// Declaring it is not enough — it has to be handed on, and then used.
is(/repo\.list_styles\([^)]*limit=limit/.test(listRoute), true,
   'the route passes the limit to the repo');
const listRepo = repoSrc.slice(repoSrc.indexOf('def list_styles('));
is(/\bif limit:\s*\n\s*sql \+= " LIMIT %s"/.test(listRepo), true,
   'the repo turns the limit into a LIMIT clause');

// Browse shares this endpoint and wants the whole list, so the limit must
// stay optional: a default would truncate that page without saying so.
is(/def list_styles\([^)]*\blimit=None\b/.test(listRepo), true,
   'the limit is optional, so Browse still gets every row');
is(/limit: int \| None = Query\(None/.test(declared), true,
   'the route defaults the limit to none as well');

// ---------------------------------------------------------------------------
// The channel and the two tick boxes are one fact written twice.
//
// Clicking the card's number set whs_channel and left sell_sy/sell_000 alone,
// so the card said "000 ONLY" while the editor showed both boxes ticked. The
// backend now derives the pair; what must not drift is the set of channels
// the card offers and the set the mapping covers.
const repoChan = fs.readFileSync('backend/app/repo.py', 'utf8');
const mapped = [...repoChan.matchAll(/^\s*"([^"]+)":\s*\((True|False),\s*(True|False)\),/gm)]
  .map((m) => m[1]);
is(mapped, ['BOTH', '000 ONLY', 'SY ONLY'],
   'every channel has a tick-box pair, in the cycle order');

const offered = /WHS_CHANNELS = \[([^\]]*)\]/.exec(repoChan)[1]
  .split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
is(offered.filter((c) => !mapped.includes(c)), [],
   'no channel can be set that the tick boxes do not know about');
is(mapped.filter((c) => !offered.includes(c)), [],
   'and nothing is mapped that cannot be set');

// The pairs themselves, as 1,207 imported styles have them.
const pairs = Object.fromEntries(
  [...repoChan.matchAll(/^\s*"([^"]+)":\s*\((True|False),\s*(True|False)\),/gm)]
    .map((m) => [m[1], [m[2] === 'True', m[3] === 'True']]));
is(pairs['BOTH'], [true, true], 'BOTH sells through both');
is(pairs['000 ONLY'], [false, true], '000 ONLY sells through 000 alone');
is(pairs['SY ONLY'], [true, false], 'SY ONLY sells through SY alone');

// Writing the channel has to write the flags in the same statement.
is(/if key == "whs_channel" and text:[\s\S]{0,400}?sell_sy = %s[\s\S]{0,200}?sell_000 = %s/
   .test(repoChan), true,
   'setting the channel sets both flags');

// The Channel is a readout now, not a second way to set the same fact.
const editor = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/whs_channel: v,/.test(editor), false,
   'nothing in the editor sets the channel directly any more');
// On the row of boxes it reads, with no label of its own — see the
// warehouse block at the foot of this file for why it has none.
is(/<output\n\s*className=\{`chan-readout\$\{[\s\S]{0,800}?channelOf\(form\.sell_sy/
   .test(editor), true, 'it renders as a readout, not an input');
is(/channelOf\(form\.sell_sy, form\.sell_000\)/.test(editor), true,
   'and derives it from the tick boxes on screen');
// The server has the same rule, so a row written another way still agrees.
is(/WHEN sell_sy AND sell_000 THEN 'BOTH'[\s\S]{0,200}?WHEN sell_000\s+THEN '000 ONLY'[\s\S]{0,200}?WHEN sell_sy\s+THEN 'SY ONLY'/
   .test(repoChan), true,
   'the server derives the channel from the flags the same way');

// Every call goes through request(), which is what attaches the token.
//
// deleteReport did not — it called fetch directly, sent no Authorization
// header, and so was refused by the write guard every time, for everyone. It
// read as a broken button. One bare fetch is all it takes.
const apiSrc = fs.readFileSync('frontend/src/api.js', 'utf8');
const bare = [...apiSrc.matchAll(/^.*\bfetch\(/gm)]
  .map((m) => m[0].trim())
  // The one inside request() is the real one; everything else is a bypass.
  .filter((line) => !line.startsWith('const res = await fetch('));
is(bare, [], 'nothing calls fetch directly — they would send no token');

is(/if \(res\.status === 204\) return null;/.test(apiSrc), true,
   'a 204 is handled, so a no-body route needs no bare fetch of its own');
is(/res\.status === 401 && !url\.startsWith\('\/api\/auth\/'\)/.test(apiSrc), true,
   'a 401 signs you out, except on the sign-in call itself');

// A rename has to be written down in both places or they drift.
//
// The panel is what people read; product_identifiers and name_history are what
// _sales_index reads. Recording one without the other is how a rename looks
// handled and still loses its sales.
const repoSrc2 = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/_record_rename\(cur, style_id, "style"/.test(repoSrc2), true,
   'renaming a style is recorded');
is(/_record_rename\(cur, style_id, "colorway"/.test(repoSrc2), true,
   'renaming a colourway is recorded');
is(/INSERT INTO product_identifiers[\s\S]{0,300}?'style_name'/.test(
     repoSrc2.slice(repoSrc2.indexOf('def _record_rename'))), true,
   'a style rename also files the old name as an identifier');
is(/scope = 'colorway'/.test(repoSrc2.slice(repoSrc2.indexOf('def _sales_index'))), true,
   'the matcher reads old colour names too');
// Read the old name before the UPDATE, or there is nothing left to record.
const saveBody = repoSrc2.slice(repoSrc2.indexOf('def save_style'));
is(saveBody.indexOf('SELECT style_name FROM styles WHERE id') <
   saveBody.indexOf('UPDATE styles SET'), true,
   'the old name is read before it is overwritten');

// Cards sit side by side in a row, so the colourway list has to cost the same
// height for the same content — otherwise the attribute table, the steps and
// the weight below it stop lining up across the row.
//
// An add bar and a colour row are the same height, and the sample band shows
// its colour OR its add bar and never both, so a sample colour is free.
is(/\.mx-sheet \.sheet-colours li \{[^}]*min-height/.test(css), true,
   'every row in the list has the same minimum height');
// Three things can fill a row and all three must be the same height, or the
// rules sit at different heights from card to card. The name field is the one
// that was deciding it: font: inherit at 0.72rem x 1.35 is taller than either
// button.
is(['sheet-colour-name', 'sheet-colour-add button', 'sheet-colour-pad']
   .filter((sel) => !new RegExp(
     `\\.mx-sheet \\.${sel.replace(' ', ' .?')} \\{[^}]*height: 1[46]px`).test(css)),
   [], 'the field, the add button and a spacer are all pinned to one height');
// The rule that used to reserve height for an empty band is gone, because a
// band is never empty while editing — it has its add bar.
is(/sheet-colours\.band-[a-z]+:empty/.test(css), false,
   'nothing reserves height for a band that cannot be empty');
// Two since 23 Dec 2026: the reps can carry two colourways. A band with
// one in it now shows its add bar as well, and the page pads the sample
// band to the tallest in the row (below), so the black rule still lines up.
is(/export const ZONE_LIMIT = \{ sample: 2 \}/.test(card), true,
   'the sample band holds up to two colours, the reps\' colourways');


// ---- TAG: the colourway naming scheme ----
// A field the card writes has to be a field the server accepts, a column the
// database has, and a column the row query returns. Those are four files, and
// three of the four failing silently is what a free-text cell does: the save
// 400s into a toast, or saves and comes back blank on the next load.
console.log('\n-- the colourway tag --');
const tagRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const tagMig = fs.readFileSync(
  'backend/migrations/versions/0025_colorway_tag.py', 'utf8');

is(/ADD COLUMN colorway_tag text/.test(tagMig), true,
   'the column is added by a migration');
is(/s\.colorway_tag,/.test(tagRepo), true,
   'and the Matrix row query returns it');
is(/_MATRIX_KEYS = [\s\S]{0,300}?"colorway_tag"/.test(tagRepo), true,
   'and the patch route accepts it, so the card can save it');
is(/onEdit\(s, 'colorway_tag', next\)/.test(card), true,
   'which is the key the card sends');

// Upper case is settled by the server, not by whoever types: "c1" and "C1"
// are the same scheme, and two spellings of it would read as two.
const tagUpper = cut(tagRepo, 'def update_matrix_fields', 'def set_matrix_order');
is(/if key == "colorway_tag":[\s\S]{0,400}?text = text\.upper\(\)/.test(tagUpper),
   true, 'the server upper-cases the tag');
is(tagUpper.indexOf('text = text.upper()') < tagUpper.indexOf('if text == "":'),
   true, 'before the empty check, so clearing a tag still clears it');

// Where it sits decides what it means: the names it labels are the ones
// below it, so it belongs under the repeat line and above the first band.
is(card.indexOf("'EXACT REPEAT' : 'NEW'") < card.indexOf('className={`sheet-tag')
   && card.indexOf('className={`sheet-tag') < card.indexOf('COLORWAY_ZONES.map'),
   true, 'and it is drawn between the repeat line and the colour bands');

// Most styles have no tag yet. If the row only existed on the ones that do,
// every rule below it would sit at a different height from card to card —
// which is the alignment that took three goes to get right above.
is(/\.sheet-tag \{[^}]*height:/.test(css), true,
   'the row has a height of its own, held whether or not there is a tag');
is(/\.mx-sheet \.sheet-tag \{[^}]*height: \d+px/.test(css), true,
   'including on the Matrix screen, which sets its own');
// The field fills that height rather than setting a second one: two owners
// for the same height is how the colourway rows drifted.
is(/\.sheet-tag-input \{[^}]*height: 100%/.test(css), true,
   'and the input fills it instead of deciding it');
is(/\.sheet-tag-input \{[^}]*height: \d+px/.test(css), false,
   'the input never sets its own');


// The TAG field offers a list but is not limited to it. Four files have to
// agree on the list's name, and one of them must NOT validate against it.
console.log('\n-- the tag list --');
const tagRoutes = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
const tagApi = fs.readFileSync('frontend/src/api.js', 'utf8');
const tagPage = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');

is(/COLORWAY_TAGS = \["C1", "C1\/C2", "C1\/C2\/C3", "C1 MARL", "C1 STRIPE"\]/
   .test(tagRepo), true, 'the five known schemes are the seed list');
is(/@router\.get\("\/colorway-tags"\)/.test(tagRoutes), true,
   'and a route serves them');
is(/colorwayTags: \(\) => request\('\/api\/matrix\/colorway-tags'\)/.test(tagApi),
   true, 'at the path the client asks for');
is(/prefix="\/api\/matrix"/.test(tagRoutes), true,
   'which is the prefix that route actually sits under');
is(/colorway_tags: colorwayTags/.test(tagPage), true,
   'the Matrix page passes the list to the card');
is(/list="colorway_tags-list"/.test(card), true,
   'and the field reads the datalist of that name');

// Open, not closed. matrix_band and matrix_highlight are checked against
// their lists and the tag deliberately is not: the scheme somebody needs is
// the one that is not on the list yet, and a refusal sends it to the notes.
is(/if key == "colorway_tag"[\s\S]{0,400}?not a (tag|colourway scheme)/.test(tagUpper),
   false, 'nothing refuses a tag that is not on the list');
is(/COLORWAY_TAGS/.test(tagUpper), false,
   'the save path does not even look at the list');
// Which is only safe if the list grows by itself — otherwise the five would
// be the vocabulary forever.
is(/def colorway_tags[\s\S]{0,900}?FROM styles[\s\S]{0,400}?COLORWAY_TAGS \+ \[/
   .test(tagRepo), true, 'the list is the seed plus whatever is in use');


// ---- Importing a style into a new season ----
// The whole point of the feature is that the copy and the LINK are one
// action, because the link is the step people forget and it is the step the
// sales report reads. Everything here guards that, or guards what the copy
// is allowed to bring with it.
console.log('\n-- importing an existing style --');
const impRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const impRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const impApi = fs.readFileSync('frontend/src/api.js', 'utf8');
const impPage = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const impUi = fs.readFileSync('frontend/src/sections/ImportStyle.jsx', 'utf8');
const impBody = cut(impRepo, 'def import_style(', 'def _append_to_matrix_order');

// The link. The copy takes the source's product at insert, which IS being
// linked — related_styles joins on product_id. If this ever became
// "create, then call link_styles", link_styles' merge would move
// product_identifiers between products but not product_colorways, orphaning
// the colour identities the sales matcher reads.
is(/_ensure_product\(cur, source_id\)/.test(impBody), true,
   'the source is given a product if it has none');
is(/values\["product_id"\] = product_id/.test(impBody), true,
   'and the copy shares it, which is what being linked means');
// A CALL, not the word: the docstring explains why link_styles is avoided,
// and a test that forbade naming it would forbid saying why.
is(/link_styles\(/.test(impBody), false,
   'nothing re-links afterwards, which would merge two products into one');

// The number. 239 of 267 linked products carry one number across every
// season; the copy is the same garment, so it carries the source's.
is(/"style_number"/.test(cut(impRepo, '_IMPORT_SKIP = {', 'def _import_columns')),
   false, 'the style number is NOT skipped — the copy keeps it');

// What must not come across. Prices are renegotiated, the checklist records
// work nobody has done for the new season, and the marks are this season's.
const skipped = cut(impRepo, '_IMPORT_SKIP = {', 'def _import_columns');
is(['whls_line_price_usd', 'whls_retail_price_usd', 'sy_retail_price_usd',
    'final_sale_price_usd', 'price_000', 'notes', 'matrix_order',
    'matrix_highlight', 'matrix_band', 'past_sy_mark', 'past_000_mark']
   .filter((c) => !skipped.includes(`"${c}"`)),
   [], 'prices, notes, position and the pen marks are all left behind');
// style_steps is the checklist. It is not copied because nothing copies it —
// there is no INSERT INTO style_steps in the import at all.
is(/INSERT INTO style_steps/.test(impBody), false,
   'and the checklist is not copied, so nothing claims work that was not done');
// The sheet hides drafts, so a copy left as one would vanish from the page
// that made it — the same trap addStyle documents.
is(/values\["status"\] = "active"/.test(impBody), true,
   'the copy is active, not a draft that the sheet would filter out');

// The bill of materials hangs off style_colorways.id, so the old-to-new map
// has to be exact. INSERT ... SELECT ... RETURNING does not promise to hand
// ids back in the SELECT's order, which would hang each colour's yarns off
// the wrong colour — with every count still matching.
is(/INSERT INTO style_colorways[\s\S]{0,400}?VALUES \(%s, %s/.test(impBody), true,
   'colourways are inserted one at a time, so each new id is known');
is(/INSERT INTO style_colorways[\s\S]{0,400}?SELECT/.test(impBody), false,
   'never as one INSERT ... SELECT, whose RETURNING order is not promised');
is(/INSERT INTO colorway_yarns/.test(impBody), true, 'the BOM comes across');
is(/product_colorway_id/.test(impBody), true,
   'and each colour keeps its identity on the shared product');

// The name has to be filed for the new season or no sales line can find it.
is(/INSERT INTO product_identifiers[\s\S]{0,200}?'style_name'/.test(impBody), true,
   'the new season\u2019s name is filed against the product');
is(/_append_to_matrix_order\(cur, new_id\)/.test(impBody), true,
   'and the copy lands last in its collection, where the slot that made it sits');

// The deny-list copies every new styles column automatically — including
// types the dynamic INSERT cannot bind. design_marks (jsonb, 0026) came
// back from psycopg as a dict and 500'd EVERY import for a day, because a
// bare dict cannot be a %s parameter. The values are re-wrapped as Jsonb,
// so the next jsonb column is carried instead of crashing.
is(/Jsonb\(values\[c\]\) if isinstance\(values\[c\], \(dict, list\)\)/.test(impBody),
   true, 'a jsonb column survives the copy instead of 500ing it');
is(/from psycopg\.types\.json import Jsonb/.test(impRepo), true,
   'with the real adapter, not a json.dumps that would double-encode');

// Wiring, four files.
is(/@router\.post\("\/\{style_id\}\/import"/.test(impRoute), true, 'a route serves it');
is(/request\(`\/api\/styles\/\$\{id\}\/import`/.test(impApi), true,
   'at the path the client posts to');
is(/api\.importStyle\(chosen\.id,/.test(impUi), true,
   'the dialog imports FROM the style that was picked');
is(/import \{ api \} from '\.\.\/api\.js'/.test(impUi), true,
   'and imports api the way api.js exports it — a default import is undefined');
is(/<ImportStyle/.test(impPage) && /setImportInto\(g\.name\)/.test(impPage), true,
   'the add slot opens it, passing the collection it sits in');


// ---- The Pricing Matrix ----
console.log('\n-- the pricing matrix --');
const pxRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const pxPage = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const pxCard = fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8');

// A price is a decimal. _MATRIX_NUMERIC parses with int(float(text)), which
// would turn $115.50 into $115 and hand it back as if that was what was
// typed — so the money columns need their own branch, before that one.
const pxSave = cut(pxRepo, 'def update_matrix_fields', 'def set_matrix_order');
is(/if key in _MATRIX_MONEY:[\s\S]{0,200}?_num\(text\)/.test(pxSave), true,
   'prices are parsed as decimals, not rounded to whole dollars');
is(pxSave.indexOf('_MATRIX_MONEY') < pxSave.indexOf('_MATRIX_NUMERIC'), true,
   'and that branch is reached before the whole-number one');
is(/_MATRIX_MONEY \| \{"finishing_location", "style_number"\}/.test(pxRepo), true,
   'the pricing block is writable, so the sheet can be filled in');
// Reading it back matters as much: a column the card shows but the row query
// does not return is a card that is blank for everyone.
// Scoped to matrix_rows: the same columns are selected by the costing query
// too, so an unscoped search would pass with the sheet's own SELECT gutted.
const pxRows = cut(pxRepo, 'def matrix_rows(', 'def _sales_index(');
is(['whls_line_price_usd', 'whls_retail_price_usd', 'finishing_location',
    'price_000', 'style_number', 'admin_pct']
   .filter((c) => !new RegExp(`s\\.${c},`).test(pxRows)),
   [], 'and every one of those columns comes back on the row');

// The switch, not a third tab: Attributes and Layout are two views of the
// Matrix Master, and the Pricing Matrix is not a third view of it.
is(/sheet === 'pricing'/.test(pxPage), true, 'the page knows which sheet it is on');
is(/\{season && sheet === 'master' && \(\s*\n\s*<div className="mx-bar-views"/.test(pxPage),
   true, 'Attributes and Layout belong to the Matrix Master only');
// Left where it was, rather than reset: coming back to the Matrix Master
// should land on the tab it was left on.
is(/setSheet\('pricing'\)[\s\S]{0,80}?setTab\(/.test(pxPage), false,
   'switching sheets does not reset which tab the master is on');
// There are three sheets now, so the URL carries whichever is not the
// default rather than naming one of them.
is(/\['sheet', sheet === 'master' \? '' : sheet\]/.test(pxPage), true,
   'and the sheet is in the URL, so a link opens the right one');

// Same blocks and same numbers as the layout sheet, because a price is
// looked up by where the garment sits.
is(/\{sheet === 'pricing' && groups\.map/.test(pxPage), true,
   'the pricing sheet draws the same groups as the layout sheet');
is(/index=\{g\.numbers\[r\.id\]\}/.test(pxPage), true,
   'with the same card numbering');

// The rows are data because the workbook could not say what they are: the
// F27 template is ruled, styled, and empty of prices.
is(/export const PRICING_ROWS = \[/.test(pxCard), true,
   'the row stack is a list, so settling it is editing data not the card');
is(/rows = PRICING_ROWS/.test(pxCard), true, 'and the card renders from it');

// What the rows are, in order: the order PB fills the F27 template in, as
// the price-matrix project read it off her S27 and F27 sheets — a FAF / FAH
// line above each of WHLS and retail, NO X/L between them, the sale price
// last. The sheet says WHS, not "Line": the column is whls_line_price_usd
// and the style editor's Pricing section already calls it Wholesale, and
// two names for one figure on two screens is how somebody types it into both.
const pxRowList = cut(pxCard, 'export const PRICING_ROWS = [', 'const SIDES');
is((pxRowList.match(/label: '([^']+)'/g) || []).map((m) => m.slice(8, -1)),
   ['FAF / FAH', 'WHS', 'FAF / FAH', 'NO X/L', 'Retail', 'Sale'],
   'the stack reads FAF/FAH, WHS, FAF/FAH, NO X/L, Retail, Sale');
is((pxRowList.match(/key: '([a-z0-9_]+)'/g) || []).map((m) => m.slice(6, -1)),
   ['finishing_000', 'whls_line_price_usd', 'finishing_sy', 'no_xl',
    'whls_retail_price_usd', 'final_sale_price_usd'],
   'each row reads its own column — no price is shown on a FAF / FAH line');
is(/key: 'finishing_000'[^}]*channel: '000'/.test(pxRowList)
   && /key: 'finishing_sy'[^}]*channel: 'SY'/.test(pxRowList), true,
   'the first FAF / FAH line is 000 and the second SY (BR-21)');
is(/label: 'Line'/.test(pxCard), false, 'and nothing still says Line');
is(/\{ key: 'final_sale_price_usd', label: 'Sale'/.test(pxCard), true,
   'Sale is the column the editor calls Sale Price');

// The row helpers are plain functions, so they are run, not just read.
const { sidesOf, toggleSide, rowFor, PRICING_ROWS: pxRowsLive } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(pxCard, 'export const PRICING_ROWS = [', 'export const money')
      .replaceAll('export const', 'const')
    + '\nexport { sidesOf, toggleSide, rowFor, PRICING_ROWS };'));
is([...sidesOf('BOTH')], ['FAF', 'FAH'], 'BOTH rings both sides');
is([...sidesOf(null)], [], 'and nothing rings neither');
is(toggleSide(null, 'FAH'), 'FAH', 'clicking a side on an empty line marks it');
is(toggleSide('FAH', 'FAH'), '', 'clicking it again clears the line');
is(toggleSide('FAF', 'FAH'), 'BOTH', 'marking the other side too is BOTH');
is(toggleSide('BOTH', 'FAF'), 'FAH', 'and unmarking one of BOTH leaves the other');
const pxSale = pxRowsLive.find((r) => r.label === 'Sale');
is(rowFor({ final_sale_price_usd: null, final_sample_price_usd: 124 }, pxSale).key,
   'final_sample_price_usd', 'S27 has a sample price where later seasons have a sale');
is(rowFor({ final_sale_price_usd: null, final_sample_price_usd: 124 }, pxSale).label,
   'Sample', 'and the row says so');
is(rowFor({ final_sale_price_usd: 129, final_sample_price_usd: 124 }, pxSale).key,
   'final_sale_price_usd', 'a sale price, when there is one, is what the row shows');
is(rowFor({}, pxSale).key, 'final_sale_price_usd',
   'and an unpriced style is filled in as a sale');

// The three new rows have to round-trip like the prices do: accepted by the
// Matrix PATCH, returned by the row query, and created by a migration.
is(/\{"finishing_000", "finishing_sy", "no_xl"\}/.test(cut(pxRepo, '_MATRIX_KEYS = (', '_MATRIX_NUMERIC = {')),
   true, 'the server takes the FAF / FAH lines and NO X/L from the sheet');
is(['finishing_000', 'finishing_sy', 'no_xl']
   .filter((c) => !new RegExp(`s\\.${c}\\b`).test(pxRows)),
   [], 'and returns them on every row');
is(/ADD COLUMN finishing_000 text[\s\S]*ADD COLUMN finishing_sy\s+text[\s\S]*ADD COLUMN no_xl boolean NOT NULL DEFAULT false/
   .test(fs.readFileSync('backend/migrations/versions/0034_matrix_pricing.py', 'utf8')),
   true, 'which migration 0034 adds');
// A side is checked by name before it reaches the table's CHECK, so a bad
// value is a message, not a 500.
is(/if key in \("finishing_000", "finishing_sy"\):[\s\S]{0,400}?FINISHING_SIDES/.test(pxSave),
   true, 'a FAF / FAH value is validated on the way in');
is(/if key in \("needs_photo", "photo_tbd", "photo_extend", "no_xl", "matrix_split"\):/.test(pxSave), true,
   'and NO X/L is read as words, so "false" is not true');

// FAF is finishing AT FACTORY and FAH is finishing AT HOME — the words the
// 0006 migration wrote down when the column was made, and what the editor
// now says. It used to gloss FAH as "take home", which reads as a perk
// rather than as where the work is done.
const pxEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/<option value="FAF">FAF — finishing at factory<\/option>/.test(pxEd)
   && /<option value="FAH">FAH — finishing at home<\/option>/.test(pxEd), true,
   'the finishing picker spells the letters out');
// The migration is where the meaning was first recorded; the two must say
// the same thing, or the screen and the schema disagree about the data.
const pxMig = fs.readFileSync(
  'backend/migrations/versions/0006_channel_and_finishing.py', 'utf8');
is(/FAF = finishing at factory, FAH = finishing at home/.test(pxMig), true,
   'and agrees with the migration that made the column');
is(/take home/.test(pxEd.replace(/\/\*[\s\S]*?\*\//g, '')), false,
   'with no "take home" left anywhere it is drawn');

// A row on this card is editable, so the key has to be one the server will
// take — _MATRIX_KEYS is what update_matrix_fields allows, and a key
// outside it is a blur that silently fails.
const pxMoney = cut(fs.readFileSync('backend/app/repo.py', 'utf8'),
                    '_MATRIX_MONEY = {', '_MATRIX_KEYS');
for (const key of (pxRowList.match(/key: '([a-z0-9_]+)'/g) || [])
  .map((m) => m.slice(6, -1))
  .filter((k) => /price|_usd|price_000/.test(k))) {
  is(pxMoney.includes(`"${key}"`), true,
     `${key} is a money field the server accepts`);
}


// ---- The Design sheets ----
console.log('\n-- the design sheets --');
const dsRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const dsRoute = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
const dsApi = fs.readFileSync('frontend/src/api.js', 'utf8');
const dsPage = fs.readFileSync('frontend/src/pages/Design.jsx', 'utf8');
const dsHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const dsApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
const dsBody = cut(dsRepo, 'def design_rows(', 'def _sales_index(');

// PLY on the sheet is ENDS in the workbook is `ends` in the table. Three
// names for one number, and reading the wrong column would print a
// percentage where a strand count belongs.
is(/"ply": None if r\["ends"\] is None else float\(r\["ends"\]\)/.test(dsBody), true,
   'PLY is read off colorway_yarns.ends, not percent');
is(/cy\.slot/.test(dsBody) && /yc\.name AS yarn/.test(dsBody), true,
   'and the slot and the yarn come from the bill of materials');
// A colourway with no BOM still gets a column: an empty column says nobody
// filled it in, a missing one says nothing at all.
is(/if cw and cw not in st\["colorways"\]/.test(dsBody), true,
   'a colourway with no yarns still gets a column');
is(dsBody.indexOf('st["colorways"].append(cw)')
   < dsBody.indexOf('if r["slot"] is None'), true,
   'which means the column is added before the no-slot row is skipped');
// The sheets print in sheet order, same as every other view of a collection.
is(/ORDER BY s\.matrix_order NULLS LAST, s\.style_name/.test(dsBody), true,
   'sheets come back in the order the layout sheet has them');

// A trim in a yarn slot is marked. Without it the PLY above a button reads
// as a strand count — and 25 of the 251 cells in F26/COTTON are trims.
is(/"trim": _is_trim\(r\["yarn"\]\)/.test(dsBody), true,
   'each cell says whether it is a trim rather than a yarn');
is(/_TRIM_PREFIX = \("XZIP", "XB", "XSNAP"/.test(dsRepo), true,
   'by name prefix, which is the only signal that separates them');
is(/v\.trim && <span className="design-trim">/.test(dsPage), true,
   'and the sheet says so on the cell');

is(/@router\.get\("\/design"\)/.test(dsRoute), true, 'a route serves them');
is(/request\(`\/api\/matrix\/design\?\$\{qs\}`\)/.test(dsApi), true,
   'at the path the client asks for');
is(/<Route path="\/design" element=\{<Design \/>\} \/>/.test(dsApp), true,
   'the route is mounted');
is(/to="\/design"/.test(dsHome) && /Design<\/span>/.test(dsHome), true,
   'and the home page has a Design tile pointing at it');

// The sheet writes exactly one thing: where the markers sit. The yarns and
// their ply stay editable only in the style editor, because a second place to
// edit the same thing is a second place to get it wrong.
const dsSheet = cut(dsPage, 'export function DesignSheet',
                    'export default function Design');
is(['whls', 'ply:', 'yarn:', 'updateMatrix', 'saveStyle']
   .filter((w) => dsSheet.includes(`api.${w}`) || dsSheet.includes(`onEdit(`)),
   [], 'the sheet never writes a yarn or a ply');
is(/fn\?\.\(style, next\)/.test(dsSheet), true,
   'and the one thing it does write is the marker arrangement');

// ---- the slot markers ----
const mkMig = fs.readFileSync(
  'backend/migrations/versions/0026_design_marks.py', 'utf8');
const mkBody = cut(dsRepo, 'def set_design_marks(', '# Names that are not yarn');
is(/ADD COLUMN design_marks jsonb/.test(mkMig), true, 'a migration adds the store');
is(/"design_marks": r\["design_marks"\] or \{\}/.test(dsBody), true,
   'the sheet is given them with the rest of the row');
is(/@router\.put\("\/design\/\{style_id\}\/marks"\)/.test(dsRoute), true,
   'a route writes them');
is(/request\(`\/api\/matrix\/design\/\$\{styleId\}\/marks`/.test(dsApi), true,
   'at the path the client puts to');
// Fractions, not pixels. The sheet is read on a screen and printed on paper
// at different sizes, and a pixel offset that was on the yoke in the browser
// would be somewhere else on the page.
is(/min\(max\(x, 0\.0\), 1\.0\)/.test(mkBody), true,
   'positions are clamped into 0..1, so they are fractions of the photo');
is(/x - box\.left\) \/ box\.width/.test(dsSheet), true,
   'and the sheet measures them against the photo, not the page');

// The drag itself. A pointermove fires dozens of times a second and this
// sheet can be a 17-row table four colourways wide, so the live position is
// written to the DOM rather than put through state — the first version put
// it in state and the drag waded.
is(/const drag = useRef\(null\)/.test(dsSheet), true,
   'the live drag is a ref, so a move does not re-render the table');
// The guard is part of the assertion: `if (g)` reaching the DOM is the
// behaviour, and a test that only looked for the assignment passed happily
// with it sitting behind `if (false)`.
is(/if \(g\) g\.style\.transform = `translate\(\$\{d\.x\}px, \$\{d\.y\}px\)/
   .test(dsSheet), true,
   'and the label being dragged is positioned straight on the element');
is(/setAt\(/.test(dsSheet), false, 'nothing sets pointer position into state');
// Only the press is on the label. Everything after it is on the window,
// because a label moves between the photo and the tray mid-drag, and a
// handler that travels with it does not survive the move.
is(/onPointerDown=\{begin\(slot\)\}/.test(dsSheet), true,
   'the label starts the drag');
is(/onPointerMove=|onPointerUp=|onPointerCancel=/.test(dsSheet), false,
   'and holds none of the rest of it');
is(/trackPointer\(window, \{\s*onMove, onUp: finish, onBail: end,/.test(dsSheet), true,
   'which the window owns instead');
// setPointerCapture looked like it did this job and did not: capture is
// released without warning when the element re-renders elsewhere in the
// tree, the pointerup never arrived, and the label froze mid-air.
// A CALL, not the word: trackPointer's comment explains why capture is not
// used, and a test that forbade naming it would forbid saying why.
is(/setPointerCapture\(/.test(dsPage), false,
   'nothing relies on pointer capture, which is what froze the drag');
// A press that does not travel is a click. Without this, clicking a placed
// label to read it would unplace it.
is(/const SLOP = 4/.test(dsSheet) && /if \(!d \|\| !d\.moved\) return;/.test(dsSheet),
   true, 'a click is not a drag, so it changes nothing');
is(/offX: e\.clientX - \(box\.left \+ box\.width \/ 2\)/.test(dsSheet), true,
   'the label keeps the point it was grabbed by instead of jumping to centre');
// Every way a drag can end has to take the listeners off, or the next one
// runs on top of it. The render tests exercise all five for real.
const dsTrack = cut(dsPage, 'export const trackPointer', '/** PLY prints');
is(['pointermove', 'pointerup', 'pointercancel', 'blur', 'keydown']
   .filter((k) => !(dsTrack.includes(`addEventListener('${k}'`)
                    && dsTrack.includes(`removeEventListener('${k}'`))),
   [], 'every listener the drag adds is one it also removes');
is(/e\.key === 'Escape'/.test(dsTrack), true, 'and Escape abandons it');
is(/let off = false;[\s\S]{0,80}?if \(off\) return;/.test(dsTrack), true,
   'detaching twice is safe, because several of those paths can race');
is(/useEffect\(\(\) => \(\) => \{ detach\.current\?\.\(\); \}, \[\]\)/.test(dsSheet),
   true, 'and leaving the page mid-drag leaves nothing behind');
// Dragging out of the tray and dropping nowhere is not a change.
is(/if \(!on && !\(key in now\)\) return;/.test(dsSheet), true,
   'a drag that lands nowhere saves nothing');
// The window listeners outlive several renders, so reading marks from their
// closure would read whatever it was when the drag began.
is(/latest\.current = \{ marks, onMarks, style: s \}/.test(dsSheet), true,
   'and the drop reads the marks as they are now, not as the drag began');
// A drag that ends a pixel past the edge is a drag to the edge. Failing it
// would lose the whole arrangement over something nobody can see.
is(/raise ValueError/.test(mkBody) && !/x > 1|y > 1/.test(mkBody), true,
   'an out-of-range position is clamped, not refused');
// Only the slots the style actually uses get a marker — the count the user
// asked for is "the max rows of this style's BOM sequence".
is(/const placed = slots\.filter/.test(dsSheet)
   && /const waiting = slots\.filter/.test(dsSheet), true,
   'markers come from the style\u2019s own slots, so a stale one draws nothing');


// Zoom. The markers are fractions of the photo, so they follow it up — but
// only while the element they are measured against is the one that scales.
is(/width: `\$\{Math\.round\(PHOTO_WIDTH \* zoom\)\}px`/.test(dsSheet), true,
   'zoom scales the element the markers are positioned inside');
is(/export const PHOTO_WIDTH = 320;/.test(dsPage)
   && /\.design-photo \{ position: relative; width: 320px; \}/.test(css), true,
   'and the width it scales from is the width the stylesheet starts at');
// Two rectangles, not one: zoomed in, the photo is bigger than its box, and
// a point inside the photo can be visually over the tray beside it.
is(/return inside\(photo\) && \(!box \|\| inside\(box\)\)/.test(dsSheet), true,
   'a drop must be on the VISIBLE photo, not merely inside its rectangle');
// A bare wheel is left alone. This box sits in the middle of a long page and
// stealing the scroll would trap it.
is(/if \(!e\.ctrlKey && !e\.metaKey\) return;/.test(dsSheet), true,
   'the wheel only zooms with ctrl or cmd held');
is(/@media print[\s\S]{0,400}?\.design-photo \{ width: 320px !important; \}/.test(css),
   true, 'and print goes back to rest, since paper does not scroll');

// The zoom is remembered in the browser, like the tray's open state and the
// checklist's name — not on the style, because it is how somebody is reading
// the sheet today and two people should be able to read it differently.
is(/const ZOOM_KEY = 'im-master:design-zoom'/.test(dsPage), true,
   'the zoom is remembered under the same prefix as the other two');
is(/readViews\(\)\[String\(s\.id\)\]/.test(dsSheet), true,
   'and a sheet opens at what it was last left at');
// Every path through the control has to write, or one of them silently
// forgets. There is exactly one setter, inside zoomTo, which does.
is((dsSheet.match(/setZoom\(/g) || []).length === 1, true,
   'there is one place zoom changes, so there is one place it is written');
is(/if \(z === 1 && x === 0 && y === 0\) delete all\[String\(id\)\]/.test(dsPage), true,
   'fully back to rest forgets the style rather than storing the default');

// The scroll position is saved too, so a sheet left zoomed in on the yoke
// comes back on the yoke rather than at the top-left corner.
is(/view\.current\.x = Math\.round\(box\.scrollLeft\)/.test(dsSheet), true,
   'scrolling records where the box got to');
// Scroll fires continuously and localStorage is synchronous.
is(/saving\.current = setTimeout\(persist, 200\)/.test(dsSheet), true,
   'written once the box is still, not once per scroll event');
is(/useEffect\(\(\) => \(\) => clearTimeout\(saving\.current\), \[\]\)/.test(dsSheet),
   true, 'and the pending write is dropped if the page goes first');
// On a reload the photo has no height yet, so the first attempt scrolls
// nothing. The target is held until it actually takes.
is(/onLoad=\{restore\}/.test(dsSheet), true,
   'the scroll is put back once the photo has loaded, not only on mount');
is(/pending\.current = null;/.test(dsSheet)
   && /Math\.abs\(box\.scrollLeft - want\.x\) <= 1/.test(dsSheet), true,
   'and only given up on once the box really moved there');
is(/if \(pending\.current\) return;/.test(dsSheet), true,
   'putting it back does not count as a scroll and overwrite the target');
// One ref holds both, so a scroll write cannot undo a zoom write.
is(/const view = useRef\(\{ \.\.\.AT_REST/.test(dsSheet), true,
   'zoom and scroll are written as one thing, not two that race');

// ---- NEED NEW PHOTO reaches the editor ----
// Raised on the Matrix layout and read in the editor, so somebody opening a
// style knows a new picture is wanted before they look at the old one.
console.log('\n-- need new photo --');
const npRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const npEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const npLoad = cut(npRepo, 'def load_style(', 'def save_style(');

is(/"needs_photo": bool\(s\["needs_photo"\]\)/.test(npLoad), true,
   'the style endpoint returns the flag');
// The hazard this avoids: save_style writes every FLAT column the payload
// carries, and the editor's form would send a blank for it on every save —
// clearing the flag whenever a style was edited for any other reason.
is(/"needs_photo"/.test(cut(npRepo, 'FLAT = [', '# client name -> column name')),
   false, 'and it is NOT in FLAT, so an editor save cannot clear it');
is(/setNeedsPhoto\(!!s\.needs_photo\)/.test(npEd), true, 'the editor reads it on load');
is(/setNeedsPhoto\(!!saved\.needs_photo\)/.test(npEd), true,
   'and again after a save, so a flag raised meanwhile shows up');
// Not in `form`: everything in form counts towards the unsaved-changes
// prompt, and a readout must not make a page look edited.
is(/needs_photo/.test(cut(npEd, 'function toForm(', 'export default function')),
   false, 'it is not part of the form, so it cannot look like unsaved work');
is(/className=\{`ed-shot\$\{wantsShot \? ' on' : ''\}`\}/.test(npEd), true,
   'the row is drawn, and it says which state it is in');
is(npEd.indexOf('ed-shot') > npEd.indexOf('<div className="style-photo">'),
   true, 'under the photo it is about, in the same frame');
is(/\.ed-shot\.on \{\n\s*background: var\(--chan-sy\)/.test(css), true,
   'in the same red the Matrix uses for it');

// ---- and raised per COLOUR, from the editor ----
// The flag follows the photo. The first colourway's picture IS the garment's
// (styles.photo_url), so its flag is styles.needs_photo; every other colour
// has its own. One flag per picture — two would be two answers to one
// question, and nobody could tell which the photographer read.
console.log('\n-- need new photo, per colour --');
const npRoute = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
const npApi = fs.readFileSync('frontend/src/api.js', 'utf8');
const npSave = cut(npRepo, 'def save_style(', 'def delete_style(');
const npFlag = cut(npEd, 'async function flagPhoto(', 'const [askedSyName');

is(/cw\.needs_photo,/.test(npLoad), true,
   'the style endpoint returns each colour\u2019s flag');
// THE bug this guards. save_style deletes and re-inserts every colourway
// row, so anything the editor does not send back is gone unless `kept`
// puts it there — a flag raised for the photographer would vanish the next
// time anyone corrected a typo on the style.
is(/SELECT ws_tag_color, mark, highlight, zone,[\s\S]{0,240}?needs_photo,/
   .test(npSave), true, 'a save reads the stored flag before the rewrite');
is(/SET mark = %s[\s\S]{0,200}?needs_photo = %s/.test(npSave), true,
   'and writes it back, so saving a style cannot clear it');
is(/"needs_photo"/.test(cut(npRepo, 'FLAT = [', '# client name -> column name')),
   false, 'still not in FLAT either, for the same reason');

// Tested for the KEY, not its truth: `false` is how the flag is cleared, and
// a check on the value would fall through and wipe the pen mark instead.
is(/if "needs_photo" in payload:/.test(npRoute), true,
   'clearing the flag is a request about the flag, not about the pen');
is(npRoute.indexOf('if "needs_photo" in payload:')
   < npRoute.indexOf('return repo.set_colorway_mark('), true,
   'and it is answered before the mark is');
is(/colorwayNeedsPhoto: \(styleId, color, needs_photo\)/.test(npApi), true,
   'the client has a call for it');

// The split, in the one place it is decided. `mainShot` is the same test the
// upload button makes about where a new picture goes, so the flag always
// lands on the row the photo would.
is(/const mainShot = !activeColor \|\| isMainColor;/.test(npEd), true,
   'the garment\u2019s own photo is the first colour, or no colour at all');
is(/api\.updateMatrix\(id, \{ needs_photo: on \? 'true' : 'false' \}\)/
   .test(npFlag), true, 'the first colour writes the style\u2019s flag');
is(/api\.colorwayNeedsPhoto\(id, colour, on\)/.test(npFlag), true,
   'and every other colour writes its own');
// A colour typed in this sitting has no row on the server yet, so there is
// nowhere to write to until the save creates it.
is(/Object\.prototype\.hasOwnProperty\.call\(shotWanted, activeColor\)/
   .test(npEd), true, 'a colour the server has never seen cannot be flagged');
is(/disabled=\{!mayEditPanel \|\| !canFlag \|\| flagging\}/.test(npEd), true,
   'and the button says so rather than failing when pressed');
// Written straight away, not on Save: it is a flag for somebody else, and
// one waiting on a Save is one nobody else can see.
is(/needs_photo/.test(cut(npEd, 'function toForm(', 'export default function')),
   false, 'it is not part of the form, so it cannot look like unsaved work');
// Moved before the request and put back if it fails — the button is the
// readout, and a press that looks like nothing happened gets pressed again.
is(/if \(mainShot\) setNeedsPhoto\(was\);/.test(npFlag), true,
   'a failed write puts the button back where it was');

// ---- and shown on the two availability sheets ----
// The flag is for the photographer, and the photographer reads SY-AV and
// 000-AV. One in the editor that nobody browsing can see is half a flag.
const npMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/cwagg\.shots AS colorway_needs_photo,/.test(npRepo), true,
   'the sheet rows carry which colours are flagged');
// Only the flagged ones, like the photos beside them: false is the state
// of all but a handful, and a key per colour would be most of the payload
// saying nothing.
is(/jsonb_object_agg\(cw\.ws_tag_color, cw\.needs_photo\)\s*\n\s*FILTER \(WHERE cw\.needs_photo\)/
   .test(npRepo), true, 'and only those, not a key per colour');
// The same split the editor makes. If the sheet read the colour's own flag
// for the first colour it would always be false — the editor writes the
// style's — and the garment's own photo could never be shown as wanted.
is(/const firstColour = c === r\.colorways\?\.\[0\];/.test(npMx), true,
   'the first colour is named once, for the photo and the flag alike');
is(/const wantsShot = firstColour\s*\n\s*\? !!r\.needs_photo\s*\n\s*: !!r\.colorway_needs_photo\?\.\[c\];/
   .test(npMx), true,
   'the first colour reads the style\u2019s flag, every other its own');
is(/\{!rep && wantsShot && \(/.test(npMx), true,
   'drawn on the two availability sheets and not on Placement; Shoot draws its own');
is(npMx.indexOf('sy-wanted') < npMx.indexOf('className="sy-badges"'), true,
   'above the yarn and weight badges in the markup');
// Head of the frame, not the foot — the foot is where those badges are,
// and on a cell that carries both they would cover each other.
is(/\.sy-wanted \{[^}]*top: 0;/.test(css), true,
   'and across the head of the photograph, not over them');
is(/\.sy-wanted \{[^}]*background: var\(--chan-sy\)/.test(css), true,
   'in the one red this flag has on all three screens');
is(/\.sy-wanted \{[^}]*pointer-events: none;/.test(css), true,
   'a label, not a dead spot in the middle of the click target');
is(/@media print \{\n\s*\.sy-wanted \{ -webkit-print-color-adjust: exact;/
   .test(css), true, 'and it survives the printer, which would otherwise '
   + 'leave the one urgent thing on the page as small grey text');

// ---- the SKU tail on a linked season ----
console.log('\n-- linked seasons show the style number --');
const skRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const skPanel = fs.readFileSync('frontend/src/sections/PastSeasons.jsx', 'utf8');
const skRel = cut(skRepo, 'def related_styles(', 'def link_styles(');

// sku_code is a real column and it is empty on all 1,467 styles, so reading
// it would print a dash against every row. The number people read off the
// sheet is the numeric tail of the style code: K59Y2IW092 ends in 092.
is(/lpad\(s\.style_number::text, 3, '0'\) AS sku_tail/.test(skRel), true,
   'the tail comes from style_number, padded to three');
is(/s\.sku_code/.test(skRel), false,
   'and not from sku_code, which is empty on every style');
// Padded in SQL, not in the client, so the style code and this panel cannot
// disagree about what the number is.
is(/lpad/.test(skPanel) || /padStart/.test(skPanel), false,
   'the client does no padding of its own');
is(/\{r\.sku_tail \|\| '\u2014'\}/.test(skPanel), true,
   'a style with no number shows a dash rather than an empty column');
is(/past-sku\$\{r\.sku_tail \? '' : ' none'\}/.test(skPanel), true,
   'and is drawn as absent rather than as a value');
is(/font-variant-numeric: tabular-nums/.test(cut(css, '.past-sku {', '.past-sku.none')),
   true, 'the numbers line up down the column');

// ---- unlinking one season, not the lot ----
// "Unlink this one" detached the style being EDITED, so from F27 the whole
// list emptied and it read as having unlinked everything. A row now has its
// own control, and the footer button says whose link it breaks.
console.log('\n-- unlinking --');
is(/const unlinkOne = async \(row\)/.test(skPanel), true,
   'a single linked season can be detached');
is(/api\.unlinkStyle\(row\.id\)/.test(skPanel), true,
   'by that row\u2019s id, not the one on screen');
// The route answers with the related list of the style it detached, which is
// not the style being looked at — filling the panel from that reply would
// show somebody else's links.
is(/await api\.unlinkStyle\(row\.id\);\s*\n\s*await reload\(\);/.test(skPanel), true,
   'and the panel is reloaded rather than filled from the reply');
is(/setRows\(await api\.unlinkStyle\(row\.id\)\)/.test(skPanel), false,
   'never from the reply, which belongs to the detached style');
is(/className="past-unlink"/.test(skPanel), true, 'the row carries the control');
// A button inside a button is not valid markup, and the row is a button.
is(/<div className="past-row-wrap"/.test(skPanel), true,
   'beside the row rather than inside it');
is(/Unlink this one/.test(skPanel), false,
   'the ambiguous label is gone');
is(/Unlink this style/.test(skPanel) && /const unlinkSelf/.test(skPanel), true,
   'and the footer one says it detaches the style being edited');

// ---- the blueprint: a yarn line belongs to a part ----
console.log('\n-- the blueprint --');
const bpRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const bpDraw = fs.readFileSync('frontend/src/sections/Blueprint.jsx', 'utf8');
const bpSec = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
const bpMig = fs.readFileSync(
  'backend/migrations/versions/0027_bom_component.py', 'utf8');

// Two lists of parts, one on the drawing and one the server will accept. A
// part with no shape could not be pointed at; a part the server does not
// know could not be saved.
const drawn = [...bpDraw.matchAll(/\{ id: '([a-z]+)'/g)].map((m) => m[1]);
const known = (bpRepo.match(/GARMENT_PARTS = \[([^\]]*)\]/) || [, ''])[1]
  .split(',').map((s) => s.trim().replace(/['"]/g, '')).filter(Boolean);
is(drawn.length > 0 && known.length > 0, true, 'both lists were found');
is(drawn.filter((d) => !known.includes(d)), [],
   'every part on the drawing is one the server will store');
is(known.filter((k) => !drawn.includes(k)), [],
   'and every part the server knows has a shape to point at');

// The geometry is the design panel's winner, generated so that adjacent
// parts share their seam curves TO THE DIGIT. These assertions hold the
// seams shut: if a hand edit changes one side of a shared curve, the count
// drops and this fails before a gap ships.
// Counted inside the SHAPES literal only, and exactly: the file's own
// comment quotes these coordinates, and a count over the whole file stayed
// at 2 while a real seam copy drifted — the comment was passing the test.
const bpShapes = cut(bpDraw, 'const SHAPES = {', 'const DECO');
is((bpShapes.match(/C 186 92 196 104 210 104/g) || []).length, 2,
   'the front collar band\u2019s outer edge IS the body\u2019s neck curve');
is((bpShapes.match(/46\.6 206\.9/g) || []).length, 2,
   'the cuff sits on the sleeve\u2019s own end, same corner in both');
is((bpShapes.match(/136 236/g) || []).length, 2,
   'and the hem band starts on the body\u2019s bottom edge');
// The rib texture must stay deaf to the pointer, or it eats part clicks.
is(/\.bp-rib \{[^}]*pointer-events: none/s.test(css), true,
   'the rib texture cannot steal a click from the part under it');
// The collar is two bands with the page between them. The old hole-punch
// needed a pointer-deaf shape over the neck; nothing may bring that back.
is(/bp-hole/.test(bpDraw), false,
   'no hole shape — the gap in the collar is just the page');
is(/neck: \[/.test(bpDraw)
   && (cut(bpDraw, 'neck: [', '};').match(/'M /g) || []).length === 2, true,
   'the collar is exactly two bands, back stand and front band');

is(/ADD COLUMN component text/.test(bpMig), true, 'a migration carries the part');
// NULL is "the whole garment", which is what all 8,465 imported lines mean.
// A default would claim a decision nobody made.
is(/DEFAULT/.test(bpMig), false, 'with no default, so an old line stays unplaced');
is(/cy\.ends, cy\.component/.test(bpRepo), true, 'it comes back with the line');
is(/ends, component\)\s*VALUES \(%s,%s,%s,%s,%s,%s\)/.test(bpRepo), true,
   'and is written with it');
is(/if part not in GARMENT_PARTS:/.test(bpRepo), true,
   'a part that is not on the drawing is refused');
// An imported style keeps where each yarn went, or the copy quietly loses
// the one thing the blueprint records.
is(/SELECT %s, slot, yarn_color_id, percent, ends, component/.test(bpRepo), true,
   'and an imported style carries it across');

// The two tabs are two readings of ONE list. Nothing is held twice.
is(/const rows = \(cw\?\.bom \|\| \[\]\)/.test(bpSec)
   && /\.filter\(\(\{ ln \}\) => ln\.component === part\)/.test(bpSec), true,
   'the blueprint filters the colourway\u2019s own lines');
is(/setLine\(cwIndex, j,/.test(bpSec), true,
   'and edits them in place, so both tabs show one truth');
is(/<select className="input bom-part"/.test(bpSec), true,
   'the BOM tab shows the part each line is for');
// Removing a colourway on one tab must not leave the other pointing at it.
is(/Math\.min\(which, Math\.max\(colorways\.length - 1, 0\)\)/.test(bpSec), true,
   'the chosen colourway is clamped, not trusted');

// ---- the nav band ----
// Every page's band lists the others, so a new page has to be added to five
// files. Design was added to the home tiles and missed here, which left it
// reachable only by going home first.
console.log('\n-- the nav band --');
const PAGE_ROUTE = {
  'Matrix.jsx': '/matrix', 'Browse.jsx': '/browse', 'Checklist.jsx': '/checklist',
  'Report.jsx': '/report', 'Design.jsx': '/design', 'StyleEditor.jsx': null,
  'ColorTable.jsx': '/colors',
  // The front door grew a band of its own on 1 Dec, when the season
  // panel became a line: the wordmark, the season, the search, the way
  // out. It links to no page — the cards under it are the links.
  'Home.jsx': '/',
  // 3 Dec 2026: the season's release plan, off the Indexes section.
  'ReleasePlan.jsx': '/release-plan',
  // Margins (4 Dec): the season's margins and the checks against Excel,
  // reached from its card on the front door like every other board.
  'Margins.jsx': '/margins',
  // Spec & Pola (4 Dec): one spec sheet per style, from its card too.
  'Spec.jsx': '/spec',
  // The playground (7 Dec): it was a panel above the Matrix sheets, open
  // or closed on every tab. It is a board of its own now, with a card in
  // the Matrices row like the rest of them.
  'PlaygroundBoard.jsx': '/playground',
  // Salesforce Sync (9 Dec): which styles go to the shop. The screen
  // before the connection — see the page itself.
  'SalesforceSync.jsx': '/salesforce',
  // The IM Sheet (12 Dec): the season laid out the way its IM MASTER
  // workbook is, from its card in Misc. like every other board.
  'ImSheet.jsx': '/im-sheet',
  // Parameter (14 Dec): the constants a season is costed with.
  'Parameter.jsx': '/parameters',
  // Base Bodies (23 Dec): every style grouped by the body it is cut on.
  'BaseBodies.jsx': '/base-bodies',
  // ProtoTap (24 Dec): the prototypes, and the form one is entered on.
  'ProtoTap.jsx': '/prototap',
  // Photo Station (22 Dec): its installers, from its card under HD Automations.
  'PhotoStation.jsx': '/photo-station',
  // And the question it asks here to connect a computer (2 Jan 2027).
  'PhotoStationConnect.jsx': '/photo-station/connect',
  // An address with nothing at it (28 Dec): no route of its own to point at.
  'NoSuchPage.jsx': null,
  // Master Data (31 Dec): the MASTER DATA PLANNING sheet, in two views.
  'MasterData.jsx': '/master-data',
  // The graph Claude finds its way with (31 Dec), reached from the chat.
  'Graph.jsx': '/graph',
  // The places kept for matrices not built yet (28 Dec): two routes, one page.
  'ComingSoon.jsx': null,
};
const banded = fs.readdirSync('frontend/src/pages')
  .filter((f) => fs.readFileSync(`frontend/src/pages/${f}`, 'utf8')
                   .includes('className="band-row"'));
is(banded.filter((f) => !(f in PAGE_ROUTE)), [],
   'every page with a band is one this test knows about');
// Four bands were emptied once the front door became the way between
// boards; what each has LEFT is listed here, so emptying one by accident
// still fails. The hidden links are still in the file as comments, which
// read as links to a regex, so the comments come out first.
const BARE_BAND = {
  'Matrix.jsx': [], 'Browse.jsx': [], 'Report.jsx': [], 'Home.jsx': [],
  'ReleasePlan.jsx': [],
  // Its way to the sheet is "Show in Matrix", which carries the style and
  // asks which matrix. A band link beside it was a second door to the same
  // room that arrived with nothing selected.
  'StyleEditor.jsx': [],
  // Its band holds its own two tabs (Margins | Data checks), not links.
  'Margins.jsx': [],
  'PhotoStation.jsx': [],
  'PhotoStationConnect.jsx': [],
  // Its band names the sheet open in it; the way back is the wordmark.
  'Spec.jsx': [],
  // Same: the board's own head names it, and the wordmark goes back.
  'PlaygroundBoard.jsx': [],
  // Same again: the page says what it is and the wordmark goes back.
  'SalesforceSync.jsx': [],
  // And again: its band names the sheet, and the wordmark goes back.
  'ImSheet.jsx': [],
  'Parameter.jsx': [],
  'BaseBodies.jsx': [],
  'ProtoTap.jsx': [],
  // One way on, and it is the button on the page.
  'NoSuchPage.jsx': [],
  'MasterData.jsx': [],
  'Graph.jsx': [],
  'ComingSoon.jsx': [],
};
for (const [page, own] of Object.entries(PAGE_ROUTE)) {
  const src = fs.readFileSync(`frontend/src/pages/${page}`, 'utf8');
  const band = cut(src, '<div className="band-row">', '</header>')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  const links = [...band.matchAll(/to="(\/[a-z]*)"\s+className="band-link"/g)]
    .map((m) => m[1]);
  if (page in BARE_BAND) {
    is(links, BARE_BAND[page], `${page} keeps only the band links it should`);
    continue;
  }
  // Its own page is not a link on it, and everything else is. /new is
  // not on the list at all: a style is added from inside the sheet it
  // will sit in (AddStyle, on the Matrix Master grid), where the season
  // and the collection are already decided. The route still opens.
  // No /matrix: it came off every band on 7 Dec 2026. The Matrix is
  // reached from Home, or from a style's own "Show in Matrix", which
  // arrives at the right season, collection and style.
  const want = ['/browse', '/colors', '/design', '/checklist', '/report']
    .filter((r) => r !== own);
  is(want.filter((r) => !links.includes(r)), [],
     `${page} links to every other page`);
  is(links.includes('/new'), false, `${page} has no Add new in its band`);
  // Design goes last wherever it appears — asked for, and the bands are
  // edited one file at a time, so the order drifts without a check.
  is(links.includes('/design') ? links[links.length - 1] : '/design', '/design',
     `${page} puts Design at the end`);
  is(own && links.includes(own) ? own : null, null,
     `${page} does not link to itself`);
}


// ---- the load: compression, caching, photo size ----
// Measured before any of this: the season Matrix was 455KB raw (26KB
// gzipped), photos were served at original size (698KB into a 160px slot),
// and none of the three photo grids lazy-loaded.
console.log('\n-- the load --');
const pfMain = fs.readFileSync('backend/app/main.py', 'utf8');
const pfNginx = fs.readFileSync('frontend/nginx.conf', 'utf8');
const pfUp = fs.readFileSync('backend/app/routers/uploads.py', 'utf8');
const pfReq = fs.readFileSync('backend/requirements.txt', 'utf8');

is(/GZipMiddleware, minimum_size=1024, compresslevel=6/.test(pfMain), true,
   'the API compresses its JSON, at the measured sweet spot');
is(/gzip on;/.test(pfNginx) && /application\/json/.test(pfNginx), true,
   'and nginx compresses what it serves itself');
// Photos never change under a URL — every upload gets a fresh token — so
// a photo FILE may be kept for ever. A redirect to the bucket may not: its
// signed link is good for an hour. nginx stamped both "immutable, a year"
// (add_header applies to a 307 too), the browser kept the redirect, and an
// hour on every photo already seen was an expired link it never re-asked
// about — "why the image is blank like this" (12 Dec 2026). So the backend
// alone says how long, since only it knows which of the two it is sending.
const pfLive = pfNginx.replace(/^\s*#.*$/gm, '');
const pfUploads = (pfLive.match(/location \/uploads\/ \{[^}]*\}/s) || [''])[0];
is(/proxy_pass http:\/\/backend:8080;/.test(pfUploads), true,
   'nginx hands /uploads/ to the backend');
is(/add_header|expires/.test(pfUploads), false,
   'and adds no cache header of its own there, which would land on the redirects too');
is(/_photo_cache/.test(pfMain) && /max-age=31536000/.test(pfMain), true,
   'the backend lets the browser keep a photo file for ever');
is(/startswith\("\/uploads\/"\) and response\.status_code == 200/.test(pfMain), true,
   'a file only, never a redirect');
is(/RedirectResponse\(photos\.link\(name\), status_code=307,\s*headers=\{"Cache-Control": "no-store"\}\)/.test(pfMain), true,
   'and the redirect to a signed link says not to keep it');

// Three grids draw hundreds of photos; none may load eagerly.
for (const f of ['frontend/src/sections/SheetCard.jsx',
                 'frontend/src/sections/PriceCard.jsx',
                 'frontend/src/pages/Design.jsx']) {
  const src = fs.readFileSync(f, 'utf8');
  // SheetCard's is `photo` since 23 Dec 2026: the B half of a split card
  // shows its reps' colour's own photo.
  const imgs = src.match(/<img [^>]*src=\{(?:s\.image_path|photo)\}[^>]*>/gs) || [];
  is(imgs.length > 0 && imgs.every((i) => /loading="lazy"/.test(i)), true,
     `${f.split('/').pop()} lazy-loads its photos`);
}

// Uploads are shrunk on the way in, with the three behaviours that matter:
// The exact constant, bounded: /1200/ alone passed happily with the resize
// neutered to 120000.
is(/DISPLAY_PX = 1200\n/.test(pfUp) && /thumbnail\(\(DISPLAY_PX, DISPLAY_PX\)/.test(pfUp),
   true, 'a phone photo is resized to the display size');
// Passthrough is decided BEFORE exif_transpose: it returns a copy whose
// .format is None, and testing after re-encoded every small JPEG for
// nothing — that exact bug shipped for ten minutes.
is(pfUp.indexOf('small_jpeg') < pfUp.indexOf('ImageOps.exif_transpose'), true,
   'a small upright JPEG passes through before any transpose copy');
is(/getexif\(\)\.get\(274, 1\)/.test(pfUp), true,
   'and only an upright one — a sideways phone shot still gets rotated');
is(/raise ValueError\("That file is not a readable image"\)/.test(pfUp), true,
   'garbage with an image content-type is refused, not a 500');
is(/^pillow==/m.test(pfReq), true, 'Pillow is pinned in the image');


// ---- the editor fits its window ----
// At 1250px the form column overflowed 99px under the Select Section card,
// 177px at 1100 (measured with a headless-Chrome harness on the real
// stylesheet). Grid tracks refuse to shrink below their content unless told.
console.log('\n-- the editor fits --');
is(/\.style-panel \{ display: grid; grid-template-columns: 323px minmax\(0, 1fr\)/.test(css),
   true, 'the form column is allowed to shrink below its content');
// 323 is 300 of code row plus the rule between the columns and its 22px
// of air. Narrower and the SKU captions start losing letters.
// Named, not "whatever is first in the card": the fold button is first
// now, and a rule written for the first child followed it there — taking
// the dividing border off the picture column with it, 9 Dec.
is(/\.style-ident \{\n\s*border-right: 1px solid var\(--border\); padding-right: 22px;/
   .test(css), true, 'the picture column is ruled off from the form');
is(/\.editor-grid > \* \{ min-width: 0; \}/.test(css), true,
   'and so are the editor\u2019s two cards');
// The pair became one row on 8 Dec: finishing joined the warehouse
// boxes instead of sitting in a grid under them. Same danger, new
// element — a select that will not shrink pushes the column open.
is(/\.chan-finish \{[^}]*min-width: 0;/.test(css), true,
   'the finishing control shrinks instead of spilling');
is(/\.chan-finish select\.input \{ min-width: 0; \}/.test(css), true,
   'and so does the select inside it');
is(/\.chan-row/.test(css), false, 'with the old two-column grid gone');
is(/@media \(max-width: 1200px\) \{ \.editor-grid \{ grid-template-columns: 1fr; \} \}/.test(css),
   true, 'one column below 1200 — the 1020-1200 band was the broken zone');
// The SKU row wraps whenever it is tight, not only under one breakpoint.
// Not cut(): that helper finds `to` from the top of the file, and `}`
// matches long before .sku-parts does.
const skuAt = css.indexOf('.sku-parts {');
const skuRule = css.slice(skuAt, css.indexOf('}', skuAt));
is(/flex-wrap: wrap;/.test(skuRule), true,
   'the six SKU segments wrap at any width rather than running out of the card');

// The Pricing Matrix once redefined the editor's .price-row and .price-input
// and quietly restyled the editor's whole Pricing section. The sheet's
// classes are namespaced pmx-; neither family may define the other's names
// twice.
// Exact counts, pinned to what the editor legitimately owns today: one
// .price-row rule and four .price-input rules (base, two descendants, one
// modifier). A fifth means somebody reused the editor's names again.
for (const [name, owns] of [['price-row', 1], ['price-input', 4], ['price-grid', 0]]) {
  const defs = (css.match(new RegExp(`^\\.${name}[ .:,{]`, 'gm')) || []).length;
  is(defs, owns, `.${name}: exactly the editor's ${owns} rule(s), none from the sheet`);
}
is(/\.pmx-row \{/.test(css) && /pmx-grid/.test(
     fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8')), true,
   'the pricing sheet uses its own pmx- names end to end');


// ---- the audit round: query shape, races, render storms ----
// 22 findings survived a 53-agent adversarial audit; these pin the fixes.
console.log('\n-- the audit round --');
const auRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const auMeta = fs.readFileSync('backend/app/routers/meta.py', 'utf8');
const auStylesR = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const auChkR = fs.readFileSync('backend/app/routers/checklist.py', 'utf8');
const auMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const auEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const auDs = fs.readFileSync('frontend/src/pages/Design.jsx', 'utf8');
const auPast = fs.readFileSync('frontend/src/sections/PastSeasons.jsx', 'utf8');
const auCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const auChk = fs.readFileSync('frontend/src/pages/Checklist.jsx', 'utf8');

// /api/meta: one scan of styles for all the distinct lists, not 27.
is(/def distinct_lists\(cols\):/.test(auRepo)
   && /return \{c: \(row\[c\] or \[\]\) for c in cols\}/.test(auRepo), true,
   'meta reads every distinct list in one scan, and an empty column stays []');
is(/def distinct\(c\):/.test(auRepo), false, 'the per-column scan helper is gone');
// The CONDITIONAL, not the strings: a dead `if False:` kept every string
// this test used to look for while never sending a 304.
is(/if request\.headers\.get\("if-none-match"\) == etag:\s*\n\s*return Response\(status_code=304/
   .test(auMeta) && /"Cache-Control": "no-cache"/.test(auMeta), true,
   'and the route answers a matching If-None-Match with an empty 304');

// matrix_rows: the dead fields are gone and the probes are consolidated.
const auRows = cut(auRepo, 'def matrix_rows(', 'def _sales_index(');
is(['next_sells_sy', 'next_sells_000', 'seasons_run', 'past_sy_mark', 'past_000_mark']
   .filter((k) => auRows.includes(k)), [],
   'the five fields nothing reads are no longer computed or shipped');
is(/LEFT JOIN LATERAL \(\s*SELECT o\.sell_sy, o\.sell_000/.test(auRows), true,
   'the previous-season pair is one lateral probe, not two scalar subqueries');
is(/prev\.sell_sy  AS prev_sells_sy/.test(auRows)
   && /prev\.sell_000 AS prev_sells_000/.test(auRows), true,
   'under the same output names the card reads');
is(/\(se\.season_number \+ 2\) IN \(/.test(auRows), true,
   'next_season_loaded is one hashed subplan, not a per-row EXISTS');
is(/cwagg\.marks AS colorway_marks/.test(auRows)
   && /FILTER \(WHERE cw\.mark IS NOT NULL\)/.test(auRows), true,
   'pen, band and background come from one scan of the colourways');

// load_style: the BOM arrives in one query however many colourways.
is(/WHERE cy\.colorway_id = ANY\(%s\)/.test(auRepo)
   && /ORDER BY cy\.colorway_id, cy\.slot/.test(auRepo), true,
   'load_style fetches every colourway\u2019s lines in one round trip');
is(/def style_exists\(style_id: int\) -> bool:/.test(auRepo)
   && /repo\.style_exists\(style_id\)/.test(auStylesR), true,
   'costing 404s via one indexed probe, not a full editor payload');

// checklist: a tick refetches one row, and the route offers it.
is(/api\.checklist\(\{ style_id: row\.id \}\)/.test(auChk), true,
   'a tick asks the server for its own row only');
is(/style_id: int \| None = Query\(None\)/.test(auChkR)
   && /AND s\.id = %s/.test(auRepo), true,
   'and the endpoint filters to it server-side');

// races: a stale response must be a no-op, never a repaint.
is(/const loadSeq = useRef\(0\)/.test(auMx)
   && /if \(seq === loadSeq\.current\) setRows\(r\)/.test(auMx), true,
   'a slow season response cannot paint over the one on screen');
// Pinned to the ECHO site: the catch-path revert carries the same guard
// text, so a loose match passed with the echo guard deleted.
is(/const saveSeq = useRef\(new Map\(\)\)/.test(auMx)
   && /&& saveSeq\.current\.get\(row\.id\) === seq\) patch\(saved\)/.test(auMx), true,
   'an earlier save\u2019s echo cannot overwrite a later save on the same row');
is(/catch\(\(\) => \{\}\)/.test(auMx), false,
   'no error on the Matrix is swallowed into a silent dead end');
// The guard INSIDE then(), not the flag's declaration: deleting the one
// line that checks it left the declaration — and this test — intact.
is(/api\.getStyle\(id\)\s*\n\s*\.then\(\(s\) => \{\s*\n\s*if \(!live\) return;/.test(auEd),
   true, 'the editor ignores a superseded style load instead of hydrating it');
is(/const loadSeq = useRef\(0\)/.test(auDs) && /setLoadFailed\(true\)/.test(auDs), true,
   'the design page versions its loads and says when one failed');
is(/let live = true;[\s\S]{0,300}?api\.listStyles/.test(auPast), true,
   'the link search drops a response that arrives after the query changed');

// render storms: stable identities end to end.
is(/export default memo\(SheetCard\)/.test(auCard)
   && /isDragging = false/.test(auCard) && !/<datalist/.test(auCard), true,
   'SheetCard is memoised, takes live drag flags as primitives, owns no datalist');
is(/const proxyRef = useRef\(null\)/.test(auMx)
   && /onEdit: \(\.\.\.a\) => h\.current\.save\(\.\.\.a\)/.test(auMx), true,
   'the cards get identity-stable proxies that call the CURRENT handlers');
is(/live\.current = \{\s*save, markColour/.test(auMx), true,
   'whose targets are refreshed every render, so no closure can go stale');
// Each cached handler's own guard, because `live.current.dragging` also
// appears at the drop site and one occurrence kept a loose test green.
is(/const dragCache = useRef\(new Map\(\)\)/.test(auMx)
   && /onDragOver: \(e\) => \{\s*\n\s*if \(!live\.current\.dragging\) return;/.test(auMx)
   && /if \(live\.current\.over === id\) setOver\(null\)/.test(auMx), true,
   'drag handlers are cached per row and read the live drag state');
is(/const cardOptions = useMemo\(/.test(auMx)
   && (auMx.match(/<datalist key=\{name\}/g) || []).length === 1, true,
   'one datalist set at page level, built only when a list changes');
is(/const AttrRow = memo\(/.test(auMx)
   && /confirming=\{confirmDelete === r\.id\}/.test(auMx), true,
   'the attribute grid\u2019s rows are memoised with primitive props');
is(/const Sheet = memo\(DesignSheet\)/.test(auDs)
   && /<Sheet key=\{s\.id\}/.test(auDs)
   && /useCallback\(\(style, marks, track = true\) => \{/.test(auDs), true,
   'design sheets are memoised behind a stable save handler');
is(/export default memo\(PriceCard\)/.test(
     fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8')), true,
   'and so are the pricing cards');


// ---- the app ships per page ----
// ---- the color table ----
// The swatch board: name parsing and qty formatting are pure and shown on
// every swatch, and the server-side rules each stopped a real wrong write.
// A band rule's test must come out boolean: `colours.length && ...` is the
// number 0 for an empty band, and React prints {0} as a literal zero — one
// stray 0 under every colour list on the review sheet, spotted by the team.
is(/const showRule = Boolean\(/.test(card), true,
   'the band rule renders a rule or nothing, never a stray 0');

console.log('\n-- the color table --');
const ctSrc = fs.readFileSync('frontend/src/pages/ColorTable.jsx', 'utf8');
const { splitColorName, fmtQty, pairQty } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(ctSrc, 'export const splitColorName', 'const SWATCH_FALLBACK')));

is(splitColorName('YST ARTIC FOX - 507'), { label: 'YST ARTIC FOX', code: '507' },
   'a name splits into label and code at the dash');
is(splitColorName('YCA BLACK B - 1708 B'), { label: 'YCA BLACK B', code: '1708 B' },
   'a two-token code ("1708 B") stays whole');
is(splitColorName('BJ SANDSTONE'), { label: 'BJ SANDSTONE', code: '' },
   'a name with no code is all label, not a crash');
is(splitColorName(null), { label: '', code: '' }, 'and so is no name at all');
// One decimal, everywhere kilos are printed: the workbook carries three
// because its formulas do, but a chip is read at a glance across a desk.
is([fmtQty(null), fmtQty(0), fmtQty(3.9), fmtQty('2.50'), fmtQty(15.163),
    fmtQty(-23.659)],
   ['—', '0.0', '3.9', '2.5', '15.2', '-23.7'],
   'qty: one decimal, unknown is a dash, zero is a real answer');
is(pairQty(16.601, 15.163), '16.6/15.2',
   'and a chip pair rounds both halves the same way');
// One rule in one place: CSAT is handed the board's formatter rather than
// carrying a second copy of it.
is(/fmt\(c\.qty_with_proj\)/.test(fs.readFileSync('frontend/src/sections/CsatBoard.jsx', 'utf8'))
   && /<CsatBoard colors=\{allColors\} fmt=\{fmtQty\}/.test(ctSrc), true,
   'CSAT prints kilos with the same formatter, not its own');

const ctRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
// The board shows only real yarns: a name must OPEN with a material prefix.
// A whitelist, not a trim blacklist — the import also swept in annotations
// ("HOLD RELEASE") and haberdashery ("ELASTIC90 BLACK") that no blacklist
// would finish enumerating. The seven materials are the team's own list.
is(/_YARN_MATERIALS = \("YY", "YST", "YCA", "YAC", "YTX", "YP", "BJ"\)/.test(ctRepo)
   && /def color_table[\s\S]*?if not _is_yarn\(name\):\n\s*continue/.test(ctRepo),
   true, 'the board shows material-prefixed yarns and nothing else');
// The writable surface is exactly the two facts a PERSON owns. It was six
// until 0031 moved the kilos into yarn_stock_lines: a figure PPIC states
// and a figure someone typed must not share a column, or an import wipes
// the typing (which is what used to happen).
is(/_COLOR_FIELDS = \("palette_id", "hex"\)/.test(ctRepo), true,
   'the Color Table can write only its two facts');
is(/_COLOR_FIELDS = \([^)]*qty_/.test(ctRepo), false,
   'and the kilos are not among them — they belong to the file that states them');
// Idempotent create: the second person to type "Open Color" gets the group.
is(/ON CONFLICT \(name\) DO UPDATE SET name = EXCLUDED\.name/.test(ctRepo), true,
   'making a palette twice is one palette');
// StrictMode mounts twice in dev: the live flag must be re-armed in the
// effect body or the second mount drops every fetch for ever. That exact
// bug showed an eternal "Loading the board…" before it was caught.
is(ctSrc.indexOf('live.current = true;') > 0
   && ctSrc.indexOf('live.current = true;') < ctSrc.indexOf('live.current = false;'),
   true, 'the live flag is re-armed inside the effect, StrictMode-proof');
// The palette dropdown is a dropdown: a click anywhere else closes it.
is(/document\.addEventListener\('pointerdown', away\)/.test(ctSrc), true,
   'the palette panel closes on a click outside it');
// Dragging a swatch onto another section re-palettes it; the panel's
// select stays as the touch-and-keyboard way to do the same thing.
is(/draggable/.test(ctSrc) && /onDrop=/.test(ctSrc)
   && /updateYarnColor\(id, \{ palette_id: sec\.id \}\)/.test(ctSrc), true,
   'a swatch dragged onto a section moves into that palette');
// The pipeline feeds the chips from the workbook's full-season pair — the
// numbers the team's own AV template quotes. Swapping in the 3-month
// columns (or the columns drifting) must be a decision, not an accident.
// The headers are found by regex in the extractor; the mapping onto the
// board's four columns is made once, in the loader's INSERT.
const yext = fs.readFileSync('backend/scripts/extract_yarn_analysis.py', 'utf8');
const yload = fs.readFileSync('backend/scripts/load_yarn_stock.py', 'utf8');
is(/"av_full": \[r"\^AV FULL SEASON \\\(NO PROJECTION\\\)\$"\]/.test(yext)
   && /"av_full_proj": \[r"\^AV FULL SEASON WITH PROJECTION\$"\]/.test(yext)
   && /qty_without_proj, qty_with_proj, qty_without_proj_3m, qty_with_proj_3m/.test(yload)
   && /l\["ya"\]\.get\("av_full"\), l\["ya"\]\.get\("av_full_proj"\)/.test(yload), true,
   'yarn stock maps the full-season AV pair onto the two chips');
// The split (0030): material and colour are rows, the name is a label.
// The BOM kept pointing at yarn_colors — that is the load-bearing choice.
const ysplit = fs.readFileSync('backend/migrations/versions/0030_yarn_split.py', 'utf8');
is(/CREATE TABLE yarn_materials/.test(ysplit)
   && /CREATE TABLE colors/.test(ysplit)
   && /MATERIALS = \["YY", "YST", "YCA", "YAC", "YTX", "YP", "BJ"\]/.test(ysplit)
   && !/ALTER TABLE colorway_yarns/.test(ysplit), true,
   'the yarn split adds registries and never touches the BOM');

// The duplicate merges are a literal mapping — the file is the record of
// the repoint — and the one answered human call is pinned: BLACK B 1708
// and 1708 B are DIFFERENT yarns, so that pair must never appear in it.
const ymerge = fs.readFileSync('backend/scripts/merge_yarn_duplicates.py', 'utf8');
is(/\("YCA BLACK B - 1708 B", "YCA BLACK B -1708 B"\)/.test(ymerge)
   && /\("BJ ALMOND BUTTER - 735", "BJ ALMOND BUTTER"\)/.test(ymerge), true,
   'the spacing and spelling merges are recorded literally');
is(/\("YCA BLACK B - 1708 B", "YCA BLACK B - 1708"\)/.test(ymerge)
   || /\("YCA BLACK B - 1708", "YCA BLACK B - 1708 B"\)/.test(ymerge), false,
   'confirmed-different yarns are never merged (answered 24 Nov 2026)');

// The physical board writes each bar as a pair — AV 3 MONTHS / AV FULL
// SEASON — so the pipeline carries four columns and the chip shows both.
is(/"av_3m_proj": \[r"\^AV 3 MONTHS WITH PROJECTION\$"\]/.test(yext)
   && /l\["ya"\]\.get\("av_3m"\), l\["ya"\]\.get\("av_3m_proj"\)/.test(yload), true,
   'and the 3-month half of each pair rides along');
is([pairQty(null, null), pairQty(3.9, 3.9), pairQty(null, 5)],
   ['—', '3.9/3.9', '—/5.0'],
   'a chip pair reads 3mo/season, or one dash when nobody has said');
// Chips and the name label are flex rows, not absolute corners: the wide
// pairs were painting straight over the name box. (Read here: ctCss is
// declared further down, after this importer block.)
is(/\.ct-swatch \{[^}]*flex-direction: column/s
     .test(fs.readFileSync('frontend/src/styles.css', 'utf8')), true,
   'a swatch stacks chips over name — nothing overlays the numbers');

const ctCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
is(/\.ct-head \{[^}]*position: sticky/s.test(ctCss), true,
   'the board header (and its Palette control) rides along as you scroll');

console.log('\n-- the yarn pipeline (0031) --');
const ynames = fs.readFileSync('backend/app/yarn_names.py', 'utf8');
const y31 = fs.readFileSync('backend/migrations/versions/0031_yarn_pipeline.py', 'utf8');
const ystage = fs.readFileSync('backend/scripts/stage_import.py', 'utf8');

// One vocabulary, two uses: the parse and the board filter must name the
// same seven yarn bases or a yarn resolves and then fails to appear.
const sevens = (src, re) => (src.match(re) || [])[0];
is(sevens(ynames, /YARN_PREFIXES = \("YY", "YST", "YCA", "YAC", "YTX", "YP", "BJ"\)/)
   && sevens(ctRepo, /_YARN_MATERIALS = \("YY", "YST", "YCA", "YAC", "YTX", "YP", "BJ"\)/)
   ? true : false, true,
   'the resolver and the board name the same seven yarn bases');
// A code must look like a code. The four qty figures of a row whose code
// reads "ELASTIC" were never yarn kilos; that row is a question instead.
is(/CODE = r"\[0-9\]\+\(\?: \?\[A-Z\]\)\?"/.test(ynames), true,
   'a supplier code is digits with at most one letter');
// Order matters: a person's confirmed alias beats every rule below it, and
// the written text beats the parse (our identity is still the whole label).
is(ynames.indexOf('FROM yarn_aliases') < ynames.indexOf('FROM yarn_colors WHERE')
   || ynames.indexOf('FROM yarn_aliases') < ynames.indexOf('SELECT id FROM yarn_colors'),
   true, 'a confirmed alias is tried before anything is parsed');
// Code + name, never code alone: that is the rule that stops one yarn
// becoming two (PPIC's 087 is BLUE BIRD, ours is CORNISH BLUE).
is(/return cid, "code_and_name"/.test(ynames)
   && /return None, "code_name_conflict"/.test(ynames), true,
   'a code under another colour name is refused, not guessed');
// No loader may invent a yarn. The workbook is PPIC's whole catalogue;
// our table is what the BOM has used, and the gap is a question.
is(/INSERT INTO yarn_colors/.test(yload) || /INSERT INTO yarn_colors/.test(yext),
   false, 'the pipeline never creates a yarn');
// 820 of 1210 rows are colours we have never knitted with. A row becomes a
// question when it holds kilos — except a code-name conflict, which is
// about identity and asks with zero stock.
is(/def carries_figures/.test(yload)
   && /ALWAYS_ASK = \{"code_name_conflict"\}/.test(yload)
   && /reason in ALWAYS_ASK or carries_figures\(ya\)/.test(yload), true,
   'only a row with kilos is a question — a conflict always is');
// The list ends at the pivot's Grand Total; below it is scratch (YCA keeps
// a loose "YCA RAW WHITE Total" down there).
is(/if label\.startswith\("GRAND"\):\n\s*return/.test(yext), true,
   'the yarn list ends at Grand Total');
// PPIC starts next month's file by copying this one and adding an empty ON
// HAND column, so "newest by name" is not "newest with figures".
is(/READY_SHARE = 0\.5/.test(yext)
   && /NOT_OFFICIAL = re\.compile\(r"COPY\|TEST\|TEMPLATE\|BACK \?UP\|BEFORE\|FREEZE/.test(yext),
   true, 'the newest file with its stock filled in is the one read');
// Staging never moves the board: readers take the newest LOADED batch.
is(/INSERT INTO import_batches[\s\S]*?'staged'/.test(ystage)
   && !/SET status = 'loaded'/.test(ystage)
   && /SET status = 'loaded', loaded_at = now\(\)/.test(yload)
   && /WHERE source_code = p_source AND status = 'loaded'/.test(y31)
   && /WHERE l\.batch_id = latest_import_batch\('yarn_analysis'\)/.test(y31), true,
   'a staged batch changes nothing until it is loaded');
// The qty columns are gone from yarn_colors, and the figures already on the
// board were moved into a batch rather than dropped.
is(/ALTER TABLE yarn_colors "\n\s*\+ ", "\.join\(f"DROP COLUMN \{c\}" for c in QTY\)/.test(y31)
   && /migrated from yarn_colors/.test(y31), true,
   'the kilos left yarn_colors, and the board kept its numbers');
// Answering a question teaches the resolver. Without the alias write the
// queue is a list that fills up again on every import.
is(/INSERT INTO yarn_aliases \(alias_text, source_code, yarn_color_id,/.test(ctRepo)
   && /UPDATE review_items SET status = 'confirmed'/.test(ctRepo), true,
   'confirming a question writes the alias that answers it next time');
// The page says which file it is showing, and shows the figures as text.
is(/table\?\.source\?\.file/.test(ctSrc) && /stock \{fmtDay\(table\.source\.stock_on\)\}/.test(ctSrc),
   true, 'the board names the file its kilos come from');
is(/qty_with_proj: num\(form\.qty_with_proj\)/.test(ctSrc), false,
   'and no longer offers the kilos as inputs');

console.log('\n-- the decisions layer (0032) --');
const y32 = fs.readFileSync('backend/migrations/versions/0032_color_decisions.py', 'utf8');
const csatSrc = fs.readFileSync('frontend/src/sections/CsatBoard.jsx', 'utf8');
const { palKey, o4Key, yarnGroup, round2 } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(ctSrc, 'export const O4_SECTIONS', 'const SWATCH_FALLBACK')
    + '\nexport const round2 = (v) => Math.round(Number(v) * 100) / 100;'));

// A sub stays inside the yarn type. YST and YY are one yarn in two counts,
// YP and YTX likewise; acrylic standing in for cotton is not a colour
// decision. The screen must offer exactly what the server would accept.
is([yarnGroup('YST BLACK - 1'), yarnGroup('YY BLACK - 1'), yarnGroup('YCA BLACK - 1'),
    yarnGroup('YP X - 1'), yarnGroup('YTX - 031'), yarnGroup('STAMP SILVER')],
   ['yst', 'yst', 'yca', 'yp', 'yp', '?'],
   'the yarn groups: YST=YY, YP=YTX, and a trim is in none of them');
is(/_YARN_GROUP = \{"YST": "yst", "YY": "yst", "YCA": "yca", "YAC": "yac",\n\s*"YP": "yp", "YTX": "yp", "BJ": "bj"\}/.test(ctRepo), true,
   'and the server groups them the same way');
is(/def _same_group[\s\S]*?raise ValueError\(f"Different yarn type/.test(ctRepo), true,
   'a cross-type sub is refused by the server, not just hidden by the page');

// Suggestions are not stock: the BOM is written by the style editor and by
// nothing in the decisions layer. Checked on the section of repo.py that
// holds it, not the whole file — the editor's two INSERTs are legitimate.
const decisions = ctRepo.slice(
  ctRepo.indexOf('# ---------------------------------------------------------------- changes'),
  ctRepo.indexOf('# What the Color Table may write on a colour'));
is(decisions.length > 2000, true, 'the decisions section of repo.py is found');
is(/(INSERT INTO|UPDATE|DELETE FROM)\s+colorway_yarns/.test(decisions)
   || /colorway_yarns/.test(y32), false,
   'proposing a swap never touches the BOM');
// Nothing is deleted: a change that is closed keeps its row and its reason.
is(/status IN \('open', 'replaced', 'withdrawn'\)/.test(y32)
   && !/DELETE FROM yarn_subs|DELETE FROM yarn_proposals/.test(ctRepo), true,
   'closed changes are kept, never deleted');
// One open change per pair and per colourway+yarn, enforced by the database
// rather than by whoever writes the next endpoint.
is(/CREATE UNIQUE INDEX yarn_subs_one_open[\s\S]*?WHERE status = 'open'/.test(y32)
   && /CREATE UNIQUE INDEX yarn_proposals_one_open[\s\S]*?WHERE status = 'open'/.test(y32),
   true, 'one open sub per pair, one open proposal per colourway and yarn');
// Dropping a swatch back where it came from withdraws the proposal — the
// ERP's gesture, in a form that also works from a select.
is(/if to_id == from_id:[\s\S]{0,400}status = 'withdrawn'/.test(ctRepo), true,
   'proposing the original yarn back withdraws the proposal');
// The sign convention IS the feature: the short colour gains the kilos and
// the colour standing in gives them up. Flip it and every figure lies.
is(/delta\[s\["short_id"\]\] = delta\.get\(s\["short_id"\], 0\) \+ s\["kg"\]/.test(ctRepo)
   && /delta\[s\["sub_id"\]\] = delta\.get\(s\["sub_id"\], 0\) - s\["kg"\]/.test(ctRepo), true,
   'a sub adds kilos to the short colour and takes them off the stand-in');
is(/w\.writerow\(\["DATE", "STATUS", "SEASON", "STYLE", "COLOURWAY", "SLOT",/.test(ctRepo)
   && /"AV FROM NOW",/.test(ctRepo), true,
   'the CSV carries both colours AV before and after');

// The board can be read three ways; only the team's own palettes are a drop
// target, because O4 and the season palette are PPIC's words, not ours.
is([o4Key('OVERSTOCK'), o4Key('OBSOLETE BELOW 1 KG'), o4Key('OPEN COLOR'), o4Key(null)],
   ['over', 'obsolete', 'open', 'active'],
   'O4 sections come from the status the file states');
is([palKey('CORE PERMANENT GD EMBRO ONLY'), palKey('CORE PERMANENT'), palKey('REGULAR'),
    palKey('SELL OUT'), palKey('?'), palKey(''), palKey('SELL OUR')],
   ['coregd', 'core', 'regular', 'sellout', 'tbd', 'none', 'other'],
   'the season palette groups as PPIC writes it, typos included');
is(/draggable=\{draggable\}/.test(ctSrc)
   && /draggable=\{mayEdit && groupBy === 'palette'\}/.test(ctSrc)
   && /if \(dragId\.current == null \|\| !sec\.drop\) return;/.test(ctSrc), true,
   'dragging is off in the O4 and season views — they are not ours to rearrange');

// CSAT holds positions and nothing else, and page 1 is cleared, never gone.
is(/items\s+jsonb NOT NULL DEFAULT '\[\]'::jsonb/.test(y32)
   && /items = \[\{y, x, top\}\]/.test(y32)
   // x normalised on write, so a narrower screen shows the same layout
   && /"x": round\(min\(max\(x, 0\.0\), 1\.0\), 4\)/.test(ctRepo), true,
   'a CSAT page stores positions, with x as a share of the width');
is(/if name == "default":[\s\S]{0,200}SET items = '\[\]'::jsonb/.test(ctRepo), true,
   'CSAT page 1 is cleared, never deleted');
is(/SAVE_AFTER_MS/.test(csatSrc) && /setTimeout\(/.test(csatSrc), true,
   'a drag saves itself — CSAT is a desk, not a form');

console.log('\n-- a yarn label is written once --');
// `yarn_colors.name` IS the label ("YST RED PAPRIKA - 893"). prefix and
// color_code are parts cut OUT of it by yarn_names.parse_yarn_name, never
// parts to build it back from — the editor's BOM rebuilt it from all three
// and printed "YST YST RED PAPRIKA - 893 - 893". Measured when that was
// fixed: of 658 rows, all 394 with a prefix begin with it and all 386 with a
// code end with it, so the parts are always already in the name.
//
// Worth a pin rather than a comment because the BOM text is also an INPUT:
// save_style does get_or_create(yarn_colors, name, yarn), so anyone saving a
// style while a doubled label was on screen would have minted a second yarn
// under the doubled name. (None exist — checked.)
const bomRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const bomQuery = cut(bomRepo, 'SELECT cy.colorway_id,', 'FROM colorway_yarns cy')
  .split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
is(/btrim\(y\.name\) AS yarn/.test(bomQuery), true,
   'the colourway BOM takes the yarn label whole');
is(/y\.prefix|y\.color_code/.test(bomQuery), false,
   'and never rebuilds it from the parts it was cut into');

// The same rule, everywhere rather than in one query. `yarn_label()` sat in
// yarn_names.py uncalled, offering to do this, until a query did it by hand;
// it is gone, and this is what keeps the next one from being written. The
// parse runs one way: text in, parts out, and the text stays the identity.
const pyFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? pyFiles(`${dir}/${e.name}`)
    : e.name.endsWith('.py') ? [`${dir}/${e.name}`] : []));
const rebuilt = [...pyFiles('backend/app'), ...pyFiles('backend/scripts')]
  .filter((f) => /concat_ws\([^)]*prefix|yarn_label\s*\(/.test(fs.readFileSync(f, 'utf8')));
is(rebuilt, [], 'no query anywhere assembles a yarn label out of prefix and code');

console.log('\n-- a colourway has a channel of its own --');
const chanSrc = fs.readFileSync('frontend/src/channel.js', 'utf8');
const { channelOf, channelParts, styleAllows, syColorways,
        cascadeChannel, effectiveChannel, avColorways } = await import(
  'data:text/javascript,' + encodeURIComponent(chanSrc));

// The vocabulary is written out in three places — channel.js makes the
// strings, SheetCard.jsx clicks through them, repo.py refuses anything
// else. A word added to one and not the others is a save the server
// rejects, so the three lists are compared rather than trusted.
// cut() looks for the end marker from the start of the file, so it has
// to be a string that appears nowhere earlier — ';' would match line one.
const cardChannels = cut(card, 'export const WHS_CHANNELS', 'export const nextChannel');
const pyChannels = fs.readFileSync('backend/app/repo.py', 'utf8')
  .match(/^WHS_CHANNELS = \[(.*)\]$/m)[1];
const madeHere = [[1, 1], [1, 0], [0, 1]].map(([a, b]) => channelOf(a, b));
is(madeHere, ['BOTH', 'SY ONLY', '000 ONLY'], 'channel.js writes the three words');
is(madeHere.every((w) => cardChannels.includes(`'${w}'`)), true,
   'and the card knows all three');
is(madeHere.every((w) => pyChannels.includes(`"${w}"`)), true,
   'and the server accepts all three');

// Empty is not BOTH. Most imported rows are empty, and reading that as
// "sells everywhere" would invent an answer nobody gave.
is(channelOf(0, 0), '', 'nothing ticked is no answer, not BOTH');
is(channelParts(''), { sy: false, whs: false }, 'and reads back as neither');

// channelParts is the inverse of channelOf, or a saved colourway would
// come back with different boxes ticked than were clicked.
for (const [sy, whs] of [[1, 1], [1, 0], [0, 1], [0, 0]]) {
  const back = channelParts(channelOf(sy, whs));
  is([back.sy, back.whs], [!!sy, !!whs], `${sy}/${whs} survives the round trip`);
}

// A colour cannot sell where the garment does not.
is(styleAllows('whs', true, false), false, 'an SY-only style shuts the 000 box');
is(styleAllows('sy', false, true), false, 'a 000-only style shuts the SY box');
is([styleAllows('sy', true, true), styleAllows('whs', true, true)], [true, true],
   'a style on both channels shuts neither');
is([styleAllows('sy', false, false), styleAllows('whs', false, false)], [true, true],
   'a style with no channel recorded bars nothing — most rows are in that state');

console.log('\n-- the Attributes grid sorts the way a spreadsheet does --');
// Imported outright, not read out of Matrix.jsx with cut(): the rules
// moved to attrs.js when the filter went on all six sheets, and that
// module is plain JS with no JSX in it. It pulls in the REAL format.js,
// which is the point — a toFixed() stub once rounded 0.2435 down to
// 0,243, the very thing roundFixed was written to get right, so a pin
// built on the stub asserted the bug.
const { compare, cellText, passesFilters, valuesFor, contains, holds, wordsOf, fromWords } =
  await import('../src/attrs.js');

// "3GG" before "12GG": these columns hold numbers written inside words, and
// a plain string sort puts 12 first.
is(['12GG', '3GG', '5GG'].sort((a, b) => compare(a, b)), ['3GG', '5GG', '12GG'],
   'A-Z reads the numbers inside the words');
is(['12GG', '3GG', '5GG'].sort((a, b) => compare(a, b, 'desc')), ['12GG', '5GG', '3GG'],
   'Z-A reverses them');

// The bug this pin exists for: the direction was applied by negating the
// comparator, which sent every blank to the TOP of a Z-A sort. A blank is
// the absence of an answer, so it belongs last whichever way the answers run.
is(['B', '', 'A'].sort((a, b) => compare(a, b)), ['A', 'B', ''],
   'A-Z puts blanks last');
is(['B', '', 'A'].sort((a, b) => compare(a, b, 'desc')), ['B', 'A', ''],
   'and Z-A puts them last too, not first');

// The filter list is built from what the cell shows, not what it stores.
is(cellText({ weight_sm: 0.2435 }, 'weight_sm'), '0,244',
   'weight filters on the rounded, comma-written figure the cell shows');
is(cellText({ weight_sm: null }, 'weight_sm'), '',
   'and an unweighed style is a blank, not "null"');
is(cellText({ gg: null }, 'gg'), '', 'an empty column cell is the blank value');

// ---- the way out ----
// A guest session is remembered like any other, so before this there was
// no way back from "Continue as guest" except clearing site data.
// ---- one bar, and the grid under it ----
// The feedback that caused this: "half the screen is taken up by
// headers… between a vertical loss of 50% and a horizontal loss of
// 50%, the widgets are only getting 25% of the usable space."
console.log('\n-- the Matrix bar --');
const barPage = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/<header className="band mx-bar">/.test(barPage), true,
   'the Matrix opens with one bar');
// Everything that used to be a 230px card of labelled pickers is in it.
for (const [what, re] of [
  ['the sheets', /className="mx-sheets"/],
  ['the two views', /className="mx-bar-views"/],
  ['the season', /className="input mx-bar-season"/],
  ['the collection', /className="input mx-bar-coll"/],
  ['the search', /className="mx-bar-find"/],
]) is(re.test(cut(barPage, '<header className="band mx-bar">', '</header>')),
      true, `with ${what} in it`);
// And the cards they used to sit in are gone, not merely hidden.
is(/className="chk-filters"/.test(barPage), false,
   'the card of pickers is gone');
is(/className="card card-pad mx-search"/.test(barPage), false,
   'and so is the card that held one search box');
// Sticky, so it costs its height once rather than on every scroll.
is(/\.mx-bar, \.home-bar \{\n\s*position: sticky; top: 0;/.test(cssSrcEarly), true,
   'the bar stays put without being fixed');
// The 1440px cap is right for a page of text and wrong for a grid of
// 160px cards: every 160px thrown away is a garment to scroll for.
is(/\.page-wide \{ max-width: none;/.test(cssSrcEarly), true,
   'and the sheet runs the full width of the glass');
is(/<main className="page page-wide">/.test(barPage), true,
   'which is the page the Matrix uses');

// ---- what the cards carry ----
// The printed sheet has had these two switches since it was built; the
// screen is read the same way and had none, so the Layout tab drew
// every chip and every empty attribute row of 36 cards whatever the
// job was.
is(/<CheckBox label="Tracking Admin" checked=\{blocks\.checklist\}/.test(barPage),
   true, 'the Layout tab can put the checklist away');
is(/<CheckBoxMenu label="Attributes" checked=\{blocks\.details\}/.test(barPage),
   true, 'and the attribute rows with it \u2014 all of them, or the few picked');
// On the bar's second line, at the left — the space a wrapped row left
// empty. Written as two rows rather than one row left to wrap, because
// a wrapped row puts its tail wherever the width ends it: the switches
// trail the tabs on one screen and lead the season on the next.
const mxHead = cut(barPage, '<header className="band mx-bar">', '</header>');
is((mxHead.match(/<div className="band-row/g) || []).length, 2,
   'the Matrix bar is two lines, written as two');
is(mxHead.indexOf('mx-bar-shows') > mxHead.indexOf('className="band-row mx-bar-line"'),
   true, 'and the switches are at the start of the second');
// And a third switch for the handles rather than a block: the pen,
// the highlighter, remove, and the + that adds a colour.
is(/<CheckBox label="Editing" checked=\{blocks\.editing\}/.test(barPage), true,
   'the colourway controls can be put away too');
// A card draws each control because it was handed the thing to call.
// Handed nothing, it draws the colour and no handles — so the switch
// is the props, not a second way of rendering a card.
for (const [what, prop] of [['the pen', 'onMarkColour'],
                            ['the highlighter', 'onHighlightColour'],
                            ['remove', 'onDeleteColour'],
                            ['add', 'onAddColour'],
                            ['rename', 'onRenameColour']])
  is(new RegExp(`${prop}=\\{editColors \\? proxies\\.${prop} : null\\}`)
     .test(barPage), true, `${what} is handed over only when Editing is on`);
is(/const editColors = blocks\.editing;/.test(barPage), true, 'which is the one switch for all of them');
// Dragging to rearrange stays: it has nothing on screen to hide.
is(/onArrange=\{proxies\.onArrange\}/.test(barPage), true,
   'and the cards can still be rearranged either way');

// 29 Dec 2026: "add check box colorways. if unticked, hide the colorways".
is(/<CheckBox label="Colorways" checked=\{blocks\.colorways\}/.test(barPage)
   && /colorways: parsed\?\.colorways !== false,/.test(barPage)
   && /\n\s*colorways=\{blocks\.colorways\}/.test(barPage), true,
   'the colours can be put away, are on by default, and the card is told');
is(/^  colorways = true,$/m.test(card)
   && /\{colorways && \(\n\s*<div className=\{`sheet-tag/.test(card)
   && /\{colorways && COLORWAY_ZONES\.map/.test(card), true,
   'which takes the tag and all three bands off it');
is(/\.\.\.\(blocks\.colorways \? \{\} : \{ colorways: '0' \}\)/.test(barPage)
   && /colorways: view === 'sales' \|\| params\.get\('colorways'\) !== '0'/.test(sheetSrc), true,
   'the print follows, except the sales sheet, which is its colours');

// Only on Layout: the Attributes tab IS the details, and a switch to
// hide them there would empty the page.
is(/\{season && sheet === 'master' && tab === 'layout' && \(\n\s*<div className="mx-bar-shows">/
   .test(barPage), true, 'and only where there is a card to take them off');
// The card has to be told, or the switch is decoration.
is(/steps=\{blocks\.checklist \? steps : \[\]\}\n\s*details=\{blocks\.details\}/
   .test(barPage), true, 'the cards are handed the choice');
// This browser's: it is how one person likes to look at the sheet, not
// something to send anybody in a link.
is(/const BLOCKS_KEY = 'im-master:mx-blocks';/.test(barPage), true,
   'remembered in this browser');
// What was set up on screen is what comes out of the printer.
is(/\.\.\.\(blocks\.checklist \? \{\} : \{ checklist: '0' \}\)/.test(barPage),
   true, 'and the print link carries it');
is(/checklist: params\.get\('checklist'\) !== '0'/.test(sheetSrc), true,
   'which is the switch the printed sheet already reads');

// ---- the AV sheets wrap, and share a style out down short columns ----
// A collection of 43 styles was one flex row with overflow-x: auto, so
// it ran off the right of the screen and had to be dragged — a
// scrollbar inside a card, on a page that already scrolls.
console.log('\n-- the AV grid wraps --');
const { spread, PER_COLUMN } = await import('../src/lanes.js');
const lnCss = cssSrcEarly;
// A GRID, not wrapping flex: wrapped flex rows exist only as a
// result, so nothing can be said about one. Grid rows stretch their
// items to a common height, which is what lets a rule under each group
// land at the same place and read as one line across the row.
is(/\.sy-grid \{\n\s*display: grid;\n\s*grid-template-columns: repeat\(auto-fill, 132px\);/
   .test(lnCss), true, 'the grid wraps to the next row, in real rows');
is(/\.sy-group \{\n\s*grid-column: span var\(--lanes, 1\);/.test(lnCss), true,
   'a style spans as many tracks as it has columns');
is(/: \{ '--lanes': Math\.max\(\.\.\.blocks\.map\(\(b\) => b\.length\)\) \* \(isWide \? 2 : 1\) \}\}/
   .test(fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8')), true,
   'and tells the grid how many that is');
// The rule itself — thin, under every row including the last.
is(/border-bottom: 1px solid var\(--border\);\n\}/.test(
     cut(lnCss, '.sy-group {', '.sy-lanes {')), true,
   'each row carries a thin line under it');
is(/\.sy-grid > \.sy-group:last-child \{ border-bottom: 0/.test(lnCss), false,
   'and the last row is ruled like the rest, not all but its last column');
is(/\.sy-grid \{[^}]*overflow-x/.test(lnCss), false, 'and never scrolls sideways');
// One style is its number plus however many columns its colours need.
is(/\.sy-group \{[^}]*display: flex; flex-direction: column;/.test(lnCss), true,
   'a style is a group of its own');
is(/\.sy-lanes \{ display: flex; align-items: flex-start;/.test(lnCss), true,
   'holding the columns side by side');
const lnMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
// Whitespace collapsed, because the group grew drag props and the last
// pin here broke on the reindentation rather than on anything changing.
const lnFlat = lnMx.replace(/\s+/g, ' ');
is(/className=\{`sy-group\$\{[^`]*`\} key=\{r\.id\}[^>]*style=\{rep \? \{ gridRow: [^}]*\} : \{ '--lanes': Math\.max\([^}]*\}\}/
   .test(lnFlat), true, 'drawn as one group per style');
is(/const lanes = spread\(rest, samples\.length \? PER_COLUMN - 1 : PER_COLUMN\);/.test(lnMx), true,
   'whose colours are shared out down columns');
is(/\{block\.map\(\(lane\) => \(/.test(lnMx), true,
   'worked out once, so the markup and the span cannot disagree');
is(/\{lane\.map\(\(c\) => \{/.test(lnMx), true, 'and the cells come off the column');
// The number is a sibling of the lanes, not inside one, or a style
// that runs on would be two columns numbered the same.
is(/<div className="sy-num"[\s\S]{0,400}?<\/div> \)\} \{nameOnce && \( <div className="sy-style sy-title[\s\S]{0,200}?<\/div> \)\} \{blocks\.map\(\(block\) => \( <div key=\{block\[0\]\[0\]\} className=\{`sy-lanes/
   .test(lnFlat), true, 'with the number over the whole group, and the name where it is said once');

// The rule itself, run. Five is the case worth naming: filled to the
// cap it is 4 + 1, and what is wanted is 3 + 2.
const sizes = (n) => spread(Array.from({ length: n }, (_, i) => i + 1)).map((c) => c.length);
is(PER_COLUMN, 4, 'a column holds four');
is(sizes(4), [4], 'four fit in one column');
is(sizes(5), [3, 2], 'five go 3 + 2, not 4 + 1');
is(sizes(6), [3, 3], 'six go evenly');
is(sizes(9), [3, 3, 3], 'nine go evenly rather than 4 + 4 + 1');
// The remainder goes one to a column, left to right. Slicing at a
// fixed size instead leaves it all on the end: 4 + 4 + 2 for ten.
is(sizes(10), [4, 3, 3], 'ten spread the remainder rather than trailing it');
is(sizes(13), [4, 3, 3, 3], 'and so do thirteen');
// Never more than the cap, and never an empty column.
for (let n = 1; n <= 40; n += 1) {
  const cols = sizes(n);
  if (Math.max(...cols) > PER_COLUMN || Math.min(...cols) < 1
      || cols.reduce((a, b) => a + b, 0) !== n
      || Math.max(...cols) - Math.min(...cols) > 1) {
    is([n, cols], 'even, capped, complete', `${n} colours split badly`);
  }
}
is(true, true, 'every count from 1 to 40 splits evenly and loses nothing');
// Reading down one column and on down the next has to be the order the
// sheet was sorted into.
const abc = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
is(spread(abc).flat(), abc, 'and the order is never disturbed');

// ---- and list their colours alphabetically ----
// Stored order is the CARD's: the sample colour first, then the sold
// ones, then the SY-only ones below the red rule. That order IS the
// bands, and the bands are drawn on the Matrix card. These sheets draw
// no bands, so all it did here was put the sample colour on top and
// leave the rest looking unsorted.
console.log('\n-- the AV columns read alphabetically --');
const avSort = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/\.sort\(\(a, b\) => compare\(a, b\)\),/.test(avSort), true,
   'each column is sorted down the page');
// The Attributes grid's comparator, not a bare localeCompare: a colour
// called "WILD LILAC 2" has to land before "WILD LILAC 10".
is(['WILD LILAC 10', 'WILD LILAC 2', 'WILD LILAC', 'BLACK', 'ALMOND BUTTER']
     .sort((a, b) => compare(a, b)),
   ['ALMOND BUTTER', 'BLACK', 'WILD LILAC', 'WILD LILAC 2', 'WILD LILAC 10'],
   'by the comparator that reads the numbers inside the words');
// The style's OWN colourways must keep their order: the photo rule
// below asks whether a colour is r.colorways[0], and a sort that
// reached the stored list would move which colour that is.
is(/filter\(\(c\) => \(/.test(avSort) && /\)\)\)?\n\s*\/\/ Alphabetical down the column/
   .test(avSort), true, 'sorting the copy filter() made, not the style’s list');
is(/const firstColour = c === r\.colorways\?\.\[0\];\n\s*const src = colorwayPhoto\(\n\s*r\.colorway_photos\?\.\[c\], firstColour,/.test(avSort), true,
   'so the style photo still belongs to the style’s first colour');

// ---- the AV sheets count their own columns ----
// They used to print Matrix Master's numbers, so a sheet showing 23 of
// a collection's 68 styles numbered them 1, 2, 4, 10, 11, 16 … — the
// Master's sequence with holes where a style does not sell on this
// channel. The hole says nothing and the gaps make neighbouring
// columns look far apart.
console.log('\n-- SY-AV and 000-AV number themselves --');
const avNum = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/\{cols\.map\(\(\{ row: r, colours \}, at\) => \{/.test(avNum), true,
   'the columns are counted as they are drawn');
is(/>\n\s*\{at \+ 1\}\n/.test(avNum), true,
   'and numbered 1, 2, 3 — not by what the Master called them');
// `cols` is what SURVIVED the channel filter, so counting it is the
// whole point: counting g.items would reproduce the holes.
is(/\.filter\(\(c\) => c\.colours\.length > 0\)\n[\s\S]{0,1800}?const total = cols\.reduce/
   .test(avNum), true, 'over the columns that have a colour to show');
// Plain integers. The Master runs a second sequence, S1 S2 …, for the
// web-only styles beside the ordinary ones; on SY-AV every style is on
// SY, so an S-number would mark nothing out.
is(/\$\{\+\+webOnly\}/.test(
     fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8')), true,
   'the Master still has its S sequence');
is(/at \+ 1/.test(avNum) && !/S\$\{at/.test(avNum), true,
   'and the AV sheets do not');
// Shoot is a list of work carried back to the Master card, so it keeps
// the Master's numbering.
// Placement draws no number at all: an image and a name.
is(/title=\{r\.name\}>\{g\.numbers\[r\.id\]\}<\/div>/.test(fs.readFileSync('frontend/src/sections/ShootSheet.jsx', 'utf8')), true,
   'Shoot still points back at the Master');

// ---- the name it is sold under on the store ----
// The store writes for a shopper and the line sheet for a buyer, so
// the same garment can carry two names. Behind a tick box, because on
// nearly every style they are the same.
console.log('\n-- Different SY name --');
const snEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/<CheckBox small className="field-switch"\n\s*label="Different SY name"/
   .test(snEd), true, 'the tick box exists, small');
// Under the Style box, not up on its label: it opens a second field, and
// it sits where that field appears. Moved there 7 Dec 2026.
is(/placeholder="e\.g\. MAUI CHUNKY CREW COTTON"[\s\S]{0,200}?<CheckBox small className="field-switch"/
   .test(snEd), true, 'below the box it belongs to');
// The column reads what the garment IS, then what it is called: the
// tags, the season, the name. The tags used to hang off the Style
// label; with two of them there — EXACT REPEAT and ROLLOVER — a row of
// chips on one field's label read as a note about that box.
is(/<Field label=\{syNameOpen \? 'Style-000' : 'Style'\}>/.test(snEd), true,
   'the Style label carries nothing beside it');
is(/aside=\{\(/.test(snEd), false, 'the aside is gone altogether');
const snHead = cut(snEd, '<div className="ed-flags">', '<CheckBox small className="field-switch"');
is(snHead.indexOf('<Field label="Season">')
   < snHead.indexOf("<Field label={syNameOpen ? 'Style-000' : 'Style'}>"), true,
   'the season sits above the name');
is(/ed-flags/.test(
     cut(snEd, '<div className="ed-flags">', '<Field label="Season">')), true,
   'and the tags above the season, at the head of the column');
// The SY switch stays inside the Style field, under the box it opens.
// Among the tags it would read as another fact about the garment.
is(/field-switch/.test(cut(snEd, '<div className="ed-flags">', '<Field label="Season">')),
   false, 'with the SY switch not among them');
// A `.check` is a <label>. As a child of the column it would stretch,
// making the whole empty strip beside it a click target.
is(/\.field-switch \{[^}]*align-self: flex-start/.test(css), true,
   'pulled back to its own width');
// Which only works if the class reaches the element. CheckBox builds its
// own class string, so one it quietly dropped would leave the switch
// stretched across the column with nothing to say so.
const snUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
is(/small = false, className = '' \}\)/.test(snUi), true,
   'CheckBox takes a class of its own');
is(/\+ `\$\{className \? ` \$\{className\}` : ''\}`\}/.test(snUi), true,
   'and puts it on the box');
// Beside the <label>, never inside it — a label nested in a label is a
// click target fighting the one it is in. (`aside` is still used by other
// fields; it is only the Style name that moved off it.)
is(/<div className="field-head">\n\s*\{label && <label>\{label\}<\/label>\}\n\s*\{aside\}/
   .test(snUi), true, 'as a sibling of the label, not a child');
// Wrapped only when there IS an aside, so every other field keeps the
// markup `.field > label` is written for.
is(/\{aside\n\s*\? \(/.test(snUi), true,
   'and only fields that have one get the extra wrapper');
is(/\.field > label, \.field-head > label \{/.test(cssSrcEarly), true,
   'with the label styled the same either way');
// Sized against the label (0.82rem), not against a form row.
is(/\.check\.check-sm \{ gap: 6px; font-size: 0\.72rem;/.test(cssSrcEarly), true,
   'small enough to belong to the label');
is(/\.check\.check-sm \.box \{ width: 15px; height: 15px;/.test(cssSrcEarly), true,
   'with a box to match, not the 24px one');
is(/\{syNameOpen && \(\n\s*<Field label="Style-SY"\n/.test(snEd), true,
   'and the box appears only when it is ticked');
// Beneath the Style input, which is what it is an alternative to.
is(snEd.indexOf('<CheckBox small label="Different SY name"')
   < snEd.indexOf('<Field label="Style-SY"'), true,
   'and the box it opens comes after it');
// Derived from the style plus the tick, so loading ANOTHER style is
// right with no effect to keep in step: one that has a store name
// shows it, one that has not does not.
is(/const syNameOpen = !!form\.style_name_sy \|\| askedSyName;/.test(snEd), true,
   'open for a style that already has one, with no effect to sync it');
// Unticking clears it. A name still stored but off screen is one
// nobody can see and nobody can remove.
is(/if \(!on && form\.style_name_sy\) update\(\{ style_name_sy: '' \}\);/.test(snEd),
   true, 'and unticking takes the name with it');
// Upper-cased as it is typed, like the style name above it.
is(/style_name_sy: e\.target\.value\.toUpperCase\(\)/.test(snEd), true,
   'typed in capitals, like the name above it');
// Shut on a style that is not on the store at all. The tick box goes
// with the field it opens, or it would be a tick revealing something
// already locked.
is(/checked=\{syNameOpen\} onChange=\{toggleSyName\}\n\s*disabled=\{!sellsSy\}/
   .test(snEd), true, 'the tick box fades when the style is not sold on SY');
is(/disabled=\{!sellsSy\}\n\s*title=\{sellsSy \? undefined/.test(snEd), true,
   'and so does the box it opens');
// One name for the one fact, shared with Collection-SY beside it.
is(/const sellsSy = !!form\.sell_sy;/.test(snEd), true,
   'read off the SY tick box, once');
is((snEd.match(/disabled=\{!sellsSy\}/g) || []).length, 3,
   'all three store controls read the same flag');
// Pinned inside emptyForm, not anywhere in the file: unticking also
// writes style_name_sy: '', so a loose search passed with the field
// deleted from the form altogether.
is(/style_name_sy: '',/.test(cut(snEd, 'const emptyForm = (season', 'function toForm')),
   true, 'the form starts it empty');
// Nothing matches on it: style_name stays the key for sales, for
// linking a garment across seasons and for the SKU.
const snRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/^\s*"style_name_sy",$/m.test(snRepo), true, 'the server saves and returns it');
const snMig = fs.readFileSync(
  'backend/migrations/versions/0035_style_name_sy.py', 'utf8');
is(/ALTER TABLE styles ADD COLUMN style_name_sy text/.test(snMig), true,
   'as a column beside style_name, not instead of it');
is(/down_revision = "0034_collection_sy"/.test(snMig), true, 'on the end of the chain');
is(/DROP COLUMN style_name_sy/.test(snMig), true, 'and it can be undone');
// The things that still read style_name and must not be pointed here.
for (const [what, re] of [
  ['sales matching', /JOIN styles s ON s\.id = /],
  ['the rename trail', /_record_rename\(cur, style_id, "style",/],
]) {
  is(re.test(snRepo), true, `${what} still works off the one name`);
}

// ---- where a garment sits on the store ----
// A sweater filed under AMERICANA in the line sheet can sit somewhere
// else on SY. One column could not hold both, so this is beside the
// season collection, never instead of it.
console.log('\n-- Collection-SY --');
const csEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const csRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/<Field label="Collection-SY"\n/.test(csEd), true,
   'the editor asks for it');
// Side by side, 000 on the left and SY on the right: the same question
// asked of two channels. Read down the column, with the season between
// them, they looked like two unrelated fields. Paired 7 Dec 2026.
is(/<Field label="Collection-000"/.test(csEd), true,
   'and calls the line sheet\u2019s one Collection-000');
is(/<Field label="Collection">/.test(csEd), false,
   'with the bare name gone, so the pair reads as a pair');
const csPair = cut(csEd, '<div className="editor-where">',
                   '{/* <Field label="Color" hint=');
is(/Collection-000[\s\S]*Collection-SY/.test(csPair), true,
   'both in one row of their own, 000 first');
// The season now sits above the NAME, so the slice ends there rather
// than at the collections two fields further down.
const csSeason = cut(csEd, '<div className="editor-where editor-season">',
                     '{/* The name. It is what everybody calls the garment');
is(/<Field label="Season">/.test(csSeason) && !/Collection/.test(csSeason), true,
   'the season has the row above to itself');
// A four-character code in a box the width of the panel reads as a
// field that wants more than it does.
is(/\.editor-season \{ max-width: calc\(50% - 7px\); \}/.test(css), true,
   'at the width of one of the two collections under it');
// Only the label moved. The column, the API and every other screen
// still say `collection` — renaming that would be a migration and a
// sweep of Browse, the Matrix bar and the import.
is(/value=\{form\.collection\} onChange=\{field\('collection'\)\}/.test(csEd),
   true, 'and it is still the `collection` field underneath');
// Shut on a style that is not on the store at all. Locked, not hidden
// or cleared — the same way the SY prices behave, so a name typed
// before the channel was ticked comes straight back when it is.
is(/disabled=\{!sellsSy\}/.test(csEd), true,
   'and locks it when the style is not sold on SY');
is(/<PriceInput value=\{form\.retail_price\} disabled=\{!sellsSy\}/.test(
     fs.readFileSync('frontend/src/sections/PricingSection.jsx', 'utf8')), true,
   'which is how the SY prices already behave');
// Minimum text: the label and nothing under it. The reason lives in a
// title attribute, where it is there for whoever needs it.
// cut() looks for the end marker from the START of the file, so it has
// to be a string that appears nowhere earlier — "</Field>" appears
// dozens of times above this one.
const csField = cut(csEd, '<Field label="Collection-SY"',
                    '{/* <Field label="Color" hint=');
is(/\bhint=/.test(csField), false, 'with no explaining line under the label');
is(/title=\{sellsSy/.test(csField), true, 'the reason is in a title');
// Empty is "nobody has said", not "the same as the one beside it" —
// so it is never seeded from the season collection.
is(/form\.collection_sy/.test(csField), true, 'it holds its own value');
is(/value=\{form\.collection\}/.test(csField), false,
   'and is never seeded from the season collection');
is(csEd.includes("collection_sy: ''"), true, 'the form starts it empty');
// The column the client sends and reads back, like every other flat
// one. The season collection is a LINK and is handled apart from these.
is(/^\s*"collection_sy",$/m.test(csRepo), true,
   'the server saves and returns it');
// Text, not a second link to `collections`: that table is the season's
// own pages, and a store name typed into it would appear in the Matrix
// and in every collection picker as a page nobody made.
const csMig = fs.readFileSync(
  'backend/migrations/versions/0034_collection_sy.py', 'utf8');
is(/ALTER TABLE styles ADD COLUMN collection_sy text/.test(csMig), true,
   'as free text on styles, not a second collections link');
is(/down_revision = "0033_colorway_photo"/.test(csMig), true,
   'on the end of the chain');
is(/DROP COLUMN collection_sy/.test(csMig), true, 'and it can be undone');
// The picker had no locked state at all before this.
const csUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
is(/disabled = false, title, tagOf = null \}\) \{/.test(csUi), true,
   'Combo can be locked');
is(/\{open && !disabled && \(/.test(csUi), true,
   'and a locked one does not drop its list open');
is(/placeholder=\{disabled \? '' : placeholder\}/.test(csUi), true,
   'nor invite typing it will refuse');

// ---- one address, however deep the name goes ----
// A photo is "/uploads/<name>" to the database, the API and the
// browser, and the name carries folders: "s27/..." for a garment,
// "s27/colours/..." for one colour of one. The route guarding that
// path allowed exactly ONE folder, which was every name there was
// until the SY-AV variant photos landed a folder deeper — 179 rows
// pointing at bytes that were really in the bucket, every one 404.
const mainPy = fs.readFileSync('backend/app/main.py', 'utf8');
// "+" too: it joins the styles of a release plan double photo
// (s27/doubles/kate-…+mini-daisy-….jpg).
const guard = /re\.fullmatch\(r"(\[a-z0-9\]\[a-z0-9\._\+-\]\*\(\/\[a-z0-9\]\[a-z0-9\._\+-\]\*\)\*)"/
  .exec(mainPy);
is(Boolean(guard), true, 'a photo name may be any depth of folders');
// Run, not just read: this one is a regex and the only way to know
// what it allows is to try it.
if (guard) {
  const ok = new RegExp(`^(?:${guard[1]})$`);
  const serves = (n) => ok.test(n) && !n.includes('..');
  for (const [name, want] of [
    ['anapolis.jpg', true],
    ['s27/anapolis.jpg', true],
    ['s27/colours/anapolis_breaker-white.jpg', true],
    ['s27/doubles/kate-cardi+mini-daisy-crew-m0117.jpg', true],
    // Checked rather than trusted, and still is.
    ['s27/../s26/x.jpg', false],
    ['../etc/passwd', false],
    ['/etc/passwd', false],
    ['s27//x.jpg', false],
    ['a..b/c.jpg', false],
    // Slug characters only: the names are made by slug(), which
    // lowercases, and a capital here would be a name nothing wrote.
    ['S27/x.jpg', false],
  ]) {
    is(serves(name), want,
       `${want ? 'serves' : 'refuses'} ${name}`);
  }
}
// The bytes land wherever this machine keeps photos, and on a machine
// with no bucket a nested name is a real folder that has to exist.
is(/out\.parent\.mkdir\(parents=True, exist_ok=True\)/.test(
     fs.readFileSync('backend/app/photos.py', 'utf8')), true,
   'and a nested name is a real folder on a machine with no bucket');

// ---- the AV filter is SQL's, and says the same thing ----
// The rule moved into the query on 2 Dec. It is the same sentence in
// two languages, so the two have to be read side by side: a colour is
// on a channel when its OWN channel says so, and a silent colour
// inherits the style's only when the style sells one way.
const repoPy = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/AV_CHANNEL_SQL = \{\n\s*"sy": "\('SY ONLY', 'BOTH'\)",\n\s*"000": "\('000 ONLY', 'BOTH'\)",/
   .test(repoPy), true, 'SQL counts BOTH on each sheet, as the card does');
is(/WHEN s\.whs_channel IN \('SY ONLY', '000 ONLY'\)/.test(repoPy), true,
   'and lets a silent colour inherit a one-channel style');
is(/ELSE \{'TRUE' if with_unset else 'FALSE'\}/.test(repoPy), true,
   'while a colour nobody has placed is out unless asked for');
// The JS the card still uses for its own marks must not disagree.
is(/const channel = effectiveChannel\(/.test(
     fs.readFileSync('frontend/src/channel.js', 'utf8')), true,
   'and the browser reads the same rule for the marks it draws');
// A channel the router has never heard of is refused rather than
// quietly ignored, which would serve the wrong sheet.
is(/channel: str \| None = Query\(None, pattern="\^\(sy\|000\)\$"\)/
   .test(fs.readFileSync('backend/app/routers/styles.py', 'utf8')), true,
   'and only sy or 000 is a channel');

// ---- narrowing the sheet by an attribute ----
// The Attributes grid has had per-column filters since it was built;
// the Layout tab ignored them, because they were the grid's. The
// filter is on the bar above both now, so it has to mean the same
// thing on both — a sheet narrowed to "1 Ply" that goes back to 313
// cards when you switch tab is two filters, not one.
const attrBar = fs.readFileSync('frontend/src/components/AttrFilter.jsx', 'utf8');
is(/<div className="mx-bar-filter">/.test(barPage), true,
   'the bar can narrow the sheet to one answer');
is(/const kept = useMemo\(\(\) => shown\.filter\(\(r\) => passes\(r\)\)/
   .test(barPage), true, 'and the Layout blocks are built from what passes');
is(/for \(const r of kept\) \{/.test(barPage), true,
   'which is what the collections are grouped from');
// One state, two views: the bar writes the grid's own colFilters.
is(/if \(f\) next\[key\] = f; else delete next\[key\];/.test(attrBar), true,
   'the bar writes the filter the grid reads');
// Nothing ticked is the column saying nothing, which is the filter
// removed — not an empty list, which would keep no style at all.
is(/onPick=\{\(kept\) => answer\(key, kept\.length \? kept : null\)\}/.test(attrBar), true,
   'and un-ticking the last one takes the filter off');
// The empty string is a real answer: the styles whose gauge nobody has
// filled in. It is a tick like any other.
is(/label: v === BLANK \? BLANK_LABEL : v, blank: v === BLANK/.test(attrBar), true,
   'so the blank answer can be asked for on its own');
is(/export const BLANK_LABEL = '\(Blank\)';/.test(
     fs.readFileSync('frontend/src/components/ColumnFilter.jsx', 'utf8')), true,
   'spelled the one way the column funnel spells it');
// Several at once: 1 Ply AND Raglan AND Cropped is the sheet somebody
// is looking for, and asked one at a time it is three readings.
is(/\{pills\.map\(\(key\) => \{/.test(attrBar) && /<TickPill key=\{key\} label=\{labelOf\(key\)\}/.test(attrBar),
   true, 'the bar holds a pill per attribute, not one filter');
is(/More filters/.test(attrBar.replace(/\/\*[\s\S]*?\*\//g, '')), false, 'and More filters is gone (29 Dec 2026)');
is(/useState\(\[\]\)/.test(attrBar) && !/BAR_ATTRS/.test(attrBar), true,
   'the bar puts no attribute there by itself: GG and Construction came off (30 Dec 2026)');
// The pills are read off the filters themselves, so a column narrowed on
// the Attributes grid is on the bar as well, and one cleared there goes.
is(/\.\.\.order\.filter\(\(k\) => !fixed\.includes\(k\) && \(filters\[k\] \|\| k === openKey\)\)\];/.test(attrBar), true,
   'a pill stands while it is answered, or while it is open');
// The count beside the search says what is ON SCREEN — which, since the
// yarn chips went on the bar beside them, is what survived
// all three, and the warehouses and body types since 28 Dec 2026, New / Repeat since 2 Jan 2027.
is(/\{query\.trim\(\) \|\| filterCount \|\| yarns\.length \|\| whsAsked\?\.length \|\| bodies\.length\n\s*\|\| runs\.length\n\s*\? `\$\{kept\.length\} of \$\{rows\.length\}`/
   .test(barPage), true, 'and the count counts what survived all of them');

// The rules themselves, run rather than read. passesFilters is what
// every one of the six sheets is narrowed by.
const ply1 = { name: 'A', ply: 1, gg: '7GG' };
const ply2 = { name: 'B', ply: 2, gg: '' };
is(passesFilters(ply1, {}), true, 'no filter keeps everything');
is(passesFilters(ply1, { ply: ['1'] }), true, 'a matching answer keeps the row');
is(passesFilters(ply2, { ply: ['1'] }), false, 'and a different one drops it');
is(passesFilters(ply1, { ply: ['1'], gg: ['7GG'] }), true,
   'two answers are AND, not OR');
is(passesFilters(ply1, { ply: ['1'], gg: ['3GG'] }), false,
   'so failing either one is out');
// The blank is a real answer to filter on — "which styles still have
// no gauge" is the question this grid gets asked most.
is(passesFilters(ply2, { gg: [''] }), true, 'and a blank cell is an answer');
is(passesFilters(ply1, { gg: [''] }), false, 'that a filled one fails');
// The other way round, which is the one a "blanks are exempt" shortcut
// breaks: a style with no gauge is NOT one of the 7GG ones.
is(passesFilters(ply2, { gg: ['7GG'] }), false,
   'and an unanswered cell is dropped by a filter that does not name it');
// `except` is how the next picker works out what it still has to
// offer: the column being asked about leaves itself out.
is(passesFilters(ply2, { ply: ['1'] }, 'ply'), true,
   'a column left out of the question cannot drop the row');

// What each attribute offers is counted over the rows the OTHER
// attributes allow, the way a spreadsheet does — plus whatever this
// one already keeps, or a value could be ticked off and then be
// impossible to tick back on.
const cols = [{ key: 'ply' }, { key: 'gg' }];
is(valuesFor([ply1, ply2], cols, {}).ply, ['1', '2'],
   'every value is on offer when nothing is filtered');
is(valuesFor([ply1, ply2], cols, { ply: ['1'] }).gg, ['7GG'],
   'narrowing one attribute narrows the choices in the next');
is(valuesFor([ply1, ply2], cols, { ply: ['1'] }).ply, ['1', '2'],
   'but never its own, or the answer could not be changed back');
is(valuesFor([ply1, ply2], cols, {}).gg, ['7GG', ''],
   'and the blank sorts last, as it does everywhere else');

// ---- ticks, or Contains ----
// A tick is the whole cell, off a list of the values that exist.
// Contains is a fragment typed at the same list: cotton finds JERSEY
// COTTON and RIB COTTON and COTTON SLUB in one tick rather than three.
const pill = fs.readFileSync('frontend/src/components/FilterPill.jsx', 'utf8');
is(/picked=\{Array\.isArray\(f\) \? f : \[\]\}/.test(attrBar)
   && /words=\{wordsOf\(f\)\}/.test(attrBar),
   true, 'the bar can ask either way');
// One filter per column in one shape or the other, so asking the second
// way replaces the first.
is(/onWords=\{\(words\) => answer\(key, fromWords\(words\)\)\}/.test(attrBar), true,
   'and an emptied fragment takes the filter off');
is(/\{onWords && text && text !== has && \(/.test(pill)
   && /\{onWords && text && !not\.includes\(text\) && \(/.test(pill), true,
   'what is typed over the list is offered both ways, to keep and to leave out');
is(/items\.filter\(\(i\) => i\.label\.toLowerCase\(\)\.includes\(text\.toLowerCase\(\)\)\)/.test(pill), true,
   'and narrows the list to the values it would catch');
// The panel is ticks, and real ones: a keyboard and a screen reader get
// checkboxes, whatever is drawn over them.
is(/<input type="checkbox" className="sr-only" checked=\{checked\}/.test(pill), true,
   'every row is a checkbox');
is(/e\.key === 'Escape'/.test(pill) && /addEventListener\('pointerdown', away, true\)/.test(pill), true,
   'Escape and a press anywhere else shut it');
is(/Clear all\n/.test(pill) && /className="fpill-off" onClick=\{onClear\}/.test(attrBar), true,
   'one question is cleared in its panel, all of them by the X on the bar');
const { saidOf } = await import('data:text/javascript,' + encodeURIComponent(
  cut(pill, 'export const saidOf', '// Past this many')));
is([[], ['7GG'], ['7GG', '9GG', '']].map(saidOf), ['', '7GG', '7GG +2'],
   'a pill says its answer, and how many more there are');

// The two are told apart by their shape, not by a flag beside them —
// one fact, so they cannot be stored one way and read the other.
is([holds(contains('x')), holds(['x']), holds(null), holds({})],
   [true, false, false, false],
   'a filter says which kind it is by being that kind');

// The rule itself, run. A fragment is matched case-folded both ways:
// the sheet shouts its values in capitals and nobody types that way.
const yarn = { name: 'A', yarn_type: 'JERSEY COTTON' };
is(passesFilters(yarn, { yarn_type: contains('cotton') }), true,
   'Contains ignores the case on both sides');
is(passesFilters(yarn, { yarn_type: contains('COTTON') }), true,
   'whichever way round it is typed');
is(passesFilters(yarn, { yarn_type: contains('wool') }), false,
   'and a fragment that is not in there drops the row');
is(passesFilters(yarn, { yarn_type: contains('') }), true,
   'an empty fragment is every cell, not none of them');
// Equal to is still the whole cell, which is the difference between
// the two: a fragment is not an answer.
is(passesFilters(yarn, { yarn_type: ['COTTON'] }), false,
   'Equal to is the whole cell and nothing less');
is(passesFilters(yarn, { yarn_type: ['JERSEY COTTON'] }), true,
   'which is what the ticks on the grid mean too');
// Both shapes read off one map, so a sheet can be narrowed by one
// attribute each way at once.
is(passesFilters(yarn, { yarn_type: contains('cotton'), name: ['A'] }), true,
   'the two shapes live in the one set of filters');
// A CONTAINS filter has no values of its own to put back on offer,
// and new Set({has}) throws.
is(valuesFor([yarn, { yarn_type: 'WOOL' }], [{ key: 'yarn_type' }],
             { yarn_type: contains('zz') }), { yarn_type: ['JERSEY COTTON', 'WOOL'] },
   'and it still leaves its own column every value to choose from');

// ---- without ----
// 28 Dec 2026, from Paola: the Fair Isles without the cardigans. One
// column, asked both ways at once.
const book26 = ['JAXON FAIR ISLE CARDI CHUNKY', 'JAXON FAIR ISLE RAGLAN CHUNKY',
  'JAXON FAIR ISLE ZIP VEST CHUNKY', 'JANE BUTTON CARDI CHUNKY', ''].map((name) => ({ name }));
const names26 = (f) => book26.filter((r) => passesFilters(r, { name: f })).map((r) => r.name.slice(0, 20));
is(names26({ has: 'fair isle', not: ['cardi'] }), ['JAXON FAIR ISLE RAGL', 'JAXON FAIR ISLE ZIP '],
   'one word asked for and one left out');
is(names26({ has: 'fair isle', not: ['cardi', 'Vest'] }), ['JAXON FAIR ISLE RAGL'],
   'any number can be left out, whichever way they are typed');
is(names26({ not: ['cardi'] }), ['JAXON FAIR ISLE RAGL', 'JAXON FAIR ISLE ZIP ', ''],
   'or left out on its own, and a blank has nothing in it to leave out');
is([wordsOf(null), wordsOf(['x']), wordsOf(contains('x')), wordsOf({ not: ['y'] })],
   [{ has: null, not: [] }, { has: null, not: [] }, { has: 'x', not: [] }, { has: null, not: ['y'] }],
   'a filter says which words it asks with');
is([fromWords({ has: 'x', not: [] }), fromWords({ has: 'x', not: ['y'] }), fromWords({ has: null, not: [] }),
    fromWords({ has: '', not: [] })],
   [contains('x'), { has: 'x', not: ['y'] }, null, null], 'and no words at all is no filter');
is(holds({ not: ['y'] }), false, 'a word left out is not a word asked for');
is(valuesFor(book26, [{ key: 'name' }], { name: { not: ['cardi'] } }).name.length, 5,
   'and the column still offers every value it has');
is(/label: 'Style name'/.test(attrBar), true, 'the name can be asked about too, or no word could be left out of it');

// Ticks cannot draw "every yarn with cotton in it" — it is a question,
// not a set — so the column funnel names it instead. A funnel that
// looked clean while the grid was short would be the filter nobody
// can find.
const colf = fs.readFileSync('frontend/src/components/ColumnFilter.jsx', 'utf8');
is(/const filtered = selected !== null \|\| contains !== null \|\| without\.length > 0;/.test(colf), true,
   'a column held by a fragment reads as filtered');
is(/Cells containing &ldquo;\{contains\}&rdquo;/.test(colf), true,
   'and the panel says which fragment');
is(/onClick=\{\(\) => onContains\(null\)\}/.test(colf), true,
   'with the way to take it off');
is(/\.colf-held \{\n\s*display: flex;/.test(cssSrcEarly), true,
   'on one line above the sorts, with the clear at its end');
// The ticks themselves only ever see a list, or they would try to
// iterate the other shape.
is(/selected=\{Array\.isArray\(f\) \? f : null\}/.test(barPage), true,
   'the ticks are only ever handed a list of values');
is(/contains=\{wordsOf\(f\)\.has\}\n\s*without=\{wordsOf\(f\)\.not\}/.test(barPage), true,
   'and the fragment goes to the line that can say it');

// ---- the bar is on every sheet, not Matrix Master alone ----
// SY-AV, 000-AV and Shoot draw the same styles as columns of colours;
// "show me the chunky ones" is the same sentence there, and before
// this they had the whole season or nothing.
is(/\{season && rows\?\.length > 0 && \(\n\s*<div className="mx-bar-filter">/.test(barPage), true,
   'the filter bar asks nothing about which sheet is open');
// All five read their cards out of `groups`, which is built from
// `kept` — so narrowing the bar narrows every one of them.
for (const [sheet, re] of [
  ['Matrix Master', /\{sheet === 'master' && tab === 'layout' && groups\.map/],
  ['Pricing', /\{sheet === 'pricing' && groups\.map/],
  ['the two AV sheets and Placement', /\{av && !shoot && groups\.map/],
  ['Shoot', /<ShootSheet groups=\{groups\}/],
]) {
  is(re.test(barPage), true, `${sheet} draws what the bar let through`);
}
// And Sales Historical, which is its own page.
const repPage = fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8');
is(/<AttrFilter/.test(repPage), true, 'Sales Historical has the same bar');
is(/\.filter\(\n\s*\(r\) => passesFilters\(r, colFilters\) && \(!q \|\| matches\(r, q\)\)\);/
   .test(repPage), true, 'over the same rule, and the same find box');
is(/for \(const r of kept\) \{/.test(repPage), true,
   'and its blocks are built from what passed');
// Read off the right thing and then memoised against the wrong one is
// a bar that does nothing: the blocks have to be rebuilt when what
// passed changes, not when the fetch returns.
is(/numbers: numberCards\(g\.items\) \}\)\);\n  \}, \[kept\]\);/.test(repPage),
   true, 'and rebuilt whenever that changes');
is(/const kept = useMemo\(\(\) => shown\.filter\(\(r\) => passes\(r\)\),\n\s*\[shown, colFilters\]\)/
   .test(barPage), true, 'as the Matrix\u2019s are');
// Its attribute list is the Matrix's, fetched rather than read off the
// rows: a column nobody has filled in is still a column to ask about.
is(/api\.matrixFields\(\)\.then\(setFields\)/.test(repPage), true,
   'asking about the same attributes the Matrix offers');

// ---- and wears the same header as the other five ----
// It had the season and the collection riding up beside the tabs on
// one line, which made this the only sheet whose bar was a different
// shape from the bar beside it. Two lines now, as on the Matrix: the
// name and the sheets above, what decides which cards below.
const repLine = repPage.indexOf('className="band-row mx-bar-line"');
is(repLine > 0, true, 'Sales Historical has the Matrix\u2019s second line');
for (const [what, mark] of [
  ['the find box', 'className="mx-bar-find"'],
  ['the season', 'className="input mx-bar-season"'],
  ['the collection', 'className="input mx-bar-coll"'],
  ['the printer', 'to={previewHref}'],
]) {
  is(repPage.indexOf(mark) > repLine, true, `and ${what} is on it, not above it`);
}
// Left to right in the same order on both, or the two bars are the
// same parts rearranged, which is harder to read than two different
// bars would be.
for (const [page, src, print] of [
  ['the Matrix', barPage, 'to={printHref}'],
  ['Sales Historical', repPage, 'to={previewHref}'],
]) {
  const at = ['className="mx-bar-find"', 'className="input mx-bar-season"',
              'className="input mx-bar-coll"', print].map((m) => src.indexOf(m));
  is(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), true,
     `${page} steers in one order: find, season, collection, print`);
}
// Print belongs beside the pickers, not in the form: next to Run it
// read as a second way to run the report rather than as the printer.
is(cut(repPage, 'className="rep-submit"', '</form>').includes('previewHref'),
   false, 'and the printer is out of the form\u2019s submit row');
// Narrowed down to nothing, a sheet has to say so — the cards simply
// vanishing reads as a season with no sales in it.
is(/\{sheetRows\?\.length > 0 && kept\.length === 0 && \(/.test(repPage), true,
   'a sheet filtered down to nothing says which question emptied it');

// ---- the typeahead ----
// The bar picked with it until the pills of 28 Dec 2026.
// Ninety yarn types is a long way to drag a mouse. A plain text box is
// worse: "ragln" matches nothing and an empty sheet reads as an empty
// season rather than a typo. So the options sit under your hand as you
// type, and only a pick commits.
const sug = fs.readFileSync('frontend/src/components/Suggest.jsx', 'utf8');
is(/role="combobox"/.test(sug), true, 'which is a combobox, and says so');
is(/const \[typed, setTyped\] = useState\(null\);/.test(sug), true,
   'the typing is held apart from the answer');
is(/const shown = typed !== null \? typed\n\s*: \(free \? \(value \?\? ''\) : \(chosen\?\.label \?\? ''\)\);/
   .test(sug), true, 'so an empty box is not read as a chosen blank');
is(/return options\.filter\(\(o\) => String\(o\.label\)\.toLowerCase\(\)\.includes\(q\)\);/
   .test(sug), true, 'and what is typed narrows what is listed');
// Closed list: a fragment is not an answer, and leaving the box
// half-typed has to put the chosen label back rather than filter on it.
is(/setTyped\(e\.target\.value\); setOpen\(true\); setHi\(-1\);\n[\s\S]{0,160}?if \(free\) onChange\(e\.target\.value\);/
   .test(sug), true, 'typing alone never changes a CLOSED list\u2019s answer');
is(/const shut = \(\) => \{ setOpen\(false\); setTyped\(null\); setHi\(-1\); \};/
   .test(sug), true, 'and closing puts the chosen one back');
is(/onChange\(option\.value\);/.test(sug), true, 'only a pick commits');
// The keyboard has to reach the list, or this is a mouse control with
// a text box on the front.
is(/if \(e\.key === 'ArrowDown' \|\| e\.key === 'ArrowUp'\) \{/.test(sug), true,
   'the arrows walk the list');
is(/return Math\.max\(0, Math\.min\(matches\.length - 1, next\)\);/.test(sug), true,
   'stopping at both ends rather than wrapping');
is(/aria-activedescendant=/.test(sug), true, 'and a reader is told where it is');
// The click would blur the input first and shut the list out from
// under itself.
is(/onMouseDown=\{\(e\) => \{ e\.preventDefault\(\); pick\(o\); \}\}/.test(sug), true,
   'a pick happens on mouse down, before the blur');
// Narrowing the list from under a highlight of 7 leaves Enter pointing
// at nothing.
is(/setHi\(\(was\) => \(was >= matches\.length \? -1 : was\)\); \}, \[matches\.length\]\)/
   .test(sug), true, 'the highlight cannot outlive the row it is on');
// Drawn for the dark band, but the list is white: the values are read.
is(/\.sug-list \{\n\s*position: absolute;[^}]*background: #fff;/.test(cssSrcEarly),
   true, 'the list is drawn on white, whatever it hangs from');
is(/\.mx-bar \.sug \.sug-input, \.home-bar \.sug \.sug-input \{/.test(cssSrcEarly),
   true, 'and the box keeps its room for the caret on the band');
// Nothing to its left on the four sheets with no switches above them.
is(/\.mx-bar-filter:first-child \{ padding-left: 0; border-left: 0; \}/
   .test(cssSrcEarly), true, 'no divider with nothing on the other side of it');

// ---- Layout first ----
// It is what the team opens the Matrix for; filling in attributes is
// the other job, and it was the one you landed on.
is(/useState\(params\.get\('tab'\) === 'grid' \? 'grid' : 'layout'\)/
   .test(barPage), true, 'the Matrix opens on Layout');
const views = cut(barPage, 'className="mx-bar-views"', '{/* Everything that steers');
is(views.indexOf('>Layout<') < views.indexOf('>Attributes<'), true,
   'and Layout is the first of the two');
// The address carries what is NOT the default, or a reload undoes the
// tab you asked for.
is(/\['tab', tab === 'grid' \? 'grid' : ''\]/.test(barPage), true,
   'so the address names Attributes, not Layout');

// ---- the key is in the page, and the tray is gone ----
// It hovered so it would be beside the card being read. What it was
// beside was whichever cards it covered, which is what came back as
// "make it not cover the white screen".
is(/<LegendKey flow\n/.test(barPage), true,
   'the Matrix key sits in the page above the sheet');
is(/<LegendKey rows=\{SALES_LEGEND\} flow \/>/
   .test(fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8')), true,
   'and so does Sales Historical\u2019s');
// Shut to start: a key open by default pushes the sheet down to explain
// marks nobody has asked about yet.
is(/useState\(!flow\)/.test(
     fs.readFileSync('frontend/src/sections/LegendKey.jsx', 'utf8')), true,
   'shut until it is wanted');
// Full width in the page, which is what lets a section be one line.
is(/\.legend-key\.in-flow \{\n\s*width: 100%;/.test(cssSrcEarly), true,
   'and takes the width it now has');
// Sections, poured into columns. Listed flat, every key was a line of
// its own: thirty keys, thirty lines, and the page empty beside them.
const legendFile = fs.readFileSync('frontend/src/sections/LegendKey.jsx', 'utf8');
is(/else if \(row\.heading\) sections\.push\(\{ \.\.\.row, keys: \[\], subs: \[\] \}\);/
   .test(legendFile), true, 'the keys are grouped under their heading');
is(/\.legend-keys \{\n\s*display: flex; flex-wrap: wrap;/.test(cssSrcEarly),
   true, 'and flow across the width rather than down it');
// Multi-column, not a grid: grid rows align, so one tall section would
// hold every other column open to its height — the empty space again.
is(/columns: 400px 3;/.test(cssSrcEarly), true,
   'the sections fill two or three columns');
is(/\.legend-block \{\n\s*break-inside: avoid;/.test(cssSrcEarly), true,
   'and a section is never cut in half by one');
// A band heading at the top of the next column, under nothing, names a
// part of a sheet the reader has lost track of.
is(/if \(row\.heading && row\.sub && last\) last\.subs\.push/.test(legendFile),
   true, 'a band travels with the section it belongs to');
// The tray is hidden, not deleted, and nothing floats any more.
is(/<FloatStack/.test(barPage), false, 'nothing floats over the Matrix sheet');
is(fs.existsSync('frontend/src/components/FloatStack.jsx'), false,
   'so the thing that dragged the floating stack is gone with it');
// Commented-out JSX still reads as JSX to a regex, so the comments go
// first — the same trap the nav-band test fell into.
const barLive = barPage.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
is(/<TbdTray/.test(barLive), false, 'the TBD tray is off the screen');
// Hidden, which is not the same as removed: the styles it holds are
// still loaded, so putting it back is uncommenting it.
is(/include_parked: true/.test(barLive) && /const parked = useMemo/.test(barLive),
   true, 'though the parked styles are still read');

console.log('\n-- signing out --');
const sessSrc = fs.readFileSync('frontend/src/session.js', 'utf8');
const outSrc = fs.readFileSync('frontend/src/components/Account.jsx', 'utf8');
is(/export const signOut = \(\) => \{\n\s*writeSession\(null\);/.test(sessSrc),
   true, 'signing out forgets the token');
// The same ending as an expired token, down the wire the app is already
// listening on — a second route to the login screen is a second route
// to get wrong.
is(/window\.dispatchEvent\(new Event\(SESSION_EXPIRED\)\);/.test(sessSrc), true,
   'and tells the app the way it already hears it');
is(/window\.addEventListener\(SESSION_EXPIRED, signedOut\);/
   .test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true,
   'which is a listener that exists');
// The season is how the team works, not who they are.
is(/im-master:season/.test(sessSrc), false,
   'signing out does not take the chosen season with it');
is(/onClick=\{signOut\}/.test(outSrc), true, 'the menu item calls it');
// Every screen, not two. It answers "who am I", which is asked wherever a
// field will not take typing — and that is not only on the front door.
const bandPages = ['Home', 'Browse', 'Margins', 'Spec', 'PlaygroundBoard',
  'Checklist', 'ColorTable', 'Design', 'ReleasePlan', 'Matrix', 'Report',
  'StyleEditor', 'PrintSheet'];
// Re-aimed on 10 Dec 2026: the front door's corner is written
// `<BandRight viewSwitch={false} />` now, because that bar draws the view
// switch itself. It is still the corner.
const without = bandPages.filter((f) => !/<BandRight( viewSwitch=\{false\})? \/>/
  .test(fs.readFileSync(`frontend/src/pages/${f}.jsx`, 'utf8')));
is(without, [], 'every screen with a band carries the corner');
// Which is undo, redo and the chip, in one element: two things pinned to
// one corner by two rules is two rules to keep in step.
is(/<div className="band-right">/.test(
  fs.readFileSync('frontend/src/components/BandRight.jsx', 'utf8')), true,
   'and the corner is one element');
is(/<Account \/>/.test(fs.readFileSync('frontend/src/components/BandRight.jsx', 'utf8')),
   true, 'with who is signed in inside it');
// Login is the exception and has to be: there is nobody to name yet.
is(fs.readFileSync('frontend/src/pages/Login.jsx', 'utf8').includes('<BandRight />'),
   false, 'except the one you are not signed in on');
// It used to be placed OVER the band, because the wordmark was centred
// on the page and a button in the row would have pushed it off centre.
// The wordmark is the left end of a nav bar now, so the button is laid
// out like everything else.
is(/\.home-band/.test(cssSrcEarly), false,
   'and the front door\u2019s old centred band is gone');

console.log('\n-- code splitting --');
const auApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
is(/import Login from '\.\/pages\/Login\.jsx'/.test(auApp), true,
   'the login screen is eager — it must never depend on a second request');
is((auApp.match(/lazyPage\(\(\) => import\(/g) || []).length === 23, true,
   'and every other page is its own chunk');
// A redeploy 404s the old chunk names on purpose (nginx.conf), so a tab
// that outlives a deploy gets one reload — and the flag must clear on
// success or that tab's ONLY reload is spent for ever.
is(/sessionStorage\.removeItem\(RELOADED\)/.test(auApp)
   && /sessionStorage\.getItem\(RELOADED\) === '1'/.test(auApp), true,
   'the one-shot reload re-arms after any successful load');
is(/class ChunkBoundary extends Component/.test(auApp)
   && (auApp.match(/<ChunkBoundary>/g) || []).length === 1, true,
   'and a chunk that still fails lands on words and a button, not a white page');

console.log('\n-- an SY-only card has no 000 half --');
// allowsZone says where a colour MAY go; showsZone says what is DRAWN. The
// two part company on an SY-only style: its sample band is allowed (the
// sample band is not a channel) but it is not drawn, because it sits above
// the black rule with the 000 list, and that whole half of the card goes.
is(COLORWAY_ZONES.map((z) => allowsZone({ whs_channel: 'SY ONLY' }, z)),
   [true, false, true], 'SY ONLY bars only the 000 list from taking a colour');
is(COLORWAY_ZONES.map((z) => showsZone({ whs_channel: 'SY ONLY' }, z)),
   [false, false, true], 'but draws neither band above the red rule');
// The other way round is narrower: a 000-only card keeps its sample colour.
is(COLORWAY_ZONES.map((z) => showsZone({ whs_channel: '000 ONLY' }, z)),
   [true, true, false], '000 ONLY loses the SY-ONLY band and nothing else');
is(COLORWAY_ZONES.map((z) => showsZone({ whs_channel: 'BOTH' }, z)),
   [true, true, true], 'BOTH draws all three');
is(COLORWAY_ZONES.map((z) => showsZone({}, z)),
   [true, true, true], 'and so does a style with no channel recorded');

// Hidden is not dropped, and this is the whole reason the fold exists: of
// the 301 styles marked SY ONLY in the database, not one has a colour below
// the red rule. Hiding the bands without folding would empty 301 cards.
const syCard = {
  whs_channel: 'SY ONLY',
  colorways: ['RED PAPRIKA', 'ALASKA NIGHT', 'PURE SAND'],
  colorway_zones: { 'ALASKA NIGHT': 'main', 'RED PAPRIKA': 'main',
                    'PURE SAND': 'sample' },
};
is(standsInFor(syCard), 'extra', 'the SY-ONLY list is what is left standing');
is(byZone(syCard),
   { sample: [], main: [], extra: ['ALASKA NIGHT', 'PURE SAND', 'RED PAPRIKA'] },
   'so all three colours read under the red rule, in alphabetical order');
// The stored record is untouched — the fold is a reading, not a migration.
is(syCard.colorway_zones,
   { 'ALASKA NIGHT': 'main', 'RED PAPRIKA': 'main', 'PURE SAND': 'sample' },
   'and nothing was rewritten to get there');
// Change the channel and the card reads the stored bands again.
is(byZone({ ...syCard, whs_channel: 'BOTH' }),
   { sample: ['PURE SAND'], main: ['ALASKA NIGHT', 'RED PAPRIKA'], extra: [] },
   'the same style sold both ways is back to three bands');
// The mirror is narrower: 000 ONLY folds the SY-ONLY band into the 000 list
// and leaves the sample colour where it is.
const whsCard = {
  whs_channel: '000 ONLY',
  colorways: ['PURE SAND', 'RED PAPRIKA'],
  colorway_zones: { 'PURE SAND': 'sample', 'RED PAPRIKA': 'extra' },
};
is(standsInFor(whsCard), 'main', 'the 000 list is what is left standing');
is(byZone(whsCard),
   { sample: ['PURE SAND'], main: ['RED PAPRIKA'], extra: [] },
   'and the sample colour above the black rule stays put');

// The red rule lines up across a block by padding the tallest main band. An
// SY-only card has no main band to pad, and must not make every other card
// in its block leave blank rows for one it does not draw.
is(mainRowCount(syCard), 0, 'a folded-away main band asks for no blank rows');
is(mainRowCount({ ...syCard, whs_channel: 'BOTH' }), 2,
   'the same style on both channels asks for its two');

// And the card skips the band rather than fading it.
is(/if \(!showsZone\(s, zone\) && !showOff\) return null;/.test(card), false,
   'no half-way reveal state is left behind');
is(/if \(!showsZone\(s, zone\)\) return null;/.test(card), true,
   'the band is not rendered at all when the style does not sell through it');

console.log('\n-- the main photo is the first colour\u2019s photo --');
const { colorwayPhoto } = await import(
  'data:text/javascript,' + encodeURIComponent(
    fs.readFileSync('frontend/src/photo.js', 'utf8')));

// A garment has one photo and each colour may have one. They are not
// interchangeable — a picture in BREAKER WHITE says nothing about KHAKI —
// except for the first colourway, which is what the main picture is OF.
is(colorwayPhoto('', true, '/uploads/style.jpg'), '/uploads/style.jpg',
   'the first colour shows the garment\u2019s photo');
is(colorwayPhoto('', false, '/uploads/style.jpg'), '',
   'and no other colour does');
is(colorwayPhoto('/uploads/own.jpg', false, '/uploads/style.jpg'),
   '/uploads/own.jpg', 'a colour with its own photo shows that');
is(colorwayPhoto('/uploads/own.jpg', true, '/uploads/style.jpg'),
   '/uploads/own.jpg', 'including the first, which can be given its own');
is(colorwayPhoto('', true, ''), '',
   'and a style with no photo gives the first colour nothing');

// The editor has no "main photo" entry: the dropdown is a list of colours
// and nothing else, because the garment's photo IS the first colour's. So
// picking the first colour reads and WRITES styles.photo_url — the picture
// the Matrix card and the printed sheet draw — rather than making a second
// one in the colourway column that would silently cover it.
const phEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/Main photo/.test(phEd), false, 'the editor offers no separate main photo');
is(/const isMainColor = !!activeColor && activeColor === colorNames\[0\];/
  .test(phEd), true, 'it knows which colour the garment\u2019s photo is of');
is(/if \(f && activeColor && !isMainColor\) \{[\s\S]{0,120}setPendingShots/.test(phEd),
   true, 'and only a colour that is NOT the first gets a photo of its own');
is(/\} else if \(f\) \{\n\s*setPendingImage\(f\);/.test(phEd), true,
   'the first colour writes the style photo instead');

// FIRST means first in the STYLE's list, not first on the sheet drawing
// it. The SY-AV sheet filters to the SY colours, and if the first
// colourway is 000-only the colour at the top of that sheet is the second
// one — which the main photo is not of.
const phMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/c === r\.colorways\?\.\[0\]/.test(phMx), true,
   'the sheet asks the style\u2019s own list, not its filtered column');
// And the button says what it does to the COLOUR, not what is on screen:
// the first colour shows the garment and still has none of its own.
is(/const ownShot = !!r\.colorway_photos\?\.\[c\];/.test(phMx), true,
   'Add vs Replace is decided by the colour\u2019s own photo');

console.log('\n-- a hidden file input is hidden by the browser --');
// A file input hidden only by the project stylesheet renders as the native
// "Choose File | No file chosen" across the middle of the photo the moment
// that stylesheet is late, missing or overridden — which is exactly what
// happened on the Pricing Matrix. `hidden` is the browser's own
// display:none and needs nothing loaded, so every one of them carries it.
for (const f of ['frontend/src/sections/PriceCard.jsx',
                 'frontend/src/sections/SheetCard.jsx',
                 'frontend/src/pages/Matrix.jsx',
                 'frontend/src/pages/StyleEditor.jsx']) {
  const src = fs.readFileSync(f, 'utf8');
  // Every <input ... type="file" ...> in the file, attributes in any order.
  const inputs = src.match(/<input\b[^>]*type="file"[^>]*>/g)
    || src.match(/<input\b[\s\S]{0,400}?type="file"[\s\S]{0,400}?\/>/g) || [];
  is(inputs.length > 0 && inputs.every((t) => /\bhidden\b/.test(t)), true,
     `${f.split('/').pop()} hides its file input with the attribute`);
}

console.log('\n-- every photo frame behaves the same way --');
// Three sheets draw a photo frame. All three now do the same two things:
// double-click opens the style, and hovering brings up the add button. The
// frame is NOT the button — a single click on a photo throwing up a file
// dialog is a dialog nobody asked for, and it was how the SY-AV cell
// worked when it was first built.
const pfCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const pfPrice = fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8');
const pfMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
for (const [what, src, frame] of [
  ['the Matrix card', pfCard, 'sheet-photo'],
  ['the Pricing Matrix', pfPrice, 'pmx-photo'],
]) {
  is(new RegExp(`className=\\{\`${frame}`).test(src)
     || new RegExp(`className="${frame}`).test(src), true,
     `${what} has a photo frame`);
  // The double-click still opens the style — it goes through peek.frame
  // now, which holds a single click back long enough to tell the two
  // gestures apart (PhotoViewer's usePhotoPeek).
  is(/peek\.frame\(shot, open\)/.test(src), true,
     `${what} opens the style on a double-click, and the photo on one`);
  is(new RegExp(`className="${frame}-add"`).test(src), true,
     `${what} has its own add button`);
}
// Read with the whitespace collapsed: this is about what wraps what,
// and indenting the block one level deeper is not a change to that.
// The character windows below counted spaces until the cells moved
// inside a column of their own and the pin failed on the reindent.
const noGaps = (text) => text.replace(/\s+/g, ' ');
is(/<div className="sy-shot can-open"[\s\S]{0,200}peek\.frame\([\s\S]{0,90}proxies\.onOpen\(r\)\)\}/
  .test(noGaps(pfMx)), true, 'and an SY-AV cell opens the style on a double-click');
is(/className="sy-shot"[\s\S]{0,80}onClick=/.test(pfMx), false,
   'with the frame no longer being the file picker itself');
is(/className="sy-add"/.test(pfMx), true, 'the button is its own control');

// And the NAME opens it as well — 2 Dec 2026. The photo was the only way in
// from a sheet, and a card is found by its name: somebody reading down a
// block for "BEACH V COTTON" had to go back up to the picture to open it.
// Both targets, one gesture, on all three kinds of card.
// Since 22 Dec 2026 only where it cannot be renamed: for the operator a
// click on the name retypes it, and the photo is the way in.
is(/sheet-name\$\{nameMark[\s\S]{0,400}onDoubleClick=\{renaming \|\| onRename\s*\? \(e\) => e\.stopPropagation\(\) : open\}/.test(pfCard),
   true, "the Matrix card's name opens the style on a double-click, unless it renames");
is(/pmx-name\$\{open[\s\S]{0,100}onDoubleClick=\{open\}/.test(pfPrice), true,
   "the Pricing Matrix card's name does too");
// Wider window than the two above: this one's title grew when SY-AV
// started showing the store's name and naming the line-sheet one beside it.
is(/className="sy-style can-open"[\s\S]{0,400}onDoubleClick=\{\(\) => proxies\.onOpen\(r\)\}/
  .test(pfMx), true, 'and the name under an SY-AV cell');
is(/\.sheet-name\.can-open, \.pmx-name\.can-open, \.sy-style\.can-open \{\n\s*cursor: pointer/
  .test(cssSrcEarly), true, 'each of them says so under the pointer');

// Hidden until hover, and on keyboard focus too — a control that exists
// only under a pointer cannot be reached by tab.
is(/\.pmx-photo:hover \.pmx-photo-add, \.pmx-photo-add:focus-visible,\n\.sy-shot:hover \.sy-add, \.sy-add:focus-visible \{ opacity: 1; \}/
  .test(css), true, 'both appear on hover and on focus');
is(/@media print \{\n  \.pmx-photo-add, \.sy-add \{ display: none !important; \}/.test(css),
   true, 'and neither goes on paper');
// The Pricing Matrix photo is the STYLE's, so it is the same upload the
// Matrix card does — not a third route.
is(/onPhoto=\{proxies\.onPhoto\}/.test(pfMx)
   && (pfMx.match(/onPhoto=\{proxies\.onPhoto\}/g) || []).length === 2, true,
   'the pricing card uploads the style photo, the same one the card shows');

console.log('\n-- the front door --');
// Two cards were on the home page; Color Board is the third, and it is the
// only one that leaves PDM. A <Link> is a router link, and the router does
// not own color-board.pt-infashion.com — pointed at an off-site address it
// goes nowhere at all, silently.
const hmSrc = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
is(/export const COLOR_BOARD = 'https:\/\/color-board\.pt-infashion\.com'/
   .test(fs.readFileSync('frontend/src/boards.js', 'utf8')),
   true, 'the colour app has one address, written once');
// Drawn from the board rather than written out: the Design row holds a
// board inside PDM and one outside it since 9 Dec 2026, so the card asks
// which it is. `href` is the only thing that tells them apart.
is(/\{design\.map\(\(\{ href, page, label \}\) => \(\n\s*href \? \(\n\s*<a key=\{label\} href=\{href\} \{\.\.\.dragFor\('design', label\)\}>/
   .test(hmSrc), true,
   'and the card is an anchor, not a router Link');
is(/<Link key=\{label\} \{\.\.\.dragFor\('design', label\)\} to=\{page\}>/
   .test(hmSrc), true, 'while the one that stays in PDM is a router Link');
// The card is labelled Yarn since 9 Dec, while the BOARD is still called
// Color Board in boards.js — which is what the search matches and what the
// card order is stored under. The two can differ; this pin is here so the
// difference is deliberate rather than discovered.
is(/<span className="label">Yarn<\/span>/.test(hmSrc), true,
   'the colour card is labelled Yarn');
is(/label: 'Color Board'/.test(fs.readFileSync('frontend/src/boards.js', 'utf8')),
   true, 'and the board behind it is still Color Board');
is(/<Link to="\/colors"/.test(hmSrc.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')), false,
   'and nothing on the front door still points at the built-in screen');
// Which is still there, and still routed: the card is not the way to it,
// but typing the address has to keep working.
is(/path="\/colors"/.test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true,
   'though /colors itself is untouched and still opens');

console.log('\n-- a colour of a one-channel style inherits it --');
// The cascade writes the column when somebody CLICKS the style's boxes.
// It cannot help the 3,582 colourways already in the database under styles
// that were already SY ONLY — nobody is going to open 301 styles and click
// a box to confirm something the style already says. So a blank colour on
// a one-channel style READS as that channel, everywhere it is read.
is(effectiveChannel('', 'SY ONLY'), 'SY ONLY',
   'a blank colour of an SY-only style sells on SY');
is(effectiveChannel('', '000 ONLY'), '000 ONLY', 'and the mirror holds');
is(effectiveChannel('', 'BOTH'), '',
   'a style on BOTH settles nothing — the question is genuinely open');
is(effectiveChannel('', ''), '', 'and nor does a style with no channel');
// Its own answer always wins, including one that contradicts the style.
is(effectiveChannel('000 ONLY', 'SY ONLY'), '000 ONLY',
   'a colour that states its own channel keeps it, contradiction and all');

// The sheet reads the same way, so those 702 colours are on it already.
is(syColorways({ colorways: ['A', 'B'], whs_channel: 'SY ONLY' }),
   ['A', 'B'], 'an SY-only style puts every colour on the SY-AV sheet');
is(syColorways({ colorways: ['A', 'B'], whs_channel: '000 ONLY' }), [],
   'and a 000-only style puts none of them there');
is(syColorways({ colorways: ['A', 'B'], whs_channel: 'SY ONLY',
                 colorway_channels: { B: '000 ONLY' } }), ['A'],
   'a colour that says otherwise is still left off');

// Nothing is written. The column stays blank until somebody clicks the
// style's boxes (cascadeChannel) or the colour's own. The editor is the
// only thing that sends colourways to the server, and it must not send an
// inherited value as though the colour had stated it — the SY-AV sheet and
// the boxes both read the inheritance for themselves.
const edChan = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
// This was once "the editor never says effectiveChannel at all". The
// Show-in-Matrix menu now asks it which availability sheets to offer, which
// reads and writes nothing, so the pin is narrower: nothing the editor sends
// may come from the inheritance.
const edInherits = edChan.split('\n')
  .map((line, i) => [i + 1, line])
  .filter(([, line]) => line.includes('effectiveChannel'));
is(edInherits.length > 0, true, 'the editor does ask what a colour inherits');
for (const [line, text] of edInherits) {
  is(/whs_channel:/.test(text), false,
     `and line ${line} does not write the answer into the form`);
}
is(/effectiveChannel/
  .test(cut(edChan, 'async function save(', '/** Take NEED NEW PHOTO off')),
   false, 'what is saved is what the colour itself says, never what it inherits');
// And the server has no fallback of its own either.
is(/effective|inherit/i.test(cut(fs.readFileSync('backend/app/repo.py', 'utf8'),
                                 'if "whs_channel" in cw:', 'for slot, line in')),
   false, 'the server stores the word it was given and nothing else');

const bomSrc = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
is(/effectiveChannel\(cw\.whs_channel, channelOf\(form\.sell_sy, form\.sell_000\)\)/
  .test(bomSrc), true, 'the editor boxes read it the same way');
// Both boxes, not just the barred one: there is no exception a colour of a
// one-channel style could be, and a tick that springs back is worse than
// one that cannot be clicked.
// `|| yarnsShut` since 10 Dec 2026: a fourth reason, for the account that
// names the colours and does not fill the rest of the section in.
is(/disabled=\{!allowed \|\| settled \|\| penShut \|\| yarnsShut\}/.test(bomSrc), true,
   'and the settled box is fixed rather than offering a choice that is not there');

console.log('\n-- narrowing a style takes its colours with it --');
// Every colour of an SY-only garment sells on SY, and ticking that out
// fourteen times by hand is how a column stays empty. Widening back does
// NOT blanket them with BOTH — BOTH is not a fact about a colour just
// because it is one about the garment — it puts back what was there.
const chans = (list) => list.map((cw) => `${cw.name}:${cw.whs_channel}`);
const start = [{ name: 'BLACK', whs_channel: '' },
               { name: 'KHAKI', whs_channel: '000 ONLY' },
               { name: 'PLUM', whs_channel: 'BOTH' }];

const narrow = cascadeChannel(start, 'SY ONLY', null);
is(chans(narrow.colorways), ['BLACK:SY ONLY', 'KHAKI:SY ONLY', 'PLUM:SY ONLY'],
   'SY ONLY takes every colour with it');
is(narrow.memo.before, { BLACK: '', KHAKI: '000 ONLY', PLUM: 'BOTH' },
   'and remembers exactly what each one was');

const widen = cascadeChannel(narrow.colorways, 'BOTH', narrow.memo);
is(chans(widen.colorways), ['BLACK:', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'BOTH puts them back rather than blanketing them');
is(widen.memo, null, 'and the memory is spent');
// Clearing both boxes is as un-single-channel as BOTH is.
is(chans(cascadeChannel(narrow.colorways, '', narrow.memo).colorways),
   ['BLACK:', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'and so does clearing both boxes');

// A typed answer outranks a remembered one.
const edited = narrow.colorways.map((cw) => (
  cw.name === 'KHAKI' ? { ...cw, whs_channel: '000 ONLY' } : cw));
is(chans(cascadeChannel(edited, 'BOTH', narrow.memo).colorways),
   ['BLACK:', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'a colour changed by hand after the narrowing keeps that change');
const edited2 = narrow.colorways.map((cw) => (
  cw.name === 'BLACK' ? { ...cw, whs_channel: 'BOTH' } : cw));
is(chans(cascadeChannel(edited2, 'BOTH', narrow.memo).colorways),
   ['BLACK:BOTH', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'even when the hand-set value is what the restore would have written');

// Narrowing twice keeps the FIRST memory: the second narrowing must not
// remember what the first one wrote.
const again = cascadeChannel(narrow.colorways, '000 ONLY', narrow.memo);
is(again.memo.before, { BLACK: '', KHAKI: '000 ONLY', PLUM: 'BOTH' },
   'narrowing again remembers what was there before EITHER narrowing');
is(again.memo.set, '000 ONLY', 'while tracking what it most recently wrote');
is(chans(cascadeChannel(again.colorways, 'BOTH', again.memo).colorways),
   ['BLACK:', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'so widening after both still lands on the original');

// Widening with nothing outstanding touches nothing — opening a style that
// is already BOTH must not rewrite its colours.
const quiet = cascadeChannel(start, 'BOTH', null);
is(chans(quiet.colorways), ['BLACK:', 'KHAKI:000 ONLY', 'PLUM:BOTH'],
   'widening with no memory leaves every colour alone');
is(quiet.colorways === start, true, 'and does not even rebuild the list');
is(cascadeChannel(null, 'SY ONLY').colorways, [],
   'a style with no colourways is not an error');

// A colour ADDED after the narrowing is not in `before`. It restores to
// "nobody has said", which is what it was: it never had another value.
const added = [...narrow.colorways, { name: 'NEW', whs_channel: 'SY ONLY' }];
is(chans(cascadeChannel(added, 'BOTH', narrow.memo).colorways).at(-1), 'NEW:',
   'a colour added during the narrowing goes back to nothing said');

const edSrc = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
// The memo is a ref the handler writes. Doing that inside a setState
// updater would run twice under StrictMode, and the second pass would see
// the memory already spent and hand back the UNrestored list.
is(/cascadeChannel\(\n?\s*form\.colorways, channel, cascaded\.current\)/.test(edSrc),
   true, 'the editor cascades outside the state updater, not inside it');
is(/cascaded\.current = null;/.test(edSrc), true,
   'and drops the memory when a different style is loaded');

console.log('\n-- SY-AV shows a colour, not a garment --');
// SY-AV is what is available to sell on SY, so the COLOUR's own channel
// decides, not the style's: a garment sold both ways can have one colour
// that only goes to wholesale, and that colour is not on SY.
const syRow = {
  colorways: ['AZURE SLATE', 'BLACK', 'KHAKI', 'PLUM'],
  colorway_channels: { 'AZURE SLATE': 'SY ONLY', BLACK: 'BOTH',
                       KHAKI: '000 ONLY' },   // PLUM: nobody has said
};
is(syColorways(syRow), ['AZURE SLATE', 'BLACK'],
   'SY ONLY and BOTH are on the sheet, 000 ONLY is not');
is(syColorways({}), [], 'a row with no colours is empty, not an error');
is(syColorways({ colorways: ['A', 'B'] }), [],
   'a sheet of unset colours is empty by default, and says so');

// The same question of the other channel. A colour on BOTH is on both
// sheets — they are not two halves of one list, and an exclusive split
// would quietly empty 000-AV of everything sold on SY as well.
const avRow = {
  colorways: ['AZURE SLATE', 'BLACK', 'KHAKI', 'PLUM'],
  colorway_channels: { 'AZURE SLATE': 'SY ONLY', BLACK: 'BOTH',
                       KHAKI: '000 ONLY' },
};
is(avColorways(avRow, '000'), ['BLACK', 'KHAKI'],
   '000 ONLY and BOTH are on the 000-AV sheet, SY ONLY is not');
is(avColorways(avRow, 'sy'), syColorways(avRow),
   'and the SY sheet is the same function asked the other way');
// A colour of a one-channel style inherits it, on either sheet.
is(avColorways({ colorways: ['A'], whs_channel: '000 ONLY' }, '000'), ['A'],
   'a colour of a wholesale-only style is on 000-AV without being told');
is(avColorways({ colorways: ['A'], whs_channel: '000 ONLY' }, 'sy'), [],
   'and is not on SY-AV');

const syMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/const SHEETS = \['master', 'pricing', 'syav', '000av', 'shoot', 'rep'\]/.test(syMx),
   true, 'the page offers six sheets');
is(/onClick=\{\(\) => setSheet\('shoot'\)\}>Shoot Matrix<\/button>/.test(syMx) && !/>Shoot<\/button>/.test(syMx), true,
   'Shoot has its tab back (2 Jan 2027)');
is(/onClick=\{\(\) => setSheet\('rep'\)\}>Placement<\/button>/.test(syMx), true,
   'and Placement has a tab');
is(/!rep \|\| byZone\(r\)\.sample\.includes\(c\)\)\)\n/.test(syMx), true,
   'Placement shows the colours above the black rule, as the card draws them');
is(/AV_OF\[sheet\] === 'sy' \|\| AV_OF\[sheet\] === '000'\n\s*\? \{ channel: AV_OF\[sheet\],/
   .test(syMx), true, 'and asks the server for every channel, like Shoot');
is(/sheet === 'master' \? '' : sheet/.test(syMx), true,
   'master stays out of the URL, so the other three can be linked to');
// One body for the two availability sheets. Written twice, they drift:
// a fix to the photo frame lands on one sheet and not the other.
is((syMx.match(/className=\{`sy-grid\$\{/g) || []).length, 1,
   'and the two AV sheets are one body, not two');
is(/const av = AV_OF\[sheet\] \|\| null;/.test(syMx), true,
   'which knows which channel it is being asked about');
// And asks the SERVER for that channel — 2 Dec 2026, when the filter
// moved into SQL. Hard-code 'sy' in the fetch and the 000-AV tab shows
// the SY list under the other name, which nothing else would catch.
is(/channel: AV_OF\[sheet\],/.test(syMx), true,
   'and asks for the channel it is on, not always SY');
// The box that added colours with no warehouse went on 30 Dec 2026.
is(/with_unset|no warehouse recorded/.test(syMx), false,
   'and never for the colours nobody has given a warehouse');
// The sheet is part of the question now, so changing it asks again — and
// so is each switch, because both are answered by the query and not by
// the browser filtering what it was already given.
is(/\[season, collection, sheet, syStopped\]\);/.test(syMx), true,
   'and asks again when the sheet or either switch changes');
// Master, Pricing and Shoot want every colour: no channel, no filter.
is(/AV_OF\[sheet\] && AV_OF\[sheet\] !== 'all'/.test(syMx), true,
   'while the sheets that show every colour send no channel at all');
// The rule is SQL's now; the card draws what it was handed.
is(/colours: \(r\.colorways \|\| \[\]\)\.filter/.test(syMx), true,
   'and the sheet draws the colours it was given');
// A channel edit can move a colour off the sheet it is being edited on.
is(/if \(key === 'whs_channel' && AV_OF\[sheet\] && AV_OF\[sheet\] !== 'all'\) \{\n\s*refresh\(\);/
   .test(syMx), true, 'and a changed channel re-asks, so the row can leave');

// ---- Shoot ----
// A garment is photographed in a colour whoever it is going to be sold
// to, so the shoot sheet asks about no channel at all. Give it one and
// half the work to do disappears off the list.
is(avColorways(avRow, 'all').length, 4,
   'the shoot sheet takes every colour, whatever its channel');
is(avColorways({ colorways: ['A'], whs_channel: 'SY ONLY' }, 'all'), ['A'],
   'including a colour nobody has placed');
is(/const shoot = av === 'all';/.test(syMx), true,
   'and the page knows when it is the shoot sheet');
// Until 2 Jan 2027 it was a list of the colours with no photograph. Now it is
// the workbook's page, every colour with its plan; "No photo yet" is a filter.
is(/shootLeft/.test(syMx), false, 'which shows every colour, as the workbook does');
// The tab that was commented out on 26 Nov is back.
is(/onClick=\{\(\) => setSheet\('pricing'\)\}>Pricing Matrix<\/button>/.test(syMx),
   true, 'and the Pricing Matrix tab is no longer hidden');

// Both switches are in the bar, beside Matrix Master's three. They
// were a full-width white card below it holding a single tick box —
// 70px of page to say one thing, which is what the search cost before
// it moved up on 1 Dec.
is(/\{season && channelSheet && rows\?\.length > 0 && \(\n\s*<div className="mx-bar-shows">/
   .test(syMx), true, 'the availability switch is in the bar, and not on Placement');
is(/className="card card-pad sy-head"/.test(syMx), false,
   'and the card it had to itself is gone');
is(/\.sy-head/.test(cssSrcEarly), false, 'with nothing left styling it');
// It is still the thing that decides what is FETCHED, not just what is
// drawn — a colour with no channel is left out by the query.
is(/\.\.\.\(syStopped \? \{ with_stopped: true \} : \{\}\)/.test(syMx), true,
   'and it still reaches the query it steers');

// Colourway names contain slashes — "KHAKI/BREAKER WHITE" is ordinary — so
// the name travels as a query parameter. A %2F inside a path segment is
// normalised or refused by proxies and servers before any route sees it.
const upSrc = fs.readFileSync('backend/app/routers/uploads.py', 'utf8');
is(/@router\.post\("\/\{style_id\}\/colorway-image"\)/.test(upSrc), true,
   'the colourway photo route keeps the colour out of the path');
is(/colorways\/\{colour\}/.test(upSrc), false,
   'and no path-segment version is left behind');
const cwApi = fs.readFileSync('frontend/src/api.js', 'utf8');
is(/colorway-image\?color=\$\{encodeURIComponent\(color\)\}/.test(cwApi), true,
   'the client sends it the same way, encoded');

// save_style deletes and re-inserts the colourway rows. photo_url is set by
// the upload route and the editor has no field for it, so it has to be
// carried across that rewrite or every colourway photo dies at the next save.
const cwRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
// Not cut(): its end marker is searched from the top of the file, and
// "FROM style_colorways" appears in a dozen earlier queries. Sliced from
// the one SELECT that matters instead.
const keptAt = cwRepo.indexOf('SELECT ws_tag_color, mark, highlight, zone,');
const keptSel = keptAt < 0 ? '' : cwRepo.slice(keptAt, keptAt + 400);
is(/photo_url/.test(keptSel), true, 'a save carries the colourway photo over');
is(/whs_channel = %s, photo_url = %s/.test(cwRepo), true,
   'and writes it back with the rest');
is(/photo_url.*=.*cw\.get\("photo_url"\)|cw\.get\("photo_url"\)/.test(cwRepo), false,
   'and never takes it from the payload, which has no such field');

console.log('\n-- the red rule lines up with the row, not the collection --');
// A card's main band is padded so the red rule under it is straight. It only
// has to be straight across the cards you can SEE beside it: taking the
// tallest in the whole collection meant one style with fourteen colourways
// stretched every card in it, rows above included.
const band = (n) => ({
  colorways: Array.from({ length: n }, (_, i) => `C${i}`),
  colorway_zones: {},            // no zone recorded falls into 'main'
});
const block = [band(2), band(9), band(1), band(3), band(4)];
is(rowMainRows(block, 3), [9, 9, 9, 4, 4],
   'three across: the nine pads its own row and leaves the next alone');
is(rowMainRows(block, 2), [9, 9, 3, 3, 4],
   'two across regroups them, and the last card is a row of one');
is(rowMainRows(block, 99), [9, 9, 9, 9, 9],
   'one row wide enough for the block behaves as the block figure did');
// Before the grid has been measured there is no row to speak of. Every card
// asks for its own height and none is padded — the safe thing to draw for
// the one frame before the measurement lands.
is(rowMainRows(block, 0), [2, 9, 1, 3, 4], 'unmeasured pads nothing');
is(rowMainRows([], 3), [], 'and an empty block is not an error');
// An extended card takes two places, and one that does not fit starts a row.
is(rowMainRows(block, 3, [true]), [9, 9, 4, 4, 4], 'a wide card and one more fill a row of three');
is(rowMainRows(block, 2, [false, true]), [2, 9, 3, 3, 4], 'a wide card that does not fit goes to the next row');
is(rowMainRows(block, 1, [true, true]), [2, 9, 1, 3, 4], 'one across, a wide card is a row like any other');

const mxSrc = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
is(/mainRows:/.test(mxSrc), false,
   'Matrix no longer works out one figure for the whole collection');
is(/minMainRows=\{bandRows\[i\]\}/.test(mxSrc), true,
   'each card is given its own row\u2019s figure');
// The track is auto-fill, so the count is the browser's and the only way to
// know it is to ask the laid-out element.
is(/getComputedStyle\(el\)\.gridTemplateColumns/.test(mxSrc)
   && /new ResizeObserver\(read\)/.test(mxSrc), true,
   'and the column count is measured off the rendered grid, not assumed');
// The observer watches the grid's box, so taller cards fire it too. Setting
// state only on a CHANGED count is what stops that becoming a loop.
is(/setColumns\(\(was\) => \(was === n \? was : n\)\)/.test(mxSrc), true,
   'an unchanged count sets no state, so a height change cannot loop');

console.log('\n-- the legend says what the hand pens mean --');
// Nothing derives the hand pens — someone picks them by clicking a name —
// so the legend is the only place their meaning is written down. It names
// the card's own tokens rather than copying their hexes (palette.js), so a
// recoloured pen cannot leave the key describing a colour nothing draws.
const legendSrc = fs.readFileSync(
  'frontend/src/sections/LegendKey.jsx', 'utf8');
const { LEGEND, SALES_LEGEND } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(legendSrc, 'const BLACK', 'export default function LegendKey')
      .replace('export const LEGEND', 'const LEGEND')
      .replace('export const SALES_LEGEND', 'const SALES_LEGEND')
    + 'export { LEGEND, SALES_LEGEND };'));

// The key has to say which is which, or grey reads as "switched by
// hand" — which is what yellow now means.
is(LEGEND.some((r) => r.token === 'lit-grey'
                && r.label === 'Nothing said about it'), true,
   'and the key says grey is the row as it arrives');
is(LEGEND.some((r) => r.token === 'lit-yellow'
                && /Marked by hand/.test(r.label || '')), true,
   'with yellow as the mark somebody applied');

// ---- the Sales Historical key ----
// A different sheet, so a different key: the sales cards carry no
// circles and no sample band, and they carry two marks the layout sheet
// does not. Same panel, different rows.
const salesPage = fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8');
is(/<LegendKey rows=\{SALES_LEGEND\} flow \/>/.test(salesPage), true,
   'Sales Historical has a key of its own');
is(/rows = LEGEND/.test(legendSrc), true,
   'and the panel still defaults to the layout sheet\u2019s');
// The verdict colours, by the name the card draws them under. They were
// compared to --mark-* in styles.css here; now the key names the token, so
// there is nothing left that could disagree — what is checked is that the
// right token is on the right row.
const salesAt = (heading) => {
  const i = SALES_LEGEND.findIndex((r) => r.heading === heading);
  const rest = SALES_LEGEND.slice(i + 1);
  const end = rest.findIndex((r) => r.heading);
  return end < 0 ? rest : rest.slice(0, end);
};
const frame = salesAt('Frame round the photo — SY');
const name = salesAt('Behind the name — WHS 000');
is(frame.map((r) => r.ringToken),
   ['mark-good', 'mark-add', 'mark-drop'],
   'the frame keys are the card\u2019s three mark colours');
is(name.filter((r) => r.token).map((r) => r.token),
   ['mark-good', 'mark-add', 'mark-drop'],
   'and so are the highlight keys');
// Drawn the way the card draws them: a border round the photo, a fill
// behind the name. A ring key for a filled mark would be a third thing.
is(frame.every((r) => r.ringToken && r.swatch === '#fff'), true,
   'the frame is a ring in the key because it is a frame on the card');
is(name.slice(0, 3).every((r) => r.token && !r.ringToken), true,
   'and the highlight is a fill because it is a fill');
// Listed twice on purpose: the colour says what, the surface says which
// channel, so one list would teach only half of it.
is(frame.length >= 3 && name.length >= 3, true,
   'both surfaces are spelled out, not one with a note');
// The same pens as the Matrix, from the same array rather than a copy:
// it is the same colourway, and a name written in red on one sheet and
// black on the other would read as two different things. The pink pair
// is in both for the same reason — the workbook's rule, which the app
// does not draw yet.
const salesPens = salesAt('Colourway name').map((r) => r.label);
const bandPens = LEGEND.filter((r) => /— 000 \+ SY|, 000 only$/.test(r.label || ''))
  .map((r) => r.label);
is(bandPens.length, 4, 'the Matrix key has the four band pens');
is(salesPens.slice(0, 4), bandPens,
   'and the sales key carries the same four, pink pair included');
is(salesPens.slice(4),
   ['Discontinued colour for SY', 'Year round colour', 'Hold colour for SY'],
   'with the three hand pens after them');
// One list, not three: the sales card has no bands to split them by.
is(SALES_LEGEND.filter((r) => r.heading && /·/.test(r.heading)).length, 0,
   'and no band headings, because that sheet has no bands');

// The channel pills came off the cards because the number says it. That
// only holds while something says what the number says.
is(SALES_LEGEND.some((r) => r.heading === 'The number'), true,
   'the number\u2019s colour is in the key, since the pills went');

// Everything from the Misc sub-heading to the end of the font-colour
// section, which is the next heading or the end of the list.
const miscAt = LEGEND.findIndex((r) => r.heading === 'Misc');
const after = LEGEND.slice(miscAt + 1);
const stop = after.findIndex((r) => r.heading);
const misc = stop < 0 ? after : after.slice(0, stop);
is(misc.map((r) => r.label),
   ['Discontinued colour for SY', 'Year round colour', 'Hold colour for SY'],
   'Misc carries the three pens that are not part of the band grid');

// By the card's own token, not a copy of its hex — see palette.js.
is(misc.map((r) => r.token), ['pen-blue', 'pen-purple', 'pen-red'],
   'and draws each in the colour the card writes that name in');
// Bands 1 and 2 take the same four pens, so they share one heading. Two
// headings with an identical list under each invite the reader to hunt for
// a difference, and leave two lists to keep in step when a pen changes.
const headings = LEGEND.filter((r) => r.heading).map((r) => r.heading);
is(headings.filter((h) => /^[12] · /.test(h)).length, 1,
   'bands 1 and 2 are one heading, not two');
is(LEGEND.find((r) => r.also)?.also, '2 · Between the two rules',
   'and the second band is named on it rather than dropped');
is(LEGEND.filter((r) => r.label === 'New colour — 000 + SY').length, 1,
   'so the four pens are written once, not twice');

// Magenta stays in the band grid: it answers the same two questions as the
// green/black base rather than saying something extra.
is(LEGEND.some((r) => r.label === 'New colour, 000 only'
                && r.token === 'pen-magenta'),
   true, 'magenta is the 000-only pink in the grid, not a Misc row');
// SheetCard is where the pens are applied, so it has to carry the same
// four words — the legend is a key to them, not a separate list.
is(/hold colour for SY/.test(card) && /year-round colour/.test(card)
   && /discontinued colour for SY/.test(card), true,
   'and the file that applies them records the same meanings');

console.log('\n-- only one colourway band takes the slack --');
// The card is a flex column and the colour list absorbs its free space, so
// the steps and the attributes sit at the bottom and line up across the
// row. The list is three <ul>s now, and three growing flex children SHARE
// that space: the gap turned up under the sample colour and under the band
// between the rules instead of below the lot.
const bandCss = cut(css, '.sheet-colours {', '.sheet-colours li {');
is(/flex-grow: 0;/.test(bandCss), true,
   'a band does not grow on its own account');
is(/\.sheet-colours:last-of-type \{ flex-grow: 1; \}/.test(css), true,
   'the last band drawn takes the slack, so it falls under the whole list');
// The <ul>s have to be the only ones in the card for :last-of-type to mean
// the last band — a second kind of list would quietly steal it.
is((card.match(/^\s*<ul\b/gm) || []).length, 1,
   'and the colourway band is the only list on the card');

console.log('\n-- the sheet can leave blocks off the card --');
// The page geometry, read straight out of PrintSheet.jsx. cardHeightMm is
// what decides whether the "needs more rows than fit" warning appears, so a
// block switched off has to shrink it — otherwise the toolbar goes on
// budgeting for ten attribute rows it is not printing and tells the operator
// to halve a page that would have fitted.
const { cardHeightMm, rowsThatFit, typeScale } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(sheetSrc, 'const PAGE_WIDTH_MM', 'const WIDE_RATIO')
    + 'export { cardHeightMm, rowsThatFit, typeScale };'));

const t12 = typeScale(12);
const whole = cardHeightMm(12, true, t12);
is(cardHeightMm(12, true, t12, { checklist: true, details: true }) === whole,
   true, 'both blocks on is the height the sheet has always worked out');
is(cardHeightMm(12, true, t12, { checklist: false }) < whole, true,
   'dropping the checklist makes the card shorter');
is(cardHeightMm(12, true, t12, { details: false }) < whole, true,
   'and so does dropping the attribute rows');
is(cardHeightMm(12, true, t12, { colorways: false }) < whole, true,
   'and the colours');
is(rowsThatFit(5, false, typeScale(5),
               { checklist: false, details: false })
   >= rowsThatFit(5, false, typeScale(5)), true,
   'a shorter card never fits fewer rows on the page');

// The toolbar. Two boxes, both on unless the URL says otherwise — an old
// link has to print the sheet it always printed.
is(/label="Tracking Admin"/.test(sheetSrc) && /label="Details"/.test(sheetSrc), true,
   'the toolbar offers Tracking Admin and Details');
is(/checklist: params\.get\('checklist'\) !== '0'/.test(sheetSrc)
   && /details: params\.get\('details'\) !== '0'/.test(sheetSrc), true,
   'both default to on, and off is carried in the URL');
// The toolbar is display:none when printing, so a choice held in React
// state would be unreachable from the printed sheet AND from a shared link.
is(/next\.set\(key, '0'\)/.test(sheetSrc), true,
   'turning one off writes the URL rather than component state');

// And the card obeys. The checklist goes by being handed no steps; the
// attribute rows have a prop of their own.
is(/steps=\{blocks\.checklist \? steps : \[\]\}/.test(sheetSrc), true,
   'an unticked Checklist hands the card an empty step list');
is(/details=\{blocks\.details\}/.test(sheetSrc), true,
   'and Details is passed straight through');
is(/\{steps\.length > 0 && \(/.test(card), true,
   'the card draws no checklist block at all for an empty list');
is(/\{attrs\.length > 0 && \(\n\s*<dl className="sheet-attrs">/.test(card), true,
   'and the attribute rows are gated on the prop, through `attrs`');
is(/^\s*details = true,$/m.test(card), true,
   'which defaults to on, so the Matrix screen is untouched');

console.log('\n-- the channel is on the number, and only there --');
// The sales sheet carried a 000 ONLY / SY ONLY / BOTH pill under every
// photo as well as colouring the number above it. The same fact twice,
// and the pill cost a row of height on a card that has to fit A4.
is(/sheet-chan/.test(card), false, 'no channel pill under the photo');
is(/sheet-chan|sheet-badges/.test(cssSrcEarly), false,
   'and nothing left in the stylesheet to draw one');
// Which only works while the number is still coloured.
is(/const className = `sheet-index\$\{tone \? ` idx-\$\{tone\}` : ''\}`;/
   .test(card), true, 'the number carries the channel instead');
// A printer drops background colour by default, and the colour IS the
// message now — the pill used to be in this list.
is(/\.sheet-index\[class\*="idx-"\], \.sheet-key \{/.test(cssSrcEarly), true,
   'and prints in colour rather than coming out blank');
// BOTH was the one thing the pill said that the number does not, so the
// legend has to say what no colour means.
is(/No colour: BOTH, or the workbook did not say which\./.test(sheetSrc), true,
   'the key says what an uncoloured number means');

console.log('\n-- one season, chosen once --');
// The season is asked for at the front door and every screen takes it from
// there. Two things can go quietly wrong: the letter stops choosing a
// palette, and a page stops reading the chosen season — both of which look
// like "it just does not do that any more" rather than an error.
const seasonSrc = fs.readFileSync('frontend/src/season.js', 'utf8');
const { SEASON_WORD, seasonTheme, seasonName } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(seasonSrc, 'export const SEASON_WORD', 'export const readSeason')));

is(seasonTheme('S27'), 'spring', 'an S season is spring');
is(seasonTheme('F29'), 'fall', 'an F season is fall');
is(seasonTheme('s27'), 'spring', 'and the letter is read either way round');
// Not a default: with no season the app wears its own colours, and a code
// nobody planned for must not be given a palette at random.
is(seasonTheme(''), '', 'no season is no palette');
is(seasonTheme('X27'), '', 'and neither is a letter that means nothing here');
is(seasonName('S27'), 'SPRING 27', 'S27 reads as SPRING 27');
is(seasonName('F29'), 'FALL 29', 'F29 reads as FALL 29');
is(seasonName('X27'), 'X27', 'an unknown letter keeps its own code');
is(seasonName(''), '', 'and nothing chosen says nothing');

// One list of the two words. The printed sheet had its own copy.
const psSrc = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');
is(/const SEASON_NAMES = SEASON_WORD;/.test(psSrc), true,
   'the print sheet takes the season words from season.js');
is(SEASON_WORD.S === 'SPRING' && SEASON_WORD.F === 'FALL', true,
   'which are the capitals paper wants');

// The palette is tokens, not new rules: a season redefines what the rest of
// the stylesheet already reads, so screens written before this follow it.
const cssSrc = fs.readFileSync('frontend/src/styles.css', 'utf8');
for (const theme of ['spring', 'fall']) {
  is(new RegExp(`:root\\[data-season="${theme}"\\] \\{`).test(cssSrc), true,
     `${theme} is a block of token overrides on :root`);
  // Was --hero-bg, the season panel's own ground. The panel went on
  // 1 Dec; the band is what states the palette now, and every screen
  // wears it rather than one box on the front door.
  is(new RegExp(`:root\\[data-season="${theme}"\\][^}]*--band-dark:`).test(cssSrc),
     true, `and ${theme} sets the band every page wears`);
  is(new RegExp(`:root\\[data-season="${theme}"\\][^}]*--accent-rgb:`).test(cssSrc),
     true, `and the accent every tinted rule is mixed from`);
}
// Which only works while the dozen tinted rules read the token. A literal
// green left behind stays green in a fall season, on one control.
is(/rgba\(47, 107, 92/.test(cssSrc), false,
   'no rule mixes the old green by hand any more');
is(/var\(--band-dark\)/.test(cssSrc), true,
   'and the dark header reads a token too');

// The front door. The cards are not drawn before a season is chosen —
// every one of them opens a screen that would only ask again.
const seasonHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
is(/\{season && \(\n\s*<main className="home-main">/.test(seasonHome), true,
   'the boards appear once a season is chosen');
is(/onChange=\{\(e\) => writeSeason\(e\.target\.value\)\}/.test(seasonHome), true,
   'and the picker writes it where every page reads it');
// One place says where a board opens, so the card and the search box's
// Enter key cannot disagree.
is(/const hrefFor = \(\{ sheet, page \}\) => \(\n\s*page \|\| \(`\/matrix\?season=\$\{encodeURIComponent\(season\)\}`/
   .test(seasonHome), true,
   'and each sheet card carries the season in the address as well');

// The four sheets of the Matrix are four cards, not one card called
// "Matrix" with the sheets hidden behind it — the name of the cabinet
// instead of what is in it was the objection to the old dashboard.
const boardsSrc = fs.readFileSync('frontend/src/boards.js', 'utf8');
// Read with the commented-out boards taken out: Spec & Pola is hidden, not gone.
const boardsLive = boardsSrc.replace(/^\s*\/\/.*$/gm, '');
const HOME_SHEETS = [...boardsLive.matchAll(/sheet: '([a-z0-9]*)', label: '([^']+)'/g)]
  .map((m) => [m[1], m[2]]);
is(HOME_SHEETS, [['', 'Master'], ['syav', 'SY-AV'], ['000av', 'Rep Color'],
                 ['rep', 'Placement'], ['shoot', 'Shoot Matrix'], ['pricing', 'Pricing']],
   'the front door lists every sheet the Matrix shows');
is(/<Route path="\/shoot-matrix" element=\{<Navigate to="\/matrix\?sheet=shoot" replace \/>\} \/>/
   .test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true, 'and the address Shoot waited at goes to it');
// Which only works while those ids are the ones the Matrix answers to.
is(HOME_SHEETS.map(([id]) => id || 'master')
   .filter((id) => !new RegExp(`'${id}'`).test(syMx.match(/const SHEETS = \[[^\]]+\]/)[0])),
   [], 'and every one of them is a sheet the Matrix page knows');
is(/<h2 className="home-section-title">\n\s*Matrices\{resetFor\('matrices'\)\}/
   .test(seasonHome), true, 'under a heading of their own');

// ---- the front door is a bar and then the boards ----
// Her note was about THIS page, not the Matrix: a 96px band, a 280px
// season panel and 44px of padding before the first card, and an 880px
// column of boards on a 1920px screen.
is(/<header className="band home-bar">/.test(seasonHome), true,
   'the front door opens with one bar');
is(/className="season-hero"/.test(seasonHome), false,
   'the season panel is gone');
is(/\.season-hero/.test(cssSrc), false, 'and its rules with it');
// Its one fact — which season — is in the picker, named in full.
const homeBar = cut(seasonHome, '<header className="band home-bar">', '</header>');
is(/<select className="input home-bar-season"/.test(homeBar), true,
   'the season is in the bar');
is(/<option key=\{c\} value=\{c\}>\{seasonName\(c\)\}<\/option>/.test(homeBar),
   true, 'and named in full there — FALL 27, not F27');
is(/className="home-find"/.test(homeBar), true, 'the search is in the bar too');
// The icon is drawn over the field, so the field has to leave room for
// it. `.home-bar .input` sets the bar's padding and outweighs
// `input.home-find-input`, which is how the placeholder ended up
// printed over the magnifier.
is(/\.home-bar input\.home-find-input \{ padding-left: 30px; \}/
   .test(cssSrc), true, 'and leaves room for its own magnifier');
// Re-aimed on 10 Dec 2026 — see "the view switch on every page".
is(/<BandRight viewSwitch=\{false\} \/>/.test(homeBar), true,
   'and so is who you are, with the way out inside it');
// Full width: the 880px column was a reading measure applied to a wall
// of cards, and left 54% of a 1920px screen empty.
is(/\.home-section \{ width: 100%; margin: 0; \}/.test(cssSrc), true,
   'the boards run the full width');
// The footer said the name of the company under a page whose top line
// carries it.
is(/home-foot/.test(seasonHome), false, 'and nothing is parked at the foot');

// ---- the front door opens on a season ----
// Nobody comes here to pick S25. The list arrives newest first and used
// to be reversed on the way in, which put the oldest season at the top
// and the one in hand eight rows down.
is(/const options = seasons \|\| \[\];/.test(seasonHome), true,
   'the newest season is the first in the list');
// Turned round on 28 Dec 2026. It was "the third one down", because the
// newest codes are made before the work reaches them; then S29 was made
// and the third one down was S28, with 3 styles in it. Now it is the
// newest with real work in it, run here against the list as it stood.
{
  const from = fs.readFileSync('frontend/src/season.js', 'utf8');
  const opening = new Function(`${cut(from, 'export const IN_WORK', 'export const readSeason')
    .replace(/export /g, '')}\nreturn openingSeason;`)();
  const list = (...rows) => rows.map(([code, styles]) => ({ code, styles }));
  is(opening(list(['S29', 3], ['F28', 1], ['S28', 3], ['F27', 207], ['S27', 224])), 'F27',
     'the page opens on the newest season with real work in it');
  is(opening(list(['S29', 3], ['F28', 1], ['S28', 3])), 'S28',
     'or the third one down, when none has');
  is(opening([{ code: 'S29' }, { code: 'F28' }, { code: 'S28' }, { code: 'F27' }]), 'S28',
     'and when an older server does not say how many');
  is(opening(list(['F27', 2])), 'F27', 'or the oldest there is, when there are not three');
  is(opening([]), '', 'and none, when there are none');
}
is(/writeSeason\(openingSeason\(m\.seasons\), \{ fade: false \}\)/.test(seasonHome), true,
   'and the front door asks for it');
// An opening offer, not a reset: a season picked on purpose outlives a
// page load.
is(/if \(!readSeason\(\) && codes\.length\)/.test(seasonHome), true,
   'and only when nothing has been chosen');
// Nothing to fade FROM on a page that has just appeared.
is(/\{ fade: false \}/.test(seasonHome), true,
   'the opening season arrives without the colour wash');
is(/export const writeSeason = \(code, \{ fade = true \} = \{\}\) =>/
   .test(seasonSrc), true, 'which is a choice the writer can make');

// ---- the search box ----
// Ten boards is not a haystack, but the words people type for them are
// not the words on them: "photos" is Shoot and "price" is Pricing.
const { boardHit, matchBoards, orderBoards, moveBoard,
        MATRICES: BOARDS, DESIGN: DESIGN_BOARDS, PHOTO_ROW,
        INDEXES: INDEX_BOARDS } = await import(
  'data:text/javascript,' + encodeURIComponent(boardsSrc));
const hits = (q) => [...matchBoards(BOARDS, q), ...matchBoards(DESIGN_BOARDS, q),
                     ...matchBoards(PHOTO_ROW, q),
                     ...matchBoards(INDEX_BOARDS, q)].map((b) => b.label);

// Four rows since 9 Dec 2026. Spec & Pola left Misc. for Design — it was
// never a list you work through — and Release Plan left it for Planning,
// a row about when things happen rather than what they are. Spec & Pola's
// button is commented out since 22 Dec 2026 ("hide the button ... just dont
// delete it"), so it is not offered; its page still is (App.jsx, /spec).
// Three rows since 29 Dec 2026, in the order the work goes, and HD Automations
// between them since 2 Jan 2027: Planning is gone,
// and Tracking Admin, Margins and Browse are hidden the way Spec & Pola is.
is(hits(''), ['Master', 'SY-AV', 'Rep Color', 'Placement', 'Line Sheet',
              'Shoot Matrix', 'Pricing', 'Historical', 'Summary', 'Playground',
              'Color Board', 'Base Bodies', 'Color Sequence', 'Time Test', 'ProtoTap',
              'Photo Station',
              'IM', 'Parameter', 'Salesforce Sync', 'Release Plan', 'Master Data'],
   'an empty box shows every board, in its own order');
is(hits('salesforce'), ['Salesforce Sync'], 'and its name finds it alone');
// Both, and rightly: SY-AV is the availability sheet for the shop, and
// 'shopify' carries the word.
is(hits('shop'), ['SY-AV', 'Salesforce Sync'],
   'and the word for where it sends finds it beside the sheet of what is in'
   + ' the shop already');
// 7 Dec 2026: the scratch board left the Matrix screen and became one of
// these. Last in the row, because it is the one that is not a sheet.
is(hits('scratch'), ['Playground'], 'and "scratch" finds the playground');
is(hits('arrange'), ['Playground'], 'as does the word it is opened to do');
is(hits('pola'), [], 'and "pola" finds nothing while the spec sheets are hidden');
is(hits('grading'), [], 'nor does the word the sizes come from');
is(/\n\s*\/\/ \{ page: '\/spec', label: 'Spec & Pola',/.test(fs.readFileSync('frontend/src/boards.js', 'utf8')), true,
   'Spec & Pola is commented out, not deleted');
is(/path="\/spec"/.test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true,
   'and its page is still there to come back to');
is([hits('margin'), hits('browse'), hits('checklist')], [[], [], []], 'nor do the three cards hidden on 29 Dec');
for (const [page, label] of [['browse', 'Browse'], ['margins', 'Margins'], ['checklist', 'Tracking Admin']]) {
  is(new RegExp(`\\n\\s*// \\{ page: '/${page}', label: '${label}',`).test(boardsSrc)
     && fs.readFileSync('frontend/src/App.jsx', 'utf8').includes(`path="/${page}"`), true,
     `${label} is commented out, and its page still opens`);
}
is(hits('photos'), ['SY-AV', 'Rep Color', 'Shoot Matrix'],
   'a word nobody can see on a card still finds it');
// Photo Station (2 Jan 2027): an app installed on a computer. The card opens a
// page in PDM and never GitHub: most of the company has no account there.
is([hits('download'), hits('install'), hits('unduh')], [['Photo Station'], ['Photo Station'], ['Photo Station']],
   '"download", "install" and "unduh" find the photo app');
is(PHOTO_ROW.every((b) => fs.readFileSync('frontend/src/App.jsx', 'utf8').includes(`path="${b.page}"`)), true,
   'its card has a page of its own, so Enter opens it too');
is(/<h2 className="home-section-title">\n\s*HD Automations\{resetFor\('photos'\)\}/.test(seasonHome)
   && /\{photos\.map\(\(\{ page, label \}\) => \(\n\s*<Link key=\{label\} \{\.\.\.dragFor\('photos', label\)\} to=\{page\}>/.test(seasonHome),
   true, 'under HD Automations, drawn from the list');
is(hits('price'), ['Pricing'], 'and "price" finds Pricing');
// Both, and rightly: "sales" is inside "salesforce", and somebody typing
// it could mean either the figures or the shop.
// And Placement, which was called Sales Rep.
is(hits('sales'), ['Placement', 'Historical', 'Salesforce Sync'],
   'and "sales" the sales matrix — and the Salesforce list, which contains it');
is(hits('reps'), ['Placement'], 'and "reps" finds the reps\' sheet');
is(hits('historical'), ['Historical'],
   'while the word that is only one of them finds only that one');
is(hits('000'), ['Rep Color'], 'a number is a word like any other');
// Colour and color: the board is spelled one way and asked for both.
// The AV sheets answer too, and should — they are grids of colours.
is(hits('colour'), ['SY-AV', 'Rep Color', 'Color Board', 'Color Sequence'],
   'colour finds the colour board and the sheets of colours');
is(hits('COLOR'), ['SY-AV', 'Rep Color', 'Color Board', 'Color Sequence'],
   'in any case, either spelling');
is(hits('swatches'), ['Color Board'], 'and a word only it owns finds it alone');
// Two words narrow. Widening on the second word would make every extra
// keystroke bring MORE back, which is the opposite of searching.
is(hits('av wholesale'), ['Rep Color'], 'a second word narrows rather than widens');
is(hits('zzz'), [], 'and nothing is nothing, not everything');
is(boardHit({ label: 'Shoot' }, 'shoot'), true,
   'a board with no words of its own still answers to its name');

// ---- Browse ----
// Its card was in this row until 29 Dec 2026. The page is still there.
is(/<h2 className="home-section-title">[\s\S]{0,400}?IM\{resetFor\('indexes'\)\}/
   .test(seasonHome), true, 'the IM row is under a heading of its own');
// Drawn from the list, not written out: a hand-written card can point
// somewhere the search box's Enter key does not.
is(/\{indexes\.map\(\(\{ page, label, soon \}\) => \{\n\s*const drag = dragFor\('indexes', label\);\n\s*return \(\n\s*<Link key=\{label\} \{\.\.\.drag\} to=\{page\}/
   .test(seasonHome), true, 'the card is the board, not a copy of it');
// This pinned `...colour` until 12 Dec 2026 — the name `design` had before
// 9 Dec. Nothing by that name is defined any more, so Enter threw and
// opened nothing; a test that reads the source could not tell. Every row
// of cards on the page is counted, or a search that leaves one card in
// Design would be opened as if it had left none.
is(/const only = \[\.\.\.matrices, \.\.\.design, \.\.\.photos, \.\.\.indexes\];/.test(seasonHome),
   true, 'and Enter can open it like any other');
is(/const (matrices|design|photos|indexes) = orderBoards\(/g.test(seasonHome)
   && ['matrices', 'design', 'photos', 'indexes'].every((n) => (
     new RegExp(`const ${n} = orderBoards\\(`).test(seasonHome))), true,
   'and every list it counts is one the page really has');
// The section it is in is its own: gated on the wrong list, typing
// "swatches" would show Browse and typing "browse" would hide it.
is(/\{indexes\.length > 0 && \(\n\s*<section className="home-section">\n\s*<h2 className="home-section-title">/
   .test(seasonHome), true, 'and the section appears when IT matched');

// And it opens in the season that was chosen, not in all of them at
// once: the style being looked up is nearly always in the season being
// worked on, and "find me that one from two years ago" still has its
// own option.
const browseSrc = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');
is(/const season = useSeason\(\);/.test(browseSrc), true,
   'Browse reads the chosen season');
const startsAtSeason = browseSrc.match(
  /useState\(\n?\s*\{ season, q: '',[^}]*\}\)/g) || [];
is(startsAtSeason.length > 0, true, 'and starts its filter there');
is(startsAtSeason.length, 2, 'both the filter and what the export sends');
is(/<option value="">All seasons<\/option>/.test(browseSrc), true,
   'with every season still one pick away');
// Picking a season on Browse is picking the season: leaving it local
// would put the page and the band in different seasons.
is(/if \(code\) writeSeason\(code\);/.test(browseSrc), true,
   'and picking another one moves the whole app to it');
// All seasons means no season, and the colours say so: a list spanning
// every season under one season's palette is the page contradicting
// itself. The chosen season survives it — only the paint comes off.
is(/applySeasonTheme\(filters\.season \? readSeason\(\) : '', true\);/
   .test(browseSrc), true,
   'All seasons drops to the colours of the front door before a season');
is(/return \(\) => applySeasonTheme\(readSeason\(\), true\);/.test(browseSrc),
   true, 'and leaving Browse puts the season back on');
is(/writeSeason\(''\)/.test(browseSrc), false,
   'without ever unchoosing the season itself');

// The band is the wordmark and nothing else. Commented-out links still
// read as links to a regex, so the comments come out first.
const liveBand = cut(browseSrc, '<div className="band-row">', '</header>')
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
is(/band-link/.test(liveBand), false,
   'and its band is the wordmark, not the whole app again');

// ---- the boards are dragged into an order ----
// Per browser, not per team: the running order of a collection is a
// decision people make together, but which door you reach for first is
// personal, and nobody should find their front door rearranged.
const labelsOf = (list) => list.map((b) => b.label);
is(labelsOf(orderBoards(BOARDS, null)), labelsOf(BOARDS),
   'no saved order leaves the boards as boards.js lists them');
is(labelsOf(orderBoards(BOARDS, ['Placement', 'Master'])).slice(0, 2),
   ['Placement', 'Master'], 'a saved order is applied');
// A board added to the app after somebody saved an order is not in it.
is(labelsOf(orderBoards(BOARDS, ['Placement'])).slice(0, 2), ['Placement', 'Master'],
   'and a board the order has never heard of follows, in its own order');
// On a list of its own, not on BOARDS: the calls above would have
// reordered that one already, and a sort that is checked against what
// an earlier sort left is a sort checked against itself.
const untouched = [{ label: 'a' }, { label: 'b' }, { label: 'c' }];
orderBoards(untouched, ['c', 'a']);
is(labelsOf(untouched), ['a', 'b', 'c'],
   'sorting does not reorder the source list');

is(moveBoard(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b'], 'a card drops where it is dropped');
is(moveBoard(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a'], 'in either direction');
is(moveBoard(['a', 'b', 'c'], 'a', 'a'), ['a', 'b', 'c'], 'onto itself is no move');
is(moveBoard(['a', 'b', 'c'], 'z', 'a'), ['a', 'b', 'c'],
   'and a drop it cannot read changes nothing');

// Within a section. Dragging Shoot into Misc. would make the headings
// lie, and the headings are what the sections are for. A row that took a
// card from any other one was built on 10 Dec 2026 and reverted the same
// day, so this is the whole rule again.
is(/if \(!held \|\| held\.section !== section \|\| held\.label === label\) return;/
   .test(seasonHome), true, 'a card cannot leave its section');
// Searching narrows the cards, so a drop two places along in a filtered
// list lands somewhere else once the box is cleared.
is(/const sorting = find\.trim\(\) === '';/.test(seasonHome), true,
   'and cannot be dragged at all while the search is narrowing them');
is(/const dragFor = \(section, label\) => \(sorting \? \{/.test(seasonHome), true,
   'which is what hands the card its drag');
// This browser's, and written when the card lands rather than as it
// moves.
is(/const ORDER_KEY = 'im-master:home-order';/.test(seasonHome), true,
   'the order is remembered in this browser');
is(/setOrder\(next\);\n\s*writeOrder\(next\);/.test(seasonHome), true,
   'and saved when the card lands');
// A reset on an untouched section is a button that does nothing.
is(/const resetFor = \(section\) => \(order\[section\] \? \(/.test(seasonHome),
   true, 'and a section that has been moved says so, with a way back');

// Which the page then draws, or says it cannot.
is(/const matrices = orderBoards\(matchBoards\(MATRICES, find\), order\.matrices\);/
   .test(seasonHome), true, 'the front door draws what matched');
is(/\{matrices\.length \+ design\.length \+ photos\.length \+ indexes\.length === 0 && \(/
   .test(seasonHome), true, 'and says so when nothing did');
// Typing a name and pressing Enter opens it, but only when one is left:
// Enter on three matches would be a guess.
is(/if \(only\.length !== 1\) return;/.test(seasonHome), true,
   'Enter opens the board only when one is left');
// auto-fit would collapse the columns nothing is in, which stretches a
// lone card — the Colour section — across the whole page.
is(/grid-template-columns: repeat\(auto-fill, minmax\(220px, 1fr\)\)/.test(cssSrc),
   true, 'a section of one card still fills one column, not the row');

// A picture of the sheet rather than an icon: the shapes are what tell
// them apart, so a card with no drawing is a card with nothing on it.
const thumbSrc = fs.readFileSync('frontend/src/components/SheetThumb.jsx', 'utf8');
is(/<span className="thumb-frame"><SheetThumb sheet=\{art\} \/><\/span>/
   .test(seasonHome), true, 'each card shows a miniature of its sheet');
// Every card names its drawing, and every drawing named exists. A card
// whose art is missing is a card with nothing on it.
const HOME_ART = [...boardsLive.matchAll(/\{ art: '([a-z0-9]+)'/g)].map((m) => m[1]);
is(HOME_ART.length, 10, 'all ten cards name a drawing');
// Anchored to the start of a line: a bare `name:` also matches the prose
// in a comment above the art, which let a renamed drawing pass.
is(HOME_ART.filter((id) => !new RegExp(`^\\s*'?${id}'?:`, 'm').test(thumbSrc)),
   [], 'and every one of those drawings exists');
// The two rules are what the Master sheet IS, and one of them is red.
is(/fill="var\(--danger\)"/.test(thumbSrc), true,
   'the red rule in the miniature is the red rule');

// ---- Sales Historical ----
// A matrix, and on the front door with the others, but its own screen:
// it asks for a period as well as a season, which is a form, not a tab.
const repSrc = fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8');
const cardSrc = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
is(/\{ art: 'sales', page: '\/report', label: 'Historical', was: \['Historical Matrix', 'Sales Historical'\],/
   .test(boardsSrc), true, 'Historical is a card in Matrices');
is(/sales: \(/.test(thumbSrc), true, 'with a miniature of its own');
// And it sits in the Matrix's own row of sheets, as a link: the row is
// how you get from one matrix to another, and this one is elsewhere.
is(/<Link to="\/report" className="card-title tab"/.test(syMx), true,
   'and stands in the Matrix tab row beside Shoot');
// In that row the underline means "the one you are on", so the link must
// not come with the browser's.
is(/\.card-title\.tab \{[^}]*text-decoration: none;/.test(cssSrcEarly), true,
   'and wears no underline of its own');
// And the row is the same row from the other side, so the last tab is
// not a one-way door.
is(/<span className="card-title tab on">Historical<\/span>/.test(repSrc),
   true, 'the row is on its own page too, with itself as the current one');
is((repSrc.match(/\['[a-z0-9]*', '[^']+'\]/g) || []).length, 6,
   'listing the six sheets back');
// ---- a note that is a paragraph ----
// One of F27's notes is three sentences. Printed on a 160px card it
// is three times the height of the photo, and every card in that row
// grows to match it.
is(/const LONG_NOTE = 64;/.test(cardSrc), true,
   'a note past about two lines is folded away');
is(/<span className="sheet-note-line">\{s\.notes\}<\/span>/.test(cardSrc), true,
   'the card keeps one line of it');
is(/\{noteShown \? 'less' : 'see more'\}/.test(cardSrc), true,
   'with a way to read the rest');
is(/<div className="sheet-note-panel is-read" role="note"/.test(cardSrc), true,
   'which opens beside the card, where the editor writes them');
// The last column has no room to its right.
is(/box\.right \+ PANEL_PX > window\.innerWidth/.test(cardSrc), true,
   'and opens the other way when there is no room for it');
is(/\.sheet-card\.note-left \.sheet-note-panel \{/.test(cssSrc), true,
   'which the stylesheet knows how to do');
// On paper there is nothing to click, and a sentence cut in half is
// worse than a tall card.
const printNote = cut(cssSrc, '/* The whole note, and no button to open it',
                      '.sheet-note-more, .sheet-note-panel { display: none; }');
is(/\.sheet-note-line \{ white-space: normal; overflow: visible; \}/
   .test(printNote), true, 'but paper gets the whole note');
is(/\.sheet-note\.is-long \{ display: block; \}/.test(printNote), true,
   'laid out as a paragraph, not a line with a button missing from it');

// ---- the sheet is on the page ----
// It took a click on Preview to see a single figure: the form filed a
// report and the print layout was where you found out what it said.
// The note strip is the Matrix's: SEND TO PB said nothing about sales (28 Dec 2026).
is(/<SheetCard[\s\S]{0,260}notes=\{false\}/.test(repSrc)
   && /notes=\{view !== 'sales'\}/.test(fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8')), true,
   'Sales Historical shows no notes, on the screen or on paper');
is(/view="sales"/.test(repSrc), true,
   'Sales Historical draws the sales cards itself');
is(/<SheetCard\n/.test(repSrc), true, 'with the same card the printer prints');
// The figures are the period's, so the period is in the question asked.
is(/api\.matrix\(\{ season, collection: scope, start_date: from, end_date: to \}\)/
   .test(repSrc), true, 'asking for the dates in the form');
is(/\}, \[season, scope, from, to, stamp\]\);/.test(repSrc), true,
   'and asking again whenever one of them moves');
// A date field reports every half-typed year on the way to a real one.
is(/\}, 300\);/.test(repSrc), true, 'debounced, so a typed date is one query');
// Blanking the sheet while the new figures come would mean typing the
// period over an empty page, which is the Preview click again.
is(/setBusy\(true\);/.test(repSrc) && !/setSheetRows\(null\)/.test(repSrc),
   true, 'the figures that are up stay up while the next ones load');
// Run pulls from Salesforce and Shopify; the sheet has to re-read after.
is(/setStamp\(\(n\) => n \+ 1\);/.test(repSrc), true,
   'and a Run puts what it fetched on screen without a reload');
// One rule, two sheets: a card cannot be green here and plain on paper.
is(/export const repeatVerdict = /.test(cardSrc), true,
   'the repeat colouring lives with the card');
is(/repeatVerdict/.test(sheetSrc) && !/^const verdict = /m.test(sheetSrc), true,
   'and the printed sheet marks with that one, not a copy');
is(/repeatVerdict\(r\.repeats_next, sum\(r, 'sy'\), sales\.threshold\)/
   .test(repSrc), true, 'as does the screen, from the same thresholds');
// Every filter the sheet applies is on the page. The scope is seeded
// from the last run, so a report filed against AMERICANA was filtering
// F27 to nothing with no field to show for it.
is(/<select className="input mx-bar-coll" value=\{sales\.collection\}/
   .test(repSrc), true,
   'the collection the sheet is filtered to is on screen, not a secret');
is(/collections_by_season\?\.\[season\]/.test(repSrc), true,
   'listing this season\u2019s collections, as the Matrix does');
is(/if \(scope && !collections\.includes\(scope\)\) \{/.test(repSrc), true,
   'and a collection the new season does not have is dropped, not kept');
// ---- and the same bar ----
// It is one of the six sheets, so it carries the row that gets between
// them, and the two pickers that say which styles. What is left on the
// page is this screen's own question: over which weeks, and above what.
is(/<header className="band mx-bar">/.test(repSrc), true,
   'Sales Historical wears the Matrix bar');
const repBar = cut(repSrc, '<header className="band mx-bar">', '</header>');
is(/className="mx-sheets"/.test(repBar) && /mx-bar-season/.test(repBar)
   && /mx-bar-coll/.test(repBar), true,
   'with the sheets, the season and the collection in it');
is(/<Field label="Sales period"/.test(repSrc), true,
   'and the period still on the page, which is what this screen asks');
is(/<main className="page page-wide">/.test(repSrc), true,
   'the sheet runs the full width here too');

// Empty means two different things, and the page is allowed to say which.
is(/These dates have not been pulled yet/.test(repSrc), true,
   'a window nobody fetched says so rather than showing nothing');

// No status pills either — 1 Dec 2026. Draft, submitted, approved and
// rejected is a workflow nobody here runs: nobody sends a sales sheet
// for approval, so four of the five always matched nothing and the
// fifth was every row. The statuses themselves stay on the rows.
is(/rep-filters/.test(repSrc), false, 'the status filter row is gone');
is(/\['draft', 'submitted', 'approved', 'rejected'\]/.test(repSrc), false,
   'and the list that fed it with it');
is(/\.rep-filters/.test(cssSrc), false, 'and its CSS, which nothing else used');
// Which means the list is asked for once, not on every pill.
is(/useEffect\(\(\) => \{ load\(\); \/\* eslint-disable-line \*\/ \}, \[\]\);/
   .test(repSrc), true, 'the reports load once, with nothing to re-ask for');

// One kind now. The page was the general report desk and only ever ran
// this; a tab bar over one tab, and a Kind picker with one answer, are
// both ways of asking a question that has none.
is(/const KIND = 'sales history';/.test(repSrc), true,
   'the page makes one kind of report');
is(/all\.filter\(\(r\) => r\.kind === KIND\)/.test(repSrc), true,
   'and lists that kind only');
is(/role="tablist"/.test(repSrc), false, 'with no tab bar over one tab');
is(/const KINDS = /.test(repSrc), false, 'and no Kind to choose');
// The season is the app's, like everywhere else — picked here as on the
// Matrix, with no local copy, so choosing one moves the whole app. The
// PERIOD is this page's own question, which is why it keeps its screen.
is(/const season = useSeason\(\);/.test(repSrc), true,
   'the season is the app\u2019s, not a second one');
is(/onChange=\{\(e\) => writeSeason\(e\.target\.value\)\}/.test(repSrc), true,
   'and the picker on the form writes it');
is(/<SeasonTag \/>/.test(repSrc), false,
   'so the band does not say it a second time');
is(/label="Sales period"/.test(repSrc), true, 'the period is asked for here');

// Painted on <html> from App, in a layout effect: an ordinary effect paints
// after the first frame, which is a flash of the wrong season every load.
const seasonApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
is(/useLayoutEffect\(\(\) => \{ applySeasonTheme\(season\); \}, \[season\]\);/
   .test(seasonApp), true, 'the theme is applied before the first paint');

// The pages do not ask any more. Each reads the one season the app is
// pointed at — three pickers for one question was the thing being removed,
// so a Season field coming back on any of them undoes this.
const seasonMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const seasonChk = fs.readFileSync('frontend/src/pages/Checklist.jsx', 'utf8');
const seasonDs = fs.readFileSync('frontend/src/pages/Design.jsx', 'utf8');
for (const [name, page] of [['the Matrix', seasonMx], ['the checklist', seasonChk],
                            ['the design sheets', seasonDs]]) {
  is(/const season = useSeason\(\);/.test(page), true,
     `${name} reads the chosen season`);
}
// Each page says its season exactly once: the Matrix in its own picker —
// on the sheet because that is where seasons are compared — and the
// others in the band, where the tag is also the way to change it.
// In the bar since 1 Dec, unlabelled: a select showing F26 over the word
// "Season" spends a line naming what the value already says.
is(/<select className="input mx-bar-season" value=\{season\}/.test(seasonMx), true,
   'the Matrix picks the season on the sheet');
is(/aria-label="Season"\n\s*title=\{seasonName\(season\) \|\| 'Choose a season'\}/
   .test(seasonMx), true,
   'and with no label beside it, says which season that is in its title');
// Picking it here moves the whole app, not this page: the point of the
// front door's one season is that the next screen opens where this one
// was left.
is(/const chooseSeason = \(code\) => writeSeason\(code\);/.test(seasonMx), true,
   'and moves the whole app with it');
is(/const chooseSeason = \(code\) => writeSeason\(code\);/.test(seasonMx), true,
   'and picking there moves the whole app, with no local copy to drift');
is(/<SeasonTag \/>/.test(seasonMx), false,
   'so the band does not say it a second time');
for (const [name, page] of [['the checklist', seasonChk],
                            ['the design sheets', seasonDs]]) {
  is(/<Field label="Season"/.test(page), false,
     `${name} has no Season picker of its own`);
  is(/<SeasonTag \/>/.test(page), true,
     `and says which season it is showing in the band`);
}
// A link still beats the remembered season — somebody sending
// /matrix?season=F29 means F29 — and it is adopted rather than held on the
// page, so the band and the sheet cannot disagree.
for (const [name, page] of [['the Matrix', seasonMx], ['the design sheets', seasonDs]]) {
  is(/const fromLink = params\.get\('season'\);\n\s*if \(fromLink && fromLink !== readSeason\(\)\) writeSeason\(fromLink\);/
     .test(page), true, `a link into ${name} moves the whole app to its season`);
  is(/useLayoutEffect\(\(\) => \{\n\s*const fromLink/.test(page), true,
     'before the first paint, so nothing shows the old season and swaps');
}

// Adding a season went with the picker. The front door is the only screen
// that lists the seasons now, so it is the only one that can make one.
// In a dialog of its own since 15 Dec 2026 (sections/NewSeason.jsx).
is(/<NewSeason codes=\{seasons \|\| \[\]\}/.test(seasonHome)
   && /\/\^\[SF\]\\d\{2\}\$\//.test(fs.readFileSync('frontend/src/sections/NewSeason.jsx', 'utf8')), true,
   'the front door is where a season is added, and checks the code');
is(/api\.addMeta\('season'/.test(seasonMx), false,
   'and the Matrix no longer adds one');
// A season remembered from months ago can have been deleted since, and a
// new style would carry a code with no row behind it.
const seasonEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/codes\.includes\(chosen\) \? chosen/.test(seasonEd), true,
   'a new style starts in the chosen season, if that season still exists');

// ---- the fade ----
// The app repaints when the season changes, and that is worth watching
// rather than blinking. The cost of the rule is why it is temporary: a
// permanent transition on `*` is paid for on every hover of every cell.
is(/:root\[data-season-shift\], :root\[data-season-shift\] \* \{/.test(cssSrc),
   true, 'the fade is one broad rule hung off an attribute');
is(/setTimeout\(\(\) => root\.removeAttribute\(SHIFT_ATTR\), SHIFT_MS\)/
   .test(seasonSrc), true, 'which season.js takes off again when it is done');
is(/export const applySeasonTheme = \(code, fade = false\) =>/.test(seasonSrc),
   true, 'and a page load does not fade: there is nothing to fade from');
is(/if \(next === readSeason\(\)\) return;/.test(seasonSrc), true,
   'nor does choosing the season that is already chosen');
is(/prefers-reduced-motion: reduce[\s\S]{0,160}data-season-shift[^}]*transition: none/
   .test(cssSrc), true, 'and nobody is made to watch it who asked not to');

// ---- the photo is never cropped, and opens ----
// 2 Dec 2026. Every garment frame filled its shape with `cover`, which on a
// photo carrying the front AND the back of a sweater — and 160px of frame to
// put the pair in — showed the middle of the two and the whole of neither.
console.log('\n-- the photo, whole and opened --');
const pvSrc = fs.readFileSync('frontend/src/components/PhotoViewer.jsx', 'utf8');
const pvCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const pvCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const pvPrice = fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8');
const pvMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');

// All four frames, because a garment cut off in one of them is cut off.
for (const frame of ['.sheet-photo img', '.style-photo img',
                     '.pmx-photo img', '.sy-shot img']) {
  const rule = new RegExp(`\\${frame.replace(' ', ' ')} \\{[^}]*object-fit: contain`);
  is(rule.test(pvCss), true, `${frame} shows the whole photo`);
  is(new RegExp(`\\${frame} \\{[^}]*object-fit: cover`).test(pvCss), false,
     'and crops nothing to fill its frame');
}
// The bars a contained photo leaves are white, because the shots are cut out
// on white and a grey bar reads as a fault in the card.
for (const frame of ['.sheet-photo', '.style-photo', '.pmx-photo', '.sy-shot']) {
  is(new RegExp(`\\${frame}:has\\(img\\) \\{[^}]*background: #fff`)
    .test(pvCss), true, `${frame} is white behind a photo`);
}

// Two stages. Stage one is the whole photo over the sheet; stage two fills
// the screen and zooms — and gets there from a click on stage one's photo.
is(/className="pv-shot"[\s\S]{0,160}onClick=\{\(\) => setFull\(true\)\}/
  .test(pvSrc), true, 'clicking the opened photo fills the screen');
is(/max-height: 78vh;[\s\S]{0,120}object-fit: contain/.test(pvCss), true,
   'and the first stage is bounded by the window, not cropped to a shape');
// The canvas is a multiple of the window with the photo contained in it, so
// the box has something to scroll. A transform would leave it believing
// there was nothing there.
is(/width: `\$\{zoom \* 100\}%`, height: `\$\{zoom \* 100\}%`/.test(pvSrc),
   true, 'the zoom is the canvas size, which is what makes it pannable');
is(/export const MAX_ZOOM = 6/.test(pvSrc), true, 'and it stops at 6x');
// The point under the pointer has to stay there, or zooming walks the
// garment off the edge of the screen.
is(/\(box\.scrollLeft \+ x\) \* by - x/.test(pvSrc), true,
   'a zoom holds the point under the pointer still');
// React registers wheel listeners as passive, so preventDefault inside an
// onWheel is refused and the page scrolls as well.
is(/addEventListener\('wheel', wheel, \{ passive: false \}\)/.test(pvSrc), true,
   'the wheel is attached by hand so it can stop the page scrolling');
// Escape steps back one stage rather than closing both.
is(/if \(full\) \{ setFull\(false\); setZoom\(1\); \} else onClose\(\);/
  .test(pvSrc), true, 'Escape leaves the screen before it leaves the photo');
// The card clips its own contents, so the viewer cannot be drawn inside it.
is(/createPortal\(view, document\.body\)/.test(pvSrc), true,
   'and it is drawn on the body, not in the card that clips');
is(/@media print \{\n\s*\.pv-back, \.pv-full \{ display: none/.test(pvCss),
   true, 'none of it belongs on paper');

// The frame already opened the style on a double-click, which is the gesture
// the team has. A single click that acted at once would fire on the first
// half of every one of them.
is(/waiting\.current = setTimeout\(\(\) => setShot\(photo\), DOUBLE_CLICK_MS\)/
  .test(pvSrc), true, 'a click waits to see whether a second one follows');
is(/clearTimeout\(waiting\.current\);\n\s*onDouble\(e\)/.test(pvSrc), true,
   'and the second one cancels it');
// Only where there is a photo: a frame with nothing in it has nothing to
// open, and the wait would be a quarter second of nothing happening.
is(/onClick: photo \?/.test(pvSrc), true, 'an empty frame does not wait at all');
for (const [what, file] of [['the Matrix card', pvCard],
                            ['the Pricing Matrix', pvPrice],
                            ['the SY-AV sheet', pvMx]]) {
  is(/usePhotoPeek\(\)/.test(file) && /<PhotoViewer /.test(file), true,
     `${what} opens its photos`);
}

// ---- nothing on /api/ answers without a token ----
// 2 Dec 2026. The guard covered WRITES only, so every GET on the
// internet-facing site served the whole range — photos, prices, sales — to
// anyone who knew the hostname. Found while answering "what is the URL for
// the SY-AV matrix in production": the answer worked with no token at all.
console.log('\n-- the API is closed --');
const gdMain = fs.readFileSync('backend/app/main.py', 'utf8');
const gdAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const gdSet = fs.readFileSync('backend/app/settings.py', 'utf8');
const gdRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const gdEnv = fs.readFileSync('.env.example', 'utf8');

// The method no longer decides whether the token is checked — the path does.
// The whole test, not its first line: an exemption written into the
// condition rather than into the two lists above would read as "guarded"
// and let a path straight through.
is(/guarded = \(path\.startswith\("\/api\/"\)\n\s*and not path\.startswith\(OPEN_PATHS\)\n\s*and path not in OPEN_EXACT\)/
  .test(gdMain), true,
   'every path under /api/ is guarded, and only the two lists are exempt');
is(/if request\.method in WRITE_METHODS and request\.url\.path\.startswith\("\/api\/"\)/
  .test(gdMain), false, 'and the old write-only test is gone');
// Exactly four ways in, because each one is a hole somebody has to justify.
// The third is an installer: the browser saves it itself and sends no token,
// so its address carries a ticket only an operator can be given.
is(/OPEN_PATHS = \("\/api\/auth\/", "\/api\/downloads\/file\/"\)/.test(gdMain), true,
   'signing in needs no token, or there is no way to start');
const gdDown = fs.readFileSync('backend/app/routers/downloads.py', 'utf8');
is(/def file\(name: str, ticket: str = ""\):\n\s*"""[^"]*"""\n\s*if not auth\.ticket_ok\(name, ticket\):\n\s*raise HTTPException\(403/
  .test(gdDown), true, 'an installer checks its ticket before anything else');
is((gdDown.match(/@router\.get\(/g) || []).length, 3, 'and of its three routes');
is((gdDown.match(/Depends\(auth\.require_operator\)/g) || []).length, 2,
   'the other two, which hand the ticket out, are for operators');
// The fourth is Photo Station's server asking whose ticket it was handed.
is(/OPEN_EXACT = \("\/api\/health", "\/api\/computers\/check"\)/.test(gdMain), true,
   'and the health check, which the dev banner reads before anybody signs in');
const gdPcs = fs.readFileSync('backend/app/routers/computers.py', 'utf8');
is((gdPcs.match(/@router\.\w+\(/g) || []).length, 2, 'connecting a computer is two routes');
is(/def connect\(payload: dict = Body\(\.\.\.\), who: dict = Depends\(auth\.require_writer\)\)/.test(gdPcs), true,
   'the yes is for somebody with an account, never a guest');
is(/auth\.unsealed\("connect", ticket\)[^]*hmac\.compare_digest\(challenge, said\["challenge"\]\)[^]*return \{"computer"/
  .test(gdPcs), true, 'and the open one answers only a ticket with its verifier');
const gdYes = fs.readFileSync('frontend/src/pages/PhotoStationConnect.jsx', 'utf8');
is((gdYes.match(/window\.location/g) || []).length, 1, 'the page sends the browser to one place');
is(/window\.location\.replace\(`http:\/\/127\.0\.0\.1:\$\{asked\.port\}\/connect\?/.test(gdYes), true,
   'which is this computer, whatever the address it was opened with says');
// A GET with no token is refused, which is the whole point.
is(/"Sign in to make changes" if writing\n\s*else "Sign in to read this"/
  .test(gdMain), true, 'a read with no token is refused like a write');

// The standing tokens: for a system that syncs, not a person at a browser.
is(/read_tokens: str = ""/.test(gdSet), true,
   'read-only tokens live in the environment');
is(/def read_token_entries\(self\) -> list\[str\]/.test(gdSet), true,
   'as a comma-separated list, one entry per consumer');
is(/hmac\.compare_digest\(sent, entry\.encode\(\)\)/.test(gdAuth), true,
   'compared in constant time, and as bytes so a non-ASCII token cannot throw');
is(/for entry in settings\.read_token_entries/.test(gdAuth), true,
   'every entry is compared rather than the label being looked up');
// Read-only means read-only: the token is refused on a write, not merely
// unlisted in the UI.
is(/"This token may only read"/.test(gdMain), true,
   'and one of them may never write');
is(/READ_TOKENS=/.test(gdEnv), true, 'the .env it goes in says so');

// What a syncing consumer needs to recognise a garment between seasons, and
// to know what it is looking at.
is(/s\.product_id, s\.status,/.test(gdRepo), true,
   'the matrix row carries the product and the status');

// ---- the font colour a colourway's name is written in ----
// 2 Dec 2026. The workbook's key, read off rows 2-6 of a printed page in
// the colours it writes them in: NEW COLOR green, REPEAT COLOR black,
// 000 ONLY COLOR pink, 000 REPEAT COLOR light pink. Two facts crossed, and
// until this day the app drew only the first of them — the pink pair was a
// hand pen somebody could point anywhere.
console.log('\n-- the colourway pen is read, not chosen --');
const penMod = await import('data:text/javascript,' + encodeURIComponent(
  // channel.js first, for effectiveChannel: penOf asks it what channel a
  // silent colour is on, and the answer is half the rule.
  chanSrc
  + cut(card, 'export const COLORWAY_ZONES', 'export const allowsZone')
    .replaceAll('export const', 'const')
  + cut(card, 'export const COLORWAY_MARKS', 'export const nextColorwayMark')
    .replaceAll('export const', 'const')
  + '\nexport { penOf, ZONE_PENS, NAME_PENS };'));
const { penOf: inkOf, ZONE_PENS: zonePens } = penMod;

// One garment, one colour, everything else held still.
const withColour = (opts) => ({
  whs_channel: opts.style ?? '',
  colorways: ['RED'],
  new_colorways: opts.fresh ? ['RED'] : [],
  colorway_zones: { RED: opts.zone || 'main' },
  colorway_channels: opts.colour ? { RED: opts.colour } : {},
  colorway_marks: opts.hand ? { RED: opts.hand } : {},
});

// Green and black: a colour on both channels, which is the common case.
is(inkOf(withColour({ fresh: true, colour: 'BOTH', style: 'BOTH' }), 'RED'),
   'green', 'a new colour on both channels is green');
is(inkOf(withColour({ colour: 'BOTH', style: 'BOTH' }), 'RED'), '',
   'and a repeat of one is plain black');
// The pink pair: the same question asked of a wholesale-only colour.
is(inkOf(withColour({ fresh: true, colour: '000 ONLY', style: 'BOTH' }), 'RED'),
   'magenta', 'a new colour sold on 000 only is pink');
is(inkOf(withColour({ colour: '000 ONLY', style: 'BOTH' }), 'RED'), 'lightpink',
   'and a repeat of one is light pink');
// No SY pen anywhere in the grid: the band below the red rule says it.
is(inkOf(withColour({ fresh: true, colour: 'SY ONLY', style: 'BOTH' }), 'RED'),
   'green', 'a new colour sold on SY only is green, not a pen of its own');
is(inkOf(withColour({ fresh: true, style: 'SY ONLY' }), 'RED'), 'green',
   'and so is every colour of an SY-only style');
// A silent colour takes the style's channel, where the style has only one.
is(inkOf(withColour({ fresh: true, style: '000 ONLY' }), 'RED'), 'magenta',
   'a silent colour of a 000-only style is pink: it sells nowhere else');
is(inkOf(withColour({ fresh: true, style: 'BOTH' }), 'RED'), 'green',
   'but a silent colour of a two-channel style is not an answer');
is(inkOf(withColour({ fresh: true }), 'RED'), 'green',
   'nor is one on a style nobody has placed');
// The band under the red rule IS the SY channel, so the 000 pens cannot be
// written in it — a pink name there would contradict the rule above it.
is(inkOf(withColour({ fresh: true, colour: '000 ONLY', zone: 'extra' }), 'RED'),
   'green', 'the 000 pens are never written below the red rule');

// A hand pen still wins, because somebody meant it.
is(inkOf(withColour({ fresh: true, colour: '000 ONLY', hand: 'blue' }), 'RED'),
   'blue', 'a hand pen beats the derived one');
// And a pen nobody can apply any more is not drawn, however it got there:
// one row in the book carries a hand pen at all, and it is blue.
is(inkOf(withColour({ fresh: true, colour: '000 ONLY', hand: 'purple' }), 'RED'),
   'magenta', 'while a stored purple falls back to what the data says');
// Except magenta, which is no longer a pen a hand can apply: it is this
// grid's pink. No row carries one — all 4,601 colourways came in unmarked.
is(zonePens.main.includes('magenta')
   || zonePens.sample.includes('magenta')
   || zonePens.extra.includes('magenta'), false,
   'and magenta is not offered by hand any more');
is(inkOf(withColour({ fresh: true, colour: 'BOTH', hand: 'magenta' }), 'RED'),
   'green', 'so a stored magenta mark no longer paints a name');
// The two that are left are the two the legend calls Misc that say a
// colour is NOT TO BE SOLD on SY. The third Misc pen, purple for "year
// round", left on 9 Dec 2026: it follows from the rollover rule, and a
// fact the data holds must not also be something somebody paints on.
is([...new Set([...zonePens.sample, ...zonePens.main, ...zonePens.extra])].sort(),
   ['blue', 'red'], 'the hand pens are the two that stop a colour for SY');
is(zonePens.main.includes('purple')
   || zonePens.sample.includes('purple')
   || zonePens.extra.includes('purple'), false,
   'and purple is not offered by hand any more');
// And the new pen has a colour to be drawn in.
is(/\.pen-lightpink \{ color: var\(--pen-lightpink\); \}/.test(cssSrc), true,
   'light pink is a pen the stylesheet knows');


// ---- the team can tune the colours, and only in one place ----
// 2 Dec 2026. The marks mean things by being a particular colour, and the
// colours are the workbook's, which was never drawn for a screen — its
// light pink is 1.87:1 against white. So the key grew a gear.
console.log('\n-- the colours have one home --');
// A browser, enough of one for a module that writes localStorage and a
// custom property on <html>. Stubbed BEFORE the import: palette.js reads
// what is stored the moment it loads.
globalThis.window = { localStorage: (() => {
  let box = {};
  return {
    getItem: (k) => (k in box ? box[k] : null),
    setItem: (k, v) => { box[k] = String(v); },
    removeItem: (k) => { delete box[k]; },
  };
})() };
globalThis.document = { documentElement: { style: {
  props: {},
  setProperty(k, v) { this.props[k] = v; },
  removeProperty(k) { delete this.props[k]; },
} } };
const pal = await import('../src/palette.js');
const onRoot = () => document.documentElement.style.props;

// THE DEFAULT IS THE STYLESHEET'S. A default that has drifted from it is a
// "Put back" button that puts back the wrong colour — and a key that lies
// about the card the moment nothing is tuned.
const cssValue = (token) => (cssSrc.match(
  new RegExp(`--${token}:\\s*(#[0-9A-Fa-f]{3,8})`)) || [])[1]?.toUpperCase();
is(Object.fromEntries(pal.PALETTE.map((c) => [c.token, c.value.toUpperCase()])),
   Object.fromEntries(pal.PALETTE.map((c) => [c.token, cssValue(c.token)])),
   'every default is the value styles.css gives that token');
is(pal.PALETTE.length >= 18, true, 'and the list covers the key, not a corner of it');

// The key names tokens; a name the palette does not hold would draw a chip
// of nothing, which is how a legend row goes quietly blank.
const named = [...LEGEND, ...SALES_LEGEND]
  .flatMap((r) => [r.token, r.ringToken]).filter(Boolean);
is(named.length > 12, true, 'the key draws most of its chips from the palette');
is([...new Set(named)].filter((tk) => !Object.hasOwn(pal.DEFAULTS, tk)), [],
   'and every token it names is one the palette holds');
// What is left spelled out in the key is the ink and the paper, which are
// not adjustable and cannot drift.
is([...new Set([...LEGEND, ...SALES_LEGEND]
    .filter((r) => r.swatch).map((r) => r.swatch.toUpperCase()))].sort(),
   ['#1B1B1B', '#FFF'], 'the only hexes left in the key are black and white');

// Reaching the card: an inline custom property on <html>, so one write
// re-colours the sheet, the key, the print preview and the paper.
is(pal.colourOf('pen-lightpink'), pal.DEFAULTS['pen-lightpink'],
   'untouched, a colour is its default');
pal.setColour('pen-lightpink', '#AA3388');
is(pal.colourOf('pen-lightpink'), '#AA3388', 'adjusted, it is what was chosen');
is(pal.isTuned('pen-lightpink'), true, 'and it says it has been moved');
is(onRoot()['--pen-lightpink'], '#AA3388', 'which the card reads off the root');
// Choosing the default again is not an adjustment, so "changed" always
// means "different" — and the inline copy comes OFF rather than being set
// to the default, which would outlive the next change to the stylesheet.
pal.setColour('pen-lightpink', pal.DEFAULTS['pen-lightpink']);
is(pal.isTuned('pen-lightpink'), false, 'choosing the default again clears it');
is('--pen-lightpink' in onRoot(), false, 'and the inline copy is taken off');

// This value is written into a style attribute, so it is checked and not
// trusted — even coming from this browser's own storage.
pal.setColour('not-a-token', '#AA3388');
pal.setColour('pen-green', 'red');
pal.setColour('pen-green', '#fff');
pal.setColour('pen-green', '#12345678');
is(pal.readPalette(), {},
   'a token nobody declared, or anything but a six-digit hex, is refused');

pal.setColour('pen-green', '#123456');
pal.resetColour('pen-green');
is(pal.readPalette(), {}, 'one can be put back');
pal.setColour('pen-green', '#123456');
pal.setColour('mark-add', '#654321');
is(Object.keys(pal.readPalette()).length, 2, 'two can be moved at once');
pal.resetPalette();
is([pal.readPalette(), onRoot()], [{}, {}], 'and all of them put back together');

// Before the first paint, not in an effect: a card drawn in the
// stylesheet's pink and swapped a frame later is a flicker on every load.
const bootSrc = fs.readFileSync('frontend/src/main.jsx', 'utf8');
is(bootSrc.indexOf('applyPalette();') > 0
   && bootSrc.indexOf('applyPalette();') < bootSrc.indexOf('ReactDOM.createRoot'),
   true, 'the tuning is on the root before React renders');
// The panel is the key itself, with pickers where the chips were — the
// same rows and the same words, not a second list to keep in step.
is(/const \[tuning, setTuning\] = useState\(false\)/.test(legendSrc), true,
   'the key has a settings mode');
is(/useSyncExternalStore\(watchPalette, readPalette, readPalette\)/.test(legendSrc),
   true, 'and redraws its chips when a colour moves');
is(/<input type="color" className="legend-tune-dab"/.test(legendSrc), true,
   "using the browser's own picker, which has the hue in it");
// And the chips themselves are filled from the token, which is the whole
// point: a row that named one and drew r.swatch would come out blank.
is(/const fillOf = \(row\) => \(row\.token \? colourOf\(row\.token\) : row\.swatch\);/
  .test(legendSrc), true, 'a chip is filled from the card\u2019s own token');
is(/const ringOf = \(row\) => \(row\.ringToken \? colourOf\(row\.ringToken\) : row\.ring\);/
  .test(legendSrc), true, 'and so is a ring');
is(/background: fillOf\(row\) \|\| 'transparent'/.test(legendSrc), true,
   'by the swatch that draws it');
is(/@media print \{\n\s*\.legend-gear, \.legend-shut, \.legend-tune \{ display: none/
  .test(cssSrc), true, 'none of the controls go on paper');

// ---- the AV sheets can be arranged, and start as the Matrix Master ----
// SY-AV and 000-AV drew the Matrix Master's order and nothing else. That
// is the right DEFAULT — the Master is the running order the team agreed
// on — but the AV sheets are worked through colour by colour, and the
// person doing that wants the cards they are working on together.
console.log('\n-- the AV sheets have a running order of their own --');
const { AV_ORDER_KEY, avOrdered, avPlaced, moved } =
  await import('../src/avorder.js');
const K = 'syav_order';
const row = (id, n) => (n === undefined ? { id } : { id, [K]: n });

// One key per AV sheet, and Shoot deliberately without one: its numbers
// are the Master's, because the photographer carries them back to the
// Master card to find the garment.
// Placement's is the Master's too since 29 Dec 2026 (placement.js).
is(Object.keys(AV_ORDER_KEY).sort(), ['000av', 'syav'],
   'the two availability sheets arrange themselves, and only those');
is(AV_ORDER_KEY.shoot, undefined, 'Shoot keeps the Matrix Master numbering');
is([AV_ORDER_KEY.syav, AV_ORDER_KEY['000av']],
   ['syav_order', 'av000_order'],
   'each reading its own column, so one sheet cannot move the other');

// THE DEFAULT. Nothing placed means the list comes back exactly as the
// server sent it, which is `matrix_order NULLS LAST, style_name`.
const fresh = [row(1), row(2), row(3), row(4)];
is(avOrdered(fresh, K).map((r) => r.id), [1, 2, 3, 4],
   'a block nobody has dragged is the Matrix Master order, untouched');
is(avPlaced(fresh, K), false, 'and it says so');
is(avOrdered(fresh, null).map((r) => r.id), [1, 2, 3, 4],
   'as is any sheet with no order of its own — Master, Pricing, Shoot');
is(avOrdered(fresh, K) === fresh, false, 'sorting never hands back the input');
is(fresh.map((r) => r.id), [1, 2, 3, 4], 'nor reorders it: the caller holds '
   + 'the Master order and other parts of the page still read it');
is(avOrdered([], K), [], 'an empty block is an empty block');
is(avOrdered(undefined, K), [], 'and so is a block that has not arrived');

// Placed, it is read back in the placed order.
const set = [row(1, 3), row(2, 1), row(3, 4), row(4, 2)];
is(avOrdered(set, K).map((r) => r.id), [2, 4, 1, 3], 'placed, it is as placed');
is(avPlaced(set, K), true, 'and the sheet knows to offer the way back');
is(avPlaced(set, null), false, 'which a sheet with no order of its own does not');

// A style created, or moved in, after the block was arranged. NULLS LAST,
// the same thing matrix_order does — and the same thing the person would
// expect of something that arrived after the arranging was done.
const joined = [row(9), row(1, 2), row(2, 1), row(8)];
is(avOrdered(joined, K).map((r) => r.id), [2, 1, 9, 8],
   'a style that arrived after the arranging goes last, not first');
is(avOrdered(joined, K).slice(2).map((r) => r.id), [9, 8],
   'and keeps the Master order among the others like it');

// The sort is by position, not by what the number says about itself: two
// cards can carry the same number after a half-written save, and the
// sheet must still draw them in a fixed order rather than at random.
is(avOrdered([row(5, 2), row(6, 2), row(7, 1)], K).map((r) => r.id), [7, 5, 6],
   'a tie keeps the Master order, so the sheet never flickers');
// Which is Array#sort being stable, not arithmetic in avorder.js. An
// explicit tie-break lived here and was taken out: it could not be
// made to fail, because it never decided anything.
is(/sort\(\(a, b\) => rank\(a\) - rank\(b\)\);/.test(
     fs.readFileSync('frontend/src/avorder.js', 'utf8')), true,
   'leaning on the sort rather than keeping arithmetic nobody can test');

// Dragging. The whole list is returned, never a move, for the same reason
// the server is sent the whole block: "third" is only a position if
// everybody counts the same way.
is(moved([1, 2, 3, 4, 5], 5, 2), [1, 5, 2, 3, 4], 'a card drops where it is aimed');
is(moved([1, 2, 3, 4, 5], 1, 4), [2, 3, 4, 1, 5], 'forwards as well as back');
const same = [1, 2, 3];
is(moved(same, 2, 2) === same, true, 'dropped on itself, nothing happened');
is(moved(same, 9, 2) === same, true, 'and a card from another block is refused');
is(moved(same, 2, 9) === same, true, 'as is a drop onto one');
is(same, [1, 2, 3], 'none of which disturbs the list');

// The two together, which is what a drag actually does. The grid shows a
// subset — the channel drops styles with no colour on it, the search and
// the column filters drop more — so the block is renumbered WHOLE and the
// cards nobody can see keep the places they already had.
const block6 = [1, 2, 3, 4, 5, 6].map((id) => row(id));
const avDragged = moved(avOrdered(block6, K).map((r) => r.id), 5, 2);
is(avDragged, [1, 5, 2, 3, 4, 6], 'dragging a drawn card past two hidden ones');
is(avDragged.indexOf(3) < avDragged.indexOf(4), true,
   'leaves the hidden ones in the order they were already in');
// And the optimistic update is the same answer the next load gives: the
// positions written into the rows re-sort to exactly what was drawn.
const ranked = block6.map((r) => ({ ...r, [K]: avDragged.indexOf(r.id) + 1 }));
is(avOrdered(ranked, K).map((r) => r.id), avDragged,
   'and what is shown straight away is what comes back from the server');

// ---- the column, the writer, and the way back ----
const avMig = fs.readFileSync(
  'backend/migrations/versions/0036_av_order.py', 'utf8');
is(/ADD COLUMN syav_order integer/.test(avMig)
   && /ADD COLUMN av000_order integer/.test(avMig), true,
   'two nullable columns, one per sheet');
is(/down_revision = "0035_style_name_sy"/.test(avMig), true,
   'following the last one');
is(/DROP COLUMN av000_order/.test(avMig) && /DROP COLUMN syav_order/.test(avMig),
   true, 'and both come off again');
// Null is the default and has to stay meaningful, so it is written down
// where the next person reading the table will find it.
is(/Null means it has not been\b/.test(avMig), true,
   'with null spelled out as "follow matrix_order"');

const avRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/AV_ORDER_COLUMN = \{"syav": "syav_order", "000av": "av000_order"\}/
   .test(avRepo), true, 'the sheet name reaches SQL only through a dict');
is(/"shoot"/.test(cut(avRepo, 'AV_ORDER_COLUMN = {', 'def _av_column')), false,
   'and Shoot is not in it');
// The one thing that must not happen: arranging a photo session rewriting
// the running order the team agreed on.
const avWriter = cut(avRepo, 'def set_av_order', 'def clear_av_order');
// Past the docstring, which says the word, and past the end of it:
// the SQL is itself an f""" literal, so splitting on """ and taking
// the third piece stops dead at the statement this is about.
const avDoc = avWriter.indexOf('"""', avWriter.indexOf('"""') + 3) + 3;
const avBody = avWriter.slice(avDoc);
is(/UPDATE styles/.test(avBody), true, 'the writer is where this looks');
is(/matrix_order/.test(avBody), false,
   'placing a card on SY-AV never touches matrix_order');
is(/UPDATE styles s SET \{col\} = pos\.ord/.test(avWriter), true,
   'it writes its own column, whole block, first to last');
is(/matrix_parked/.test(avWriter), false,
   'and unlike set_matrix_order it unparks nothing: an AV sheet is a view');
is(/\{col\} = NULL/.test(cut(avRepo, 'def clear_av_order', 'def yarn_codes')),
   true, 'and the way back is null, not a copy of today’s Master numbers');
// Both columns travel to the sheet, and neither is carried into a copy:
// a fresh import has been arranged by nobody.
is(/s\.syav_order, s\.av000_order,\n/.test(avRepo), true,
   'both are selected for the sheet');
is(/"syav_order", "av000_order", "placement_order",/.test(
     cut(avRepo, '_IMPORT_SKIP = {', 'def _import_columns')), true,
   'and an imported style starts out following the Master, as it should');

const avRoute = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
// To the end of the file, not to a marker: this endpoint is the last
// thing in it, and `cut` looks for its end marker from index 0 — which
// is how a pin like this quietly ends up reading the wrong function.
const avEpAt = avRoute.indexOf('@router.post("/av-order")');
is(avEpAt > 0, true, 'the availability sheets have an endpoint of their own');
const avEp = avRoute.slice(avEpAt);
is(/def av_order/.test(avEp), true, 'its own endpoint, not a flag on /order');
is(/style_ids must be a list/.test(avEp) && /sheet must be a string/.test(avEp),
   true, 'which checks both halves of what it was sent');
is(/repo\.clear_av_order\(sheet, ids\)/.test(avEp)
   && /repo\.set_av_order\(sheet, ids\)/.test(avEp), true,
   'and clearing and placing both go through it');
is(/repo\.set_matrix_order/.test(avEp), false,
   'the Master order is written by the other endpoint and only by it');

const avApi = fs.readFileSync('frontend/src/api.js', 'utf8');
is(/setAvOrder: \(sheet, styleIds, clear = false\)/.test(avApi), true,
   'the client names the sheet it is arranging');
is(/'\/api\/matrix\/av-order'/.test(avApi), true, 'and posts it to its own path');

// ---- and on the page ----
const avMx = lnMx;
const avFlat = lnFlat;
is(/const avKey = AV_ORDER_KEY\[sheet\] \|\| null;/.test(avMx), true,
   'the page asks the same table which field this sheet arranges by');
is(/const placed = avPlaced\(g\.items, avKey\);/.test(avMx), true,
   'each block knows whether anybody has arranged it');
is(/const cols = avOrdered\(g\.items, avKey\)/.test(avMx), true,
   'and is drawn in that order — Shoot passes null and is unchanged');
// The drag handle is the number strip and only the number strip. The
// cells below open a photo on a click and the style on a double-click;
// a draggable frame would start a drag out of both.
is(/const drag = avKey \|\| rep \? dragFor\(g\.name, r\) : null;/.test(avMx), true,
   'the two AV sheets and Placement are arrangeable and Shoot is not');
is(/<div className="sy-num" title=\{drag \? drag\.title : r\.name\} draggable=\{drag \? true : undefined\}/
   .test(avFlat), true, 'the number is the handle');
is(/<div className=\{`sy-group[\s\S]{0,700}?onDragOver=\{drag\?\.handlers\.onDragOver\} onDragLeave=\{drag\?\.handlers\.onDragLeave\} onDrop=\{drag\?\.handlers\.onDrop\}>/
   .test(avFlat), true, 'and the whole style is the place to drop one');
is(/draggable=\{drag \? true : undefined\}[\s\S]{0,200}?className=\{`sy-lanes/
   .test(avFlat), false, 'the frames themselves are never draggable');
// Which list a dragged card belongs to is the sheet's question, so it is
// read live — a handler cached on one sheet must not drop into another.
is(/\(h\.avKey \? h\.moveAv : h\.move\)\(group, h\.dragging, id\)/.test(avFlat),
   true, 'a drop goes to whichever order the sheet is showing');
is(/moveAv, avKey,/.test(avMx), true, 'both of which travel live');
// The whole block, not what is on screen.
is(/const blockOf = \(collectionName\) => \(rows \|\| \[\]\)\.filter\([\s\S]{0,200}?!r\.matrix_parked/
   .test(avFlat), true, 'a drag renumbers every style of the collection');
is(/blockOf/.test(cut(avMx, 'const moveAv =', 'const resetAv =')), true,
   'so a search or a column filter cannot scramble the cards it is hiding');
is(/kept|g\.items/.test(cut(avMx, 'const moveAv =', 'const resetAv =')), false,
   'which means never reading the filtered list to write with');
// One writer for the drag, the reset and the undo. What the optimistic
// update puts in the rows has to be exactly what the next load fetches,
// or the cards move twice — and three copies of that would drift.
is(/api\.setAvOrder\(sheet, ids, !placed\)/.test(avMx), true,
   'and sends it whole, through the one writer');
is((avMx.match(/api\.setAvOrder\(/g) || []).length, 1,
   'which is the only place on the page that writes an AV order');
const avWrite = cut(avMx, 'const writeAv =', 'const moveAv =');
is(/\{ \.\.\.r, \[avKey\]: placed \? rank\.get\(r\.id\) : null \}/.test(avWrite),
   true, 'showing the same positions it is about to save');
// The way back, offered only once there is something to go back from.
is(/writeAv\(block\.map\(\(r\) => r\.id\), false, /.test(avMx), true,
   'a block can be put back to the Matrix Master order');
is(/\? rank\.get\(r\.id\) : null/.test(avWrite), true,
   'by nulling, so it goes on following the Master as the Master changes');
is(/\{placed && mayArrange && \(/.test(avMx), true,
   'and the button is there only when it undoes something, for the account'
   + ' whose job the order is');
is(/Put \$\{g\.name\} back to the Matrix Master order/.test(avMx), true,
   'saying which block it would put back');

const avCss = cssSrcEarly;
is(/\.sy-num\[draggable="true"\] \{[^}]*cursor: grab;/.test(avCss), true,
   'the number strip says it can be grabbed');
is(/\.sy-num\[draggable="true"\]:hover \.sy-grip \{ opacity: 1; \}/.test(avCss),
   true, 'showing a grip on hover, as the Matrix card does');
is(/\.sy-group\.is-over \{\n\s*outline: 2\.5px dashed/.test(avCss), true,
   'and the drop lands on an outline, so nothing in the row shifts a pixel');
is(/\.sy-group\.is-over \{[^}]*border:/.test(avCss), false,
   'which a border would, on a grid of fixed columns');
is(/@media print \{ \.sy-grip \{ display: none; \} \}/.test(avCss), true,
   'none of it goes on paper');

// ---- and the way back out of a misdrag ----
// A drag is press, move, release, so an accidental one is rare — but it
// is silent, and a card that has quietly moved three places is the kind
// of thing nobody notices until the sheet is printed.
console.log('\n-- a misdrag can be undone --');
// The stack itself moved into undo.js on 9 Dec 2026, when ⌘Z stopped being
// this sheet's own trick and became the app's. Its rules — twenty deep, in
// memory, emptied when the screen changes — are exercised against the module
// further down this file. What belongs here is what the BOARD puts on it.
is(/const \{ steps: undoSteps \} = useSyncExternalStore\(subscribe, snapshot\);/.test(avMx),
   true, 'the sheet reads the one stack rather than keeping a second');
is(/useEffect\(\(\) => \{ forget\(\); \}, \[sheet, season, collection\]\);/
   .test(avMx), true,
   'thrown away on a different sheet, season or collection: those are '
   + 'different blocks, and the button would move cards nobody touched');
// The step has to carry whether the block was arranged AT ALL, or undoing
// the very first drag would write today's Master numbers in and the block
// would stop following the Master from then on.
is(/\(\) => writeAv\(ids, wasPlaced, 'Could not undo that'\),/.test(avMx), true,
   'each step remembers the order AND whether it was arranged');
is(/remember\(collectionName, was, avPlaced\(block, avKey\), ids, true\);/.test(avMx), true,
   'read before anything moves, and the new order kept for the way forward');
is(/const remember = \(collection_, ids, wasPlaced, next = null, nextPlaced = true\) => record\(/
   .test(avMx), true,
   'and undoing the first drag clears, rather than freezing the Master');
// Putting a whole block back is one click and throws away every
// arrangement in it — the most expensive thing here to do by accident.
is(/remember\(collectionName, avOrdered\(block, avKey\)\.map\(\(r\) => r\.id\), true,/
   .test(avMx), true, 'the Matrix Master button is undoable too');
// The reflex is bound once for the whole app now (components/UndoKeys.jsx),
// not per screen: two bindings on one window is two things taking the key.
is(/addEventListener\('keydown'/.test(avMx), false,
   'and the page does not bind ⌘Z itself any more');
// Shown where the eye already is.
is(/const undoable = undoSteps\.length \? undoSteps\[undoSteps\.length - 1\] : null;/
   .test(avMx), true, 'the button belongs to one block, not to the page');
is(/\{undoable\?\.meta\?\.collection === g\.name && \(/.test(avMx), true,
   'the one the last move happened in');
is(/\.mx-layout-head \.btn-chip \{\n\s*min-height: 0;/.test(avCss), true,
   'and both controls are sized to the count they sit against');
is(/@media print \{ \.mx-layout-head \.btn-chip \{ display: none; \} \}/
   .test(avCss), true, 'with neither of them on paper');

console.log('\n-- the yarn and the weight, read off the style name --');
const { YARN_CODE, YARN_KINDS, YARN_LABEL, yarnOf, yarnBadge, plyBadge, yarnKept } =
  await import('../src/yarn.js');

// THE WHOLE RULE. A style is a mercer because its name says MERCER, a
// cotton because its name says COTTON, and a grassy because it says
// neither. There is no column: the workbook has only ever written it in
// the name, and a second place to say it would be a second place to
// disagree.
is(yarnOf('SHAKER SLEEVELESS CREW MERCER'), 'mercer', 'MERCER in the name');
is(yarnOf('MATEO MOCK NECK CHUNKY COTTON'), 'cotton', 'COTTON in the name');
is(yarnOf('JULIA CREW LIGHTWEIGHT'), 'grassy', 'and neither is grassy');
is(yarnOf('julia crew lightweight'), 'grassy', 'however it is typed');
is(yarnOf('Marina Crew Mercer'), 'mercer', 'in either case');
is(yarnOf(''), 'grassy', 'a nameless style is not a cotton by default');
is(yarnOf(undefined), 'grassy', 'nor is one that has not arrived');
// Mercer first, deliberately. No style in the book holds both words, but
// the rule has to answer anyway, and "instead" in the rule says which.
is(yarnOf('MERCER COTTON CREW'), 'mercer', 'a name holding both is a mercer');

// POODLE is the exception: the only one of the four the NAME can miss.
// Of the nine in the book, eight say it in the name and POW POW
// EMBROIDERED CREW CHUNKY says it only in styles.yarn_type.
is(yarnOf('REEGAN CABLE CREW POODLE'), 'poodle', 'POODLE in the name');
is(yarnOf('POW POW EMBROIDERED CREW CHUNKY', 'YST+Poodle'), 'poodle',
   'or in the yarn column alone, which is the one the name misses');
is(yarnOf('RIBBED CROPPED BOYFRIEND CHUNKY POODLE', 'POODLE + YST'), 'poodle',
   'a blend written either way round is still poodle');
// Mentions, not equals: two of the nine are blends.
is(yarnOf('ANY CREW', 'YST + YTX'), 'grassy', 'a yarn column without it is not');
is(yarnOf('ANY CREW', 'YCA'), 'grassy', 'YCA on its own is not poodle');
// First, so a poodle blend is poodle rather than whatever else the name
// says. Nothing in the book needs this yet — no poodle name says cotton
// or mercer — but a POODLE COTTON would be poodle, which is the reason
// the filter was asked for.
is(yarnOf('POODLE CHUNKY COTTON'), 'poodle', 'and it beats cotton');
is(yarnOf('POODLE MERCER CREW'), 'poodle', 'and mercer');
// The old shape still answers. Everything that calls this with a name
// alone gets the three it always got.
is(yarnOf('MATEO MOCK NECK CHUNKY COTTON'), 'cotton',
   'a call with no yarn column is unchanged');

// WHAT IS WRITTEN ON THE PHOTOGRAPH. Cotton is a thousand of the sixteen
// hundred styles. A badge on nearly every picture saying what nearly
// every picture already says would stop the other two standing out,
// which is the only thing a badge is for.
is(yarnBadge('PERFECT TEE COTTON'), null, 'cotton goes unsaid');
is(yarnBadge('MARINA CREW MERCER'), 'MERCER', 'mercer is marked');
is(yarnBadge('JULIA CREW LIGHTWEIGHT'), 'GRASSY', 'and so is grassy');
is(yarnBadge('REEGAN CABLE CREW POODLE'), 'POODLE', 'and poodle');
is(yarnBadge('POW POW EMBROIDERED CREW CHUNKY', 'YST+Poodle'), 'POODLE',
   'including the one only the yarn column knows about');

// THE WEIGHT, beside it. CHUNKY if the name says so and 1 PLY if it does
// not — and nothing on a mercer, which comes one way, so the word would
// never vary and would only be a word.
is(plyBadge('MATEO MOCK NECK CHUNKY COTTON'), 'CHUNKY', 'CHUNKY in the name');
is(plyBadge('PERFECT TEE COTTON'), '1 PLY', 'and everything else is 1 PLY');
is(plyBadge('JULIA CREW LIGHTWEIGHT'), '1 PLY', 'grassy included');
is(plyBadge('ALESSA MARLED CABLE CREW CHUNKY'), 'CHUNKY', 'grassy included');
is(plyBadge('SHAKER SLEEVELESS CREW MERCER'), null, 'a mercer carries no weight');
is(plyBadge('MERCER CHUNKY CREW'), null, 'even one whose name says chunky');
// The two badges together are what the sheet draws, so the screenshot
// cases are pinned as the pairs they appear as.
is(['MARINA CREW MERCER', 'PERFECT TEE COTTON', 'JULIA CREW LIGHTWEIGHT',
    'NEWPORT 3/4 SLEEVE TOP CHUNKY COTTON']
     .map((n) => [yarnBadge(n), plyBadge(n)]),
   [['MERCER', null], [null, '1 PLY'], ['GRASSY', '1 PLY'], [null, 'CHUNKY']],
   'which is the workbook, column by column');

// THE FILTER. Nothing ticked is everything shown, the way an empty
// search box is: a filter that opens by hiding two thirds of the season
// is a filter somebody has to undo before they can start.
const book = [{ id: 1, name: 'PERFECT TEE COTTON' },
              { id: 2, name: 'MARINA CREW MERCER' },
              { id: 3, name: 'JULIA CREW LIGHTWEIGHT' },
              { id: 4, name: 'REEGAN CABLE CREW POODLE' },
              // The one the name misses.
              { id: 5, name: 'POW POW EMBROIDERED CREW CHUNKY',
                yarn_type: 'YST+Poodle' }];
is(yarnKept(book, []).map((r) => r.id), [1, 2, 3, 4, 5], 'nothing ticked is all of it');
is(yarnKept(book, null).map((r) => r.id), [1, 2, 3, 4, 5],
   'and so is no answer at all');
is(yarnKept(book, ['mercer']).map((r) => r.id), [2], 'one ticked is that one');
is(yarnKept(book, ['mercer', 'grassy']).map((r) => r.id), [2, 3],
   'two are both — everything that is not the house cotton is a question '
   + 'people ask, so the chips are not a pick-one');
is(yarnKept(book, YARN_KINDS).map((r) => r.id), [1, 2, 3, 4, 5],
   'all four is all of it');
// The chip reads the yarn column as well as the name, so the one the
// name misses is caught by it rather than left in grassy.
is(yarnKept(book, ['poodle']).map((r) => r.id), [4, 5],
   'the poodle chip finds both kinds of poodle');
is(yarnKept(book, ['grassy']).map((r) => r.id), [3],
   'and neither is left sitting in grassy');
is(yarnKept([], ['mercer']), [], 'an empty season stays empty');
is(yarnKept(undefined, ['mercer']), [], 'and so does one that has not arrived');
is(yarnKept(book, ['mercer'])[0] === book[1], true,
   'the rows come through as they are, not copied');
is(YARN_KINDS, ['cotton', 'mercer', 'grassy', 'poodle'],
   'four yarns, in bar order, rarest last');
is(YARN_KINDS.map((k) => YARN_LABEL[k]), ['COTTON', 'MERCER', 'GRASSY', 'POODLE'],
   'each with the word the sheet uses for it');

// ---- and on the page ----
const yarnMx = lnMx;
const yarnFlat = lnFlat;
is(/const yarnWord = yarnBadge\(r\.name, r\.yarn_type, r\.name_temporary\);/.test(yarnMx), true,
   'the sheet reads the badge off the name and the yarn column');
is(/const plyWord = plyBadge\(r\.name, r\.name_temporary, r\.ply\);/.test(yarnMx), true, 'and the weight too');
// Once per style, not once per colour. Every colour of a style is the
// same yarn in the same weight, and a style with nine colours would
// otherwise answer the same question nine times.
is(yarnMx.indexOf('const yarnWord') < yarnMx.indexOf('lane.map((c) =>'), true,
   'worked out once for the style, above the colours');
is(/<span className="sy-badge yarn">/.test(yarnMx), true,
   'the yarn is a badge of its own');
is(/plyWord\s*===\s*'CHUNKY' \? 'chunky' : 'ply'/.test(yarnFlat), true,
   'and the two weights are told apart, because the colour is how they '
   + 'are read down a column');
// Inside the photo frame. The frame clips its contents, and a badge
// hung over its edge would also hang over the caption below it.
is(yarnMx.indexOf('className="sy-badges"')
   > yarnMx.indexOf('<div className="sy-shot can-open"'), true,
   'drawn over the photograph');
is(yarnMx.indexOf('className="sy-badges"')
   < yarnMx.indexOf('<figcaption>'), true, 'and not down in the caption');
// The filter, on the bar with the search and the season.
is(/const \[yarns, setYarns\] = useState\(\[\]\);/.test(yarnMx), true,
   'the sheet opens showing every yarn');
is(/const placed = yarnKept\(\(rows \|\| \[\]\)\.filter\(\(r\) => !r\.matrix_parked\), yarns\);/
   .test(yarnMx), true, 'the chips narrow the sheet');
is(/const waiting = yarnKept\(\(rows \|\| \[\]\)\.filter\(\(r\) => r\.matrix_parked\), yarns\);/
   .test(yarnMx), true, 'and the tray beside it, which is the same season');
is(/\}, \[rows, query, yarns, whsAsked, bodies, runs\]\);/.test(yarnMx), true,
   'both recomputed when a chip is pressed');
is((yarnMx.match(/\}, \[rows, query, yarns, whsAsked, bodies, runs\]\);/g) || []).length, 2,
   'the sheet and the tray, and nothing else reading rows this way');
is(/<TickPill label="Yarn" picked=\{yarns\} onPick=\{setYarns\}/.test(yarnMx), true,
   'each yarn is a tick of its own, any number at once');
// Turned round on 10 Dec 2026: "for season that starts with F, the order
// should be Grassy Cotton Poodle Mercer". The bar asks yarn.js for the
// season's order rather than reading one list for every season.
is(/items=\{yarnKindsFor\(season\)\.map\(\(kind\) => \(\{/.test(yarnMx), true,
   'one tick per yarn, in the order of the season on screen');
is(/\{YARN_KINDS\.map\(/.test(yarnMx), false,
   'and not from the one list that knew nothing of the season');
is(/\{query\.trim\(\) \|\| filterCount \|\| yarns\.length/.test(yarnMx), true,
   'and the count beside the search says "23 of 223" while it is');
// Two of the four need saying. Grassy is the one no name names, and
// poodle is the one a name can miss — the other two are the word on the
// chip, found in the word on the style.
is(/Styles whose name says none of the other three/.test(yarnFlat), true,
   'grassy is explained, because no name says it');
is(/Styles with POODLE in the name or in the yarn column/.test(yarnFlat), true,
   'and poodle, because the name is not the only place it is written');
is(/\}\[kind\] \|\| `Styles with \$\{YARN_LABEL\[kind\]\} in the name`/.test(yarnFlat),
   true, 'the other two say what they plainly are');

const yarnCss = cssSrcEarly;
is(/\.sy-badge\.yarn \{ background: #fff; color: #111; border: 1px solid #111; \}/
   .test(yarnCss), true, 'MERCER and GRASSY are a white box, as the workbook draws them');
is(/\.sy-badge\.chunky \{\n\s*background: #29c5f6;/.test(yarnCss), true,
   'CHUNKY keeps its cyan');
is(/\.sy-badge\.ply \{\n\s*background: #c9a6e0;/.test(yarnCss), true,
   'and 1 PLY its lavender');
is(/\.sy-badges \{\n\s*position: absolute; left: 50%; bottom: 4px;/.test(yarnCss),
   true, 'over the foot of the picture');
is(/\.sy-badges \{[^}]*pointer-events: none;/.test(yarnCss), true,
   'and never in the way of the click that opens it');
is(/\.sy-badges \{[^}]*flex-direction: column;/.test(yarnCss), true,
   'stacked, yarn above weight');
// The Add-photo button lives at the foot of these frames too. One of
// them had to move, and it is the one that only appears under a pointer.
is(/\.sy-shot \.sy-add \{ top: 6px; bottom: auto; \}/.test(yarnCss), true,
   'so the hover button goes to the top, out of their way');
is(/@media print \{\n\s*\.sy-badge \{ -webkit-print-color-adjust: exact;/
   .test(yarnCss), true, 'and the colours survive the printer, which drops '
   + 'backgrounds by default and would leave two identical grey words');
is(/\.mx-bar \.fpill-btn\.on, \.mx-bar \.fpill-btn\.on:hover \{\n\s*background: linear-gradient\([^;]*\) #fff;/.test(yarnCss), true,
   'an answered pill is light, so a glance says the sheet is not showing everything');

console.log('\n-- a colour nobody has settled on --');
const { isTbd } = await import('../src/tbd.js');

// THE THREE SHAPES IN THE BOOK. The workbook writes "not decided" into the
// colour's name, not into a column, and not the same way twice.
is(isTbd('TBD'), true, 'the whole name — no colour chosen at all');
is(isTbd('DARKEST INDIGO TBD'), true, 'chosen but not confirmed');
is(isTbd('TBD YELLOW/BREAKER WHITE'), true,
   'one half of a two-colour name still open');
is(isTbd('BREAKER WHITE'), false, 'a settled colour is left alone');
is(isTbd('tbd'), true, 'however it is typed');
is(isTbd(''), false, 'a blank name is not a TBD, it is a blank');
is(isTbd(undefined), false, 'and neither is one that has not arrived');
// A word, not a substring: the three shapes above rule out an exact match,
// and a bare `includes` would light up a real colour that merely contains
// the letters.
is(isTbd('TBDURRA'), false, 'TBD has to be a word of its own');
is(isTbd('MATBD'), false, 'not three letters inside another');
is(isTbd('TBD/GOLD'), true, 'a slash ends a word, so a compound still counts');

// ---- and on the sheet ----
const tbdMx = lnMx;
const tbdCss = cssSrcEarly;
is(/isTbd\(c\) \? ' tbd' : ''/.test(tbdMx.replace(/\s+/g, ' ')), true,
   'the colour name carries the mark when it is one');
is(/import \{ isTbd \} from '\.\.\/tbd\.js';/.test(tbdMx), true,
   'read from the one place that decides it');
// The same yellow as a hand-marked colourway row on a Matrix card. Both say
// "not final"; two yellows would be two meanings to learn.
is(/\.sy-color\.tbd \{\n\s*background: var\(--lit-yellow\);/.test(tbdCss), true,
   'drawn in the palette yellow the cards already use, not a new one');
is(/\.sy-color\.tbd \{[^}]*color: #111;/.test(tbdCss), true,
   'with black on it — --muted on yellow is the one pairing here that fails');
// `align-self`, not `display` — the caption is a flex column and a flex
// item is blockified whatever its display says, so `display: inline` was
// quietly doing nothing and the yellow ran the full width of the cell.
is(/\.sy-color\.tbd \{[^}]*align-self: center;/.test(tbdCss), true,
   'the yellow hugs the words, rather than filling the column');
is(/@media print \{\n\s*\.sy-color\.tbd \{ -webkit-print-color-adjust: exact;/
   .test(tbdCss), true, 'and it survives the printer, which would otherwise '
   + 'drop the background and leave the name in plain black');

// ---- the playground ----
// A scratch pgBoard beside the sheets. The sheets are the order the team
// agreed and every move on one is written to the database at once; this is
// the table they work it out AT, so nothing on it writes to a style — which
// is the only reason a card on it can be moved freely.
console.log('\n-- the playground --');

// window.localStorage, in memory. Set before the import because the module
// reads it through `window` at CALL time; node has no DOM to borrow one from.
const kept = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (kept.has(k) ? kept.get(k) : null),
    setItem: (k, v) => kept.set(k, String(v)),
    removeItem: (k) => kept.delete(k),
  },
};
const pg = await import('../src/playground.js');
const pgNames = (b) => b.map((c) => c.name).join('');
const A = { id: 1, name: 'A' }, B = { id: 2, name: 'B' }, C = { id: 3, name: 'C' };
let pgBoard = [A, B, C].reduce(pg.addCard, []);

is(pgNames(pgBoard), 'ABC', 'a style lands on the end of the board');
// One card per style. The pgBoard says where a style sits, and two cards for
// one style would be two answers to that.
is(pg.addCard(pgBoard, A).length, 3, 'and a style already on it is not added twice');
is(pg.addCard(pgBoard, A) === pgBoard, true, 'nor is the board replaced for nothing');
is(pg.addCard(pgBoard, { name: 'no id' }).length, 3,
   'something with no id cannot be put on a board');
is(pgNames(pg.removeCard(pgBoard, 2)), 'AC', 'taking one off leaves the rest in order');

// The same two lines the sheets move a card with: taken out, then put back
// at the index the target now sits at.
is(pgNames(pg.moveCard(pgBoard, 3, 1)), 'CAB', 'dragging a card onto an earlier one');
is(pgNames(pg.moveCard(pgBoard, 1, 3)), 'BCA', 'and onto a later one');
is(pg.moveCard(pgBoard, 2, 2) === pgBoard, true, 'dropping a card on itself is not a move');
is(pg.moveCard(pgBoard, 9, 1) === pgBoard, true, 'and neither is a card that is not there');

// A board, not a sheet. Past a handful of styles the sheets already exist
// and are ordered properly.
const many = Array.from({ length: pg.MAX_CARDS + 5 },
  (_, i) => ({ id: 100 + i, name: `S${i}` })).reduce(pg.addCard, []);
is(many.length, pg.MAX_CARDS, 'the board stops at its cap rather than growing for ever');

// A stored card is a copy, and a copy goes stale. For any style the Matrix
// screen has loaded — every style of the season on screen — the fresh one
// is already in memory and costs nothing.
const rows = [{ id: 1, name: 'A RENAMED', image_path: '/x.jpg',
                collection: 'ESSENTIALS', colorways: ['RED', 'BLUE'] }];
const freshened = pg.refreshCards(pgBoard, rows);
is(freshened[0].name, 'A RENAMED', 'a renamed style takes its new name');
is(freshened[0].colorway_count, 2, 'and its colours are counted again');
is(freshened[1].name, 'B', 'a style from another season is left exactly as it was');
// Called on every render, so it must not hand back a new array for nothing
// — that is a loop, not a refresh.
is(pg.refreshCards(freshened, rows) === freshened, true,
   'and nothing changing changes nothing');
is(pg.refreshCards(pgBoard, []) === pgBoard, true, 'as does having nothing to read from');

// Round trip. One pgBoard per season: changing season swaps boards rather
// than carrying one across.
pg.writeBoard('S27', pgBoard);
pg.writeBoard('F27', [C]);
is(pgNames(pg.readBoard('S27')), 'ABC', 'a board is still there after a reload');
is(pgNames(pg.readBoard('F27')), 'C', 'and each season has its own');
is(pg.readBoard('S99').length, 0, 'a season never used has an empty board');
// A corrupt key must not take the Matrix screen down with it.
kept.set('pdm.playground.S27', '{ not json');
is(pg.readBoard('S27').length, 0, 'a board that cannot be read is an empty one');
kept.set('pdm.playground.S27', '{"a":1}');
is(pg.readBoard('S27').length, 0, 'and so is one that is not a list');
// A card with no id cannot be drawn, moved or removed, so it is not a card.
kept.set('pdm.playground.S27',
         JSON.stringify([{ id: 4, name: 'D' }, { name: 'no id' }, null]));
is(pgNames(pg.readBoard('S27')), 'D', 'a card with no id is dropped on the way in');
// Emptying it clears the key rather than storing "[]" for ever.
pg.writeBoard('F27', []);
is(kept.has('pdm.playground.F27'), false, 'clearing a board forgets it');
// Nothing but what the board draws: a stored card must not carry a whole
// style row into localStorage.
const slimmed = pg.addCard([], { id: 7, name: 'X', sales: { RED: 1 }, notes: 'secret',
                                 season: 'S27', image_path: null })[0];
is(Object.keys(slimmed).sort().join(','),
   'collection,colorway_count,id,image_path,name,season',
   'a stored card holds only what it draws');

// ---- and the widget around it ----
const pgx = fs.readFileSync('frontend/src/sections/Playground.jsx', 'utf8');
const pgMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const pgHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const pgPage = fs.readFileSync('frontend/src/pages/PlaygroundBoard.jsx', 'utf8');
const pgBoards = fs.readFileSync('frontend/src/boards.js', 'utf8');
// THE rule of the whole thing. A pgBoard that wrote to a style would be a
// second sheet quietly disagreeing with the real one.
is(/api\.(setMatrixOrder|updateMatrix|setAvOrder|updateStyle|deleteStyle)/.test(pgx),
   false, 'nothing on the board writes to a style');
// Two reads and no writes: the search, and the season's own styles for
// the names and photos the board draws.
is(/api\.listStyles/.test(pgx) && /api\.matrix\(\{ season, include_parked: true \}\)/
   .test(pgx), true, 'it reads the search and the season, and nothing else');
is((pgx.match(/\bapi\.\w+\(/g) || []).sort().join(','),
   'api.listStyles(,api.matrix(', 'those two calls are the whole of it');
// Every season, not just the one on screen: the board is where last
// season's garment is put beside this season's to argue about.
is(/api\.listStyles\(\{ q, limit: 8 \}\)/.test(pgx), true,
   'and it reaches every season, not only the one being viewed');
is(/setTimeout\(\(\) => \{\n\s*api\.listStyles/.test(pgx), true,
   'it waits for a pause in typing rather than firing per keystroke');
// Storage lives in one file, so moving the board to a table later is that
// file and an API call rather than the widget.
// Storage lives in ONE file, so moving the board to a shared table later
// is that file and an API call rather than this widget. The widget keeps
// two switches of its own — is it open, how big are the cards — and those
// are about the panel, not about the board.
const pgStores = (pgx.match(/window\.localStorage\.\w+\(/g) || []).length;
const pgSwitches = (pgx.match(
  /window\.localStorage\.\w+\('pdm\.playground\.(open|size|shelf)'/g) || []).length;
is(pgStores > 0 && pgStores === pgSwitches, true,
   'the widget stores nothing but its own three switches');
is(/\b(readBoard|writeBoard)\(/.test(pgx), true,
   'and the board itself goes through playground.js, never direct');
// The one line that makes the board survive a reload. Every change goes
// through `put`, so a `put` that only set state would leave an arrangement
// that looked saved all afternoon and was gone in the morning.
is(/const put = \(next\) => \{ setCards\(next\); writeBoard\(season, next\); \};/
   .test(pgx), true, 'and every change to it is stored as it is made');
is(/refreshCards\(addCard\(cards, style\), known\)/.test(pgx), true,
   'a card is freshened as it is added, not only when the styles arrive');
// 7 Dec 2026: "the playground shouldnt be here but instead ... just add a
// widget call Playground in the matrices section". It is not a view of a
// sheet — nothing on it writes to a style — and above every sheet it
// pushed the sheet itself down the screen on every tab.
is(/Playground/.test(pgMx), false, 'the Matrix screen no longer carries it');
is(/Playground/.test(pgHome), false,
   'and the front door draws a card for it, not the board');
is(/\{ art: 'playground', page: '\/playground', label: 'Playground',/
   .test(pgBoards), true, 'which is a board in the Matrices row like the rest');
is(/<Route path="\/playground" element=\{<PlaygroundBoard \/>\} \/>/
   .test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true,
   'and the card has a screen to open');
// On a screen of its own there is nothing to collapse out of the way of.
is(/<Playground season=\{season\} collapsible=\{false\}/.test(pgPage), true,
   'the board opens straight away on its own page');
is(/const open = !collapsible \|\| !shut;/.test(pgx), true,
   'and the panel\u2019s own open switch cannot shut it there');
// It had been taking the Matrix screen's loaded rows for free. On a page
// of its own there is no sheet, so it asks for them itself — whenever the
// board is open, because the shelf under the board is drawn from the same
// rows and an EMPTY board is exactly when that shelf is wanted. It had
// waited for a card to be on the board, which was right while this was a
// panel on the Matrix screen and wrong on a page called Playground.
is(/if \(!open \|\| !season\) return undefined;/.test(pgx),
   true, 'it asks for the season whenever the board is open');
is(/\}, \[season, open\]\);/.test(pgx), true,
   'and on nothing else, so drawing a card cannot ask again');
is(/@media print \{ \.pg:not\(\.is-page\) \{ display: none; \} \}/.test(css), true,
   'and as a panel it does not print — the sheet it sits beside is what'
   + ' prints. On its own page the board IS the thing being printed.');

// ---- the two pens that take a colour off SY ----
// Blue is "discontinued colour for SY", red is "hold colour for SY" — the
// only two marks in the legend that say a colour is NOT TO BE SOLD rather
// than describing it. They were decoration until 5 Dec 2026. A mark meaning
// "do not sell this" that leaves the colour on the sheet of what IS for
// sale is a mark nobody can trust.
console.log('\n-- discontinued and held for SY --');
const { SY_STOPPED_PENS, SY_STOPPED_LABEL } = await import('../src/systop.js');
const stopRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const stopRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const stopMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const stopFilter = cut(stopRepo, 'def _colour_filter(', 'def matrix_rows(');
const stopLegend = fs.readFileSync('frontend/src/sections/LegendKey.jsx', 'utf8');

is(SY_STOPPED_PENS.join(','), 'blue,red', 'the two pens, and only those two');
// Purple is "year round colour" — it says the opposite, and a colour that
// sells all year coming off the availability sheet would be the bug.
// Both are SY-stoppers, which is what makes them worth painting: the
// colour comes off the SY-AV sheet and the Master card says why. Since
// 9 Dec the two lists are the same two pens, from both ends.
is([...SY_STOPPED_PENS].sort().join(','), [...pensFor('main')].sort().join(','),
   'every pen a hand can apply is one that stops the colour for SY');
is(SY_STOPPED_PENS.includes('purple'), false,
   'year round is not one of them');
is(Object.keys(SY_STOPPED_LABEL).sort().join(','), 'blue,red',
   'and each one says in words which it is');
// The server list and the client list have to be the same two, or the sheet
// would colour a name the server had already dropped, or drop one it drew.
is(/SY_STOPPED_PENS = \("blue", "red"\)/.test(stopRepo), true,
   'the server agrees on which two they are');
// Read off the legend, not invented here.
is(/pen-blue', label: 'Discontinued colour for SY'/.test(stopLegend), true,
   'blue is still what the legend calls discontinued for SY');
is(/pen-red', label: 'Hold colour for SY'/.test(stopLegend), true,
   'and red is still hold for SY');

// THE filter. coalesce, because NULL is the state of every colourway nobody
// has marked and `NULL NOT IN (...)` is NULL — which a WHERE reads as false,
// and the sheet would come back empty.
is(/coalesce\(cw\.mark, ''\) NOT IN \(\{pens\}\)/.test(stopFilter), true,
   'an unmarked colour is kept, not swallowed by a NULL comparison');
is(/if channel != "sy" or with_stopped:\n\s*return on_channel/.test(stopFilter),
   true, 'only SY-AV drops them, and only when it has not been asked not to');
// A colour stopped for SY can still be sold on 000, and it still has to be
// photographed — so neither of those sheets loses it.
is(/_colour_filter\(channel, with_unset, with_stopped\)/.test(stopRepo), true,
   'the sheet query is told which it is');
is(/with_stopped: bool = Query\(False\)/.test(stopRoute), true,
   'and the endpoint takes it, so another system gets the same answer');

// Without a way to see them a hold can never be released: the colour is
// gone from the only sheet that would have shown it.
is(/label="Show held and discontinued"/.test(stopMx), true,
   'the sheet can be asked to show them');
is(/\{av === 'sy' && \((?:\n\s*\/\/[^\n]*)*\n\s*<CheckBox label="Show held and discontinued"/.test(stopMx), true,
   'on SY-AV alone — 000-AV never hid anything and needs no box');
is(/\[season, collection, sheet, syStopped\]/.test(stopMx), true,
   'and ticking it fetches again, rather than filtering what is already here');
is(/with_stopped: true/.test(stopMx), true, 'asking the server, not the browser');
// Shown, the pen is the only thing saying WHICH of the two it is.
is(/stoppedForSy\(\s*r\.colorway_marks\?\.\[c\]\)/.test(stopMx),
   true, 'a shown colour is written in its own pen');
is(/\.sy-color\.pen-blue \{ color: var\(--pen-blue\)/.test(css), true,
   'discontinued in blue');
is(/\.sy-color\.pen-red  \{ color: var\(--pen-red\)/.test(css), true,
   'held in red');
// Two classes deep on purpose: `.pen-blue` alone ties with `.sy-color`, and
// which of the two wins would come down to which is later in the file.
is(/\.sy-color\.pen-blue/.test(css) && !/^\.pen-blue \{ color: var\(--pen-blue\); \}$/m
   .test(css.split('.sy-color.pen-blue')[1] || ''), true,
   'and they beat the grey the name is normally written in');

// ---- the band a colour sits in is the channel it sells on ----
// Three bands, one question: does this colour go to 000. Above the red
// rule it does, below it it does not — so carrying a row across the rule
// has to carry its channel with it, or the band says SY while the pen on
// the name says 000 and the card contradicts itself.
console.log('\n-- moving a colour across the red rule --');
// channel.js exports these itself, so it is imported rather than spliced.
const zoneChan = await import('../src/channel.js');
const { channelForZone: chanFor, channelCrossings: crossings } = zoneChan;
const zoneRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const zoneArrange = cut(zoneRepo, 'def arrange_colorways(', 'def rename_colorway(');
const zoneMatrix = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');

// Downward is not a guess: every one of the 1,347 colourways stored below
// the rule is SY ONLY, whatever the garment sells through.
is(chanFor('extra', 'BOTH'), 'SY ONLY', 'under the red rule is SY and nothing else');
is(chanFor('extra', '000 ONLY'), 'SY ONLY', 'whatever the style sells through');
is(chanFor('extra', null), 'SY ONLY', 'and whether or not the style has said');

// Upward the band cannot say on its own — 2,281 colours above the rule are
// 000 ONLY and 783 are BOTH — so the style answers what it can.
is(chanFor('main', '000 ONLY'), '000 ONLY',
   'a 000-only garment has nowhere else to put the colour');
is(chanFor('sample', '000 ONLY'), '000 ONLY', 'in either band above the rule');
is(chanFor('main', 'BOTH'), zoneChan.OUT_OF_SY,
   'and a garment sold both ways widens rather than narrows');
is(zoneChan.OUT_OF_SY, 'BOTH',
   'because taking a row OFF SY-AV is not what a move between bands means');
is(chanFor('main', null), 'BOTH', 'a style that has not said narrows nothing');

// The whole list arrives on every drag. Applying the rule to all of it
// would rewrite every colour on the card the first time one was moved.
const zones = { RED: 'main', BLUE: 'main', PINK: 'extra', GOLD: 'sample' };
const all = (z) => Object.keys(zones).map((color) => ({ color, zone: z[color] }));
is(crossings(all(zones), zones, 'BOTH'), {},
   'a drag that moved nothing changes no channel');
is(crossings(all({ ...zones, RED: 'extra' }), zones, 'BOTH'), { RED: 'SY ONLY' },
   'only the colour that crossed the rule');
is(crossings(all({ ...zones, PINK: 'main' }), zones, 'BOTH'), { PINK: 'BOTH' },
   'and the same coming back up');
// The two bands above the rule are one side of it. Sliding between them is
// not a change of channel, and treating it as one would flatten the
// 000-ONLY and BOTH colours up there into a single answer.
is(crossings(all({ ...zones, RED: 'sample', GOLD: 'main' }), zones, 'BOTH'), {},
   'sample to main and back is not a crossing');
// A colour the style does not have yet is being added, not moved.
is(crossings([{ color: 'NEW', zone: 'extra' }], zones, 'BOTH'), {},
   'and a colour with no band stored is not crossing anything');

// The server decides. The browser works the same rule out only so the pen
// changes as the row lands, so the two have to say the same thing.
const pyOut = /OUT_OF_SY = "([^"]+)"/.exec(zoneRepo)[1];
is(pyOut, zoneChan.OUT_OF_SY, 'repo.py and channel.js agree on the wider answer');
is(/if zone == "extra":\n        return "SY ONLY"/.test(zoneRepo), true,
   'and agree that under the rule is SY ONLY');

// Written in the same statement as the band, so the two cannot be left
// disagreeing by a request that half failed.
is(/SET zone = %s, sort_order = %s, whs_channel = %s/.test(zoneArrange), true,
   'band and channel are written together');
is(/\(was == "extra"\) != \(zone == "extra"\)/.test(zoneArrange), true,
   'and only for the colours that crossed');
// Compared against what is STORED: the request carries the whole list
// either way, so it cannot say by itself what moved.
is(/SELECT upper\(btrim\(ws_tag_color\)\) AS key, zone/.test(zoneArrange), true,
   'measured against the bands already in the database');
is(/return \{"moved": moved, "channels": channels\}/.test(zoneArrange), true,
   'and the caller is told what it cost each colour');

// The card draws the pen off colorway_channels, so a move that does not
// patch it leaves the old pen on screen until the next fetch.
const arrangeFn = cut(zoneMatrix, 'const arrangeColours = async',
                      'const highlightColour = async');
is(/colorway_channels: \{ \.\.\.\(r\.colorway_channels \|\| \{\}\), \.\.\.crossed \}/
   .test(arrangeFn), true, 'the pen changes as the row is dropped');
is(/colorway_channels: style\.colorway_channels/.test(arrangeFn), true,
   'and a refused move puts the old channel back');
// The guess is thrown away in favour of what came back, so the name has to
// be bound to the call itself — not to anything the reconcile could read
// as empty and skip.
is(/const said = await api\.arrangeColorways\(style\.id, items\);/.test(arrangeFn),
   true, "and the server's answer overrides the guess");

// ---- the sample colour says so in the editor ----
// The card draws three bands with rules between them; the editor draws the
// colours as a flat list. So the one thing the flat list cannot show \u2014
// which colour the garment is shown in \u2014 is said in words instead.
console.log('\n-- Rep Sample --');
const repRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const repBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
const repEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const repCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const repSave = cut(repRepo, 'def save_style(', 'def delete_style(');
const repGet = cut(repRepo, 'def load_style(', 'def list_styles(');

// THE BUG THIS BLOCK EXISTS FOR. save_style deletes every colourway row and
// re-inserts it, restoring from `kept` what the editor never had. `zone` was
// read into that map and never written back, so the INSERT took the column
// default and one Save flattened all three bands into 'main' \u2014 a style
// lost its sample colour and its whole SY list, and nothing on the editor
// showed the band, so nothing looked wrong until the card was opened.
is(/SELECT ws_tag_color, mark, highlight, zone,/.test(repSave), true,
   'the band is read before the colourways are deleted');
is(/needs_photo = %s, zone = %s, reps_color = %s/.test(repSave), true,
   'and written back \u2014 without this a plain Save flattens every band');
is(/prior\["needs_photo"\],\n\s*prior\["zone"\], prior\["reps_color"\]/.test(repSave),
   true, 'from the row as it was, not from the form');
// The form never carries it, so a save cannot be the thing that sets it.
is(/zone/.test(cut(repBom, 'const emptyColorway', 'export default function')),
   false, 'a colour added in the editor does not pick its own band');

// Read-only the whole way through: get_style sends it, toForm keeps it,
// and the only thing that writes it is dragging the row on the card.
is(/cw\.zone,\n(\s*--[^\n]*\n)*\s*cw\.mark,\n\s*t\.ws_tag_color AS sub_to/
  .test(repGet), true, 'load_style tells the editor which band a colour is in');
is(/zone: cw\.zone \?\? 'main',/.test(repEd), true,
   "and the form keeps it, defaulting to the card's own default band");

// One band, one label. The sample band is the colour the garment is shown
// in; the other two are the 000 list and the SY list and are not samples.
is(/\{cw\.zone === 'sample' && \(/.test(repBom), true,
   'only the colour above the black rule is marked');
is(/>\s*Rep Sample\s*</.test(repBom), true, 'and it is marked Rep Sample');
// A note, not a control \u2014 there is one place to change a band and it is
// the card. A button here would be a second.
is(/<span className="cw-rep"/.test(repBom), true,
   'said in a span, not offered as a button');

// Faded, as asked: it is there to be found, not to compete with the
// colourway name beside it.
const repRule = cut(repCss, '.cw-rep {', '.check.is-off {');
is(/color: var\(--muted\);/.test(repRule), true, 'written in the muted ink');
is(/opacity: 0\.6;/.test(repRule), true, 'and faded further still');
// Sent there by the spacer's auto margin, not by one here — see the
// alignment block at the foot of this file for why.
is(/margin-left: auto;/.test(repRule), false,
   'it does not do its own pushing, because the boxes after it would go too');
is(/\.cw-gap \{ margin-right: auto; \}/.test(repCss), true,
   'at the far end of the head row, where the card has nothing else');

// ---- the name the store sells it under ----
// A garment can be listed on SY under a name of its own. SY-AV is the
// store's own window, so that is the name it shows \u2014 and the line-sheet
// name stays the key everything else matches on.
console.log('\n-- the SY name on SY-AV --');
const syNameMod = await import('data:text/javascript,' + encodeURIComponent(
  cut(card, 'export const nameOn =', 'export const COLORWAY_ZONES')
    .replace('export const', 'const')
  + '\nexport { nameOn };'));
const { nameOn } = syNameMod;
const syRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const storeCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const syMatrix = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const withSy = { name: 'MARLED CRAB V COTTON', name_sy: 'CRAB CREW' };
const plain = { name: 'MARLED CRAB V COTTON', name_sy: null };

is(nameOn(withSy, 'sy'), 'CRAB CREW', 'SY-AV shows the name the store uses');
is(nameOn(plain, 'sy'), 'MARLED CRAB V COTTON',
   'and the line name where the box was never ticked');
// Only SY. 000-AV is wholesale and Shoot is a photographer's list; both
// want the name the rest of the company says.
is(nameOn(withSy, '000'), 'MARLED CRAB V COTTON', '000-AV does not swap');
is(nameOn(withSy, 'all'), 'MARLED CRAB V COTTON', 'nor does Shoot');
is(nameOn(withSy, null), 'MARLED CRAB V COTTON',
   'nor Matrix Master, which is the line sheet');
// An empty string is the box ticked and nothing typed, which is not a name.
is(nameOn({ name: 'A', name_sy: '' }, 'sy'), 'A', 'and a blank is not a name');

// The server sends both and swaps neither. style_name is what sales,
// season links and the SKU match on, so a response whose `name` meant a
// different thing on one channel would break a sync with nothing on
// screen to show it.
// Pinned on the two lines TOGETHER. `s.style_name AS name,` on its own
// appears three times between these two functions \u2014 matrix_rows and two
// siblings \u2014 so a looser pin passed while the matrix query itself was
// swapped, which is exactly the mutation this is here to catch.
const syQuery = cut(syRepo, 'def matrix_rows(', 'def set_matrix_order(');
is(/SELECT s\.id, s\.style_name AS name,\n\s+--[\s\S]{0,900}?s\.style_name_sy AS name_sy,/
   .test(syQuery), true,
   'the row carries the line-sheet name and the store name beside it');
// Nowhere does `name` get built out of the store name. style_name is what
// sales matching, season links and the SKU all read, and a response whose
// `name` meant a different thing on one channel would break a syncing
// system with nothing on screen to show it.
is(/coalesce\([^)]*style_name_sy[^)]*\)\s+AS name\b/.test(syRepo), false,
   'and the server never swaps one for the other');
// One rule, written once.
is(/channel === 'sy' && style\?\.name_sy \? style\.name_sy : style\?\.name/
   .test(storeCard), true, 'the choice is made in one place');
// And it is called where the AV sheets are actually drawn. SheetCard draws
// Matrix Master and Pricing, which are the line sheet; the three AV sheets
// are Matrix.jsx's own `.sy-cell` layout, so putting the swap on the card
// would have changed nothing on the only sheet that wanted it.
is(/\.sheet-name/.test(cut(syMatrix, 'const avName = nameOn', 'sy-color')),
   false, 'on the AV sheet, which is not drawn by SheetCard');
is(/const avName = nameOn\(r, av\);/.test(syMatrix), true,
   'the AV cell asks for the name its own sheet wants');
is(/^\s*\{avName\}$/m.test(syMatrix), true, 'and prints what it gets back');
// The line name is the key the workbook and the sales report are read by,
// so the sheet that replaced it has to offer a way back.
is(/avName !== r\.name && `Line sheet: \$\{r\.name\}`/.test(syMatrix), true,
   'with the line-sheet name in the tooltip, not dropped');
// SheetCard never gained a channel prop: it would have been dead on both
// of the sheets it draws.
is(/channel = null,/.test(storeCard), false,
   'and the card it does not apply to was left alone');
// ---- the Costing input card ----
// Only S/M is typed; the card grades the other sizes the way the IM MASTER
// does. The pre-component weight is what costing reads, so it is graded under
// its own key and the finished weight (the Matrix's) is left alone.
console.log('\n-- the Costing input card grades sizes off S/M --');
const { regradeSizes, offRatio, regradePcs, offPcs } = await import('../src/grading.js');
const fourSizes = [{ size: 'X/S' }, { size: 'S/M' }, { size: 'M/L' }, { size: 'X/L' }];
const preGraded = regradeSizes(fourSizes, 0.3, 0.92, 'pre_wt_kg');
is(preGraded.map((x) => x.pre_wt_kg), [0.276, 0.3, 0.33, 0.363],
   'pre-component weight: X/S x0.92, M/L x1.1, X/L x1.21 of S/M');
is(preGraded.some((x) => 'weight_kg' in x), false, 'the finished weight is not touched');
is(regradeSizes(fourSizes, 0.3, 0.9, 'pre_wt_kg')[0].pre_wt_kg, 0.27,
   "X/S follows the style's own factor");
is(regradeSizes(preGraded, '', 0.92, 'pre_wt_kg').map((x) => x.pre_wt_kg), ['', '', '', ''],
   'clearing S/M clears the sizes graded from it');
is(offRatio(preGraded, 0.92, 'pre_wt_kg'), false, 'graded weights follow the ratios');
is(offRatio(preGraded.map((x) => (x.size === 'X/L' ? { ...x, pre_wt_kg: 0.37 } : x)), 0.92, 'pre_wt_kg'),
   true, 'a size adjusted by hand is flagged');
is(offRatio(preGraded, 0.9, 'pre_wt_kg'), true, 'and so is an X/S on the other factor');
is(offRatio(preGraded, 0.92), false, 'the finished-weight check reads its own key');

const pcsGraded = regradePcs(fourSizes, 24);
is(pcsGraded.map((x) => x.pcs_per_box), [26, 24, 22, 20], 'pieces per box: X/S +2, M/L -2, X/L -4');
is(regradePcs(fourSizes, 2).map((x) => x.pcs_per_box), [4, 2, 1, 1], 'never fewer than one piece');
is(regradePcs(pcsGraded, '').map((x) => x.pcs_per_box), ['', '', '', ''], 'clearing S/M clears the rest');
is(offPcs(pcsGraded), false, 'graded pieces follow S/M');
is(offPcs(pcsGraded.map((x) => (x.size === 'X/L' ? { ...x, pcs_per_box: 18 } : x))), true,
   'a box packed by hand is flagged');
is(offPcs([{ size: 'S/M', pcs_per_box: '' }, { size: 'X/L', pcs_per_box: 9 }]), false,
   'nothing to compare against without S/M');

// The live preview runs the very code a save runs, then throws it away. If
// the rollback ever went, typing in the card would write to the database.
console.log('\n-- the live preview never keeps a write --');
const costingPy = fs.readFileSync('backend/app/costing.py', 'utf8');
const previewAt = costingPy.indexOf('def preview(');
if (previewAt < 0) throw new Error('"def preview(" is no longer in backend/app/costing.py');
const previewPy = costingPy.slice(previewAt).split(/\n(?=def |@)/)[0];
is(/repo\.write_style\(cur, payload, style_id\)/.test(previewPy), true,
   'the preview is the save, not a second copy of its arithmetic');
is(/finally:\s*\n\s*conn\.rollback\(\)/.test(previewPy), true, 'and is always rolled back');
// `keep_yarns` since 10 Dec 2026: a save says whether it may change the yarn
// lines. The preview above says nothing, so it costs what the form shows.
is(/def save_style\([^)]*\)[^:]*:[\s\S]{0,400}?return write_style\(cur, payload, style_id, keep_yarns\)/
   .test(repoSrc), true, 'save_style is a transaction around the same write_style');
is(/\(m\.season_id IS NOT DISTINCT FROM %s\) DESC/.test(repoSrc), true,
   "a style's yarn is found at its own season's price, not the first season's");
const editorSrc = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
// The card is the Costing tab's alone: the user asked why Pricing needed the
// same inputs again (4 Dec 2026). The preview still runs on both, since the
// Pricing margins follow a typed price.
is(/const costingCard = section === 'costing';/.test(editorSrc)
   && /\{costingCard && \(\s*<section className="card card-pad costing-input-card">/.test(editorSrc), true,
   'the input card shows on the Costing tab only');
is(/const costingOnScreen = section === 'costing' \|\| section === 'pricing';/.test(editorSrc), true,
   'the live preview runs on Costing and Pricing');
is(/<Field label="Admin %"/.test(fs.readFileSync('frontend/src/sections/PricingSection.jsx', 'utf8')), false,
   'admin % is typed on the Costing card, not a second time on Pricing');
// A wide monitor gets the section beside the style card and the tiles; the
// tiles keep their place whichever section is open.
const wideCss = cssSrcEarly.slice(cssSrcEarly.indexOf('@media (min-width: 2300px)'));
is(/\.page\.page-editor \{ max-width: none; \}/.test(wideCss)
   && /\.editor-layout > \.editor-grid \{ display: contents; \}/.test(wideCss), true,
   'from 2300px the editor fills the screen in three columns');
is(/<main className="page page-editor">/.test(editorSrc)
   && /className=\{`editor-layout/.test(editorSrc), true,
   'the editor page carries the classes that layout hangs on');
is(/if \(seq === previewSeq\.current\) setLiveChain\(c\)/.test(editorSrc), true,
   'a preview that comes back after a newer one is dropped');

console.log('\n-- the attributes have one home --');
// 7 Dec 2026: "let's block edit attributes from layout and attributes. the
// data entry for there is through the style editor page matrix section."
// Both the ten rows at the foot of a card and the Attributes grid were
// editable, so the same field had three homes and people typed into
// whichever screen they were on.
const attrBlock = cut(card, '{attrs.length > 0 && (', '</dl>');
is(/<input|<select/.test(attrBlock), false,
   'the card draws the attribute rows as text, not as fields');
is(/onEdit/.test(attrBlock), false, 'and never calls onEdit from them');
is(/sheet-attr-input|sheet-attr-suffix|dd\.editing|dd\.has-suffix/
   .test(card + cssSrcEarly), false,
   'nothing is left of the inputs, in the card or the stylesheet');
// The read model stayed; what only the inputs read did not.
is(/field: true|choices:|inputMode:|parse: pointDecimal/
   .test(cut(card, 'export const ATTRIBUTES = [', 'const blank =')), false,
   'ATTRIBUTES describes what to show, not how to type it');
is(/inherited:|raw: blank\(raw\)/.test(cut(card, 'export const attributesOf', 'function SheetCard')),
   false, 'and attributesOf returns only the value and its swatch');
// The yarn datalist existed for the card's Yarn input alone.
is(/yarn_codes/.test(auMx), false, 'the page stops fetching the yarn list for it');
is(/options=\{cardOptions\}/.test(auMx), false, 'and stops handing cards an options prop');
is(/options = \{\}/.test(card), false, 'which the card no longer takes');
// The grid: same change, same reason.
const gridRow = cut(auMx, 'const AttrRow = memo(', 'function SheetGrid');
is(/<input/.test(gridRow), false, 'the Attributes grid draws text cells');
is(/onSave/.test(gridRow), false, 'and has no save handler to call');
is(/onSave=\{proxies\.onEdit\}/.test(auMx), false, 'nor is one passed to it');
is(/\.mx-cell/.test(auMx + cssSrcEarly), false,
   'and the editable-cell class is gone from both');
is(/<Link to=\{`\/edit\/\$\{r\.id\}`\}>\{r\.name\}<\/Link>/.test(gridRow), true,
   'the style name still opens the editor, which is where it is typed');
// What onEdit is still for. Blocking the attributes must not have taken the
// band, the highlight, NEED NEW PHOTO, the note or the colourway tag with it.
for (const call of ["onEdit(s, 'matrix_band'", "onEdit(s, 'matrix_highlight'",
                    // One question with two boxes since 28 Dec 2026: TBD and
                    // Need New Photo, opened as they stand.
                    "onEdit(s, 'photo_status', {",
                    "onEdit(s, 'notes', note)",
                    "onEdit(s, 'colorway_tag', next)"]) {
  is(card.includes(call), true, `the card still writes ${call}`);
}

// The section it points at, renamed on the same ask.
is(/\{ key: 'measurements', label: 'Index Matrix', icon: Ruler \}/.test(editor), true,
   "the style editor's Matrix section is called Index Matrix");
// matrix_construction — the stitch pattern the sheet prints, not the knit
// method — had no field in the editor at all, so blocking the card would
// have left it with nowhere to be entered.
const measure = fs.readFileSync('frontend/src/sections/MeasurementsSection.jsx', 'utf8');
is(/value=\{form\.matrix_construction\}/.test(measure)
   && /onChange=\{field\('matrix_construction'\)\}/.test(measure), true,
   'the Index Matrix section is where the Matrix construction is typed');
is(/"matrix_construction",/.test(cut(repoPy, '_OPTION_COLS = (', 'def add_meta')), true,
   'and the server offers what is already in use as suggestions');


console.log('\n-- the thin black rule, straight across a row --');
// 7 Dec 2026: "i remember that i want this thin line be aligned across all
// the columns". Measured before the fix: 5 of 21 rows on S27 had the rule
// at two different heights, the worst by 15.8px. Measured after: 0.
const lvl = fs.readFileSync('frontend/src/levelrules.js', 'utf8');
// What it is NOT. A rule drawn by moving a colour into another band would
// be the sheet rewriting the data to look tidy.
is(/\bapi\.|writeBoard|fetch\(/.test(lvl), false,
   'levelling a row writes nothing anywhere — it is two inline styles');
// A MARGIN, not padding: .sheet-name reserves two lines with a min-height,
// and under border-box the padding is absorbed into that reserve. A
// one-line name took the padding and did not move, which read as flaky.
is(/style\.marginBottom/.test(lvl) && !/style\.paddingBottom/.test(lvl), true,
   'the slack under the name is a margin');
is(/name\.style\.marginBottom = gap > NUDGE \? `\$\{gap\}px` : '';/.test(lvl),
   true, 'and is written only where there is a gap to close');
// The gap itself, not just the writing of it: `const gap = 0` passed a pin
// that only read the line above.
is(/lowest\.set\(row, Math\.max\(lowest\.get\(row\) \?\? 0, start\)\)/.test(lvl)
   && /const gap = lowest\.get\(row\) - start;/.test(lvl), true,
   'and is this card measured against the latest start in its row');
// Two measurements, because two separate things move the rule: what is
// above the colours (the style name wrapping to a third line) and the
// height of the sample band itself (two sample colours, or one that wraps).
is(/band\.style\.minHeight = want > height \+ NUDGE \? `\$\{want\}px` : '';/
   .test(lvl), true, 'and the sample band is padded to the tallest in the row');
// Cleared before anything is measured. Without it a row could only grow:
// last layout's margin reads back as the card's own shape.
const clearAt = lvl.indexOf("name.style.marginBottom = ''");
const readAt = lvl.indexOf('getBoundingClientRect');
is(clearAt > 0 && readAt > clearAt, true,
   'every card is cleared before any card is measured');
// And read before written, so the browser lays out once per grid rather
// than once per card. Checked by what the WRITING loop contains: an
// `indexOf` of the first read passed with a second read added inside it.
const writeAt = lvl.indexOf('name.style.marginBottom = gap');
const writeLoop = lvl.slice(lvl.lastIndexOf('for (', writeAt),
                            lvl.indexOf('export function useLevelRules'));
is(readAt < writeAt && !/getBoundingClientRect|offsetTop|clientWidth/
   .test(writeLoop), true, 'and nothing is measured once the writing starts');
// The loop the browser warns about: levelling changes the grid's HEIGHT,
// so an observer that reacted to height would level for ever.
is(/const now = el\.clientWidth;\s*\n\s*if \(now === was\) return;/.test(lvl),
   true, 'the observer reacts to width only, never to the height it causes');
is(/document\.fonts\?\.ready/.test(lvl), true,
   'and re-levels once the webfont lands, which is when names start wrapping');
// A row is what the browser already decided, not what the column count
// says: the track list is auto-fill and changes with the window.
is(/row: Math\.round\(card\.offsetTop\)/.test(lvl), true,
   'a row is the cards that share a top edge');
is(/useLevelRules\(ref\);/.test(auMx), true,
   'and the grid is where it runs, because it knows which cards are beside which');


// ---- Warehouse: the label, and the shape of the box ----
// The team calls the two places a garment goes its warehouses, so the
// screen where that is set says Warehouse.
console.log('\n-- warehouse --');
const whEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const whBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');

is(/<div className="group-label has-note">\n\s*Warehouse\n/.test(whEd), true,
   'the style’s two boxes are headed Warehouse');
is(/<span className="cw-chan-label">Warehouse<\/span>/.test(whBom), true,
   'and so is a colour’s own pair, because it is the same fact');
is(/Sold through/.test(whEd) || /Sold through/.test(whBom), false,
   'the old words are gone from both, so the screen says one thing');
// Circles again since 29 Dec 2026, at the user's request, to match the two
// circles on the Matrix card. Only these two: every other checkbox is square.
is(/\.check\.check-sy \.box, \.check\.check-whs \.box \{ border-radius: 50%; \}/.test(css), true,
   'the channel boxes are circles');
is(/\.check \.box \{[^}]*border-radius: 7px/.test(css), true,
   'and every other checkbox in the app keeps its square corner');
// Still filled in the channel's own colour, which is the whole reason
// these two boxes are drawn differently from the rest.
is(/\.check\.check-sy input:checked \+ \.box \{\s*\n\s*background: var\(--chan-sy\)/
   .test(css), true, 'and a box that is on is still the channel’s own red');
is(/\.check\.check-whs input:checked \+ \.box \{\s*\n\s*background: var\(--chan-000\)/
   .test(css), true, 'and the 000 box its own pink');

// ---- A new style is already on the photographer's list ----
// It has no picture of it, so it needs one. Nobody has to remember to
// press Mark, and nothing is flagged that already has a photo.
console.log('\n-- a new style needs a photo --');
const anSave = cut(npRepo, 'def save_style(', 'def delete_style(');

is(/if "needs_photo" not in values and not values\.get\("photo_url"\):/
   .test(anSave), true, 'a creating save raises the flag');
is(/UPDATE styles SET needs_photo = true WHERE id = %s/.test(anSave), true,
   'by writing true on the row it has just made');
// The hazard: run on every save and a style goes back on the list each
// time anyone fixes a typo on it, undoing a clear somebody meant.
is(anSave.indexOf('if "needs_photo" not in values')
   > anSave.indexOf('    if is_new:'), true,
   'and only on creation, never on a later save');
is(anSave.indexOf('if "needs_photo" not in values')
   < anSave.indexOf('if payload.get("matrix_parked")'), true,
   'inside that same block, so is_new is what guards it');
// A season copy has its own INSERT and needs_photo is skipped there, so
// this must not be the thing that decides a copy's flag.
is(/"past_sy_mark", "past_000_mark", "needs_photo",/.test(npRepo), true,
   'a season copy still starts unflagged, by _IMPORT_SKIP');

// ---- A photo arriving is not the same as the shot being right ----
// So the save asks before it takes the flag off, naming the picture.
console.log('\n-- the flag comes off when somebody says so --');
is(/const \[askClear, setAskClear\] = useState\(null\);/.test(whEd), true,
   'the save holds what it is about to ask about');
is(/\.\.\.\(pendingImage && saved\.needs_photo \? \[null\] : \[\]\),/.test(whEd),
   true, 'the garment’s own picture counts when its flag is still up');
is(/\.some\(\(cw\) => cw\.name === colour && cw\.needs_photo\)\),/.test(whEd),
   true, 'and every colour this save uploaded a photo for');
is(/if \(stillFlagged\.length\) setAskClear\(\{ styleId: saved\.id, shots: stillFlagged \}\);/
   .test(whEd), true, 'asked only when there is something to ask');
// `id` is empty on the first save of a new style — the route has not been
// rewritten yet — and that is exactly the save this prompt follows.
is(/const \{ styleId, shots \} = askClear;/.test(whEd), true,
   'the id travels with the question, not read from the route');
is(/await api\.updateMatrix\(styleId, \{ needs_photo: 'false' \}\);/.test(whEd),
   true, 'confirming clears the style’s own flag');
is(/await api\.colorwayNeedsPhoto\(styleId, colour, false\);/.test(whEd), true,
   'and each colour’s own');
// The point of the whole thing: a file landing does not clear it.
is(/needs_photo: 'false'/.test(cut(whEd, 'async function save(', 'async function clearAskedFlags')),
   false, 'the save itself never clears a flag');
is(/cancelLabel="Leave it up"/.test(whEd), true,
   'and the way out of the prompt says the flag stays up');
is(/cancelLabel = 'Cancel',/.test(fs.readFileSync('frontend/src/components/ui.jsx', 'utf8')),
   true, 'which the dialog only offers because it was given a name for it');

// ---- The Warehouse boxes stand in one place down the column ----
// The head row is a flex row and the rep sample's note is only on one of
// them, so an auto margin on the note pushed the boxes after it as well —
// one x on that row and another on every row below. The repeat flag is a
// second such note, which is why the push ended up on a span of its own
// rather than on Remove: the flag sits between Remove and the boxes.
is(/\.cw-gap \{ margin-right: auto; \}/.test(css), true,
   'the push is on the empty span every colourway row has');
is(/\.cw-ran \{[^}]*margin-right: auto/.test(css), false,
   'and not on the repeat flag, which only some rows carry');
is(/\.cw-rep \{[^}]*margin-left: auto/.test(css), false,
   'and not on the note that only the rep sample carries');
// Still at that end of the row, and still level with the field's label
// rather than the baseline of the box under it.
is(/\.cw-rep \{[^}]*align-self: flex-start/.test(css), true,
   'the note still rides at the top of the row');

// ---- Their word for the style letter is Style ----
console.log('\n-- the SKU captions --');
const tcEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/<span className="sku-cap">Style<\/span>/.test(tcEd), true,
   'the letter beside the style number is captioned Style');
is(/<span className="sku-cap">Line<\/span>/.test(tcEd), false,
   'and not Line, which was the workbook’s word');

// ---- Every name goes in in upper case ----
// A style name is the key sales data is matched on and a colourway name
// is the key the Matrix, the photo routes and save_style match a colour
// on. One typed in lower case is a second name for the same thing.
console.log('\n-- names are upper-cased on the way in --');
const tcMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const tcBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
is(/onChange=\{\(e\) => setNewName\(e\.target\.value\.toUpperCase\(\)\)\}/.test(tcMx),
   true, 'the Matrix’s add-a-style box');
is(/onChange=\{\(v\) => renameColorway\(i, v\.toUpperCase\(\)\)\}/.test(tcBom), true,
   'the BOM’s colourway name');
is(/update\(\{ name: e\.target\.value\.toUpperCase\(\) \}\)/.test(tcEd), true,
   'the editor’s style name');
is(/style_name_sy: e\.target\.value\.toUpperCase\(\)/.test(tcEd), true,
   'and its SY name');
is(/setName\(e\.target\.value\.toUpperCase\(\)\)/.test(
     fs.readFileSync('frontend/src/sections/AddStyle.jsx', 'utf8')), true,
   'and the front door’s add-a-style');
is(/e\.target\.value = e\.target\.value\.toUpperCase\(\);/.test(
     fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8')), true,
   'and a colour renamed on the card');

// ---- Channel is gone from the interface ----
// The screen that sets it says Warehouse; the screens that read it said
// Channel. Half and half was worse than either.
console.log('\n-- one word for it, everywhere --');
is(/<Field label="Channel">/.test(tcEd), false,
   'the readout has no label of its own');
// Because any label it had would be wrong: Warehouse twice on one screen,
// or a third name for one fact.
is(/<div className="checks-row">[\s\S]{0,1800}?<output className="chan-readout"/
   .test(tcEd), true, 'it sits on the row of boxes it reads');
is(/\.checks-row \.chan-readout \{/.test(css), true,
   'sized for that row rather than for a field');
is(/A colour with no warehouse is not on this sheet/.test(tcMx), true,
   'the AV sheets speak of warehouses');
is(/no channel recorded/.test(tcMx), false, 'and not about channels');
is(/aria-label="Warehouse"/.test(
     fs.readFileSync('frontend/src/pages/Margins.jsx', 'utf8')), true,
   'and so does the margins switch');

// ---- Two ways to throw a style away, both gated ----
// Deleting cascades through eight tables, so neither is one press.
console.log('\n-- the bin --');
is(/<button type="button" className="btn-chip ed-trash"/.test(tcEd), true,
   'the editor has one, at the foot of the panel');
is(/\{id && mayEditPanel && \(\n\s*<button type="button" className="btn-chip ed-trash"/
  .test(tcEd), true,
  'and only once there is a style to remove — and only for the account'
  + ' whose job the style is');
is(/onClick=\{\(\) => setConfirmGone\(true\)\}/.test(tcEd), true,
   'pressing it opens the gate, not the delete');
is(/open=\{confirmGone\}\n\s*danger/.test(tcEd), true, 'which is a danger gate');
is(/onConfirm=\{removeStyle\}/.test(tcEd), true, 'and only the gate deletes');
// Past the unsaved-changes guard on purpose: there is no longer a style
// for the unsaved work to belong to.
is(/snapshot\.current = JSON\.stringify\(form\);/.test(
     cut(tcEd, 'async function removeStyle', 'async function saveAndLeave')), true,
   'and leaving afterwards does not ask about unsaved work');

is(/className=\{`mx-bin\$\{binOver \? ' is-over' : ''\}`\}/.test(tcMx), true,
   'the Matrix has one too');
is(/sheet === 'master' && tab === 'layout' && season && groups\.length > 0 && \(\n\s*<button type="button"\n\s*className=\{`mx-bin/
   .test(tcMx), true, 'on the one sheet whose cards are dragged');
// Read before anything clears it: the card's own onDragEnd fires straight
// after the drop and sets `dragging` to null.
const tcDrop = cut(tcMx, 'onDrop={(e) => {\n              e.preventDefault();\n'
                       + '              // Read before anything clears it',
                   '<Trash2 size={22}');
is(/const id = live\.current\.dragging;/.test(tcDrop), true,
   'a drop reads the dragged card before the drag ends');
is(tcDrop.indexOf('const id = live.current.dragging')
   < tcDrop.indexOf('setDragging(null)'), true,
   'which is the only order that works');
is(/if \(row\) setBinAsk\(row\);/.test(tcDrop), true,
   'and opens the gate rather than deleting');
is(/onConfirm=\{\(\) => \{ const r = binAsk; setBinAsk\(null\); deleteStyle\(r\); \}\}/
   .test(tcMx), true, 'only the gate deletes');
// A press is not a delete. It is a place to drop a card, and saying so
// beats doing something a press should not be able to do.
is(/onClick=\{\(\) => toast\?\.\('Drag a style onto the bin to delete it'\)\}/
   .test(tcMx), true, 'pressing the bin deletes nothing');
is(/\.mx-bin\.is-over \{/.test(css), true, 'and it lights up under a card');
// 29 Dec 2026: "trashbin CXL collection so we know the deleted historical".
{
  const rp = fs.readFileSync('backend/app/repo.py', 'utf8');
  const del = cut(rp, 'def delete_style(', 'def set_photo(');
  is(del.indexOf('INSERT INTO deleted_styles') > 0
     && del.indexOf('INSERT INTO deleted_styles') < del.indexOf('DELETE FROM styles'), true,
     'a style is copied to CXL before it goes');
  is(/repo\.delete_style\(style_id, who\["username"\]\)/.test(
       fs.readFileSync('backend/app/routers/styles.py', 'utf8')), true, 'with who deleted it');
  is(/confdeltype = 'c'/.test(cut(rp, 'def _style_snapshot(', 'def deleted_styles(')), true,
     'and every table that cascades, asked of the database');
  is(/\{showsCxl && rows && \(\s*<CxlBlock items=\{cxlShown\}/.test(tcMx), true,
     'and CXL is the last block of the layout');
  // 31 Dec 2026: "in trashbin that we can restore it again".
  is(/onRestore=\{mayDeleteStyle \? restoreStyle : null\}/.test(tcMx), true,
     'who may delete a style may restore it');
  const cxlSrc = fs.readFileSync('frontend/src/sections/CxlBlock.jsx', 'utf8');
  is(/onRestore && s\.restorable && \(/.test(cxlSrc), true, 'not one of YR or SALE');
  is(/onClick=\{\(\) => setAsk\(s\)\}/.test(cxlSrc) && /onConfirm=\{restore\}/.test(cxlSrc), true,
     'and it asks first');
}

// ---- The shelf: the Matrix Master layout, under the board ----
// Until now the only way onto the board was to know a name and type it.
// That fetches a style you already have in mind, and the board is for
// looking at what the season HAS and pulling pieces out of it.
console.log('\n-- the shelf --');
const shx = fs.readFileSync('frontend/src/sections/Playground.jsx', 'utf8');
const shelf = cut(shx, 'const shelf = useMemo(', 'const foldShelf');

is(/<div className="pg-shelf">/.test(shx), true, 'the board has a shelf');
is(shx.indexOf('<div className="pg-board"') < shx.indexOf('<div className="pg-shelf">'),
   true, 'under the board, which is what the page is for');
// Same rows, same order: /api/matrix answers in matrix_order, so the
// shelf reads down a collection the way the sheet reads across it.
is(/for \(const r of known \|\| \[\]\)/.test(shelf), true,
   'drawn from the rows the board already fetches');
is(/if \(r\.matrix_parked\) continue;/.test(shelf), true,
   'without the parked ones, which are not on the layout');
is(/const name = r\.collection \|\| 'No collection';/.test(shelf), true,
   'grouped by collection, like the sheet');
// A Map, so the groups come out in the order the rows arrived rather than
// alphabetically — the sheet's order is the answer, not a new one.
is(/const by = new Map\(\);/.test(shelf) && !/\.sort\(/.test(shelf), true,
   'in the order the sheet has them, not sorted afresh');

// Two ways up onto the board, because they are different jobs: a board of
// forty is built by pressing, and a drag is for putting one style in one
// place.
is(/draggable=\{!on && !full\}/.test(shx), true, 'a style can be dragged up');
is(/onClick=\{\(\) => drop\(r\)\}/.test(shx), true, 'or pressed on');
is(/disabled=\{on \|\| full\}/.test(shx), true,
   'and neither works on one already up, or on a full board');
is(/\.pg-pick\.is-on \{/.test(css), true,
   'one already up stays on the shelf, dimmed');

// The two drags are held apart: `dragging` reorders the board, `picking`
// adds to it. One state for both would make a reorder of card A look like
// an add of whatever was last touched.
is(/const \[picking, setPicking\] = useState\(null\);/.test(shx), true,
   'a shelf drag is not the same state as a board drag');
is(/if \(picking\) drop\(picking, c\.id\);\n\s*else if \(dragging != null\)/.test(shx),
   true, 'a card takes either, and knows which it got');
// Without this the board behind takes the same drop and puts the style on
// the END — both handlers close over the same `cards`, so the later write
// simply wins and the place it was dropped is lost.
is(/e\.stopPropagation\(\);/.test(cut(shx, 'onDrop={(e) => {\n                e.preventDefault();',
                                     'onDoubleClick={() => onOpen')), true,
   'a drop on a card stops at that card');
is(/drop\(picking\);\n\s*setPicking\(null\);/.test(shx), true,
   'and bare board puts it on the end');
// addCard is the one that decides: already on the board, or a full board,
// and it returns the same array.
is(/const added = refreshCards\(addCard\(cards, style\), known\);/.test(shx), true,
   'one card per style, decided in playground.js');
is(/put\(onto == null \|\| added === cards\n\s*\? added : moveCard\(added, style\.id, onto\)\);/
   .test(shx), true, 'and a style that did not go on is not then moved');

// ---- The season pill changes the season ----
// It was a link to the front door, which is where the season is chosen —
// so changing season from a board meant leaving the board, picking, and
// coming back to it.
console.log('\n-- the season pill --');
const stag = fs.readFileSync('frontend/src/components/SeasonTag.jsx', 'utf8');

is(/<button type="button"\n\s*className=\{`band-season\$\{season \? '' : ' is-empty'\}\$\{open \? ' is-open' : ''\}`\}/
   .test(stag), true, 'the pill is a button, and says when it is open');
is(/<Link /.test(stag), false, 'and no longer a link to the front door');
is(/aria-haspopup="listbox"/.test(stag) && /role="listbox"/.test(stag), true,
   'that opens a list');
is(/onClick=\{\(\) => pick\(c\)\}/.test(stag) && /writeSeason\(code\);/.test(stag),
   true, 'and picking from it moves the whole app');
// Not a copy held on the page: writeSeason is the one place the season
// lives, so every screen and the palette follow in the same breath.
is(/import \{ useSeason, writeSeason, seasonName \} from '\.\.\/season\.js';/
   .test(stag), true, 'through season.js, with no local copy to drift');

// The tag is on six screens and most visits never change season.
is(/if \(!open \|\| codes !== null\) return undefined;/.test(stag), true,
   'the list is fetched when the pill is first pressed, not on mount');
is(/\.catch\(\(\) => \{ if \(live\) setCodes\(\[\]\); \}\);/.test(stag), true,
   'and a failed fetch says so rather than spinning');

// mousedown, not click: a press that starts outside has already decided
// to leave, and waiting for the release leaves the menu over whatever was
// aimed at.
is(/document\.addEventListener\('mousedown', away\);/.test(stag), true,
   'a press anywhere else shuts it');
is(/if \(e\.key === 'Escape'\) setOpen\(false\);/.test(stag), true,
   'and so does Escape');
is(/return \(\) => \{\n\s*document\.removeEventListener\('mousedown', away\);\n\s*document\.removeEventListener\('keydown', key\);/
   .test(stag), true, 'both taken off again when it shuts');

// Named in full — FALL 27, not F27 — because the pill says it that way.
is(/\{seasonName\(c\)\}/.test(stag), true, 'the list reads as the pill does');
is(/className=\{`band-season-pick\$\{c === season \? ' on' : ''\}`\}/.test(stag),
   true, 'the one showing is marked');
is(/\.band-season-pick\.on \{/.test(css), true, 'and drawn as marked');
// The auto margin holds the pill and the sign-out apart. On a child of
// the new box it would push nothing.
is(/\.band-season-box \{ margin-left: auto; position: relative; \}/.test(css),
   true, 'the push moved to the box the pill now sits in');
is(/\.band-season \{[^}]*margin-left: auto/.test(css), false,
   'and off the pill itself');

// -- the yarn badges on the Matrix Master card --
// The availability sheets have carried POODLE / GRASSY and CHUNKY / 1 PLY
// over the cell for a while. The Matrix card is the sheet the team arranges
// by, so the same two words belong on it, drawn by the same classes: a badge
// that looks different on two screens is read as a different fact.
const bgCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
is(/import \{ plyBadge, yarnBadge \} from '\.\.\/yarn\.js';/.test(bgCard), true,
   'the card reads the words out of yarn.js, not its own copy of the rule');
is(/const yarnWord = yarnBadge\(s\.name, s\.yarn_type, s\.name_temporary\);/.test(bgCard), true,
   'the yarn word comes from the name AND the yarn column');
is(/const plyWord = plyBadge\(s\.name, s\.name_temporary, s\.ply\);/.test(bgCard), true,
   'the weight comes from the name');
is(/\{\(yarnWord \|\| plyWord\) && \(\n\s*<span className="sy-badges">/.test(bgCard),
   true, 'nothing is drawn when the style has neither');
is(/\{yarnWord && \(<span className="sy-badge yarn">\{yarnWord\}<\/span>\)\}/
   .test(bgCard), true, 'the yarn badge uses the sheets\u2019 own class');
is(/className=\{`sy-badge \$\{plyWord === 'CHUNKY' \? 'chunky' : 'ply'\}`\}/
   .test(bgCard), true, 'and CHUNKY is coloured apart from 1 PLY, as there');
// Inside the frame, so they sit over the photo rather than under the name.
is(/: <Shirt size=\{38\} strokeWidth=\{1\.3\} \/>\}\n\n\s*\{\(yarnWord \|\| plyWord\)/
   .test(bgCard), true, 'they go in the photo frame, straight after the photo');
// .sheet-photo-add is absolute bottom-centre too, and .sy-badges is
// pointer-events: none, so without this the two would print over each other
// the moment somebody hovers a card.
is(/\.sheet-photo:hover \.sy-badges \{ opacity: 0; \}/.test(css), true,
   'the badges step aside for the add-photo button');
is(/\.sy-badges \{ transition: opacity 120ms ease; \}/.test(css), true,
   'and fade rather than blink');

// -- which attribute rows a card carries --
// All ten or none was the only choice. Ten rows is most of a card's height,
// and somebody comparing gauges across a collection wants the gauge and
// nothing else. The box is still the block; the caret narrows it.
const amUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
const amCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const amMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const amPrint = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');
// Ends on `const blank`, not on the next `];`: cut() looks for its end
// marker from the top of the file, and MARK_KEYS now closes with one first.
const ATTRIBUTES_COUNT = (cut(amCard, 'export const ATTRIBUTES = [',
  'const blank = (v)').match(/^\s*\{ key: '/gm) || []).length;

is(/export function CheckBoxMenu\(\{ label, checked, onChange, title,\n\s*items = \[\], picked = null, onPick \}\)/
   .test(amUi), true, 'the control is a CheckBox that also carries a list');
// null, not the full list. Stored as the full list, an attribute added
// later would be hidden from everyone who had ever opened this menu.
is(/const all = picked === null;/.test(amUi), true,
   'nothing chosen means all of them');
is(/const on = \(k\) => all \|\| picked\.includes\(k\);/.test(amUi), true,
   'and every part reads as on while that holds');
is(/onPick\(next\.length === items\.length \? null : next\);/.test(amUi), true,
   'ticking the last one back on returns to all, not to a full list');
is(/onPick\(all \? \[\] : null\)/.test(amUi), true,
   'the top button is All when it is a subset and None when it is not');
is(/\{all \? 'None' : 'All'\}/.test(amUi), true, 'and says which');
// The same close as the season pill: a press that starts outside has
// already decided to leave.
is(/const away = \(e\) => \{ if \(!box\.current\?\.contains\(e\.target\)\) setOpen\(false\); \};/
   .test(amUi), true, 'a press anywhere else shuts the list');
is(/if \(e\.key === 'Escape'\) setOpen\(false\);/.test(amUi), true,
   'and so does Escape');
is(/document\.removeEventListener\('mousedown', away\);\n\s*document\.removeEventListener\('keydown', key\);/
   .test(amUi), true, 'both taken off again when it shuts');
// A count only when it is a subset: "10 of 10" says nothing, and a number
// that is always there stops being read.
is(/\{!all && <span className="checkmenu-count">\{count\}<\/span>\}/.test(amUi),
   true, 'the caret carries the count when some are hidden');
is(/className=\{`checkmenu-caret\$\{all \? '' : ' is-some'\}`\}/.test(amUi), true,
   'and is marked so it can be drawn apart');

// The card takes a comma string, NOT an array: 300 cards are memoised on a
// shallow compare, so a fresh array every render would re-render the lot.
is(/^\s*detailKeys = null,$/m.test(amCard), true,
   'the card takes the chosen rows, all of them by default');
is(/const wantAttrs = detailKeys === null \? null : new Set\(detailKeys\.split\(','\)\);/
   .test(amCard), true, 'null is all of them, a list is exactly those');
is(/const attrs = details\n\s*\? attributesOf\(s\)\.filter\(\(a\) => !wantAttrs \|\| wantAttrs\.has\(a\.key\)\)\n\s*: \[\];/
   .test(amCard), true, 'and the block is off on top of that, not instead');
// attributesOf keeps the sheet's own order, so the rows read the same way
// whatever order they were ticked in.
is(/\{attrs\.length > 0 && \(\n\s*<dl className="sheet-attrs">/.test(amCard), true,
   'every row unticked draws no list at all, not an empty one');
is(/\{attrs\.map\(\(a\) => \(/.test(amCard), true, 'and the rows drawn are those');
is(/\{details && \(\n\s*<dl className="sheet-attrs">/.test(amCard), false,
   'the old all-or-nothing gate is gone');

// The choice is this person's way of looking at the sheet, so it lives in
// this browser beside the other three switches.
is(/const ATTR_KEY = new Set\(ATTRIBUTES\.map\(\(a\) => a\.key\)\);/.test(amMx),
   true, 'the Matrix knows the card’s own keys');
is(/const kept = keys\.filter\(\(k\) => ATTR_KEY\.has\(k\)\);/.test(amMx) && /\? keptRows\(\[\.\.\.parsed\.detailKeys,/
   .test(amMx), true, 'a stored choice is checked against them');
// 28 Dec 2026: "in the matrix, by default it only shows sleeve category,
// sleeve length and the S/M tinggi and lebar". On 31 Dec the sleeve length
// went and Other came, "above Tinggi". Run against a stored choice
// from before, one from after, and none.
{
  const run = (stored) => new Function('window', 'ATTRIBUTES', 'DEFAULT_ROWS',
    `${cut(amMx, "const BLOCKS_KEY = ", 'const writeBlocks')}\nreturn readBlocks();`)(
    { localStorage: { getItem: () => stored } },
    ['gauge_detail', 'sleeve_category', 'other_tags', 'length_sm', 'width_sm'].map((key) => ({ key })),
    ['sleeve_category', 'other_tags', 'length_sm', 'width_sm']).detailKeys;
  const four = ['sleeve_category', 'other_tags', 'length_sm', 'width_sm'];
  is(run(null), four, 'the sheet opens on the four rows');
  is(run('{"checklist":false,"detailKeys":null}'), four, 'also where an older choice was kept');
  is(run('{"v":2,"detailKeys":null}'), null, 'all of them, picked since, stays all of them');
  is(run('{"v":3,"detailKeys":["gauge_detail","gone"]}'), ['gauge_detail'], 'and so does a list');
  is(run('{"v":2,"detailKeys":["sleeve_category","sleeve_length"]}'), ['sleeve_category', 'other_tags'],
     'a list from before Other was a row gets it once, and loses the sleeve length');
  is(run('{"v":3,"detailKeys":["ply","yarn_type"]}'), four, 'a list of rows that are all gone is the usual ones again');
  is(run('{"v":3,"detailKeys":["gauge_detail","sleeve_category","other_tags","length_sm","width_sm","ply"]}'), null,
     'and one with every row that is left is all of them');
  is(run('{"v":2,"detailKeys":[]}'), [], 'and no rows at all stays no rows');
  is(/export const DEFAULT_ROWS = \['sleeve_category', 'other_tags', 'length_sm', 'width_sm'\];/.test(amCard),
     true, 'and those are the four');
  is(/JSON\.stringify\(\{ \.\.\.value, v: BLOCKS_VERSION \}\)/.test(amMx), true, 'a choice is kept with its version');
}
is(/checklist: true, details: true, detailKeys: DEFAULT_ROWS, editing: true, notes: true,/
   .test(amMx), true, 'and a browser that cannot remember draws the four');
is(/<CheckBoxMenu label="Attributes" checked=\{blocks\.details\}/.test(amMx), true,
   'the Attributes switch is the one with the list');
is(/items=\{ATTRIBUTES\}\n\s*picked=\{blocks\.detailKeys\}\n\s*onPick=\{showBlock\('detailKeys'\)\}/
   .test(amMx), true, 'fed by the card’s own list, written beside the rest');
is(/const detailKeys = useMemo\(\n\s*\(\) => \(blocks\.detailKeys === null \? null : blocks\.detailKeys\.join\(','\)\),\n\s*\[blocks\.detailKeys\]\);/
   .test(amMx), true, 'joined once, not per card');
is(/detailKeys=\{detailKeys\}/.test(amMx), true, 'and handed to every card');

// What was set up on screen is what comes out of the printer.
is(/\.\.\.\(blocks\.details && detailKeys !== '' \? \{\} : \{ details: '0' \}\),/
   .test(amMx), true, 'every row unticked prints as the block switched off');
is(/\.\.\.\(detailKeys \? \{ rows: detailKeys \} : \{\}\),/.test(amMx), true,
   'and a subset travels in the address');
is(/const pickedRows = params\.get\('rows'\);/.test(amPrint), true,
   'which the printed sheet reads');
is(/\.filter\(\(k\) => ATTRIBUTES\.some\(\(a\) => a\.key === k\)\)/.test(amPrint),
   true, 'checking a stale link’s keys against the card as well');
is(/detailKeys=\{blocks\.detailKeys\}/.test(amPrint), true,
   'and draws exactly those');
is(/<CheckBoxMenu label="Details"/.test(amPrint), true,
   'the print toolbar carries the same list, so the sheet can be narrowed there');
is(/if \(keys === null\) next\.delete\('rows'\); else next\.set\('rows', keys\.join\(','\)\);/
   .test(amPrint), true, 'all of them clears the parameter rather than writing it out');
// The whole point of narrowing is a shorter card. A page that still
// budgets for ten prints half the rows of cards it could have held.
is(/const \{ checklist = true, details = true, detailRows = 5 \} = blocks;/
   .test(amPrint), true, 'the page-height sum knows how many rows there are');
// Written out because cardHeightMm is lifted out of the file and run on
// its own above, without the import. This is what keeps the two in step.
// Twelve on 28 Dec 2026: Tinggi and Lebar at S/M. Ten the day after, when
// Weight and Printed came off.
// Eleven with the similar styles, later that day. Five on 2 Jan 2027: "can you
// also remove the unticked one?", of the gauge, construction, base body,
// length category, ply and yarn.
is(ATTRIBUTES_COUNT, 5,
   'and five is still how many attribute rows the card has');
is(/\+ \(details \? detailRows : 0\) \* \(type\.body \* MM_PER_PT \* 1\.35\);/
   .test(amPrint), true, 'and counts those, not always ten');
is(/\(details \? 10 : 0\)/.test(amPrint), false, 'the fixed ten is gone');
is(/detailRows: detailKeys === null\n\s*\? ATTRIBUTES\.length\n\s*: detailKeys\.split\(','\)\.filter\(Boolean\)\.length,/
   .test(amPrint), true, 'counted off the keys the address asked for');

// The panel is a panel over the page, not part of the dark bar.
is(/\.checkmenu \{ position: relative; display: inline-flex; align-items: center; \}/
   .test(css), true, 'the list hangs off the switch');
is(/\.checkmenu-list \{\n\s*position: absolute; top: calc\(100% \+ 7px\); left: 0; z-index: 70;/
   .test(css), true, 'and sits above everything on the sheet');
// A flat override beats .check input:checked + .box, which left every
// ticked row looking empty on the dark bar's own panel.
is(/\.mx-bar-shows \.checkmenu-list \.check input:not\(:checked\) \+ \.box \{/
   .test(css), true, 'the bar’s white box is undone only where nothing is ticked');
is(/@media print \{ \.checkmenu-caret, \.checkmenu-list \{ display: none !important; \} \}/
   .test(css), true, 'none of the control goes on paper');

// -- what a hand mark means, under the pointer --
// The band with its star and the three highlighter colours are the only marks
// the app derives nothing for: they mean whatever the team decided this
// season. LegendKey carried five blank rows waiting for those words since
// the file was written, and a blank row in a key explains nothing.
const mkCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const mkMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const mkLeg = fs.readFileSync('frontend/src/sections/LegendKey.jsx', 'utf8');
const mkRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const mkRouter = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
const mkApi = fs.readFileSync('frontend/src/api.js', 'utf8');

// Both ends build the list the same way, off the same two colour lists, so
// a second band colour is one line in each and never a list that drifted.
is(/export const MARK_KEYS = \[\n\s*\.\.\.BAND_COLOURS\.map\(\(c\) => `band-\$\{c\}`\),\n\s*\.\.\.HIGHLIGHTS\.map\(\(c\) => `hl-\$\{c\}`\),\n\];/
   .test(mkCard), true, 'the card builds the mark list off its own colours');
is(/MARK_KEYS = \(\n\s*\[f"band-\{c\}" for c in BAND_COLOURS\]\n\s*\+ \[f"hl-\{c\}" for c in HIGHLIGHT_COLOURS\]\n\)/
   .test(mkRepo), true, 'and the server builds the same one off its own');
is(/export const MARK_LABEL = \{/.test(mkCard), true,
   'each mark has a name for the popup to head itself with');

// Only where there IS a mark. An empty bar means nothing was marked, which
// needs no explaining — and a popup on every blank bar of 300 cards would
// follow the pointer across the whole sheet.
is(/\{\.\.\.peekAt\(s\.matrix_band && `band-\$\{s\.matrix_band\}`\)\}/
   .test(mkCard), true, 'the band bar offers its own key');
// 30 Dec 2026: "purple band and star should be one not separated".
is(/band-star/.test(mkCard + mkLeg + mkRepo), false, 'and the star has none of its own');
is(/\{ key: 'band-purple', token: 'band-purple', mark: '\\u2605', label: 'Purple star band' \}/.test(mkLeg), true,
   'the key draws them as one, the star on its colour');
is((mkCard.match(/\{\.\.\.peekAt\(s\.matrix_highlight && `hl-\$\{s\.matrix_highlight\}`\)\}/g)
   || []).length, 2,
   'and BOTH highlight bars do — the editable one and the read-only one');
// One helper, so a mark cannot be given the way in without the way out.
is(/onMouseLeave: \(\) => onMarkPeek\(null\),/.test(mkCard), true,
   'and every one of them takes the popup away again');
is(/if \(!onMarkPeek \|\| !want\.length\) return null;/.test(mkCard), true,
   'a mark that is not there gets no listeners at all');
is(/^\s*onMarkPeek = null,$/m.test(mkCard), true,
   'a card given no handler draws no popup, which is the printed sheet');

// .sheet-card is overflow: hidden, so a popup inside a card is cut off at
// its own column. One fixed popup for the sheet, positioned from the bar.
is(/\.sheet-card \{[^}]*overflow: hidden/.test(css), true,
   'the card still clips its contents');
is(/\.mark-peek \{\n\s*position: fixed; z-index: 80; transform: translateX\(-50%\);/
   .test(css), true, 'so the popup is fixed, not absolute');
is(/\.mark-peek \{[^}]*pointer-events: none;/.test(css), true,
   'and cannot take the hover that opened it');
is(/left: Math\.min\(Math\.max\(markPeek\.x, 130\), window\.innerWidth - 130\),/
   .test(mkMx), true, 'a card at the right edge does not push it off-screen');
is(/const showPeek = useCallback\(/.test(mkMx), true,
   'the handler is identity-stable, so 300 memoised cards stay memoised');
is(/onMarkPeek=\{showPeek\}/.test(mkMx), true, 'and every card gets that one');

is(/\? markPeek\.keys\.filter\(\n\s*\(k\) => !MARK_KEYS\.includes\(k\) \|\| markNotes\[k\]\)\n\s*: markPeek\.keys\.slice\(0, 1\)/
   .test(mkMx), true,
   'an unexplained HAND mark is dropped; a fixed legend row never is');
is(/\{markNotes\[key\] \|\| 'Nobody has written what this means yet'\}/.test(mkMx),
   true, 'and a mark nobody has explained says so, rather than nothing');
is(/\.mark-peek-note\.is-blank \{ font-style: italic;/.test(css), true,
   'drawn apart from a real answer');

// Per season: "purple" this season is not what it meant last. Cleared
// while the next season's answer is in flight, so the popup cannot show
// the old season's words over the new season's cards.
is(/useEffect\(\(\) => \{\n\s*setMarkNotes\(\{\}\);\n\s*if \(!season\) return undefined;/
   .test(mkMx), true, 'the notes are re-read, and emptied, per season');
is(/\[season\]\);/.test(cut(mkMx, 'setMarkNotes({});', '[season]);') + '[season]);'),
   true, 'and that is what it watches');
is(/season_id\s+bigint NOT NULL REFERENCES seasons\(id\) ON DELETE CASCADE,\n\s*mark\s+text NOT NULL,/
   .test(fs.readFileSync('backend/migrations/versions/0047_mark_notes.py', 'utf8')),
   true, 'the table is keyed by season and mark');

// A blank is not an answer: "nobody has said" and "somebody said nothing"
// are the same fact, and one of them would sit in the table looking like
// the other.
is(/if note:\n(.|\n)*?else:\n\s*cur\.execute\(\n\s*"DELETE FROM mark_notes WHERE season_id = %s AND mark = %s",/
   .test(mkRepo), true, 'clearing the box deletes the row');
is(/if mark not in MARK_KEYS:\n\s*raise ValueError\(/.test(mkRepo), true,
   'and a mark the card never draws is refused');
// Anchored on the WRITE’s own delete branch: the reader has the same
// return line, so a loose match passed whatever set_mark_note gave back.
is(/"DELETE FROM mark_notes WHERE season_id = %s AND mark = %s",\n\s*\(season_id, mark\)\)\n\s*cur\.execute\(\n\s*"SELECT mark, note FROM mark_notes WHERE season_id = %s",\n\s*\(season_id,\)\)\n\s*return \{r\["mark"\]: r\["note"\] for r in cur\.fetchall\(\)\}/
   .test(mkRepo), true,
   'a write re-reads and gives back the season’s whole set, not just the row');
is(/@router\.get\("\/mark-notes"\)/.test(mkRouter), true, 'there is a route to read them');
is(/@router\.put\("\/mark-notes"\)/.test(mkRouter), true, 'and one to write one');
is(/markNotes: \(season\) =>/.test(mkApi), true, 'the client reads them by season');
is(/setMarkNote: \(season, mark, note\) =>/.test(mkApi), true, 'and writes one at a time');

// The key is where they are set down; the sheet is where they are read.
is(/export const MARKED_BY_HAND = \[/.test(mkLeg), true,
   'the key lists the four hand marks');
is(/STILL TO SAY/.test(mkLeg), false,
   'and the five blank rows that waited for them are gone');
is(/markNotes = null, onMarkNote = null \}\)/.test(mkLeg), true,
   'given the notes it shows them, given a writer it takes them');
is(/onChange=\{\(e\) => onMarkNote\(m\.key, e\.target\.value, false\)\}\n\s*onBlur=\{\(e\) => onMarkNote\(m\.key, e\.target\.value, true\)\}/
   .test(mkLeg), true, 'typing shows at once; only leaving the box writes');
is(/if \(!commit\) return;/.test(mkMx), true, 'which is what the page does with it');
// Without a season there is nothing to write into.
is(/markNotes=\{season \? markNotes : null\}/.test(mkMx), true,
   'no season, no hand-mark section');
is(/onMarkNote=\{season && blocks\.editing && mayArrange\n\s*\? saveMarkNote : null\}/
  .test(mkMx), true, 'and Editing off makes the key a key, not a form — as'
  + ' does an account that does not arrange the sheets');
is(/@media print \{ \.mark-peek, \.legend-hand \{ display: none !important; \} \}/
   .test(css), true, 'none of it goes on paper');

// -- the key comes to the pointer, on every mark --
// Not only the band and the highlight. Everything the Legend explains is
// hoverable, and what pops up IS the legend row — the same chip and the
// same words — because it is the same object. Two texts for one mark
// would drift the first time either was reworded.
is(/export const MARK_LOOKUP = Object\.fromEntries\(\n\s*\[\.\.\.LEGEND, \.\.\.MARKED_BY_HAND\]\n\s*\.filter\(\(r\) => r\.key\)\.map\(\(r\) => \[r\.key, r\]\)\);/
   .test(mkLeg), true, 'one lookup, built from the key itself');
is(/const row = MARK_LOOKUP\[key\];/.test(mkMx), true,
   'the popup resolves a mark to its legend row');
is(/<span className="legend-label">\{row\?\.label \|\| key\}<\/span>/.test(mkMx), true,
   'and prints that row’s own words');
// The panel's classes, so the chip is the panel's chip: round, crossed,
// ringed, and filled from the palette the cards draw from.
is(/className=\{`legend-swatch\$\{row\?\.round \? ' round' : ''\}`\n\s*\+ `\$\{row\?\.cross \? ' crossed' : ''\}\$\{row\?\.mark \? ' starred' : ''\}`\}/
   .test(mkMx), true, 'drawn with the panel’s own chip');
is(/export const markFill = \(row\) => \(row\?\.token \? colourOf\(row\.token\) : row\?\.swatch\);/
   .test(mkLeg), true, 'filled from the palette, so a tuned colour follows');
is(/\.mark-peek \.legend-swatch \{ outline: 1px solid rgba\(255, 255, 255, 0\.45\); \}/
   .test(css), true, 'and a white chip keeps an edge on the dark popup');

// One helper for every target, so no mark can get half the wiring.
is(/const peekAt = \(\.\.\.keys\) => \{/.test(mkCard), true,
   'the card has one way to make a mark hoverable');
is((mkCard.match(/\{\.\.\.peek(At\(|\})/g) || []).length, 7,
   'and uses it on all seven marks the key explains');

// The number: the Legend's own first section. White is BOTH and also
// nothing-recorded — one key, because the cell draws them the same.
is(/const peek = peekAt\(tone === 'whs' \? 'chan-000'\n\s*: tone === 'sy' \? 'chan-sy' : 'chan-both'\);/
   .test(mkCard), true, 'the number cell points at The number');
is((mkCard.match(/\{\.\.\.peek\}/g) || []).length, 2,
   'on the printed card and the clickable one alike');

// Above the photo. The ring is its own row — it says a different thing
// from the dot under it — so a ringed dot brings up both.
is(/\{\.\.\.peekAt\(on \? \(channel === 'sy' \? 'dot-sy' : 'dot-000'\)\n\s*: 'dot-off',\n\s*ringed && 'dot-ring'\)\}/
   .test(mkCard), true, 'a circle points at its own row, and the ring at the ring’s');

// A colourway row carries two of the Legend's sections at once.
is(/\{\.\.\.peekAt\(penKey, lit === 'yellow' && 'lit-yellow'\)\}/.test(mkCard), true,
   'a colourway row points at its pen');
// Grey is every row until somebody marks it: a line saying "Nothing said
// about it" on every hover is a line that stops being read.
is(/lit === 'yellow'/.test(mkCard), true, 'and only at a hand-marked background');
// The third band writes its own two: green there is "New colour", not
// "New colour — 000 + SY", and the key says so in two separate rows.
is(/: `pen-\$\{pen \|\| 'black'\}-\$\{zone === 'extra' \? 'sy' : 'both'\}`;/.test(mkCard),
   true, 'and the SY-only band points at the SY-only pens');
is(/key: 'pen-green-sy', token: 'pen-green', label: 'New colour'/.test(mkLeg), true,
   'which the key has a row for');
is(/key: 'pen-green-both', token: 'pen-green', label: 'New colour — 000 \+ SY'/
   .test(mkLeg), true, 'apart from the row for the other two bands');
// The Misc pens and the 000-only pair say the same thing in every band,
// so they keep one key; green and black read differently in the SY-only
// band and carry it. Without this the three hand pens would have pointed
// at nothing and the popup would have printed a slug.
is(/export const ONE_KEY_PENS = \['red', 'purple', 'blue', 'magenta', 'lightpink'\];/
   .test(mkCard), true, 'five pens mean one thing wherever they are drawn');
is(/const penKey = ONE_KEY_PENS\.includes\(pen\)\n\s*\? `pen-\$\{pen\}`/.test(mkCard),
   true, 'and are keyed without a band');
// penOf returns '' for black, which is not a token and needs its own name.
is(/pen \|\| 'black'/.test(mkCard), true, 'black is named, not left empty');

// Every key a card can ask for has to exist, or the popup prints a slug.
const askedFor = [...new Set(
  (mkCard.match(/'(chan-(?:000|sy|both)|dot-(?:000|sy|off|ring)|lit-yellow)'/g) || [])
    .map((q) => q.slice(1, -1)))];
is(askedFor.length, 8, 'the card asks for eight fixed keys by name');
for (const key of askedFor) {
  is(new RegExp(`key: '${key}'`).test(mkLeg), true, `the key has a row for ${key}`);
}
for (const pen of ['pen-green-both', 'pen-black-both', 'pen-green-sy',
                   'pen-black-sy', 'pen-magenta', 'pen-lightpink',
                   'pen-red', 'pen-purple', 'pen-blue']) {
  is(new RegExp(`key: '${pen}'`).test(mkLeg), true, `and one for ${pen}`);
}

// -- one door to the Matrix, and it asks which one --
// The band carried a Matrix link on five screens and the editor carried
// "Show in Matrix". Two doors to the same room, and the link was the
// worse one: it dropped you at whatever season the Matrix last had, with
// nothing selected. The button carries the style, its season and its
// collection — and now asks which of the five sheets.
const smEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const smMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const smPrice = fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8');

for (const page of ['ColorTable', 'Checklist', 'Design', 'Browse', 'StyleEditor']) {
  const src = fs.readFileSync(`frontend/src/pages/${page}.jsx`, 'utf8');
  is(/<Link to="\/matrix" className="band-link">/.test(src), false,
     `no Matrix link in the band on ${page}`);
  // An icon left imported but unused is the other half of this change.
  is(/\bRuler\b/.test(src) && !/icon: Ruler/.test(src), false,
     `and no Ruler left over on ${page}`);
}
// StyleEditor still draws one: the Index Matrix tile. Checking the import
// is there, because a stripped import is a ReferenceError the build does
// not catch — esbuild does not resolve identifiers.
is(/Ruler.*from 'lucide-react';/.test(smEd), true,
   'the editor keeps Ruler for its Index Matrix tile');
is(/\{ key: 'measurements', label: 'Index Matrix', icon: Ruler \},\n\s*\{ key: 'bom'/
   .test(smEd), true, 'and the eight section tiles are still one array');

is(/\{ key: 'master', label: 'Matrix Master' \},\n\s*\{ key: 'pricing', label: 'Pricing Matrix' \},/
   .test(smEd), true, 'the button offers the Matrix’s own five sheets');
is(/\{ key: 'syav', label: 'SY-AV Matrix', av: 'sy' \},\n\s*\{ key: '000av', label: 'Rep Color', av: '000' \},[\s\S]*?\{ key: 'rep', label: 'Placement', rep: true \},\n\s*\{ key: 'shoot', label: 'Shoot Matrix' \},\n\];/
   .test(smEd), true, 'and only the two availability sheets name a channel; Placement and Shoot are offered');
// The Matrix decides what ?sheet= will take; an option it would refuse
// would open the sheet the Matrix falls back to, silently.
const takes = cut(smMx, "const SHEETS = [", "];");
for (const key of ['master', 'pricing', 'syav', '000av', 'shoot', 'rep']) {
  is(takes.includes(`'${key}'`), true, `and the Matrix accepts sheet=${key}`);
}
is((cut(smEd, 'const MATRIX_SHEETS = [', '// Yarn colours are named')
  .replace(/^\s*\/\/.*$/gm, '')
  .match(/\{ key: '[^']+', label: /g) || []).length, 6,
   'six, with nothing the Matrix has never heard of');

// Matrix Master is the Matrix's default, so its address says nothing —
// the same rule the Matrix writes its own address by.
is(/sheet: sheet === 'master' \? '' : sheet,/.test(smEd), true,
   'Matrix Master travels as no sheet at all');
is(/\}\)\.filter\(\(\[, v\]\) => v\)\)\}`/.test(smEd), true, 'and an empty one is dropped');
is(/const matrixHref = matrixAt\('master'\);/.test(smEd), true,
   'which is also where a deleted style sends you back to');

is(/if \(dirty\) leaveTo\(href\); else navigate\(href\);/.test(smEd), true,
   'unsaved work still prompts, whichever sheet was picked');
is(/const away = \(e\) => \{\n\s*if \(!sheetPickRef\.current\?\.contains\(e\.target\)\) setSheetPick\(false\);\n\s*\};/
   .test(smEd), true, 'a press anywhere else shuts the menu');
is(/if \(e\.key === 'Escape'\) setSheetPick\(false\);/.test(smEd), true,
   'and so does Escape');
is(/document\.removeEventListener\('mousedown', away\);\n\s*document\.removeEventListener\('keydown', key\);/
   .test(cut(smEd, 'if (!sheetPick) return undefined;', 'const goToMatrix')),
   true, 'both taken off again when it shuts');
is(/aria-haspopup="menu"/.test(smEd), true, 'the button says it opens a menu');
is(/<div className="ed-sheet-menu" role="menu">/.test(smEd), true, 'and it is one');
// It sits low in the photo column; a menu dropping from it would be off
// the foot of the panel as often as not.
is(/\.ed-sheet-menu \{\n\s*position: absolute; bottom: calc\(100% \+ 6px\);/.test(css),
   true, 'the menu opens upward');

// ?style= scrolls to [data-style-id]. Without it on the other sheets the
// pick opened the right sheet and left you to find the style yourself.
is(/const el = document\.querySelector\(`\[data-style-id="\$\{focusId\}"\]`\);/
   .test(smMx), true, 'the jump scrolls to the style by that attribute');
is(/data-style-id=\{s\.id\}/.test(card), true, 'the layout card carries it');
is(/data-style-id=\{s\.id\}/.test(smPrice), true, 'the price card carries it');
is(/data-style-id=\{r\.id\}/.test(smMx), true, 'and an AV group carries it');

console.log('\n-- a sheet the style has no row on is not offered --');
// "when the style doesnt sell in that channel ie in SY so the SY-AV Matrix
// shouldnt be an option there". The menu listed all five sheets whatever
// the style was, so picking SY-AV for a 000-only style opened a sheet with
// nothing of that style on it. The rule is the sheet's own: the colour's
// warehouse wins, and a one-channel style lends its channel to a colour
// that has none.
const avEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const avChan = await import('../src/channel.js');

// Run the editor's own lines rather than describe them, so the pin breaks
// when the rule changes and not only when the wording does.
const avSheets = new Function(
  `return ${avEd.match(/const MATRIX_SHEETS = (\[[\s\S]*?\n\]);/)[1]}`)();
const avRule = avEd.match(
  /\n  const styleChannel = [\s\S]*?\n  const sheetsOffered = [^\n]*\n/);
is(avRule !== null, true, 'the editor still works out which sheets to offer');
const avOffer = new Function(
  'MATRIX_SHEETS', 'saved', 'channelOf', 'effectiveChannel',
  'sellsOnSy', 'sellsOn000',
  `${avRule[0]}\n  return sheetsOffered.map((m) => m.key);`);
const sheetsFor = (saved) => avOffer(
  avSheets, saved, avChan.channelOf, avChan.effectiveChannel,
  avChan.sellsOnSy, avChan.sellsOn000);

const avBoth = { sell_sy: true, sell_000: true };
is(sheetsFor({ ...avBoth, colorways: [{ whs_channel: 'BOTH' }] }),
   ['master', 'pricing', 'syav', '000av', 'shoot'],
   'a colour sold both ways is offered every sheet');
is(sheetsFor({ ...avBoth, colorways: [{ whs_channel: '000 ONLY' }] }),
   ['master', 'pricing', '000av', 'shoot'],
   'and a 000-only colour is not offered SY-AV');
is(sheetsFor({ ...avBoth, colorways: [{ whs_channel: 'SY ONLY' }] }),
   ['master', 'pricing', 'syav', 'shoot'],
   'nor an SY-only one 000-AV');
// Style 295 in the live data: 000 ONLY, one colour, nothing written on it.
is(sheetsFor({ sell_sy: false, sell_000: true, colorways: [{ whs_channel: '' }] }),
   ['master', 'pricing', '000av', 'shoot'],
   'a colour with nothing on it follows a one-channel style');
is(sheetsFor({ ...avBoth, colorways: [{ whs_channel: '' }] }),
   ['master', 'pricing', 'shoot'],
   'but under a style sold both ways it says nothing, so neither sheet is');
// One colour on the channel is enough: the sheet carries that one row.
is(sheetsFor({ ...avBoth,
               colorways: [{ whs_channel: '000 ONLY' }, { whs_channel: 'SY ONLY' }] }),
   ['master', 'pricing', 'syav', '000av', 'shoot'],
   'one colour each way opens both sheets');
is(sheetsFor({ ...avBoth, colorways: [] }), ['master', 'pricing', 'shoot'],
   'a style with no colours at all has no availability row to go to');

// The two that carry every style must never drop out (Shoot was the
// third, until its tab was hidden on 23 Dec 2026), whatever the
// channel: Matrix Master is where the delete button sends you back to.
for (const saved of [
  { ...avBoth, colorways: [] },
  { sell_sy: true, sell_000: false, colorways: [{ whs_channel: 'SY ONLY' }] },
  { sell_sy: false, sell_000: false, colorways: [{ whs_channel: '' }] },
]) {
  const keys = sheetsFor(saved);
  for (const key of ['master', 'pricing']) {
    is(keys.includes(key), true, `${key} is offered whatever the channel`);
  }
}

// Placement only when a colour is above the black rule, and
// not for a style sold only on SY, whose card draws no sample band.
is(sheetsFor({ ...avBoth, colorways: [{ whs_channel: 'BOTH', zone: 'sample' },
                                      { whs_channel: 'BOTH', zone: 'main' }] }),
   ['master', 'pricing', 'syav', '000av', 'rep', 'shoot'],
   'a style with a reps\' colour is offered Placement');
is(sheetsFor({ sell_sy: true, sell_000: false, whs_channel: 'SY ONLY',
               colorways: [{ whs_channel: 'SY ONLY', zone: 'sample' }] }).includes('rep'),
   false, 'but not when it sells only on SY');

// Asked of what is saved, like the addresses beside it: the Matrix reads
// the database, so a channel ticked and not saved would hand over a sheet
// the card is not on yet.
is(/const styleChannel = channelOf\(saved\.sell_sy, saved\.sell_000\);/.test(avEd),
   true, 'the channel is the saved one');
is(/const sellsOnAv = \(which\) => \(saved\.colorways \|\| \[\]\)\.some\(/.test(avEd),
   true, 'and so are the colours');
// The menu draws the filtered list, not the whole one.
is(/\{sheetsOffered\.map\(\(m\) => \(/.test(avEd), true,
   'the menu draws what is offered');
is(/\{MATRIX_SHEETS\.map\(/.test(avEd), false, 'and nothing wider');

console.log('\n-- the 5 Dec review, the editor half --');
// Paola's list, 5 Dec 2026. Six changes to the style editor and two to
// the collection dropdowns.
const rvEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const rvPast = fs.readFileSync('frontend/src/sections/PastSeasons.jsx', 'utf8');
const rvUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
const rvCol = await import('../src/collections.js');

// -- 4. one name or two, and the pair says which warehouse --
is(/<Field label=\{syNameOpen \? 'Style-000' : 'Style'\}/.test(rvEd), true,
   'the Style box becomes Style-000 when a second name opens');
is(/<Field label="Style-SY"\n/.test(rvEd), true, 'and the second one is Style-SY');
// Only when there are two. A lone field saying Style-000 would be asking
// a question — which warehouse? — that has no second answer.
is(/\{syNameOpen && \(\n\s*<Field label="Style-SY"\n/.test(rvEd), true,
   'the second field is what makes the first one a pair');

// -- 1. finishing joins the warehouse boxes --
const rvRow = cut(rvEd, '<div className="group-label has-note">',
                  '<PastSeasons');
is(/<div className="checks-row">[\s\S]*<label className="chan-finish">/.test(rvRow),
   true, 'finishing sits inside the warehouse row');
is(/<\/output>[\s\S]{0,400}?<label className="chan-finish">/.test(rvRow), true,
   'after the two boxes and their sum, not before them');
is(/chan-row/.test(rvEd), false, 'and the row it used to sit under is gone');

// -- 2. both ask before they change anything --
is(/onChange=\{\(v\) => askChannel\('sy', v\)\}/.test(rvEd), true,
   'the SY box asks first');
is(/onChange=\{\(v\) => askChannel\('000', v\)\}/.test(rvEd), true,
   'so does 000');
is(/onChange=\{\(e\) => askFinishing\(e\.target\.value\)\}/.test(rvEd), true,
   'and so does finishing');
// The whole point: nothing is written on the click. If the boxes still
// called setChannel the prompt would be decoration over a done deed.
const rvAsk = cut(rvEd, 'const askChannel =', 'const sectionProps =');
is(/setAskWhs\(\{ kind: which, want \}\)/.test(rvAsk), true,
   'the click only remembers what was asked for');
is(/<CheckBox label="SY"[\s\S]{0,200}setChannel\(/.test(rvEd), false,
   'nothing is set until the answer comes back');
is(/if \(askWhs\.kind === 'finishing'\) update\(\{ finishing_location: askWhs\.want \}\);/
   .test(rvAsk), true, 'and the answer is what writes it');
is(/onCancel=\{\(\) => setAskWhs\(null\)\}/.test(rvEd), true,
   'Leave it puts nothing back, because nothing moved');

// -- 3. the code block is Novi's, and shut --
// Moved again on 8 Dec, to the head of the LEFT column: the code and
// the picture are what identify the garment, and the form beside them
// is what is being filled in. Order inside the panel is what is pinned
// — the panel opens on the code, then the picture and its controls.
// The class is built now — the card folds — so the slice starts at the
// line that opens it either way.
const rvLeft = cut(rvEd, 'className={`card card-pad style-panel',
                   '<div className="photo-unit">');
is(rvLeft.includes('<div className="sku-block is-code">'), true,
   'the SKU block opens the left column, above the picture');
is(rvLeft.includes('<div className="sku-block is-code">'), true,
   'and it is in that column at all');
// Not left behind in the form as well: two copies of one code block
// could show two different codes on one screen.
is((rvEd.match(/<div className="sku-block is-code">/g) || []).length, 1,
   'exactly one of it');
// The season opens the form column now, and the tags above it: what the
// garment is comes before what it is called.
is(rvEd.indexOf('<Field label="Season">')
   < rvEd.indexOf("<Field label={syNameOpen ? 'Style-000' : 'Style'}>"), true,
   'and the season comes before the style name');
// Ends at the picture, not at the form: the form below carries four
// `disabled={!may…}` of its own and the count below is the strip's.
const rvSku = cut(rvEd, '<div className="sku-block is-code">',
                  '<div className="photo-unit">');
// 9 Dec 2026: the three typeable parts got owners, so they are no longer
// shut with one reason. Each says whose it is, and the one that is still
// shut for everybody says why that is about the DATA, not the account.
is(/disabled=\{!mayEditCode\} title=\{CODE_LOCK\.gauge\}/.test(rvSku), true,
   'the gauge is the data entry account\u2019s');
is(/disabled=\{!mayEditStyleNo\}\n\s*title=\{CODE_LOCK\.style_number\}/.test(rvSku),
   true, 'and the style number the checker\u2019s');
// Three cells, three questions. A fourth `disabled={!may…}` in this block
// is a cell that changed hands without anybody deciding it should.
is((rvSku.match(/disabled=\{!may/g) || []).length, 3,
   'and those are the only three the block asks about');
// 10 Dec 2026: by who is looking, and by nothing else. It was also shut
// while `content_codes` had no rows, because Save dropped a code it did
// not know. Save learns the code now (repo.py), so nothing is waited for.
is(/disabled=\{!mayEditCode\} title=\{CODE_LOCK\.content\}/.test(rvSku), true,
   'and content by who is looking, and by nothing else');
is(/hasContentCodes/.test(rvEd), false,
   'no cell waits for the list of codes any more');
is(/const CODE_LOCK = \{\n\s*content:/.test(rvEd), true,
   'and each has a reason of its own');
is(/is-locked/.test(rvEd), false,
   'nothing still calls the block locked, because it is not');
// Shown, not hidden: the code is worth reading on every style.
is(/\.sku-block\.is-code \.input:disabled,\n\.sku-block\.is-code \.combo input:disabled \{/
  .test(css), true, 'a cell this account cannot type in is drawn grey');
// On :disabled alone. On every input it greyed the cells this account
// OWNS, which is the one thing the block had to stop doing.
is(/\.sku-block\.is-code \.input,\n\.sku-block\.is-code \.combo input \{/.test(css),
   false, 'and the ones it can type in are not');

// -- the frame is bigger than a list's --
// .page caps every screen at 1440, which suits a list. The editor is
// three columns of content: at 1440 a 2200px screen was a third empty
// either side and the form column ran at 357px.
is(/@media \(min-width: 1500px\) \{\n\s*\.page\.page-editor \{ max-width: 1840px; \}/
   .test(css), true, 'the editor frame opens up from 1500px');
is(/\.editor-grid \{ grid-template-columns: minmax\(0, 1fr\) minmax\(460px, 0\.52fr\); \}/
   .test(css), true, 'and the tiles stop taking half of it');
// The three-column rule above 2300 used to give the style card 700px —
// LESS than it gets at 2200 under the rule above, which put the
// finishing picker back onto a second line as the screen got wider.
is(/grid-template-columns: minmax\(1100px, 0\.6fr\) minmax\(580px, 0\.5fr\) minmax\(0, 1fr\);/
   .test(css), true, 'and the card never shrinks as the screen grows');
// Small, because it is read and not filled in. A locked field needs no
// room to be clicked into.
is(/\.sku-block\.is-code \.sku-val,\n\.sku-block\.is-code \.input \{\n\s*height: 29px;/
   .test(css), true, 'the code is drawn at chip height, not field height');
// One row at every width. Six form fields cannot be squeezed; six chips
// can, so they shrink together rather than one dropping below the rest
// — Style # on a line of its own read as a second question.
is(/\.sku-block\.is-code \.sku-parts \{[^}]*flex-wrap: nowrap;/.test(css), true,
   'and never wraps');
is(/\.sku-block\.is-code \.sku-part\.wide,[\s\S]{0,160}?flex: 1 1 0;/.test(css), true,
   'with Style # taking its share and no more');
// The six captions are what the row spends its width on, so the column
// is 300 rather than 280: at 280 CONTENT lost its last letter.
is(/300, not 280: the code row above the photo/.test(css), true,
   'which is why the photo column grew twenty pixels');

// -- 5. the two flags the card carries --
is(/import \{ isTbd \} from '\.\.\/tbd\.js';/.test(rvEd), true,
   'TBD is read by the one test every screen uses');
const rvFlag = cut(rvEd, 'const myNumber = seasonRow?.season_number;',
                   'const sectionProps =');
// The card reads last_season, which counts only EARLIER seasons: a style
// linked forward has not run yet. The editor must agree with it.
is(/r\.season_number < myNumber/.test(rvFlag), true,
   'a repeat is an earlier season, not merely a linked one');
is(/isTbd\(form\.name\)/.test(rvFlag), true, 'a provisional style name counts as TBD');
is(/\(form\.colorways \|\| \[\]\)\.filter\(\(cw\) => isTbd\(cw\.name\)\)/.test(rvFlag),
   true, 'and so does any colour nobody has settled');
// Named off repeatOf since ROLLOVER arrived: ranBefore[0] is simply the
// last season the garment ran in, which the chip no longer claims to be.
is(/EXACT REPEAT \\u00b7 \$\{repeatOf\.season\}/.test(rvEd), true,
   'the flag names the season it ran in');
is(/repeatOf \? ' is-repeat' : ' is-new'/.test(rvEd), true,
   'and says NEW when there is none');
// Rows arrive newest first (related_styles orders season_number DESC),
// so the first earlier one is the most recent earlier one.
const rvRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/ORDER BY se\.season_number DESC NULLS LAST/
   .test(cut(rvRepo, 'def related_styles', 'def link_styles')), true,
   'which only works because the server sends them newest first');

// -- 6. a long season list folds --
is(/const SHOWN = 3;/.test(rvPast), true, 'three seasons show');
is(/\{\(allShown \? rows : rows\?\.slice\(0, SHOWN\)\)\?\.map/.test(rvPast), true,
   'and the rest wait behind the fold');
is(/\$\{rows\.length - SHOWN\} more season/.test(rvPast), true,
   'which says how many it is holding');
is(/aria-expanded=\{allShown\}/.test(rvPast), true, 'and says whether it is open');
// One fetch, two readers. Two fetches could disagree, and the flag above
// disagreeing with the list below is the one thing neither may do.
is(/const keep = \(got\) => \{ setRows\(got\); onRows\?\.\(got\); \};/.test(rvPast),
   true, 'the rows are handed up rather than fetched twice');
is(/setRows\(await api\./.test(rvPast), false, 'with no path that skips the hand-up');
is(/onRows=\{setLinked\}/.test(rvEd), true, 'and the editor takes them');

// -- 11 & 12. the collection dropdowns --
const rvList = ['CUSTOM ORDER', 'ESSENTIALS COTTON', 'ESSENTIALS GRASSY',
                'FALL', 'LUX MERCER'];
is(rvCol.orderCollections(rvList, 'F26'),
   ['ESSENTIALS GRASSY', 'CUSTOM ORDER', 'ESSENTIALS COTTON', 'FALL', 'LUX MERCER'],
   'fall opens on grassy, mercer last');
is(rvCol.orderCollections(rvList, 'S27'),
   ['ESSENTIALS COTTON', 'CUSTOM ORDER', 'ESSENTIALS GRASSY', 'FALL', 'LUX MERCER'],
   'spring opens on cotton, mercer still last');
is(rvCol.orderCollections(rvList, ''), rvList,
   'and a season nobody recognises is left exactly as it came');
is(rvCol.seasonLead('F26'), 'GRASSY', 'F is fall');
is(rvCol.seasonLead('S27'), 'COTTON', 'S is spring');
is(rvCol.seasonLead('X1'), null, 'anything else leads with nothing');
// Mercer sinks even when it also carries the season's yarn: the rule is
// that mercer is never what somebody is reaching for.
is(rvCol.orderCollections(['MERCER GRASSY', 'FALL'], 'F26'),
   ['FALL', 'MERCER GRASSY'], 'mercer sinks before the season lifts it');
// Stable inside a rank, so the sheet's own filing order survives.
is(rvCol.orderCollections(['B', 'A', 'C'], 'F26'), ['B', 'A', 'C'],
   'nothing else is re-sorted');

is(rvCol.WHS_TAG, 'O-', 'warehouse zero is tagged O-');
is(rvCol.SY_TAG, 'SY-', 'and the store SY-');
// Two lists, not one shared one — that is the whole fix. Sharing them
// buried BLOSSOM among SPRING 1 and SPRING 2.
is(/options=\{whsCollections\}[\s\S]{0,120}tagOf=\{\(\) => WHS_TAG\}/.test(rvEd),
   true, 'Collection-000 offers the line sheet’s own list');
is(/options=\{syCollections\}[\s\S]{0,120}tagOf=\{\(\) => SY_TAG\}/.test(rvEd),
   true, 'and Collection-SY the store’s');
is(/collections_sy_by_season\?\.\[form\.season\]/.test(rvEd), true,
   'read from the store side of meta');
is(/collections_by_season\?\.\[form\.season\][\s\S]{0,80}collections_sy_by_season/
   .test(rvEd), false, 'never from both at once');
// The tag is drawn beside the option. If it joined the value, picking
// "O-FALL" would file the style under a collection that does not exist.
is(/\{tagOf\?\.\(o\) && <span className="combo-tag">\{tagOf\(o\)\}<\/span>\}/.test(rvUi),
   true, 'the tag is drawn, never stored');
is(/onMouseDown=\{\(e\) => \{ e\.preventDefault\(\); pick\(o\); \}\}/.test(rvUi), true,
   'what is picked is the bare name');
// The store has no collections table of its own — collection_sy is free
// text — so the options are read off the styles that use them.
is(/FROM styles s\n\s*JOIN seasons se ON se\.id = s\.season_id\n[^\n]*regexp_split_to_table\(s\.collection_sy, ','\) AS part\n\s*WHERE s\.collection_sy IS NOT NULL/
   .test(rvRepo), true, 'the store list is read off the styles');
is(/"collections_sy_by_season": _sy_collections_by_season\(cur\),/.test(rvRepo), true,
   'and meta carries it');


console.log('\n-- a save rewrites the colourways once --');
// 8 Dec 2026. Every Save in the editor failed with a 500 on any style
// whose colours already existed: "duplicate key ... (296, BLACK/
// VERDIGRIS) already exists". The merge at 49ff781 had pasted a copy of
// the SELECT-kept / DELETE / re-INSERT section INSIDE the per-colourway
// loop, so the first colour re-inserted all five and the second one
// collided with itself. aee8d27, the commit before that merge, has one
// copy; every commit after it has two.
//
// The payload was never wrong, which is why it read as a client bug.
const svRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const svWrite = cut(svRepo, 'def write_style(', '\n# Everything that goes when a style does');
is((svWrite.match(/DELETE FROM style_colorways WHERE style_id = %s/g) || []).length, 1,
   'the colourways are cleared once per save');
is((svWrite.match(/for order, cw in enumerate\(payload\.get\("colorways"\)/g) || []).length,
   1, 'and written back by one loop');
// The loop itself may only touch the row it just made. Anything that
// clears or re-reads the whole set belongs above it.
const svLoop = svWrite.slice(
  svWrite.indexOf('for order, cw in enumerate(payload.get("colorways")'),
  svWrite.indexOf('# Resolve "sub to" once every colourway exists'));
is(/DELETE FROM/.test(svLoop), false, 'nothing inside the loop deletes');
is(/kept = \{/.test(svLoop), false, 'and nothing inside it re-reads what was kept');
is(/DELETE FROM style_sizes/.test(svLoop), false, 'nor touches the sizes');
// The body that SHOULD be in there: carry the columns the editor never
// had, then the BOM. Both at the loop's own depth, not eight spaces in.
is(/\n        if prior:\n/.test(svWrite), true, 'the carry-over sits in the loop');
is(/\n        elif channel:\n/.test(svWrite), true, 'with the new-colour branch beside it');
is(/\n        for slot, line in enumerate\(cw\.get\("bom"\)/.test(svWrite), true,
   'and the BOM lines after them');


console.log('\n-- a colour is linked to the colour it was --');
// 8 Dec 2026. Linked seasons says which styles are one garment. Nothing
// said which COLOURS are one colour: BLACK on F27 was taken to be BLACK on
// F26 because the strings match, which is right nearly always and silently
// wrong the rest of the time — a colour renamed with no rename recorded,
// or two colours sharing a name and not a yarn.
//
// So the name match stays the default, and a table holds only what was
// said by hand. A colour nobody has ruled on has no row in it.
const rcRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const rcHist = cut(rcRepo, 'def colorway_history(', '\ndef set_colorway_link(');

// The default answer is the Matrix's own, not a second one that happens to
// agree: if these two differed, a colour would be a repeat on the sheet and
// new in the editor.
is((rcHist.match(/se2\.season_number < me\.season_number/g) || []).length, 2,
   'a colour counts as a repeat from ANY earlier season');
// Both queries: the one that matches names and the one that fills the
// picker. A garment-wide rule that holds in one and not the other would
// offer colours from a style that is not this garment at all.
is((rcHist.match(/o\.product_id = me\.product_id AND o\.id <> me\.id/g) || []).length, 2,
   'of the same garment, not of any style that shares the name');
is(/OR upper\(btrim\(pcw\.ws_tag_color\)\) IN \(\s*SELECT w\.was_name FROM colour_was w/
   .test(rcHist), true, 'and a renamed colour is still that colour');
is(/upper\(btrim\(cw\.ws_tag_color\)\) AS name/.test(rcHist), true,
   'keyed by the name as the editor holds it');
is((rcHist.match(/s\.product_id IS NOT NULL/g) || []).length, 2,
   'a style with no product answers nothing rather than matching every style');
// A garment can hold two styles in one season (a split run).
is(/if any\(\(x\["style_id"\], x\["colorway"\]\.strip\(\)\.upper\(\)\) == key/.test(rcHist),
   true, 'and one colour cannot be listed twice');

// What the overrides do, which is the whole point of the table.
is(/if said\.get\(\(name, key\[0\], key\[1\]\)\) is False:\s*\n\s*continue/.test(rcHist),
   true, 'a name match said to be wrong is dropped');
is(/if not linked:\s*\n\s*continue/.test(rcHist), true,
   'and only the pairs joined by hand are added');
is(/"source": source/.test(rcHist), true,
   'each row says whether the names matched or somebody said so');
// A colour linked by hand to one that has since gone.
is(/if row is None:\s*\n\s*continue/.test(rcHist), true,
   'a link to a colour that no longer exists shows nothing rather than breaking');
// The picker may only offer what is already linked at the STYLE level, and
// only colours not already spoken for.
is(/candidates = \[r for r in every\s*\n\s*if \(r\["style_id"\], str\(r\["colorway"\]\)\.strip\(\)\.upper\(\)\) not in taken\]/
   .test(rcHist), true, 'the picker offers the earlier seasons’ other colours');

const rcSet = cut(rcRepo, 'def set_colorway_link(', '\ndef link_styles(');
is(/if linked is None:/.test(rcSet), true,
   'taking a ruling away is not the same as saying no');
is(/raise LookupError\("No such colour on this style"\)/.test(rcSet), true,
   'and a colour that is not on the style cannot be ruled on');
is(/if style_id == other_style_id:/.test(rcSet), true,
   'nor can a style be linked to itself');

// Keyed by NAME, not by a style_colorways id: write_style clears a style's
// colourway rows and writes them again on every save, so an id would not
// survive one. A rename therefore has to carry the rulings with it.
const rcRename = cut(rcRepo, 'def _record_rename(', '\ndef style_name_history(');
is(/if scope == "colorway":/.test(rcRename), true,
   'a colourway rename is handled on its own');
// Narrowed to the one statement: the product-identifier insert further
// down the same function also ends in ON CONFLICT DO NOTHING, and a lazy
// match across both passed while this one said DO UPDATE.
const rcCarry = cut(rcRename, 'INSERT INTO colorway_links', 'DELETE FROM colorway_links');
is(/ON CONFLICT DO NOTHING/.test(rcCarry), true,
   'and carries the rulings made under the old name across');
// Renaming onto a name that already has rulings keeps the ones already
// there — they are about the colour that is staying.
is(/DO UPDATE/.test(rcCarry), false, 'without overwriting the ones already there');
is(/DELETE FROM colorway_links WHERE style_id = %s/.test(rcRename), true,
   'leaving none behind under a name nothing is called any more');

const rcMig = fs.readFileSync(
  'backend/migrations/versions/0048_colorway_links.py', 'utf8');
is(/down_revision = "0047_mark_notes"/.test(rcMig), true, 'the migration follows 0047');
is(/linked         boolean NOT NULL/.test(rcMig), true,
   'a row says yes or no, never "unknown" — unknown is having no row');
is(/CHECK \(style_id <> other_style_id\)/.test(rcMig), true,
   'and the table itself refuses a style linked to itself');

const rcRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
is(/@router\.get\("\/\{style_id\}\/colorway-history"\)/.test(rcRoute), true,
   'the reading route is there');
is(/@router\.post\("\/\{style_id\}\/colorway-link"\)/.test(rcRoute), true,
   'and the writing one');
is(/if linked is not None and not isinstance\(linked, bool\)/.test(rcRoute), true,
   'which takes true, false or null and nothing else');

const rcApi = fs.readFileSync('frontend/src/api.js', 'utf8');
is(/colorwayHistory: \(id\) => request\(`\/api\/styles\/\$\{id\}\/colorway-history`\)/
   .test(rcApi), true, 'the client reads it');
is(/other_style_id: otherStyleId, other_colorway: otherColorway, linked,/.test(rcApi),
   true, 'and writes it');

// Renaming a colour is what builds the trail the name match walks, so the
// answer held from before a save is stale.
const rcEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is((rcEd.match(/api\.colorwayHistory\(/g) || []).length, 2,
   'asked on load and again after a save');
is(/setCwPast\(await api\.setColorwayLink\(/.test(rcEd), true,
   'a ruling fills the panel from its own reply, not from a second fetch');
is(/cwPast, cwLink,/.test(rcEd), true, 'both handed to the sections');

const rcBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
is(/cwPast\?\.links\?\.\[\(cw\.name \|\| ''\)\.trim\(\)\.toUpperCase\(\)\]/.test(rcBom),
   true, 'the row looks itself up by its own name, upper-cased and trimmed');
is(/className="cw-link-row"/.test(rcBom), true, 'and draws a row per linked colour');
is(/<span className="acc-season">\{r\.season\}<\/span>/.test(rcBom), true,
   'with the season chip Linked seasons uses, because it is the same thing');
// Unlinking an automatic match RECORDS a no; unlinking a hand-made one
// takes the ruling away. Sending false for both would leave a style unable
// to go back to its names.
is(/r\.source === 'manual' \? null : false/.test(rcBom), true,
   'undoing a hand-made link is not the same as breaking a name match');
is(/r\.source === 'manual' && \(/.test(rcBom), true,
   'and a hand-made link is marked as one');
is(/\{\(ran\.length > 0 \|\| \(cwPast\?\.candidates\?\.length > 0 && cw\.name\)\) && \(/
   .test(rcBom), true, 'a colour with nothing to link and nothing linked draws nothing');
is(/\.find\(\(c\) => `\$\{c\.style_id\}\|\$\{c\.colorway\}` === e\.target\.value\)/.test(rcBom),
   true, 'the picker sends back the style AND the colour, not the colour alone');

// The Warehouse boxes must stand in the same place on a row with links and
// a row without. The push is on a span every row carries, after everything
// that varies.
const rcCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
is(/\.cw-gap \{ margin-right: auto; \}/.test(rcCss), true,
   'an always-there spacer carries the push');
is(/\.cw-head \.btn-remove \{ margin-right: auto/.test(rcCss), false,
   'and Remove no longer does');
is(/<span className="cw-gap" aria-hidden="true" \/>/.test(rcBom), true,
   'the spacer is on every colourway row');
is(rcBom.indexOf('className="cw-links"') < rcBom.indexOf('className="cw-gap"'), true,
   'and after the list, or the list would be pushed to the far end too');
is(/\.cw-links \{[^}]*align-self: flex-start/.test(rcCss), true,
   'the list sits level with the field label, not on the box’s baseline');

// ---- How far up a style is graded ----
// A style is made to X/L or it stops at M/L. The column that has always
// held this is called no_xl, because the Pricing Matrix prints NO X/L on
// the card and the column was named for the note. So the box says the
// fact and the column says the exception, and the two are flipped in one
// place — here — rather than in both the card and the IM import.
console.log('\n-- how far up a style is graded --');
const xlEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const xlCard = fs.readFileSync('frontend/src/sections/PriceCard.jsx', 'utf8');
// Sliced from the box, not from the label: the file still holds a
// commented-out Sizes group from before the per-size ticks went, and a
// pin anchored on the words would be satisfied by dead text.
const xlSizes = cut(xlEd, '<CheckBox label="X/L"', '<PastSeasons');

is(/no_xl: false,/.test(cut(xlEd, 'const emptyForm = (season', 'function toForm')),
   true, 'a style starts graded to X/L, which is what nearly all of them are');
is(/f\.no_xl = !!s\.no_xl;/.test(xlEd), true,
   'and a loaded one takes the column as true-or-false, never as a null');
// Both halves of the flip, or a save turns the answer over. Pinned apart
// because inverting one and not the other is the mistake that would look
// right on screen until somebody pressed Save.
is(/<CheckBox label="X\/L" checked=\{!form\.no_xl\}/.test(xlSizes), true,
   'the box is ticked when the column is false');
is(/onChange=\{\(v\) => update\(\{ no_xl: !v \}\)\} \/>/.test(xlSizes), true,
   'and ticking it writes the column false');
// The readout spells out the grade, so nobody has to know what a tick
// leaves off the end. It names the ends of gradedSizes rather than two
// written-out strings — see the measurement-grid block below, which draws
// its columns off the same list.
is(/gradedSizes\(form\.no_xl\)\[0\]/.test(xlSizes), true,
   'the readout names the sizes themselves, both ways round');
is(/title=\{'Ticked: this style is made up to X\/L\./.test(xlSizes), true,
   'what the tick means is a tooltip, not a line printed under the label');

// Its own group. The Warehouse row is where a garment goes and how it is
// finished; how big it is made is a third subject, and a third box on
// that row would read as a fourth warehouse.
is(/<div className="group-label">Sizes<\/div>\n\s*<div className="checks-row">\n\s*<CheckBox label="X\/L"/
   .test(xlEd), true, 'the box is headed Sizes and sits on a row of its own');
is(cut(xlEd, '<div className="group-label has-note">',
       '{/* How far up the style is graded').includes('no_xl'), false,
   'and nothing about the grade is wired into the Warehouse group');
// One column, read in two places. If the card stopped reading it the
// screen and the printed card could disagree about the same style.
is(/\{ key: 'no_xl', label: 'NO X\/L', note: true \}/.test(xlCard), true,
   'the Pricing Matrix card prints NO X/L off that same column');

// ---- a control looks like what it does ----
// One person's first hour in the editor: picking a colour from the box at
// the top of the left column was expected to bring up that colour's
// Warehouse. It brings up that colour's PHOTO. The box was a view switch
// drawn as a form field — full-width .input, the same frame as Season and
// Collection, and the only control on the card carrying no name — so it
// read as the heading of everything beside it.
console.log('\n-- a control looks like what it does --');
const uiEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const uiCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const uiBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
const uiUnit = cut(uiEd, '<div className="photo-unit">', '{matrixHref && (');

is(/<div className="photo-pick">/.test(uiUnit), true,
   'the picker is part of the photo frame');
is(uiUnit.indexOf('className="photo-pick"')
   < uiUnit.indexOf('<div className="style-photo">'), true,
   'on top of the picture it switches');
is(/<span className="photo-pick-word">Photo of<\/span>/.test(uiUnit), true,
   'and it says what it is picking, which it never did before');
// The old drawing is what caused this, so it must not come back.
is(/<select className="input" aria-label="Which photo"/.test(uiEd), false,
   'it is no longer drawn as a field being filled in');
is(/<div className="cw-pick">/.test(uiEd), false, 'nor floating above the frame');
is(/className="photo-pick-sel"/.test(uiUnit), true,
   'it has a drawing of its own');
// A style with no colours had a disabled box reading "No colourways yet",
// which is a broken-looking control standing in for a plain fact.
is(/\? <span className="photo-pick-none">the garment<\/span>/.test(uiUnit), true,
   'with no colours yet it names the garment instead of disabling itself');
is(/No colourways yet/.test(uiEd), false, 'and the dead-end wording is gone');
// The reshoot flag is about this picture too, so it is in the same frame.
is(uiUnit.indexOf('ed-shot') > uiUnit.indexOf('<div className="style-photo">'),
   true, 'the reshoot flag closes the frame, under the picture');

// One border round the three of them, and none on the parts.
is(/\.photo-unit \{\n\s*border: 1px solid var\(--border\); border-radius: var\(--radius\);/
   .test(uiCss), true, 'the unit carries the frame');
is(/\.photo-unit \.style-photo \{ border: 0; border-radius: 0; \}/.test(uiCss), true,
   'so the picture drops its own');
is(/\.photo-unit \.ed-shot \{\n\s*margin: 0; border: 0; border-top: 1px solid var\(--border\);/
   .test(uiCss), true, 'and the flag keeps only the line that joins it on');
// Without this it is a box inside a box inside a box.
is(/\.photo-pick-sel \{[^}]*border: 0; background: none;/.test(uiCss), true,
   'the select itself has no box: the strip is the box');

// ---- the picture column is ruled off from the form ----
// The two belong to different things — one identifies the garment, the
// other is what is being filled in — and they sat in one undivided card.
is(/\.style-ident \{\n\s*border-right: 1px solid var\(--border\); padding-right: 22px;/
   .test(uiCss), true, 'a rule between the picture column and the form');
is(/<div className="style-ident">/.test(editorSrc), true,
   'on the column itself, which says so in its name');
is(/\.style-ident \{ border-right: 0; padding-right: 0; \}/.test(uiCss),
   true, 'and none of it once they stack into one column');

// ---- where the colours stand, before anybody clicks ----
// The style's warehouse and a colour's are drawn alike, and the style's
// cascades to the colours. askChannel says so — after the click.
const uiNote = cut(uiEd, 'const cwEffective =', 'const whsCollections');
is(/effectiveChannel\(\n\s*cw\.whs_channel, channelOf\(form\.sell_sy, form\.sell_000\)\)/
   .test(uiNote), true, 'a colour of a one-channel style counts as following it');
is(/cwDiffer > 0 \? `\$\{cwDiffer\} of \$\{cwTotal\} colours differ`/.test(uiNote), true,
   'colours that disagree are counted');
is(/cwSet === 0 \? `\$\{cwTotal\} colours, none set`/.test(uiNote), true,
   'none filled in is not the same as all agreeing');
is(/cwSet < cwTotal \? `\$\{cwTotal - cwSet\} of \$\{cwTotal\} colours not set`/.test(uiNote),
   true, 'and nor is some filled in');
is(/cwTotal === 0 \? ''/.test(uiNote), true,
   'a style with no colours says nothing rather than "all 0 colours match"');
is(/<span className="group-note"\n\s*title=\{'Every colour has a warehouse of its own/
   .test(uiEd), true, 'and the cascade is spelled out on hover, not in a line below');

// ---- a readout is not a chip ----
// BOTH and X/S – X/L had a border, a fill and a radius: this app's
// drawing of something you press.
is(/\.chan-readout \{\n\s*display: block;\n\s*padding: 9px 2px;/.test(uiCss), true,
   'the readout has no box of its own');
is(/\.chan-readout \{[^}]*border: 1px solid var\(--border\)/.test(uiCss), false,
   'no border');
is(/\.chan-readout \{[^}]*background: var\(--inset\)/.test(uiCss), false, 'no fill');
is(/\.checks-row \.chan-readout \{[^}]*border-left: 1px solid var\(--border\);/
   .test(uiCss), true,
   'a hairline marks it off instead, so the row reads as adding up to it');

// ---- Back ----
// The editor opens from Browse, from the Matrix and from another style,
// so there is no one screen above it to send people to.
is(/<button type="button" className="band-back" onClick=\{goBack\}>/.test(uiEd), true,
   'the band has a way out of the page');
// Ends on the next thing in the file, not on '\n  };' — indexOf looks
// from the top, and the first of those is a long way above goBack.
const uiBack = cut(uiEd, 'const goBack = () => {',
                   '// Where this style sits on the Matrix');
is(/window\.history\.length > 1 \? -1 : '\/'/.test(uiBack), true,
   'it is the browser’s own back, and the front door when there is none');
is(/if \(dirty\) leaveTo\(to\); else navigate\(to\);/.test(uiBack), true,
   'and unsaved work still asks before it goes');

// ---- the colourways are numbered from one ----
is(/<Field label=\{`Colorway \$\{i \+ 1\}`\}\n/.test(uiBom), true,
   'every colourway is numbered');
is(/'Colorways' :/.test(uiBom), false,
   'the first no longer heads the lot of them while the rest start at 2');

// ---- ROLLOVER, beside EXACT REPEAT ----
// Two different facts about the same garment, and 169 styles carry both:
// EXACT REPEAT is the same garment in the same half of the year (F27 from
// F26), ROLLOVER is it carried straight over from the season before
// (F27 from S27). The seasons table runs S25, F25, S26, F26 … on
// consecutive numbers, so an odd gap crosses halves and an even one does
// not — which is the whole of the test.
console.log('\n-- ROLLOVER --');
const roEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const roCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const roLogic = cut(roEd, 'const sameHalf = ranBefore.filter(', '  const tbdNames');

is(/\(myNumber - r\.season_number\) % 2 === 0/.test(roLogic), true,
   'an even gap is the same half of the year');
is(/ranBefore\.find\(\(r\) => myNumber - r\.season_number === 1\)/.test(roLogic), true,
   'and a rollover is the season one step back, not any crossing one');
// The decision that cost the most to get wrong: a crossing season three
// steps back is a re-introduction, so it must not be found here.
is(/% 2 === 1/.test(roLogic), false,
   'any odd gap is NOT a rollover — the garment was off the line between');
is(/const repeatOf = sameHalf\[0\] \|\| \(rolledFrom \? null : ranBefore\[0\]\) \|\| null;/
   .test(roLogic), true,
   'EXACT REPEAT names the same half, stands down for a plain rollover, '
   + 'and still names a season for the one garment with neither');

// Both chips on one line, repeat first because it names the older season.
is(/\{\(linked === null \|\| repeatOf \|\| !ranBefore\.length\) && \(/.test(roEd), true,
   'the repeat chip is absent when ROLLOVER is the whole answer');
is(/\{rolledFrom && \(\n\s*<span className="ed-flag is-rollover"/.test(roEd), true,
   'and the rollover chip is drawn when there is one');
is(/\{`ROLLOVER \\u00b7 \$\{rolledFrom\.season\}`\}/.test(roEd), true,
   'it names the season rolled over from');
is(roEd.indexOf('EXACT REPEAT \\u00b7') < roEd.indexOf('ROLLOVER \\u00b7'), true,
   'repeat first, rollover second — oldest season to newest');
// NEW still means never ran, and must not be reached by a rollover-only
// style now that the first chip can stand down.
is(/: repeatOf\n\s*\? `EXACT REPEAT \\u00b7 \$\{repeatOf\.season\}`\n\s*: 'NEW'/
   .test(roEd), true, 'NEW is still only a style with nothing behind it');
// The chip said "most recently in X" while X was whatever ran last. It
// no longer names the last season, so it no longer claims to.
is(/`Ran in \$\{sameHalf\[0\]\.season\}, the same half`/.test(roEd), true,
   'the tooltip says what the chip now means');
is(/`Ran before, most recently in \$\{repeatOf\.season\}`/.test(roEd), true,
   'and keeps the old wording for the one style that has nothing else true');
is(/title=\{`Carried over from \$\{rolledFrom\.season\},`/.test(roEd), true,
   'the rollover chip says what a rollover is');

is(/\.ed-flag\.is-rollover \{ background: #E3EFE9; color: #2F6B5C; \}/.test(roCss), true,
   'and wears its own colour, not a shade of the repeat chip');

// ---- the measurement grid has a column per size ----
// It drew ONE on every style in the database: the columns were read off
// form.sizes, the weights table, and all 834 rows in style_sizes are S/M
// — the shape the import left, not a statement that 834 garments come in
// one size. The note above the empty grid then sent people to tick sizes
// in a panel that had been commented out.
console.log('\n-- the measurement grid follows the X/L box --');
const { gradedSizes } = await import('../src/grading.js');
const msSrc = cut(fs.readFileSync('frontend/src/sections/PackagingSection.jsx', 'utf8'),
  'function Dimensions(', 'function Weight(');
const msEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const msGrade = fs.readFileSync('frontend/src/grading.js', 'utf8');

is(gradedSizes(false), ['X/S', 'S/M', 'M/L', 'X/L'],
   'a style made up to X/L is graded for four sizes');
is(gradedSizes(true), ['X/S', 'S/M', 'M/L'],
   'and one that stops at M/L for three');
// The box is what says so, and false is its resting state — every style
// in the database reads that way.
is(gradedSizes(undefined), ['X/S', 'S/M', 'M/L', 'X/L'],
   'a style with nothing recorded is graded to X/L, like all 1,675 of them');
// X/L by name, not by position: a size added to the order later must not
// be cut off instead.
is(/SIZE_ORDER\.filter\(\(s\) => s !== 'X\/L'\)/.test(msGrade), true,
   'it drops X/L by name rather than lopping off the end of the list');
// Returned fresh each time — SIZE_ORDER is shared, and a caller that
// sorts or splices what it gets would reorder every size in the app.
is(gradedSizes(false) === gradedSizes(false), false, 'a new array every call');

is(/const sizes = gradedSizes\(form\.no_xl\);/.test(msSrc), true,
   'the grid draws a column per size the garment is made in');
is(/form\.sizes\.map\(\(x\) => x\.size\)/.test(msSrc), false,
   'and not one per row of the weights table');
is(/Tick the sizes this style comes in/.test(msSrc), false,
   'the note pointing at a panel that is not there is gone');
is(/sizes\.length === 0/.test(msSrc), false,
   'and with it the empty case, which can no longer happen');
// The readout beside the box and the columns are the same list, so the
// editor cannot say X/S – M/L over a grid with an X/L column in it.
is(/gradedSizes\(form\.no_xl\)\[0\]/.test(msEd), true,
   'the readout names the first size off that same list');
is(/gradedSizes\(form\.no_xl\)\.at\(-1\)/.test(msEd), true, 'and the last');
is(/'X\/S \\u2013 M\/L' : 'X\/S \\u2013 X\/L'/.test(msEd), false,
   'rather than spelling them out a second time');

console.log('\n-- the four accounts, and what each may change --');
// Added 8 Dec 2026 with migrations 0049/0050. Until then there was one
// password: whoever typed it was "operator", whoever did not was a guest.
// Nothing could say WHO entered a figure, which is what a confirmation has
// to be able to say.
const authPy = fs.readFileSync('backend/app/auth.py', 'utf8');
const gateMain = fs.readFileSync('backend/app/main.py', 'utf8');
const sessGate = fs.readFileSync('frontend/src/session.js', 'utf8');
const usersMig = fs.readFileSync(
  'backend/migrations/versions/0049_users.py', 'utf8');
const marksMig = fs.readFileSync(
  'backend/migrations/versions/0050_field_marks.py', 'utf8');
const { cellState, canWrite, canEditSections, canConfirm,
        WRITERS: jsWriters, SECTION_WRITERS: jsSectionWriters,
        CONFIRMERS: jsConfirmers } = await import('../src/session.js');

// The role names are compared below by lower-casing the Python constant
// names, which is only honest if each constant holds exactly that.
for (const name of ['OPERATOR', 'EDITOR', 'CHECKER', 'GUEST', 'SUPERADMIN']) {
  is(new RegExp(`^${name} = "${name.toLowerCase()}"$`, 'm').test(authPy), true,
     `${name} is spelled "${name.toLowerCase()}" on the server`);
}
// Every role the server will accept is one the database will store. A role
// signed into a token that the CHECK rejects is an account that can log in
// and never be written.
const pyRoles = (name) => {
  const m = new RegExp(`^${name} = \\(([^)]*)\\)`, 'm').exec(authPy);
  return m ? m[1].split(',').map((s) => s.trim().toLowerCase())
    .filter(Boolean) : null;
};
is(pyRoles('ROLES'), ['operator', 'editor', 'checker', 'guest', 'superadmin'],
   'four jobs and the account that is all of them, and no more');
// The CHECK was written in 0049 and widened in 0052 when superadmin
// arrived (12 Dec 2026). What the table will store is what the NEWEST of
// them says, so that is the one read here — its upgrade, not its downgrade,
// which puts the four back.
const superMig = fs.readFileSync(
  'backend/migrations/versions/0052_superadmin.py', 'utf8');
const roleCheck = cut(
  cut(superMig, 'def upgrade()', 'def downgrade()'), 'CHECK (role IN (', '))');
for (const role of pyRoles('ROLES')) {
  is(new RegExp(`'${role}'`).test(roleCheck), true,
     `the users table will store a ${role}`);
}
is(/'superadmin'/.test(cut(usersMig, 'CHECK (role IN (', '))')), false,
   '0049 is left as it was written: the fifth role is 0052’s');
is(/^down_revision = "0051_operation_actuals"$/m.test(superMig), true,
   'and 0052 follows the head it was written against');
// The seeder refuses a role users.py does not list, so a role missing
// there is an account nobody can make.
const suUsersPy = fs.readFileSync('backend/app/users.py', 'utf8');
is([...(/^ROLES = \(([^)]*)\)$/m.exec(suUsersPy) || ['', ''])[1]
  .matchAll(/"([a-z]+)"/g)].map((m) => m[1]).sort(),
   [...pyRoles('ROLES')].sort(), 'users.py lists the same five');

// The browser decides what to OFFER from the same lists the server decides
// what to ALLOW from. They are two copies on purpose — one is a courtesy,
// one is the control — so this is the thing that stops them drifting.
is(jsWriters, pyRoles('WRITERS'), 'the browser and the server agree on who may write');
is(jsSectionWriters, pyRoles('SECTION_WRITERS'), 'and on who may fill the sections in');
is(jsConfirmers, pyRoles('CONFIRMERS'), 'and on who may confirm');
is(jsSectionWriters.includes('operator'), false,
   'operator is NOT a section writer, which is the whole point of the role');
is(jsConfirmers.includes('editor'), false,
   'and an editor cannot sign off her own entry');

const roles = ['operator', 'editor', 'checker', 'guest'];
const asked = (fn) => roles.map((role) => fn({ role }));
is(asked(canWrite), [true, true, true, false],
   'everyone signed in but a guest may change the style panel');
is(asked(canEditSections), [false, true, true, false],
   'the sections are the editor and the checker only');
is(asked(canConfirm), [false, false, true, false], 'confirming is the checker alone');
is([canWrite(null), canEditSections(null), canConfirm(null)],
   [false, false, false], 'and nobody signed in may do any of it');

console.log('\n-- the superadmin is every job at once --');
// Asked for on 12 Dec 2026: "super admin that has access to all. so it's
// like the role before we apply to this role thing." It has no rule of
// its own: it is a member of every list, on the server and in the
// browser. So the thing to pin is that NO list leaves it out — a list
// added tomorrow without it is the one place this account is refused,
// and nothing else would notice.
const everyList = [...authPy.matchAll(/^([A-Z_]*(?:WRITERS|CONFIRMERS|ADDERS)) = \(([^)]*)\)$/gm)];
is(everyList.map((m) => m[1]),
   ['WRITERS', 'SECTION_WRITERS', 'CONFIRMERS', 'PANEL_WRITERS',
    'MATRIX_WRITERS', 'PLAN_WRITERS', 'STYLE_ADDERS', 'PROTO_WRITERS', 'SHEET_WRITERS',
    'PARAMETER_WRITERS'],
   'the ten lists the server decides from');
is(everyList.filter((m) => !/\bSUPERADMIN\b/.test(m[2])).map((m) => m[1]), [],
   'and the superadmin is in every one of them');
const jsLists = [...sessGate.matchAll(/^export const ([A-Z_]*(?:WRITERS|CONFIRMERS|ADDERS)) = \[([^\]]*)\];$/gm)];
is(jsLists.map((m) => m[1]), everyList.map((m) => m[1]),
   'the browser keeps the same ten');
is(jsLists.filter((m) => !/'superadmin'/.test(m[2])).map((m) => m[1]), [],
   'with the superadmin in every one of those too');
for (const [, name, body] of jsLists) {
  is(body.match(/'[a-z]+'/g).map((r) => r.slice(1, -1)), pyRoles(name),
     `${name} reads the same in the browser as on the server`);
}
// Nothing asks WHO it is. A special case for one role is a second copy
// of the rules, and the copy that gets forgotten.
is(/role\s*(==|!=|in|not in)\s*\(?\s*SUPERADMIN|SUPERADMIN\s*(==|!=)/.test(authPy), false,
   'the server never asks whether an account is the superadmin');
is(/=== 'superadmin'|!== 'superadmin'/.test(sessGate), false,
   'and neither does the browser');
const su = { role: 'superadmin', token: 't' };
is([canWrite(su), canEditSections(su), canConfirm(su)], [true, true, true],
   'so it may write, fill the sections in and confirm');
const sessMod = await import('../src/session.js');

is([sessMod.canEditPanel(su), sessMod.canEditMatrix(su), sessMod.canEditPlan(su),
    sessMod.canNameColorways(su)], [true, true, true, true],
   'and the style card, the Matrix, the release plan and the colours');

console.log('\n-- yellow means it is your turn --');
// The rule the whole three-colour screen rests on. Read as a table: the
// three states of a field across the four people who might be looking.
const seen = (role) => [
  cellState(role && { role }, { filled: false, confirmed: false }),
  cellState(role && { role }, { filled: true, confirmed: false }),
  cellState(role && { role }, { filled: true, confirmed: true }),
];
is(seen('editor'), ['wanted', 'entered', 'confirmed'],
   'the person entering: yellow where nothing is typed yet');
is(seen('checker'), ['wanted', 'wanted', 'confirmed'],
   'the person checking: yellow until she has said yes');
is(seen('operator'), ['empty', 'entered', 'confirmed'],
   'operator is never nagged — she cannot act on either colour');
is(seen('guest'), ['empty', 'entered', 'confirmed'], 'nor is a guest');
is(seen('superadmin'), seen('checker'),
   'a superadmin reads as the checker does: both turns are that account’s');
is(seen(null), ['empty', 'entered', 'confirmed'], 'nor is nobody');
// Grey is a fact about the figure, not about who is reading it.
is(new Set(roles.map((role) => seen(role)[2])), new Set(['confirmed']),
   'a checked figure reads the same to all four');
is(cellState({ role: 'checker' }, { filled: false, confirmed: true }),
   'confirmed', 'and a confirmation outranks an empty box rather than hiding it');

console.log('\n-- the gates that would have locked the wrong people out --');
// Both of these were written as "is it the operator" first, which 403'd
// every write by the editor and sent the checker to the guest screen.
is(/writing and role not in WRITERS/.test(gateMain), true,
   'a write is refused by role not being a writer');
is(/writing and role != OPERATOR/.test(gateMain), false,
   'not by its not being the operator');
const appSrc = fs.readFileSync('frontend/src/App.jsx', 'utf8');
is(/const orHome = \(page\) => \(canWrite\(session\) \? page : <Navigate to="\/" replace \/>\);/.test(appSrc), true,
   'the page that makes a style opens for anyone who may write');
is(/isOperator/.test(appSrc + sessGate), false,
   'and the old one-role question is gone from the app and the session');

console.log('\n-- what an operator save may not carry --');
// strip_sections is the half that does not depend on the screen being
// right: an operator's payload arrives with the sections' fields taken out
// however it was sent.
is(/if role in SECTION_WRITERS:\n        return payload/.test(authPy), true,
   'a checker payload is passed through whole (and an editor\u2019s, less five sections)');
is(/if k not in SECTION_FIELDS/.test(authPy), true,
   'anybody else loses the fields the sections own');
const sectionFields = (cut(authPy, 'SECTION_FIELDS = frozenset({', '})')
  .match(/"[a-z_]+"/g) || []).map((s) => s.slice(1, -1));
// Counted, not bounded: a key quietly dropped from this list is a box an
// operator can overwrite, and the save that does it looks like any other.
// 47 since 9 Dec 2026: content_code joined them. It is on the style card
// rather than in a section, but it is entered and confirmed the sections'
// way, and this list is what decides who may write a key.
// 48 since 9 Dec 2026: content_code and gauge_code joined them. Both are
// on the style card rather than in a section, but both are entered the
// sections' way, and this list is what decides who may write a key.
// 47 since 14 Dec 2026: the hang tag left. It follows the season and no
// save writes it, so it is no longer a key anybody owns. 45 the same day:
// construction, tension, the packing and the box left too, being set
// automatically. 33 since 25 Dec 2026: ship via, the special instructions,
// the duty category and the HS code are set automatically as well.
// 38 since 28 Dec 2026: the five knitted panels the knitting minutes are the sum of.
// 39 since 2 Jan 2027: the tags under Other.
is(sectionFields.length, 39, "the eight sections own 39 keys between them");
is(sectionFields.includes('content_code'), true,
   'the content part of the code among them');
is(sectionFields.includes('gauge_code'), true, 'and the gauge part');
// Not the same key. `gauge` is the Index Matrix's GG machine
// (styles.gauge_detail); `gauge_code` is the one character in the code
// (styles.gauge). Both are in the list and both are the editor's, but a
// pin that cannot tell them apart would pass with either one dropped.
is(sectionFields.includes('gauge'), true,
   'beside the GG machine, which is a different column');
is(sectionFields.includes('style_number'), false,
   'but not the style number, which is the checker\u2019s alone');
// Taking a key out means "leave it alone" — but write_style deletes and
// rewrites the child tables, and an ABSENT key used to mean "wipe it".
// Dropping `sizes` from an operator's save would have emptied the size
// table of any of the 834 styles that has one.
const repoMarks = fs.readFileSync('backend/app/repo.py', 'utf8');
for (const [key, table] of [['sizes', 'style_sizes'],
  ['measurements', 'style_measurements'], ['colorways', 'style_colorways']]) {
  is(new RegExp(`if "${key}" in payload:\\n        cur\\.execute\\(\\s*\\n?`
    + `\\s*"DELETE FROM ${table}`).test(repoMarks), true,
     `${table} is only emptied when the save actually carries ${key}`);
}
// And nothing inside a colourway is taken out, because a colourway row is
// deleted and written again on every save: dropping `bom` would delete the
// yarn lines rather than leave them.
is(/SECTION_COLORWAY_FIELDS = frozenset\(\)/.test(authPy), true,
   'so the BOM section is held by the screen alone, on purpose');

console.log('\n-- the Yarn section is marked field by field --');
const yarnSrc = fs.readFileSync('frontend/src/sections/YarnSection.jsx', 'utf8');
const marked = [...yarnSrc.matchAll(/\{\.\.\.mark\('([a-z_]+)'\)\}/g)]
  .map((m) => m[1]);
// Five since 16 Dec 2026 (a322cf4): logo label and details left it. Four
// since 28 Dec 2026: the knitting minutes went to Operations.
is(marked.length, 4, 'four figures on it can be confirmed');
is(marked.filter((k) => !sectionFields.includes(k)), [],
   'and the server counts every one of them as the section’s own');
// Gauge is read off the Matrix screen. Confirming a figure nobody can type
// here would be a box that cannot be answered.
is(/<Field label="Gauge" hint="From Matrix">/.test(yarnSrc), true,
   'gauge stays a plain field');
is(marked.includes('gauge'), false, 'because it is not entered here to check');

console.log('\n-- a confirmation is of a VALUE, not of a field --');
// This is what makes an edit un-confirm a figure with nothing watching the
// save path: what was approved is stored, and compared against what the
// box says now.
const uiMark = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
is(/String\(mark\.value\) === String\(value \?\? ''\)/.test(uiMark), true,
   'still confirmed means the field still says what was approved');
is(/value\s+text   NOT NULL/.test(marksMig), true,
   'so the value is never missing from a mark');
is(/SET value = EXCLUDED\.value/.test(repoMarks), true,
   'confirming again moves the mark to the new figure');
is(/ON CONFLICT \(style_id, section, field\) DO UPDATE/.test(repoMarks), true,
   'rather than failing on the key');
is(/PRIMARY KEY \(style_id, section, field\)/.test(marksMig), true,
   'one mark per field of per section of a style');
is(/confirmed_by text   NOT NULL REFERENCES users\(username\)/.test(marksMig),
   true, 'and it names a real account, which done_by on the checklist cannot');

console.log('\n-- who signed it is not up to the sender --');
const routeSrc = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const markRoute = cut(routeSrc, '@router.post("/{style_id}/field-mark")',
                      '@router.get("/{style_id}/names")');
is(/Depends\(auth\.require_checker\)/.test(markRoute), true,
   'confirming refuses an editor as well as an operator');
is(/who\["username"\]/.test(markRoute), true,
   'the name on it comes from the token');
is(/payload\.get\("(?:by|username|confirmed_by)"\)/.test(markRoute), false,
   'and never from the body, which would make it a signature anyone can forge');
is(/if who\["role"\] not in CONFIRMERS/.test(authPy), true,
   'and the check is against the confirmers, not against one name');
// Reading them is open: grey means checked whoever is looking.
is(/Depends/.test(cut(routeSrc, '@router.get("/{style_id}/field-marks")',
                      '@router.post("/{style_id}/field-mark")')), false,
   'but anybody may read which figures are settled, a guest included');

console.log('\n-- signing in with a name --');
const loginRoute = fs.readFileSync('backend/app/routers/auth.py', 'utf8');
const usersPy = fs.readFileSync('backend/app/users.py', 'utf8');
is((loginRoute.match(/"That username and password do not match"/g) || []).length,
   2, 'one message for a wrong name and for a wrong password');
is(/users\.verify\(given_pass, "pbkdf2_sha256\$200000\$"/.test(loginRoute), true,
   'and the same work spent on a name that does not exist');
is(/username, role, expires, signature = raw\.rsplit\(":", 3\)/.test(authPy),
   true, 'a token is read from the right, so a name may hold a colon');
is(/payload = f"\{username\}:\{role\}:\{expires\}"/.test(authPy), true,
   'and the name is signed with it, not carried beside it');
is(/authorization: str \| None = Header\(default=None\)/.test(loginRoute), true,
   '/me reads the header rather than defaulting it to the word None');
is(/hmac\.compare_digest/.test(usersPy), true,
   'a password is compared in constant time');
is(/except Exception:\n        return False/.test(usersPy), true,
   'and a row written by some other scheme is a no, not a way in and not a 500');
is(/password = "/.test(
  fs.readFileSync('backend/scripts/seed_users.py', 'utf8')), false,
   'no password is written down in the seeder');
is(/INSERT INTO users/.test(usersMig), false,
   'the table is created empty, so no account is committed with it');
is(/pbkdf2_sha256\$\d+\$/.test(usersMig), false,
   'and no hash either \u2014 these passwords would fall to a wordlist');

const loginSrc = fs.readFileSync('frontend/src/pages/Login.jsx', 'utf8');
is(/id="user"/.test(loginSrc), true, 'the sign-in box asks for a username');
is(/disabled=\{busy \|\| !username \|\| !password\}/.test(loginSrc), true,
   'and will not submit half of an answer');
const apiMark = fs.readFileSync('frontend/src/api.js', 'utf8');
is(/login: \(username, password\) =>/.test(apiMark), true, 'and sends both');
is(/field-marks`\)/.test(apiMark), true, 'the marks are fetched');
is(/field-mark`/.test(apiMark), true, 'and set');

console.log('\n-- the sections are shut for the wrong account --');
const edLock = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
// `&& !bomOpen` since 10 Dec 2026: the BOM is open in part to the
// operator, who names its colours, and shuts its own yarn lines.
is(/<fieldset className="sec-body" disabled=\{!mayEditSections && !bomOpen\}>/.test(edLock),
   true, 'a whole section at a time, so no box is left typeable by accident');
is(/const mayEditSections = canEditSections\(session\) && !locked;/.test(edLock), true,
   'and the question asked is whether this account fills the sections in');
is(/api\.fieldMarks\(id\)/.test(edLock), true, 'the marks arrive with the style');
is(/api\.fieldMarks\(saved\.id\)/.test(edLock), true,
   'and again after a save, when an edit may have un-confirmed something');
is(/onConfirm: id && !locked && canConfirm\(session\) \? confirmField : null/.test(edLock),
   true, 'the confirm button is handed only to a checker, and only once saved');
const cssMarks = fs.readFileSync('frontend/src/styles.css', 'utf8');
// The colours themselves, not just the class names: a rule renamed out of
// use leaves the selector elsewhere in the file and reads as present.
const fill = (sel) => (new RegExp(
  sel.replace(/[.]/g, "\\.") + " \\{ background: ([^;]+);").exec(cssMarks)
  || [])[1];
// 9 Dec 2026: the fill moved off the field and into the BOX, and got
// bright. A tint behind the whole field coloured the question; the thing
// that wants an answer is the box.
// 9 Dec 2026, later the same day: the three callers were given ONE
// declaration. They mark three different things — a section figure
// nobody has checked, a field the screen is asking for, and a lone box
// with no field round it — and each keeps its own selector, but the
// colour is written once so it cannot drift between them. The pin reads
// the whole selector list, so dropping a caller out of it fails here.
const boxFill = (new RegExp(
  "\\.field\\.marked\\.is-wanted \\.input,\\n"
  + "\\.field\\.marked\\.is-wanted \\.combo \\.input,\\n"
  + "\\.field\\.is-wanted > \\.input,\\n"
  + "\\.field\\.is-wanted \\.combo \\.input,\\n"
  // The price box, since 10 Dec 2026: one step inside the field, behind
  // its $, where the direct-child selector above walked past it.
  + "\\.field\\.is-wanted > \\.price-input > \\.input,\\n"
  + "\\.input\\.is-wanted \\{\\n"
  + "  background: ([^;]+);").exec(cssMarks) || [])[1];
is(boxFill, "#FFFF00", "your turn is the box itself, filled bright yellow");
is(fill(".field.marked.is-wanted"), "transparent",
   "and nothing behind the label, which is not what is being asked for");
is(/\.field\.marked\.is-wanted \.input:disabled,\n\.field\.is-wanted > \.input:disabled,\n\.field\.is-wanted > \.price-input > \.input:disabled,\n\.input\.is-wanted:disabled \{ background: var\(--inset\); \}/
  .test(cssMarks), true,
   "a box nobody can type in keeps the app's grey — it is not asking");
is(/\.field\.marked\.is-entered,\n\.field\.marked\.is-empty \{ background: transparent; \}/
  .test(cssMarks), true,
   "entered and not-your-business are the same plain white");
is(fill(".field.marked.is-confirmed"), "var(--inset)",
   "and checked is the grey the app already uses for a settled panel");
is(new Set([boxFill, "transparent", fill(".field.marked.is-confirmed")]).size, 3,
   "three states, three fills \u2014 none of them the same colour");

console.log('\n-- Browse, as a sheet --');
// Added 9 Dec 2026. The accordion answers "which styles are there"; this
// answers "what do they say", one row per colour, the way the IM reads.
const sheetBrowse = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');
const sheetRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const sheetRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const sheetCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const sheetApi = fs.readFileSync('frontend/src/api.js', 'utf8');

// The cells are read live, the way the sheet rules are: these are plain
// functions of a row and nothing in them needs React.
const { span, SHEET_COLS } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(sheetBrowse, 'const fmt$ =', '// Which view Browse opens in')
    + '\nexport { span, SHEET_COLS };'));

is(SHEET_COLS.length, 24, 'twenty-four columns beside the style');
is(new Set(SHEET_COLS.map((c) => c.key)).size, 24, 'each with a key of its own');
// One list, read by the heading row and by the body. Written out twice is
// how a column ends up over the wrong figures.
// The newline is the point: JSX opens an element on the next line. The
// export reads the same list too — `drawnCols.map((c) => ({ key... }))` —
// and that is one of the things being pinned, not a third drawing of it.
is((sheetBrowse.match(/drawnCols\.map\(\(c\) => \(\n/g) || []).length, 2,
   'the heading and the body are drawn from the one list');

console.log('\n-- a figure that belongs to a size, on a row that is a colour --');
is(span(0.249, 0.249, (v) => Number(v).toFixed(3)), '0.249',
   'ends that agree print as one number');
is(span(0.21, 0.47, (v) => Number(v).toFixed(3)), '0.210 – 0.470',
   'and ends that differ print as the range, because that is the truth');
is(span(null, null, String), '—', 'nothing recorded is a dash');
// The zero trap: 0 is an answer and null is not, and `||` cannot tell them
// apart. A box that holds no pieces would read as blank under the wrong test.
is(span(0, 0, String), '0', 'zero is a figure, not a blank');

const cell = (key, row) => SHEET_COLS.find((c) => c.key === key).cell(row);
is(cell('wt', { wt_lo: 0.249, wt_hi: 0.249 }), '0.249', 'the weight column folds the sizes');
is(cell('colorway', { colorway: '' }), '—', 'a colour with no name is a dash');
is(cell('whls', { whls_line_price_usd: 48 }), '$48', 'money is money');
is(cell('whls', { whls_line_price_usd: null }), '—', 'and no price is a dash, not $0');
is(SHEET_COLS.filter((c) => c.num).length, 10,
   'ten columns are figures and set to the right');

console.log('\n-- the sheet keeps every style the list counted --');
const sheetSql = cut(sheetRepo, 'def sheet_rows(', 'def related_styles(');
// export_rows joins these inner, which is right for a CSV of priced SKUs
// and wrong under a heading that says how many styles were found: in S27
// it drops 9 of 223 — 6 with no size row, 5 with no colour.
is(/LEFT JOIN style_colorways cw/.test(sheetSql), true,
   'a style with no colour still has a row');
is(/FROM style_sizes ss\n              JOIN sizes z/.test(sheetSql), true,
   'and its sizes are gathered beside it rather than multiplying it');
is(/(?<!LEFT )JOIN style_colorways/.test(sheetSql), false,
   'nothing in the sheet query joins a colourway inner');
// One row per colour, so the figures that belong to a size arrive folded.
for (const [lo, hi] of [['wt_lo', 'wt_hi'], ['pcs_lo', 'pcs_hi'],
  ['cost_lo', 'cost_hi'], ['landed_lo', 'landed_hi']]) {
  is(new RegExp(`min\\([a-z_.]+\\) AS ${lo},`).test(sheetSql)
     && new RegExp(`max\\([a-z_.]+\\) AS ${hi}`).test(sheetSql), true,
     `${lo.replace('_lo', '')} comes back as a low and a high`);
}
// The code the editor prints, or nothing. concat() alone skips a NULL part
// and hands back "K58W", which reads as a code and is not one — no style in
// the database has all six parts today.
is(/COALESCE\(NULLIF\(s\.sku_code, ''\),/.test(sheetSql), true,
   'a typed code wins, as it does in the editor');
is(/CASE WHEN se\.cat_code IS NOT NULL/.test(sheetSql), true,
   'and the assembled one is all six parts or none');
is((sheetSql.match(/IS NOT NULL/g) || []).length >= 6, true,
   'every part of it tested, not just the first');

const rowsAt = sheetRoute.indexOf('@router.get("/rows")');
is(rowsAt >= 0, true, 'the sheet has a route of its own');
is(rowsAt >= 0 && rowsAt < sheetRoute.indexOf('@router.get("/{style_id}")'), true,
   'declared before /{style_id}, or "rows" reads as an id and answers 422');
is(/styleRows: \(filters = \{\}\) => \{/.test(sheetApi), true, 'the client asks for it');
is(/\/api\/styles\/rows\?/.test(sheetApi), true, 'at the route that answers');

console.log('\n-- the switch, the frame and the two views --');
is(/{!sheet && results\?\.map\(\(s\) => \(/.test(sheetBrowse), true,
   'the cards are not drawn under the sheet');
is(/\{sheet && results\?\.length > 0 && \(rows === null/.test(sheetBrowse), true,
   'and the sheet is not drawn without them');
is(/localStorage\.setItem\(SHEET_KEY/.test(sheetBrowse), true,
   'which view you are in is remembered');
is(/<main className="page page-wide">/.test(sheetBrowse), true,
   'Browse takes the whole window');
is(/\.page-wide \{ max-width: none; \}/.test(sheetCss), true,
   'which is the 1440px cap lifted, on this screen only');
is(/\.page \{[^}]*max-width: 1440px/.test(sheetCss), true,
   'and still on every other');
// The bug this cost an hour of: a sticky `th` is held inside its own row
// box and slips away after about 70px — the heading looks pinned until
// somebody scrolls past the first screenful.
is(/\.sheetview thead \{ position: sticky; top: 0;/.test(sheetCss), true,
   'the heading row is pinned on the section, not on the cells');
is(/\.sheetview th \{\n  background/.test(sheetCss), true,
   'and the cells carry no stickiness of their own');
is(/\.sheetview \.sheetview-style \{\n  position: sticky; left: 0;/.test(sheetCss), true,
   'the style column stays put while you read across');
// .sheet is the A4 print sheet: display:flex, 297mm wide. A table under
// that class lays its heading and its body out as two separate flex items,
// which draws a heading whose columns do not line up with the figures.
is(/className="sheet"/.test(sheetBrowse), false,
   'and none of it is called .sheet, which is the printed page');
is(/\.sheet \{\n  width: 297mm/.test(sheetCss), true,
   'that one being still where it was');

console.log('\n-- the filters moved into the band --');
// 9 Dec 2026. They were a Query card across the top of the page: a panel
// the width of the screen and a Search button, to hold three controls
// above the thing they filter. Colour and the button went with it.
const bandBrowse = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');
const bandCssTwo = fs.readFileSync('frontend/src/styles.css', 'utf8');
const bandRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const bandRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');

is(/query-card|query-grid|query-title/.test(bandBrowse), false, 'the card is gone');
is(/btn-search/.test(bandBrowse), false, 'and the Search button with it');
is(/Any colorway/.test(bandBrowse), false, 'the colour box is gone too');
is((bandBrowse.match(/className="band-input/g) || []).length, 3,
   'three controls in the band');
is((bandBrowse.match(/<select className="band-input"/g) || []).length, 2,
   'two of them lists');
is(/placeholder="Find a style"/.test(bandBrowse), true, 'and one a search box');
// No labels over them: the empty value of each list is its name, and the
// third says what it is in its placeholder.
is(/<option value="">All seasons<\/option>/.test(bandBrowse), true,
   'the season list says what it is when it is not set');
is(/<option value="">All collections<\/option>/.test(bandBrowse), true, 'and so does the collection list');
// A select drops a list the system draws on white, so white text in it
// cannot be read.
is(/\.band-input option \{ color: var\(--text\); background: #fff;/.test(bandCssTwo),
   true, 'the list a select drops is drawn in ink, not in the band’s white');

console.log('\n-- with no button, typing is what searches --');
is(/setTimeout\(\(\) => \{\n      if \(typed === filtersRef\.current\.q\) return;/.test(bandBrowse),
   true, 'a pause after the last keystroke searches');
is(/\}, 350\);/.test(bandBrowse), true, 'after 350ms');
is(/return \(\) => clearTimeout\(t\);/.test(bandBrowse), true,
   'and the one before it is called off, so eleven letters are one search');
// The trap this ref exists for: a search fired 350ms after a keystroke
// must carry the season picked 100ms ago, not the one that was in the
// closure when the key went down.
is(/const filtersRef = useRef\(filters\);/.test(bandBrowse), true,
   'the timer reads the filters as they stand');
is(/\{ \.\.\.filtersRef\.current, q: typed \}/.test(bandBrowse), true,
   'rather than the ones it was created with');
is(/if \(e\.key !== 'Enter'\) return;/.test(bandBrowse), true,
   'and Enter does not wait the pause out');
// A collection belongs to one season (collections.season_id), so one
// picked in S27 cannot stay in the box when the season changes.
is(/const next = \{ \.\.\.filters, season: code, collection: '' \};/.test(bandBrowse),
   true, 'changing the season empties the collection');
is(/meta\?\.collections_by_season\?\.\[filters\.season\]/.test(bandBrowse), true,
   'the collection list is the season’s own');
is(/: \(meta\?\.collections \|\| \[\]\);/.test(bandBrowse), true,
   'and every name there has been when no season is picked');

console.log('\n-- and the same filter reaches all three answers --');
// The cards, the sheet and the CSV answer one question. A filter added to
// two of the three is a download that quietly differs from the screen.
for (const [fn, upto] of [['def list_styles(', 'def export_rows('],
  ['def export_rows(', 'def sheet_rows('],
  ['def sheet_rows(', 'def related_styles(']]) {
  const bodyTwo = cut(bandRepo, fn, upto);
  is(/if collection:\n        sql \+= " AND col\.name = %s"/.test(bodyTwo), true,
     `${fn.slice(4, -1)} filters on the collection`);
  is(/LEFT JOIN collections col/.test(bodyTwo), true, 'and has the join to do it with');
}
for (const [from, to] of [['@router.get("")', '@router.get("/rows")'],
  ['@router.get("/rows")', '@router.get("/export.csv")'],
  ['@router.get("/export.csv")', '@router.get("/lookup")']]) {
  const route = cut(bandRoute, from, to);
  is(/collection: str \| None = Query\(None\)/.test(route), true,
     `${from} takes a collection`);
  is(/collection=collection/.test(route), true, 'and hands it to the query');
}

// Single click opens the colours, double click opens the style — the pair
// the Matrix cards and the Salesforce list already use.
is(/onDoubleClick=\{\(ev\) => \{\n\s*ev\.stopPropagation\(\);\n\s*openStyle\(s\.id\);/
  .test(sheetBrowse), true,
   'double-clicking a name on the card list opens the style');
// 28 Dec 2026: through openStyle, which notes the row on the way out so
// that Back lands on it again.
is(/const openStyle = \(id\) => \{\n\s*leftAt = \{ id, filters: applied \};\n\s*navigate\(`\/edit\/\$\{id\}`\);/
  .test(sheetBrowse), true, 'and the list remembers which one it was');
is(/title=\{`\$\{s\.name\} — double-click to open it`\}/
  .test(sheetBrowse), true, 'and the name says so');
// A guest opens it too since 30 Dec 2026, to read: an eye, not a pencil.
is(/\{readOnly \? \(\n\s*<button type="button" className="icon-btn" title="Open style"/.test(sheetBrowse), true,
   'a guest is offered Open where the others have Edit');

console.log('\n-- which columns the sheet draws --');
// 9 Dec 2026. 24 columns is the whole IM and most days somebody is
// reading four.
const pickSrc = fs.readFileSync('frontend/src/components/ColumnPicker.jsx', 'utf8');
const pickBrowse = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');
const pickCss = fs.readFileSync('frontend/src/styles.css', 'utf8');

const { SHEET_GROUPS } = await import(
  'data:text/javascript,' + encodeURIComponent(
    cut(pickBrowse, 'export const SHEET_GROUPS = [', 'const SHEET_COLS = [')
      .replace('export const', 'const')
    + '\nexport { SHEET_GROUPS };'));

is(SHEET_GROUPS.length, 6, 'six sections to pick from');
// Every column is in one of them, or it is in the list and in no panel.
const grouped = SHEET_COLS.filter(
  (c) => SHEET_GROUPS.some(([g]) => g === c.group));
is(grouped.length, SHEET_COLS.length, 'and every column belongs to one');
is(new Set(SHEET_COLS.map((c) => c.group)).size, 6, 'none of them empty');

// null is "all of them", not a list of every key: the columns are declared
// in code, and a list written today would hide a column added tomorrow
// from everybody who had ever opened this panel.
is(/const draws = \(k\) => shown === null \|\| shown\.includes\(k\);/.test(pickSrc),
   true, 'nothing picked means every column');
is(/next\.length === keys\.length \? null : keys\.filter/.test(pickSrc), true,
   'and picking them all is back to that, not a list that names them');
// Kept in the sheet's own order however the ticks were pressed.
is(/keys\.filter\(\(k\) => next\.includes\(k\)\)/.test(pickSrc), true,
   'a column put back lands where it belongs, not at the end');
is(/if \(keys === null\) window\.localStorage\.removeItem\(COLS_KEY\)/
  .test(pickBrowse), true, 'and "all of them" is stored as nothing at all');
is(/return Array\.isArray\(parsed\) \? parsed : null;/.test(pickBrowse), true,
   'anything else in that key reads as all of them');

// The panel narrows with the search, and so do the two "these" buttons.
is(/columns\.filter\(\(c\) => c\.label\.toLowerCase\(\)\.includes\(q\)\)/.test(pickSrc),
   true, 'the box finds a column by name');
is(/const theirs = matching\.filter\(\(c\) => c\.group === g\)/.test(pickSrc), true,
   'and a section’s All covers what the search is showing');
is(/const allMatching = matching\.length > 0 && matching\.every/.test(pickSrc), true,
   'so does Select these');

is(/const drawnCols = useMemo\(/.test(pickBrowse), true, 'the sheet draws the chosen ones');
is((pickBrowse.match(/drawnCols\.map\(\(c\) => \(\n/g) || []).length, 2,
   'in the heading and in the body both');
// Drawn, which is not the same as read: the funnels are built from the
// whole list on purpose, because a column you have hidden should not be
// offered a filter. `{SHEET_COLS.map(` is how JSX draws one.
is(/\{SHEET_COLS\.map\(/.test(pickBrowse), false,
   'and nothing draws the whole list any more');
// The style column is not in the panel: it is what the row is about, and a
// sheet of 696 rows with no name on them is not a sheet.
is(/fixedLabel="Style"/.test(pickBrowse), true, 'the style column cannot be turned off');
is(/<input type="checkbox" className="sr-only" checked disabled readOnly \/>/
  .test(pickSrc), true, 'and says so by being ticked and refused');
is(/\{sheet && \(\n\s*<ColumnPicker/.test(pickBrowse), true,
   'the button is there when there is a sheet to narrow');

// It borrows ColumnFilter's parts rather than growing a second set.
for (const cls of ['colf-find', 'colf-bar', 'colf-link', 'colf-tick', 'colf-n']) {
  is(pickSrc.includes(cls), true, `it reuses .${cls}`);
}
is(/\.colp-grid \{ display: grid; grid-template-columns: 1fr 1fr;/.test(pickCss),
   true, 'and adds two columns of its own, since 24 names in one list is too tall');
console.log('\n-- taking it back: the undo stack --');
// 9 Dec 2026. Most of this app writes the moment you let go, so a slip is
// silent. These are the rules ⌘Z rests on.
const undoSrc = fs.readFileSync('frontend/src/undo.js', 'utf8');
const keysSrc = fs.readFileSync('frontend/src/components/UndoKeys.jsx', 'utf8');
// App.jsx, Matrix.jsx and StyleEditor.jsx are already read further up
// this file; the same text serves here.
const dsSrc = fs.readFileSync('frontend/src/pages/Design.jsx', 'utf8');

// Plain JavaScript, no JSX and nothing from the DOM, so it is imported and
// RUN rather than read: these are the only assertions in this file that
// exercise the thing itself instead of the text of it.
const undo = await import('../../frontend/src/undo.js');

undo.forget();
is(undo.depth(), 0, 'a fresh stack has nothing on it');
is(await undo.undoLast(), null, 'and ⌘Z on it does nothing at all');

const ran = [];
undo.record('the first', () => ran.push(1));
undo.record('the second', () => ran.push(2));
is(undo.depth(), 2, 'two things happened');
is(undo.top().label, 'the second', 'the newest is on top');
is(await undo.undoLast(), 'the second', 'and is the one taken back');
is(ran.join(','), '2', 'by running its own undo, not the other');
is(undo.depth(), 1, 'and it leaves the stack');

// Twenty, because it is an "oops" and not a document history: deep enough
// for a run of cells, shallow enough that the oldest is still something the
// person remembers doing.
undo.forget();
for (let i = 0; i < 25; i += 1) undo.record(`step ${i}`, () => {});
is(undo.depth(), 20, 'twenty deep, and the oldest fall off');
is(undo.top().label, 'step 24', 'the newest is kept, not the first twenty');
is(undo.LIMIT, 20, 'and the depth is one number, not a literal in two files');

// A step whose request fails is still off the stack: the screen has already
// said so, and leaving it would make ⌘Z retry a call the server refused.
undo.forget();
undo.record('a doomed one', () => { throw new Error('no'); });
let threw = false;
try { await undo.undoLast(); } catch { threw = true; }
is(threw, true, 'a failing undo is reported');
is(undo.depth(), 0, 'and is not left on the stack to be pressed again');

// Typing is one step, not one per letter.
undo.forget();
undo.recordOnce('form:name', 'name', () => ran.push('a'));
undo.recordOnce('form:name', 'name', () => ran.push('b'));
undo.recordOnce('form:name', 'name', () => ran.push('c'));
is(undo.depth(), 1, 'three keystrokes in one field are one step');
ran.length = 0;
await undo.undoLast();
is(ran.join(','), 'a', 'and it is the FIRST one kept — the only one that goes'
  + ' back to before the typing started');
undo.recordOnce('form:name', 'name', () => {});
undo.recordOnce('form:gauge', 'gauge', () => {});
is(undo.depth(), 2, 'another field is another step');
undo.forget();
is(undo.depth(), 0, 'and leaving the screen forgets the lot');

// Never out from under a field: a text box has its own undo and it is the
// one being asked for.
is(undo.typing({ tagName: 'INPUT' }), true, 'a box is typing');
is(undo.typing({ tagName: 'TEXTAREA' }), true, 'so is a note');
is(undo.typing({ isContentEditable: true, tagName: 'DIV' }), true,
   'so is anything editable');
is(undo.typing({ tagName: 'SELECT' }), false, 'a list is not');
// But a box nobody has typed in holds no undo of its own, and standing
// aside for it meant ⌘Z did nothing at all. Clicking a colourway name to
// read it puts the caret in a field and changes nothing — the pen pressed
// a moment earlier is what wants taking back.
is(undo.typing({ tagName: 'INPUT', value: 'CREAM', defaultValue: 'CREAM' }),
   false, 'a field with nothing typed in it is not typing');
is(undo.typing({ tagName: 'INPUT', value: 'CREAMX', defaultValue: 'CREAM' }),
   true, 'and one with something typed in it is');
is(undo.typing({ tagName: 'TEXTAREA', value: '', defaultValue: '' }), false,
   'an empty note is not either');
is(undo.typing({ isContentEditable: true, tagName: 'INPUT', value: 'a',
                 defaultValue: 'a' }), true,
   'anything editable is, whatever its value says');
is(undo.typing({ tagName: 'BUTTON' }), false, 'nor a button');
is(undo.typing(null), false, 'and nothing focused is not typing');

is(undo.isUndoChord({ key: 'z', metaKey: true }), true, '⌘Z');
is(undo.isUndoChord({ key: 'Z', ctrlKey: true }), true,
   'ctrl-Z, for the Windows machines in the office');
is(undo.isUndoChord({ key: 'z', metaKey: true, shiftKey: true }), false,
   '⇧⌘Z is left alone — there is no redo to collide with');
is(undo.isUndoChord({ key: 'z', metaKey: true, altKey: true }), false,
   'and so is ⌥⌘Z');
is(undo.isUndoChord({ key: 'z' }), false, 'a bare z is a letter');
is(undo.isUndoChord({ key: 'y', ctrlKey: true }), false, 'ctrl-Y is not this');
is(undo.isUndoChord(null), false, 'and nothing is nothing');

// One binding for the whole app, not one per screen.
is((appSrc.match(/<UndoKeys \/>/g) || []).length, 1, 'bound once, in App');
is(/window\.addEventListener\('keydown', onKey\)/.test(keysSrc), true,
   'to the window — the pointer is wherever the card was dropped');
is(/if \(typing\(document\.activeElement\)\) return;/.test(keysSrc), true,
   'and it stands back while somebody is in a box');
is(/if \(back \? !depth\(\) : !ahead\(\)\) return;\n\s*e\.preventDefault\(\);/
  .test(keysSrc), true,
   'with nothing of ours to undo or redo the key is handed back to the browser');
is(/useEffect\(\(\) => \{ forget\(\); return forget; \}, \[pathname\]\);/
  .test(keysSrc), true, 'and the stack belongs to the screen that is open');
is(/\$\{back \? 'Undone' : 'Redone'\} — \$\{label\}/.test(keysSrc), true,
   'it says what it took back, or put forward');

// The boards: every write that can name its own opposite records one.
for (const [what, needle] of [
  ['a cell', /record\(`\$\{row\.name\} · \$\{named\}`/],
  ['the running order', /record\(`the move in \$\{collectionName\}`/],
  ['the pen', /record\(`the pen on \$\{colour\}`/],
  ['a colour moved between bands', /record\(`the bands on \$\{style\.name\}`/],
  ['the highlight', /record\(`the highlight on \$\{colour\}`/],
  ['a rename', /record\(`the rename to \$\{to\}`/],
  ['a block reset', /record\(`the reset in \$\{group\.name\}`/],
  ['a legend note', /record\(`the note on \$\{mark\}`/],
]) {
  is(needle.test(mxSrc), true, `the matrix remembers ${what}`);
}
// The undo of a write must not record a step of its own, or ⌘Z sits there
// toggling one cell for ever.
// The bands are rebuilt band by band, which is the shape the card sends
// and the order the server files them in.
is(/\(z\) => \(before\.colorways \|\| \[\]\)\n\s*\.filter\(\(c\) => zoneOf\(before, c\) === z\)\n\s*\.map\(\(color\) => \(\{ color, zone: z \}\)\)/
  .test(mxSrc), true, 'and it puts them back in the same shape the card sends'
  + ' — each colour in the band it came from');
for (const fn of ['save', 'markColour', 'highlightColour', 'renameColour',
                  'arrangeColours']) {
  is(new RegExp(`const ${fn} = async \\([^)]*track = true\\)`).test(mxSrc), true,
     `and ${fn} knows when it is the undo`);
}
is((mxSrc.match(/, false\)\);/g) || []).length >= 4, true,
   'which is what each step passes when it calls back in');
// The page bound ⌘Z itself while the availability sheets were the only
// screen with anything to take back. Two bindings would fight.
is(/addEventListener\('keydown'/.test(mxSrc), false,
   'and the page no longer binds the key itself');
is(/undoable\?\.meta\?\.collection === g\.name/.test(mxSrc), true,
   'the block’s own Undo button reads the same stack');

// The editor: the form, before it is saved.
is(/const update = \(patch, track = true\) => \{/.test(edSrc), true,
   'every change to the form comes through one place');
is(/for \(const k of keys\) was\[k\] = form\[k\];/.test(edSrc), true,
   'which is where what the field said before is taken');
is(/recordOnce\(`form:\$\{keys\.join\(','\)\}`/.test(edSrc), true,
   'tagged by field, so typing is one step');
is(/function hydrate\(f, image = null\) \{\n\s*\/\/[\s\S]{0,400}?forget\(\);/
  .test(edSrc), true,
   'a load or a save is the end of the stack — undoing a saved value would'
   + ' dirty the form again behind a figure somebody may have read');
is(/record\(`the check on \$\{niceField\(field\)\}`/.test(edSrc), true,
   'a checker’s yes can be taken back');
is(/\?\.value \?\? null;/.test(edSrc), true,
   'and "there was no mark" is null, which is what removes one');
is(/record\(\s*on \? 'the photo request'/.test(edSrc), true,
   'so can the reshoot flag');
is(/record\(`the marks on \$\{style\.name\}`/.test(dsSrc), true,
   'and the design sheet’s markers');

// What is NOT undoable, on purpose: one step is one request, and a deleted
// style is not one request away from being back.
for (const [gone, until] of [
  ['const deleteStyle = async', 'const resetOrder = async'],
  ['const deleteColour = async', 'const deleteStyle = async'],
  // A crop is: the photo it was cut from is kept.
  ['const addPhoto = async', 'const cropPhoto = async'],
]) {
  // Sliced to the NEXT function, not to a character count: resetOrder sits
  // under deleteStyle and records a step, and a wide enough window around
  // the one let the other's record() satisfy it.
  is(/record\(/.test(cut(mxSrc, gone, until)), false,
     `${gone.replace('const ', '').replace(' = async', '')} records nothing`
     + ' — it cannot be put back by one call');
}

console.log('\n-- the playground: numbers, and paper --');
const pgSrc = fs.readFileSync('frontend/src/sections/Playground.jsx', 'utf8');

// The board is for working out a running order, so the order has to be
// readable without counting across the row.
is(/\) : cards\.map\(\(c, i\) => \(/.test(pgSrc), true,
   'the cards are drawn with their place in the board');
is(/<div className="pg-no" aria-hidden="true">\{i \+ 1\}<\/div>/.test(pgSrc),
   true, 'which is 1, 2, 3 — the position, not a style number');
is(/Position \$\{i \+ 1\}/.test(pgSrc), true, 'and it is read out as one');
// Above the picture, not on it: that is where the Matrix Master puts its
// own number strip, and it covers nothing of the garment.
is(/<div className="pg-no"[\s\S]{0,120}?<div className="pg-shot">/.test(pgSrc),
   true, 'drawn before the picture, not inside it');
is(/\.pg-no \{\n\s*display: block;[\s\S]{0,160}?text-align: center;/
  .test(cssSrcEarly), true,
   'a strip across the top of the card, the way the sheet numbers its own');

is(/onClick=\{\(\) => window\.print\(\)\}/.test(pgSrc), true,
   'Print prints the board as it stands');
is(/\{cards\.length > 0 && \(\s*<button type="button" className="btn-chip ghost pg-print"/
  .test(pgSrc), true, 'and is offered only when there is a board to print');
is(/<div className="pg-right">/.test(pgSrc), true,
   'it sits with the size chips, at the right of the bar');
is(/\.pg-right \{[^}]*margin-left: auto;/.test(cssSrcEarly), true,
   'which is what holds that group over there');

// The board was a panel on the Matrix screen before it was a page, and a
// scratch pad must not print on somebody else's sheet.
is(/@media print \{ \.pg:not\(\.is-page\) \{ display: none; \} \}/
  .test(cssSrcEarly), true, 'as a panel it still stays off the paper');
is(/\$\{collapsible \? '' : ' is-page'\}/.test(pgSrc), true,
   'and it is the page itself that says which it is');
for (const off of ['pg-head', 'pg-shelf', 'pg-grip', 'pg-off']) {
  is(new RegExp(`\\.band, [^}]*\\.${off}[^}]*display: none !important`)
    .test(cssSrcEarly), true, `the paper leaves out .${off}`);
}
// Nine other rules in this file say this; the pin has to be THIS one,
// or taking it off the number would leave the pin green.
is(/\.pg-no \{\s*\n\s*background: #f1f1f1 !important[\s\S]{0,160}?print-color-adjust: exact/
  .test(cssSrcEarly), true,
   'the numbers print even with backgrounds off — they are the reason the'
   + ' board is on paper at all');

console.log('\n-- the note strip, switchable --');
// Always drawn, blank when there is nothing to say, so the names line up
// across a row — which is exactly why it wants a switch.
is(/^  notes = true,$/m.test(card), true, 'the card takes a notes block');
is(/\{notes && \(\n\s*<div className=\{`sheet-note/.test(card), true,
   'and draws the strip only when it is on');
is(/notes: parsed\?\.notes !== false,/.test(mxSrc), true,
   'the sheet remembers the choice, on by default');
is(/checklist: true, details: true, detailKeys: DEFAULT_ROWS, editing: true, notes: true,/
  .test(mxSrc), true, 'and a browser that cannot remember draws it');
is(/<CheckBox label="Notes" checked=\{blocks\.notes\}/.test(mxSrc), true,
   'the switch is beside the other three');
is(/\n\s*notes=\{blocks\.notes\}/.test(mxSrc), true, 'and reaches the card');
console.log('\n-- who is signed in, and the menu under the name --');
// 9 Dec 2026. The band said "Sign out" and nothing else, which answers how
// to get out and not who you are — the question the moment there are four
// accounts instead of one shared password.
const acctSrc = fs.readFileSync('frontend/src/components/Account.jsx', 'utf8');
const seedPy = fs.readFileSync('backend/scripts/seed_users.py', 'utf8');
const apiAcct = fs.readFileSync('frontend/src/api.js', 'utf8');

is(/<span className="acct-name">\{name\}<\/span>/.test(acctSrc), true,
   'the band says who is signed in');
is(/const name = session\.username \|\| \(guest \? 'Guest' : ''\);/.test(acctSrc),
   true, 'and a guest, who has no account, reads Guest');
is(/title=\{`Signed in as \$\{name\} — \$\{session\.role\}`\}/.test(acctSrc), true,
   'with the role on the hover');
is(/\{name\} · \{session\.role\}/.test(acctSrc), true, 'and in the menu');
// Editor and checker differ by one button on one screen, and which you are
// is the answer to why a field will not take typing.
is(/if \(!session\) return null;/.test(acctSrc), true,
   'nothing is drawn with nobody signed in');

is(/\{!guest && \(\n\s*<button type="button" className="acct-item" role="menuitem"\n\s*onClick=\{\(\) => setChanging\(true\)\}/
  .test(acctSrc), true, 'a guest is not offered a password to change');
is(/onClick=\{signOut\}/.test(acctSrc), true, 'the way out is in the menu');
is(/document\.addEventListener\('mousedown', away\)/.test(acctSrc), true,
   'a click anywhere else closes it');
is(/if \(e\.key === 'Escape'\) setOpen\(false\)/.test(acctSrc), true,
   'and so does Escape — it sits in the band over every screen');

// One way out, in one place. The old button is gone rather than left
// beside the menu that replaced it.
for (const page of ['Home', 'Browse', 'Margins', 'Spec', 'PlaygroundBoard']) {
  const src = fs.readFileSync(`frontend/src/pages/${page}.jsx`, 'utf8');
  // Re-aimed on 10 Dec 2026: Home's is `<BandRight viewSwitch={false} />`.
  is(/<BandRight( viewSwitch=\{false\})? \/>/.test(src), true, `${page} draws the corner`);
  is(src.includes('SignOut'), false, `and no longer has a Sign out of its own`);
}
is(fs.existsSync('frontend/src/components/SignOut.jsx'), false,
   'the button it replaced is gone');

// The corner, not the end of a row. The band wraps — the editor’s is three
// lines at 1100px — and "last in the row" put the chip on whichever line
// the wrap left it, which on the editor was a line of its own.
// :where since 28 Dec 2026: as a plain .band it beat the Matrix bar's own
// `position: sticky`, and the bar scrolled away with the page.
is(/^:where\(\.band\) \{ position: relative; \}/m.test(cssSrcEarly), true,
   'the band is something to be in the corner of');
is(/^\.band \{[^}]*position:/m.test(cssSrcEarly), false,
   'and says so quietly enough that a bar can still be sticky');
is(/\.band \.band-right \{ position: absolute; top: 10px; right: 20px; margin-left: 0; \}/
  .test(cssSrcEarly), true, 'and the corner is in it, at every width');
// Turned round on 10 Dec 2026: 230 became 334 when the view switch joined
// the corner ("put the Swtich Windows View / Tablet View on every page").
is(/\.band \.band-row:first-child \{ padding-right: 370px; \}/.test(cssSrcEarly),
   true, 'with the top row kept clear, so nothing runs under it');
// The bars that are not the band — the print toolbar, Margins, Spec — hold
// it the way a flex row does.
is(/\.band-right \{\n\s*position: relative; display: flex; align-items: center; gap: 10px;\n\s*margin-left: auto; order: 99;/
  .test(cssSrcEarly), true,
   'elsewhere the auto margin takes the free space, and the order keeps a'
   + ' control added after it from pushing the corner inboard');

// ---- changing your own password ----
is(/if \(next !== again\) \{ setError\('Those two do not match'\); return; \}/
  .test(acctSrc), true, 'two new ones, compared before the server is asked');
is(/await api\.changePassword\(current, next\);/.test(acctSrc), true,
   'and the current one goes with them');
is(/changePassword: \(current, next\) =>\n\s*request\('\/api\/auth\/password',/
  .test(apiAcct), true, 'to one route of its own');
is(/setTimeout\(onDone, 1400\)/.test(acctSrc), true,
   'the answer stays on screen for a moment — a form that vanishes the'
   + ' instant it works looks like one that did nothing');
is(/Password changed\. You stay signed in\./.test(acctSrc), true,
   'and says the session survives, because it does');

// The server asks for the current one again: a session is twelve hours long
// and lives in the browser, so a screen somebody walked away from is enough
// to take the account over, and this is the call that would keep it.
is(/if not users\.verify\(current, account\["password_hash"\]\):/.test(loginRoute),
   true, 'the server checks the current password itself');
is(/if who\["role"\] == auth\.GUEST:/.test(loginRoute), true,
   'a guest is refused there too');
is(/account = users\.find\(who\["username"\]\)\n\s*if account is None:/
  .test(loginRoute), true,
   'and so is the shared app password, which has no row behind it — writing'
   + ' one would turn a way in everybody shares into somebody’s own account');
is(/raise HTTPException\(401, "Sign in first"\)/.test(loginRoute), true,
   'no token, no change');

is(/"UPDATE users SET password_hash = %s"\n\s*" WHERE username = %s AND active",/
  .test(usersPy), true, 'the role is not touched — this is not promotion');
is(/ AND active/.test(usersPy), true,
   'and an account that has been turned off cannot be typed back into');
is(/MIN_PASSWORD = 6/.test(usersPy), true, 'a floor on the length');
is(/len\(password or ""\) < MIN_PASSWORD/.test(usersPy), true,
   'checked where the password is set, not only where it is typed');
// The seeder prints the number as well as comparing against it, so the
// pin has to be the COMPARISON — the message alone kept it green.
is(/if len\(password\) < users\.MIN_PASSWORD:/.test(seedPy), true,
   'and the seeder reads the same number, so the two cannot drift');
console.log('\n-- a funnel on every column of the sheet view --');
// 9 Dec 2026. The sheet IS the workbook, and the workbook has an autofilter
// on every heading. The grid's funnel is the one the team already knows, so
// it is the same component and the same rules, pointed at a second table.
const filtBrowse = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');
const filtAttrs = fs.readFileSync('frontend/src/attrs.js', 'utf8');

// The rules themselves, run: a second table reads its cells differently, so
// where the text comes from is an argument now.
const sheetRowsFixture = [
  { style: 'ALEX CREW', coll: 'BEACH', wt: 0.25 },
  { style: 'ALI TOP', coll: 'ESSENTIALS', wt: 0.3 },
  { style: 'AMY V', coll: '', wt: 0.25 },
];
const asDrawn = (r, key) => (key === 'wt' ? `${r[key]}`.replace('.', ',') : (r[key] || ''));
is(passesFilters(sheetRowsFixture[0], { coll: ['BEACH'] }, null, asDrawn), true,
   'a filter can be told how the cell is drawn');
is(passesFilters(sheetRowsFixture[1], { coll: ['BEACH'] }, null, asDrawn), false,
   'and drops the rows that do not say it');
is(passesFilters(sheetRowsFixture[0], { wt: ['0,25'] }, null, asDrawn), true,
   'on the value the eye sees, not the one the row holds');
is(passesFilters(sheetRowsFixture[2], { coll: [''] }, null, asDrawn), true,
   'blank is a real answer, as it is on the grid');
// The grid passes nothing and must be untouched by any of this.
is(/export const passesFilters = \(r, filters, except = null, textOf = cellText\)/
  .test(filtAttrs), true, 'and the grid’s own reading is the default');
is(/export const valuesFor = \(rows, columns, filters, textOf = cellText\)/
  .test(filtAttrs), true, 'both halves take it');
const sheetOffered = valuesFor(sheetRowsFixture, [{ key: 'coll' }], {}, asDrawn);
is(sheetOffered.coll, ['BEACH', 'ESSENTIALS', ''],
   'what a column offers is what its cells say, blanks last');
// On the column where the two readings differ: 0.25 is stored, "0,25" is
// drawn, and a list of the stored ones offers values that are nowhere on
// the screen being filtered.
const wtOffer = valuesFor(sheetRowsFixture, [{ key: 'wt' }], {}, asDrawn).wt;
is(wtOffer.includes('0,25'), true, 'offered as the cell draws it');
is(wtOffer.includes('0.25'), false, 'not as the row stores it');
// Narrowing one column narrows the next, the way a spreadsheet does.
is(valuesFor(sheetRowsFixture, [{ key: 'style' }], { coll: ['BEACH'] }, asDrawn).style,
   ['ALEX CREW'], 'and it is counted over the rows the others allow');

// ---- the sheet's own reading ----
is(/const shown = col\.cell\(r\);\n\s*return shown === '—' \? '' : String\(shown \?\? ''\);/
  .test(filtBrowse), true,
   'the sheet reads a cell through the function that draws it');
// A dash IS the blank on this table: a list offering "—" beside "(Blank)"
// would be two names for one answer.
is(/if \(key === 'style'\) return r\.style \|\| '';/.test(filtBrowse), true,
   'and the style column is readable too — it is the one always drawn');
is(/\{ key: 'style', label: 'Style' \},/.test(filtBrowse), true,
   'so it is offered a funnel like the rest');

is(/const kept = \(rows \|\| \[\]\)\.filter\(\n\s*\(r\) => passesFilters\(r, sheetFilters, null, sheetText\)\);/
  .test(filtBrowse), true, 'the rows are narrowed before they are drawn');
is(/return \[\.\.\.kept\]\.sort\(\(x, y\) => compare\(/.test(filtBrowse), true,
   'and sorted after, on a copy — the fetched order is what the server sent');
is(/\{sheetRows\.map\(\(r, i\) => \{/.test(filtBrowse), true,
   'the body draws the narrowed list');
is(/const first = i === 0 \|\| sheetRows\[i - 1\]\.style_id !== r\.style_id;/
  .test(filtBrowse), true,
   'and the rule above a garment is read off the same list, or a filtered'
   + ' sheet would rule between two rows of one style');

// The count has to say both numbers, or rows look like they have gone.
is(/\$\{sheetRows\.length\} row/.test(filtBrowse), true, 'the count is what is drawn');
is(/sheetRows\.length !== rows\.length\n\s*&& ` of \$\{rows\.length\}`/
  .test(filtBrowse), true, 'with the whole number beside it while a funnel is on');

// Absent, not empty: one spelling of "no filter".
is(/if \(kept === null\) delete next\[key\]; else next\[key\] = kept;/.test(filtBrowse),
   true, 'a cleared funnel leaves no trace behind it');
// A filter on a column nobody can see is a filter nobody can find.
is(/\(\[k\]\) => k === 'style' \|\| next\.includes\(k\)\)\)\);/.test(filtBrowse), true,
   'hiding a column clears its funnel');
is(/s && s\.key !== 'style' && !next\.includes\(s\.key\) \? null : s/.test(filtBrowse),
   true, 'and its sort');

// The panel hangs from a <th> that is white on deep green, and inherited it.
is(/\.colf-panel \{[\s\S]{0,700}?color: var\(--text\);/.test(cssSrcEarly), true,
   'the panel carries its own colour, not the header’s');
is(/<span className="colf-head">\n\s*<span>Style<\/span>/.test(filtBrowse), true,
   'the funnel sits beside the heading, in the same wrapper the grid uses');
console.log('\n-- the sheet downloads itself --');
// 9 Dec 2026. The funnels narrow by what a cell SAYS, so the server cannot
// answer the same question: it would need a second copy of how every column
// draws, wrong the first time one changed.
const { csvField, csvOf } = await import('../src/csv.js');
const expBrowse = fs.readFileSync('frontend/src/pages/Browse.jsx', 'utf8');

is(csvField('BEACH'), 'BEACH', 'a plain field is written plainly');
is(csvField(''), '', 'and so is an empty one');
is(csvField(null), '', 'nothing reads as empty, not as "null"');
is(csvField('BREAKER WHITE, MYKONOS'), '"BREAKER WHITE, MYKONOS"',
   'a comma is what quotes exist for');
is(csvField('36" SLEEVE'), '"36"" SLEEVE"',
   'and a quote inside one is doubled, not escaped with a backslash');
is(csvField('one\nline'), '"one\nline"', 'a line break is quoted too');
is(csvField('0,244 – 0,310'), '"0,244 – 0,310"',
   'the ranges this sheet is full of carry commas, so they are quoted');

is(csvOf(['A', 'B'], [['1', '2']]), 'A,B\r\n1,2\r\n',
   'a file is a header and its rows');
is(csvOf(['A'], []), 'A\r\n', 'a sheet with nothing in it is still a header');
// CRLF, and the last line ends in one: that is what Python's writer does on
// the server, and a file that ends without one is handed back a row short
// by some readers.
is(csvOf(['A'], [['1']]).endsWith('\r\n'), true, 'and every row ends in CRLF');

// It is built from what is on screen: the columns left on, the rows the
// funnels left in, the order they were sorted, the text that is drawn.
is(/const cols = \[\{ key: 'style', label: 'Style' \},\n\s*\.\.\.drawnCols\.map/
  .test(expBrowse), true, 'the columns are the ones still drawn');
is(/sheetRows\.map\(\(r\) => cols\.map\(\(c\) => sheetText\(r, c\.key\)\)\)\)/
  .test(expBrowse), true, 'the rows are the ones still in them');
is(/cols\.map\(\(c\) => c\.label\)/.test(expBrowse), true,
   'headed by what the heading says');
is(/im-\$\{\(applied\.season \|\| 'all'\)\.toLowerCase\(\)\}-sheet-\$\{when\}\.csv/
  .test(expBrowse), true,
   'and the name says which season and that it is the sheet');

// Two questions under one word, and the view says which is being asked.
is(/\{sheet \? \(\n\s*<button type="button" className="btn-chip export"\n\s*onClick=\{exportSheet\}/
  .test(expBrowse), true, 'on the sheet, the button downloads the sheet');
is(/\) : \(\n\s*<a className="btn-chip export"\n\s*href=\{`\/api\/styles\/export\.csv\?/
  .test(expBrowse), true,
   'on the cards it is still the server’s — every column, one row per'
   + ' style, size and colourway');
console.log('\n-- the style card folds out of the way --');
// 9 Dec 2026. Eight sections are typed under this card and the card is most
// of a screen tall. Asked for as "«": fold it to the season and the name.
const foldEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');

is(/const FOLD_KEY = 'im-master:editor-fold';/.test(foldEd), true,
   'the choice is remembered');
is(/window\.localStorage\.getItem\(FOLD_KEY\) === '1'/.test(foldEd), true,
   'in this browser — it is how one person likes to work, not a link to send');
is(/catch \{ return false; \}/.test(foldEd), true,
   'and an editor that cannot read it opens with the card showing');
is(/const \[folded, setFolded\] = useState\(readFold\);/.test(foldEd), true,
   'read once, as the starting state');
is(/const fold = \(shut\) => \{ setFolded\(shut\); writeFold\(shut\); \};/.test(foldEd),
   true, 'and written every time it changes, through one place');

is(/\{folded \? <ChevronsRight size=\{22\} strokeWidth=\{2\.4\} \/>\n\s*: <ChevronsLeft size=\{22\} strokeWidth=\{2\.4\} \/>\}/
  .test(foldEd), true, '« folds it away and » brings it back');
// It was 30x26 with a 16px chevron and read as a smudge: this is the one
// control on the card that is only a picture.
is(/\.style-fold \{[\s\S]{0,420}?width: 40px; height: 34px;/.test(cssSrcEarly), true,
   'drawn big enough to be seen and pressed');
is(/\.style-fold \{[\s\S]{0,600}?background: #fff; color: var\(--text\);/
  .test(cssSrcEarly), true, 'and in the ink the rest of the card is written in');
is(/aria-expanded=\{!folded\}/.test(foldEd), true, 'the button says which it is');
is(/title=\{folded\n\s*\? 'Show the photo, the warehouse and the rest'/.test(foldEd),
   true, 'and what is behind it');

// Folded it is one line: the season and the name, which is all you need to
// know you are on the right garment.
is(/\{folded \? \(\n\s*<p className="style-strip">/.test(foldEd), true,
   'the strip is what folded draws');
is(/<p className="style-strip">\n\s*<span className="style-strip-season">\{form\.season \|\| '—'\}<\/span>/
  .test(foldEd), true, 'folded, it says the season');
is(/<span className="style-strip-name" title=\{form\.name\}>/.test(foldEd), true,
   'and the name, with the whole of it on hover');
// 26 Dec 2026: "when it is collapsed, make this name editable from here".
is(/\{mayEditPanel \? \(\n\s*<textarea ref=\{nameRef\} value=\{form\.name\} rows=\{1\}\n\s*className=\{`input style-strip-input/.test(foldEd), true,
   'which is a box there for whoever may type it on the open card');
is((foldEd.match(/onChange=\{\(e\) => update\(\{\s*name: e\.target\.value(\.replace\([^)]*\))?\.toUpperCase\(\) \}\)\}/g) || []).length, 2,
   'and both boxes write the one name, in capitals');
// And the code the workbook files it under. `sku_code` is the typed one and
// it wins over the six parts: the parts make a code only when content,
// gauge and a style number are all in, and no style in the book has all
// three — so until somebody can type it, the SKU column is empty for
// everybody.
// Six cells, not one box: K58C3W795 is six answers and three of them are
// the season's, so a single field would ask somebody to retype what the
// app already knows.
is((foldEd.match(/className="strip-cell/g) || []).length >= 6, true,
   'the code is drawn as the cells it is made of');
is(/<span className="strip-cell fixed" title="Category — the season's">/.test(foldEd),
   true, 'the category comes from the season');
is(/<span className="strip-cell fixed" title="Season number — the season's">/
  .test(foldEd), true, 'so does the season number');
is(/<span className="strip-cell fixed" title="Style letter — the season's">/
  .test(foldEd), true, 'and the style letter');
// The three that are the style's own, typed by the OPERATOR account since
// 9 Dec 2026 — they are part of the code that identifies the garment, which
// is panel work, and they had been gated on the sections by mistake.
// The card has a gauge Combo of its own, locked. The pin has to be the
// STRIP’s, or breaking this one leaves the other holding it up.
// 10 Dec 2026: the cell carries a state now — yellow while it is empty.
is(/<span className=\{`strip-cell strip-mark is-\$\{gaugeState\}`\}\n\s*title="Gauge code">\n\s*<Combo value=\{form\.gauge_code\} onChange=\{field\('gauge_code'\)\}/
  .test(foldEd), true, 'the gauge is typed here');
is(/<TextInput value=\{form\.style_number\}\n\s*onChange=\{field\('style_number'\)\}/
  .test(foldEd), true, 'and the style number');
// 10 Dec 2026, reversed on request ("content also editable by the
// editor"): content is typed here too, list or no list. It was a read
// chip while `content_codes` had no rows, because save_style wrote NULL
// for a code it did not know. Save learns the code now.
is(/\{mayEditCode \? \(\n\s*<span\n\s*className=\{`strip-cell strip-mark is-\$\{contentState\}`\}\n\s*title="Content code">\n\s*<Combo value=\{form\.content_code\} onChange=\{setContentCode\}/
  .test(foldEd), true,
   'content is typed here, whether or not there is a list to pick from');
is(/No content codes have been loaded yet/.test(foldEd), false,
   'and no cell turns typing away for want of a list');
is(/field\('gauge_code'\)/.test(foldEd) && /field\('style_number'\)/.test(foldEd),
   true, 'written through field, which is update — so ⌘Z and Save see them');
// A code typed by hand beats the parts everywhere else.
is(/\{form\.sku_code && form\.sku_code !== derivedSku && \(/.test(foldEd), true,
   'an overriding code is shown rather than left to contradict the cells');
// Sized to what goes in them: an <input> left alone is twenty characters.
is(/\.strip-cell \{\n\s*display: flex; align-items: center; justify-content: center;\n\s*width: 44px;/
  .test(cssSrcEarly), true, 'one letter wide, not twenty');
is(/\.strip-cell\.wide \{ width: 62px; \}/.test(cssSrcEarly), true,
   'and the style number a little wider, for three digits');
// Not a section: an operator saving a style must not strip it out.
is(gdAuth.includes('"sku_code"'), false,
   'the SKU is not one of the eight sections — it is the style’s own');
is(/\{form\.name \|\| 'New style'\}/.test(foldEd), true,
   'a style with no name yet still says what it is');
// The rest is not rendered rather than hidden with CSS: a photo nobody can
// see is still a photo being fetched.
is(/\) : \(<>\n[\s\S]{0,400}?<div className="style-ident">/.test(foldEd), true,
   'the card itself is not drawn at all while it is folded');

// What folding must NOT do.
is(/section className="card card-pad section-card"/.test(foldEd), true,
   'the section being filled in is untouched');
is(/<section className=\{`card card-pad style-panel\$\{folded \? ' is-shut' : ''\}`\}>/
  .test(foldEd), true, 'only the card knows it is folded');
is(/<div className=\{`editor-layout\$\{folded \? ' is-shut' : ''\}`\}>/.test(foldEd),
   true, 'and the page, which is what gives the room away');

// A 49px strip beside a 480px card would leave the section where it was,
// which is the one thing folding was for.
is(/\.editor-layout\.is-shut \.editor-grid \{ grid-template-columns: 1fr;/
  .test(cssSrcEarly), true, 'folded, the two columns become one');
is(/\.editor-layout\.is-shut \.tiles \{\n\s*display: flex; flex-wrap: wrap;/
  .test(cssSrcEarly), true, 'and the nine tiles become a line');
is(/\.editor-layout\.is-shut \.tile svg \{ width: 20px; height: 20px; \}/
  .test(cssSrcEarly), true, 'drawn small, so the line is one line');
// Above 2300px the editor is three columns and .editor-grid is dissolved,
// so the strip is a grid child of its own: left alone it would be a 49px
// line with 1100px of nothing beside it, which is what folding is against.
is(/\.editor-layout\.is-shut \.style-panel \{ grid-column: 1 \/ -1; \}/
  .test(wideCss), true, 'on a wide screen the strip spans the row');
is(/\.editor-layout\.is-shut \{\n\s*grid-template-columns: minmax\(580px, 0\.5fr\) minmax\(0, 1fr\);/
  .test(wideCss), true, 'and the tiles and the section share what is under it');
is(/\.style-panel \{ position: relative; \}/.test(cssSrcEarly), true,
   'the button has a corner to sit in');
is(/@media print \{ \.style-fold \{ display: none !important; \} \}/.test(cssSrcEarly),
   true, 'and no paper carries it');
console.log('\n-- the code, and the variants it names --');
// 9 Dec 2026. Two screens read the style code now: the editor draws the six
// cells, and the Salesforce list builds a variant code per colour and size
// out of the same six.
const { skuPartsOf, derivedSkuOf, skuOf, variantCode, variantsOf,
        SAMPLE_SIZE, SAMPLE_SUFFIX, sampleCode } = await import('../src/sku.js');
const skuSrc = fs.readFileSync('frontend/src/sku.js', 'utf8');

const SEASONS = [{ code: 'S27', cat_code: 'K', season_number: 57, style_letter: 'W' }];
const wholeStyle = {
  season: 'S27', content_code: 'C', gauge_code: '3', style_number: '795',
  colorways: [{ name: 'CREAM' }, { name: 'NAVY' }],
  sizes: [{ size: 'M/L' }, { size: 'S/M' }],
};

is(skuPartsOf(wholeStyle, SEASONS), ['K', 57, 'C', '3', 'W', '795'],
   'category, season, content, gauge, style letter, style number');
is(derivedSkuOf(wholeStyle, SEASONS), 'K57C3W795', 'joined in that order');
// All six or nothing: concat in Postgres skips a NULL and hands back K58W,
// which reads as a code and is not one. The same rule is in sheet_rows.
is(derivedSkuOf({ ...wholeStyle, content_code: '' }, SEASONS), '',
   'and nothing at all when one part is missing');
is(derivedSkuOf(wholeStyle, []), '', 'a season nobody knows makes no code either');
is(skuOf({ ...wholeStyle, sku_code: 'OLD-CODE' }, SEASONS), 'OLD-CODE',
   'a code typed by hand wins over the parts');
is(skuOf(wholeStyle, SEASONS), 'K57C3W795', 'and the parts answer when it is empty');

is(variantCode('K57C3W795', 'CREAM', 'S/M'), 'K57C3W795-CREAM-S/M',
   'a variant is the style, the colour and the size');
is(variantCode('K57C3W795', '', 'S/M'), 'K57C3W795-S/M',
   'with nothing left dangling where a part is missing');
is(variantCode('', 'cream', 'S/M'), 'CREAM-S/M',
   'and shouted, the way the book writes everything');

// A variant is a colour in a size: two colours graded to two sizes is four
// things to sell, not two.
const vs = variantsOf(wholeStyle, { seasons: SEASONS, sizeOrder: ['S/M', 'M/L'] });
is(vs.length, 4, 'every colour in every size');
is(vs[0].code, 'K57C3W795-CREAM-S/M', 'the first colour in the first size');
is(vs.map((v) => v.rep), [false, false, false, false],
   'and says whether its colour is the rep sample');
const repRun = variantsOf({ ...wholeStyle, colorways: [{ name: 'CREAM', zone: 'sample' }] },
  { seasons: SEASONS, sizeOrder: ['S/M', 'M/L'] });
is(repRun.map((v) => `${v.size}:${v.rep}`), ['S/M:true', 'M/L:true'.replace('true', 'false')],
   'which is the band it sits in AND the size: a sample is the S/M, and the'
   + ' same colour in a bigger size is an ordinary variant');
is(SAMPLE_SIZE, 'S/M', 'one size, named in one place');
is(sampleCode('K57C3W795-CREAM-S/M'), 'K57C3W795-CREAM-S/M-S',
   'and a sample carries -S on the end, after the size');
is(sampleCode(''), '', 'with nothing to add it to, nothing is added');
is(vs.map((v) => v.size).slice(0, 2), ['S/M', 'M/L'],
   'sizes in the sheet’s order, not the order they were ticked');
is(variantsOf({ ...wholeStyle, colorways: [] }, { seasons: SEASONS }).length, 0,
   'no colour, no variants — not one empty one');
is(variantsOf({ ...wholeStyle, sizes: [] }, { seasons: SEASONS }).length, 0,
   'and the same with no size ticked');

console.log('\n-- Salesforce Sync in the editor, the screen before the connection --');
const sfSrc = fs.readFileSync('frontend/src/sections/SalesforceSyncSection.jsx', 'utf8');
const sfEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');

is(/\{ key: 'salesforce', label: 'Salesforce Sync', icon: CloudUpload \},/.test(sfEd),
   true, 'a tenth tile, after the eight that say what the garment is');
is(/salesforce: SalesforceSyncSection,/.test(sfEd), true, 'and it opens this');
// The editor reads the same rule rather than keeping the six parts of its
// own: the cells it draws and the variant codes beside them have to agree
// about what this garment is called.
is(/const derivedSku = derivedSkuOf\(form, meta\?\.seasons \|\| \[\]\);/.test(sfEd),
   true, 'and the editor derives the code through sku.js');
// The screen is built first on purpose, so the team can argue about which
// variants belong in the shop before anything can write to the shop.
is(/<strong>Nothing is sent anywhere yet\.<\/strong>/.test(sfSrc), true,
   'the page says it sends nothing');
is(/disabled\n\s*title="Not connected to Salesforce yet/.test(sfSrc), true,
   'and the button is off, with the reason on it rather than left to be'
   + ' discovered by pressing');
is(/Not sent/.test(sfSrc), true,
   'every row says the same thing, because there is nothing yet to differ');
is(/This style has no code yet/.test(sfSrc), true,
   'a style with no SKU is told why its variants have no names');
is(/const \[left, setLeft\] = useState\(\(\) => new Set\(\)\);/.test(sfSrc), true,
   'everything starts picked — the list exists to be sent, and starting it'
   + ' empty makes the first useful action "tick forty boxes"');

// ---- the same three buttons and the same mark as the board ----
// One style instead of a season, but the same question, so the same
// controls: the editor's section had neither until 9 Dec.
is(/onClick=\{sampleOnly\}/.test(sfSrc), true, 'a Sample button, for the rep run');
is(/setLeft\(new Set\(rows\.filter\(\(r\) => !r\.rep\)\.map\(\(r\) => r\.code\)\)\);/
  .test(sfSrc), true, 'which leaves out everything that is not one');
is(/const \[asSamples, setAsSamples\] = useState\(\(\) => new Set\(\)\);/.test(sfSrc),
   true, 'and the mark has a list of its own, empty until somebody says so');
is(/className=\{`sf-rep\$\{asSample\(r\.code\) \? ' is-on' : ''\}`\}/.test(sfSrc),
   true, 'the mark is the same button the board draws');
is(/onClick=\{\(\) => toggleSample\(r\.code\)\}/.test(sfSrc), true,
   'pressing it moves only the mark');
is(/how === 'rep' \? rows\.filter\(\(r\) => r\.rep\)\.map\(\(r\) => r\.code\) : \[\]/
  .test(sfSrc), true,
   'and Sample lights the rep samples, not every variant it can see');
is(/const all = \(\) => \{ setLeft\(new Set\(\)\); setMarks\('out'\); \};/.test(sfSrc), true,
   'All puts the marks out, as it does on the board');
is(/const none = \(\) => \{ setLeft\(new Set\(rows\.map\(\(r\) => r\.code\)\)\); setMarks\('out'\); \};/
  .test(sfSrc), true, 'and so does None');
is(/-S<\/strong> on the end of its SKU/.test(sfSrc), true,
   'and the note says what the mark will do to the code');
// What is on the screen is what Salesforce would be told, rather than
// something a reader has to add in their head.
is(/\{asSample\(r\.code\) \? sampleCode\(r\.code\) : r\.code\}/.test(sfSrc), true,
   'a marked variant shows the code it would go under');
// Which variants ARE rep samples comes from the colourway's band, carried
// on the variant rather than looked up twice.
is(/rep: colour\.rep && size === SAMPLE_SIZE,/.test(skuSrc), true,
   'a variant carries its band and its size');
is(SAMPLE_SUFFIX, '-S', 'the suffix is one string, not two spellings');
is(/rep: c\.zone === 'sample'/.test(skuSrc), true,
   'read from the colourway, which is where the editor already holds it');
is(/const count = rows\.filter\(\(r\) => picked\(r\.code\)\)\.length;/.test(sfSrc), true,
   'and the count is of what is picked');

console.log('\n-- one picture each, on the front door --');
const homeIcons = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
// Four identical icons in a row of four is a row with no icons at all: the
// eye reads the words instead, which is what the picture was there to save.
is(/'Release Plan': CalendarDays,/.test(homeIcons), true, 'the plan is a calendar');
is(/'Spec & Pola': DraftingCompass,/.test(homeIcons), true,
   'the spec is drawn with a compass');
is(/const Icon = INDEX_ICON\[label\] \|\| TextSearch;/.test(homeIcons), true,
   'and Browse keeps the magnifier, being the one that really is a search');
console.log('\n-- Misc., and the Salesforce list of styles --');
// 9 Dec 2026. The row stopped being only indexes, so it stopped being
// called Indexes. It was Misc. until 29 Dec, and is the IM row since.
const miscHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const miscBoards = fs.readFileSync('frontend/src/boards.js', 'utf8');
const sfPage = fs.readFileSync('frontend/src/pages/SalesforceSync.jsx', 'utf8');
const { sellsOnSy, sellsOn000 } = await import('../src/channel.js');
const sfApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');

is(/\n\s*IM\{resetFor\('indexes'\)\}/.test(miscHome), true,
   'the row is called IM on the front door');
is(/Indexes\{resetFor/.test(miscHome), false, 'and nowhere does it still say Indexes');
// The export and the storage key keep the old name on purpose: renaming
// either throws away the order every person has dragged their cards into.
is(/export const INDEXES = \[/.test(miscBoards), true,
   'the list keeps its name in the code');
is(/resetFor\('indexes'\)/.test(miscHome), true,
   'and so does the key the card order is stored under');

is(/\{ page: '\/salesforce', label: 'Salesforce Sync',/.test(miscBoards), true,
   'Salesforce Sync is a board of its own');
is(/'Salesforce Sync': CloudUpload,/.test(miscHome), true, 'with a picture of its own');
is(/const SalesforceSync = lazyPage\(\(\) => import\('\.\/pages\/SalesforceSync\.jsx'\)\);/
  .test(sfApp), true, 'fetched when it is first opened, like every other page');
is(/<Route path="\/salesforce" element=\{<SalesforceSync \/>\} \/>/.test(sfApp), true,
   'and it has an address');

console.log('\n-- the Salesforce page itself --');
is(/<strong>Nothing is sent anywhere yet\.<\/strong>/.test(sfPage), true,
   'it says it sends nothing');
is(/and what is ticked here is not stored/.test(sfPage), true,
   'and that the ticks are not kept — a choice stored before anybody has'
   + ' agreed what it means is a choice that will be wrong');
is(/className="btn btn-save sf-go" disabled/.test(sfPage), true,
   'the button is off');
is(/title="Not connected to Salesforce yet/.test(sfPage), true, 'with the reason on it');

// Held as the exceptions, so a style that arrives in the season tomorrow is
// in the list without anybody ticking it.
is(/const \[left, setLeft\] = useState\(\(\) => new Set\(\)\);/.test(sfPage), true,
   'what is held is which styles are left OUT');
is(/const going = \(id\) => !left\.has\(id\);/.test(sfPage), true,
   'so everything else is going');
// All and None act on what the search is showing. A button that quietly
// acted on the rest of the season would be the worst kind of tidy.
is(/for \(const r of shown\) next\.delete\(r\.id\);/.test(sfPage), true,
   'All picks what is shown, and leaves the rest alone');
is(/for \(const r of shown\) next\.add\(r\.id\);/.test(sfPage), true,
   'and None drops what is shown, and only that');
is(/const count = shown\.filter\(\(r\) => going\(r\.id\)\)\.length;/.test(sfPage), true,
   'the count is of the rows in front of you');

// The same shape as Browse: one row per style, the season and the colours.
is(/<span className="acc-season">\{s\.season\}<\/span>/.test(sfPage), true,
   'the season pill, as Browse draws it');
is(/<span className="acc-name"\n\s*title=\{`\$\{s\.name\} — double-click to open it`\}/
  .test(sfPage), true, 'the name, which is what the row is about');
// Single click opens the colours, double click opens the style — the same
// pair as a card on the Matrix Master layout, so the hand already knows it.
is(/onDoubleClick=\{\(ev\) => \{\n\s*ev\.stopPropagation\(\);\n\s*navigate\(`\/edit\/\$\{s\.id\}`\);/
  .test(sfPage), true, 'and double-clicking it opens the style');
// The name is still what is written in it. The span carries a title and a
// handler now, so a pin on the opening tag alone would hold an empty one up.
is(/\}\}>\n\s*\{s\.name\}\n\s*<\/span>/.test(sfPage), true,
   'and the span has the name in it');
is(/\(\{colours\.length\} colorway\{colours\.length === 1 \? '' : 's'\}\)/
  .test(sfPage), true, 'and how many colours it has — counted from the list it opens'
  + ' to, so the number and the rows under it cannot disagree');
is(/aria-expanded=\{open\}/.test(sfPage), true,
   'the head says whether it is open');
is(/Not sent/.test(sfPage), true,
   'every row says the same thing rather than nothing, so none of them'
   + ' reads as a row that failed to load');
is(/api\.matrix\(season \? \{ season, include_parked: true \}/.test(sfPage), true,
   'it asks the matrix for the season the app is pointed at — those rows'
   + ' carry the colourways AND the band each one sits in');
is(/include_parked: true/.test(sfPage), true,
   'a style waiting in the tray is still one somebody may want in the shop');
is(/\.sort\(\(x, y\) => \(x\.name \|\| ''\)\.localeCompare\(y\.name \|\| ''\)\)/.test(sfPage),
   true, 'and the list is by name — the running order is right on a sheet'
   + ' and wrong on a list you are hunting a garment in');

// ---- a style opens to its colours ----
is(/const \[openId, setOpenId\] = useState\(null\);/.test(sfPage), true,
   'one style open at a time, like Browse');
is(/onClick=\{\(\) => setOpenId\(open \? null : s\.id\)\}/.test(sfPage), true,
   'the head opens it');
is(/<div className="sf-head">\n\s*<CheckBox label="" checked=\{going\(s\.id\)\}/.test(sfPage),
   true,
   'and the tick is beside the head rather than inside it, so leaving a'
   + ' style out does not also open it');
is(/\{colours\.map\(\(colour\) => \(/.test(sfPage), true,
   'opened, it lists every colour');
// ---- and a colour can be left out on its own ----
is(/const \[leftColours, setLeftColours\] = useState\(\(\) => new Set\(\)\);/.test(sfPage),
   true, 'which colours are left out is held the same way as the styles');
is(/const colourKey = \(id, colour\) => `\$\{id\}\|\$\{colour\}`;/.test(sfPage), true,
   'keyed by the style AND the colour — BREAKER WHITE is on forty garments');
is(/const colourGoing = \(id, colour\) => going\(id\) && !leftColours\.has\(colourKey\(id, colour\)\);/
  .test(sfPage), true,
   'a colour goes only if its style goes: a garment nobody is sending has'
   + ' no colours to send, whatever its own ticks say');
is(/disabled=\{!going\(s\.id\)\}/.test(sfPage), true,
   'so its ticks are off while the style is left out, rather than being'
   + ' controls that change nothing');
is(/'This style is left out, so none of its colours go'/.test(sfPage), true,
   'and they say why');
// Said only when there is something to say.
is(/const coloursOut = shown\.reduce\(/.test(sfPage), true,
   'the colours left out are counted over what is on screen');

// ---- which channel it sells on ----
// A garment going to one channel only is a different decision from one
// going to both, and it is the first thing asked of a style on this list.
is(/<span className={`sf-chan \$\{channelClass\(s\.whs_channel\)\}`}>/.test(sfPage),
   true, 'the style row says its warehouse');
is(/\{s\.whs_channel \|\| 'No warehouse'\}/.test(sfPage), true,
   'and says so in words when nobody has said — empty is not BOTH');
is(/const channelFor = \(s, colour\) => effectiveChannel\(\n\s*\(s\.colorway_channels \|\| \{\}\)\[colour\], s\.whs_channel\);/
  .test(sfPage), true,
   'a colour reads through effectiveChannel, so a colour of a one-channel'
   + ' garment reads right while its own column is still empty');
is(/\{channelFor\(s, colour\) \|\| 'No channel'\}/.test(sfPage), true,
   'and the colour row says it too');
// Red is SY, pink is 000, black is both.
is(/const channelClass = \(channel\) => \(\n\s*channel === 'SY ONLY' \|\| channel === 'SY' \? 'is-sy'/
  .test(sfPage), true, 'SY is one class');
is(/channel === '000 ONLY' \|\| channel === '000' \? 'is-000' : 'is-both'/.test(sfPage),
   true, '000 another, and everything else reads as both');
is(/\.sf-chan\.is-sy \{ color: var\(--chan-sy\); \}/.test(cssSrcEarly), true,
   'and SY is the red the app already uses for it');
is(/\.sf-chan\.is-000 \{ color: #D81BC0; \}/.test(cssSrcEarly), true,
   // --chan-000 is a fill behind black text on the cards; as small bold
   // capitals on white it is about 2:1.
   'while 000 is that pink darkened until it carries itself as text');
is(/\.sf-chan \{\n\s*font-size: 0\.74rem; font-weight: 800;/.test(cssSrcEarly), true,
   'weight as well as colour — a red word among black ones is not a'
   + ' difference everybody can see');

// ---- Sample: the rep run, in one press ----
// A handful of colours, one per garment, going out to be carried and
// shown. Picking them by hand is two hundred clicks, and the band they sit
// in on the Matrix Master card already says which they are.
is(/onClick=\{sampleOnly\}/.test(sfPage), true, 'a button for the sample run');
is(/onClick=\{syOnly\}/.test(sfPage), true, 'one for what sells on SY');
is(/onClick=\{whs000Only\}/.test(sfPage), true, 'and one for what sells on 000');
// Three questions, one piece of work: keep what passes, drop what does
// not, drop the styles left with nothing.
is(/const pickOnly = \(keep, marks = 'out'\) => \{/.test(sfPage), true,
   'and one picker behind all three');
is(/const sampleOnly = \(\) => pickOnly\(\(r, colour\) => isRep\(r, colour\), 'rep'\);/
  .test(sfPage), true, 'the sample run asks which band the colour is in');
is(/const syOnly = \(\) => pickOnly\(\n\s*\(r, colour\) => sellsOnSy\(channelFor\(r, colour\)\) && !stoppedFor\(r, colour\)\);/
  .test(sfPage), true, 'SY-AV asks whether it sells on SY, and whether a pen'
  + ' has stopped it');
is(/const whs000Only = \(\) => pickOnly\(\(r, colour\) => sellsOn000\(channelFor\(r, colour\)\)\);/
  .test(sfPage), true, 'and 000-AV whether it sells on 000');
// A colour on BOTH passes both, and should.
is(sellsOnSy('BOTH') && sellsOn000('BOTH'), true,
   'a colour on BOTH is picked by either button');
is(/if \(keep\(r, colour\)\) next\.delete\(k\); else next\.add\(k\);/
  .test(sfPage), true,
   'it keeps what the question says yes to and leaves every other colour out');
is(/const any = \(r\.colorways \|\| \[\]\)\.some\(\(c\) => keep\(r, c\)\);\n\s*if \(any\) next\.delete\(r\.id\); else next\.add\(r\.id\);/
  .test(sfPage), true,
   'and a style with no colour that passes goes out altogether — a ticked'
   + ' style with every colour struck through is one going nowhere while it'
   + ' looks like it is');
// All has to put the colours back now, or after Sample it hands back the
// styles with most of their colours still struck through.
is(/for \(const colour of \(r\.colorways \|\| \[\]\)\) next\.delete\(colourKey\(r\.id, colour\)\);/
  .test(sfPage), true, 'All means everything of these styles, colours included');
is(/coloursOut > 0\n\s*&& ` · \$\{coloursOut\} colour\$\{coloursOut === 1 \? '' : 's'\} left out`/
  .test(sfPage), true,
   'and named beside the styles, but only when any are');
is(/No colourways yet, so there is nothing of this style to/.test(sfPage), true,
   'and says so when there are none');
// The band above the thin black rule on the Matrix Master card.
is(/\{isRep\(s, colour\) && \(/.test(sfPage), true,
   'a colour in the top band is named as the rep sample');
is(/Rep Sample\n/.test(sfPage), true, 'in the words the BOM already uses');

// ---- and it is a switch of its own ----
// Whether a colour goes at all and whether it goes AS the rep's sample are
// two questions, and the answers come apart: a colour can be sent without
// being the sample, and the sample of a garment nobody is sending this
// season is still the sample.
is(/const \[asSamples, setAsSamples\] = useState\(\(\) => new Set\(\)\);/.test(sfPage),
   true, 'the mark has a list of its own');
// Held the right way round, unlike the ticks: nothing is a sample until
// somebody says so, and the only thing that says so for a whole season at
// once is the Sample button.
is(/const asSample = \(id, colour\) => asSamples\.has\(colourKey\(id, colour\)\);/
  .test(sfPage), true, 'and the list holds what IS a sample, so a page'
  + ' nobody has pressed Sample on has no marks lit');
is(/const toggleSample = \(id, colour\) => setAsSamples\(\(was\) => \{/.test(sfPage),
   true, 'read from it, not from the tick');
is(/const isRep = \(s, colour\) => zoneOf\(s, colour\) === 'sample';/.test(sfPage), true,
   'the card decides which colours ARE rep samples — that is a fact about'
   + ' the garment and is not editable here');
is(/onClick=\{\(\) => toggleSample\(s\.id, colour\)\}/.test(sfPage), true,
   'and pressing the mark moves only the mark');
is(/className=\{`sf-rep\$\{asSample\(s\.id, colour\) \? ' is-on' : ''\}`\}/.test(sfPage),
   true, 'which is what lights it');
is(/aria-pressed=\{asSample\(s\.id, colour\)\}/.test(sfPage), true, 'and says so');
is(/\.sf-rep\.is-on \{\n\s*background: var\(--green-deep\); border-color: var\(--green-deep\); color: #fff;/
  .test(cssSrcEarly), true, 'green with white letters while it is on');
// Sample is the whole run: a run with three of its marks switched off from
// last time is not the run anybody asked for.
// Sliced to the function, so the pin is about SAMPLE rather than about
// any setter anywhere on the page.
// One place moves the marks, for all five buttons.
is(/if \(how === 'rep' && isRep\(r, colour\)\) next\.add\(k\); else next\.delete\(k\);/
  .test(sfPage), true,
   "'rep' lights every rep sample of what is on screen, and anything else"
   + ' puts every mark out');
// Only Sample says "this is the rep run". Leaving a mark lit from a press
// before them would be the page claiming one of the others had said it.
is(/pickOnly\(\(r, colour\) => isRep\(r, colour\), 'rep'\)/.test(sfPage), true,
   'and Sample is the only caller that passes it');
is((sfPage.match(/'rep'\)/g) || []).length, 1, 'the only one, counted');
// And pickOnly passes it on rather than deciding for itself, so SY-AV and
// 000-AV put the marks out through the same line Sample lights them with.
is(/    setMarks\(marks\);/.test(sfPage), true,
   'the picker moves the marks every time it is called');
for (const [fn, until] of [['const all = () => {', 'const none ='],
  ['const none = () => {', 'const sampleOnly ='],
  ['const syOnly =', 'const whs000Only ='],
  ['const whs000Only =', 'const count =']]) {
  const body = cut(sfPage, fn, until);
  // Either it says so itself, or it goes through pickOnly, which does.
  is(/setMarks\('out'\)/.test(body) || /pickOnly\(/.test(body), true,
     `${fn.replace('const ', '').replace(/ =.*/, '')} puts the marks out`);
  is(/'rep'/.test(body), false,
     `and ${fn.replace('const ', '').replace(/ =.*/, '')} never lights one`);
}
// What the mark will MEAN once there is something to send.
is(/-S on the end/.test(sfPage), true, 'the mark says what it will do to the code');
is(/a rep\n            sample goes with <strong>-S<\/strong> on the end of its SKU/
  .test(sfPage), true, 'and so does the note at the top of the page');
is(/import \{ zoneOf \} from '\.\.\/sections\/SheetCard\.jsx';/.test(sfPage), true,
   'read from the one place that decides which band a colour is in');
is(/setRows\(\[\]\); setFailed\(true\)/.test(sfPage), true,
   '"nothing in this season" and "the fetch failed" are different facts');
console.log('\n-- and forward again --');
// 9 Dec 2026. Undo was a one-way door on purpose — an "oops", not a
// history — until the buttons went in the band: a Redo that greys out is
// how a person finds out the way back is two-way.
undo.forget();
const went = [];
undo.record('a step', () => went.push('back'), null, null, () => went.push('forward'));
is(undo.ahead(), 0, 'nothing to redo until something is taken back');
await undo.undoLast();
is(undo.ahead(), 1, 'and then there is');
is(undo.nextUp().label, 'a step', 'the one just taken back');
is(await undo.redoLast(), 'a step', 'redo runs it');
is(went.join(','), 'back,forward', 'the forward half, not the back one again');
is(undo.depth(), 1, 'and it is on the undo stack once more');
is(undo.ahead(), 0, 'with nothing left ahead');

// A step that cannot go forward is not kept: a Redo button that does
// nothing when pressed is worse than one that is off.
undo.forget();
undo.record('one way only', () => {});
await undo.undoLast();
is(undo.ahead(), 0, 'a step with no way forward never reaches the redo list');

// A redo whose request fails is off the list all the same, and back on the
// undo stack: the screen that owns it has already said so, and leaving it
// ahead would make the button retry a call the server refused once.
undo.forget();
undo.record('doomed forward', () => {}, null, null, () => { throw new Error('no'); });
await undo.undoLast();
let threwForward = false;
try { await undo.redoLast(); } catch { threwForward = true; }
is(threwForward, true, 'a failing redo is reported');
is(undo.ahead(), 0, 'and is not left ahead to be pressed again');
is(undo.depth(), 1, 'it is back on the undo stack, where it now belongs');

// Doing something new is the end of the road not taken.
undo.forget();
undo.record('first', () => {}, null, null, () => {});
await undo.undoLast();
is(undo.ahead(), 1, 'something to redo');
undo.record('second', () => {}, null, null, () => {});
is(undo.ahead(), 0, 'and then somebody did something else, so it is gone');

// Typing: the oldest way back, the newest way forward.
undo.forget();
const typed = [];
undo.recordOnce('form:name', 'name', () => typed.push('to A'), null, () => typed.push('to AB'));
undo.recordOnce('form:name', 'name', () => typed.push('to A'), null, () => typed.push('to ABC'));
is(undo.depth(), 1, 'two keystrokes, one step');
await undo.undoLast();
await undo.redoLast();
is(typed.join(','), 'to A,to ABC',
   'back to before the typing, forward to the last letter of it');

is(undo.isRedoChord({ key: 'z', metaKey: true, shiftKey: true }), true, '⇧⌘Z');
is(undo.isRedoChord({ key: 'y', ctrlKey: true }), true,
   'and ctrl-Y, because the two platforms disagree and the team uses both');
is(undo.isRedoChord({ key: 'z', metaKey: true }), false, '⌘Z alone is undo');
is(undo.isUndoChord({ key: 'z', metaKey: true, shiftKey: true }), false,
   'and the two chords cannot both be true at once');
is(undo.isRedoChord({ key: 'y', ctrlKey: true, altKey: true }), false,
   '⌥ is excluded: it is how the other characters on a key are typed');
undo.forget();
is(undo.ahead(), 0, 'and leaving the screen forgets both halves');

// ---- one Save, which decides nothing about the garment ----
// The green Save chip went on 9 Dec to make room for undo and redo in the
// band. save(false) wrote "active" and save(true) wrote "draft", so leaving
// only the draft button would have taken every style somebody saved off
// the Matrix sheets, which filter drafts out.
is(/onClick=\{\(\) => checkedSave\(\)\}/.test(foldEd)
   && /const asDraft = form\.status === 'draft';/.test(foldEd), true,
   'Save keeps the status the style already has');
// The comment above the button explains the two old calls by name, so the
// pin has to be on a CALL rather than on the words.
is(/onClick=\{\(\) => save\(false\)\}/.test(foldEd), false,
   'nothing makes a style active by saving it');
is(/onClick=\{\(\) => save\(true\)\}/.test(foldEd), false,
   'and nothing makes one a draft');
is((foldEd.match(/className="btn btn-save"/g) || []).length, 0,
   'and the band has one save, not two');

// ---- the buttons ----
const brSrc = fs.readFileSync('frontend/src/components/BandRight.jsx', 'utf8');
is(/const \{ steps, undone \} = useSyncExternalStore\(subscribe, snapshot\);/.test(brSrc),
   true, 'the buttons read the stack rather than keeping a count of their own');
is(/disabled=\{!back\}/.test(brSrc) && /disabled=\{!forward\}/.test(brSrc), true,
   'each is off when there is nothing for it to do');
is(/'Nothing to undo on this screen'/.test(brSrc), true,
   'and says so — a keystroke cannot tell you there is nothing to take back');
is(/Undo \$\{back\.label\}  \(⌘Z\)/.test(brSrc), true,
   'the hover names what it would take back, and the chord that does it');
is(/Redo \$\{forward\.label\}  \(⇧⌘Z\)/.test(brSrc), true, 'and the same forward');
is(/onClick=\{\(\) => run\(undoLast, 'Undone'\)\}/.test(brSrc), true,
   'the button runs what the chord runs');
is(/onClick=\{\(\) => run\(redoLast, 'Redone'\)\}/.test(brSrc), true, 'both of them');
is(/\.band-undo-btn:disabled \{ opacity: 0\.3; cursor: default; \}/.test(cssSrcEarly),
   true, 'off, not hidden: a control that comes and goes is one people stop'
   + ' looking for');
// Drawn as the band draws its other buttons: a pill, the height of the
// name beside it. The first try was 32x30 with a 7px radius and read as
// decoration — smaller than everything around it, in a language nothing
// else on the band speaks.
is(/\.band-undo \{\n\s*display: inline-flex; align-items: center;\n\s*border: 1px solid rgba\(255, 255, 255, 0\.2\); border-radius: 999px;/
  .test(cssSrcEarly), true, 'the pair is one pill, bordered like the name');
is(/width: 32px; height: 34px; padding: 0;/.test(cssSrcEarly), true,
   'and each end is a target rather than a glyph');
is(/\.band-undo-btn \+ \.band-undo-btn \{ box-shadow: inset 1px 0 0 rgba\(255, 255, 255, 0\.2\); \}/
  .test(cssSrcEarly), true, 'with one rule between them, so it reads as one'
  + ' control with two ends');

// ---- the empty box that matters ----
// Yellow on the style card means the same thing it means on the eight
// sections: this one is YOUR turn. The sections ask it of a figure
// nobody has checked; here it asks it of a box that is empty while
// something else on screen has made it matter.
//
// Rare on purpose. Counted on the live database 9 Dec 2026: finishing
// is empty on 1,675 styles of 1,675, the gauge on 1,674 and the style
// number on 1,674. Paint those and every card is yellow in four places
// at once, which is the same as no colour at all.
console.log('\n-- the empty box that matters --');
const waUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
const waField = cut(waUi, 'export function Field(', 'export function TextInput(');
is(/wanted = false,/.test(waField), true,
   'a field is not asking unless it is told to');
is(/\$\{wanted \? ' is-wanted' : ''\}/.test(waField), true,
   'and says so in one class the stylesheet owns');
// The string is the reason, which is the whole point of passing one:
// a yellow box with no explanation is a complaint, not a question.
is(/title=\{typeof wanted === 'string' \? wanted : undefined\}/.test(waField), true,
   'a string is the hover that says why this one is asking');
// Minimum text: the reason lives in the title, never in a line under
// the label. Checked across the whole wrapper, not just the slice.
is(/wanted[\s\S]{0,80}?<span className="hint">/.test(waField), false,
   'and never as a second line under the label');

// -- the colour, and where it sits --
// On the input, not on the field: a tint behind a black label colours
// the question instead of the answer and reads as an error.
is(/\.field\.is-wanted > \.input,\n\.field\.is-wanted \.combo \.input,\n\.field\.is-wanted > \.price-input > \.input,\n\.input\.is-wanted \{\n\s*background: #FFFF00; border-color: #E0C200;\n\}/
  .test(cssSrcEarly), true, 'the yellow is inside the box, not behind the label');
is(/\.field\.is-wanted > \.input:disabled,\n\.field\.is-wanted > \.price-input > \.input:disabled,\n\.input\.is-wanted:disabled \{ background: var\(--inset\); \}/
  .test(cssSrcEarly), true,
  'a box you cannot type in is not asking, so it keeps the grey');
// Direct child. `.field .input` would reach into a nested field — the
// warehouse row holds a whole block of them — and paint boxes that were
// never asked.
is(/\.field\.is-wanted \.input,/.test(cut(cssSrcEarly,
     '/* ---- a box that is empty and matters ----', '.chan-readout.is-wanted')),
   false, 'and it reaches the field’s own box, not every box inside it');
// Three callers, one colour. Each keeps its own selector because each
// marks a different thing; the declaration under them is written once.
is(/\.field\.marked\.is-wanted \.input,/.test(cssSrcEarly), true,
   'the sections keep their own selector for the same yellow');
is(/\.input\.is-wanted \{/.test(cssSrcEarly), true,
   'and a box with no field round it has one too');

// -- 1. a style on SY with no SY collection --
// 878 of the 878 styles that sell on SY had none on 9 Dec 2026, so this
// is the backlog the colour is FOR: the question is answerable, and the
// person looking at the card is the one who can answer it.
const waEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
is(/<Field label="Collection-SY"\n\s*wanted=\{sellsSy && !form\.collection_sy/.test(waEd),
   true, 'Collection-SY asks when the style sells on SY and has none');
// The channel half is what keeps it rare. Without it the 797 styles
// that never go near the store are all asked a question about a shop
// page they do not have — and the box they would be asked in is the
// disabled one.
is(/wanted=\{!form\.collection_sy/.test(waEd), false,
   'and not on a style that is not sold there at all');

// -- 2. a second name ticked with nothing under it --
// This one is not a backlog: the tick is what asks the question, and
// the person who ticked it is standing there. Untick and it goes.
is(/<Field label="Style-SY"\n\s*wanted=\{!form\.style_name_sy/.test(waEd), true,
   'Style-SY asks as soon as the box that opens it is ticked');
is(/or untick it/.test(waEd), true,
   'and the reason names the way out as well as the way through');
// Inside the `syNameOpen &&` guard, so there is no field to paint until
// somebody has asked for one.
is(/\{syNameOpen && \(\n\s*<Field label="Style-SY"\n\s*wanted=/.test(waEd), true,
   'with no yellow at all until the tick opens it');

// -- 3. nobody has said where the garment sells --
// Not a Field: a readout with no box to type in, so the colour goes on
// the word. It marks nothing in the book today — sell_sy and sell_000 are
// NOT NULL DEFAULT true, so every one of the 1,675 reads as at least one
// channel — it fires when somebody unticks both and turns the garment off
// everywhere. Same yellow, same sentence.
is(/className=\{`chan-readout\$\{\n\s*!form\.sell_sy && !form\.sell_000 \? ' is-wanted' : ''\}`\}/
  .test(waEd), true, 'the warehouse sum asks when neither box is ticked');
is(/\.chan-readout\.is-wanted \{\n\s*background: #FFFF00; border-color: #E0C200; color: var\(--text\);/
  .test(cssSrcEarly), true, 'and carries the colour on the word itself');
// It is a derived readout, so the yellow has to be able to leave: tick
// either box and the sum is no longer blank.
is(/\{channelOf\(form\.sell_sy, form\.sell_000\) \|\| 'Not set'\}/.test(waEd), true,
   'and stops asking the moment either box is ticked');
is(/Nobody has said where this garment sells/.test(waEd), true,
   'with its own reason on hover, like the fields');

// -- what is deliberately NOT painted --
// Every one of these is empty on substantially every style. The colour
// is a question to the person on this card; asked of a column nobody
// has ever filled it is a report about the import, and a card yellow in
// four places teaches people to ignore yellow.
// The SKU strip's style number carries no yellow: it is empty on 1,674
// styles, and a card yellow in four places teaches people to ignore
// yellow.
//
// The GAUGE carried none either, for the same reason, until 10 Dec 2026 —
// reversed on request: "also highlight yellow this when empty … so Gauce
// and Content in SKU". It is entered and never confirmed, so it has two
// colours where content has three: yellow while it is empty and the
// reader's to type, plain once it is in.
//
// The CONTENT cell is the exception, and it is a different yellow. Since
// 9 Dec 2026 it is entered by the data entry account and confirmed by the
// checking one, so it carries the SECTIONS' four states (session.js,
// cellState) rather than the "empty and matters" one — the same colour
// saying the same thing, decided by whose turn it is rather than by
// whether the box is blank.
const waStrip = cut(waEd, 'title="Style letter — the season\'s">',
                    '<span className="sku-cap">Content</span>');
is(waStrip.length > 300, true, 'the strip slice is the strip');
is(/is-wanted|wanted=|gaugeState/.test(waStrip), false,
   'the style number asks for nothing: empty on 1,674 styles, and only'
   + ' the checking account can answer for it');
is(/mayEditStyleNo \? \(/.test(waStrip), true,
   'and the slice is the one with the style number in it');
is(/className=\{`strip-cell strip-mark is-\$\{contentState\}`\}/.test(waEd), true,
   'the content cell carries the sections\u2019 four states instead');
// 10 Dec 2026: it asked nobody while the codes were not loaded, because a
// yellow box wanting something Save would drop was the worst of the four.
// Save keeps the code now, so the cell asks.
is(/const contentState = cellState\(session, \{/.test(waEd), true,
   'and asks whether or not there is a list to pick from');
is(/const gaugeState = !gaugeBlank \? 'entered' : \(mayEditCode \? 'wanted' : 'empty'\);/
  .test(waEd), true, 'the gauge asks while it is empty, of whoever can type it');
// Finishing is a select on the warehouse row, not a Field, so it could
// only be painted by hand. 1,675 of 1,675 are unset.
const waFin = cut(waEd, '<label className="chan-finish">', '<PastSeasons');
is(/<span className="chan-finish-word">Finishing<\/span>/.test(waFin), true,
   'the finishing slice is the finishing control');
is(/is-wanted/.test(waFin), false,
   'and finishing is not asked either — unset on every style in the book');
// The count is the guard. Three questions on this card, chosen one at a
// time; a fourth added without one of these blocks trips this line.
is((waEd.match(/wanted=\{/g) || []).length, 2,
   'two fields ask, and both are pinned above');
// Three since 10 Dec 2026, and still one on the card: the other two are
// the section buttons, which carry the sections' yellow and ask nothing
// of the card.
is((waEd.match(/' is-wanted'/g) || []).length, 3,
   'and one readout, which is the third and last');
is((waEd.match(/wanted\.includes\(key\) \? ' is-wanted' : ''/g) || []).length, 2,
   'the other two being the tiles and the dock');


// ---- the pen shuts the colour's own SY box ----
// Asked for on 9 Dec: blue means discontinued for SY and red means held
// for SY, so the colour's Warehouse pair in the editor cannot go on
// offering SY. The sheet had behaved that way since 5 Dec — SY-AV drops
// the colour on the mark — and the editor still drew the tick, which is
// the editor contradicting the sheet about the same garment.
console.log('\n-- the pen shuts the SY box --');
const pnSys = fs.readFileSync('frontend/src/systop.js', 'utf8');
const pnBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
const pnEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const pnRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const pnSf = fs.readFileSync('frontend/src/pages/SalesforceSync.jsx', 'utf8');

// One reading, asked by four screens. Run, not read: it is a pure
// function and the mark arrives in three shapes.
const { stoppedForSy } = await import('../src/systop.js');
is(stoppedForSy('blue'), true, 'blue stops a colour for SY');
is(stoppedForSy('red'), true, 'and so does red');
is(stoppedForSy('purple'), false, 'year round does not');
// Every unmarked colourway in the book is one of these, and a rule that
// swallowed them would empty the SY box on all 3,582.
is(stoppedForSy(''), false, 'an unmarked colour is not stopped');
is(stoppedForSy(null), false, 'nor is one whose mark is null');
is(stoppedForSy(undefined), false, 'nor one with no mark at all');
// Derived from the one list, not a second copy of "blue, red".
is(/SY_STOPPED_PENS\.includes\(mark \|\| ''\)/.test(pnSys), true,
   'and it reads the one list rather than naming the two pens again');

// -- the pen has to reach the editor at all --
// It is the Matrix card's column; the editor had never been sent it.
is(/cw\.mark,/.test(pnRepo), true, 'the style load sends the pen');
is(/mark: cw\.mark \?\? '',/.test(pnEd), true, 'and the form keeps it');
// Read-only, like the band beside it: write_style puts the STORED mark
// back whatever the payload carries, so a save from this screen cannot
// repaint a colour.
is(/SET mark = %s[\s\S]{0,400}?\(prior\["mark"\]/.test(pnRepo), true,
   'and a save writes back the stored one, never the form’s');

// -- the box --
is(/const stopped = stoppedForSy\(cw\.mark\) \? cw\.mark : '';/.test(pnBom), true,
   'the colourway row asks once which pen it carries');
is(/const penShut = key === 'sy' && !!stopped;/.test(pnBom), true,
   'and only the SY box hears the answer');
// The whole point of two boxes: a colour held for SY still sells on 000.
is(/penShut = key === '000'/.test(pnBom), false,
   'a colour stopped for SY still sells on 000');
is(/checked=\{on && !penShut\}/.test(pnBom), true, 'the tick comes off');
// `|| yarnsShut` since 10 Dec 2026: a fourth reason, for the account that
// names the colours and does not fill the rest of the section in.
is(/disabled=\{!allowed \|\| settled \|\| penShut \|\| yarnsShut\}/.test(pnBom), true,
   'and the box refuses the click as well as looking like it would');
// DRAWN off, never written off. `sell` is still the stored channel and is
// what both onChange handlers do their arithmetic on, so releasing the
// hold brings the colour back exactly as it was — and so that the editor
// reads the mark the way the server does, which drops the colour on the
// MARK and leaves whs_channel alone.
is(/whs_channel: key === 'sy'\n\s*\? channelOf\(v, sell\.whs\) : channelOf\(sell\.sy, v\)/
  .test(pnBom), true, 'what is saved is the stored channel, not the drawn one');
// cut() looks for the end marker from the TOP of the file, so it has to
// be a string that appears nowhere above the slice — '</div>' appears
// dozens of times before this one, and even `bom-label` heads the
// colourway list up at the top, so both would have sliced backwards.
is(/stopped[\s\S]{0,200}?whs_channel:/.test(
     cut(pnBom, 'const penShut', '<div className="bom-row bom-head"')),
   false, 'nothing the pen says is written into the colour’s column');
// Said in words too. A box that is off and will not be clicked, with
// nothing saying why, is a bug report waiting to be filed.
// Anchored to the span's own closing tag. `SY_STOPPED_LABEL[stopped]` is
// in the shut box's title as well, so the bare name was green with the
// visible words replaced by "SY" — the mutant that bites is the one that
// takes the WORDS off the row, and the hover is not the row.
is(/\{SY_STOPPED_LABEL\[stopped\]\}\n\s*<\/span>/.test(pnBom), true,
   'the row says which pen it is, in words');
is(/\$\{SY_STOPPED_LABEL\[stopped\]\} on the Matrix card,/.test(pnBom), true,
   'and the shut box says it again where the hand is');
is(/cw-pen is-\$\{stopped\}/.test(pnBom), true,
   'drawn in the pen’s own colour');
// The guard, and not just the span: a class name pinned on its own is
// still there when the thing that draws it is switched off.
is(/\{stopped && \(\n\s*<span className=\{`cw-pen/.test(pnBom), true,
   'and on a marked colour only');
// Inside the Warehouse group, not out on the head row with Rep Sample.
// Out there it took the room the boxes stand in and wrapped them onto a
// line of their own, on the one kind of row that most wants reading whole.
is(/<div className="cw-chan">\n[\s\S]{0,900}?cw-pen is-\$\{stopped\}[\s\S]{0,600}?<span className="cw-chan-label">/
  .test(pnBom), true, 'beside the boxes it explains, not above them');
is(/\.cw-pen\.is-blue \{ color: var\(--pen-blue\); \}/.test(cssSrcEarly), true,
   'blue for discontinued');
is(/\.cw-pen\.is-red  \{ color: var\(--pen-red\); \}/.test(cssSrcEarly), true,
   'red for held');
// Not `.cw-rep`'s 0.6: this one says a colour is not being sold, which is
// the opposite of a footnote.
is(/\.cw-pen \{\n\s*font-size: 0\.74rem; font-weight: 700; letter-spacing: 0\.02em;/
  .test(cssSrcEarly), true, 'sized like the band note, and heavier');
// Rep Sample is faded on purpose — a note about the colour. This one says
// the colour is not being sold, which is not a footnote.
is(/\.cw-pen \{[^}]*opacity:/.test(cssSrcEarly), false,
   'and not faded the way that one is');
is(/\.cw-rep \{[\s\S]{0,200}?opacity: 0\.6;/.test(cssSrcEarly), true,
   'which is what makes the difference legible');

// -- and the list that feeds Salesforce --
// The button is named after the sheet. A colour the sheet drops must not
// be picked by it, or Salesforce is sent a variant that is not available.
is(/!stoppedFor\(r, colour\)/.test(pnSf), true,
   'SY-AV on the Salesforce list leaves a stopped colour out');
is(/const stoppedFor = \(s, colour\) => stoppedForSy\(\(s\.colorway_marks \|\| \{\}\)\[colour\]\);/
  .test(pnSf), true, 'reading the same mark off the Matrix row');
// 000-AV is untouched: a colour stopped for SY still goes to wholesale.
is(/const whs000Only = \(\) => pickOnly\(\(r, colour\) => sellsOn000\(channelFor\(r, colour\)\)\);/
  .test(pnSf), true, '000-AV is untouched by it');
// The row still says SY ONLY or BOTH, because that IS its channel. The
// hover is what says the pen has taken it off the sheet.
is(/on the Matrix card, so SY-AV leaves it out/.test(pnSf), true,
   'and the channel on the row says on hover why it is not going');


// ---- four rows on the front door ----
// Asked for on 9 Dec: Colour becomes Design and takes Spec & Pola with
// it. Asked for on 29 Dec: the rest is one row, IM, Parameter, Salesforce,
// Release Plan and Master Data, and Planning is gone.
console.log('\n-- Design, and the IM row --');
const rwHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const rwBoards = fs.readFileSync('frontend/src/boards.js', 'utf8');

is(/\n\s*Design\{resetFor\('design'\)\}/.test(rwHome), true,
   'the first row is called Design');
is(/Colour\{resetFor/.test(rwHome), false, 'and nowhere does it still say Colour');
is(/Planning|planning|Misc\.\{/.test(rwHome.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), false,
   'and there is no row called Planning or Misc.');

// -- who is in which row --
is(/export const DESIGN = \[/.test(rwBoards), true, 'Design is a list of its own');
is(/export const COLOUR = \[/.test(rwBoards), false, 'the old name is gone');
const rwDesign = cut(rwBoards, 'export const DESIGN = [', 'export const boardHit');
is(/label: 'Color Board'/.test(rwDesign), true, 'the colour board is in Design');
is(/label: 'Spec & Pola'/.test(rwDesign), true, 'and Spec & Pola moved in beside it');
// Moved, not copied. A board in two rows is a board whose order is kept
// in two places, and the one you dragged is not the one that moves.
const rwMisc = cut(rwBoards, 'export const INDEXES = [', 'export const COLOR_BOARD');
is(/Spec & Pola/.test(rwMisc), false, 'and it is not left behind in the other row');
is(INDEX_BOARDS.map((b) => b.label), ['IM', 'Parameter', 'Salesforce Sync', 'Release Plan', 'Master Data'],
   'the IM row, in the order the team gave');

// -- the storage keys --
// `indexes` keeps its old name because people have dragged four cards
// into an order under it. `colour` does not: that row held ONE card, so
// there was no order to throw away, and a row called Design whose code
// says colour is a trap for whoever reads it next.
is(/order\.design/.test(rwHome), true, 'Design remembers its own order');
is(/order\.colour/.test(rwHome), false, 'the old key is not still being read');
is(/order\.indexes/.test(rwHome), true, 'while the IM row keeps the key it had');
is(/const shown = \{ matrices, design, photos, indexes \};/.test(rwHome),
   true, 'and a drag can only land in the row it started in');

// -- the icons came with the cards --
// Spec & Pola is drawn with a compass and Release Plan with a calendar.
// They are keyed by label in one map, so moving a card between rows must
// not cost it its picture — both rows draw through the same IndexIcon.
is(/'Spec & Pola': DraftingCompass,/.test(rwHome), true,
   'Spec & Pola keeps its compass');
is(/'Release Plan': CalendarDays,/.test(rwHome), true,
   'and Release Plan its calendar');
// Four: the design row (twice since 23 Dec 2026, once for its own boards
// and once for Time Test, which leaves PDM), HD Automations and the IM row.
// One map, reached from each, so moving a card between rows cannot cost
// it its picture.
is((rwHome.match(/<IndexIcon label=\{label\} \/>/g) || []).length, 4,
   'drawn by the one icon map from every row that uses it');


// ---- the yellow reached the whole editor ----
// Asked for on 9 Dec, twice: "apply the logic to all case". It had gone
// on three fields of the style card, which is not what was asked, and the
// Index Matrix — eight measurement boxes, empty on every style in the
// book — was still white.
//
// Measured on the live database the same day, and it is why this is a
// backlog rather than a rash: style_measurements holds 0 rows for 1,675
// styles; pcs_per_box 0 of 834 size rows; hs_code, duty_category,
// hang_tag, every box figure and every price 0 of 1,675; the packing
// fields 10 of 1,675.
console.log('\n-- yellow, everywhere it is wanted --');
const yUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
const yMeas = fs.readFileSync('frontend/src/sections/MeasurementsSection.jsx', 'utf8');
const yPack = fs.readFileSync('frontend/src/sections/PackagingSection.jsx', 'utf8');
const yShip = fs.readFileSync('frontend/src/sections/ShippingSection.jsx', 'utf8');
const yPrice = fs.readFileSync('frontend/src/sections/PricingSection.jsx', 'utf8');
const yBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');

// -- one question, asked once --
// Pure, so it is imported and RUN. Six sections ask it of a different
// key, and six copies of "what is empty" is six chances to disagree.
// Node cannot import a .jsx file, so the ONE LINE is sliced out of the
// real one and run. Not a copy typed here: a hand-written twin is a pin
// that passes while the app does something else.
const askSrc = cut(yUi, 'export const ask = (value, why)', 'export function Field(');
const { ask } = await import(
  'data:text/javascript,' + encodeURIComponent(askSrc));
is(ask('', 'why'), 'why', 'an empty box hands back the reason, not true');
is(ask(null, 'why'), 'why', 'and so does one the form has never set');
is(ask(undefined, 'why'), 'why', 'or one the row does not carry at all');
// 0 is an ANSWER. A carton 0 cm deep is wrong, but it is not unanswered,
// and painting it yellow would be the app arguing with the typist.
is(ask(0, 'why'), false, 'but 0 is an answer, not a blank');
is(ask('N', 'why'), false, 'and so is a word');
// false, not the reason and not undefined: Field only paints on a truthy
// `wanted`, and a filled box has to hand back something that is not.
is(ask('ANSWERED', 'why'), false, 'a filled box is never asking');
is(/export const ask = \(value, why\) => \(value === '' \|\| value == null \? why : false\);/
  .test(yUi), true, 'written once, beside the Field it feeds');

// -- a box with no field round it --
// Packaging measures a garment in a table and a <td> is not a
// field, so NumberInput carries the class itself.
is(/export function NumberInput\(\{ value, onChange, decimals, wanted = false,\n\s*className = '', \.\.\.rest \}\) \{/
  .test(yUi), true, 'a bare box can be asked for too');
is(/className=\{`input\$\{wanted \? ' is-wanted' : ''\}\$\{className \? ` \$\{className\}` : ''\}`\}/
  .test(yUi), true, 'and says so in the one class the stylesheet owns');
// After {...rest}, so a caller cannot knock `input` off by passing a
// className — which is exactly what the old hard-coded one did.
is(yUi.indexOf('{...rest}\n      className={`input${wanted')
   > yUi.indexOf('export function NumberInput'), true,
   'the class is merged, never replaced');
is(/title=\{typeof wanted === 'string' \? wanted : undefined\}\n\s*\{\.\.\.rest\}/
  .test(yUi), true, 'with the reason on hover, and an explicit title still wins');

// -- the Index Matrix --
// Every measurement box, on every style: the import carried none at all.
is(/wanted=\{ask\(r\.values\[s\],\n\s*`\$\{r\.pom\} at \$\{s\}/.test(yPack), true,
   'every measurement cell asks, and names itself');
is(/wanted=\{ask\(form\.gauge,/.test(yMeas), true, 'the gauge asks');
// The knit method asked until 14 Dec 2026. It is MACHINE KNIT on every
// style now (see "construction and tension are fixed", at the end).
is(/ask\(form\.construction,/.test(yMeas), false, 'the knit method does not ask: it is not typed');
is(/wanted=\{ask\(form\.matrix_construction,/.test(yMeas), true,
   'the stitch pattern the Matrix prints asks');
is(/wanted=\{ask\(smWeight,/.test(yPack), true,
   'and the weight every other size is graded from');
// Both moved to Packaging on 25 Dec 2026: "too many information in Index Matrix".
is(/weight_kg|value_cm|POMS|update\(\{ (sizes|measurements)/.test(yMeas), false,
   'and the Index Matrix has neither the dimensions nor the weight any more');
is(/wanted=\{ask\(form\.ply,/.test(yMeas), true, 'ply asks');
is(/wanted=\{ask\(form\.yarn_type,/.test(yMeas), true, 'and the yarn');
// The eight attributes are a loop, so the reason rides in the list beside
// the key — a loop with one reason for eight fields says nothing.
is(/\{ATTRIBUTES\.map\(\(\[key, label, why\]\) => \(key === 'similar_style_past' \? \([\s\S]*?\) : \(\n\s*<Field key=\{key\} label=\{label\} wanted=\{ask\(form\[key\], why\)\}\n/
  .test(yMeas), true, 'and each of the eight attributes asks in its own words');
const yAttrs = cut(yMeas, 'const ATTRIBUTES = [', '/**');
is((yAttrs.match(/^  \['/gm) || []).length, 7, 'there are seven of them, without Printed since 29 Dec 2026 and Sleeve length since the 31st');
// Three items each, not two: a row that lost its reason would pass the
// loop pin above and paint a yellow box that will not say why.
for (const key of ['based_body', 'bottom_type', 'bottom_rib',
                   'similar_style_past', 'distressed', 'sleeve_category',
                   'length_category']) {
  is(new RegExp(`\\['${key}', '[^']+',\\n?\\s*'`).test(yAttrs), true,
     `${key} carries a reason as well as a label`);
}

// -- shipping --
// Asked four things until 25 Dec 2026. They are set automatically now (see
// "duty category and HS code follow the content", at the end), so the whole
// section asks for nothing.
is(/wanted=/.test(yShip), false, 'shipping asks for nothing: only the note is typed there');
// The hang tag asked until 14 Dec 2026. It follows the season now and is
// never empty, so there is nothing to ask for (see "the hang tag follows
// the season", at the end).
is(/ask\(form\.hang_tag/.test(yShip), false, 'the hang tag does not ask: it is not typed');
// NOT the note. An empty note means nobody had anything to say, which is
// not a gap — and a note is the one field with no reader waiting on it.
is(/wanted=\{ask\(form\.notes,/.test(yShip), false,
   'but an empty note is not a gap, so it is not asked');

// -- packaging --
// The packing and the box asked until 14 Dec 2026. They are set
// automatically now (see "construction, tension and the packing are fixed",
// at the end). The dimensions and the weight joined the pieces per box on
// 25 Dec 2026.
is((yPack.match(/wanted=\{/g) || []).length, 3, 'packaging asks for three things');
is(/wanted=\{ask\(x\.pcs_per_box,/.test(yPack), true,
   'pieces per box asks, per size — a label is not a field either');

// -- pricing --
// Asked only where the style sells. A price for a channel the garment
// does not go to is not missing, and the box is shut anyway.
is(/wanted=\{sellsWholesale && ask\(form\.wholesale_price,/.test(yPrice), true,
   'the wholesale price asks only of a style that sells on 000');
is(/wanted=\{sellsSy && ask\(form\.retail_price,/.test(yPrice), true,
   'and the retail price only of one that sells on SY');
is(/wanted=\{ask\(form\.wholesale_price,/.test(yPrice), false,
   'never of a style that does not go there at all');
is(/wanted=\{ask\(form\.sample_price,/.test(yPrice), true,
   'the sample price asks of every style, because every style can be sampled');
// NOT the sale price: a garment with none is one that is not on sale.
is(/wanted=\{[^}]*form\.sy_sale_price/.test(yPrice), false,
   'but no sale price means not on sale, which is an answer');

// -- the BOM --
is(/wanted=\{ask\(cw\.name, 'Every screen matches this colour by its'/.test(yBom), true,
   'a colour with no name asks: nothing can find it');
is(/wanted=\{ask\(cw\.sub_reason, 'This colour was substituted, and'/.test(yBom), true,
   'and a substituted colour asks why it was');

// -- all of it reads the one helper --
// Pricing was missing from this list once, and the section crashed on
// open with "ask is not defined" — a build does not catch an undefined
// global, and nothing else on the page reads it. Every section that uses
// `ask` is named here, which is what makes the loop worth having.
for (const [file, src] of [['Index Matrix', yMeas], ['Packaging', yPack],
                           ['BOM', yBom],
                           ['Pricing', yPrice]]) {
  is(/import \{ ask, /.test(src), true, `${file} reads the one ask`);
  is(/const ask = \(/.test(src), false, 'and does not keep a copy of it');
  // The other half of the same bug: a section that CALLS ask without
  // importing it builds clean and dies on open.
  is(!/\bask\(/.test(src) || /import \{ ask, /.test(src), true,
     `${file} cannot call ask without importing it`);
}


// ---- the style panel is the operator's ----
// Asked for on 9 Dec: "this part can only be edited by the operator. block
// an edit for editor and checker." The split was half-built — the SECTIONS
// were taken off an operator, and nothing was taken off anybody else, so
// an editor could rename a style, move its season, retick its warehouse
// and delete it outright. The panel is what the garment IS; the sections
// are the figures about it.
console.log('\n-- the panel is the operator’s --');
const ppAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const ppSess = fs.readFileSync('frontend/src/session.js', 'utf8');
const ppEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const ppStyles = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const ppUp = fs.readFileSync('backend/app/routers/uploads.py', 'utf8');
const ppMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');

// -- who --
is(/^PANEL_WRITERS = \(OPERATOR, SUPERADMIN\)$/m.test(ppAuth), true,
   'the server says the panel is the operator’s — and the superadmin’s, who is every job');
is(/export const PANEL_WRITERS = \['operator', 'superadmin'\];/.test(ppSess), true,
   'and the screen reads the same list');
is(/export const canEditPanel = \(session\) => PANEL_WRITERS\.includes\(session\?\.role\);/
  .test(ppSess), true, 'through one question, like the sections');
// The two lists are mirrors. Anything in both is a role that can write
// everything — which since 12 Dec 2026 is exactly one, on purpose, and
// no other — and anything in neither cannot save at all.
is(/^SECTION_WRITERS = \(EDITOR, CHECKER, SUPERADMIN\)$/m.test(ppAuth), true,
   'the sections stay the editor’s and the checker’s');
is(pyRoles('PANEL_WRITERS').filter((r) => pyRoles('SECTION_WRITERS').includes(r)),
   ['superadmin'], 'and the only account in both halves is the superadmin');

// -- the save: both halves, every time --
is(/payload = auth\.strip_sections\(payload, role\)\n\s*payload = auth\.strip_panel\(payload, role\)/
  .test(ppStyles), true, 'a save loses the half that is not the sender’s');
// Named by what is LEFT OVER, so a column added to the panel tomorrow is
// covered without anybody remembering this file.
is(/return \{k: v for k, v in payload\.items\(\)\n\s*if k in SECTION_FIELDS or k in PANEL_KEEPS or k in CHECKER_FIELDS\}/
  .test(ppAuth), true, 'the panel is everything the sections do not own');
// CHECKER_FIELDS passes strip_panel for everybody and is taken back by
// strip_checker_only, which is the ONE place that decides who owns it.
// Two rules in one comprehension is how a field ends up belonging to
// nobody.
is(/def strip_checker_only\(payload: dict, role: str\) -> dict:/.test(ppAuth), true,
   'and a third strip takes back what the other two let through');
// The direction of every gate, not just its name. An inverted `in` reads
// almost identically and lets in exactly whom it was built to stop, which
// is the mistake that looks most like working code.
is(/def require_panel_writer\([\s\S]{0,900}?if who\["role"\] not in PANEL_WRITERS:\n\s*raise HTTPException\(/
  .test(ppAuth), true, 'the panel gate refuses the roles that are NOT in the list');
is(/def require_section_writer\([\s\S]{0,700}?if who\["role"\] not in SECTION_WRITERS:/
  .test(ppAuth), true, 'and the sections\u2019 gate the same way');
is(/def require_checker\([\s\S]{0,300}?if who\["role"\] not in CONFIRMERS:/.test(ppAuth),
   true, 'and the confirming one');
is(/if role in CONFIRMERS:\n\s*return payload\n\s*return \{k: v for k, v in payload\.items\(\) if k not in CHECKER_FIELDS\}/
  .test(ppAuth), true, 'the checker keeps its own fields and nobody else does');
is(/CHECKER_FIELDS = frozenset\(\{"style_number"\}\)/.test(ppAuth), true,
   'and the style number is the one field in it');
is(/payload = auth\.strip_sections\(payload, role\)\n\s*payload = auth\.strip_panel\(payload, role\)\n\s*return auth\.strip_checker_only\(payload, role\)/
  .test(ppStyles) && (ppStyles.match(/_own_half\(payload, /g) || []).length === 2, true, 'all three run, in that order');
is(/if role in PANEL_WRITERS:\n\s*return payload/.test(ppAuth), true,
   'and an operator keeps all of it');
// colorways is kept, or an editor's BOM work would go with the panel.
is(/PANEL_KEEPS = frozenset\(\{"colorways"\}\)/.test(ppAuth), true,
   'the colour list stays: the BOM section lives inside it');
// Dropped, not refused — `write_style` reads an absent key as "leave this
// as it was", so an editor saving the Index Matrix still saves it and the
// name comes back exactly as it was.
is(/taken out the same way rather than\n    refused/.test(ppAuth), true,
   'taken out of the save rather than the save being refused');

// -- the ones that have no section half to let through --
// Making a style was the first of these until 12 Dec 2026. It is still
// refused outright rather than emptied, by a gate of its own that lets the
// checking account through as well (see "adding a style from the front
// door", at the foot of this file).
is(/def create_style\(payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_style_maker\)\)/
  .test(ppStyles), true, 'making a style is refused outright, not emptied');
for (const [what, re] of [
  ['deleting one', /def delete_style\(style_id: int,\n\s*who: dict = Depends\(auth\.require_panel_writer\)\)/],
  ['linking a season', /def link\(style_id: int, payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_panel_writer\)\)/],
  ['unlinking one', /def unlink\(style_id: int, who: dict = Depends\(auth\.require_panel_writer\)\)/],
]) {
  is(re.test(ppStyles), true, `${what} is refused outright, not emptied`);
}
// Sliced per route. There are two upload routes and their signatures end
// the same way, so a bare `image: UploadFile = File(...)` pin on the file
// passed with the GARMENT's photo handed back to anybody who can save.
is(/who: dict = Depends\(auth\.require_panel_writer\)\)/.test(
     cut(ppUp, 'async def upload_image(', 'async def upload_colorway_image')), true,
   'and so is the garment’s photograph');
is(/who: dict = Depends\(auth\.require_panel_writer\)\)/.test(
     cut(ppUp, 'async def upload_colorway_image', 'The colour is named')), true,
   'and a colour’s');
// Counted: another writing route arriving without one would pass the two
// above. The crop is the third.
is((ppUp.match(/Depends\(auth\.require_panel_writer\)/g) || []).length,
   (ppUp.match(/@router\.post\(/g) || []).length,
   'and every route in the file has one');
// The message names the account that DOES it, not only the one that does
// not — the same way the sections' refusal is worded.
is(/Yours fills"\n\s*" in the sections\./.test(ppAuth), true,
   'and the refusal says whose job it is');

// -- what the strip exposed in write_style --
// These four were written on EVERY save, whatever the payload held, which
// broke the contract the FLAT loop keeps: a key the client did not send is
// left alone. Nothing omitted them until strip_panel started taking the
// style's own fields out of an editor's save — and then the first editor
// save would have emptied the season off the style it was only trying to
// enter a measurement on.
const ppRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
for (const [what, re] of [
  ['the season', /if is_new or "season" in payload:\n\s*values\["season_id"\] = season_id/],
  ['the collection', /if is_new or "collection" in payload:\n\s*values\["collection_id"\] = collection_id/],
  ['the status', /if is_new or "status" in payload:\n\s*values\["status"\] = _clean\(payload\.get\("status"\)\) or "draft"/],
]) {
  is(re.test(ppRepo), true, `a save that does not carry ${what} leaves it alone`);
}
// And the name: required to CREATE a style, because there is nothing to
// leave alone, and not required to save one — an editor never sends it.
is(/if is_new and not values\.get\("style_name"\):\n\s*raise ValueError\("Style name is required"\)/
  .test(ppRepo), true, 'a style still cannot be created without a name');
is(/^\s*if not values\.get\("style_name"\):$/m.test(ppRepo), false,
   'but an editor saving a measurement is not asked for one');
// is_new has to be read BEFORE the four, or they all take the create
// branch on an update and nothing is left alone at all.
is(ppRepo.indexOf('    is_new = style_id is None')
   < ppRepo.indexOf('    if is_new or "season" in payload:'), true,
   'and the question is asked before it is used');

// -- the screen --
is(/const mayEditPanel = \(canEditPanel\(session\) \|\| \(!id && canAddStyle\(session\)\)\)\n\s*&& !locked;/.test(ppEd), true,
   'the editor asks the question once');
// A <fieldset disabled> shuts every control inside it, including ones
// added later — which a prop threaded through a dozen fields would not.
is(/<fieldset className="style-form" disabled=\{!mayEditPanel\}>/.test(ppEd), true,
   'and shuts the whole form at once');
is(/\.style-form \{\n\s*border: 0; margin: 0; padding: 0; min-width: 0;\n\s*display: flex; flex-direction: column; gap: 16px;\n\}/
  .test(cssSrcEarly), true,
  'drawn exactly as the plain div it replaced, since it is here for'
  + ' `disabled` and nothing it looks like');
// Round the FORM only. Reading and navigation stay: a person who may not
// rename a style may still want to see where it sits.
is(ppEd.indexOf('<fieldset className="style-form"')
   > ppEd.indexOf('Show in Matrix'), true,
   'the fold, Show in Matrix and the name history stay outside it');
is(/\{!mayEditPanel && \(\n\s*<div className=\{`sec-locked sec-locked-loose\$\{locked \? ' is-style-lock' : ''\}`\}\n\s*title=\{locked \? STYLE_LOCKED : PANEL_LOCKED\}>/
  .test(ppEd), true, 'with a chip saying so, like the sections have');
// One sentence, four places.
is(/const PANEL_LOCKED = 'The style itself is the operator account/.test(ppEd), true,
   'and the sentence is written once');

// -- the three typed SKU cells changed hands --
// They are part of the code that identifies the garment, which is panel
// work. They had been gated on the SECTIONS, which was the wrong half.
for (const cell of ['contentCodes', 'Gauge code', 'Style number']) {
  const at = ppEd.indexOf(cell);
  is(at > 0, true, `the ${cell} cell is on the strip`);
}
is(/\{mayEditSections \? \(\n\s*<span className="strip-cell/.test(ppEd), false,
   'none of the three is gated on the sections any more');
// Only the gauge. Content went to the data entry account on 9 Dec 2026
// and the style number to the checking one, so one cell of the three is
// still the panel's.
// None of the three. The operator fills in the card and types no part
// of the code on it.
is((ppEd.match(/\{mayEditPanel \? \(\n\s*<span className="strip-cell/g) || []).length, 0,
   'no cell of the code is the panel’s');
is(/\{mayEditStyleNo \? \(\n\s*<span className="strip-cell wide"/.test(ppEd), true,
   'the style number is the checker’s');
is(/\{mayEditCode \? \(\n\s*<span\n\s*className=\{`strip-cell strip-mark is-\$\{contentState\}`\}/.test(ppEd), true,
   'content is the data entry account’s');
is(/\{mayEditCode \? \(\n\s*<span className=\{`strip-cell strip-mark is-\$\{gaugeState\}`\}\n\s*title="Gauge code">/.test(ppEd),
   true, 'and so is the gauge');
is(/const mayEditCode = mayEditSections;/.test(ppEd), true,
   'which is the same question the sections ask');
is(/const mayEditStyleNo = canConfirm\(session\) && !locked;/.test(ppEd), true,
   'and the style number asks the confirming one');

// -- the photo and the bin --
is(/<button type="button" className="photo-btn"\n\s*disabled=\{!mayEditPhoto\}/.test(ppEd),
   true, 'the photo cannot be changed by an account that does not own it');
is(/disabled=\{!mayEditPanel \|\| !canFlag \|\| flagging\}/.test(ppEd), true,
   'nor NEED NEW PHOTO raised');
// Hidden, not greyed. A bin greyed out at the foot of a column is an
// invitation to go looking for the way to press it, and there is not one.
is(/\{id && mayEditPanel && \(\n\s*<button type="button" className="btn-chip ed-trash"/
  .test(ppEd), true, 'and the bin is not drawn at all');
// The Attributes grid is the second place a style can be thrown away.
is(/const mayDeleteStyle = canEditPanel\(readSession\(\)\);/.test(ppMx), true,
   'the Matrix grid asks the same question');
is(/\{!mayDelete \? null : confirming \? \(/.test(ppMx), true,
   'and drops its bin too, so there is no second way round');


// ---- the content code is entered, then confirmed ----
// Asked for on 9 Dec: "CONTENT can be edited by Editor and confirmed by
// Checker. for STYLE # it only can be edited by Checker." Two cells of
// the style card that are not the style card's — the book's own
// numbering rather than what the garment is.
console.log('\n-- the content code, and the style number --');
const ccEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const ccRepo = fs.readFileSync('backend/app/repo.py', 'utf8');

// -- the same table the Yarn section confirms into --
// "operations" joined on 11 Dec 2026, for an operation's Actual minutes.
is(/MARKABLE_SECTIONS = \("yarn", "sku", "bom", "operations", "measurements"\)/.test(ccRepo), true,
   'the SKU strip may be confirmed, like the Yarn section');
// A second table would be a second answer to "has anybody checked this".
is(/field_marks/.test(ccRepo), true, 'into the one field_marks table');
is(/confirmField\(\n?\s*'content_code',[\s\S]{0,200}?true, 'sku'\)/.test(ccEd), true,
   'the cell confirms under section "sku"');
// The Yarn section passes nothing and reads as it always did.
is(/const confirmField = async \(field, value, track = true, section = 'yarn'\) => \{/
  .test(ccEd), true, 'and "yarn" is still the default, so the sections are'
  + ' untouched');
is(/m\.section === section && m\.field === field/.test(ccEd), true,
   'the mark it undoes is looked up under the same section it wrote');
// Undo has to put the mark back under the right section too, or taking a
// confirmation back would write one on the Yarn section's field of that
// name.
is(/\(\) => confirmField\(field, was, false, section\), null, null,\n\s*\(\) => confirmField\(field, value, false, section\)/
  .test(ccEd), true, '⌘Z carries the section with it');

// -- confirmed AT THIS VALUE --
// A code edited since no longer matches the one that was approved, and
// goes back to wanting a look without the edit having to be noticed.
is(/const contentConfirmed = contentFilled && !!contentMark\n\s*&& String\(contentMark\.value\) === String\(form\.content_code\);/
  .test(ccEd), true, 'a code edited since is no longer confirmed');
is(/m\.section === 'sku' && m\.field === 'content_code'/.test(ccEd), true,
   'and the mark it compares against is the SKU one, not the Yarn one');

// -- the four views, and the fifth state --
// 10 Dec 2026: the fifth state is gone. It was "no list to pick from, so
// nobody is asked" — Save learns a typed code now, so there are four.
is(/const contentState = cellState\(session, \{\n\s*filled: contentFilled,\n\s*confirmed: contentConfirmed,\n\s*\}\);/
  .test(ccEd), true,
  'the cell asks by whose turn it is, list or no list');
is(/const contentFilled = !\(form\.content_code === '' \|\| form\.content_code == null\);/.test(ccEd),
   true, 'and empty is empty, by the same test the sections use');
// 10 Dec 2026: the BOX is painted, not the cell round it. The cell was
// too, and the first time the yellow was ever drawn it was a square with
// a rounded box inside it.
is(/\n\.strip-mark\.is-wanted \.input \{ background: #FFFF00; border-color: #E0C200; \}/
  .test(cssSrcEarly), true, 'your turn is the app’s one yellow');
is(/\n\.strip-mark\.is-confirmed \.input \{ background: var\(--inset\); border-color: var\(--border-strong\); \}/
  .test(cssSrcEarly), true, 'checked is the grey the sections use');
is(/\.strip-mark\.is-(entered|empty)/.test(cssSrcEarly), false,
   'and the other two are plain, by having no rule at all');
is(/\.strip-mark\.is-(wanted|confirmed)\s*[,{]/.test(cssSrcEarly), false,
   'the cell round the box is never painted: a square behind a rounded'
   + ' box shows its corners');

// -- the badge --
// Offered to a checker on a style that exists. There is nothing to
// attach a confirmation to until there is a row.
// Counted, not matched once. The SKU strip is drawn TWICE — the folded
// one-line version and the open block — and a pin that finds either is a
// pin the other can be opened behind.
// 10 Dec 2026: and only for a code that is there. The cell could not be
// filled in until this day, so the yes was being offered on nothing.
is((ccEd.match(/\{id && !locked && canConfirm\(session\) && contentFilled \? \(\n\s*<button type="button"/g) || []).length,
   2, 'only a checker is handed the yes, in both drawings of the strip,'
   + ' and only for a code that is there');
is((ccEd.match(/<span className="strip-confirm is-done"/g) || []).length, 2,
   'and both say who gave it to everybody else');
is(/<span className="strip-confirm is-done"/.test(ccEd), true,
   'everybody else is told it was given, and cannot take it back');
is(/Confirmed by \$\{contentMark\.confirmed_by\}/.test(ccEd), true,
   'by name — a confirmation nobody signed is worth very little');
// On the cell's corner, not in the caption: the six captions already
// spend every pixel the column has, and a 15px circle on one of them is
// a letter off the word.
is(/\.sku-block\.is-code \.strip-confirm \{\n\s*position: absolute; top: -5px; right: -4px;/
  .test(cssSrcEarly), true, 'drawn on the cell’s corner, not in its caption');
is(/\.sku-block\.is-code \.sku-part \{ position: relative; \}/.test(cssSrcEarly), true,
   'which needs a corner to sit in');

// -- the block stopped being shut for everybody --
// It carried a note saying the rights model to open it did not exist.
// It does now, for these three cells, so the note is gone with it.
is(/Only Novi sets the code/.test(ccEd), false,
   'the note about rights that did not exist is gone');
is(/const CODE_LOCK = \{\n\s*content:[\s\S]{0,400}?gauge:[\s\S]{0,300}?style_number:/
  .test(ccEd), true, 'and each cell says whose it is instead');


// ---- arranging the Matrix is the operator's job ----
// Asked for on 10 Dec 2026: "for Editor they can go to Matrices Page but
// can't make an edit. Operator job is to work on in the Matrices."
// Reading the sheets stays everybody's — they are how the team sees the
// season, and an editor filling a style's figures in has to find it on a
// sheet first.
console.log('\n-- the Matrix is the operator’s to arrange --');
const mxaAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const mxaRoute = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
const mxaSess = fs.readFileSync('frontend/src/session.js', 'utf8');
const mxaMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');

// -- who --
is(/^MATRIX_WRITERS = \(OPERATOR, SUPERADMIN\)$/m.test(mxaAuth), true,
   'the server says arranging it is the operator’s');
is(/export const MATRIX_WRITERS = \['operator', 'superadmin'\];/.test(mxaSess), true,
   'and the screen reads the same list');
is(/export const canEditMatrix = \(session\) => MATRIX_WRITERS\.includes\(session\?\.role\);/
  .test(mxaSess), true, 'through one question');
// Its own list, not PANEL_WRITERS reused. The two agree today and they
// are two decisions: "editors may rearrange the Matrix" has to be one
// line to change rather than a question about what else moves with it.
is(/MATRIX_WRITERS = PANEL_WRITERS/.test(mxaAuth), false,
   'and it is a decision of its own, not the style card’s borrowed');
is(/def require_matrix_writer\([\s\S]{0,700}?if who\["role"\] not in MATRIX_WRITERS:\n\s*raise HTTPException\(/
  .test(mxaAuth), true, 'the gate refuses the roles that are NOT in the list');

// -- every route that writes, and no route that reads --
// Counted off the file rather than listed here: a tenth write route
// arriving without a gate is exactly the thing this is for.
const mxaWrites = (mxaRoute.match(/@router\.(post|put|patch|delete)\(/g) || []).length;
// Two more on 29 Dec 2026, each with a gate of its own: the season lock is
// the accounts' that lock a style, approving a repeat the checking ones'.
// And restoring from CXL (31 Dec), which is the accounts' that delete.
is(mxaWrites, 13, 'there are thirteen ways to change a sheet');
is([/def season_lock\([\s\S]{0,120}?require_panel_writer/, /def approve_repeats\([\s\S]{0,120}?require_checker/,
  /def restore\([\s\S]{0,120}?require_panel_writer/]
  .map((x) => x.test(mxaRoute)), [true, true, true], 'the season lock, the approvals and CXL have their own gates');
is((mxaRoute.match(/Depends\(auth\.require_matrix_writer\)/g) || []).length, mxaWrites - 3,
   'and every other one is gated as an arrangement');
for (const [what, fn] of [
  ['a note in the legend', 'def write_mark_note'],
  ['a card’s own fields', 'def update'],
  ['the design slots', 'def design_marks'],
  ['adding a colour', 'def add_colorway'],
  ['arranging the bands', 'def arrange_colorways'],
  ['a colourway pen', 'def colorway'],
  ['removing a colour', 'def remove_colorway'],
  ['the running order', 'def order'],
  ['an availability column', 'def av_order'],
]) {
  is(new RegExp(`${fn}\\([\\s\\S]{0,260}?require_matrix_writer`).test(mxaRoute), true,
     `${what} is the operator’s`);
}
// Reading is nobody's job in particular. A GET that picked the gate up
// would take the sheets away from the people they are drawn for.
is(/@router\.get\([\s\S]{0,200}?require_matrix_writer/.test(mxaRoute), false,
   'and no GET was given one by accident');

// -- the screen --
is(/const mayArrange = canEditMatrix\(readSession\(\)\);/.test(mxaMx), true,
   'the sheet asks the question once');
// Done by handing the cards NOTHING rather than by a flag they check: a
// card draws a handle because it was given something to call, so a proxy
// object of nulls draws the sheet with no handles at all — including
// handles added to the card later.
is(/readOnlyRef\.current = Object\.fromEntries\(\n\s*Object\.keys\(proxyRef\.current\)\.map\(\(k\) => \[k, null\]\)\);/
  .test(mxaMx), true, 'and hands the cards nothing rather than a flag to obey');
is(/readOnlyRef\.current\.onOpen = proxyRef\.current\.onOpen;/.test(mxaMx), true,
   'except opening a style, which is reading');
is(/const proxies = mayArrange \? proxyRef\.current : readOnlyRef\.current;/.test(mxaMx),
   true, 'one switch between the two');
// Dragging has nothing on screen to withhold, so it is withheld here.
is(/const dragFor = \(groupName, r\) => \{\n(\s*\/\/[^\n]*\n)*\s*if \(!mayArrange\) return null;/
  .test(mxaMx), true, 'a card nobody may move is not draggable');
// The controls that are not a card's.
is(/\{mayArrange && \(\n\s*<CheckBox label="Editing"/.test(mxaMx), true,
   'the Editing switch has nothing to switch, so it is not drawn');
is(/\{mayArrange && \(\n\s*<div className="sheet-card mx-add">/.test(mxaMx), true,
   'nor the slot that adds a style');
is(/tab === 'layout' && season && mayArrange && \(\n\s*<TbdTray/.test(mxaMx), true,
   'nor the parked tray, which adds and deletes');
is(/shown\.length > 0 && mayArrange && \(/.test(mxaMx), true,
   'nor the Add card above the grid');
// And the one the sheet says out loud instead.
is(/The operator`\n\s*\+ ' account adds the first style\.'/.test(mxaMx), true,
   'an empty season says who fills it rather than offering a box that 403s');


// ---- the release plan is the operator's to keep ----
// Asked for on 10 Dec 2026, the same breath as the Matrix: "also disable
// editor role for editing on Release plan." Reading it stays everybody's
// — when a garment goes out is what the rest of the work is timed
// against.
console.log('\n-- the release plan --');
const rpAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const rpRoute = fs.readFileSync('backend/app/routers/release_plan.py', 'utf8');
const rpSess = fs.readFileSync('frontend/src/session.js', 'utf8');
const rpPage = fs.readFileSync('frontend/src/pages/ReleasePlan.jsx', 'utf8');
const rpBoard = fs.readFileSync('frontend/src/sections/ReleaseBoard.jsx', 'utf8');

is(/^PLAN_WRITERS = \(OPERATOR, SUPERADMIN\)$/m.test(rpAuth), true, 'keeping it is the operator’s');
is(/export const PLAN_WRITERS = \['operator', 'superadmin'\];/.test(rpSess), true,
   'and the screen reads the same list');
is(/export const canEditPlan = \(session\) => PLAN_WRITERS\.includes\(session\?\.role\);/
  .test(rpSess), true, 'through one question');
is(/def require_plan_writer\([\s\S]{0,600}?if who\["role"\] not in PLAN_WRITERS:\n\s*raise HTTPException\(/
  .test(rpAuth), true, 'the gate refuses the roles that are NOT in the list');
// Three lists that agree today, for three jobs. Collapsing any two of
// them makes one answer where the team asked three questions.
is(new Set(['PANEL_WRITERS', 'MATRIX_WRITERS', 'PLAN_WRITERS']
  .map((n) => new RegExp(`^${n} = \\\\(OPERATOR,\\\\)$`, 'm').test(rpAuth))).size, 1,
   'and it is a third list, beside the style card’s and the Matrix’s');

// Counted off the router: an eleventh write route cannot arrive ungated.
const rpWrites = (rpRoute.match(/@router\.(post|put|patch|delete)\(/g) || []).length;
is(rpWrites, 11, 'there are eleven ways to change the plan');
is((rpRoute.match(/Depends\(auth\.require_plan_writer\)/g) || []).length, rpWrites,
   'and every one of them is gated');
is(/@router\.get\([\s\S]{0,260}?require_plan_writer/.test(rpRoute), false,
   'and no GET was given one by accident');
// The photo upload is the odd one: it takes a multipart form, so a gate
// added to the JSON routes alone would have missed it.
is(/image: UploadFile = File\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_plan_writer\)\)/
  .test(rpRoute), true, 'the photo upload among them');

// -- the screen --
is(/const mayKeepPlan = \(\) => canEditPlan\(readSession\(\)\);/.test(rpPage), true,
   'the page asks the question once, for the module');
is(/\{mayKeepPlan\(\) && \(<>/.test(rpPage), true,
   'Upload photo and Sync go together, since both write');
// A note somebody else wrote still READS for everybody. It stops being a
// button: a thing that opens a box and then refuses the box is worse
// than a line of text.
is(/<span className="rp-note is-read">\{s\.note\}<\/span>/.test(rpPage), true,
   'a note still reads when it cannot be written');
is(/\) : mayKeepPlan\(\) \? \(\n\s*<button type="button" className="rp-note-add"/.test(rpPage),
   true, 'and + Note is not offered to an account that cannot save one');

// -- the board --
// Handed nothing, the way the Matrix cards are. A StyleBlock already
// draws its note as text with no `onNote` and cannot reorder with no
// `onReorder`, because the PRINT sheet needed exactly that — so the
// read-only board is the print sheet's own behaviour, on screen.
is(/export default function ReleaseBoard\(\{ season, onChanged, readOnly = false \}\)/
  .test(rpBoard), true, 'the board takes a read-only mode');
is(/<ReleaseBoard season=\{season\} readOnly=\{!mayKeepPlan\(\)\}/.test(rpPage), true,
   'and the page hands it the answer');
for (const [what, prop] of [
  ['the note', 'onNote'], ['the colour order', 'onReorder'],
  ['a double photo', 'onPickDouble'], ['a head note', 'onHeadNote'],
  ['the legend menu', 'onMenu'], ['a legend mark', 'onLegend'],
  ['taking a style off', 'onRemove'], ['moving one', 'onDragStart'],
]) {
  is(new RegExp(`${prop}=\\{readOnly \\? null`).test(rpBoard), true,
     `${what} is withheld rather than refused`);
}
// TWO drag sources, and they have to be named apart: the library's
// `onDragStart={readOnly ? null : ...}` is one line and a block's is two,
// so a pin that found either was one the other could be opened behind.
is(/onDragStart=\{readOnly \? null : \(e\) => startDrag\(e, s\.style_id, null\)\}/
  .test(rpBoard), true, 'nothing can be dragged out of the library');
is(/onDragStart=\{readOnly \? null\n\s*: \(e\) => startDrag\(e, p\.style_id, p\.release_key\)\}/
  .test(rpBoard), true, 'and no block can be moved between releases');
is((rpBoard.match(/onDragStart=\{readOnly \? null/g) || []).length, 2,
   'which is both of the ways a drag starts on this board');
// Withholding onDragStart is what stops a MOVE: every drop reads a drag
// that started here, so no drag start means no place and no remove.
is(/draggable=\{!printOnly && !writing && !!onDragStart\}/.test(rpBoard), true,
   'a block with nothing to start a drag is not draggable');
is(/\{onRemove && \(\n\s*<button type="button" className="rpb-sblock-x"/.test(rpBoard),
   true, 'and its × is not drawn');
is(/\{placed\.length === 0 && !readOnly && \(/.test(rpBoard), true,
   'the fill-from-the-sheet button is not offered');
// Printing RECORDS that it was printed, which is a write.
is(/\{!readOnly && \(\n\s*<button type="button" className="btn btn-ghost rpb-print"/
  .test(rpBoard), true, 'nor Print, which records that it was printed');

// ---- Tablet View ----
// Asked for on 10 Dec 2026: a "Windows View / Tablet View" switch in the
// front door's bar, and the editor optimised for the tablet the data entry
// account works on — a Redmi Pad 2 Pro, entering the Index Matrix, the
// BOM, the yarn and the operation minutes.
//
// Measured in a browser at that tablet's 800px before anything changed:
// the first box that account may type in was 1,656px down the editor,
// under a card it can only read. After: 196.
console.log('\n-- Tablet View --');
const tvView = fs.readFileSync('frontend/src/view.js', 'utf8');
const tvSwitch = fs.readFileSync('frontend/src/components/ViewSwitch.jsx', 'utf8');
const tvApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
const tvHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const tvEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const tvCssAll = fs.readFileSync('frontend/src/styles.css', 'utf8');

// -- which view: run, not read --
// The module imports one hook from React and nothing else, so with that
// line off it loads here as it is. Nothing in it touches `window` until a
// function is called.
const tvMod = await import('data:text/javascript,' + encodeURIComponent(
  tvView.replace("import { useSyncExternalStore } from 'react';", '')));
is(/^import \{ useSyncExternalStore \} from 'react';$/m.test(tvView), true,
   'the view store needs React for one hook and nothing else');
is(tvMod.VIEWS, ['windows', 'tablet'], 'two views, and Windows is the first');
is(tvMod.pickView('tablet', false), 'tablet', 'a browser told Tablet View is in it');
is(tvMod.pickView('windows', false), 'windows', 'and one told Windows View is in that');
// Told beats guessed. A tablet somebody switched to the desk cut stays
// there: the guess is the opening offer, never an override.
is(tvMod.pickView('windows', true), 'windows',
   'a tablet told Windows View stays in it — told beats guessed');
is(tvMod.pickView('tablet', false), 'tablet', 'and a desk told Tablet View stays in that');
is(tvMod.pickView(null, true), 'tablet',
   'nobody has said, and the pointer is a finger: Tablet View');
is(tvMod.pickView(null, false), 'windows',
   'nobody has said, and it is a mouse: Windows View, as it always was');
// Anything that is not one of the two names is no answer at all.
is(tvMod.pickView('phone', false), 'windows', 'a name that is neither picks nothing');
is(tvMod.pickView('phone', true), 'tablet', 'so the device still gets to suggest');
is(tvMod.pickView('', true), 'tablet', 'and an empty key is nobody having said');
is(tvMod.pickView('TABLET', false), 'windows', 'the names are exact');

// The store itself, against a browser that is three objects.
{
  const kept = new Map();
  const attrs = {};
  let coarse = false;
  let storageThrows = false;
  let mediaThrows = false;
  const had = { window: globalThis.window, document: globalThis.document };
  globalThis.window = {
    localStorage: {
      getItem: (k) => { if (storageThrows) throw new Error('no'); return kept.has(k) ? kept.get(k) : null; },
      setItem: (k, v) => { if (storageThrows) throw new Error('no'); kept.set(k, String(v)); },
    },
    matchMedia: (q) => { if (mediaThrows) throw new Error('no'); return { matches: q === '(pointer: coarse)' && coarse }; },
    addEventListener() {}, removeEventListener() {},
  };
  globalThis.document = { documentElement: {
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
  } };

  is(tvMod.readView(), 'windows', 'a desk with nothing kept reads Windows View');
  coarse = true;
  is(tvMod.readView(), 'tablet', 'a tablet with nothing kept reads Tablet View');
  is(kept.size, 0, 'and reading writes nothing — a guess is not a choice');
  tvMod.writeView('windows');
  is(kept.get('im-master:view'), 'windows', 'choosing is kept, under a key of its own');
  is(tvMod.readView(), 'windows', 'and from then on it is what is read, finger or not');
  is('data-view' in attrs, false, 'Windows View is NO attribute, not a second value');
  tvMod.writeView('tablet');
  is(attrs['data-view'], 'tablet', 'Tablet View is one attribute on <html>');
  is(kept.get('im-master:view'), 'tablet', 'and is kept the same way');
  tvMod.writeView('sideways');
  is(kept.get('im-master:view'), 'windows', 'a view that does not exist is written as Windows');
  is('data-view' in attrs, false, 'and drawn as it');
  // A private window: storage throws. The device still suggests, and
  // choosing still works for the page that is open.
  storageThrows = true;
  is(tvMod.readView(), 'tablet', 'storage that throws leaves the device to suggest');
  tvMod.writeView('tablet');
  is(attrs['data-view'], 'tablet', 'and a view that cannot be remembered is still drawn');
  storageThrows = false;
  kept.clear();
  mediaThrows = true;
  is(tvMod.readView(), 'windows', 'a browser that cannot say what its pointer is gets the desk');

  globalThis.window = had.window;
  globalThis.document = had.document;
  if (had.window === undefined) delete globalThis.window;
  if (had.document === undefined) delete globalThis.document;
}

// -- the room under a Combo --
is(tvMod.LIST_ROOM, 264, 'a list needs 264px under its box');
is(tvMod.shortBelow(900, 1000), 164, 'a box 100px above the floor is 164px short');
is(tvMod.shortBelow(500, 1000), 0, 'a box with room is not moved');
is(tvMod.shortBelow(736, 1000), 0, 'nor one with exactly enough');
is(tvMod.shortBelow(736.2, 1000), 1, 'a fraction short is a whole pixel up, never down');
is(tvMod.shortBelow(100, 1000), 0, 'never a negative: it lifts a box, it does not pull one down');
is(tvMod.shortBelow(900, undefined), 0, 'and with no floor to measure against it does nothing');
is(tvMod.shortBelow(900, NaN), 0, 'nor with one that is not a number');

// -- the stylesheet: Windows View is exactly what it was --
// Everything is in one block at the end of the file, and every rule in it
// either hangs off the attribute or styles something that only exists in
// Tablet View's markup (or is the switch itself). So no rule here can
// reach a screen the view is not on.
const tvCss = tvCssAll.slice(tvCssAll.indexOf('/* ================= Tablet View ================='));
is(tvCss.length > 2000 && tvCss.length < tvCssAll.length, true,
   'the tablet rules are one block');
is(tvCssAll.slice(0, tvCssAll.length - tvCss.length).includes('data-view'), false,
   'and nothing above it reads the attribute');
const tvBare = tvCss.replace(/\/\*[\s\S]*?\*\//g, '');
const tvSelectors = [];
for (const m of tvBare.matchAll(/([^{}]+)\{/g)) {
  const head = m[1].trim();
  if (head.startsWith('@')) continue;
  for (const one of head.split(',')) tvSelectors.push(one.trim());
}
is(tvSelectors.length > 120, true, 'every selector in the block was read');
const tvFree = tvSelectors.filter((s) => !(
  s.startsWith(':root[data-view="tablet"]')
  || s.startsWith('.dock') || s.startsWith('.view-switch')));
is(tvFree, [], 'not one of them can apply outside Tablet View');
// Every .input rule names the place it is for. The editor's own come
// after the ones for the other pages, and those leave the editor out, so
// its 52px boxes stay what they were.
const tvInputs = tvSelectors.filter((s) => /\.input\b/.test(s));
is(tvInputs.length > 8, true, 'the boxes are restyled');
const tvPlace = /\.section-card|\.style-strip-input|\.home-bar|\.ed-band|\.strip-cell|\.page:not\(\.page-editor\)|\.dialog|\.mx-bar|\.band-right|\.sp-filters|\.im-from-season|\.ns-code|\.rep-bar/;
is(tvInputs.filter((s) => !tvPlace.test(s)), [], 'each in a place it names, none across the whole app');
const tvCorner = tvSelectors.filter((s) => /\.band-undo-btn|\.band-out|\.acct-/.test(s));
is(tvCorner.filter((s) => !/\.home-bar|\.ed-band|\.band-right|\.sheet-bar/.test(s)), [],
   'and the corner on every bar, the print preview\'s too');

// What a finger needs.
is(/:root\[data-view="tablet"\] \.section-card \.input,\n:root\[data-view="tablet"\] \.section-card select\.input \{\n  min-height: 52px; padding: 11px 14px; font-size: 1\.0625rem;\n\}/
  .test(tvCss), true, 'a box in a section is 52px tall and set at 17px');
is(/select \{ touch-action: manipulation; \}/.test(tvCss), true,
   'a tap is not held back in case it is half a double-tap');
is(/:root\[data-view="tablet"\] \.home-card:hover \{ transform: none;/.test(tvCss), true,
   'a hover that lifts would stick under a finger, so it does not');
is(/\.section-card input\[type="number"\]::-webkit-inner-spin-button \{\n  -webkit-appearance: none; margin: 0;\n\}/
  .test(tvCss), true, 'no stepper arrows inside a number box');
// The list and its room are two numbers in two files.
const tvListMax = Number(/\.section-card \.combo-list \{ max-height: (\d+)px;/.exec(tvCss)?.[1]);
is(tvListMax, 244, 'a Combo list is 244px at its tallest');
is(tvMod.LIST_ROOM >= tvListMax + 6, true,
   'and the room made for it covers the list and the gap above it');

// The garment's line stays on screen — and the rule that lets it.
is(/:root\[data-view="tablet"\] \.style-panel\.is-shut \{\n  position: sticky; top: 8px; z-index: 30;/
  .test(tvCss), true, 'the folded card stays at the top of the screen');
is(/:root\[data-view="tablet"\] \.editor-layout > \.editor-grid \{ display: contents; \}/
  .test(tvCss), true,
   'which it can only do with the grid dissolved — a sticky box holds inside its parent');
is(/:root\[data-view="tablet"\] \.editor-layout > \.section-card \{\n  margin-top: 0;\n[^}]*scroll-margin-top: 84px;/
  .test(tvCss), true, 'a section scrolled to from the dock lands clear of it');
is(/:root\[data-view="tablet"\] \.editor-side:empty \{ display: none; \}/.test(tvCss), true,
   'the column the tiles left is not kept as a gap');
is(/-webkit-line-clamp: 2;/.test(tvCss), true,
   'a long name gets two lines: there is no hover on glass to read the rest off');

// The weights grid was 700px at its narrowest in a 708px card.
is(/:root\[data-view="tablet"\] \.wt-head,\n:root\[data-view="tablet"\] \.wt-row \{\n  min-width: 0;/
  .test(tvCss), true, 'the weights grid no longer scrolls sideways by a hair');
is(/repeat\(4, minmax\(60px, 1fr\)\) 116px;/.test(tvCss), true,
   'and keeps all seven columns to do it');

// The dock: along the bottom upright, down the left edge on its side.
const tvDock = /\n\.dock \{\n([^}]*)\}/.exec(tvCss)?.[1] || '';
is(/position: fixed; z-index: 60;\n\s*left: 0; right: 0; bottom: 0;/.test(tvDock), true,
   'the dock is fixed to the bottom edge');
is(/env\(safe-area-inset-bottom, 0px\)/.test(tvDock), true,
   'clear of a home bar where there is one');
const tvLand = tvCss.slice(tvCss.lastIndexOf('@media (orientation: landscape) {'));
const tvRail = Number(/\n  \.dock \{\n\s*top: 0; right: auto; width: (\d+)px;/.exec(tvLand)?.[1]);
const tvShift = Number(/#root:has\(> \.dock\) \{ padding-left: (\d+)px; \}/.exec(tvLand)?.[1]);
is(tvRail, 100, 'on its side the dock is a 100px column down the left');
is(tvShift, tvRail, 'and the page moves over by exactly that, so nothing is under it');
is(/flex-direction: column; gap: 8px;/.test(tvLand), true, 'with its tabs stacked');
// Upright, the page ends above the dock; on its side there is nothing
// under the page to end above.
is(/:root\[data-view="tablet"\] #root:has\(> \.dock\) \.page\.page-editor \{\n  padding-bottom: calc\(100px \+ env\(safe-area-inset-bottom, 0px\)\);/
  .test(tvCss), true, 'upright, the page ends above the dock');
is(/#root:has\(> \.dock\) \.page\.page-editor \{ padding-bottom: 40px; \}/.test(tvLand), true,
   'and on its side it keeps no room for a bar that is not there');
is(/\.dock-tab \{\n\s*flex: 0 0 auto; min-width: 86px; min-height: 58px;/.test(tvCss), true,
   'a tab in the dock is 58px tall');
is(/\.dock-save\.is-due \{ background: #fff; border-color: #fff; color: var\(--band-dark\); \}/
  .test(tvCss), true, 'Save is filled in while there is something to save');
is(/@media print \{ \.dock \{ display: none !important; \} \}/.test(tvCss), true,
   'the dock is not printed');
is(/@media print \{ \.view-switch \{ display: none !important; \} \}/.test(tvCss), true,
   'nor the switch');

// The front door, on its side: the rows go side by side.
is(/:root\[data-view="tablet"\] \.home-main > \.home-section \{ width: auto; flex: 0 1 auto; \}/
  .test(tvCss), true, 'on its side a row of boards is as wide as its cards');
is(/:root\[data-view="tablet"\] \.home-section \.home-card \{ width: 164px; flex: 0 0 auto; \}/
  .test(tvCss), true, 'and seven of them fit the width of the screen');
is(7 * 164 + 6 * 14 <= 1280 - 2 * 14, true, 'by arithmetic: 1,232px of cards in 1,252');

// -- the switch --
is(/\{ key: 'windows', label: 'Windows View', icon: Monitor \},\n\s*\{ key: 'tablet', label: 'Tablet View', icon: Tablet \},/
  .test(tvSwitch), true, 'the two halves are named as they were asked for');
// Re-aimed on 10 Dec 2026: the class gained `is-compact`, for the corner.
is(/<div className=\{`view-switch\$\{compact \? ' is-compact' : ''\}`\}\n\s*role="radiogroup" aria-label="View">/
  .test(tvSwitch), true, 'one of two, always one: a radio group');
is(/role="radio"\n\s*aria-checked=\{view === key\}/.test(tvSwitch), true,
   'and the half in force says so');
// The words step aside under 1080px, so the name has to be on the button.
is(/aria-label=\{label\} title=\{label\}/.test(tvSwitch), true,
   'each half carries its name whether or not the word is drawn');
is(/@media \(max-width: 1080px\) \{\n  \.view-switch-word \{ display: none; \}/.test(tvCss), true,
   'which it is not, on a narrow bar');
is(/onClick=\{\(\) => writeView\(key\)\}/.test(tvSwitch), true, 'pressing one chooses it');
is(/const view = useView\(\);/.test(tvSwitch), true, 'and it reads the view it is showing');

// In the front door's bar, between the season and the search — where it
// was drawn on the screenshot that asked for it.
const tvBar = cut(tvHome, '<header className="band home-bar">', '</header>');
is((tvBar.match(/<ViewSwitch \/>/g) || []).length, 1, 'the switch is in the front door bar, once');
is(tvBar.indexOf('className="home-bar-pick"') < tvBar.indexOf('<ViewSwitch />')
   && tvBar.indexOf('<ViewSwitch />') < tvBar.indexOf('className="home-find"'), true,
   'after the season and before the search');
is(/import ViewSwitch from '\.\.\/components\/ViewSwitch\.jsx';/.test(tvHome), true,
   'and the front door imports what it draws');
for (const f of fs.readdirSync('frontend/src/pages').filter((x) => x !== 'Home.jsx')) {
  // Still true, and the reason changed on 10 Dec 2026: every screen has
  // the switch now, and gets it from the corner rather than drawing it.
  is(fs.readFileSync(`frontend/src/pages/${f}`, 'utf8').includes('ViewSwitch'), false,
     `${f} does not draw the switch itself — the corner does`);
}
// Painted from the top of the app, before the first frame.
is(/const view = useView\(\);\n\s*useLayoutEffect\(\(\) => \{ applyView\(view\); \}, \[view\]\);/
  .test(tvApp), true, 'the view is painted before the first frame, on every route');

// -- the editor --
is(/import \{ readView, shortBelow, useView \} from '\.\.\/view\.js';/.test(tvEd), true,
   'the editor reads the view');
is(/const tablet = useView\(\) === 'tablet';/.test(tvEd), true, 'and knows which it is in');

// Folded until somebody says otherwise — on a tablet. Open at a desk.
const tvFold = cut(tvEd, 'const readFold = () => {', 'const BOXES =');
is(/if \(window\.localStorage\.getItem\(FOLD_KEY\) === null\) return readView\(\) === 'tablet';/
  .test(tvFold), true, 'nobody has said: the card opens folded on a tablet');
is(tvFold.indexOf('=== null') < tvFold.indexOf("=== '1'"), true,
   'asked first, so a kept choice is never overruled by the guess');
// Run: the same function, against a store and a view.
{
  const readFoldSrc = tvFold.slice(0, tvFold.lastIndexOf('};') + 2);
  const run = (keptFold, view) => new Function('window', 'readView', 'FOLD_KEY',
    `${readFoldSrc}\nreturn readFold();`)(
    { localStorage: { getItem: () => keptFold } }, () => view, 'k');
  is(run(null, 'tablet'), true, 'a tablet with nothing kept: folded');
  is(run(null, 'windows'), false, 'a desk with nothing kept: open, as it always was');
  is(run('0', 'tablet'), false, 'a tablet where somebody opened it: open — told beats guessed');
  is(run('1', 'windows'), true, 'a desk where somebody folded it: folded');
  const thrown = new Function('window', 'readView', 'FOLD_KEY',
    `${readFoldSrc}\nreturn readFold();`)(
    { localStorage: { getItem: () => { throw new Error('no'); } } }, () => 'tablet', 'k');
  is(thrown, false, 'and storage that throws still opens with the card showing');
}

// The band: one line, one Save.
is(/<header className="band ed-band">/.test(tvEd), true,
   'the editor band has a name the view can find it by');
is(/\{!tablet && maySave && \(\n\s*<button type="button" className=\{`btn-ghost ed-save\$\{dirty \? ' is-due' : ''\}`\}\n\s*disabled=\{saving \|\| loading \|\| locked\}\n\s*title=\{locked \? STYLE_LOCKED : undefined\}\n\s*onClick=\{\(\) => checkedSave\(\)\}>/
  .test(tvEd), true, 'the band’s Save is not drawn in Tablet View');
is((tvEd.match(/onClick=\{\(\) => checkedSave\(\)\}/g) || []).length, 2,
   'there are two Saves in the file');
is(/\{tablet && !loading && \(\n\s*<nav className="dock" aria-label="Sections and save">/
  .test(tvEd), true, 'and the other is drawn ONLY in Tablet View, so there is one on screen');
is(/\.ed-band \.band-meta:empty \{ display: none; \}/.test(tvCss), true,
   'an empty box no longer wraps the band onto a second line');

// The tiles and the dock are the same nine, and never both.
is(/\{!tablet && \(\n\s*<section className="card card-pad" ref=\{tilesCard\}>\n\s*<h2 className="card-title">Select Section<\/h2>/
  .test(tvEd), true, 'the tiles are not drawn in Tablet View');
is((tvEd.match(/SECTIONS\.map\(\(\{ key, label, icon: Icon \}\) => \(/g) || []).length, 2,
   'both are drawn from the one list, so they cannot hold different sections');
// The four the data entry account works in are first, which is what puts
// them on screen in a dock that scrolls.
const tvKeys = [...cut(tvEd, 'const SECTIONS = [', 'const MATRIX_SHEETS')
  .matchAll(/\{ key: '(\w+)', label:/g)].map((m) => m[1]);
is(tvKeys.slice(0, 4), ['measurements', 'bom', 'yarn', 'operations'],
   'the Index Matrix, the BOM, the yarn and the operations are the first four');
is(tvKeys.length, 9, 'of nine');
const tvDockJsx = cut(tvEd, '<nav className="dock"', '</nav>');
is(/role="tab"\n\s*aria-selected=\{section === key\}\n\s*className=\{`dock-tab\$\{section === key \? ' on' : ''\}[^`]*`\}\n\s*title=\{[^\n]*\}\n\s*onClick=\{\(\) => openSection\(key\)\}>/
  .test(tvDockJsx), true, 'a tab in the dock opens its section, and the one open is marked');
is(/<button type="button" className=\{`dock-save\$\{dirty \? ' is-due' : ''\}`\}\n\s*disabled=\{saving \|\| locked\}/
  .test(tvDockJsx), true, 'Save is last in the dock, and filled in only while there is something to save');
is(tvDockJsx.indexOf('dock-tabs') < tvDockJsx.indexOf('dock-save'), true, 'after the tabs');
is(/const openSection = \(key\) => \{\n\s*setSection\(key\);\n\s*sectionCard\.current\?\.scrollIntoView\(\{ block: 'start' \}\);/
  .test(tvEd), true, 'a section picked from the dock opens at its top');
is(/<section className="card card-pad section-card" ref=\{sectionCard\}\n\s*onKeyDown=\{tablet \? nextBox : undefined\}\n\s*onFocus=\{tablet \? hintNext : undefined\}>/
  .test(tvEd), true, 'Enter and the keyboard hint are Tablet View’s only');

// Enter walks the boxes: run against a row of them.
is(/const BOXES = 'input:not\(\[type="checkbox"\]\):not\(\[type="file"\]\)'\n\s*\+ ':not\(\[disabled\]\):not\(\[readonly\]\), select:not\(\[disabled\]\)';/
  .test(tvEd), true, 'the boxes Enter walks: not a tick box, not one that is shut');
{
  const fnSrc = cut(tvEd, 'const nextBox = (e) => {', '/* The list under a Combo needs');
  const nextBox = new Function('BOXES', `${fnSrc}\nreturn nextBox;`)('boxes');
  const box = (tag) => ({ tagName: tag, did: [],
    focus() { this.did.push('focus'); }, select() { this.did.push('select'); },
    blur() { this.did.push('blur'); } });
  const press = (target, row, over = {}) => {
    const e = { key: 'Enter', defaultPrevented: false, target, stopped: false,
      currentTarget: { querySelectorAll: (sel) => (sel === 'boxes' ? row : []) },
      preventDefault() { this.stopped = true; }, ...over };
    nextBox(e);
    return e;
  };
  let row = [box('INPUT'), box('INPUT'), box('SELECT'), box('INPUT')];
  let e = press(row[0], row);
  is(row[1].did, ['focus', 'select'],
     'Enter moves to the next box and selects what is in it, to be typed over');
  is(e.stopped, true, 'and is used up');
  is(row[0].did, [], 'the box it left is not touched');
  row = [box('INPUT'), box('INPUT'), box('SELECT'), box('INPUT')];
  press(row[1], row);
  is(row[2].did, ['focus'], 'a list is moved to and not "selected"');
  row = [box('INPUT'), box('INPUT')];
  e = press(row[1], row);
  is(row[1].did, ['blur'], 'Enter on the last box lets the keyboard go');
  is(e.stopped, true, 'and is still used up');
  // A Combo picks from its list on Enter and prevents the default.
  row = [box('INPUT'), box('INPUT')];
  e = press(row[0], row, { defaultPrevented: true });
  is(row[1].did, [], 'a Combo that has taken Enter keeps it');
  row = [box('INPUT'), box('INPUT')];
  e = press(row[0], row, { key: 'a' });
  is(row[1].did.length + (e.stopped ? 1 : 0), 0, 'any other key is left alone');
  row = [box('SELECT'), box('INPUT')];
  e = press(row[0], row);
  is(row[1].did.length + (e.stopped ? 1 : 0), 0,
     'and so is Enter on a list, which opens it');
}
is(/const hintNext = \(e\) => \{\n\s*if \(e\.target\.tagName !== 'INPUT'\) return;\n\s*e\.target\.enterKeyHint = 'next';\n\s*if \(e\.target\.closest\('\.combo'\)\) makeRoom\(e\.target\);/
  .test(tvEd), true, 'the key is labelled Next, and a Combo is given its room');
// The dock is a floor only when it lies along the bottom.
is(/if \(dock && dock\.width > dock\.height\) floor = Math\.min\(floor, dock\.top\);/
  .test(tvEd), true, 'the dock is a floor upright and not on its side');
is(/let floor = vv \? vv\.offsetTop \+ vv\.height : window\.innerHeight;/.test(tvEd), true,
   'and the keyboard’s top edge is one whenever it is up');
is(/if \(!tablet \|\| !vv\) return undefined;/.test(tvEd), true,
   'none of it listens for a keyboard in Windows View');

// ---- the data entry account's sections, and where the yellow is ----
// Four of the nine from 10 Dec 2026, and all nine since 26 Dec 2026: "set
// editor account to have access to all data entry except for matrices". A
// section with a yellow box in it says so on the button that opens it, on
// the tiles and on the dock.
console.log('\n-- the data entry account fills in every section --');
const efSess = await import('../src/session.js');
const efAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const efEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const efCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const efNine = [...cut(efEd, 'const SECTIONS = [', '\n];')
  .matchAll(/\{ key: '(\w+)', label:/g)].map((m) => m[1]);
const efWho = (role) => (role ? { role, token: 't' } : null);
is(['editor', 'checker', 'superadmin', 'operator', 'guest', null]
  .filter((r) => efSess.canEditSections(efWho(r))), ['editor', 'checker', 'superadmin'],
   'the data entry account fills the sections in, with the checking account and the superadmin');
is(['editor', 'checker', 'superadmin', 'operator', 'guest', null]
  .filter((r) => efSess.canEditMatrix(efWho(r))), ['superadmin', 'operator'],
   'and still does not arrange the Matrix sheets');
is(/EDITOR_SECTIONS|EDITOR_READS|role !== 'editor'|role == EDITOR/
  .test(efAuth + fs.readFileSync('frontend/src/session.js', 'utf8')), false,
   'no list of sections it only reads is left, on the screen or the server');

// The screen.
is(/<fieldset className="sec-body" disabled=\{!mayEditSections && !bomOpen\}>/.test(efEd), true,
   'one question shuts a section whole — but for the BOM, for whoever names its colours');
is(/\{!mayEditSections && \(\n\s*<span className=\{`sec-locked\$\{locked \? ' is-style-lock' : ''\}`\}\n\s*title=\{locked \? STYLE_LOCKED\n\s*: SECTIONS_LOCKED\}>/
  .test(efEd), true, 'the Read only chip is on it, with the reason');
// The Costing section's typing is in a card BESIDE the section, outside
// the fieldset.
is(/<section className="card card-pad costing-input-card">[\s\S]{0,420}?<fieldset className="sec-body" disabled=\{locked \|\| !maySave\}>\n\s*<CostingInput /
  .test(efEd), true, 'the costing card is shut on a locked style and to a guest, and open to the data entry account');

// The server. The screen is the courtesy; this is the control.
const efOwned = (cut(efAuth, 'SECTION_FIELDS = frozenset({', '})')
  .match(/"[a-z_]+"/g) || []).map((s) => s.slice(1, -1));
is(/ {4}if role in SECTION_WRITERS:\n        return payload\n/.test(cut(efAuth, 'def strip_sections(', 'PANEL_KEEPS =')), true,
   'a save by any account that fills the sections in goes through whole');
// Every key a section writes is one the server counts as the sections'.
const efSrc = (name) => fs.readFileSync(`frontend/src/sections/${name}.jsx`, 'utf8');
const efWrites = (src) => {
  const keys = new Set();
  for (const m of src.matchAll(/field\('([a-z_0-9]+)'\)/g)) keys.add(m[1]);
  for (const m of src.matchAll(/mark\('([a-z_0-9]+)'\)/g)) keys.add(m[1]);
  for (const m of src.matchAll(/\n  \['([a-z_0-9]+)', '/g)) keys.add(m[1]);
  for (const m of src.matchAll(/update\(\{([\s\S]*?)\}\)/g)) {
    for (const k of m[1].matchAll(/(?:^|[\s,{(])([a-z_][a-z_0-9]*):/g)) keys.add(k[1]);
  }
  return [...keys];
};
const efTheirs = ['MeasurementsSection', 'BomSection', 'YarnSection', 'OperationsSection',
  'PackagingSection', 'PricingSection', 'CostingInput'].flatMap((n) => efWrites(efSrc(n)));
is(['measurements', 'sizes', 'xs_weight_factor', 'operations', 'total_ends', 'distressed',
    'wholesale_price', 'retail_price'].filter((k) => !efTheirs.includes(k) || !efOwned.includes(k)), [],
   'the sections write them and the server knows them for the sections’ own');

console.log('\n-- a section with a yellow box in it says so on its button --');
const efWants = await import('../src/wants.js');
const efFull = () => ({
  no_xl: false, sell_000: true, sell_sy: true,
  gauge: '3G', construction: 'MACHINE KNIT', matrix_construction: 'JERSEY',
  print_placement: 'NO', based_body: 'B', bottom_type: 'T', bottom_rib: 'R',
  // A dash: nothing to approve (similarWaits, tested at the end).
  similar_style_past: '-', distressed: 'NO', sleeve_category: 'C',
  sleeve_length: 'L', length_category: 'L', ply: 2, yarn_type: 'YCA',
  sizes: ['X/S', 'S/M', 'M/L', 'X/L'].map((size) => (
    { size, weight_kg: 0.3, pcs_per_box: 20 })),
  measurements: efWants.POMS.flatMap((pom) => ['X/S', 'S/M', 'M/L', 'X/L']
    .map((size) => ({ pom, size, value_cm: 50 }))),
  colorways: [{ name: 'BLACK', bom: [{ yarn: 'YCA BLACK - 001', percent: 100, ends: 2 }] }],
  knit_minutes_dev: 70, material: 'COTTON', tension: 'T', total_ends: '2',
  composition_care: 'C', color_sequence: 'S', logo_label: 'L', details: 'D',
  operations: [{ code: 'LINK', minutes: '' }],
  bagging_method: 'B', polybag_sticker: 'P', packing_method: 'M',
  packing_in_box: 'F', box_labeling: 'L', box_length_cm: 60, box_depth_cm: 40,
  box_height_cm: 30,
  ship_via: 'SEA', hs_code: '6110', duty_category: '345', hang_tag: 'T',
  special_instructions: 'AS USUAL', notes: '',
  wholesale_price: 40, retail_price: 100, sy_sale_price: '', sample_price: 20,
});
const efYellow = (form, role, marks = []) => efNine.filter(
  (k) => efWants.sectionWants(k, form, { session: efWho(role), marks }));
const efWith = (patch) => ({ ...efFull(), ...patch });
is(efYellow(efFull(), 'editor'), [], 'a style with everything filled in has no yellow button');
is(efYellow(efFull(), 'checker'), ['bom', 'yarn', 'operations'],
   'but for the checking account three are: a yarn list, four figures and the knitting minutes nobody has confirmed');
is(efYellow(efWith({ gauge: '' }), 'editor'), ['measurements'],
   'one empty box on the Index Matrix lights the Index Matrix');
is(efYellow(efWith({ ply: 0 }), 'editor'), [], '0 is an answer, not an empty box');
is(efYellow(efWith({ ply: null }), 'editor'), ['measurements'], 'null is empty');
// Every plain key, one at a time: a key in the list that the function
// does not read would pass every other line here.
for (const [sec, keys] of Object.entries(efWants.ASKED)) {
  is(keys.filter((k) => !efYellow(efWith({ [k]: '' }), 'checker').includes(sec)), [],
     `every box ${sec} asks for lights it when empty`);
}
for (const [sec, keys] of Object.entries(efWants.MARKED)) {
  is(keys.filter((k) => !efYellow(efWith({ [k]: '' }), 'editor').includes(sec)), [],
     `and every checked figure on ${sec} does, for the account that enters it`);
}
// 28 Dec 2026, "move this to operations": the box moved and its checks did
// not, so what was confirmed on Yarn is still confirmed.
is(efWants.MARKED.operations, ['knit_minutes_dev'], 'the knitting minutes are asked for on Operations');
is(efYellow(efWith({ knit_minutes_dev: '' }), 'editor'), ['operations'], 'and light that button alone');
is(/<MarkedField section="yarn" field="knit_minutes_dev" value=\{form\.knit_minutes_dev\}/
  .test(efSrc('OperationsSection')), true, 'filed under the word they were first checked by');
// Later on 28 Dec 2026: five panels beside the total, and the total "cant be
// entered but rather a sum". "For what is already written there let it be."
{
  const kn = await import('../src/ops.js');
  const [left, right] = kn.KNIT_PANELS.map(([key]) => key);
  is(kn.KNIT_PANELS.length, 5, 'five knitted panels');
  is(kn.knitSummed(efFull()), false, 'a total typed before has no panels');
  is(efYellow(efWith({}), 'editor'), [], 'and is left alone: its panels are not asked for');
  const one = { ...efFull(), knit_minutes_typed: 70, ...kn.knitPatch(efFull(), left, '9.1') };
  is(one.knit_minutes_dev, 9.1, 'the first panel entered takes the total over');
  is(efYellow(one, 'editor'), ['operations'], 'and the other four are asked for until they are in');
  const two = { ...one, ...kn.knitPatch(one, right, '9.2') };
  is(two.knit_minutes_dev, 18.3, 'the panels are added up, to two places');
  const all = kn.KNIT_PANELS.reduce((f, [key]) => ({ ...f, ...kn.knitPatch(f, key, 0) }), one);
  is([all.knit_minutes_dev, efYellow(all, 'editor')], [0, []], '0 is an answer for a panel');
  is(kn.knitPatch(one, left, '').knit_minutes_dev, 70, 'emptying the last panel gives the old total back');
  const mig = fs.readFileSync('backend/migrations/versions/0058_knit_panel_minutes.py', 'utf8');
  const flat = fs.readFileSync('backend/app/repo.py', 'utf8');
  is(kn.KNIT_PANELS.filter(([key]) => !mig.includes(`"${key}"`) || !flat.includes(`"${key}"`)), [],
     'the screen, the save and the database name the same five');
  is(/className="input ops-knit-sum" readOnly/.test(efSrc('OperationsSection')), true, 'nobody types the total');
}
const efMeas = (drop) => efFull().measurements.filter((m) => !drop(m));
is(efYellow(efWith({ measurements: efMeas((m) => m.size === 'M/L' && m.pom === efWants.POMS[1]) }), 'editor'),
   ['packaging'], 'one size not measured at one point lights it');
is(efYellow(efWith({ measurements: efMeas((m) => m.size === 'X/L') }), 'editor'),
   ['packaging'], 'X/L counts on a style graded to X/L');
is(efYellow(efWith({ no_xl: true, measurements: efMeas((m) => m.size === 'X/L') }), 'editor'),
   [], 'and not on one that stops at M/L, where the grid draws no such column');
is(efYellow(efWith({ measurements: [...efFull().measurements,
  { pom: efWants.POMS[0], size: 'S/M', value_cm: '' }] }), 'editor'), ['packaging'],
   'the last row for a size wins, as it does on the grid');
is(efYellow(efWith({ sizes: efFull().sizes.map((x) => (
  x.size === 'S/M' ? { ...x, weight_kg: '' } : x)) }), 'editor'), ['packaging'],
   'no S/M weight lights it');
is(efYellow(efWith({ sizes: efFull().sizes.filter((x) => x.size !== 'S/M') }), 'editor'),
   ['packaging'], 'and so does no S/M row at all');
is(efYellow(efWith({ colorways: [efFull().colorways[0], { name: '', bom: [{ yarn: 'YCA BLACK - 001', percent: 100, ends: 2 }] }] }), 'editor'), ['bom'],
   'a colour with no name lights the BOM');
is(efYellow(efWith({ colorways: [{ ...efFull().colorways[0], sub_to: 'NAVY', sub_reason: '' }] }), 'editor'),
   ['bom'], 'and a substituted colour that does not say why');
is(efYellow(efWith({ colorways: [{ ...efFull().colorways[0], sub_to: 'NAVY', sub_reason: 'short' }] }), 'editor'),
   [], 'not one that does');
is(efYellow(efWith({ colorways: [{ ...efFull().colorways[0], sub_to: '', sub_reason: '' }] }), 'editor'),
   [], 'and not a reason nobody is asked for');
is(efYellow(efWith({ colorways: [] }), 'editor'), [], 'no colours at all is not a yellow box');
// The yarn section is entered and then checked, so whose turn it is
// depends on who is looking.
// color_sequence since 16 Dec 2026 (a322cf4), when details stopped being checked.
const efMark = (value) => [{ section: 'yarn', field: 'color_sequence', value, confirmed_by: 'wayan' }];
const efAllMarks = (form) => [
  ...Object.values(efWants.MARKED).flat().map((field) => (
    { section: 'yarn', field, value: String(form[field]), confirmed_by: 'wayan' })),
  ...(form.colorways || []).map((cw) => ({ section: 'bom', field: efWants.bomKey(cw),
    value: efWants.bomSignature(cw.bom), confirmed_by: 'wayan' })),
];
is(efYellow(efFull(), 'checker', efAllMarks(efFull())), [],
   'all seven confirmed: nothing on the yarn is anybody’s turn');
is(efYellow(efFull(), 'checker', efAllMarks(efFull()).slice(1)), ['yarn'],
   'one left unconfirmed is the checking account’s turn');
is(efYellow(efFull(), 'editor', []), [], 'and not the data entry account’s: it is filled in');
is(efYellow(efFull(), 'checker', efAllMarks(efFull()).map((m) => (
  m.field === 'color_sequence' ? { ...m, section: 'sku' } : m))), ['yarn'],
   'a check filed under another section is not a check on this figure');
is(efYellow(efWith({ color_sequence: 'NEW' }), 'checker', efAllMarks(efFull())), ['yarn'],
   'a figure edited since it was confirmed wants a look again');
is(efYellow(efWith({ color_sequence: '' }), 'editor', efMark('S')), ['yarn'],
   'and emptied, it is the data entry account’s turn again');
is(efYellow(efFull(), 'checker', null), ['bom', 'yarn', 'operations'],
   'marks still on their way read as none, exactly as the boxes do');
// Operations, Costing and Salesforce ask for nothing.
is(efYellow(efWith({ operations: [{ code: 'LINK', minutes: '' }, { code: 'FIN', minutes: null }] }), 'checker',
  efAllMarks(efFull())), [], 'an empty Target is never yellow, and neither is the Actual of an operation not used');
const efBare = { ...efFull(), bagging_method: '', ship_via: '', wholesale_price: '',
  retail_price: '', sample_price: '', sizes: efFull().sizes.map((x) => ({ ...x, pcs_per_box: '' })) };
is(efYellow(efBare, 'editor'), ['packaging', 'pricing'],
   'packaging and pricing empty: both lit for the data entry account, whose they are to type');
is(efYellow(efBare, 'checker', efAllMarks(efBare)), ['packaging', 'pricing'],
   'and two for the checking account: shipping has nothing left to type but a note');
for (const role of ['guest', null]) {
  is(efYellow({ ...efBare, gauge: '', colorways: [{ name: '' }], details: '' }, role), [],
     `${role || 'nobody signed in'} is never asked: none of the nine is theirs`);
}
// The operator was in that list until 10 Dec 2026, and is asked for one
// thing now: a colour's name, the one box in the nine that is theirs.
is(efYellow({ ...efBare, gauge: '', colorways: [{ name: '' }], details: '' }, 'operator'), ['bom'],
   'the operator is asked for the one box that is theirs: a colour with no name');
is(efYellow({ ...efBare, gauge: '', colorways: [{ name: 'NAVY', bom: [] }], details: '' }, 'operator'), [],
   'and for nothing once it has one');
is(efYellow(efWith({ sizes: efFull().sizes.map((x) => (
  x.size === 'X/L' ? { ...x, pcs_per_box: '' } : x)) }), 'checker', efAllMarks(efFull())),
   ['packaging'], 'pieces per box, a box per size');
is(efYellow(efWith({ sell_000: false, wholesale_price: '' }), 'checker', efAllMarks(efFull())),
   [], 'a price is not asked for a channel the style does not sell on');
is(efYellow(efWith({ sell_sy: true, retail_price: '' }), 'checker', efAllMarks(efFull())),
   ['pricing'], 'and is asked where it does');
is(efYellow(efWith({ sy_sale_price: '', notes: '' }), 'checker', efAllMarks(efFull())),
   [], 'the sale price and the notes are never asked: an empty one is an answer');
is(efYellow({ ...efBare, measurements: [] }, 'operator'), [],
   'and an unmeasured style never lights Packaging for the operator');
is(efWants.sectionWants('measurements', null, { session: efWho('editor') }), false,
   'no form yet is no yellow');

// The mirror. wants.js repeats what the sections paint, so every yellow
// box in a section file has to be one it knows. A `wanted=` or a
// MarkedField added to a section trips the count here, and the fix is to
// teach wants.js the new box, not to change the number.
const efAsks = {
  // The similar styles have boxes of their own beside the loop's.
  MeasurementsSection: 6, BomSection: 2, PackagingSection: 3, ShippingSection: 0,
  PricingSection: 3, YarnSection: 0, OperationsSection: 1, CostingSection: 0,
  CostingInput: 0, SalesforceSyncSection: 0, Blueprint: 0,
};
for (const [name, n] of Object.entries(efAsks)) {
  is((efSrc(name).match(/wanted=\{/g) || []).length, n,
     `${name} asks ${n} time${n === 1 ? '' : 's'}, and wants.js knows each`);
}
for (const name of Object.keys(efAsks)) {
  // Five since 16 Dec 2026 (a322cf4): logo label and details left the
  // yarn section's checked figures.
  // Four, and one on Operations, since 28 Dec 2026: the knitting minutes.
  const checked = { YarnSection: 4, OperationsSection: 1 }[name] || 0;
  is((efSrc(name).match(/<MarkedField /g) || []).length, checked, `${name}: ${checked} checked figures`);
}
const efAsked = (name) => [...efSrc(name).matchAll(/ask\(form\.([a-z_0-9]+),/g)].map((m) => m[1]);
const efAttr = [...efSrc('MeasurementsSection').matchAll(/\n  \['([a-z_]+)', '/g)].map((m) => m[1]);
is(efAttr.length, 7, 'the Index Matrix lists seven attributes');
is([...efAsked('MeasurementsSection'), ...efAttr].sort(), [...efWants.ASKED.measurements].sort(),
   'the Index Matrix’s plain keys are the ones wants.js reads');
is([efAsked('PackagingSection'), efWants.ASKED.packaging], [[], undefined], 'Packaging has none');
is([efAsked('ShippingSection'), efWants.ASKED.shipping], [[], undefined], 'and nor has Shipping');
is(efAsked('PricingSection').sort(), ['retail_price', 'sample_price', 'wholesale_price'],
   'Pricing asks for three prices');
is(efWants.ASKED.pricing, ['sample_price'], 'one of them always');
const efWantsSrc = fs.readFileSync('frontend/src/wants.js', 'utf8');
is(/\(!!form\.sell_000 && blank\(form\.wholesale_price\)\)\n\s*\|\| \(!!form\.sell_sy && blank\(form\.retail_price\)\)/
  .test(efWantsSrc), true, 'and two only where the style sells, as the section does');
is(/wanted=\{sellsWholesale && ask\(form\.wholesale_price,/.test(efSrc('PricingSection'))
   && /wanted=\{sellsSy && ask\(form\.retail_price,/.test(efSrc('PricingSection')), true,
   'which is how the section asks them');
is([...efSrc('YarnSection').matchAll(/<MarkedField \{\.\.\.mark\('([a-z_]+)'\)\}/g)].map((m) => m[1]),
   efWants.MARKED.yarn, 'the yarn section’s seven, in its own order');
for (const [name, form] of [['PackagingSection', 'wanted={ask(r.values[s],'],
  ['PackagingSection', 'wanted={ask(smWeight,'],
  ['MeasurementsSection', 'wanted={ask(form[key], why)}'],
  ['BomSection', 'wanted={ask(cw.name,'], ['BomSection', 'wanted={ask(cw.sub_reason,'],
  ['PackagingSection', 'wanted={ask(x.pcs_per_box,']]) {
  // Twice on the Index Matrix since 29 Dec 2026: the similar styles have
  // boxes of their own, asked for in the same words.
  is(efSrc(name).split(form).length - 1, name === 'MeasurementsSection' ? 2 : 1, `${name} still asks by ${form.slice(8, -1)}`);
}
is(/\{cw\.sub_to && \(\n\s*<Field label="Reason"/.test(efSrc('BomSection')), true,
   'the reason is only drawn on a colour that was substituted');
is(JSON.parse((efSrc('PackagingSection').match(/const POMS = (\[[^\]]*\]);/) || ['', '[]'])[1]
  .replace(/'/g, '"')), efWants.POMS, 'the two points of measure are the grid’s own two');
is(/const mark = marks\?\.find\(\(m\) => m\.section === section && m\.field === field\);/
  .test(fs.readFileSync('frontend/src/components/ui.jsx', 'utf8'))
   && /const confirmed = !!mark && String\(mark\.value\) === String\(value \?\? ''\);/
  .test(fs.readFileSync('frontend/src/components/ui.jsx', 'utf8'))
   && /const confirmed = !!mark && String\(mark\.value\) === String\(value \?\? ''\);/
  .test(efWantsSrc), true, 'confirmed means confirmed at this value, in the box and on the button alike');
// Two steps since 10 Dec 2026, because one box in one shut section is the
// operator's. What it answers is pinned by role, above and further down;
// this is that the question of who is still asked before any other.
is(/if \(!form\) return false;\n  if \(!canEditSections\(session\)\) \{\n(\s*\/\/[^\n]*\n)*\s*return key === 'bom' && canNameColorways\(session\)\n\s*&& \(form\.colorways \|\| \[\]\)\.some\(\(cw\) => blank\(cw\.name\)\);\n  \}/
  .test(efWantsSrc), true,
   'a section this account cannot type in is asked nothing, but for a colour’s name');

// The buttons.
is(/const wanted = SECTIONS\.map\(\(\{ key \}\) => key\)\n\s*\.filter\(\(key\) => sectionWants\(key, form, \{ session, marks \}\)\);/
  .test(efEd), true, 'the editor works the nine out from the form, the account and the marks');
is(/className=\{`tile \$\{section === key \? 'active' : ''\}\$\{wanted\.includes\(key\) \? ' is-wanted' : ''\}`\}/
  .test(efEd), true, 'a tile carries it, in Windows View');
is(/className=\{`dock-tab\$\{section === key \? ' on' : ''\}\$\{wanted\.includes\(key\) \? ' is-wanted' : ''\}`\}/
  .test(efEd), true, 'and a dock tab, in Tablet View');
is((efEd.match(/title=\{wanted\.includes\(key\) \? WAITING : undefined\}/g) || []).length, 3,
   'both say why on hover, and so does the strip under the header (28 Dec 2026)');

// The colours. One yellow: the box's own.
const efBox = (efCss.match(/\.input\.is-wanted \{\n  background: (#[0-9A-F]{6});/) || [])[1];
is(efBox, '#FFFF00', 'the box is #FFFF00');
is(new RegExp(`\\.tile\\.is-wanted,\\n\\.tile\\.is-wanted:hover \\{\\n  background: ${efBox}; border-color: #E0C200; color: var\\(--text\\);`)
  .test(efCss), true, 'a tile with a yellow box in its section is the same yellow, hovered or not');
is(new RegExp(`\\.tile\\.active\\.is-wanted,\\n\\.tile\\.active\\.is-wanted:hover \\{\\n  background: var\\(--primary\\); border-color: ${efBox}; color: ${efBox};\\n  box-shadow: inset 0 0 0 2px ${efBox};`)
  .test(efCss), true, 'the tile you are on keeps its dark slab and takes the yellow as ink and a frame');
is(efCss.indexOf('.tile.active {') < efCss.indexOf('.tile.is-wanted,'), true,
   'written after the plain active tile, which it has to out-rank');
is(new RegExp(`\\.dock-tab\\.is-wanted \\{\\n  background: rgba\\(255, 255, 0, 0\\.14\\); color: ${efBox};\\n  box-shadow: inset 0 0 0 2px ${efBox};`)
  .test(efCss), true, 'on the dock it is yellow ink and an outline');
is(new RegExp(`\\.dock-tab\\.on\\.is-wanted \\{\\n  background: ${efBox}; color: var\\(--band-dark\\); box-shadow: none;`)
  .test(efCss), true, 'and the slab itself on the tab you are in');
is(efCss.indexOf('.dock-tab.on {') < efCss.indexOf('.dock-tab.is-wanted {')
   && efCss.indexOf('.dock-tab:active {') < efCss.indexOf('.dock-tab.is-wanted {'), true,
   'after the plain tab’s own rules');
// The price box is one step inside its field, behind the $. The yellow
// walked past it until 10 Dec 2026: Pricing asked for three prices and
// painted none, which showed the day its button went yellow.
const efUi = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
is(/<div className=\{`price-input\$\{rest\.disabled \? ' is-disabled' : ''\}`\}>\n\s*<span className="currency">\$<\/span>\n\s*<input className="input"/
  .test(efUi), true, 'a price box sits inside .price-input, after its $');
is(/\.field\.is-wanted > \.price-input > \.input,\n\.input\.is-wanted \{\n  background: #FFFF00;/
  .test(efCss), true, 'and the yellow reaches it there');
is((efSrc('PricingSection').match(/<PriceInput /g) || []).length, 4,
   'four price boxes on Pricing, three of them asked for');
// A shut section has no yellow in it — or its button would be lying by
// saying nothing.
is(/\.sec-body:disabled \.field\.is-wanted \.input,\n\.sec-body:disabled \.field\.marked\.is-wanted \.input,\n\.sec-body:disabled \.input\.is-wanted \{\n  background: var\(--inset\); border-color: var\(--border\);/
  .test(efCss), true, 'a box in a shut section keeps the grey, a Combo’s included');
is(efCss.indexOf('.input.is-wanted {\n  background: #FFFF00') < efCss.indexOf('.sec-body:disabled .field.is-wanted .input,'),
   true, 'said after the yellow, so it is the last word');

// ---- a colour's yarn lines: entered, then checked ----
// Asked for on 10 Dec 2026: "for the BOM section when the Colorways has no
// yarn line, mark it as Yellow. when entered, it goes white. then later
// for checker, it goes yellow."
console.log('\n-- a colour\u2019s yarn lines are entered, then checked --');
const { bomKey, bomSignature, bomState } = efWants;
const byLine = [{ yarn: 'YCA BLACK - 001', percent: 60, ends: 2, component: 'body' },
  { yarn: 'YST NAVY - 204', percent: 40, ends: 1, component: '' }];
const byCw = (patch = {}) => ({ name: 'BLACK', bom: byLine, ...patch });
const byMark = (cw, patch = {}) => ({ section: 'bom', field: bomKey(cw),
  value: bomSignature(cw.bom), confirmed_by: 'wayan', ...patch });
// What a list says, as one text.
is(bomSignature(byLine), 'YCA BLACK - 001|60|2|body\nYST NAVY - 204|40|1|',
   'a list reads as its yarns, in order, with what a save keeps of each');
is(bomSignature([]), '', 'no lines is nothing');
is(bomSignature(null), '', 'and so is no list at all');
is(bomSignature([{ yarn: '', percent: 50, ends: 2 }, { yarn: '   ' }]), '',
   'a line with no yarn picked is nothing either: a save drops it');
is(bomSignature([{ yarn: '', percent: 1 }, ...byLine]), bomSignature(byLine),
   'so a blank line among the others changes nothing');
is(bomSignature([{ yarn: ' yca black - 001 ', percent: '60.0', ends: '2', component: 'BODY' },
  { yarn: 'YST NAVY - 204', percent: '40', ends: 1, component: null }]), bomSignature(byLine),
   'typed or read back from the server, the same list is the same text');
is(bomSignature([...byLine].reverse()) === bomSignature(byLine), false,
   'the order counts: it is the slot');
is(bomSignature(byLine.map((l, i) => (i ? l : { ...l, percent: 61 }))) === bomSignature(byLine), false,
   'a changed percentage is a changed list');
is(bomSignature(byLine.map((l, i) => (i ? l : { ...l, ends: 3 }))) === bomSignature(byLine), false,
   'and a changed end count');
is(bomSignature(byLine.map((l, i) => (i ? l : { ...l, component: 'sleeve' }))) === bomSignature(byLine), false,
   'and a yarn moved to another part of the garment');
is(bomSignature(byLine.map((l) => ({ ...l, note: 'x' }))), bomSignature(byLine),
   'a note is not stored, so it is not part of what was checked');
is(bomSignature([{ yarn: 'A', percent: 0, ends: '' }]), 'A|0||',
   '0 is a figure and an empty box is not');
is(bomKey({ name: '  breaker white ' }), 'BREAKER WHITE',
   'a mark is filed under the colour\u2019s name, as every screen spells it');
is(bomKey({}), '', 'and a colour with no name has nowhere to file one');
// The four states, by who is looking. Yellow is "wanted".
const byStates = (cw, marks) => ['editor', 'checker', 'operator', 'guest']
  .map((role) => bomState(cw, efWho(role), marks));
is(byStates(byCw({ bom: [] }), []), ['wanted', 'wanted', 'empty', 'empty'],
   'no yarn line: yellow for the two accounts that fill sections in');
is(byStates(byCw({ bom: [{ yarn: '', percent: '', ends: '', note: '' }] }), []),
   ['wanted', 'wanted', 'empty', 'empty'], 'a line drawn and no yarn picked is still none');
is(byStates(byCw(), []), ['entered', 'wanted', 'entered', 'entered'],
   'entered: white for the data entry account, yellow for the checking one');
is(byStates(byCw(), [byMark(byCw())]), ['confirmed', 'confirmed', 'confirmed', 'confirmed'],
   'confirmed: grey for everybody');
is(byStates(byCw({ bom: byLine.slice(0, 1) }), [byMark(byCw())]),
   ['entered', 'wanted', 'entered', 'entered'],
   'a line taken off since the check: it wants a look again');
is(byStates(byCw(), [byMark(byCw(), { section: 'yarn' })])[1], 'wanted',
   'a check filed under another section is not a check on this list');
is(byStates(byCw(), [byMark(byCw({ name: 'NAVY' }))])[1], 'wanted',
   'nor is one on another colour');
is(byStates(byCw({ name: 'black ' }), [byMark(byCw())])[1], 'confirmed',
   'the name is matched the way it is stored, whatever case it was typed in');
is(byStates(byCw({ name: '' }), [byMark(byCw({ name: '' }))])[1], 'wanted',
   'a colour with no name cannot be confirmed: there is nothing to file it under');
is(byStates(byCw({ bom: [] }), [byMark(byCw({ bom: [] }))]), ['wanted', 'wanted', 'empty', 'empty'],
   'and nothing entered cannot be confirmed, whatever a stale mark says');
is(byStates(byCw(), null)[1], 'wanted', 'marks still on their way read as none');
// And the section's button follows the same function.
const byForm = (colorways) => efWith({ colorways });
// The nine yarn figures confirmed, so these lines read the BOM alone. One
// mark per colour, as the table's key allows.
const byYarnMarks = efAllMarks(efFull()).filter((m) => m.section === 'yarn');
is(efYellow(byForm([byCw(), byCw({ name: 'NAVY', bom: [] })]), 'editor'), ['bom'],
   'one colour with no yarn line lights the BOM for the data entry account');
is(efYellow(byForm([byCw(), byCw({ name: 'NAVY' })]), 'editor'), [],
   'every colour entered: the BOM goes plain for it');
is(efYellow(byForm([byCw(), byCw({ name: 'NAVY' })]), 'checker', byYarnMarks),
   ['bom'], 'and lights for the checking account, which has two lists to look at');
is(efYellow(byForm([byCw(), byCw({ name: 'NAVY' })]), 'checker',
  [...byYarnMarks, byMark(byCw()), byMark(byCw({ name: 'NAVY' }))]),
   [], 'until both are confirmed');
is(efYellow(byForm([byCw(), byCw({ name: 'NAVY' })]), 'checker',
  [...byYarnMarks, byMark(byCw())]), ['bom'], 'one of two is not both');
is(efYellow(byForm([byCw({ bom: [] })]), 'operator'), [],
   'the operator is never asked for a yarn line');

// The section draws from that function rather than from a copy of it.
const byBom = efSrc('BomSection');
is(/import \{ bomKey, bomSignature, bomState \} from '\.\.\/wants\.js';/.test(byBom), true,
   'the BOM section reads the state out of wants.js, so the button and the boxes share it');
is(/cwPast = null, cwLink = null,\n  marks = null, session = null, onConfirm = null,\n  yarnsShut = false \}\) \{/.test(byBom), true,
   'and is handed the marks, the account and the confirm');
is(/const yarns = bomState\(cw, session, marks\);\n\s*const yarnsIn = bomSignature\(cw\.bom\);\n\s*const yarnsKey = bomKey\(cw\);/
  .test(byBom), true, 'one state per colour, with the text and the key it is confirmed under');
is(/const turn = yarns !== 'wanted' \? ''\n\s*: \(yarnsIn \? ' bom-wants-check' : ' bom-wants-yarn'\);/.test(byBom), true,
   'yellow is one of two things: nothing entered, or entered and unchecked');
is(/className=\{`cw-block\$\{turn\}\$\{yarns === 'confirmed' \? ' bom-checked' : ''\}`\}>/.test(byBom), true,
   'and the colour\u2019s card carries which');
is(/className=\{`btn-chip\$\{yarns === 'wanted' && cw\.bom\.length === 0 \? ' is-wanted' : ''\}`\}/.test(byBom), true,
   'with no line at all, the button that makes one is the yellow thing');
is(/\{onConfirm && yarnsIn && yarnsKey \? \(\n\s*<button type="button" className="mark-go"/.test(byBom), true,
   'Confirm is offered to whoever was handed it, on a list with something in it and a name to file it under');
is(/onClick=\{\(\) => onConfirm\(yarnsKey,\n\s*yarns === 'confirmed' \? null : yarnsIn, true, 'bom'\)\}>/.test(byBom), true,
   'it confirms the list as it reads now, under the bom section, and a second press takes it off');
is(/\) : \(yarns === 'confirmed' \? \(\n\s*<span className="mark-done" title=\{`Confirmed by \$\{yarnsMark\.confirmed_by\}`\}>/
  .test(byBom), true, 'everybody else is told who checked it');
is((byBom.match(/bomState\(/g) || []).length, 1, 'the state is worked out in one place in the section');
is(/const confirmField = async \(field, value, track = true, section = 'yarn'\) => \{/.test(efEd), true,
   'the editor\u2019s confirm takes the section as its fourth argument');
// The server has to take a mark for the section, or Confirm answers 400.
const byRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/^MARKABLE_SECTIONS = \("yarn", "sku", "bom", "operations", "measurements"\)$/m.test(byRepo), true,
   'the server takes a mark under bom');
// The part of the garment has to survive a reload, or a list confirmed
// with parts on it reads as edited the next time the style is opened —
// and, before 10 Dec 2026, the next Save wrote every part away.
is(/bom: \(cw\.bom \|\| \[\]\)\.map\(\(b\) => \(\{\n\s*yarn: b\.yarn \?\? '', percent: b\.percent \?\? '', ends: b\.ends \?\? '', note: b\.note \?\? '',\n[\s\S]{0,400}?component: b\.component \?\? '',\n\s*\}\)\),/
  .test(efEd), true, 'a yarn line keeps its part of the garment when the style is opened');
// The colours.
is(new RegExp(`\\.cw-block\\.bom-wants-yarn \\.bom-row \\.combo \\.input,\\n\\.cw-block\\.bom-wants-check \\.bom-row \\.input \\{\\n  background: ${efBox}; border-color: #E0C200;`)
  .test(efCss), true, 'nothing entered: the yarn box. Entered and unchecked: every box of the list. The box\u2019s own yellow');
is(new RegExp(`\\.btn-chip\\.is-wanted,\\n\\.btn-chip\\.is-wanted:hover \\{\\n  background: ${efBox}; color: var\\(--text\\);`)
  .test(efCss), true, 'and the button, hovered or not');
is(/\.cw-block\.bom-checked \.bom-row \.input \{\n  background: transparent; border-color: var\(--border-strong\);/
  .test(efCss), true, 'a checked list sinks into its card');

// ---- gauge and content on the SKU strip ----
// Asked for on 10 Dec 2026, with a picture of the folded strip and a red
// box round its third and fourth cells: "also highlight yellow this when
// empty. content also editable by the editor. so Gauce and Content in SKU".
//
// Two cells, two rules. The gauge is entered and never confirmed, so it
// is yellow while it is empty and plain once it is in. Content is entered
// and then confirmed, so it has the sections' turns. And content could not
// be typed at all: the cell waited for a list of codes that has no rows,
// because Save wrote NULL for a code it did not know. Save learns it now.
console.log('\n-- gauge and content on the SKU strip --');
const skEd = efEd;
// What is drawn, without the boxes that are commented out.
const skLive = skEd.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const skRoles = ['editor', 'checker', 'operator', 'guest'];

// -- the gauge --
const skGaugeExpr = (skEd.match(/\n  const gaugeState = (.+);\n/) || [])[1] || 'null';
const skGauge = new Function('gaugeBlank', 'mayEditCode', `return ${skGaugeExpr};`);
is(skGauge(true, true), 'wanted', 'an empty gauge asks whoever can type it');
is(skGauge(false, true), 'entered',
   'once it is in it asks nothing — nobody confirms a gauge, so there is no second turn');
is(skGauge(true, false), 'empty', 'an account that cannot type it is not asked');
is(skGauge(false, false), 'entered', 'and reads a gauge that is there as plain');
const skBlankExpr = (skEd.match(/\n  const gaugeBlank = (.+);\n/) || [])[1] || 'null';
const skBlank = new Function('form', `return ${skBlankExpr};`);
is([{ gauge_code: '' }, { gauge_code: null }, {}, { gauge_code: '3' }, { gauge_code: '0' }, { gauge_code: 0 }]
  .map(skBlank), [true, true, true, false, false, false],
   'empty is blank or missing; a character typed is an answer, and 0 is a character');
is(/<span className=\{`strip-cell strip-mark is-\$\{gaugeState\}`\}\n\s*title="Gauge code">\n\s*<Combo value=\{form\.gauge_code\}/
  .test(skLive), true, 'the folded strip draws it on the cell');
is(/<div className=\{`sku-part strip-mark is-\$\{gaugeState\}`\}>\n\s*<Combo value=\{form\.gauge_code\} onChange=\{field\('gauge_code'\)\}/
  .test(skLive), true, 'and the open card on its own');
is((skLive.match(/is-\$\{gaugeState\}/g) || []).length, 2,
   'the strip is drawn twice, and both drawings carry it');
is(/<span className="strip-cell is-read" title="Gauge code">/.test(skLive), true,
   'the read chip carries no mark: it cannot be typed in, so it asks nothing');

// -- content: whose turn it is, list or no list --
const skBody = cut(skEd, '  const contentFilled = ', '  /* Typed in upper case');
const skContent = new Function('form', 'marks', 'session', 'cellState',
  `${skBody}\n  return { contentFilled, contentConfirmed, contentState };`);
const skSay = (role, code, marks = []) => skContent(
  { content_code: code }, marks, efWho(role), efSess.cellState).contentState;
const skYes = (value, section = 'sku') => [
  { section, field: 'content_code', value, confirmed_by: 'wayan' }];
is(skRoles.map((r) => skSay(r, '')), ['wanted', 'wanted', 'empty', 'empty'],
   'an empty content cell asks both accounts that can type it, and neither that cannot');
is(skRoles.map((r) => skSay(r, null)), ['wanted', 'wanted', 'empty', 'empty'],
   'a style that has never had one reads the same as one that was cleared');
is(skRoles.map((r) => skSay(r, 'C')), ['entered', 'wanted', 'entered', 'entered'],
   'entered: white for the account that typed it, and the checker’s turn');
is(skRoles.map((r) => skSay(r, 'C', skYes('C'))),
   ['confirmed', 'confirmed', 'confirmed', 'confirmed'], 'confirmed: grey for everybody');
is(skSay('checker', 'CPE', skYes('C')), 'wanted',
   'a code edited since is not the one that was confirmed');
is(skSay('editor', '', skYes('')), 'wanted',
   'nothing cannot be confirmed: an empty cell with a yes on it would be grey, and empty is what the strip asks for');
is(skSay('editor', 'C', skYes('C', 'yarn')), 'entered',
   'a yes filed under another section is not this cell’s');
is(skBody.includes('contentCodes') || skBody.includes('meta'), false,
   'and none of it looks at the list of codes — the cell asks whether or not there is one');
is(/hasContentCodes|No content codes have been loaded/.test(skEd), false,
   'no cell waits for a list any more, or says it is waiting');

// -- content: a box --
is(/\{mayEditCode \? \(\n\s*<span\n\s*className=\{`strip-cell strip-mark is-\$\{contentState\}`\}\n\s*title="Content code">\n\s*<Combo value=\{form\.content_code\} onChange=\{setContentCode\}\n\s*options=\{meta\?\.contentCodes \|\| \[\]\} \/>/
  .test(skLive), true,
   'on the folded strip it is a box for whoever fills the sections in, and for nothing else');
is(/<div className=\{`sku-part strip-mark is-\$\{contentState\}`\}>\n\s*<Combo value=\{form\.content_code\} onChange=\{setContentCode\}\n\s*options=\{meta\?\.contentCodes \|\| \[\]\}\n\s*disabled=\{!mayEditCode\} title=\{CODE_LOCK\.content\} \/>/
  .test(skLive), true, 'on the open card it is shut by who is looking, and by nothing else');
is((skLive.match(/<Combo value=\{form\.content_code\}/g) || []).length, 2,
   'two drawings, two boxes');
// What makes an empty list typeable: a Combo takes a value that is not on
// its list unless it is told not to, and neither of these is told.
is(/export function Combo\(\{ value, onChange, options = \[\], placeholder,\n\s*allowNew = true,/
  .test(efUi), true, 'a Combo takes a value that is not on its list');
is(/onChange=\{\(e\) => \{ setQuery\(e\.target\.value\); setOpen\(true\); if \(allowNew\) onChange\(e\.target\.value\); \}\}/
  .test(efUi), true, 'as it is typed, without having to be picked');
// In upper case, because that is how it is kept: a "c" confirmed and read
// back as "C" would be an edit nobody made.
const skSetExpr = (skEd.match(/\n  const setContentCode = (.+);\n/) || [])[1] || 'null';
const skWrote = [];
const skSet = new Function('field', `return ${skSetExpr};`)(
  (k) => (v) => { skWrote.push([k, v]); });
['cpe', 'C', 'Ype', '', null, undefined].forEach((v) => skSet(v));
is(skWrote, [['content_code', 'CPE'], ['content_code', 'C'], ['content_code', 'YPE'],
  ['content_code', ''], ['content_code', ''], ['content_code', '']],
   'typed in upper case, through field — so Save, the unsaved-work prompt and ⌘Z see it — and clearing it clears it');
is((skLive.match(/field\('content_code'\)/g) || []).length, 1,
   'and that is the only place the code is written from');

// -- and nothing grey in an empty cell --
// Asked for the same day, once the yellow was on screen: "let's not put
// place holder there … like C and number 3 in the Content Gauce". A grey C
// on a yellow box reads as a code somebody typed.
const skBoxes = [...skLive.matchAll(/<Combo value=\{form\.(content_code|gauge_code)\}[\s\S]*?\/>/g)];
is(skBoxes.map((m) => m[1]), ['content_code', 'gauge_code', 'content_code', 'gauge_code'],
   'four boxes: the two cells, in the two drawings');
is(skBoxes.filter((m) => /placeholder/.test(m[0])).map((m) => m[1]), [],
   'and none of them suggests an answer');
is(/<span\n\s*className=\{`strip-cell strip-mark is-\$\{contentState\}`\}\n\s*title="Content code">/.test(skLive)
  && /<span className=\{`strip-cell strip-mark is-\$\{gaugeState\}`\}\n\s*title="Gauge code">/.test(skLive),
   true, 'what each cell is, is on its tooltip');
is(/<span className="sku-cap">Content<\/span>/.test(skLive)
  && /<span className="sku-cap">Gauge<\/span>/.test(skLive), true,
   'and under it on the open card');

// -- the server keeps a code it has not seen --
const skSave = cut(byRepo, '    if "content_code" in payload:',
                   '    # The yarn price drives material cost');
is(/^    if "content_code" in payload:\n        code = _clean\(payload\.get\("content_code"\)\)\n        values\["content_code_id"\] = \(\n            get_or_create\(cur, "content_codes", "code", code\.upper\(\)\)\n            if code else None\)\n$/
  .test(skSave), true,
   'a typed code is found, or made if it is not there, in upper case; a blank clears the style’s');
is(/SELECT id FROM content_codes WHERE/.test(byRepo), false,
   'nothing looks a code up and writes NULL when it is missing any more');
is(/where = f"lower\(btrim\(\{column\}\)\) = lower\(btrim\(%s\)\)"/.test(byRepo), true,
   'found whatever its case and the spaces round it, so one code is one row');
// A code half typed is not learned: the costing preview runs the save on
// every pause in typing, and puts all of it back.
const skCost = fs.readFileSync('backend/app/costing.py', 'utf8');
is(/repo\.write_style\(cur, payload, style_id\)\n\s*out = _style\(cur, style_id\)\n\s*finally:\n\s*conn\.rollback\(\)/
  .test(skCost), true, 'the preview runs the same save and rolls it back, so only a code that was saved is learned');
// When the real list is loaded it has to meet a learned code, not collide
// with it.
const skSeed = fs.readFileSync('backend/scripts/seed_s27.py', 'utf8');
is(/"INSERT INTO content_codes \(code, description, material_family,"\n\s*" duty_category_id\) VALUES \(%s,%s,%s,%s\)"\n\s*" ON CONFLICT \(code\) DO UPDATE SET description = EXCLUDED\.description,"/
  .test(skSeed), true, 'the seed fills a learned code in, by its code');
const skCodes = [...cut(skSeed, 'CONTENT = [', 'BOXES = [').matchAll(/\("([^"]+)", "/g)]
  .map((m) => m[1]);
is(skCodes.length, 11, 'eleven codes in the book');
is(skCodes.filter((c) => c !== c.toUpperCase()), [],
   'all of them upper case, which is the spelling a learned one is kept in');
// And the account that types them is allowed to save them.
is(['content_code', 'gauge_code'].filter((k) => !efOwned.includes(k)), [],
   'both cells are the sections’ to save');

// ---- the yarn chips stand in the season's order ----
// Asked for on 10 Dec 2026, with a picture of the bar reading COTTON
// MERCER GRASSY POODLE: "for season that starts with F, the order should
// be Grassy Cotton Poodle Mercer". Nothing was said of any other season,
// so every other season keeps the order it had.
console.log('\n-- the yarn chips stand in the season\u2019s order --');
const { YARN_KINDS_FALL, yarnKindsFor } = await import('../src/yarn.js');
const yfWords = (season) => yarnKindsFor(season).map((k) => YARN_LABEL[k]);
is(yfWords('F26'), ['GRASSY', 'COTTON', 'POODLE', 'MERCER'],
   'a fall season reads grassy, cotton, poodle, mercer');
is(['F25', 'F26', 'F27', 'F28'].every((s) => yarnKindsFor(s) === YARN_KINDS_FALL), true,
   'every fall season in the book, not one of them');
is(yfWords('S27'), ['COTTON', 'MERCER', 'GRASSY', 'POODLE'],
   'a spring season is as it was');
is(['S25', 'S26', 'S27', 'S28'].every((s) => yarnKindsFor(s) === YARN_KINDS), true,
   'every spring season in the book');
is(yarnKindsFor('f26') === YARN_KINDS_FALL, true,
   'a code typed small into a link is still fall');
is(yarnKindsFor(' F26 ') === YARN_KINDS_FALL, true, 'and one with a space round it');
is([null, undefined, '', 'X1', 'SF26', 26].map((s) => yarnKindsFor(s) === YARN_KINDS),
   [true, true, true, true, true, true],
   'no season, or one that does not START with F, keeps the old order');
is([...YARN_KINDS_FALL].sort(), [...YARN_KINDS].sort(),
   'the same four yarns either way: chips moved, none added or dropped');
is(YARN_KINDS_FALL.length, new Set(YARN_KINDS_FALL).size, 'and none twice');
is(yarnKept(book, YARN_KINDS_FALL).map((r) => r.id), [1, 2, 3, 4, 5],
   'so all four lit is still the whole season');
is(YARN_KINDS, ['cotton', 'mercer', 'grassy', 'poodle'],
   'and the first list was not edited to make the second');
// On the page: the bar asks with the season it already has.
const yfMx = fs.readFileSync(new URL('../src/pages/Matrix.jsx', import.meta.url), 'utf8');
is(/import \{[^}]*\byarnKindsFor\b[^}]*\} from '\.\.\/yarn\.js';/.test(yfMx), true,
   'Matrix.jsx takes the rule from yarn.js');
is(/\bYARN_KINDS\b/.test(yfMx.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')), false,
   'and reads no list of its own beside it');
is((yfMx.match(/yarnKindsFor\(/g) || []).length, 1, 'asked once, where the chips are drawn');
is(/const season = useSeason\(\);/.test(yfMx), true,
   'with the season the page is already showing');
is(/key: kind,\n\s*label: YARN_LABEL\[kind\],/.test(yfMx), true,
   'each tick keyed by its yarn, so a ticked one stays ticked when the order changes');

// ---- the view switch on every page ----
// Asked for on 10 Dec 2026: "put the Swtich Windows View / Tablet View on
// every page". It was on the front door alone. Every other screen shares
// one corner — undo, redo, who is signed in — so the switch went into
// that, as two pictures without the words.
console.log('\n-- the view switch on every page --');
const vsSw = fs.readFileSync('frontend/src/components/ViewSwitch.jsx', 'utf8');
const vsBr = fs.readFileSync('frontend/src/components/BandRight.jsx', 'utf8');
const vsHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const vsApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
const vsCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const vsLive = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

// The switch has a second form.
is(/export default function ViewSwitch\(\{ compact = false \}\) \{/.test(vsSw), true,
   'the switch is the worded one unless it is asked to be compact');
is(/className=\{`view-switch\$\{compact \? ' is-compact' : ''\}`\}/.test(vsSw), true,
   'and compact is a class on the same element, not a second component');
is((vsSw.match(/onClick=\{\(\) => writeView\(key\)\}/g) || []).length, 1,
   'one way of choosing a view, whichever form it is drawn in');
is(/aria-label=\{label\} title=\{label\}/.test(vsSw), true,
   'each half still carries its name, which is all a picture has to say it with');

// The corner draws it.
is(/import ViewSwitch from '\.\/ViewSwitch\.jsx';/.test(vsBr), true,
   'the corner imports the switch');
is(/export default function BandRight\(\{ viewSwitch = true \}\) \{/.test(vsBr), true,
   'and draws it unless told not to — so a screen built later has it too');
is(/\{viewSwitch && <ViewSwitch compact \/>\}/.test(vsBr), true,
   'in its compact form');
is((vsLive(vsBr).match(/<ViewSwitch\b/g) || []).length, 1, 'once');
is(/summary/i.test(vsBr), false, 'and no season summary beside it: that is a card on the front door since 31 Dec 2026');
const vsCorner = cut(vsBr, '<div className="band-right">', '<Account />');
is(vsCorner.indexOf('<ViewSwitch compact />') < vsCorner.indexOf('className="band-undo"'), true,
   'before undo and redo, with the name last as it always was');
is(vsCorner.indexOf('<ViewSwitch compact />') > 0, true, 'and inside the one element that is the corner');

// Every screen, by way of the corner.
const vsPages = fs.readdirSync('frontend/src/pages').filter((f) => f.endsWith('.jsx'));
const vsInner = vsPages.filter((f) => f !== 'Login.jsx' && f !== 'Home.jsx');
// Nineteen since 28 Dec 2026: the one for an address with nothing at it, and
// the one for a matrix not built yet.
// Twenty since 29 Dec: Master Data. Twenty-one since 31 Dec: the graph.
// Twenty-three since 2 Jan 2027: Photo Station's downloads, and connecting it.
is(vsInner.length, 23, 'twenty-three screens behind the door');
for (const f of vsInner) {
  const src = vsLive(fs.readFileSync(`frontend/src/pages/${f}`, 'utf8'));
  is((src.match(/<BandRight \/>/g) || []).length >= 1, true,
     `${f} draws the corner whole, switch and all`);
  is(/viewSwitch=/.test(src), false, `${f} does not turn the switch off`);
}
// And every route is one of those screens, so none is reached without it. An
// old address that only sends you on draws none.
const vsRoutes = [...vsApp.matchAll(/<Route path="[^"]+" element=\{<(\w+)/g)]
  .map((m) => m[1]).filter((name) => name !== 'Navigate');
is(vsRoutes.length >= 15, true, 'every route was read');
is((vsApp.match(/<Routes>/g) || []).length, 1, 'one set of routes, a guest’s included');
is([...new Set(vsRoutes)].filter((name) => !vsPages.includes(`${name}.jsx`)), [],
   'each route draws a screen from the pages folder');
is([...new Set(vsRoutes)].filter((name) => name !== 'Home' && !vsInner.includes(`${name}.jsx`)), [],
   'and each of them is the door or a screen with the corner');

// The front door keeps the one it had, with its words, and no second one.
const vsHomeLive = vsLive(vsHome);
is((vsHomeLive.match(/<BandRight viewSwitch=\{false\} \/>/g) || []).length, 1,
   'the door’s corner is drawn without a switch');
is(/<BandRight \/>/.test(vsHomeLive), false, 'and not a second time with one');
is((vsHomeLive.match(/<ViewSwitch \/>/g) || []).length, 1,
   'because the door draws its own, worded, where it was asked for');
is(/<ViewSwitch compact/.test(vsHomeLive), false, 'and not the compact one');
const vsLogin = fs.readFileSync('frontend/src/pages/Login.jsx', 'utf8');
is(/BandRight|ViewSwitch/.test(vsLogin), false,
   'the sign-in screen has neither: there is no band on it to hold one');

// Compact is the pictures alone, at any width.
is(/\.view-switch\.is-compact \.view-switch-word \{ display: none; \}/.test(vsCss), true,
   'no words in the corner, however wide the screen');
is(/\.view-switch\.is-compact \.view-switch-btn \{ padding: 0 10px; \}/.test(vsCss), true,
   'each half 37px across');
is(/\.view-switch\.is-compact \{ margin-right: -6px; \}/.test(vsCss), true,
   'and 4px from its neighbour, not the corner’s 10');
is(/\.view-switch\.is-compact[^{]*\{[^}]*display: none/.test(
  vsCss.replace(/\.view-switch\.is-compact \.view-switch-word \{ display: none; \}/, '')), false,
   'the compact switch itself is hidden nowhere');
is(/@media print \{ \.view-switch \{ display: none !important; \} \}/.test(vsCss), true,
   'except on paper, like the worded one');

// Room for it. The pill: two halves of a 17px picture and 10px either
// side, 2px between them, 2px of padding and 1px of border all round.
const vsPill = 2 * (17 + 2 * 10) + 2 + 2 * 2 + 2 * 1;
is(vsPill, 82, 'the compact switch is 82px across');
is(/\.band \.band-row:first-child \{ padding-right: 370px; \}/.test(vsCss), true,
   'the first row keeps 370px clear');
// EN / ID joined it on 25 Dec 2026: two 28px halves, and 10 to its neighbour.
const vsLang = 2 * 28 + 2 + 2 * 2 + 2 * 1;
// Undo and redo are 32px each inside a 1px border; the longest of the four
// names — OPERATOR — draws a 132px chip. Measured in a browser, not guessed.
// 42, with gaps of 10 and 16, until 30 Dec 2026, when the corner closed up
// for the season summary, which was here for a day.
const vsUndo = 2 * 32 + 2;
is(/\.band-undo-btn \{[^}]*width: 32px;/.test(vsCss) && !/band-sum/.test(vsCss),
   true, 'undo and redo are 32px each');
is(vsLang + 4 + vsPill + 4 + vsUndo + 10 + 132 + 8, 370,
   'which is the language, the view, undo and redo, the longest name, the gaps between, and 8px clear');
is(/\.home-bar \.band-row:first-child \{ padding-right: 284px; \}/.test(vsCss), true,
   'the door’s row keeps 284, its corner having no view switch in it');
is(vsLang + 4 + vsUndo + 10 + 132 + 8, 284, 'the same sum without the view');
is(/@media \(max-width: 1560px\) \{[\s\S]{0,700}\.band \.acct-name \{ display: none; \}\s*\.band \.band-row:first-child \{ padding-right: 296px; \}/.test(vsCss),
   true, 'on a narrower screen the name makes the room, and the row is as wide as it was');
is(vsCss.indexOf('.home-bar .band-row:first-child { padding-right: 284px; }')
   > vsCss.indexOf('.band .band-row:first-child { padding-right: 370px; }'), true,
   'written after the general rule, which is what lets it win at equal weight');
is(/padding-right: 230px/.test(vsCss), false,
   'and the 230 that was 4px short of that name is gone from both');
is(/:root\[data-view="tablet"\] \.home-bar \.band-row:first-child \{ padding-right: 253px; \}/.test(vsCss),
   true, 'at finger size the door’s row keeps 253: a corner of 231, 14 from the edge, and 8 clear');
// What pays for it.
is(/@media \(max-width: 1600px\) \{\n  \.band:not\(\.home-bar\) \.logo-expand \{ display: none; \}\n\}/
  .test(vsCss), true, 'the wordmark’s long form steps aside under 1600px, behind the door');
is(/@media \(max-width: 860px\) \{\n  \.logo-expand \{ display: none; \}\n\}/.test(vsCss), true,
   'and below 860px everywhere');
is(1600 > 1582, true, 'above the 1582px the editor’s row was measured to need for it');

// On the one light bar that holds the corner, the colours turn round.
is(/\.sheet-bar \.view-switch \{ border-color: var\(--border\); \}/.test(vsCss), true,
   'a border that shows on white');
is(/\.sheet-bar \.view-switch-btn \{ color: var\(--muted\); \}/.test(vsCss), true,
   'pictures in ink');
is(/\.sheet-bar \.view-switch-btn\.on \{ background: var\(--band-dark\); color: #fff; \}/.test(vsCss),
   true, 'and the half in force filled with the pine rather than with white');

// Tablet View. Finger size on the two bars the view redraws, and nowhere
// else — the Matrix's bar keeps controls the height of its undo pill.
is(/:root\[data-view="tablet"\] \.home-bar \.view-switch-btn,\n:root\[data-view="tablet"\] \.ed-band \.view-switch-btn \{ min-height: 38px; padding: 0 14px; \}/
  .test(vsCss), true, 'a 44px control on the door and on the editor');
is(/:root\[data-view="tablet"\] \.view-switch-btn \{/.test(vsCss), false,
   'and no longer on every bar');
is(/:root\[data-view="tablet"\] \.ed-band \.view-switch\.is-compact \.view-switch-btn \{ padding: 0 12px; \}/
  .test(vsCss), true, 'each half 41px across in the editor’s corner');
const vsPillTab = 2 * (17 + 2 * 12) + 2 + 2 * 2 + 2 * 1;
is(vsPillTab, 90, 'so the switch there is 90px');
is(/:root\[data-view="tablet"\] \.ed-band \.band-row:first-child \{ padding-right: 356px; \}/.test(vsCss),
   true, 'and the editor’s row keeps 356px clear');
is(vsPillTab + 10 + 98 + 16 + 134 + 8, 356,
   'the switch, undo and redo, the longest name, the gaps between, and 8px clear of them');
// One line, held upright: the search is what gives.
is(/:root\[data-view="tablet"\] \.ed-band \.style-jump \{ flex: 1 1 124px; min-width: 0; max-width: 236px; \}/
  .test(vsCss), true, 'Go to style grows from 124px to the 236 it was');
is(/:root\[data-view="tablet"\] \.ed-band \.style-jump \.input \{\n  min-height: 44px; min-width: 0; width: 100%; font-size: 1rem;\n  padding-left: 34px; padding-right: 6px;\n\}/
  .test(vsCss), true, 'and its box is as wide as it is given');
is(57 + 90 + 124 + 93 + 3 * 14 <= 800 - 2 * 14 - 356, true,
   'by arithmetic: wordmark, Back, the search at its least and Discard fit beside the corner at 800px');
// And in Windows View on a narrow window, where the band wraps and every
// line gives up the corner's width: the search gives there too.
is(/@media \(max-width: 900px\) \{\n  \.ed-band \.style-jump \{ flex: 1 1 124px; min-width: 0; max-width: 211px; \}\n  \.ed-band \.style-jump \.input \{ min-width: 0; width: 100%; \}\n\}/
  .test(vsCss), true, 'under 900px the desk editor’s search grows from 124px to the 211 it was');
is(83 + 87 + 124 + 66 + 3 * 28 <= 820 - 2 * 20 - 334, true,
   'by arithmetic: wordmark, Back, the search at its least and Save share the first line at 820px');

console.log('\n-- the operator names the colours on the BOM --');
// Asked for on 10 Dec 2026, with the two colour names and "+ Add color" of
// the BOM section framed in red: "all the frame that I put, the Operator has
// Access to. so operator can edit colorway name but can't input/add yarn
// line. Operator can also Add new color way and do link here."
//
// So one section is open to an account in part, which no section was. The
// name, the add and the link are open; the yarn under each colour is shut,
// and so is what was not framed: taking a stored colour off, and its two
// warehouse boxes.
const obSess = await import('../src/session.js');
const obEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const obBom = fs.readFileSync('frontend/src/sections/BomSection.jsx', 'utf8');
const obCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const obRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const obRoutes = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const obWantsSrc = fs.readFileSync('frontend/src/wants.js', 'utf8');
const obCount = (text, piece) => text.split(piece).length - 1;

// -- who --
is(['operator', 'editor', 'checker', 'guest', null]
  .filter((r) => obSess.canNameColorways(efWho(r))), ['operator', 'editor', 'checker'],
   'the operator may name a colour, with the two accounts that always could');
is(obSess.canEditSections(efWho('operator')), false,
   'and the BOM section is still not the operator’s to fill in');
is(/export const canNameColorways = \(session\) => \(\n  canEditPanel\(session\) \|\| canEditSections\(session\)\);/
  .test(fs.readFileSync('frontend/src/session.js', 'utf8')), true,
   'the answer is made of the two older ones, so a role added to either follows');

// -- the section's button --
const obAsk = (colorways, role, patch = {}) => efYellow(efWith({ colorways, ...patch }), role);
is(obAsk([byCw(), byCw({ name: '' })], 'operator'), ['bom'],
   'one colour without a name lights the BOM button for the operator');
is(obAsk([byCw({ name: null })], 'operator'), ['bom'], 'null is no name either');
is(obAsk([byCw()], 'operator'), [], 'every colour named: nothing is asked');
is(obAsk([], 'operator'), [], 'no colour at all is not a colour without a name');
is(obAsk([byCw({ bom: [] })], 'operator'), [],
   'a colour with no yarn asks the operator for nothing: the yarn is not theirs');
is(obAsk([byCw({ sub_to: 'NAVY', sub_reason: '' })], 'operator'), [],
   'nor does a substitution without its reason');
is(obAsk([byCw({ name: '' })], 'operator', { gauge: '', wholesale_price: '', ship_via: '' }),
   ['bom'], 'and no other section is lit, whatever is empty in it');
is(obAsk([byCw({ name: '' })], 'guest'), [], 'a guest is still asked nothing');
is(obAsk([byCw({ name: '' })], null), [], 'nor is nobody');
is(obAsk([byCw({ name: '' })], 'editor').includes('bom'), true,
   'the data entry account is asked as it always was');
is(/import \{ canConfirm, canEditSections, canNameColorways, cellState \} from '\.\/session\.js';/
  .test(obWantsSrc), true, 'the button asks session.js who, as the screen does');

// -- the editor --
is(/f\.colorways = \(s\.colorways \|\| \[\]\)\.map\(\(cw\) => \(\{\n\s*name: cw\.name,\n(\s*\/\/[^\n]*\n)*\s*was: cw\.name,/
  .test(obEd), true, 'a colour is loaded with the name it is stored under, beside the one in the box');
is(/const payloadOf = \(asDraft\) => \(\{\n\s*\.\.\.form,\n\s*status: asDraft \? 'draft' : 'active',/.test(obEd), true,
   'and a save sends the form whole, so `was` goes with it');
is(/const next = toForm\(saved\);/.test(obEd), true,
   'after a save the form is read back, so `was` is the new stored name');
is(/const mayNameColours = canNameColorways\(session\) && !locked;\n\s*const bomOpen = section === 'bom' && mayNameColours;/
  .test(obEd), true, 'the BOM is open to whoever may name a colour — and only the BOM');
is(obCount(obEd, '<fieldset className="sec-body" disabled={!mayEditSections && !bomOpen}>'), 1,
   'the one fieldset every section is drawn in stays open for it');
is(/\{section === 'bom' && !mayEditSections && !locked && \(\n\s*<div className="sec-locked sec-locked-loose"/
  .test(obEd), true, 'the chip is still drawn for an account that does not fill the BOM in');
is(/\{bomOpen \? ' Yarn lines read only' : ' Read only'\}/.test(obEd), true,
   'and says what is shut: the yarn lines for the operator, all of it for a guest');
is(/yarnsShut: !mayEditSections,/
  .test(cut(obEd, 'const sectionProps = {', 'const Body = {')), true,
   'the section is told the yarn is shut by the same question the fieldset used to ask');

// -- the section --
is(/name: '', was: null, sub_to: ''/.test(cut(obBom, 'const emptyColorway', 'export default function')),
   true, 'a colour added here says it was nothing, rather than leaving the key out');
is(/const addColorway = \(\) => setColorways\(\[\.\.\.colorways,\n\s*yarnsShut \? \{ \.\.\.emptyColorway\(\), bom: \[\] \} : emptyColorway\(\)\]\);/
  .test(obBom), true, 'for the operator a new colour is drawn with no yarn line, like the stored ones with none');
is(/const renameColorway = \(i, name\) =>\n\s*setColorways\(colorways\.map\(\(cw, x\) => \(x === i \? \{ \.\.\.cw, name \} : cw\)\)\);/
  .test(obBom), true, 'renaming keeps everything else the colour carries, `was` with it');
is(/marks = null, session = null, onConfirm = null,\n  yarnsShut = false \}\) \{/.test(obBom), true,
   'shut is something the section is told: left alone, it is the section it always was');
const obOpenTag = '<fieldset className="sec-body cw-yarns" disabled={yarnsShut}>';
is(obCount(obBom, obOpenTag), 2, 'the yarn is shut in two places: the list and the blueprint');
is(obCount(obBom, '<fieldset'), 2, 'and those are the only fieldsets in the section');
is(obCount(obBom, '</fieldset>'), 2, 'each closed once');
// Where each control stands. A control is shut if and only if it is between
// a fieldset's opening and its closing, so this is the rule itself.
const obSpans = [];
for (let at = obBom.indexOf(obOpenTag); at >= 0; at = obBom.indexOf(obOpenTag, at + 1)) {
  obSpans.push([at, obBom.indexOf('</fieldset>', at)]);
}
const obShut = (piece, nth = 0) => {
  let at = -1;
  for (let k = 0; k <= nth; k += 1) at = obBom.indexOf(piece, at + 1);
  if (at < 0) throw new Error(`"${piece}" is no longer in BomSection.jsx`);
  return obSpans.some(([a, b]) => at > a && at < b);
};
for (const [piece, what] of [
  ['onChange={(v) => renameColorway(i, v.toUpperCase())}', 'the colour’s name'],
  ['onClick={addColorway}', '+ Add color'],
  ['<div className="cw-links">', 'the links to past colours'],
  ['className="cw-link-off"', 'Unlink'],
  ['aria-label="Link a past colour"', 'the list of colours to link'],
  ['onClick={() => removeColorway(i)}', 'Remove, which has a rule of its own'],
  ['<Blueprint selected={part}', 'the blueprint drawing'],
]) {
  is(obShut(piece), false, `open: ${what}`);
}
for (const [piece, what] of [
  ['onClick={() => addLine(i)}', '+ yarn line'],
  ['onClick={() => removeLine(i, j)}', 'removing a yarn line'],
  ['onClick={addPartLine}', '+ yarn on a part, on the blueprint'],
  ['Yarns / BOM (same for every size)', 'the yarn list’s heading and its Confirm'],
  ['setColorway(i, { sub_reason: e.target.value })', 'the reason for a substitution'],
]) {
  is(obShut(piece), true, `shut: ${what}`);
}
// Every way of changing a line, wherever it is written.
for (const call of ['setLine(', 'removeLine(', 'addLine(']) {
  const uses = [];
  for (let at = obBom.indexOf(call); at >= 0; at = obBom.indexOf(call, at + 1)) {
    if (!/const \w+ = $/.test(obBom.slice(0, at)) && !/const $/.test(obBom.slice(0, at))) uses.push(at);
  }
  is(uses.length > 0 && uses.every((at) => obSpans.some(([a, b]) => at > a && at < b)), true,
     `every use of ${call.slice(0, -1)} is inside the shut part`);
}
// The two that were not framed.
is(/<button type="button" className="btn-remove"\n\s*disabled=\{yarnsShut && cw\.was != null\}/
  .test(obBom), true, 'a stored colour is not the operator’s to take off; one added in this sitting is');
is(/disabled=\{!allowed \|\| settled \|\| penShut \|\| yarnsShut\}/.test(obBom), true,
   'and a colour’s warehouse boxes stay with the accounts that fill the section in');
is(/: \(yarnsShut\n\s*\? 'Set by the data entry and checking accounts'\n\s*: undefined\)\)/.test(obBom), true,
   'a box shut for that reason alone says so on a hover, and says nothing to anybody else');
is(/\.cw-yarns:disabled \.btn-chip,\n\.cw-yarns:disabled \.icon-btn,\n\.btn-remove:disabled \{ opacity: 0\.4; cursor: not-allowed; \}/
  .test(obCss), true, 'what is shut looks shut beside what is not');
is(/\.btn-remove:disabled:hover \{ background: #fff; \}/.test(obCss), true,
   'and a Remove that is shut does not light up under the pointer');

// -- the server --
// The screen is the courtesy; this is the control. Run against a real style
// in a transaction that is rolled back (scratchpad opbomsrv.py); pinned
// here so the lines it ran against cannot be taken out quietly.
is(obCount(obRoutes, 'keep_yarns=role not in auth.SECTION_WRITERS'), 2,
   'a save by an account that fills no section in keeps the yarn lines, new style or old');
is(/def save_style\(payload: dict, style_id: int \| None = None,\n\s*keep_yarns: bool = False\) -> int:/
  .test(obRepo), true, 'which is asked for, never the default: an import or a script saves as before');
is(/def write_style\(cur, payload: dict, style_id: int \| None = None,\n\s*keep_yarns: bool = False\) -> int:/
  .test(obRepo), true, 'in write_style too');
is(/def renamed_from\(cw: dict, name: str\) -> str \| None:\n\s*was = _clean\(cw\.get\("was"\)\)\n\s*if \(not was or was == name or was not in kept or name in kept\n\s*or was in sent_names or was in claimed\):\n\s*return None\n\s*claimed\.add\(was\)\n\s*return was/
  .test(obRepo), true, 'a rename is honoured only where it cannot be anything else');
is(/was = renamed_from\(cw, name\)\n\s*prior = kept\.get\(was or name\)/.test(obRepo), true,
   'a renamed colour keeps what the stored one carried: photo, pen, band, channel');
is(/if was:\n(\s*#[^\n]*\n)*\s*_record_rename\(cur, style_id, "colorway", was, name\)/.test(obRepo), true,
   'and the rename is written down, so links made to the old name follow it');
is(/if keep_yarns and "colorways" in payload:\n\s*cur\.execute\("""\n\s*SELECT cw\.ws_tag_color, cy\.slot, cy\.yarn_color_id, cy\.percent,\n\s*cy\.ends, cy\.component\n\s*FROM colorway_yarns cy/
  .test(obRepo), true, 'the stored lines are read before the colours they hang off are cleared');
is(/if keep_yarns and \(prior is not None or "was" in cw\):\n\s*for line in yarns_of\.get\(was or name, \[\]\):[\s\S]{0,420}?\n\s*continue\n\s*for slot, line in enumerate\(cw\.get\("bom"\) or \[\], start=1\):/
  .test(obRepo), true, 'they are written back as stored, and the payload’s own lines are not read');
is(/INSERT INTO field_marks \(style_id, section, field, value,[\s\S]{0,200}?FROM field_marks\n\s*WHERE style_id = %s AND section = 'bom' AND field = %s\n\s*ON CONFLICT DO NOTHING/
  .test(obRepo.slice(obRepo.indexOf('\ndef _record_rename(') + 1).split(/\n(?=def )/)[0]), true,
   'the check on a colour’s yarn list follows the colour to its new name');
is(/"DELETE FROM field_marks WHERE style_id = %s"\n\s*" AND section = 'bom' AND field = %s", \(style_id, old_t\.upper\(\)\)/
  .test(obRepo), true, 'and is not left behind under the old one');
is(/^SECTION_COLORWAY_FIELDS = frozenset\(\)$/m.test(efAuth), true,
   'nothing on a colour is struck from the operator’s save: the yarn is kept, not refused');

console.log('\n-- Operations: one box of minutes --');
// "we dont need target and actual. just need one and we dont have to explicit
// mention wether it's actual or a target" (30 Dec 2026). The Actual is on the
// Time Testing page: the server still keeps it, and no save from here may
// touch it.
const atOps = await import('../src/ops.js');
const atSec = fs.readFileSync('frontend/src/sections/OperationsSection.jsx', 'utf8');
const atEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const atCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const atRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const atMigDir = 'backend/migrations/versions';
const atMig = fs.readFileSync(`${atMigDir}/0051_operation_actuals.py`, 'utf8');
const atCount = (text, piece) => text.split(piece).length - 1;

// -- the arithmetic, run --
const atRow = (code, minutes, std = null) => ({ code, minutes, default_minutes: std });
is(atOps.opsTotal([atRow('CEK', 16, 16), atRow('LINK', '30', 26), atRow('FIN', '', '22.00'), atRow('STEAM', 0, 5), atRow('SOSOK', '')]), 68,
   'the total takes the standard for an empty box, and nothing for 0 or for neither');
is([atOps.opsTotal([]), atOps.opsTotal(null)], [0, 0], 'no operations is nothing');
is(atOps.opsTotal([{ ...atRow('LINK', 26), actual_minutes: 99 }]), 26, 'and a timed figure is never in it');
is([atRow('L', 30, 26), atRow('L', '26.0', 26), atRow('L', '', 26), atRow('L', 3)].map(atOps.targetChanged), [true, false, false, false],
   'minutes away from the standard are flagged');

// -- the section --
is(/\b(actual|target)\b/i.test(atSec.slice(atSec.indexOf('export default'))), false, 'neither word is on the screen');
const atGrid = atSec.slice(atSec.indexOf('<div className="ops-grid">'));
is(atCount(atGrid, '<NumberInput'), 1, 'one box to an operation');
is(/aria-label=\{`\$\{o\.name\}, minutes`\}\n\s*onKeyDown=\{down\}\n\s*onChange=\{setMinutes\(o\.code\)\}/.test(atGrid)
   && /\{ \.\.\.o, minutes: v \}/.test(atSec), true, 'which writes what the costing reads');
is(/placeholder=\{\n\s*o\.default_minutes != null \? String\(o\.default_minutes\) : undefined\n\s*\}/.test(atGrid), true,
   'and shows the standard in grey where there is one');
is(/<div>\n\s*\{knitting\}\n\s*<div className="ops-grid">/.test(atSec) && atCount(atSec, '{knitting}') === 2, true,
   'under the knitting minutes, which a style not saved yet can be given too');
is(/<b>\{\(total \+ knit\)\.toFixed\(2\)\} min total<\/b>/.test(atSec), true, 'the total is with the knitting');
is(/const down = \(e\) => \{\n\s*if \(e\.key !== 'Enter'\) return;/.test(atSec)
   && /if \(e\.key !== 'Enter' \|\| e\.defaultPrevented\) return;/.test(atEd), true,
   'Enter goes on to the next operation, and the editor’s own stands down for it');
const atForm = atEd.slice(atEd.indexOf('f.operations = (s.operations'), atEd.indexOf('f.measurements = '));
is(/^\s*actual_minutes:|knit_actuals/m.test(atForm), false, 'the form does not load what was timed, so a save cannot send it');
is(efYellow(efWith({ operations: [{ code: 'LINK', minutes: 26 }, { code: 'QC', minutes: '', default_minutes: 4 }] }), 'checker',
  efAllMarks(efFull())), [], 'and no operation turns the button yellow');

// -- the grid --
is(/\n\.ops-grid \{ display: grid; grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); gap: 10px 28px; \}/.test(atCss), true, 'four columns at its widest');
is([1439, 1099].map((w) => new RegExp(`@media \\(max-width: ${w}px\\) \\{\\n  \\.ops-grid \\{ grid-template-columns: repeat\\((\\d)`).exec(atCss)?.[1]), ['3', '2'], 'then three, then two');
is(/\.ops-(head|col|gap|check|actual)/.test(atCss), false, 'with no caption, shield or gap left over');
is(/\.ops-row input\[type="number"\]::-webkit-inner-spin-button \{ -webkit-appearance: none; margin: 0; \}/.test(atCss)
   && /\.ops-row input\[type="number"\] \{ -moz-appearance: textfield; appearance: textfield; \}/.test(atCss), true,
   'with no spinner taking the room the digits need');
is(/\.ops-name \{ flex: 1 1 auto; min-width: 0;/.test(atCss), true,
   'the name gives way before a box is pushed out of its column');

// -- the server --
// Run against a real style in a transaction that is rolled back (scratchpad
// opssrv.py); pinned here so the lines it ran against cannot go quietly.
const atUp = atMig.slice(atMig.indexOf('def upgrade'), atMig.indexOf('def downgrade'));
is(/revision = "0051_operation_actuals"\ndown_revision = "0050_field_marks"/.test(atMig), true,
   'the migration follows the last one');
is(/CREATE TABLE style_operation_actuals \(\n\s*style_id     bigint NOT NULL REFERENCES styles\(id\) ON DELETE CASCADE,\n\s*operation_id bigint NOT NULL REFERENCES operations\(id\),\n\s*minutes      numeric\(8,2\) NOT NULL,\n\s*PRIMARY KEY \(style_id, operation_id\)\n\s*\)/
  .test(atUp), true, 'one actual per style and operation, gone with the style');
is(/ALTER TABLE|VIEW/.test(atUp), false,
   'and nothing else: not a column on style_operations, where a row is a fact the costing reads');
is(/op\.execute\("DROP TABLE style_operation_actuals"\)/.test(atMig), true, 'it can be taken back');
is(fs.readdirSync(atMigDir).filter((f) => f.endsWith('.py')
  && /style_operation_actuals|actual_minutes/.test(fs.readFileSync(`${atMigDir}/${f}`, 'utf8'))),
   // 0055 names the table only to hang the style lock's trigger on it.
   ['0051_operation_actuals.py', '0055_style_lock.py'], 'no view in any migration reads it');
is(/style_operation_actuals|actual_minutes/.test(fs.readFileSync('backend/app/costing.py', 'utf8')), false,
   'and neither does the costing');
is(/sa\.minutes AS actual_minutes\n\s*FROM operations o\n\s*LEFT JOIN style_operations so\n\s*ON so\.style_id = %s AND so\.operation_id = o\.id\n\s*LEFT JOIN style_operation_actuals sa\n\s*ON sa\.style_id = %s AND sa\.operation_id = o\.id\n\s*ORDER BY o\.sort_order, o\.code\n\s*""", \(style_id, style_id\)\)/
  .test(atRepo), true, 'a style is loaded with each operation’s actual, its own');
is(/    _write_actuals\(cur, style_id, rows, ops\)\n    return stored\n/.test(atRepo), true,
   'the save that writes the targets writes the actuals, and still reports the targets');
is(/if not isinstance\(row, dict\) or "actual_minutes" not in row:\n\s*continue/.test(atRepo), true,
   'a row that does not mention the actual leaves it: an old screen cannot wipe a time test');
is(/actual = _num\(row\.get\("actual_minutes"\)\)\n\s*if actual is None:\n\s*cur\.execute\(\n\s*"DELETE FROM style_operation_actuals"\n\s*" WHERE style_id = %s AND operation_id = %s", \(style_id, op\["id"\]\)\)\n\s*continue/
  .test(atRepo), true, 'blank takes one operation’s figure away, and 0 is not blank');
is(/INSERT INTO style_operation_actuals \(style_id, operation_id, minutes\)\n\s*VALUES \(%s, %s, %s\)\n\s*ON CONFLICT \(style_id, operation_id\) DO UPDATE SET minutes = EXCLUDED\.minutes/
  .test(atRepo), true, 'a correction replaces the figure before');
is(/\("timed operations",\n\s*"SELECT count\(\*\) FROM style_operation_actuals WHERE style_id = %s"\),/.test(atRepo), true,
   'a delete says how many go with the style');
is(atCount(atRepo, 'style_operation_actuals'), 4,
   'read, taken away, written and counted — and not copied: a style carried to another season starts untimed');

// -- the server --
is(/^MARKABLE_SECTIONS = \("yarn", "sku", "bom", "operations", "measurements"\)$/m.test(atRepo), true,
   'the server takes a mark under operations, or Confirm answers 400');

// ---- the IM Sheet: a season the way its IM MASTER workbook is laid out ----
// Asked for on 12 Dec 2026: "we will list it out like the template of IM
// MASTER each season with our proper data ... we will show it like the IM
// excel file where the breakdown each style is percolor and per size."
//
// What can be quietly wrong here is which rows a style takes and in what
// order, and which of the three tables a column is read from — a weight
// read off the style would print one size's figure on all four sizes and
// look entirely plausible.
console.log('\n-- the IM Sheet: one row per size and colour --');
const ims = await import('../src/imsheet.js');
const imsSrc = fs.readFileSync('frontend/src/imsheet.js', 'utf8');
const imsPage = fs.readFileSync('frontend/src/pages/ImSheet.jsx', 'utf8');
const imsPy = fs.readFileSync('backend/app/im_sheet.py', 'utf8');
const imsRoute = fs.readFileSync('backend/app/routers/im_sheet.py', 'utf8');
const imsMain = fs.readFileSync('backend/app/main.py', 'utf8');
const imsApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');
const imsHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const imsCss = fs.readFileSync('frontend/src/styles.css', 'utf8');

// Style 795 of S27, as its workbook has it: four sizes, two colours.
const imsSize = (size, order, pre, pcs) => ({
  size, sort_order: order, variant: 'FAF', pre_wt: pre, pcs_per_box: pcs,
  total_usd: 11 + order, whls: 61, retail: 140, estimated: [], missing: [] });
const imsAlex = {
  id: 1, style_name: 'ALEX STRIPED CREW COTTON', style_number: 795, status: 'active',
  construction: 'MACHINE KNIT', ops: { LINK: 27 },
  sizes: [imsSize('X/S', 1, '0.2160', 26), imsSize('S/M', 2, '0.2400', 24),
          imsSize('M/L', 3, '0.2640', 22), imsSize('X/L', 4, '0.2904', 20)],
  colorways: [
    { ws_tag_color: 'BREAKER WHITE/MYKONOS', whs_channel: '000', yarns: [
      { slot: 1, percent: 97.9339, ends: 1, color: 'YCA BREAKER WHITE - 658' },
      { slot: 2, percent: 2.0661, ends: null, color: 'YCA MYKONOS - 916' }] },
    { ws_tag_color: 'KHAKI/BREAKER WHITE', whs_channel: '000', yarns: [
      { slot: 1, percent: 97.9339, ends: 1, color: 'YCA KHAKI - 749' }] },
  ],
};
// Half entered: a style with a colour and no size, and one with neither.
const imsNoSize = { id: 2, style_name: 'NO SIZE YET', sizes: [], ops: {},
  colorways: [{ ws_tag_color: 'RED', yarns: [] }] };
const imsBareStyle = { id: 3, style_name: 'JUST A NAME', sizes: [], colorways: [], ops: {} };
const imsData = {
  season: { code: 'S27', season_number: 58, cat_code: 'K', style_letter: 'W' },
  operations: [{ code: 'LINK', name: 'Link' }],
  max_slot: 2,
  styles: [imsAlex, imsNoSize, imsBareStyle],
};
const imsRows = ims.expandRows(imsData.styles);
const imsCols = ims.buildColumns(imsData);
const imsAt = (key) => [...ims.FROZEN, ...imsCols].find((c) => c.key === key);
const imsSay = (key, row) => imsAt(key).cell(row);
const imsFirst = (r) => r.cw.ws_tag_color.split('/')[0];

// -- a margin under the season's threshold is red (30 Dec 2026) --
{
  const cols = ims.buildColumns({ season: { min_whls_margin: '0.4650', min_retail_margin: '0.5800' } });
  const low = (key, size) => cols.find((c) => c.key === key).low({ style: {}, size });
  is(low('whls_margin', { margin_whls: '0.4649' }), ['46.49%', '46.5%'], 'under the threshold: red, and it says which');
  is(low('whls_margin', { margin_whls: '0.4650' }), null, 'on the threshold is not under it');
  is(low('retail_margin', { margin_retail_1pc: '0.55' }), ['55.00%', '58.0%'], 'retail has a threshold of its own');
  is(low('whls_margin', { margin_whls: null }), null, 'no margin, no colour');
  is(low('whls_margin', null), null, 'no size, no colour');
  const none = ims.buildColumns({ season: {} }).find((c) => c.key === 'whls_margin');
  is(none.low({ style: {}, size: { margin_whls: '0.01' } }), null, 'a season with no threshold colours nothing');
  is(/r\.min_whls_margin, r\.min_retail_margin/.test(imsPy), true, 'the server sends both thresholds');
  is(/least \? ' is-low' : ''/.test(imsPage) && /tr td\.is-low \{ background/.test(imsCss), true, 'and the cell is drawn red');
}

// -- the rows --
is(imsRows.length, 4 * 2 + 1 + 1, 'sizes times colours, and a row each for the half entered');
is(imsRows.slice(0, 8).map((r) => `${r.size.size} ${imsFirst(r)}`),
   ['X/S BREAKER WHITE', 'X/S KHAKI', 'S/M BREAKER WHITE', 'S/M KHAKI',
    'M/L BREAKER WHITE', 'M/L KHAKI', 'X/L BREAKER WHITE', 'X/L KHAKI'],
   'size on the outside, colour on the inside: the workbook’s own order');
is(new Set(imsRows.map((r) => r.key)).size, imsRows.length, 'every row has a key of its own');
is([imsRows[8].size, imsRows[8].cw.ws_tag_color], [null, 'RED'],
   'a style with no size still takes a row for its colour');
is([imsRows[9].size, imsRows[9].cw], [null, null], 'and a style with neither takes one');
is(ims.expandRows(undefined), [], 'nothing in, nothing out');

// -- what a cell is read from --
is(imsSay('description', imsRows[0]), 'ALEX STRIPED CREW COTTON - X/S',
   'the name and the size in one cell, as the workbook writes it');
is(imsSay('description', imsRows[9]), 'JUST A NAME', 'and the name alone where there is no size');
is(imsRows.slice(0, 8).map((r) => imsSay('pre_wt', r)),
   ['0.216', '0.216', '0.24', '0.24', '0.264', '0.264', '0.2904', '0.2904'],
   'a weight is the SIZE’s: it changes down the sizes and not across the colours');
is(imsRows.slice(0, 8).map((r) => imsSay('pcs', r)), ['26', '26', '24', '24', '22', '22', '20', '20'],
   'so are the pieces in a box');
is(new Set(imsRows.slice(0, 8).map((r) => imsSay('gauge', r))).size, 1,
   'what the garment is, is written again on every row of it');
is(imsRows.slice(0, 2).map((r) => imsSay('c1_color', r)),
   ['YCA BREAKER WHITE - 658', 'YCA KHAKI - 749'], 'a yarn is the COLOUR’s');
is([imsSay('c2_color', imsRows[0]), imsSay('c2_color', imsRows[1])], ['YCA MYKONOS - 916', ''],
   'and a slot a colour does not fill is blank on that colour only');
is(imsSay('c1_pct', imsRows[0]), '97.93%', 'a share is said as a percentage');
is([imsSay('cat', imsRows[0]), imsSay('season_no', imsRows[0]), imsSay('letter', imsRows[0]),
    imsSay('number', imsRows[0])], ['K', '58', 'W', '795'],
   'the code’s parts: three from the season, one from the style');
is([imsAt('op_LINK').label, imsSay('op_LINK', imsRows[0])], ['Link (MIN)', '27'],
   'an operation’s minutes, under its own name, where the season has no labour rate');
is([imsSay('pre_wt', imsRows[8]), imsSay('c1_color', imsRows[9]), imsSay('whls', imsRows[9])],
   ['', '', ''], 'a row with no size or no colour answers blank, and does not throw');
const imsEvery = imsRows.flatMap((r) => [...ims.FROZEN, ...imsCols].map((c) => c.cell(r)));
is(imsEvery.filter((v) => typeof v !== 'string').length, 0,
   'every cell of every row is text: the search, the export and "is it empty" all read it');
is(imsEvery.includes('—'), false, 'and an empty one is empty, not a dash');

// -- the columns --
const imsKeys = imsCols.map((c) => c.key);
is(new Set(imsKeys).size, imsKeys.length, 'no two columns share a key');
is(imsKeys.filter((k) => /^c\d+_/.test(k)),
   ['c1_pct', 'c1_ends', 'c1_color', 'c2_pct', 'c2_ends', 'c2_color'],
   'three columns a yarn slot, for as many slots as the season fills');
is(ims.buildColumns({ ...imsData, max_slot: 0 }).some((c) => c.group === 'yarn'), false,
   'and none at all for a season with no yarn lines');
is([...new Set(imsCols.map((c) => c.group))], ims.IM_GROUPS.map(([k]) => k),
   'the sections run in the workbook’s order, and every one of them has columns');
is(imsCols.filter((c) => !['style', 'size', 'colour'].includes(c.of)).map((c) => c.key), [],
   'every column says which of the three tables it is read from');
is(['pre_wt', 'dist_wt', 'fin_wt', 'pcs', 'total', 'landed', 'vendor_price']
  .map((k) => imsAt(k).of), Array(7).fill('size'),
   'weight, and every cost that hangs off it, is per size (columns.md §2.2)');
is(ims.FROZEN.map((c) => c.key), ['description', 'colour'],
   'two columns stay put: which garment and size, and which colour');
is(imsKeys.includes('description') || imsKeys.includes('colour'), false,
   'and neither is drawn a second time among the rest');
const imsBare = ims.bareColumns(imsCols, imsRows);
// embro_price since 16 Dec 2026, when tension left the sheet (c95773d).
is([imsBare.has('pre_wt'), imsBare.has('embro_price')], [false, true],
   'a column is bare when nothing in the season fills it, and only then');

// -- finding --
is(ims.filterRows(imsRows, { find: 'alex khaki' }).map((r) => r.size.size),
   ['X/S', 'S/M', 'M/L', 'X/L'], 'two words narrow: the KHAKI rows of ALEX');
is(ims.filterRows(imsRows, { find: '795' }).length, 8, 'the style number finds its style');
is(ims.filterRows(imsRows, { size: 'M/L' }).map(imsFirst),
   ['BREAKER WHITE', 'KHAKI'], 'a size picked is that size’s rows');
is(ims.filterRows(imsRows, {}) === imsRows, true, 'and nothing asked is every row, the same list');
is(ims.sizesOf(imsData.styles), ['X/S', 'S/M', 'M/L', 'X/L'],
   'the sizes offered are the ones the season has, in the size table’s order');

// -- the funnels in the headings --
// Asked for on 12 Dec 2026: "make the header filterable". The funnel is
// Browse's (ColumnFilter) and so are the rules (attrs.js); what is this
// sheet's own is reading a cell, and putting figures in order.
const imsEveryCol = [...ims.FROZEN, ...imsCols];
const imsText = ims.reader(imsEveryCol);
is(imsText(imsRows[0], 'pre_wt'), imsSay('pre_wt', imsRows[0]), 'a cell is read as it is drawn');
is(imsText(imsRows[0], 'no-such-column'), '', 'and a column that is not there says nothing');
let imsAsked = 0;
const imsCounting = ims.reader([{ key: 'k', cell: () => { imsAsked += 1; return 'said'; } }]);
imsCounting(imsRows[0], 'k'); imsCounting(imsRows[0], 'k'); imsCounting(imsRows[1], 'k');
is(imsAsked, 2, 'once per row and column, however often it is asked');

const imsKept = (picks) => ims.filterRows(imsRows, { picks, textOf: imsText });
is(imsKept({ colour: ['KHAKI/BREAKER WHITE'] }).map((r) => r.size.size), ['X/S', 'S/M', 'M/L', 'X/L'],
   'a colour ticked in the heading keeps that colour’s rows');
is(imsKept({ colour: ['KHAKI/BREAKER WHITE'], pcs: ['26', '24'] }).map((r) => r.size.size), ['X/S', 'S/M'],
   'two headings narrow together');
is(imsKept({ pre_wt: [''] }).map((r) => r.style.style_name), ['NO SIZE YET', 'JUST A NAME'],
   '(Blank) is a choice: the rows with no weight yet');
is(imsKept({}) === imsRows, true, 'and no funnel set is every row, the same list');
is(ims.filterRows(imsRows, { find: 'alex', size: 'X/S', picks: { colour: ['KHAKI/BREAKER WHITE'] },
                             textOf: imsText }).length, 1,
   'the search, the size and a funnel all have to agree');

// What a funnel offers is what the OTHER funnels leave, as a spreadsheet's.
const imsOffer = (picks, keys) => ims.optionsFor(
  imsRows, imsEveryCol.filter((c) => keys.includes(c.key)), picks, imsText);
is(imsOffer({}, ['colour']).colour, ['BREAKER WHITE/MYKONOS', 'KHAKI/BREAKER WHITE', 'RED', ''],
   'every colour in the season, and blank last');
is(imsOffer({ pcs: ['26'] }, ['colour', 'pcs']),
   { colour: ['BREAKER WHITE/MYKONOS', 'KHAKI/BREAKER WHITE'], pcs: ['20', '22', '24', '26', ''] },
   'narrowing one column narrows the next, and not itself');
is(imsOffer({ colour: ['GONE'] }, ['colour']).colour.includes('GONE'), true,
   'a value that is kept stays on offer, or it could never be unticked');

// Figures by the figure. Read as text, "1,000" is a 1 and sorts before 999.
const imsMoney = ims.orderOf({ num: true });
is(['999', '1,000', '', '47,043', '198,493'].sort((a, b) => imsMoney(a, b)),
   ['999', '1,000', '47,043', '198,493', ''], 'rupiah in the order of the amount, blank last');
is(['$63.00', '$145.00', '−$5.00', '$9.50'].sort((a, b) => imsMoney(a, b, 'desc')),
   ['$145.00', '$63.00', '$9.50', '−$5.00'], 'dollars too, either way round, a loss below nothing');
is(['', '3', '20'].sort((a, b) => imsMoney(a, b, 'desc')), ['20', '3', ''],
   'and blank is last whichever way it is sorted');
is(['3B + 12GG', '3B + 3GG', '12GG'].sort((a, b) => ims.orderOf({ num: false })(a, b)),
   ['3B + 3GG', '3B + 12GG', '12GG'], 'words are put in order the way the other sheets do it');

const imsSorted = (sort) => ims.sortRows(imsRows, sort, imsEveryCol, imsText);
is(imsSorted(null) === imsRows, true, 'unsorted is the workbook’s own order, the same list');
is(imsSorted({ key: 'gone', dir: 'asc' }) === imsRows, true, 'as is a sort on a column that is not there');
is(imsSorted({ key: 'pcs', dir: 'asc' }).slice(0, 8).map((r) => `${r.size.size} ${imsFirst(r)}`),
   ['X/L BREAKER WHITE', 'X/L KHAKI', 'M/L BREAKER WHITE', 'M/L KHAKI',
    'S/M BREAKER WHITE', 'S/M KHAKI', 'X/S BREAKER WHITE', 'X/S KHAKI'],
   'sorted by a figure, and rows that say the same keep the order they had');
is(imsSorted({ key: 'pcs', dir: 'desc' })[0].size.size, 'X/S', 'and the other way round');
is(imsRows[0].size.size, 'X/S', 'sorting copies: the rows it was given are as they were');

is(/import ColumnFilter from '\.\.\/components\/ColumnFilter\.jsx';/.test(imsPage), true,
   'the funnel is the one the other sheets have, not a second one');
is(/import \{ compare, passesFilters \} from '\.\/attrs\.js';/.test(imsSrc), true,
   'and it keeps and drops rows by their rules');
is((imsPage.match(/\{funnel\(c\)\}/g) || []).length, 2,
   'a funnel in every heading: the frozen two and the rest');
is(/<Funnel column=\{c\} rows=\{searched\} picks=\{picks\} textOf=\{textOf\}/.test(imsPage), true,
   'what a funnel offers is what the search and the size left');
// A hundred columns' lists is a quarter of a second on load and a tenth on
// every letter typed (measured on S27, 12 Dec 2026). One column's is 3ms.
is(/\(armed \? optionsFor\(rows, \[column\], picks, textOf\)\[column\.key\] : \[\]\)/.test(imsPage)
   && /onPointerDownCapture=\{arm\} onFocusCapture=\{arm\}/.test(imsPage), true,
   'and a list is worked out for the funnel being reached for, not for all of them');
// Un-ticking everything empties the sheet. With the headings gone too, the
// panel being ticked in went with them.
is(/\{all\.length === 0 \? \(/.test(imsPage) && !/\{rows\.length === 0 \? \(/.test(imsPage), true,
   'a filter that leaves no rows leaves the headings, and the funnels in them');
is(/const Row = memo\(function Row\(/.test(imsPage), true,
   'a row that has not changed is not drawn again on every frame of a scroll');
is(/sortRows\(filterRows\(searched, \{ picks, textOf \}\), sort, every, textOf\)/.test(imsPage), true,
   'the rows drawn — and so the ones counted and exported — are the filtered, sorted ones');
is(/setPicks\(\{\}\); setSort\(null\);\n    setTyping\(null\); setTouched\(new Set\(\)\);\n    setTints\(\{\}\);\n    let live = true;/.test(imsPage), true,
   'another season starts with no funnel set: its values are not this one’s');
is(/\}, \[find, size, season, picks, sort\]\);/.test(imsPage), true,
   'and a funnel or a sort takes the sheet back to its top row');
is(/className="btn-chip ims-clear"/.test(imsPage)
   && /onClick=\{\(\) => \{ setPicks\(\{\}\); setSort\(null\); \}\}/.test(imsPage), true,
   'what is filtering is said above the sheet, with the way to take it all off');
is(/\.ims \.colf-btn\.on, \.ims \.colf-btn\.sorted \{\n\s*background: #fff;/.test(imsCss), true,
   'a funnel that is filtering shows white on the dark header');

// -- the rules across the sheet --
const imsMarks = ims.markRows(imsRows);
is(imsMarks.map((m) => +m.newStyle).join(''), '1000000011', 'a rule where a garment begins');
is(imsMarks.map((m) => +m.newSize).join(''), '1010101011', 'and a lighter one where a size does');
is([imsMarks[0].shade, imsMarks[7].shade, imsMarks[8].shade, imsMarks[9].shade],
   [false, false, true, false], 'a garment’s rows are shaded together, every other garment');
// After a search the first row LEFT is the first row, whatever it was before.
is(ims.markRows(ims.filterRows(imsRows, { find: 'khaki' }))[0].newStyle, true,
   'the rules are drawn from the rows on screen, not carried over from all of them');

// -- only the rows on screen are drawn --
is(ims.windowOf(2762, 30, 0, 600, 12), { first: 0, last: 32, above: 0, below: 81900 },
   'at the top: the rows in view and twelve more');
is(ims.windowOf(2762, 30, 30000, 600, 12), { first: 988, last: 1032, above: 29640, below: 51900 },
   'in the middle: twelve either side, and the rest as two blank blocks');
is(ims.windowOf(10, 30, 0, 600), { first: 0, last: 10, above: 0, below: 0 },
   'a short list is drawn whole');
// A search has just left four rows and the pane is still where row 1,000
// was. Drawn from there the sheet would be an empty block 29,640px tall
// with nothing in it, and nothing to scroll back to.
is(ims.windowOf(4, 30, 30000, 600), { first: 0, last: 4, above: 0, below: 0 },
   'a pane scrolled past a list that has just got shorter still draws it');
is(ims.windowOf(2762, 30, 999999, 600), { first: 2730, last: 2762, above: 81900, below: 0 },
   'and past the end of a long one is the end of it');
is(ims.windowOf(0, 30, 0, 600), { first: 0, last: 0, above: 0, below: 0 }, 'no rows is no window');
is((/const ROW_H = (\d+);/.exec(imsPage) || [])[1],
   (/--ims-row: (\d+)px;/.exec(imsCss) || [])[1],
   'the row height the window divides by is the one the stylesheet draws');
is(/\.ims \{[^}]*table-layout: fixed;/.test(imsCss), true,
   'and the table is laid out fixed, so a column is as wide on row 2,000 as on row 1');
is(/rows\.slice\(win\.first, win\.last\)\.map/.test(imsPage), true,
   'the page draws the window and nothing else');
// The section titles are held just right of the frozen columns as the
// sheet scrolls sideways. That offset is a number in the stylesheet, and
// it is only right while it is the frozen columns' widths added up.
is((/\.ims-band-title \{[^}]*left: (\d+)px;/.exec(imsCss) || [])[1],
   String(ims.FROZEN.reduce((sum, c) => sum + c.w, 0) + 10),
   'a section title is held ten pixels clear of the frozen columns');
// Seen in a browser on 12 Dec 2026: with the cells' own overflow: hidden
// the title stuck to its cell, not to the pane, and scrolled away with it.
is(/\.ims \.ims-bands th\.ims-band \{ overflow: clip; \}/.test(imsCss), true,
   'and its cell clips without becoming the thing the title sticks to');

// -- nothing is worked out twice --
is(/import \{ ESTIMATED, band, idr, num, pct, usd \} from '\.\/costing\.js';/.test(imsSrc), true,
   'the figures are formatted by the costing screens’ own formatters');
is(/LEFT JOIN v_style_costing v ON/.test(imsPy) && /FROM v_sku_costing/.test(imsPy), true,
   'and every calculated one is read from the costing views');
// The one rule that had to be said again: which finishing is the row.
const imsFlat = (text) => text.replace(/::text|::numeric/g, '').replace(/\s+/g, ' ').trim();
const imsRule = imsFlat(/COSTED_VARIANT = """([\s\S]*?)"""/.exec(imsPy)[1]);
is(imsRule, "CASE WHEN s.finishing_000 = 'FAH' AND COALESCE(s.finishing_home_price_idr, 0) > 0 "
   + "THEN 'FAH' ELSE 'FAF' END",
   'a row is costed finished at home only where the style is and has a price for it');
is(imsFlat(cut(fs.readFileSync('backend/migrations/versions/0039_costing.py', 'utf8'),
               'CREATE VIEW v_sku_costing AS', 'def downgrade')).includes(`WHERE v.variant = ${imsRule}`),
   true, 'which is v_sku_costing’s own rule: two rules would put one finishing’s weights beside the other’s costs');
is(/\{variant\}/.test(imsPy) && /\.format\(variant=COSTED_VARIANT\)/.test(imsPy), true,
   'and the sizes are joined to the costing on it');
is(/\b(INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b/.test(imsPy), false, 'the module writes nothing');
// Its route writes two things: a cell since 14 Dec 2026, by the superadmin
// account, and a heading's colour since 18 Dec 2026, by anybody but a
// guest. Both are another module's work (im_sheet_edit.py; see "typing
// into the IM Sheet" and "a heading's colour", further down). The reading
// module itself still stores nothing. Since 22 Dec 2026 an import is
// read (read-file, which stores nothing) and then stored as many cells at
// once.
is(imsRoute.match(/@router\.(post|put|patch|delete)\([^)]*\)/g) || [],
   ['@router.put("/{season}/header-color")', '@router.patch("/cell")',
    '@router.post("/read-file")', '@router.post("/{season}/cells")'],
   'and its route writes a heading colour, a cell, and an import\'s cells');

// -- the way in --
is(/prefix="\/api\/im-sheet"/.test(imsRoute) && /@router\.get\("\/\{season\}"\)/.test(imsRoute), true,
   'the sheet is asked for by season');
is(/app\.include_router\(im_sheet\.router\)/.test(imsMain), true, 'and the app serves it');
is(/<Route path="\/im-sheet" element=\{<ImSheet \/>\} \/>/.test(imsApp), true, 'the page has an address');
is(INDEX_BOARDS[0].page, '/im-sheet', 'its card is first in the IM row');
is(/ IM: Sheet,/.test(imsHome), true, 'with a picture of its own');
is(hits('im sheet'), ['IM'], 'the name it had finds it alone');
is(hits('workbook'), ['IM'], 'so does the word for what it is laid out like');
is(hits('master'), ['Master', 'IM', 'Master Data'], '"master" finds the Matrix’s, the IM’s and Master Data');
is(hits('excel'), ['IM'], 'and "excel" the screen laid out like the workbook');

// ---- adding a style from the front door ----
// Asked for on 12 Dec 2026, with a stretch of the home bar framed in red:
// "let's add button 'Add a new style to IM (Database)' at the header in
// homepage. only Checker and superadmin can click that for now."
//
// A button that leads to a form its own account cannot fill in is not a
// button, so this is three things that have to agree: who is offered it,
// whose style card is open on /new, and who the server lets make one.
console.log('\n-- adding a style from the front door --');
const asAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const asStyles = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const asUp = fs.readFileSync('backend/app/routers/uploads.py', 'utf8');
const asHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const asEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const asCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const { canAddStyle, canEditPanel: asPanel, STYLE_ADDERS: jsAdders } = await import('../src/session.js');

// -- who --
is(/^STYLE_ADDERS = \(CHECKER, SUPERADMIN\)$/m.test(asAuth), true,
   'the checker and the superadmin, on the server');
is(jsAdders, ['checker', 'superadmin'], 'and the same two in the browser');
is(['operator', 'editor', 'checker', 'superadmin', 'guest'].map((role) => canAddStyle({ role })),
   [false, false, true, true, false], 'so two accounts are offered the button and three are not');
is(canAddStyle(null), false, 'and nobody signed in is');
// Beside the panel's list, not folded into it: the operator did not gain
// the front door and the checker did not gain the panel.
is(asPanel({ role: 'checker' }), false, 'the checker still does not own the style card');
is(/^PANEL_WRITERS = \(OPERATOR, SUPERADMIN\)$/m.test(asAuth), true,
   'and the panel’s own list is as it was');

// -- the server --
is(/def require_style_maker\([\s\S]{0,900}?if who\["role"\] not in PANEL_WRITERS and who\["role"\] not in STYLE_ADDERS:\n\s*raise HTTPException\(\n\s*403,/
  .test(asAuth), true, 'making a style is refused only to an account in neither list');
is(/def create_style\(payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_style_maker\)\)/
  .test(asStyles), true, 'and that is the gate on the route');
// One route, counted. The front door must not have opened anything else:
// deleting, linking and the photographs are still the panel's alone.
// Two, since the import was given the same gate later the same day: an
// import makes a style too (see "new, or from a past season", below). Three
// since 15 Dec 2026, when several styles could be imported at once.
is((asStyles.match(/Depends\(auth\.require_style_maker\)/g) || []).length, 3,
   'on that route and on the two imports, and no other');
is((asUp.match(/Depends\(auth\.require_style_maker\)/g) || []).length, 0,
   'the photographs are not part of it');
// The panel is taken out of every LATER save, which is what makes adding
// a one-time thing: the name a checker gives a style is the operator's
// to change from then on.
const asUpdate = cut(asStyles, 'def update_style(', 'def update_operations(');
is(/payload = _own_half\(payload, role\)/.test(asUpdate)
   && /payload = auth\.strip_panel\(payload, role\)/.test(asStyles.split('def _own_half(')[1].split('@router')[0]), true,
   'a save after that still loses the panel for a checker');
is(/strip_panel/.test(cut(asStyles, 'def create_style(', 'def update_style(')
  .replace(/^\s*#.*$/gm, '')), false,
   'and making one does not, since there is nothing stored for a dropped name to come back from');

// -- the button --
// A component of its own since 14 Dec 2026, when the IM Sheet's bar was
// given the same one (see "the same button, on the IM Sheet", below).
const asBar = cut(asHome, '<header className="band home-bar">', '</header>');
const asBtn = fs.readFileSync('frontend/src/sections/AddStyleButton.jsx', 'utf8');
// Comments out first: the request is quoted in one, word for word.
const asBarLive = cut(asBtn, 'export default function AddStyleButton()', 'createPortal(\n')
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
is(/aria-label="Add a new style to IM \(Database\)"/.test(asBarLive), true,
   'the button is named what was asked for');
is(/Add a new style<span className="band-add-tail"> to IM \(Database\)<\/span>/.test(asBarLive), true,
   'and says so, in two pieces');
// The whole label stays, at every width and in both views: asked for
// word for word. Nothing may hide its second piece.
is(/band-add-tail[^{]*\{[^}]*display:\s*none/.test(asCss), false,
   'no rule drops "to IM (Database)"');
// What gives way on the door instead, under 1600px: the long form of the
// wordmark, and a search that narrows (146px at 1280) but keeps one row.
is(/@media \(max-width: 1600px\) \{\n  \.home-bar \.logo-expand \{ display: none; \}\n\}/
  .test(asCss), true, 'the door drops "PRODUCT DATA MANAGEMENT" under 1600px');
is(/\.home-bar \.home-find \{ flex: 1 1 96px; min-width: 0;/.test(asCss), true,
   'and its search shrinks before anything wraps');
// An upright tablet's IM Sheet bar has no room beside the season: the
// button takes a line of its own there, whole.
is(/:root\[data-view="tablet"\] \.mx-bar \.band-row:first-child > \.band-add \{ order: 3; \}/
  .test(asCss), true, 'on an upright tablet the IM Sheet button moves to its own line');
is(asBar.indexOf('<ViewSwitch />') < asBar.indexOf('<AddStyleButton />')
   && asBar.indexOf('<AddStyleButton />') < asBar.indexOf('className="home-find"'), true,
   'in the stretch that was framed: after the view switch, before the search');
is(/useState\(\(\) => canAddStyle\(readSession\(\)\)\)/.test(asBtn), true, 'it asks the one question');
is(/className="btn-chip band-add"\n\s*disabled=\{!mayAdd\}/.test(asBtn), true,
   'and is greyed, not hidden, for an account that may not');
is(/title=\{mayAdd \? '[^']+'\n\s*: ADD_LOCKED\}/.test(asBtn), true, 'with a sentence saying whose it is');
is(/const ADD_LOCKED = 'Only the checker and superadmin accounts/.test(asBtn), true,
   'which names the two accounts');
// It went straight to /new for an hour. Now it asks first: new, or from
// a past season (NewOrImport.jsx), and "New style" is what goes to /new.
is(/onClick=\{\(\) => navigate\('\/new'\)\}/.test(
     fs.readFileSync('frontend/src/sections/NewOrImport.jsx', 'utf8')), true,
   'a blank style is one press further on');
is(/<Route path="\/new" element=\{orHome\(<StyleEditor key="new" \/>\)\} \/>/
  .test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true, 'which is a page that exists');
is(/\.home-bar \.band-add \{[^}]*white-space: nowrap;/.test(asCss), true,
   'the label stays on one line, so the bar stays one row');
is(/\.home-bar \.band-add:disabled \{[^}]*cursor: not-allowed;/.test(asCss), true,
   'and the greyed one looks like it cannot be pressed');

// -- the page it opens --
is(/const mayEditPanel = \(canEditPanel\(session\) \|\| \(!id && canAddStyle\(session\)\)\)\n\s*&& !locked;/.test(asEd), true,
   'on a style that does not exist yet the card is open to an adder as well');
is(/const mayEditPhoto = canEditPanel\(session\) && !locked;/.test(asEd), true,
   'but not the photograph, whose upload is still the panel’s alone');

// ---- new, or from a past season ----
// Asked for on 12 Dec 2026, an hour after the button: "before we are
// brought to the style editor, let's put an option New style and import a
// Style from past seasons. a New style will bring to style editor page.
// while import a Style from past seasons, we will have to type a name. then
// click on option that show up. then we could choose what to import by
// clicking a check box. so dont necessarily bring all the information."
console.log('\n-- new, or from a past season --');
const niDoor = fs.readFileSync('frontend/src/sections/NewOrImport.jsx', 'utf8');
const niUi = fs.readFileSync('frontend/src/sections/ImportStyle.jsx', 'utf8');
const niRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const niRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const niBtn = fs.readFileSync('frontend/src/sections/AddStyleButton.jsx', 'utf8');
const niMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const niCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const { IMPORT_PARTS: jsParts, ALL_PARTS, togglePart } = await import('../src/importParts.js');
// From `from` to the first `to` AFTER it. `cut` looks for `to` from the top
// of the file, which is no use for an ending as common as a closing brace.
const niSpan = (text, from, to) => {
  const a = text.indexOf(from);
  const b = a < 0 ? -1 : text.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`"${from}" is no longer where this test looks for it`);
  return text.slice(a, b);
};

// -- the two doors --
is(/onClick=\{press\}/.test(niSpan(niBtn, 'className="btn-chip band-add"', '</button>'))
   && /const press = \(\) => \{\n\s*setOpen\(true\);/.test(niBtn), true,
   'the button opens the question instead of going straight to a blank style');
is(/\{open && createPortal\(\n\s*<NewOrImport season=\{season\}/.test(niBtn), true, 'which is a dialog over the page');
is(/<strong>New style<\/strong>/.test(niDoor) && /<strong>Import styles from past seasons<\/strong>/.test(niDoor), true,
   'two doors, named as they were asked for (styles, many of them, since 15 Dec 2026)');
is(/onClick=\{\(\) => navigate\('\/new'\)\}/.test(niDoor), true, 'New style goes to the style editor, blank');
is(/<ImportMany\n\s*season=\{season\}/.test(niDoor), true,
   'the other opens the import of as many styles as are ticked');
is(/if \(made\.length === 1\) \{[\s\S]{0,200}?navigate\(`\/edit\/\$\{made\[0\]\.id\}`\);/.test(niDoor)
   && /navigate\(`\/matrix\?season=\$\{encodeURIComponent\(season\)\}`\);/.test(niDoor), true,
   'one copy ends in the style editor, on it; several on the Matrix');
// An import lands in the season chosen on the bar. With none chosen the
// door is shut and says why, rather than opening a dialog that cannot finish.
is(/className="add-choice" disabled=\{!season\}/.test(niDoor), true, 'no season, no import');
// The file this is NOT. sections/AddStyle.jsx is the Matrix's own form
// and was there first; writing the dialog over it took the Matrix's away.
is(/export default function AddStyle\(\{\n\s*season, collections = \[\], collection = '', busy = false, onAdd,\n\}\)/
  .test(fs.readFileSync('frontend/src/sections/AddStyle.jsx', 'utf8')), true,
   'the Matrix’s add-a-style form is still the Matrix’s');
is((niMx.match(/<AddStyle season=\{season\} collections=\{collections\}/g) || []).length, 2,
   'and still drawn in both of its places');

// -- the parts: one list, said twice --
const pyParts = [...niSpan(niRepo, 'IMPORT_PARTS = (', '\n)\n').matchAll(/^\s+"([a-z]+)",/gm)].map((m) => m[1]);
is(pyParts, ['card', 'photo', 'colorways', 'bom', 'index', 'yarn', 'operations',
             'shipping', 'costing'], 'nine parts on the server (there is no packaging to bring since 14 Dec 2026)');
is(jsParts.map((p) => p.key), pyParts, 'and the same nine, in the same order, as tick boxes');
is(ALL_PARTS, pyParts, 'all of which start ticked');
is(jsParts.every((p) => p.label && p.says), true, 'each with a name and a line saying what is in it');
// Every column a part names is a real one the import would otherwise have
// copied: a typo here would silently leave that column with the card.
const niSkip = niSpan(niRepo, '_IMPORT_SKIP = {', '\n}\n');
const niCols = [...niSpan(niRepo, '_IMPORT_PART_COLUMNS = {', '\n}\n\n\ndef _import_part_of')
  .matchAll(/"([a-z_0-9]+)"(?!:)/g)].map((m) => m[1]);
is(niCols.length > 30, true, 'the parts name their columns');
is(niCols.filter((c) => niSkip.includes(`"${c}"`)), [], 'none of which is one the import never brings');
is(niCols.filter((c, i) => niCols.indexOf(c) !== i), [], 'and none is claimed by two parts');
is(/def _import_part_of\(column: str\) -> str:[\s\S]{0,300}?return "card"/.test(niRepo), true,
   'a column no part names is the card’s, so a new one is still copied');

// -- the server: only what was asked for --
const niBody = cut(niRepo, 'def import_style(', 'def _append_to_matrix_order');
is(/def import_style\(source_id: int, season: str, collection: str \| None = None,\n\s*name: str \| None = None, parts=None\) -> dict:/
  .test(niRepo), true, 'parts is optional');
is(/if parts is None:\n\s*return frozenset\(IMPORT_PARTS\)/.test(niRepo), true,
   'and left out it is all of them, which is what the Matrix’s import sends');
is(/api\.importStyle\(chosen\.id, \{[\s\S]{0,600}?\}\);/.test(niUi) && !/parts/.test(niSpan(niUi, 'api.importStyle(', '});')), true,
   'the Matrix’s one-style import names no parts, so it brings everything as it always did');
is(/cols = \[c for c in _import_columns\(cur\)\n\s*if _import_part_of\(c\) in want\]/.test(niBody), true,
   'the styles columns are narrowed to the parts wanted');
for (const [part, what, re] of [
  ['colorways', 'the colourways', /FROM style_colorways WHERE style_id = %s AND %s\n[\s\S]{0,80}?\(source_id, "colorways" in want\)/],
  ['bom', 'the yarns and the trims', /if "bom" in want:\n[\s\S]{0,500}?INSERT INTO colorway_yarns[\s\S]{0,500}?INSERT INTO style_trims/],
  ['costing', 'the sizes', /if "costing" in want:\n\s*cur\.execute\("""\n\s*INSERT INTO style_sizes/],
  ['index', 'the measurements', /if "index" in want:\n\s*cur\.execute\("""\n\s*INSERT INTO style_measurements/],
  ['operations', 'the operations', /FROM style_operations WHERE style_id = %s AND %s\n[\s\S]{0,80}?\(source_id, "operations" in want\)/],
]) {
  is(re.test(niBody), true, `${what} come across only with "${part}"`);
}
// An operation on one colour, when the colours were left behind: dropped,
// not turned into an operation on the whole style.
is(/if op\["colorway_id"\] and op\["colorway_id"\] not in remap:\n\s*continue/.test(niBody), true,
   'an operation on a colour that did not come is left with it');
// What an import IS, whatever is ticked.
is(/values\["product_id"\] = product_id/.test(niBody) && /_append_to_matrix_order\(cur, new_id\)/.test(niBody), true,
   'the link and the place on the sheet are not parts');
is(/unknown = sorted\(want - set\(IMPORT_PARTS\)\)\n\s*if unknown:\n\s*raise ValueError\(/.test(niRepo), true,
   'a part that does not exist is refused, not ignored');
is(/if "bom" in want and "colorways" not in want:\n\s*raise ValueError\(/.test(niRepo), true,
   'and so is the BOM without the colourways its yarns hang off');
is(/payload\.get\("collection"\), payload\.get\("name"\),\n\s*payload\.get\("parts"\)\)/.test(niRoute), true,
   'the route passes them through');
// An import makes a style, and had no gate of its own until this day.
is(/def import_style\(style_id: int, payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_style_maker\)\)/
  .test(niRoute), true, 'importing asks what making a style asks');

// -- the tick boxes --
is(togglePart(ALL_PARTS, 'photo'), ALL_PARTS.filter((k) => k !== 'photo'), 'a box unticks its own part');
is(togglePart(['card'], 'photo'), ['card', 'photo'], 'and ticks it, kept in the list’s order');
is(togglePart(ALL_PARTS, 'colorways').includes('bom'), false, 'unticking the colourways unticks the BOM with them');
is(togglePart(['card'], 'bom'), ['card', 'colorways', 'bom'], 'and ticking the BOM ticks the colourways');
is(togglePart(ALL_PARTS, 'bom').includes('colorways'), true, 'but the colourways can come without the BOM');
// Each box that is still ticked, in turn. (Clicking all of them blindly would
// tick the BOM back on, the colourways having just taken it off.)
is(ALL_PARTS.reduce((picked, k) => (picked.includes(k) ? togglePart(picked, k) : picked), ALL_PARTS), [],
   'everything can be unticked');
const niMany = fs.readFileSync('frontend/src/sections/ImportMany.jsx', 'utf8');
const niChooser = fs.readFileSync('frontend/src/sections/StyleChooser.jsx', 'utf8');
is(/const \[shared, setShared\] = useState\(ALL_PARTS\);/.test(niMany), true, 'the dialog opens with everything ticked');
is(/<PartsBoxes value=\{shared\} onChange=\{setShared\}/.test(niMany)
   && /\{IMPORT_PARTS\.map\(\(p\) => \(\n\s*<label key=\{p\.key\} className="import-part">\n\s*<input type="checkbox" checked=\{value\.includes\(p\.key\)\}\n\s*onChange=\{\(\) => onChange\(togglePart\(value, p\.key\)\)\} \/>/
  .test(niChooser), true, 'one real checkbox per part');
is(/onClick=\{\(\) => onChange\(ALL_PARTS\)\}>All<\/button>/.test(niChooser)
   && /onClick=\{\(\) => onChange\(\[\]\)\}>None<\/button>/.test(niChooser), true, 'with All and None beside them');
is(/pickParts/.test(niUi), false, 'and the one-style dialog has no boxes any more: it is the Matrix’s alone');
// The Matrix's import is the same dialog, unasked: no boxes, its slot's collection.
is(/<ImportStyle\n\s*season=\{season\}\n\s*collection=\{importInto\}/.test(niMx), true,
   'the Matrix opens it as it always did');
is(/pickParts/.test(niMx), false, 'without the tick boxes');
// Where it lands. The front door has no slot to say, and a checker cannot
// move a style afterwards.
is(/collection: keep \? \(r\.collection \|\| ''\) : into\.trim\(\),/.test(fs.readFileSync('frontend/src/importParts.js', 'utf8')), true,
   'the front door’s import keeps each style’s collection, or puts them all in one');
// "put option to add a new collection" — the list open on a season with
// two of them. A name typed instead of picked; the server makes a
// collection the first time a style lands in one, in that season only.
is(/\{newInto \? 'Choose existing' : '\+ New collection'\}/.test(niMany), true,
   'a new collection can be named, from a button beside the list');
is(/<option value="">\+|<option[^>]*>\s*\+ New/.test(niMany), false,
   'beside it, not a row inside it that reads as one more collection');
is(/placeholder="New collection name"[\s\S]{0,200}?onChange=\{\(e\) => setInto\(e\.target\.value\.toUpperCase\(\)\)\}/.test(niMany), true,
   'typed in upper case, like every other name');
is(/disabled=\{!count \|\| busy \|\| \(!keep && newInto && !into\.trim\(\)\)\}/.test(niMany), true,
   'and Import waits for it, rather than quietly importing into no collection');
is(/get_or_create\(\n\s*cur, "collections", "name", collection,\n\s*scope=\{"season_id": season_id\},\n\s*\) if _clean\(collection\) else None/
  .test(niBody), true, 'the server makes it in that season if it is not there');
is(/setCollections\(m\?\.collections_by_season\?\.\[season\] \|\| \[\]\);/.test(niMany), true,
   'from the season’s own collections');
is(/\.import-dialog \{ max-height: calc\(100vh - 48px\); overflow-y: auto; \}/.test(niCss), true,
   'and the taller dialog scrolls inside itself rather than off the screen');

// ---- typing into the IM Sheet ----
// Asked for on 14 Dec 2026, with the sheet's Packing & box columns on
// screen: "in IM SHEET, i expect they can input data from here but only by
// the Super admin role that is able to do that."
//
// What can be quietly wrong: a column the page opens a box in and the
// server refuses (typing thrown away), a figure that is worked out being
// offered as if it were stored, and an edit that reaches further than the
// cell says — a size's weight written on the style.
console.log('\n-- typing into the IM Sheet --');
const teEdit = fs.readFileSync('backend/app/im_sheet_edit.py', 'utf8');
const teApi = fs.readFileSync('frontend/src/api.js', 'utf8');
const teSess = await import('../src/session.js');

// -- who --
is(/^SHEET_WRITERS = \(SUPERADMIN,\)$/m.test(authPy), true,
   'the server says the sheet is typed into by the superadmin account, and nobody else');
is(teSess.SHEET_WRITERS, ['superadmin'], 'and the screen reads the same list');
is(['operator', 'editor', 'checker', 'guest', 'superadmin'].map((role) => teSess.canEditSheet({ role })),
   [false, false, false, false, true], 'so the box opens for that account alone');
is(teSess.canEditSheet(null), false, 'and for nobody who is not signed in');
is(/def require_sheet_writer\([\s\S]{0,300}?if who\["role"\] not in SHEET_WRITERS:\n\s*raise HTTPException\(\n\s*403,/
  .test(authPy), true, 'everybody else is refused, with a 403 that says whose it is');
is(/@router\.patch\("\/cell"\)\ndef set_cell\(payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_sheet_writer\)\):/
  .test(imsRoute), true, 'and the route that stores a cell asks that question');
is(/const mayEdit = useMemo\(\(\) => canEditSheet\(readSession\(\)\), \[\]\);/.test(imsPage)
   && /<tbody onDoubleClick=\{mayEdit \? \(ev\) => openCell\(ev\) : undefined\}\n\s*onClick=\{mayEdit && tablet \? tapCell : undefined\}>/.test(imsPage), true,
   'the page does not listen for the double click, or the tap, from anybody else');

// -- which columns: the page's list and the server's are one list --
const teKeys = (name) => {
  const body = new RegExp(`^${name} = \\{([\\s\\S]*?)^\\}`, 'm').exec(teEdit)[1];
  return [...body.matchAll(/^\s+"(\w+)": \("\w+", (TEXT|NUM|INT)\),$/gm)].map((m) => [m[1], m[2].toLowerCase()]);
};
const teTuple = (name) => new RegExp(`^${name} = \\(([^)]*)\\)$`, 'm').exec(teEdit)[1]
  .match(/"\w+"/g).map((k) => k.slice(1, -1));
const tePy = {
  style: [...teKeys('STYLE_CELLS').map(([k]) => k), ...teTuple('STYLE_SPECIAL')],
  size: teKeys('SIZE_CELLS').map(([k]) => k),
  colour: [...teKeys('COLOUR_CELLS').map(([k]) => k), ...teTuple('COLOUR_SPECIAL')],
};
const teYarn = new RegExp(/^YARN_CELL = re\.compile\(r"([^"]+)"\)$/m.exec(teEdit)[1]);
const teOp = new RegExp(/^OP_CELL = re\.compile\(r"([^"]+)"\)$/m.exec(teEdit)[1]);
const teTyped = imsCols.filter((c) => c.edit);
const tePlain = teTyped.filter((c) => !teYarn.test(c.key) && !teOp.test(c.key));
const teSorted = (list) => [...list].sort();
for (const on of ['style', 'size', 'colour']) {
  is(teSorted(tePlain.filter((c) => c.edit.on === on).map((c) => c.key)), teSorted(tePy[on]),
     `what the page offers to type on the ${on} is what the server stores on it`);
}
is(teTyped.filter((c) => teYarn.test(c.key)).map((c) => [c.key, c.edit.on]),
   [['c1_pct', 'colour'], ['c1_ends', 'colour'], ['c1_color', 'colour'],
    ['c2_pct', 'colour'], ['c2_ends', 'colour'], ['c2_color', 'colour']],
   'every yarn slot’s three cells are the colour’s, under keys the server reads');
is(teTyped.filter((c) => teOp.test(c.key)).map((c) => [c.key, c.edit.on, c.edit.kind]),
   [['op_LINK', 'style', 'num']], 'and an operation’s minutes are the style’s');
// A figure typed into a text column is stored; a word typed into a figure
// is refused. The two sides have to agree which is which.
const teKind = Object.fromEntries([...teKeys('STYLE_CELLS'), ...teKeys('SIZE_CELLS'), ...teKeys('COLOUR_CELLS')]);
is(tePlain.filter((c) => teKind[c.key] && teKind[c.key] !== c.edit.kind).map((c) => c.key), [],
   'and each takes the same kind of value on both sides');
// Nothing that is worked out, and nothing that is the season's.
is(['landed', 'gross', 'whls_margin', 'total', 'pricing_wt', 'wt_low', 'vol_box', 'knit_min',
    'op_min', 'material_price', 'cat', 'season_no', 'letter', 'vendor', 'collection',
    'finishing', 'size', 'cost_note', 'duty_cat', 'tariff'].filter((k) => imsAt(k).edit), [],
   'a figure the costing works out has no box, and neither has what is the season’s');
is(ims.FROZEN.filter((c) => c.edit).length, 0,
   'the name and the colour are changed on the style’s own page, where their history follows them');
is(/if not editable\(key\):\n\s*raise ValueError\(/.test(teEdit), true,
   'and the server refuses a column that is not on its list, whoever asks');
is(ims.SELL_CHANNELS, /^WHS_CHANNELS = \[([^\]]*)\]$/m.exec(repoPy)[1].match(/"[^"]+"/g).map((c) => c.slice(1, -1)),
   'the channels a cell offers are the ones the server knows');

// -- how far an edit reaches --
const teAlex = { ...imsAlex, colorways: imsAlex.colorways.map((c, i) => ({ ...c, id: 70 + i })) };
const teRows = ims.expandRows([teAlex, imsNoSize, imsBareStyle]);
const teRow = teRows[1];                 // X/S, the second colour
is(ims.cellTarget(imsAt('based_body'), teRow, 'SEA'),
   { style_id: 1, key: 'based_body', label: 'BASED BODY', value: 'SEA' },
   'a style’s cell is sent with the style and nothing narrower');
is(ims.cellTarget(imsAt('pre_wt'), teRow, '0.22'),
   { style_id: 1, key: 'pre_wt', label: 'PRE COMPONENT WT (PC WT)', value: '0.22', size: 'X/S' },
   'a size’s with the size it is on');
is(ims.cellTarget(imsAt('restrict'), teRow, 'NO X'),
   { style_id: 1, key: 'restrict', label: 'SELL RESTRICTION', value: 'NO X', colorway_id: 71 },
   'a colour’s with the colour it is on');
is([ims.cellTarget(imsAt('reps'), teRow, 'X').value, ims.cellTarget(imsAt('reps'), teRow, '').value],
   [true, false], 'and a tick as a yes or a no');
is([ims.reachOf(imsAt('based_body')), ims.reachOf(imsAt('pre_wt')), ims.reachOf(imsAt('restrict')), ims.reachOf(imsAt('landed'))],
   ['every row of this style', 'every colour of this size', 'every size of this colour', ''],
   'the cell says how many rows it will change before anybody types');
// The box is the style's though it is printed on a size's row.
is([imsAt('box_l').of, imsAt('box_l').edit, imsAt('pcs').edit.on], ['size', null, 'size'],
   'the box is printed on each size and not typed; the pieces in it are, for one size');
is(!/"box_[ldh]":/.test(teEdit) && /"pcs": \("pcs_per_box", INT\),/.test(cut(teEdit, 'SIZE_CELLS = {', 'COLOUR_CELLS = {')),
   true, 'and the server takes the one and not the other');
const teBoxed = ims.expandRows([{ ...imsBareStyle, box_length_cm: 48 }])[0];
is(imsSay('box_l', teBoxed), imsSay('box_l', { style: imsBareStyle, size: { box_l: 48 }, cw: null }),
   'the box of a style with no size yet shows on its row');

// -- which rows --
is(ims.canEditCell(imsAt('based_body'), teRow) && ims.canEditCell(imsAt('pre_wt'), teRow)
   && ims.canEditCell(imsAt('restrict'), teRow), true, 'a whole row takes all three kinds');
const teNoSize = teRows.find((r) => r.style.id === 2);
const teBare = teRows.find((r) => r.style.id === 3);
is([ims.canEditCell(imsAt('pre_wt'), teNoSize), /no sizes yet/.test(ims.whyLocked(imsAt('pre_wt'), teNoSize))],
   [false, true], 'a style with no size has no size cell to type into, and the page says why');
is([ims.canEditCell(imsAt('restrict'), teBare), /no colours yet/.test(ims.whyLocked(imsAt('restrict'), teBare))],
   [false, true], 'nor a style with no colour a colour cell');
is(ims.canEditCell(imsAt('based_body'), teBare), true, 'its own cells are open all the same');
is(/worked out by the\s+costing/.test(ims.whyLocked(imsAt('landed'), teRow).replace(/\s+/g, ' ')), true,
   'and a worked-out cell says that it is, rather than only not opening');

// -- what the box opens with --
const tePriced = { style: { ...teAlex, whls_line_price_usd: 63.5 }, size: { ...teAlex.sizes[0], whls: 63.5 }, cw: teAlex.colorways[0] };
is([imsSay('whls', tePriced), ims.draftOf(imsAt('whls'), tePriced)], ['$63.50', '63.5'],
   'the figure as it would be typed, not as it is printed');
is(ims.draftOf(imsAt('pre_wt'), teRow), '0.216', 'written the short way, so opening and closing a box changes nothing');
is(ims.draftOf(imsAt('c1_pct'), teRow), '97.9339', 'a yarn’s share to all its places, not the two the cell shows');
is([ims.draftOf(imsAt('reps'), { ...teRow, cw: { ...teRow.cw, reps_color: true } }), ims.draftOf(imsAt('reps'), teRow)],
   ['X', ''], 'a tick as the X the cell prints');
is(ims.draftOf(imsAt('based_body'), teRow), '', 'and nothing for a cell nobody has filled in');
is(/if \(said === first\) \{ settled\.current = true; onClose\(row, column, move\); return; \}/.test(imsPage), true,
   'a box closed saying what it opened with saves nothing');

// -- the keys --
is(/if \(ev\.key === 'Enter'\) \{ ev\.preventDefault\(\); finish\(draft\); \}/.test(imsPage)
   && /else if \(ev\.key === 'Tab'\) \{ ev\.preventDefault\(\); finish\(draft, ev\.shiftKey \? -1 : 1\); \}/.test(imsPage),
   true, 'Enter saves; Tab saves and moves along the row');
is(/else if \(ev\.key === 'Escape'\) \{\n\s*ev\.preventDefault\(\);\n\s*settled\.current = true;\n\s*onClose\(row, column, 0\);/
  .test(imsPage), true, 'Escape puts the cell back without saving');
is(/onBlur=\{\(\) => finish\(draft\)\}/.test(imsPage), true, 'and clicking away saves, as a spreadsheet does');
is([ims.nextEditable(imsCols, teRow, 'pre_wt', 1), ims.nextEditable(imsCols, teRow, 'dist_wt', -1)],
   ['dist_wt', 'pre_wt'], 'Tab steps over the worked-out tolerances between two weights, both ways');
is(ims.nextEditable(imsCols, teRow, 'repeat_note', 1), null, 'and stops at the end of the row');
is(ims.nextEditable(imsCols, teNoSize, 'restrict', 1), 'min_prod',
   'on a style with no size it steps over the weights it could not store');
is(/settled\.current = false;\n\s*setBusy\(false\); setBad\(why\);\n\s*onRefused\(why\);/.test(imsPage), true,
   'a value the server refuses leaves the box open, with the reason said');

// -- what is offered while typing --
is(ims.suggestionsFor(imsAt('c2_color'), [teAlex]),
   ['YCA BREAKER WHITE - 658', 'YCA KHAKI - 749', 'YCA MYKONOS - 916'],
   'a yarn is offered from every slot of every colour, so a name in use is picked, not retyped');
is(ims.suggestionsFor(imsAt('based_body'), [{ ...teAlex, based_body: 'POCKET' }, imsBareStyle]), ['POCKET'],
   'a text column offers what the season already says in it');
is(ims.suggestionsFor(imsAt('pre_wt'), [teAlex]), [], 'a figure offers nothing');

// -- after a save --
const teData = { ...imsData, styles: [teAlex, imsNoSize, imsBareStyle] };
const teNew = { ...teAlex, based_body: 'SEA' };
const teMerged = ims.mergeStyle(teData, teNew);
is([teMerged.styles[0] === teNew, teMerged.styles[1] === imsNoSize, teMerged.styles[2] === imsBareStyle,
    teMerged.season === teData.season, teMerged.operations === teData.operations],
   [true, true, true, true, true],
   'the style that was saved is replaced by the server’s answer and every other is the object it was');
is(/let mine = rowsOf\.current\.get\(style\);\n\s*if \(!mine\) \{ mine = expandRows\(\[style\]\); rowsOf\.current\.set\(style, mine\); \}/
  .test(imsPage), true, 'so the other rows are not made, read or drawn again');
is(/\[season0, slots0, ops0\]\);/.test(imsPage), true,
   'and the columns — with every funnel on them — stay as they are across an edit');
is(/\(showBare \|\| !bare\.has\(c\.key\) \|\| touched\.has\(c\.key\)\)/.test(imsPage), true,
   'a column emptied by the hand filling it in does not vanish from under it');
is(/setImSheetCell: \(cell\) => request\('\/api\/im-sheet\/cell', \{\n\s*method: 'PATCH', body: JSON\.stringify\(cell\),/
  .test(teApi), true, 'one cell is sent, not the style');

// -- the server --
is(/return im_sheet\.one\(cur, style_id\)/.test(teEdit)
   && /def one\(cur, style_id: int\) -> dict \| None:/.test(imsPy), true,
   'the answer is the style read again by the sheet’s own queries, inside the transaction that changed it');
is((imsPy.match(/\/\*one:[\w.]+\*\//g) || []).length >= 4
   && /return re\.sub\(r"\/\\\*one:\(\[\\w\.\]\+\)\\\*\/", r"AND \\1 = %\(style\)s", sql\)/.test(imsPy), true,
   'the same four queries narrowed to one style, not a second copy of them');
is(/SELECT id, season_id FROM styles WHERE id = %s FOR UPDATE/.test(teEdit), true,
   'two cells of one style saved at once are stored one after the other');
is(/if key == "pre_wt" and typed != row\["pre_component_wt_kg"\]:[\s\S]{0,700}?distribution_wt_kg = NULL, pricing_wt_kg = NULL/
  .test(teEdit), true,
   'a new pre-component weight drops the weights worked out from the old one — the style page’s own rule');
is(/if "," in text:\n\s*raise ValueError\(/.test(teEdit), true,
   'a comma in a figure is refused rather than guessed at: 12,500 is two different numbers');
is(/except errors\.DataError as exc:[\s\S]{0,300}?raise ValueError\(/.test(teEdit), true,
   'and a figure too large for its column is a message, not a 500');
is(/sets\["sell_sy"\], sets\["sell_000"\] = repo\.CHANNEL_SELLS\[channel\]/.test(teEdit), true,
   'the channel typed here moves the two tick boxes with it, as it does everywhere else');
is(/DELETE FROM colorway_yarns WHERE colorway_id = %s AND slot = %s/.test(teEdit)
   && /raise ValueError\(f"Name the yarn in COLOR\{slot\} first/.test(teEdit), true,
   'a yarn line is its name: emptied it goes, and a share needs one to sit on');
is(/\b(INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b/.test(imsPy), false,
   'the reading module still stores nothing itself');

// -- the box is the cell --
// Seen in a browser on 14 Dec 2026: a box with a height of its own made the
// first row of a garment 32px, and every row under it sat 2px low.
is(/\.ims td\.ims-typing \{ padding: 0; position: relative; \}/.test(imsCss)
   && /\.ims-cell \{\n  position: absolute; inset: 0; width: 100%; height: 100%;/.test(imsCss), true,
   'the box is laid over the cell, so no row is taller for having one open in it');
is(/\.ims td\.can-edit \{ cursor: cell; \}/.test(imsCss), true,
   'and a cell that can be typed into says so under the pointer');

// ---- the hang tag follows the season ----
// Asked for on 14 Dec 2026:
//
//   "Hang tag For SPRING: #1 PALM OR #2 BEACH + XSMALL WHITE TAG
//    Hang tag for FALL: #3 HORSE OR #4 DESERT + XSMALL WHITE TAG
//    make this automatic and uneditable"
//
// Two things to hold: that every screen reads the one rule, and that
// nothing anywhere can still write a tag of its own under it.
console.log('\n-- the hang tag follows the season --');
const ht = await import('../src/hangtag.js');
const htRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const htShip = fs.readFileSync('frontend/src/sections/ShippingSection.jsx', 'utf8');
const htEdit = fs.readFileSync('backend/app/im_sheet_edit.py', 'utf8');
const htSheet = fs.readFileSync('backend/app/im_sheet.py', 'utf8');

// -- the rule --
is([ht.hangTagFor('S27'), ht.hangTagFor('S29')],
   ['#1 PALM OR #2 BEACH + XSMALL WHITE TAG', '#1 PALM OR #2 BEACH + XSMALL WHITE TAG'],
   'a spring season carries the palm or the beach');
is([ht.hangTagFor('F26'), ht.hangTagFor('F28')],
   ['#3 HORSE OR #4 DESERT + XSMALL WHITE TAG', '#3 HORSE OR #4 DESERT + XSMALL WHITE TAG'],
   'a fall season the horse or the desert');
is([ht.hangTagFor(' s27 '), ht.hangTagFor(''), ht.hangTagFor(null), ht.hangTagFor(undefined)],
   ['#1 PALM OR #2 BEACH + XSMALL WHITE TAG', '', '', ''],
   'however the code is written, and nothing for a style in no season yet');
const htPy = Object.fromEntries(
  [.../^HANG_TAGS = \{([\s\S]*?)^\}/m.exec(htRepo)[1].matchAll(/"(\w)": "([^"]+)",/g)].map((m) => [m[1], m[2]]));
is(htPy, ht.HANG_TAGS, 'the server and the style page read the same two tags');
is(/def hang_tag_for\(season: str \| None\) -> str \| None:[\s\S]{0,200}?return HANG_TAGS\.get\(\(season or ""\)\.strip\(\)\.upper\(\)\[:1\]\)/
  .test(htRepo), true, 'by the first letter of the season’s code, on both sides');
// That letter is the database's own: seasons.code is generated from the
// season's type, so a season added later has its tag with nothing filled in.
is(/WHEN 'SPRING' THEN 'S' ELSE 'F' END/.test(
  fs.readFileSync('backend/migrations/versions/0001_initial.py', 'utf8').replace(/\s+/g, ' ')), true,
   'which the database makes from the season’s type');

// -- automatic: every reader gets it from the rule --
is(/out\["hang_tag"\] = hang_tag_for\(s\["season"\]\)/.test(htRepo), true,
   'a loaded style is given the tag of its season');
is(/s\["hang_tag"\] = repo\.hang_tag_for\(season\)/.test(htSheet) && !/s\.hang_tag/.test(htSheet), true,
   'and so is every style on the IM Sheet, which no longer reads the column');
is(/value=\{hangTagFor\(form\.season\)\}/.test(htShip), true,
   'the style page shows the tag of the season on the form, saved or not');

// -- uneditable: nothing writes one --
const htFlat = /^FLAT = \[([\s\S]*?)^\]/m.exec(htRepo)[1].replace(/^\s*#.*$/gm, '');
is(/"hang_tag"/.test(htFlat), false, 'a save does not write it, whatever the form sends');
is(/"hang_tag"/.test(/^_OPTION_COLS = \(([\s\S]*?)^\)/m.exec(htRepo)[1].replace(/^\s*#.*$/gm, '')), false,
   'and it is not offered as a list of spellings to pick from');
is(/"hang_tag": \(/.test(htEdit), false, 'the IM Sheet’s cell cannot be typed into on the server');
is(imsAt('hang_tag').edit, null, 'nor opened on the page');
is(imsSay('hang_tag', { style: { hang_tag: ht.hangTagFor('S27') }, size: null, cw: null }),
   '#1 PALM OR #2 BEACH + XSMALL WHITE TAG', 'where it is still printed, in its column');
is(/<input className="input" readOnly tabIndex=\{-1\}\n\s*value=\{hangTagFor\(form\.season\)\}/.test(htShip)
   && !/field\('hang_tag'\)/.test(htShip), true,
   'and on the style page it is a box that is read, with nothing behind it to change');
is(Object.values(efWants.ASKED).flat().includes('hang_tag'), false,
   'so it never turns the Shipping button yellow: there is nothing to enter');

// ---- from the style to its rows on the IM Sheet ----
// Asked for on 14 Dec 2026: "below Show In Matrix, add a Button Show In
// IM Sheet".
console.log('\n-- show in IM Sheet --');
const siEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
const siBtn = siEd.indexOf('<Sheet size={15} /> Show in IM');
is(siBtn > siEd.indexOf('<LayoutGrid size={15} /> Show in Matrix')
   && siBtn < siEd.indexOf('{id && <NameHistory'), true, 'the button is right below Show in Matrix');
is(/const imSheetHref = id && saved\.season\n/.test(siEd), true,
   'for any saved style, a draft too: the IM Sheet lists them all');
is(/if \(dirty\) leaveTo\(imSheetHref\); else navigate\(imSheetHref\);/.test(siEd), true,
   'and unsaved work prompts first');
is(/wrap\.current\.scrollTop = at \* rowH;/.test(imsPage)
   && imsPage.indexOf('scrollTop = at * rowH') > imsPage.indexOf('scrollTop = 0;'), true,
   'the sheet opens at the style, after the effect that puts it at the top');
is(/if \(linked && linked !== readSeason\(\)\) writeSeason\(linked\);/.test(imsPage), true,
   'in the season the link names');

// ---- the same button, on the IM Sheet ----
// Asked for on 14 Dec 2026, with the sheet's bar on screen and nothing in
// it after the tab: "in IM Sheet Header, let's add a button to add a new
// style. the same way as the button in the homepage."
console.log('\n-- the same button, on the IM Sheet --');
const sbSheet = fs.readFileSync('frontend/src/pages/ImSheet.jsx', 'utf8');
const sbHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const sbBtn = fs.readFileSync('frontend/src/sections/AddStyleButton.jsx', 'utf8');
const sbCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const sbBar = cut(sbSheet, '<header className="band mx-bar">', '</header>');
is(sbBar.indexOf('IM Sheet</span>') < sbBar.indexOf('<AddStyleButton />')
   && sbBar.indexOf('<AddStyleButton />') < sbBar.indexOf('<SeasonTag />'), true,
   'on the bar, between the tab and the season');
// One component, so the two cannot come to say or allow different things.
is([sbSheet, sbHome].map((f) => /import AddStyleButton from '\.\.\/sections\/AddStyleButton\.jsx';/.test(f)),
   [true, true], 'and it is the front door’s own, not a copy');
is([sbSheet, sbHome].some((f) => /ADD_LOCKED/.test(f)), false,
   'neither page keeps a piece of it');
// Through the button only. The front door's "+" makes a season, which can
// be a copy of a past one (15 Dec 2026), not a second way into this dialog.
is([/<NewOrImport/.test(sbSheet), /<NewOrImport/.test(sbHome)], [false, false],
   'both open it through the button alone');
is(/document\.body,\n\s*\)\}/.test(sbBtn), true,
   'the dialog is on the page, not trapped in a bar that has its own layer');
is(/\.mx-bar \.band-add, \.home-bar \.band-add \{/.test(sbCss)
   && /\.mx-bar \.band-add:disabled, \.home-bar \.band-add:disabled \{/.test(sbCss), true,
   'and it is drawn the same on both bars');

// ---- a style's sizes, given to it ----
// Asked for on 14 Dec 2026, with a style on the IM Sheet that had no sizes:
// "I do want it auotmatically assign. and X/L only exist when the checkbox
// is ticked".
console.log('\n-- a style is given its sizes --');
const azRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const { gradeOf: azGrade, PCS_STEP: azPcs, SIZE_ORDER: azOrder } = await import('../src/grading.js');
const azPy = [...cut(azRepo, 'SIZE_GRADES = {', 'def _stored_sizes(')
  .matchAll(/"(\w\/\w)": \((None|[\d.]+), (-?\d+)\)/g)];
is(azPy.map((m) => m[1]), azOrder, 'the server knows the same four sizes as the browser');
is(azPy.map((m) => [m[2] === 'None' ? 0.92 : Number(m[2]), Number(m[3])]),
   azOrder.map((z) => [azGrade(z, 0.92), azPcs[z]]),
   'and grades weight and pieces per box by the same numbers');
const azSave = cut(azRepo, 'def write_style(', '# Everything that goes when a style does.');
is(/if is_new or now_no_xl != was_no_xl or \(/.test(azSave), true,
   'a new style is given them, and one whose X/L box was changed');
is(/_assign_sizes\(cur, new_id\)/.test(cut(azRepo, 'def import_style(', 'def _append_to_matrix_order(')), true,
   'an imported one too, whatever was ticked');
is(/row\["no_xl"\] != was_no_xl:\n\s*_assign_sizes\(cur, style_id\)/.test(
     cut(azRepo, 'def update_matrix_fields(', 'def set_matrix_order(')), true,
   'and NO X/L on the Pricing Matrix is the same box');
is(/if style\["no_xl"\]:\n\s*cur\.execute\("DELETE FROM style_sizes[\s\S]{0,140}?z\.code = 'X\/L'"/.test(azRepo), true,
   'unticked takes X/L off, and only X/L');

// ---- duty category and HS code follow the content ----
// Asked for on 25 Dec 2026, with the Shipping section on screen: "all of
// these field ... can be automated ... if the value is always the same then
// it is not needed to be the field for data entry". Ship via and the special
// instructions are the same on every style (FIXED, below); these two follow
// the content code, or the yarn where there is no code yet.
console.log('\n-- duty category and HS code follow the content --');
const cuJs = await import('../src/customs.js');
const cuRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const cuPy = (name) => {
  const body = new RegExp(`^${name} = \\{([\\s\\S]*?)\\}$`, 'm').exec(cuRepo)[1];
  return Object.fromEntries([...body.matchAll(/"([^"]+)": "([^"]+)"/g)].map((m) => [m[1], m[2]]));
};
is([cuPy('DUTY_BY_CONTENT'), cuPy('DUTY_BY_YARN'), cuPy('HS_CODES')],
   [cuJs.DUTY_BY_CONTENT, cuJs.DUTY_BY_YARN, cuJs.HS_CODES], 'the server and the style page hold the same rule');
// The eleven codes the book lists, with the category it gives each.
const cuBook = [.../^CONTENT = \[([\s\S]*?)\)\]/m.exec(fs.readFileSync('backend/scripts/seed_s27.py', 'utf8'))[1]
  .matchAll(/\("(\w+)", "[^"]+", "\w+", "(\d+)"/g)].map((m) => [m[1], m[2]]);
is(cuBook.length, 11, 'the book has eleven content codes');
is(cuBook.filter(([code, duty]) => cuJs.dutyFor(code, '') !== duty), [], 'and the rule gives each the category the book does');
is([cuJs.dutyFor('', 'cotton acrylic '), cuJs.dutyFor(null, 'NEW GRASSY (95A 5W)')], ['345', '446'],
   'with no code, the yarn says');
is(cuJs.dutyFor('Y', 'COTTON ACRYLIC'), '446', 'and with both, the code does');
is([cuJs.dutyFor('', ''), cuJs.dutyFor('', 'GRASSY'), cuJs.dutyFor('X', undefined)], ['', '', ''],
   'a yarn or a code nobody has a rule for gets no guess');
is([cuJs.hsCodeFor('345'), cuJs.hsCodeFor(446), cuJs.hsCodeFor('')], ['6110.20.2020', '6110.30.1520', ''],
   'and the HS code goes with the category');
// A style keeps the category it has until its content or its yarn changes.
const cuOld = { content_code: '', material: 'NEW GRASSY (95A 5W)', duty_category: '345' };
cuOld.duty_basis = cuJs.dutyBasis(cuOld);
is([cuJs.dutyOf(cuOld), cuJs.dutyOf({ ...cuOld, content_code: 'Y' }), cuJs.dutyOf({ ...cuOld, material: '' })],
   ['345', '446', ''], 'a stored category stands until what it was read off changes');
is(/f\.duty_basis = dutyBasis\(f\);/.test(fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8')), true,
   'which the page remembers from the load');
const cuSave = cut(cuRepo, 'def write_style(', '# Everything that goes when a style does.');
is(cuSave.indexOf('was_basis = duty_basis(cur, style_id)') < cuSave.indexOf('UPDATE styles SET {sets}')
   && cuSave.indexOf('follow_duty(cur, style_id, was_basis)') > cuSave.indexOf('INSERT INTO styles'), true,
   'the server reads what it was before the write, and follows it after');
is(/follow_duty\(cur, new_id\)/.test(cut(cuRepo, 'def _import_into(', 'def _append_to_matrix_order(')), true,
   'an imported style follows the rule too');
is(/if key in \("content", "material"\) else None[\s\S]{0,260}?repo\.follow_duty\(cur, style_id, basis\)/
  .test(fs.readFileSync('backend/app/im_sheet_edit.py', 'utf8')), true, 'and so does a content or a yarn typed into the IM Sheet');
for (const key of ['ship_via', 'special_instructions', 'duty_category', 'hs_code']) {
  const quoted = new RegExp(`"${key}"`);
  const bare = (s) => s.replace(/^\s*#.*$/gm, '');
  is([/^FLAT = \[([\s\S]*?)^\]/m, /^_OPTION_COLS = \(([\s\S]*?)^\)/m].some((re) => quoted.test(bare(re.exec(cuRepo)[1])))
     || quoted.test(bare(fs.readFileSync('backend/app/auth.py', 'utf8'))), false, `no save can write ${key}`);
}
const cuShip = fs.readFileSync('frontend/src/sections/ShippingSection.jsx', 'utf8');
is([(cuShip.match(/readOnly/g) || []).length, (cuShip.match(/onChange=/g) || []).length], [5, 1],
   'five boxes on Shipping are only read, and the note is typed');
is(/update\(\{ notes: e\.target\.value \}\)/.test(cuShip), true, 'by the person who has something to say');
is(/duty_category:|onSection\('shipping'\)/.test(fs.readFileSync('frontend/src/sections/CostingInput.jsx', 'utf8')), false,
   'and the costing card reads the category without a button to change it');

// ---- construction, tension and the packing are fixed ----
// Asked for on 14 Dec 2026: "make the Value for Construction MACHINE KNIT is
// automatic and uneditable. Also with Tension make it Always LIHAT POLA for
// now" — and, of Tension, "also uneditable". Held as the hang tag is: every
// reader gets the two answers, and nothing can write another under them.
console.log('\n-- construction, tension and the packing are fixed --');
const fxJs = await import('../src/fixed.js');
const fxRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const fxSheet = fs.readFileSync('backend/app/im_sheet.py', 'utf8');
const fxEdit = fs.readFileSync('backend/app/im_sheet_edit.py', 'utf8');
const fxAuth = fs.readFileSync('backend/app/auth.py', 'utf8');
const fxBare = (s) => s.replace(/^\s*#.*$/gm, '');
is(fxJs.FIXED, { construction: 'MACHINE KNIT', tension: 'LIHAT POLA',
  bagging_method: 'MIX BULK PACKING', polybag_sticker: 'PCS PER BAG STICKER ONLY',
  packing_method: 'LGHT VAC PACK', packing_in_box: 'FLAT',
  box_labeling: 'BARCODED SHIPPING LABEL', ship_via: 'SEA OR AIR OK',
  special_instructions: 'AS USUAL. NOTHING SPECIAL' }, 'the answers, as they were asked for');
is(Object.fromEntries([.../^FIXED = \{([\s\S]*?)^\}/m.exec(fxRepo)[1]
  .matchAll(/"(\w+)": "([^"]+)",/g)].map((m) => [m[1], m[2]])), fxJs.FIXED,
   'the server and the pages hold the same ones');
is(/out\.update\(FIXED\)/.test(fxRepo), true, 'a loaded style is given them');
is(/s\.update\(repo\.FIXED\)/.test(fxSheet) && !Object.keys(fxJs.FIXED).some((k) => new RegExp(`s\\.${k}\\b`).test(fxSheet)), true,
   'and so is every style on the IM Sheet, which no longer reads the columns');
for (const key of ['construction', 'tension']) {
  const quoted = new RegExp(`"${key}"`);
  is(quoted.test(fxBare(/^FLAT = \[([\s\S]*?)^\]/m.exec(fxRepo)[1])), false,
     `a save does not write ${key}, whatever the form sends`);
  is(quoted.test(fxBare(/^_OPTION_COLS = \(([\s\S]*?)^\)/m.exec(fxRepo)[1])), false,
     `${key} is not offered as a list to pick from`);
  is(quoted.test(fxBare(fxAuth)), false, `${key} is no section’s to write`);
  is(new RegExp(`"${key}": \\(`).test(fxEdit), false, `the IM Sheet’s ${key} cell is refused on the server`);
  // Since 16 Dec 2026 neither is shown at all: the IM Sheet's columns went
  // in c95773d and the Yarn section's read-only boxes with them.
  is(imsAt(key), undefined, `${key} is no longer a column on the IM Sheet`);
  is(new RegExp(`FIXED\\.${key}|(field|mark)\\('${key}'\\)`).test(efSrc('YarnSection')), false,
     `the Yarn section has no ${key} box`);
  is(Object.values(efWants.ASKED).flat().includes(key) || Object.values(efWants.MARKED).flat().includes(key), false,
     `${key} never turns a button yellow: there is nothing to enter`);
}
// And the Index Matrix's copy went on 16 Dec 2026 (f067a58).
is(/FIXED\.construction|field\('construction'\)/.test(efSrc('MeasurementsSection')), false,
   'the Index Matrix has no Construction box either');
is(/field\('matrix_construction'\)/.test(efSrc('MeasurementsSection')), true,
   'and the stitch pattern beside it is still typed');

// The packing: "for packaging, Make the value for all of the attributes as
// in the screenshot by default and uneditable so whenever a style is added
// this value is added, and the only is editable for Pacakgin is the PIECES
// PER BOX section" (14 Dec 2026).
const fxPack = efSrc('PackagingSection');
const fxFlat = fxBare(/^FLAT = \[([\s\S]*?)^\]/m.exec(fxRepo)[1]);
for (const [key, cell] of [['bagging_method', 'bagging'], ['polybag_sticker', 'polybag'],
  ['packing_method', 'packing'], ['packing_in_box', 'in_box'], ['box_labeling', 'box_label'],
  ['ship_via', 'ship'], ['special_instructions', 'special']]) {
  is([fxFlat.includes(`"${key}"`), fxBare(fxAuth).includes(`"${key}"`), fxEdit.includes(`"${key}"`),
      imsAt(cell).edit], [false, false, false, null], `nothing can write ${key}`);
  is(imsSay(cell, { style: { ...fxJs.FIXED }, size: null, cw: null }), fxJs.FIXED[key],
     'and the IM Sheet prints it');
  // The Packaging section stopped printing them on 16 Dec 2026 (0d2a790):
  // the pieces per box are all it shows.
  is(fxPack.includes(`['${key}', '`), false, 'and the Packaging section no longer prints it');
}
is(/FIXED|SetBox|readOnly/.test(fxPack), false, 'nor any box there that is only read');
is([...fxPack.matchAll(/onChange=\{(.*)\}/g)].map((m) => m[1]),
   ['(v) => setValue(r.pom, s, v)', 'setSmWeight', 'setPcs(x.size)'],
   'the dimensions, the weight and the pieces per box are all that can be typed on it');
is((fxRepo.match(/return \[_settled\(r\) for r in cur\.fetchall\(\)\]/g) || []).length, 2,
   'the Database list and its export print the same automatic answers');

// The box: given to a new style, and never changed on one that has its own.
is(fxJs.BOX, { box_length_cm: 48, box_depth_cm: 41, box_height_cm: 39 }, 'the standard box');
is(/^BOX = \{"box_length_cm": 48, "box_depth_cm": 41, "box_height_cm": 39\}$/m.test(fxRepo), true,
   'the same on the server');
is(/if key not in payload or col in BOX:\n\s*continue/.test(fxRepo), true,
   'a save does not write the box, whatever the form sends');
is(/if is_new:\n\s*values\.update\(BOX\)/.test(cut(fxRepo, 'def write_style(', '# Everything that goes when a style does.')), true,
   'but a new style is given it');
is(/values\.update\(BOX\)/.test(cut(fxRepo, 'def import_style(', 'def _append_to_matrix_order(')), true,
   'and so is an imported one, in place of last season’s');
is(/"box_type_id", \*FIXED, \*BOX,/.test(fxRepo), true, 'which is not copied');
is(/\.\.\.BOX, pcs_per_box: ''/.test(fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8')), true,
   'the page shows it before the first save');
is(/SetBox|box_length_cm/.test(fxPack), false,
   'the box is no longer shown on the Packaging section (0d2a790)');
is(/for \(const k of Object\.keys\(BOX\)\) f\[k\] = s\[k\] \?\? '';/.test(fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8')), true,
   'a style saved with no box is not shown the standard one');
const fxCost = efSrc('CostingInput');
is(/box_length_cm/.test(fxCost) && !/update\(\{ \[k\]: v \}\)/.test(fxCost) && !/useBox/.test(fxCost), true,
   'the costing card reads the box and cannot change it either');

// ---- the Parameter page ----
// Asked for on 14 Dec 2026, over the Misc. row: "let's add a widget button
// called Parameter. that bring us to the settings. this settings is setting
// a parameter that change the constant that affect the formula. see in
// excel file that operations comes actuall in thousand number."
console.log('\n-- the Parameter page --');
const pmMod = await import('../src/parameters.js');
const pmPy = fs.readFileSync('backend/app/parameters.py', 'utf8');
const pmRoute = fs.readFileSync('backend/app/routers/parameters.py', 'utf8');
const pmPage = fs.readFileSync('frontend/src/pages/Parameter.jsx', 'utf8');
const pmMain = fs.readFileSync('backend/app/main.py', 'utf8');
const pmApp = fs.readFileSync('frontend/src/App.jsx', 'utf8');

// -- the way in --
is(INDEX_BOARDS[1].label, 'Parameter', 'its card is beside the IM');
is(hits('parameter'), ['Parameter'], 'its name finds it alone');
is(/<Route path="\/parameters" element=\{<Parameter \/>\} \/>/.test(pmApp), true, 'the page has an address');
is(/app\.include_router\(parameters\.router\)/.test(pmMain), true, 'and the app serves it');
is(/who: dict = Depends\(auth\.require_parameter_writer\)/.test(pmRoute), true,
   'only an account that may change them reaches the save');
is(['operator', 'editor', 'checker', 'guest', 'superadmin'].map((role) => sessMod.canEditParameters({ role })),
   [false, false, false, false, true], 'which is the superadmin');
is(/readOnly=\{!mayEdit\}/.test(pmPage), true, 'everybody else reads the boxes');

// -- the workbook's formula --
const pmHour = 37606.7422 * 1.6;
is(Math.round(pmMod.minutesIdr(26, pmHour)), 26074, '26 minutes of LINK is 26,074, as in the S27 IM MASTER');
is(pmMod.minutesIdr(0, pmHour), 0, 'no minutes cost nothing');
is([pmMod.minutesIdr(null, pmHour), pmMod.minutesIdr('', pmHour), pmMod.minutesIdr(26, null)], [null, null, null],
   'and nothing is made up where one half is missing');
const pmSheet = { ...imsData, season: { ...imsData.season, labour_idr_per_hour: pmHour } };
const pmCol = ims.buildColumns(pmSheet).find((c) => c.key === 'op_LINK');
is([pmCol.label, pmCol.cell(imsRows[0]), pmCol.note(imsRows[0])], ['Link (IDR)', '27,077', '27 minutes'],
   'the IM Sheet prints an operation in rupiah and keeps its minutes in the hint');
is([ims.draftOf(pmCol, imsRows[0]), pmCol.edit.says], ['27', 'the minutes'],
   'and what is typed there is still the minutes');

// -- a percentage is a fraction underneath --
const pmPct = { key: 'p', pct: true };
for (const [kept, seen] of [['0.2875', '28.75'], ['0.0035', '0.35'], ['0.02', '2'], ['0', '0'], ['0.5', '50']]) {
  is([pmMod.shown(pmPct, kept), pmMod.stored(pmPct, seen)], [seen, kept], `${kept} is shown as ${seen}% and goes back exact`);
}
is(pmMod.stored(pmPct, ''), null, 'an emptied box is nothing, not zero');
is(pmMod.changedOf([{ key: 'a' }, { key: 'b' }, { key: 'c' }], { a: '16500', b: '1.6', c: null },
                   { a: '16500.0', b: '1.7', c: '' }).map((f) => f.key), ['b'],
   'only a figure that differs is a change');

// -- what the server lets through --
const pmKeys = [...pmPy.matchAll(/^ {8}\("([a-z0-9_]+)",/gm)].map((m) => m[1]);
is(pmKeys.length > 30 && new Set(pmKeys).size === pmKeys.length, true, 'every constant is offered once');
for (const k of ['exchange_rate_idr_usd', 'labour_rate_idr_per_hour', 'labour_multiplier']) {
  is(pmKeys.includes(k), true, `${k} is one of them`);
}
is(/cost_recipe|knit_minutes_basis|raw_by_pricing_wt/.test(pmKeys.join()), false,
   'and the shape of the formula is not');
is(/raise Stale\(/.test(pmPy) && /HTTPException\(409/.test(pmRoute), true,
   'a figure somebody else has changed since is not overwritten');

// Asked for on 15 Dec 2026: "please optmize all pages for the tablet
// version". What can be quietly wrong: the IM Sheet draws only the rows on
// screen and finds them by height, so a height the page and the stylesheet
// disagree on puts every row in the wrong place further down.
console.log('\n-- Tablet View: every other screen --');
const taRow = (css) => /--ims-row: (\d+)px/.exec(css)?.[1];
is([/const ROW_H = (\d+);/.exec(imsPage)?.[1], /const ROW_H_TABLET = (\d+);/.exec(imsPage)?.[1]],
   [taRow(tvCssAll.slice(0, tvCssAll.length - tvCss.length)), taRow(tvCss)],
   'the IM Sheet rows are one height in the page and in the stylesheet, in both views');
is(/const rowH = tablet \? ROW_H_TABLET : ROW_H;/.test(imsPage)
   && /windowOf\(rows\.length, rowH, /.test(imsPage), true, 'and the rows on screen are found with it');
is(/const tapCell = \(ev\) => openCell\(ev, true\);/.test(imsPage)
   && /if \(why\) \{ if \(!quiet\) showToast\(why, 'error'\); return; \}/.test(imsPage), true,
   'a tap opens a cell, and says nothing on one that is not typed in');
is(tvSelectors.filter((s) => /\.page(?![\w.-])/.test(s) && !/:not\(\.page-editor\)|\.card-title\.tab/.test(s)), [],
   'what is for the other pages leaves the style editor out');
is(['.sheet-photo-add', '.pmx-photo-add', '.sy-shot .sy-add', '.pg-off', '.rpb-col-x', '.sheet-note-open', '.import-pick']
  .filter((c) => !tvSelectors.some((s) => s.endsWith(` ${c}`))), [],
   'no button waits for a pointer to arrive before it is drawn');
is(/@media screen and \(max-width: 1159px\) \{\n  :root\[data-view="tablet"\] \.sheet \{ zoom: /.test(tvCss)
   && (tvCss.match(/\.sheet \{ zoom/g) || []).length === (tvCss.match(/@media screen and [^{]*\{\n  :root\[data-view="tablet"\] \.sheet \{ zoom/g) || []).length,
   true, 'the print sheet is made smaller on the screen only, never on paper');

// Asked for on 15 Dec 2026, with the "+" beside the season framed in red:
// "it's better to show a button 'Import Style from past seaons or new' then
// if Import styles is clicked, the user can choose which styles to be
// imported and also a break down if that style also add everything or just
// few information like colorways, photo etc".
//
// What can be quietly wrong: half an import (six of ten made, and pressing
// again makes those six twice), a garment imported into a season that has
// it already, and a style's own parts lost for the shared ones.
console.log('\n-- importing many styles at once --');
const mnRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const mnRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
const mnUi = fs.readFileSync('frontend/src/sections/ImportMany.jsx', 'utf8');
const mnHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const mnParts = await import('../src/importParts.js');

// -- the server: all or nothing --
const mnMany = cut(mnRepo, 'def import_styles(', 'def importable_styles(');
is(/with transaction\(\) as conn:\n\s*with conn\.cursor\(row_factory=dict_row\) as cur:\n\s*return _import_checked\(cur, season, checked\)/.test(mnMany)
   && /for sid, want, collection in checked:\n\s*try:\n\s*made\.append\(_import_into\(cur, sid, season, collection, None, want\)\)/.test(mnMany), true,
   'every style is copied inside one transaction');
is(mnMany.indexOf('checked = _import_items(items, IMPORT_MANY_MAX)') < mnMany.indexOf('with transaction()'), true,
   'and every item is checked before anything is written');
is(/raise type\(exc\)\(f"Nothing was imported\. \{what\}: \{exc\}"\) from exc/.test(mnMany), true,
   'a failure says that nothing was imported, and which style it stopped at');
is(/if sid in seen:\n\s*raise ValueError/.test(mnMany), true, 'one style ticked twice is refused');
is(/checked\.append\(\(sid, _import_parts\(it\.get\("parts"\)\), collection\)\)/.test(mnMany), true,
   'each style’s parts are checked the way the one-style import checks them');
is(/checked = _import_items\(items, IMPORT_MANY_MAX\)/.test(mnMany)
   && /if len\(items\) > most:\n\s*raise ValueError/.test(mnRepo), true, 'and there is a most at once');
// The one-style import is the same copy, not a second one.
is(/return _import_into\(cur, source_id, season, collection, name, want\)/.test(cut(mnRepo, 'def import_style(', 'IMPORT_MANY_MAX')), true,
   'the one-style import and the many-style one make the same copy');
is(/@router\.post\("\/import-many", status_code=201\)\ndef import_many\(payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_style_maker\)\):/.test(mnRoute), true,
   'importing many asks what making a style asks');
is(mnRoute.indexOf('@router.get("/importable")') < mnRoute.indexOf('@router.get("/{style_id}")')
   && mnRoute.indexOf('@router.post("/import-many"') < mnRoute.indexOf('@router.post("/{style_id}'), true,
   'both routes come before /{style_id}, which would take their names for an id');

// -- the garment the season has already --
is(/AND t\.product_id = s\.product_id/.test(cut(mnRepo, 'def importable_styles(', 'def _import_into(')), true,
   'a style says when the season has its garment already, by the product the two share');
const mnList = fs.readFileSync('frontend/src/sections/StyleChooser.jsx', 'utf8');
is(/disabled=\{Boolean\(r\.already\) \|\| busy\}/.test(mnList), true, 'and that one cannot be ticked');
is(/const free = list\.filter\(\(r\) => !r\.already\);/.test(mnList), true, 'not even by ticking its whole collection');

// -- what each brings --
const mnRows = [{ id: 1, collection: 'BEACH' }, { id: 2, collection: null }, { id: 3, collection: 'BEACH' }];
const mnShared = ['card', 'photo'];
is(mnParts.importItems(mnRows, { 1: null, 2: ['colorways'] }, mnShared, true, ''),
   [{ id: 1, parts: ['card', 'photo'], collection: 'BEACH' },
    { id: 2, parts: ['colorways'], collection: '' }],
   'only the ticked styles go, each with its own parts or the shared ones, in the collection it was in');
is(mnParts.importItems(mnRows, { 3: null }, mnShared, false, ' NEW ONE '),
   [{ id: 3, parts: ['card', 'photo'], collection: 'NEW ONE' }], 'or all into the one collection named');
is(mnParts.importItems(mnRows, { 1: [] }, mnShared, true, '')[0].parts, [],
   'a style told to bring nothing brings nothing, rather than the shared parts');
is([mnParts.partsLabel(mnParts.ALL_PARTS), mnParts.partsLabel([]), mnParts.partsLabel(['card', 'photo'])],
   ['Everything', 'Only the name', '2 of 9 parts'], 'and its button says how much');
is(/onChange=\{\(\) => setOwn\(r\.id, togglePart\(parts, p\.key\)\)\}/.test(mnList), true,
   'a style’s own boxes tie the BOM to the colourways, as the shared ones do');

// -- where it opens --
const mnCodes = ['F28', 'S28', 'F27', 'S27', 'F26', 'S26', 'F25'];
is([mnParts.defaultSource(mnCodes, 'S27'), mnParts.defaultSource(mnCodes, 'F28'),
    mnParts.defaultSource(['S27', 'F26'], 'S27'), mnParts.defaultSource(['S27'], 'S27')],
   ['S26', 'F27', 'F26', ''], 'on the same half of the year before, or the newest season before it');
is([mnParts.defaultSource(mnCodes, 'F29'), mnParts.defaultSource(['F28', 'S28', 'F27'], 'S30'),
    mnParts.defaultSource(['F28', 'S28'], 'S27')],
   ['F28', 'F28', 'F28'], 'and for a season not made yet, the newest one before it (or any, when none is)');

// Asked for on 15 Dec 2026: "when creating a new seasons add choice to copy
// information from the past seasons … so create a fresh seasons or a copy
// paste from past seasons". What can be quietly wrong: a season left behind
// by a copy that failed half way, a copy costed on another season's rates,
// and a copy that an account which may not make styles can start.
console.log('\n-- a new season: fresh, or a copy --');
const nsUi = fs.readFileSync('frontend/src/sections/NewSeason.jsx', 'utf8');
const nsMeta = fs.readFileSync('backend/app/routers/meta.py', 'utf8');
const nsMake = cut(mnRepo, 'def create_season(', 'def _copy_season_rates(');
const nsRates = cut(mnRepo, 'def _copy_season_rates(', 'def importable_styles(');
is(/onClick=\{\(\) => setAdding\(true\)\}/.test(mnHome) && !/home-plus/.test(mnHome), true,
   'the + beside the season opens the new season, nothing in between');
is(/<strong>Fresh<\/strong>/.test(nsUi) && /<strong>Copy from a past season<\/strong>/.test(nsUi), true,
   'which asks: fresh, or a copy of a past season');
is(/disabled=\{!mayCopy \|\| busy\}/.test(nsUi) && /const \[mayCopy\] = useState\(\(\) => canAddStyle\(readSession\(\)\)\);/.test(nsUi)
   && /@router\.post\("\/season\/copy", status_code=201\)\ndef copy_season\(payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_style_maker\)\):/.test(nsMeta), true,
   'a copy makes styles, so only whoever may make a style can start one, here and on the server');
is(nsMeta.indexOf('@router.post("/season/copy"') < nsMeta.indexOf('@router.post("/{kind}"'), true,
   'and its route is read before the one that adds any list entry');
is(/setPicked\(Object\.fromEntries\(\(r \|\| \[\]\)\.map\(\(x\) => \[x\.id, null\]\)\)\);/.test(nsUi), true,
   'every style starts ticked: a copy is the season again, less what does not run');
is(/if \(copy && !sure\) \{ setSure\(true\); return; \}/.test(nsUi), true,
   'a copy is said back once, how many and from where, before it runs');
is(/items: importItems\(rows, picked, shared, true, ''\),/.test(nsUi), true,
   'each style into the collection it was in');
is(/api\.importableStyles\(source, NOT_YET\)/.test(nsUi) && /const NOT_YET = 'new';/.test(nsUi), true,
   'the list is not asked against the season it comes from, which would mark every style as there already');
// The server: one transaction, the season with its styles.
is(/with transaction\(\) as conn:[\s\S]*?season_id = _season_id\(cur, code\)[\s\S]*?_copy_season_rates\(cur, source_id, season_id\)[\s\S]*?made = _import_checked\(cur, code, checked\)/.test(nsMake), true,
   'the season, its rates and its styles are made in one transaction');
is(nsMake.indexOf('checked = _import_items(') < nsMake.indexOf('with transaction()'), true,
   'every style checked before the season is made');
is(/if cur\.fetchone\(\):\n\s*raise ValueError\(f"\{code\} exists already"\)/.test(nsMake), true,
   'a season that exists is not copied over');
is(/if source == code:\n\s*raise ValueError/.test(nsMake), true, 'nor copied from itself');
is(/AND column_name NOT IN \('id', 'season_id'\)/.test(nsRates)
   && /DELETE FROM season_rates WHERE season_id = %s/.test(nsRates)
   && /INSERT INTO duty_categories/.test(nsRates), true,
   'the copy is costed on the source’s rates and duty categories, every column but the keys');
is(/SEASON_COPY_MAX = 1000/.test(mnRepo), true, 'and a whole season fits: F26 has 316 styles');

// ---- a heading's colour ----
// Asked for on 18 Dec 2026: "in IM, the header can be clicked and each time
// changes the color. color list: Green, Yellow, Grey, Red, Blue, Pink, Red,
// Black" — Red is named twice; it is in the cycle once.
console.log('\n-- a heading’s colour --');
const hcList = JSON.parse(`[${/export const HEAD_COLORS = \[([^\]]*)\]/.exec(imsPage)[1].replace(/'/g, '"')}]`);
is(hcList, ['green', 'yellow', 'grey', 'red', 'blue', 'pink', 'black'],
   'the colours, in the order a click walks them, green first');
is(/^HEADER_COLORS = \("green", "yellow", "grey", "red", "blue", "pink", "black"\)$/m.test(imsPy), true,
   'and the server holds the same list');
const hcMig = fs.readFileSync('backend/migrations/versions/0054_im_sheet_header_colors.py', 'utf8');
is(/CHECK \(color IN\s*\('yellow', 'grey', 'red', 'blue', 'pink', 'black'\)\)/.test(hcMig), true,
   'the table takes every colour but green, which is never stored');
is(/PRIMARY KEY \(season_id, column_key\)/.test(hcMig) && /REFERENCES seasons\(id\) ON DELETE CASCADE/.test(hcMig), true,
   'one colour per heading per season');
const hcNext = (c) => hcList[(hcList.indexOf(c || 'green') + 1) % hcList.length];
is(/export const nextColor = \(color\) => \(\n\s*HEAD_COLORS\[\(HEAD_COLORS\.indexOf\(color \|\| 'green'\) \+ 1\) % HEAD_COLORS\.length\]\);/.test(imsPage), true,
   'a click is the next colour, and black goes round to green');
is([hcNext(undefined), hcNext('pink'), hcNext('black')], ['yellow', 'black', 'green'], 'as the cycle reads');
// Who: anybody but a guest. A colour is a mark on the sheet, not a figure.
is(/@router\.put\("\/\{season\}\/header-color"\)\ndef set_header_color\(season: str, payload: dict = Body\(\.\.\.\),\n\s*who: str = Depends\(auth\.require_operator\)\):/.test(imsRoute), true,
   'the server lets anybody signed in but a guest colour a heading');
is(/const mayTint = useMemo\(\(\) => canWrite\(readSession\(\)\), \[\]\);/.test(imsPage), true,
   'and the page asks the same question');
is(/if \(!mayTint\) return <span className="ims-label">\{c\.label\}<\/span>;/.test(imsPage), true,
   'a guest sees the plain name, with nothing to click');
// What is clicked: the name, never the funnel beside it.
is(/<button type="button" className="ims-label ims-tint-btn"\n\s*onClick=\{\(\) => cycleTint\(c\.key\)\}/.test(imsPage), true,
   'the heading’s name is the button');
is((imsPage.match(/\{label\(c\)\}\n\s*\{funnel\(c\)\}/g) || []).length, 2,
   'on the frozen headings and on the rest, each beside its own funnel');
// Saving: where, and what green does.
// The last function in the module, so it runs to the end of the file.
const hcFn = teEdit.slice(teEdit.indexOf('def set_header_color('));
is(/if color == "green":\n\s*cur\.execute\("DELETE FROM im_sheet_header_colors"/.test(hcFn), true,
   'green takes the heading’s row away');
is(/ON CONFLICT \(season_id, column_key\)\n\s*DO UPDATE SET color = EXCLUDED\.color/.test(hcFn), true,
   'any other colour replaces the one before');
is(/"header_colors": header_colors,/.test(imsPy), true, 'the sheet is loaded with its colours');
is(/setData\(d\); setTints\(d\.header_colors \|\| \{\}\);/.test(imsPage), true,
   'and the page draws them from the first frame');
// Three quick clicks: each starts where the last left, and only the newest
// answer for a heading is taken.
is(/const was = tintsNow\.current\[key\] \|\| 'green';/.test(imsPage), true,
   'a click starts from the colour the click before left, not the last render’s');
is((imsPage.match(/if \(tintSeq\.current\[key\] !== seq \|\| seasonNow\.current !== season\) return;/g) || []).length, 2,
   'an older answer, or one for the season just left, is dropped');
is(/setTints\(with_\(tintsNow\.current, was\)\);\n\s*showToast\(/.test(imsPage), true,
   'a save that fails puts the colour back and says why');
// Drawn: a rule per colour, and dark text on the three pale ones.
for (const c of hcList.slice(1)) {
  is(new RegExp(`\\.ims \\.ims-heads th\\.ims-tint-${c} +\\{ background: #[0-9A-F]{6}; color: #[0-9A-Fa-f]{3,6}; \\}`).test(asCss), true,
     `${c} has its rule`);
}
is(/th:is\(\.ims-tint-yellow, \.ims-tint-grey, \.ims-tint-pink\) \.colf-btn:not\(\.on\):not\(\.sorted\) \{/.test(asCss), true,
   'the funnel turns dark on the pale ones, unless it is filtering');

// ---- the checklist, back on the front door ----
// Asked for on 22 Dec 2026: a card beside Release Plan, and only the five
// steps the Matrix Masters still carry. The card is hidden since 29 Dec 2026.
console.log('\n-- the checklist and its five steps --');
const ckBoards = fs.readFileSync('frontend/src/boards.js', 'utf8');
const ckHome = fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8');
const ckRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
is(/'\/checklist'/.test(ckBoards.replace(/^\s*\/\/.*$/gm, '')), false, 'its card is on no row');
is(/<Link to="\/checklist" className="home-card">/.test(ckHome), false,
   'and the old commented-out card is gone, not left to be uncommented twice');

const ckSteps = cut(ckRepo, 'CHECKLIST_STEPS = [', 'STEP_CODES = ');
is([...ckSteps.matchAll(/"code": "([^"]+)"/g)].map((m) => m[1]),
   ['P', 'S', 'C-PB', 'SW-S', 'SW-R'], 'five steps, in the workbook order');
is(/S&P|Discuss/.test(ckSteps), false, 'called what they were before 29 Dec (rolled back 30 Dec 2026)');
is([...ckSteps.matchAll(/"code": "([^"]+)", "short": "([^"]+)"/g)].map((m) => [m[1], m[2]]), [['SW-S', 'SW-S/P']], 'but SW-S, which reads SW-S/P');
is((fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8').match(/\{st\.short \|\| st\.code\}/g) || []).length
   + (fs.readFileSync('frontend/src/pages/Checklist.jsx', 'utf8').match(/\{s\.short \|\| s\.code\}/g) || []).length, 3, 'on the card, on paper and on the Checklist');
is(/"auto": True/.test(ckSteps), false, 'all of them ticked by hand');
is(/AUTO_STEPS|_IM_P_RULE|_C_IM_RULE|\{IM_P\}|\{C_IM\}/.test(ckRepo), false,
   'the computed IM-P and C-IM are gone with the IM tick they hung off');
is((ckRepo.match(/\.replace\("\{STEPS_DONE\}", _STEPS_DONE\)/g) || []).length, 2,
   'the Checklist and the Matrix read ticks through one fragment');
is(/AND st\.step = ANY \(%s\)/.test(ckRepo), true,
   'which reads only the steps still on the list');
is(/if step not in STEP_CODES:/.test(cut(ckRepo.slice(ckRepo.indexOf('def set_step(')), 'def set_step(', '\n# ---')), true,
   'and a tick for a step that went is refused');
is(/DELETE FROM style_steps WHERE step/.test(ckRepo), false,
   'while the ticks already made are kept, not deleted');


// ---- the season list scrolls ----
// Asked for on 22 Dec 2026: a season every half-year means the list only
// grows, so it stops at about six and scrolls, in both views.
console.log('\n-- the season list scrolls --');
const slCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
const slTag = fs.readFileSync('frontend/src/components/SeasonTag.jsx', 'utf8');
const slMenu = cut(slCss, '.band-season-menu {', '.band-season-pick {');
is(/max-height: 216px; overflow-y: auto;/.test(slMenu), true,
   'the list stops at about six and a half seasons and scrolls');
is(/:root\[data-view="tablet"\] \.band-season-menu \{ max-height: min\(310px, 60vh\);/
   .test(slCss), true, 'and so does the tablet one, with its taller rows');
is(/ref=\{menu\}/.test(slTag)
   && /querySelector\('\.band-season-pick\.on'\)\s*\?\.scrollIntoView\(\{ block: 'nearest' \}\)/
   .test(slTag), true, 'opening it brings the season showing into view');


// ---- the checklist chips on a Matrix card, pressed ----
// Asked for on 22 Dec 2026: yellow while a step is waiting, grey once it
// is done, and a press ticks or unticks it.
console.log('\n-- the chips on a card tick --');
const tkCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const tkMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const tkCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
is(/className=\{`sheet-step is-tick\$\{mark \? ' done' : ' is-wanted'\}`\}/.test(tkCard), true,
   'a chip is a button, wanted until it is done');
is(/onClick=\{\(e\) => \{ e\.stopPropagation\(\); onStep\(s, st\.code, !mark\); \}\}/.test(tkCard),
   true, 'and pressing it asks for the other state, without opening the card');
is(/if \(!onStep\) \{\s*return \(\s*<span key=\{st\.code\}/.test(tkCard), true,
   'with no onStep it is the plain chip — paper and the report are untouched');
is(/\.sheet-step\.is-tick\.is-wanted \{ background: #FFFF00;/.test(tkCss), true,
   'waiting is THE yellow');
is(/\.sheet-step\.is-tick\.done \{ background: #C8CCC9;/.test(tkCss), true,
   'and done is grey');
is(/\.sheet-step\.done \{ background: #1b1b1b;/.test(tkCss), true,
   'while the printed chip keeps its black');
is(/const onStep = canWrite\(readSession\(\)\) \? proxyRef\.current\.onStep : null;/.test(tkMx),
   true, 'anybody who may write may tick — the API\u2019s rule, not the arranging one');
is(/onStep=\{onStep\}/.test(tkMx), true, 'and the Matrix card is handed it');
is(/await api\.setStep\(row\.id, code, on, who\)/.test(tkMx)
   && /put\(was\);/.test(tkMx), true,
   'the tick is the Checklist page\u2019s write, and a refusal puts it back');
is(/if \(stepBusy\.current\.has\(key\)\) return undefined;/.test(tkMx), true,
   'and a second press while the first is out is dropped');


// ---- the operator renames a style on its card ----
// Asked for on 22 Dec 2026: a click on the name in the Matrix Master
// retypes it, and it is the operator's to do.
console.log('\n-- renaming on the card --');
const rnCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
const rnMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
const rnRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
const rnRoute = fs.readFileSync('backend/app/routers/matrix.py', 'utf8');
is(/onClick=\{onRename && !renaming\s*\? \(e\) => \{ e\.stopPropagation\(\); setRenaming\(true\); \} : undefined\}/
   .test(rnCard), true, 'a click on the name opens the box, only when it may');
is(/<textarea ref=\{nameRef\} className="sheet-name-input"/.test(rnCard), true,
   'which is a box in the name\u2019s own place');
is(/if \(e\.key === 'Enter'\) \{ e\.preventDefault\(\); e\.currentTarget\.blur\(\); \}/.test(rnCard)
   && /e\.currentTarget\.value = s\.name;/.test(rnCard), true,
   'Enter keeps it, Escape puts the old name back');
is(/if \(!next \|\| next === s\.name\) return;/.test(rnCard), true,
   'an emptied or unchanged name saves nothing');
is(/\{\.\.\.\(drag && !renaming \? drag\.handlers : \{\}\)\}/.test(rnCard), true,
   'and the card cannot be picked up while the name is being typed');
is(/onRename: \(s, name\) => h\.current\.save\(s, 'name', name\),/.test(rnMx)
   && /onRename=\{r\.locked \? null : proxies\.onRename\}/.test(rnMx), true,
   'the Matrix hands it the save, through the operator\u2019s set of proxies');
is(/def update\(style_id: int, payload: dict = Body\(\.\.\.\),\s*who: dict = Depends\(auth\.require_matrix_writer\)\)/
   .test(rnRoute), true, 'which the server keeps to the operator too');
const rnUpd = cut(rnRepo, 'def update_matrix_fields(', 'def set_matrix_order(');
is(/raise ValueError\("A style needs a name"\)/.test(rnUpd), true,
   'the server refuses an empty name');
is(/\.strip\(\)\.upper\(\)/.test(rnUpd), true, 'and stores it in capitals, as every name is');
is(/_record_rename\(cur, style_id, "style", was\["style_name"\], new_name\)/.test(rnUpd)
   && /_ensure_product\(cur, style_id\)/.test(rnUpd), true,
   'and records the rename the way the style editor does');
is(/row\["name"\] = new_name/.test(rnUpd), true,
   'answering with the name under the key the sheet reads');


// -- the style lock (22 Dec 2026) --
// "a switch to lock a style editor so information about that style neither
// can be deleted or edited. and when the switch turns it back to editable
// there will be a pop up to ask if we are sure".
console.log('\n-- the style lock --');
{
  const lkMig = fs.readFileSync('backend/migrations/versions/0055_style_lock.py', 'utf8');
  is(/revision = "0055_style_lock"\ndown_revision = "0054_im_sheet_header_colors"/.test(lkMig), true,
     'the migration follows the last one');
  is(/BEFORE UPDATE OR DELETE ON styles/.test(lkMig), true,
     'the database refuses a change to a locked style, and its deletion');
  for (const t of ['style_colorways', 'style_sizes', 'style_measurements', 'style_trims',
                   'style_operations', 'style_operation_actuals', 'field_marks', 'colorway_links']) {
    is(new RegExp(`"${t}": \\(`).test(lkMig), true, `and to anything on ${t}`);
  }
  is(/BEFORE INSERT OR UPDATE OR DELETE ON colorway_yarns/.test(lkMig), true,
     'and to the yarn lines, which hang off a colourway');
  is(/'matrix_order', 'matrix_parked',\s*'syav_order', 'av000_order'/.test(lkMig), true,
     'where the card sits on a sheet stays free');
  is(/style_steps/.test(cut(lkMig, 'STYLE_CHILDREN = {', '}')), false,
     'and so do the checklist ticks');
  const lkMain = fs.readFileSync('backend/app/main.py', 'utf8');
  is(/if getattr\(exc, "sqlstate", None\) == "SL423":/.test(lkMain)
     && /status_code=423/.test(lkMain), true, 'the refusal reaches the screen as a 423 with its sentence');
  const lkRoutes = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
  is(/@router\.post\("\/\{style_id\}\/lock"\)\ndef lock\(style_id: int, payload: dict = Body\(\.\.\.\),\n\s*who: dict = Depends\(auth\.require_panel_writer\)\)/
     .test(lkRoutes), true, 'locking is the accounts that may delete a style');
  is(/repo\.set_style_lock\(style_id, locked, who\["username"\]\)/.test(lkRoutes), true,
     'and the name on it comes from the token');
  const lkRepo = fs.readFileSync('backend/app/repo.py', 'utf8');
  is(/"locked_at", "locked_by",\n/.test(lkRepo.split('\n_IMPORT_SKIP = {')[1].split('\n}')[0]), true, 'a copy into another season starts open');
  is(/"locked_at": s\["locked_at"\], "locked_by": s\["locked_by"\]/.test(lkRepo), true,
     'the style arrives with its lock');
  is(/s\.locked_at IS NOT NULL AS locked,/.test(lkRepo), true, 'and so does each Matrix card');
  const lkEd = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
  is(/role="switch" aria-checked=\{locked\}/.test(lkEd), true, 'the editor draws a switch');
  is(/onClick=\{\(\) => \(locked \? setAskUnlock\(true\) : switchLock\(true\)\)\}/.test(lkEd), true,
     'locking is one press, unlocking asks first');
  const lkAsk = cut(lkEd.slice(lkEd.indexOf("open={askUnlock}")), "open={askUnlock}", "/>");
  is(/title=\{`Make \$\{form\.name \|\| 'this style'\} editable\?`\}/.test(lkAsk)
     && /onConfirm=\{\(\) => switchLock\(false\)\}/.test(lkAsk), true,
     'the pop-up asks whether to make this style editable');
  is(/if \(on && dirty\) \{/.test(lkEd), true, 'unsaved typing is not locked in');
  is(/\{id && mayEditPanel && \(/.test(lkEd) && /const mayEditPanel = \([^;]*\)\)\)\n\s*&& !locked;/.test(lkEd), true,
     'a locked style offers no Delete');
  is(/repo\.refuse_if_locked\(style_id, other\)/.test(lkRoutes)
     && /"""Split this style out onto a product of its own\."""\n\s*repo\.refuse_if_locked\(style_id\)/.test(lkRoutes), true,
     'linking seasons, which moves the free product_id, is refused by the route');
  const lkUp = fs.readFileSync('backend/app/routers/uploads.py', 'utf8');
  is((lkUp.match(/repo\.refuse_if_locked\(style_id\)\n\n?\s*path = await _store/g) || []).length, 2,
     'and a photo is refused before it is stored, so no orphan file is left');
  is(/\.lock-switch:not\(\.on\):hover:not\(:disabled\)/.test(fs.readFileSync('frontend/src/styles.css', 'utf8')), true,
     'hovering the switch once it is on does not paint its word the colour of its background');
  const lkApi = fs.readFileSync('frontend/src/api.js', 'utf8');
  is(/setStyleLock: \(id, locked\) => request\(`\/api\/styles\/\$\{id\}\/lock`/.test(lkApi), true,
     'the switch calls the lock route');
}

// -- the lock on a Matrix card (22 Dec 2026): "SHOW the lock switch in
// matrix as well at the top right corner on the image" --
console.log('\n-- the lock on a Matrix card --');
{
  const lcCard = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
  const lcMx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  const lcCss = fs.readFileSync('frontend/src/styles.css', 'utf8');
  is(/\{showLock && \(onLock \|\| s\.locked\) && \(\n\s*<button type="button" role="switch" aria-checked=\{!!s\.locked\}/.test(lcCard), true,
     'the card draws a switch on its photo, where the sheet asks for one');
  is(lcCard.indexOf('className={`sheet-lock') > lcCard.indexOf('className={`sheet-photo')
     && lcCard.indexOf('className={`sheet-lock') < lcCard.indexOf('className="sheet-photo-add"'), true,
     'inside the photo frame');
  is(/\.sheet-lock \{\n\s*position: absolute; top: 2px; right: 2px;/.test(lcCss), true,
     'in its top-right corner, opposite the note');
  is(/disabled=\{!onLock\}/.test(lcCard), true, 'and only a switch for whoever is handed onLock');
  is(/showLock\n\s*onLock=\{onLock\}/.test(lcMx), true, 'the Matrix shows it');
  is(/<SheetCard[^>]*showLock/.test(fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8')), false,
     'paper does not');
  is(/const onLock = canEditPanel\(readSession\(\)\) \? proxyRef\.current\.onLock : null;/.test(lcMx), true,
     'the accounts that may lock in the editor may lock here');
  is(/if \(!on && !asked\) \{ setUnlockAsk\(row\); return; \}/.test(lcMx), true,
     'unlocking from a card asks first, as the editor does');
  is(/open=\{!!unlockAsk\}/.test(lcMx) && /lockStyle\(r, false, true\)/.test(lcMx), true,
     'and only the pop-up’s yes takes it off');
}

// -- the rename to DEV DASHBOARD, with PT In Fashion's icon (22 Dec 2026) --
console.log('\n-- DEV DASHBOARD --');
{
  const rbMark = fs.readFileSync('frontend/src/components/Wordmark.jsx', 'utf8');
  is(/export const APP_NAME = 'DEV DASHBOARD';/.test(rbMark), true, 'the app is called DEV DASHBOARD');
  is(/\{APP_NAME_FULL && <span className="logo-expand">/.test(rbMark), true,
     'and has no abbreviation left to expand');
  is(/<img className="logo-tile" src="\/icon\.svg#[^"]+" alt="PT In Fashion" \/>\n\s*<span className="logo-mark">/.test(rbMark), true,
     'PT In Fashion’s mark stands beside it on every header (25 Dec 2026)');
  const rbHtml = fs.readFileSync('frontend/index.html', 'utf8');
  is(/<title>DEV DASHBOARD — PT In Fashion<\/title>/.test(rbHtml), true, 'the tab says so');
  is(/<link rel="icon" href="\/favicon\.ico"/.test(rbHtml)
     && fs.existsSync('frontend/public/favicon.ico'), true, 'with PT In Fashion’s icon');
  is(/<link rel="icon" href="\/icon\.svg" type="image\/svg\+xml" \/>/.test(rbHtml)
     && fs.existsSync('frontend/public/icon.svg')
     && rbHtml.indexOf('/icon.svg') < rbHtml.indexOf('/favicon.ico'), true,
     'the SVG mark the HR app shows comes first, as the one a browser picks');
  is(/<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" \/>/.test(rbHtml)
     && fs.existsSync('frontend/public/apple-touch-icon.png'), true, 'and its home-screen icon');
  is(/title="Dev Dashboard"/.test(fs.readFileSync('backend/app/main.py', 'utf8')), true, 'the API is renamed too');
}

// -- the IM Sheet's Import --
// 22 Dec 2026: "let's add button to import. but when the team import, we
// will show the summary a list of things that will be updated."
console.log('\n-- the IM Sheet\u2019s Import --');
{
  const size = (z, o, pcs) => ({ size: z, sort_order: o, pcs_per_box: pcs, whls: 61, retail: 140,
    estimated: [], missing: [] });
  const style = (id, name, cw, more = {}) => ({
    id, style_name: name, style_number: 800 + id, ops: {}, based_body: 'SEA',
    whls_line_price_usd: 61, whls_retail_price_usd: 140,
    sizes: [size('X/S', 1, 26), size('S/M', 2, 24)],
    colorways: [{ id: cw, ws_tag_color: 'RED', whs_channel: '000', yarns: [] },
                { id: cw + 1, ws_tag_color: 'BLUE', whs_channel: '000', yarns: [] }],
    ...more });
  const data = { season: imsData.season, operations: [], max_slot: 0,
    styles: [style(10, 'IMPORT ME', 501), style(11, 'SHUT', 601, { locked: true })] };
  const rows = ims.expandRows(data.styles);
  const cols = [...ims.FROZEN, ...ims.buildColumns(data)];
  const at = (k) => cols.find((c) => c.key === k);
  const keys = ['based_body', 'pcs', 'retail', 'cw_whs', 'total'];
  const shown = keys.filter((k) => at(k));
  const head = ['DESCRIPTION', 'WS TAG COLOR', ...shown.map((k) => at(k).label), ims.ROW_ID];
  const lineOf = (r) => [at('description').cell(r), at('colour').cell(r),
    ...shown.map((k) => at(k).cell(r)), ims.rowIdOf(r)];
  const file = () => [head, ...rows.map(lineOf)];
  const col = (k) => head.indexOf(at(k).label);
  const plan = (t) => ims.planImport(t, cols, rows);

  is(plan(file()).changes.length, 0, 'the export sent straight back changes nothing');
  is(plan(file()).read, rows.length, 'and every row of it is read');

  // What Excel does to a file it opens and saves.
  const excel = file();
  excel.slice(1).forEach((r) => { r[col('retail')] = '140'; });
  is(plan(excel).changes.length, 0, 'nor does one Excel has rewritten: $140.00 back as 140');

  const one = file();
  one[1][col('retail')] = '$150.00';
  const p1 = plan(one);
  is(p1.changes.length, 1, 'a price changed on one row is one change');
  is(p1.changes[0]?.cell, { style_id: 10, key: 'retail', label: at('retail').label, value: '150' },
     'sent as the figure, for the style');

  const many = file();
  many.slice(1).forEach((r) => { if (r[0].startsWith('IMPORT ME')) r[col('retail')] = '150'; });
  is(plan(many).changes.length, 1, 'the same price on every row of the style is still one change');

  const size1 = file();
  size1[1][col('pcs')] = '30';
  const ps = plan(size1).changes;
  is(ps.length === 1 && ps[0].cell.size === 'X/S' && ps[0].cell.value === '30', true,
     'pieces in a box are changed for the size the row is');

  const clash = file();
  clash[1][col('pcs')] = '30';
  clash[2][col('pcs')] = '31';      // the other colour of the same size
  const pc = plan(clash);
  is(pc.changes.length, 0, 'one cell given two values is not imported');
  is(pc.problems.length, 1, 'and is said, so the file can be put right');

  const bad = file();
  bad[1][col('pcs')] = 'lots';
  is(plan(bad).problems[0]?.text.includes('takes a number'), true, 'a word in a number column is refused before it is sent');

  const shut = file();
  shut.slice(1).forEach((r) => { if (r[0].startsWith('SHUT')) r[col('based_body')] = 'AIR'; });
  const pl = plan(shut);
  is([pl.changes.length, pl.locked.length], [0, 1], 'a locked style is left alone, and listed');

  const named = file().map((r) => r.slice(0, -1));   // no ROW ID column
  named[1][col('based_body')] = 'AIR';
  is(plan(named).changes[0]?.cell.style_id, 10, 'a file with no ROW ID finds its rows by description and colour');

  const stray = file();
  stray.push(['SOMETHING ELSE - X/S', 'GREEN', ...shown.map(() => ''), '999:X/S:1']);
  is(plan(stray).unmatched.length, 1, 'a row that is not in the season is skipped, and counted');

  if (at('total')) {
    const worked = file();
    worked[1][col('total')] = '1';
    is(plan(worked).fixed, [at('total').label], 'a worked-out column changed in the file is named, not imported');
  }

  is(ims.planImport([['NOTHING', 'HERE']], cols, rows).error ? true : false, true,
     'a file that is not the sheet is turned away');
  is(/ROW_ID\]/.test(imsPage) && /rowIdOf\(r\)/.test(imsPage), true, 'the export writes the ROW ID last');
  is(/<ImportReview/.test(imsPage) && /api\.setImSheetCells/.test(imsPage), true,
     'Import shows the summary, and stores only from it');
  is(/\{mayEdit && \(\s*<>\s*<input ref=\{pickFile\}/.test(imsPage), true, 'only the accounts that may type into the sheet may import');
  const edPy = fs.readFileSync('backend/app/im_sheet_edit.py', 'utf8');
  is(/def set_cells\(/.test(edPy) && (edPy.match(/_apply\(cur, style, key/g) || []).length, 2,
     'a typed cell and an imported one are stored by the same code');
}

// -- the IM Sheet's Export as .xlsx --
// 22 Dec 2026: "make the export can be selected to be in .xlsx format".
console.log('\n-- Export as .xlsx --');
{
  const xl = await import('../src/xlsx.js');
  const zlib = await import('node:zlib');
  is(xl.cellOf('63'), { n: 63, fmt: null }, 'a plain figure is a number');
  is(xl.cellOf('$63.00'), { n: 63, fmt: '$#,##0.00' }, 'money is a number shown as money');
  is(xl.cellOf('−$4.2500'), { n: -4.25, fmt: '$#,##0.0000' }, 'with the sheet\u2019s own minus, and its places');
  is(xl.cellOf('97.93%'), { n: 0.9793, fmt: '0.00%' }, 'a percentage is the fraction Excel keeps');
  is(xl.cellOf('67,268'), { n: 67268, fmt: '#,##0' }, 'grouped thousands are a number');
  is(xl.cellOf('000'), { s: '000' }, 'a code keeps its zeros');
  is(xl.cellOf('X/S'), { s: 'X/S' }, 'a size is not a date');
  is(xl.cellOf('2064:X/S:5531'), { s: '2064:X/S:5531' }, 'nor is a ROW ID anything but text');
  is(xl.cellOf('1234567890123456'), { s: '1234567890123456' }, 'too long to hold exactly stays text');
  is(xl.cellOf(''), null, 'an empty cell is left out');
  is([xl.colName(0), xl.colName(25), xl.colName(26), xl.colName(701)], ['A', 'Z', 'AA', 'ZZ'], 'columns are lettered as Excel letters them');

  // Unzip what it writes, with nothing but the zip's own directory.
  const bytes = await xl.zip(xl.xlsxFiles(['DESCRIPTION', 'RETAIL', 'NOTE & <x>', 'ROW ID'],
    [['TEST - X/S', '$140.00', 'a & b', '2064:X/S:']], { sheet: 'S28', freeze: 2, widths: [40, 16, 20, 18] }));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = {};
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true);
    const size = view.getUint32(at + 18, true);
    const nameLen = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLen));
    const data = bytes.subarray(at + 30 + nameLen, at + 30 + nameLen + size);
    const raw = method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data);
    is(xl.crc32(raw), view.getUint32(at + 14, true), `${name}: its checksum is right`);
    out[name] = raw.toString('utf8');
    at += 30 + nameLen + size;
  }
  is(Object.keys(out).sort(), ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels',
    'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml'], 'the workbook has the files Excel opens');
  const sheet = out['xl/worksheets/sheet1.xml'];
  is(/<c r="B2" s="2"><v>140<\/v><\/c>/.test(sheet), true, 'the price is a number in a money format');
  is(/NOTE &amp; &lt;x&gt;/.test(sheet) && /a &amp; b/.test(sheet), true, 'text is escaped');
  is(/xSplit="2" ySplit="1" topLeftCell="C2"/.test(sheet), true, 'the heading and the two frozen columns stay put');
  is(/<autoFilter ref="A1:D2"\/>/.test(sheet), true, 'and the headings have filters');
  is(/<sheet name="S28"/.test(out['xl/workbook.xml']), true, 'the sheet is named for the season');

  // Fitted to what is in each column, the heading wrapping instead.
  const fit = xl.fitColumns(['DESCRIPTION', 'OPERATION MINUTES (COSTED)', 'EMPTY ONE'],
    [['ALEX STRIPED CREW COTTON - X/S', '88', ''], ['SHORT - S/M', '120.5', '']]);
  is(fit.widths, [32, 11, 7], 'each column is as wide as its longest value or heading word');
  is(fit.lines, 3, 'and a long heading wraps onto lines of its own');
  is(xl.fitColumns(['A'], [['x'.repeat(300)]]).widths, [50], 'a long note is capped, not a mile wide');
  const fitted = xl.xlsxFiles(['DESCRIPTION', 'OPERATION MINUTES (COSTED)'], [['ALEX - X/S', '88']]);
  is(/<row r="1" ht="\d+" customHeight="1">/.test(fitted['xl/worksheets/sheet1.xml'])
     && /wrapText="1"/.test(fitted['xl/styles.xml']), true, 'the heading row is tall enough, and wraps');
  is(/\bwidths: \[/.test(imsPage.slice(imsPage.indexOf('const exportAs'), imsPage.indexOf('const exportAs') + 1600)), false,
     'the IM Sheet lets the workbook fit itself');

  // The highlights go with it (30 Dec 2026).
  const lit = xl.xlsxFiles(['NAME', 'MARGIN'], [['A', '46.5%'], ['B', '50.0%'], ['C', '46.5%']], {
    headPaint: [undefined, ims.HEAD_PAINT.grey],
    paint: (ri, i) => (i === 1 && ri !== 1 ? ims.LOW_PAINT : i === 0 && ri === 1 ? ims.TEMPORARY_PAINT : null) });
  const litSheet = lit['xl/worksheets/sheet1.xml'];
  const xfs = lit['xl/styles.xml'].split('<cellXfs')[1].split('</cellXfs>')[0].match(/<xf [^>]*>/g);
  const fillsOf = lit['xl/styles.xml'].match(/<fill>.*?<\/fill>/g);
  const styleAt = (ref) => Number(new RegExp(`<c r="${ref}"[^>]*? s="(\\d+)"`).exec(litSheet)?.[1] || 0);
  const fillAt = (ref) => /fgColor rgb="FF([0-9A-F]{6})"/.exec(fillsOf[Number(/fillId="(\d+)"/.exec(xfs[styleAt(ref)])[1])])?.[1] || '';
  is(['A1', 'B1', 'A2', 'B2', 'A3', 'B3', 'B4'].map(fillAt),
     ['2E5E46', 'C8CCC9', '', 'F5C9C4', 'FFFF00', '', 'F5C9C4'], 'each cell keeps its own highlight, and the rest have none');
  is(/numFmtId="164"/.test(xfs[styleAt('B2')]) && /<v>0\.465<\/v>/.test(litSheet), true, 'and a red margin is still a percentage');
  const hex = (s) => (s.length === 3 ? s.replace(/./g, '$&$&') : s).toUpperCase();
  Object.entries(ims.HEAD_PAINT).forEach(([k, p]) => {
    const m = new RegExp(`th\\.ims-tint-${k} +\\{ background: #(\\w+); color: #(\\w+); \\}`).exec(imsCss);
    is([hex(m[1]), hex(m[2])], [p.fill, p.ink], `${k} is the same in the workbook as on the sheet`);
  });
  is(imsCss.includes(`td.is-low { background: #${ims.LOW_PAINT.fill}; color: #${ims.LOW_PAINT.ink};`)
     && imsCss.includes(`background: #${ims.TEMPORARY_PAINT.fill}; color: #${ims.TEMPORARY_PAINT.ink.toLowerCase()};`), true, 'and so are the red and the yellow');

  is(/exportAs\('xlsx'\)/.test(imsPage) && /exportAs\('csv'\)/.test(imsPage), true, 'Export offers Excel and CSV');
  is(/rowIdOf\(r\)/.test(imsPage) && /const heads = \[\.\.\.cols\.map\(\(c\) => c\.label\), ROW_ID\]/.test(imsPage), true,
     'both carry the ROW ID, so either can be imported');
}

// ---- The print page's dropdowns (30 Dec 2026) ----
// The tick laid over a card had the dropdowns' class, and its "position:
// absolute; inset: 0" piled all four over the whole bar.
{
  const css = fs.readFileSync('frontend/src/styles.css', 'utf8');
  const printPage = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');
  const card = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
  is((printPage.match(/<select className="input sheet-pick/g) || []).length, 4, 'the print bar has its four dropdowns');
  is((css.match(/^(\.sheet-bar )?\.sheet-pick \{[^}]*\}/gm) || []).filter((r) => /position|inset/.test(r)).length, 0, 'and nothing takes them out of the bar');
  is(/^\.sheet-bar \.sheet-pick \{ width: auto;/m.test(css), true, 'each as wide as its words, not a row each');
  is(/`sheet-tick\$\{isPicked/.test(card) && !/sheet-pick/.test(card), true, 'the tick over a card has a name of its own');
}

// ---- Similar styles and base bodies (23 Dec 2026) ----
// "Show every match, not only one", on base body, construction, icons,
// zippers and buttons; and a view of every style grouped by base body.
console.log('\n-- Similar styles and base bodies --');
{
  const bbSrc = fs.readFileSync('frontend/src/basebodies.js', 'utf8');
  const { filterBodies, sortBodies, priceRange } = await import(
    'data:text/javascript,' + encodeURIComponent(bbSrc));
  const st = (id, season, whls) => ({ id, season, whls_line_price_usd: whls });
  const groups = [
    { key: 'ava chunky crew raglan', body: 'Ava Raglan Chunky Crew', spellings: ['Ava Raglan Chunky Crew'],
      count: 2, styles: [st(1, 'S27', 65), st(2, 'F26', 70)] },
    { key: 'stc', body: 'STC', spellings: ['STC', 'STC Cotton'], count: 3,
      styles: [st(3, 'S27', 62), st(4, 'S26', null), st(5, 'S26', 68)] },
    { key: 'dalton raglan top', body: 'Dalton Raglan Top', spellings: ['Dalton Raglan Top'],
      count: 1, styles: [st(6, 'F26', 71)] },
  ];
  is(filterBodies(groups, { q: 'raglan' }).map((g) => g.body),
     ['Ava Raglan Chunky Crew', 'Dalton Raglan Top'], 'a word finds every body that has it — all the raglans');
  is(filterBodies(groups, { q: 'ava raglan' }).map((g) => g.body),
     ['Ava Raglan Chunky Crew'], 'and two words narrow');
  is(filterBodies(groups, { q: 'cotton' }).map((g) => g.body), ['STC'],
     'a spelling it is written under finds it too');
  const s26 = filterBodies(groups, { season: 'S26' });
  is(s26.map((g) => [g.body, g.count]), [['STC', 2]],
     'a season keeps its own styles, and drops a body with none');
  is(groups[1].count, 3, 'without changing what it was handed');
  is(sortBodies(groups).map((g) => g.body), ['STC', 'Ava Raglan Chunky Crew', 'Dalton Raglan Top'],
     'most styles first');
  is(sortBodies(groups, 'name').map((g) => g.body), ['Ava Raglan Chunky Crew', 'Dalton Raglan Top', 'STC'],
     'or A to Z');
  is(priceRange(groups[1].styles), [62, 68], 'the price range skips a style with no price');
  is(priceRange([st(9, 'S27', null)]), null, 'and is nothing when none has one');

  const simSrc = fs.readFileSync('frontend/src/sections/SimilarStyles.jsx', 'utf8');
  is(/api\.similarStyles\(styleId\)/.test(simSrc), true, 'the panel asks the server for the matches');
  is(/\[styleId, stamp\]/.test(simSrc), true, 'and asks again when what is saved changes');
  is(/\{onUse && \(/.test(simSrc), true, 'Use is only drawn when it is handed one');
  const edSrc = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
  const afterBody = edSrc.slice(edSrc.indexOf('<Body {...sectionProps} />'));
  is(afterBody.indexOf('</fieldset>') < afterBody.indexOf('<SimilarStyles'), true,
     'the matches sit outside the fieldset, so a read-only account can still look');
  is(/onUse=\{mayEditSections\s*\? \(label\) => update\(\{ similar_style_past: label \}\) : null\}/.test(edSrc), true,
     'and Use fills Similar style from past season only for an account that may edit');
  is(/section === 'measurements' && id && \(/.test(edSrc), true,
     'under the Index Matrix, on a style that has been saved');

  const routeSrc = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
  is(/@router\.get\("\/\{style_id\}\/similar"\)/.test(routeSrc), true, 'the matches have a route');
  const mainSrc = fs.readFileSync('backend/app/main.py', 'utf8');
  is(/app\.include_router\(base_bodies\.router\)/.test(mainSrc), true, 'and so do the base bodies');
  const bbRoute = fs.readFileSync('backend/app/routers/base_bodies.py', 'utf8');
  is(/@router\.(post|put|delete)/.test(bbRoute), false, 'which are read only');
  const simPy = fs.readFileSync('backend/app/similar.py', 'utf8');
  is(/other\["season_number"\] >= mine/.test(simPy), true, 'matches come from earlier seasons only');
  is(/^\s*(INSERT|UPDATE|DELETE)\b/m.test(simPy), false, 'and nothing is written to find them');
  const appSrc = fs.readFileSync('frontend/src/App.jsx', 'utf8');
  is(/<Route path="\/base-bodies" element=\{<BaseBodies \/>\} \/>/.test(appSrc), true,
     'the Base Bodies page has a route');
  is(hits('raglan'), ['Base Bodies'], 'and the front door finds it by "raglan"');
  // 23 Dec 2026: a card for the time testing app, on the Design row.
  is(/export const TIME_TEST = 'https:\/\/timetest\.pt-infashion\.com\/'/
     .test(boardsSrc), true, 'the time test app has one address, written once');
  is(/\{ label: 'Time Test', href: TIME_TEST,/.test(boardsSrc), true,
     'and it is a Design board that leaves PDM');
  is(hits('time test'), ['Time Test'], 'and "time test" finds it');
  // 23 Dec 2026: the design sheets back on the front door, as Diagram.
  is(/\{ page: '\/design', label: 'Color Sequence', was: 'Diagram',/.test(boardsSrc), true,
     'the design sheets are a Design board called Color Sequence');
  is(hits('diagram'), ['Color Sequence'], 'and "diagram" finds it');
  is(hits('c1'), ['Color Sequence'], 'and so does the slot you drag');
  is(/'Color Sequence': Shapes/.test(fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8')), true,
     'with its own icon');
  is(/'Time Test': Timer/.test(fs.readFileSync('frontend/src/pages/Home.jsx', 'utf8')), true,
     'with a timer for its icon');
}

// ---- Pieces per box from similar styles (23 Dec 2026) ----
// Under the Packaging section: styles built like this one (base body,
// construction, bottom rib) with their pieces per box, and Use copies them.
console.log('\n-- Pieces per box from similar styles --');
{
  const pkSrc = fs.readFileSync('frontend/src/packing.js', 'utf8');
  const { applyPacking, missingSizes, packingInUse, boxFor } = await import(
    'data:text/javascript,' + encodeURIComponent(pkSrc));
  const mine = [{ size: 'X/S', pcs_per_box: null, finished_wt_kg: 0.3 },
                { size: 'S/M', pcs_per_box: 20 }, { size: 'X/L', pcs_per_box: '' }];
  const theirs = [{ size: 'X/S', pcs_per_box: 24 }, { size: 'S/M', pcs_per_box: 22 },
                  { size: 'M/L', pcs_per_box: 20 }];
  is(applyPacking(mine, theirs),
     [{ size: 'X/S', pcs_per_box: 24, finished_wt_kg: 0.3 }, { size: 'S/M', pcs_per_box: 22 },
      { size: 'X/L', pcs_per_box: '' }],
     'Use fills the sizes the two share, keeps the rest of each size, and leaves a size it has no figure for');
  is(applyPacking(mine, theirs).length, 3, 'and never adds a size this style does not come in');
  is(missingSizes(mine, theirs), ['X/L'], 'the sizes it has no figure for are named');
  is(boxFor(theirs, 'x/s'), 24, 'sizes are compared without case');
  is(packingInUse(mine, theirs), false, 'not in use before Use');
  is(packingInUse(applyPacking(mine, theirs), theirs), true, 'and in use after it');
  is(packingInUse([], theirs), false, 'a style with no sizes uses nothing');
  const { packingSnapshot, restorePacking } = await import(
    'data:text/javascript,' + encodeURIComponent(pkSrc));
  const before = packingSnapshot(mine);
  const used = applyPacking(mine, theirs);
  is(restorePacking(used, before), mine.map((x) => ({ ...x, pcs_per_box: x.pcs_per_box ?? null })),
     'Undo puts back what the boxes held, an empty box included');
  is(restorePacking([...used, { size: 'XXL', pcs_per_box: 9 }], before).at(-1),
     { size: 'XXL', pcs_per_box: 9 }, 'and leaves a size added since alone');

  const spSrc = fs.readFileSync('frontend/src/sections/SimilarPacking.jsx', 'utf8');
  const seSrc = fs.readFileSync('frontend/src/pages/StyleEditor.jsx', 'utf8');
  is(/api\.similarPacking\(styleId\)/.test(spSrc), true, 'the panel asks the server for the matches');
  is(/similarPacking: \(id\) => request\(`\/api\/styles\/\$\{id\}\/similar-packing`\)/
     .test(fs.readFileSync('frontend/src/api.js', 'utf8')), true, 'through one route');
  is(/\{section === 'packaging' && id && \(\n\s*<SimilarPacking/.test(seSrc), true,
     'shown under the Packaging section');
  const afterFieldset = seSrc.slice(seSrc.indexOf('<Body {...sectionProps} />'));
  is(afterFieldset.indexOf('</fieldset>') < afterFieldset.indexOf('<SimilarPacking'), true,
     'outside the fieldset, so a read-only account can still look');
  is(/onUse=\{mayEditSections\n\s*\? \(pcs\) => update\(\{ sizes: applyPacking\(form\.sizes, pcs\) \}\) : null\}/
     .test(seSrc), true, 'and Use only for an account that may edit, putting the figures in the form');
  is(/onUndo=\{mayEditSections\n\s*\? \(before\) => update\(\{ sizes: restorePacking\(form\.sizes, before\) \}\) : null\}/
     .test(seSrc), true, 'Undo, for the same accounts, puts the snapshot back');
  is(/last\?\.id === m\.id && inUse/.test(spSrc), true,
     'Undo shows beside the match just used, while the boxes still hold it');
  const ssSrc = fs.readFileSync('frontend/src/sections/SimilarStyles.jsx', 'utf8');
  is(/setLast\(\{ id: m\.id, before: current \?\? '' \}\)/.test(ssSrc)
     && /onClick=\{\(\) => \{ onUse\(last\.before\); setLast\(null\); \}\}/.test(ssSrc), true,
     'and under the Index Matrix, Undo puts back what the similar-style box said');
  const spRoute = fs.readFileSync('backend/app/routers/styles.py', 'utf8');
  is(/@router\.get\("\/\{style_id\}\/similar-packing"\)/.test(spRoute), true, 'the route is a read');
  const simPy = fs.readFileSync('backend/app/similar.py', 'utf8');
  is(/PACK_WEIGHT = \{"base_body": 4, "construction": 2, "ribbing": 1\}/.test(simPy), true,
     'matched on base body, construction and bottom rib');
  is(/if not boxes:\n\s*continue/.test(simPy), true, 'only styles with their boxes filled in');
}

// ---- ProtoTap (24 Dec 2026) ----
// A new sweater, entered while it is still being developed. The fields are
// the ones Paola's reviews of 18 and 19 Dec 2026 left standing; the server
// writes them onto an ordinary style (backend/app/prototap.py).
console.log('\n-- ProtoTap --');
{
  const read = (f) => fs.readFileSync(f, 'utf8');
  const pt = await import('../src/prototap.js');
  const M = ['1.5GG', '2GG', '3BP', '3B', '6B', '3GP', '3GG', '5GG', '7GG'];

  is([...pt.missing(pt.blankForm())], ['season', 'temporary_name', 'collection'],
     'a season, a temporary name and a collection');
  is([...pt.missing({ ...pt.blankForm('F27'), temporary_name: 'X', collection: 'KNITS' })], [],
     'and nothing else is needed');
  is([...pt.missing({ ...pt.blankForm('F27'), temporary_name: '   ', collection: 'KNITS' })],
     ['temporary_name'], 'spaces are not a name');

  is(pt.tapMachine(['7GG'], '3B', M), ['3B', '7GG'], 'a gauge is in one order, however it was tapped');
  is(pt.tapMachine(['3B', '7GG'], '3B', M), ['7GG'], 'and a second tap takes a machine off');

  const saved = pt.toForm({
    season: 'F27', temporary_name: 'BOXY TEE', final_name: '', collection: 'KNITS',
    test_color: 'IVORY', gauge: ['3B'], panel_g: null, finished_g: 300,
    yarns: [{ yarn: 'COTTON A', ply: 2, before_g: 500, after_g: null }],
    knit: { penel_depan: 30 }, operations: { LINK: 20 } });
  is(saved.panel_g, '', 'an empty figure is an empty box');
  is(pt.changes(saved, saved), {}, 'a form nobody touched sends nothing');
  is(pt.changes({ ...saved, operations: { LINK: '20', STEAM: '3' } }, saved), { operations: { STEAM: 3 } },
     'a save carries the step that changed and not the one retyped the same');
  is(pt.changes({ ...saved, knit: { penel_depan: '' } }, saved), { knit: { penel_depan: null } },
     'an emptied box is sent as empty');
  is(pt.changes({ ...saved, finished_g: '0' }, saved), { finished_g: 0 }, 'and 0 is an answer');
  is(pt.changes({ ...saved, yarns: [...saved.yarns, pt.blankYarn()] }, saved), {},
     'a yarn line nobody filled in is not a change');
  is(pt.changes({ ...saved, final_name: 'knit tee' }, saved), { final_name: 'KNIT TEE' },
     'names are upper case');

  const line = (y) => [...pt.problems({ ...saved, yarns: [{ ...pt.blankYarn(), ...y }] })];
  is(line({ ply: 2 }), ['yarn.0.yarn'], 'a yarn cannot have a ply and no name');
  is([...pt.problems({ ...saved, operations: { LINK: '-1' } })], ['operations.LINK'],
     'nor a step take less than no time');
  // Before, After and Used were taken off on 26 Dec 2026.
  is(pt.changes({ ...saved, yarns: [...saved.yarns, { yarn: 'b', ply: '1' }] }, saved),
     { yarns: [{ yarn: 'COTTON A', ply: 2 }, { yarn: 'B', ply: 1 }] },
     'a yarn is sent as its name and its ply, with no grams');

  // 20 Dec 2026: base body, Lebar and Tinggi come in from the prototype too,
  // and Paola wants the sleeve category.
  is(pt.changes({ ...saved, based_body: 'Ava Raglan Crew', lebar_cm: '51', tinggi_cm: '' }, saved),
     { based_body: 'AVA RAGLAN CREW', lebar_cm: 51 }, 'a base body is a name, in capitals, and Lebar is a figure');
  is(pt.changes({ ...saved, based_body: '' }, { ...saved, based_body: 'X' }), { based_body: '' },
     'and one that is emptied is sent as empty');

  // The tag on the photograph comes from the ply that was entered, not from
  // a name made up for the time being.
  is(plyBadge('CABLE SWEATER', true, 3), '3 PLY', 'a prototype is tagged with its ply');
  is(plyBadge('CABLE SWEATER', true, null), null, 'and with nothing while nobody has said');
  is(plyBadge('CABLE CHUNKY', true, 1), 'CHUNKY', 'unless the name says it');
  is([yarnBadge('CABLE SWEATER', '', true), yarnBadge('CABLE POODLE SWEATER', '', true)], [null, 'POODLE'],
     'nor is it GRASSY for want of another word');
  // 29 Dec 2026: grassy, cotton, mercer or poodle is picked on the form, and
  // kept as the code the style's own Yarn column has.
  is(Object.keys(YARN_CODE), ['grassy', 'cotton', 'mercer', 'poodle'], 'in the order Paola named the yarns');
  is(['YST', 'YCA', 'YAC', 'YP'].map((c) => yarnOf('CABLE SWEATER', c, true)), ['grassy', 'cotton', 'mercer', 'poodle'],
     'a prototype is the yarn that was picked');
  is(['YST', 'YCA', 'YAC', 'YP'].map((c) => yarnBadge('CABLE SWEATER', c, true)), ['GRASSY', null, 'MERCER', 'POODLE'],
     'and its card is badged with it');
  is(yarnOf('CABLE SWEATER', 'YP'), 'poodle', 'poodle is read off the yarn column under a final name too');
  is([yarnOf('CABLE SWEATER', 'YCA'), yarnOf('CABLE MERCER', 'YST', true)], ['grassy', 'mercer'],
     'only a prototype, and a name that says its yarn still wins');
  is(yarnKept([{ name: 'A', yarn_type: 'YCA', name_temporary: true }], ['cotton']).length, 1,
     'the bar filters it the same way');
  is(pt.changes({ ...saved, yarn_type: 'YAC' }, saved), { yarn_type: 'YAC' }, 'the kind is sent like any other box');

  // 28 Dec 2026: "when you pick the yarn, then the base bodies are only of
  // that yarn … and same with gauge".
  const made = (body, name, gauge, yarn_type = '') => ({ body, name, gauge, yarn_type, name_temporary: false });
  const onBody = [made('Ava', 'AVA CREW', '3GG'), made('Ava', 'AVA CREW COTTON', '7GG'),
    made('Boxy', 'BOXY TEE COTTON', '3B'), made('Curly', 'CURLY CARDI POODLE', '1.5GG'),
    made('Mock', 'MOCK NECK MERCER', null), made('Mix', 'MIXED CREW', '3GG', 'YTX')];
  const bodiesFor = (yarn_type, ...gauge) => pt.baseBodies(onBody, { yarn_type, gauge });
  is(bodiesFor(''), ['Ava', 'Boxy', 'Curly', 'Mock', 'Mix'], 'every base body once, until a yarn or a gauge is picked');
  is([bodiesFor('YST'), bodiesFor('YCA'), bodiesFor('YAC'), bodiesFor('YP')],
     [['Ava', 'Mix'], ['Ava', 'Boxy'], ['Mock'], ['Curly']], 'the yarn leaves those made in it');
  // 31 Dec 2026, Paola: the gauge is the one in the IM code; a trim does not count.
  is([bodiesFor('', '3GG'), bodiesFor('', '3B', '3GG'), bodiesFor('YCA', '3B'), bodiesFor('YCA', '3GG'), bodiesFor('YAC', '3GG')],
     [['Ava', 'Mix'], ['Boxy'], ['Boxy'], [], []], 'the gauge leaves those knitted on its main machine, whatever the trims are on');
  is([bodiesFor('YTX'), pt.baseBodies([], { yarn_type: 'YST', gauge: [] })], [['Mix'], []],
     'a blend is offered those of its own code, and no list is an empty one');

  const py = read('backend/app/prototap.py') + read('backend/app/repo.py');
  is(['Lebar / Width', 'Tinggi / Length'].every((p) => py.split(`"${p}"`).length === 3
       && read('frontend/src/wants.js').includes(`'${p}'`)), true,
     'Lebar and Tinggi are the style editor’s own two points of measure');
  is(/PROTO_TEMPORARY = \("based_body", "lebar_cm", "tinggi_cm"\)/.test(py), true,
     'the three that come in as temporary, beside the name');
  is(/className=\{held\(key, form\[key\]\)\}/.test(read('frontend/src/sections/MeasurementsSection.jsx')), true,
     'which the Index Matrix keeps yellow until they are replaced');

  const page = read('frontend/src/pages/ProtoTap.jsx');
  is(/\(minutes\)|opts\.(steps|panels)/.test(page), false, 'no minutes are asked: a prototype is not a time test');
  // 30 Dec 2026, of the Time and weight card: "remove this. we dont need this".
  is(/panel_g|finished_g'|Time and weight|Time \(min\)|ActualWeight/.test(page), false,
     'nor a time or a weight: no Panel + BS, and nothing the tablet recorded');
  const weighed = read('frontend/src/components/ActualWeight.jsx');
  const boxes = read('frontend/src/sections/PackagingSection.jsx');
  is([/Number\(now\) !== Number\(value\) && \(\n\s*<button type="button" className="ci-use" onClick=\{onUse\}>Use</.test(weighed),
      /<ActualWeight value=\{Number\(weighed\)\.toFixed\(3\)\} unit="kg" now=\{smWeight\}\n\s*onUse=\{\(\) => setSmWeight\(Number\(weighed\)\)\}/.test(boxes),
      /f\.weight_actuals = s\.weight_actuals \|\| \[\];/.test(read('frontend/src/pages/StyleEditor.jsx'))], [true, true, true],
     'Packaging has it too, beside the weight every other size is graded from, and only while the two differ');
  is(/TIME_RECORDING = `\$\{TIME_TEST\}time-recording`/.test(read('frontend/src/boards.js')), true,
     'its Time Recording button opens that page, and not the Time Test one');
  is(/before_g|after_g|usedGrams/.test(page + read('frontend/src/prototap.js')), false, 'nor of a yarn, before and after');
  is(/<SimilarBoxes value=\{form\.similar_style_past\}/.test(page), true, 'the similar styles are asked since 29 Dec 2026, several of them');
  // 30 Dec 2026: "add a button to trigger a suggestion … but the picking is not mandatory".
  const suggest = read('frontend/src/sections/SuggestSimilar.jsx');
  is([/aside=\{<SuggestSimilar form=\{form\}/.test(page), /if \(picked\.length\) onChange\(picked\.reduce\(addSimilar, value\)\);/.test(suggest)],
     [true, true], 'Suggest is beside them, and what is picked joins the list; picking none changes nothing');
  const { YARN_CODE: codes } = await import('../src/yarn.js');
  is(Object.entries(codes).every(([kind, code]) => read('backend/app/suggest.py').includes(`"${code}": "${kind}"`)), true,
     'and it knows the four yarns by the codes the form sends');
  is(['Base body', 'Armhole', 'Lebar', 'Tinggi']
       .filter((w) => !page.includes(w)), [], 'and all of them are on the form');
  // 31 Dec 2026: "base body and similar style together and then the other ones down".
  {
    const at = ['label="Base body"', 'label="Similar styles"', 'label="Armhole"', "figure('lebar_cm'", "figure('tinggi_cm'"]
      .map((w) => page.indexOf(w));
    is(at.every((x, i) => x > (i ? at[i - 1] : 0)), true, 'the two that go to the IM first, then the rest');
  }
  is(/MACHINES|'3GG'|PANEL TANGAN/.test(page + read('frontend/src/prototap.js')), false,
     'the machines, panels and steps are the server’s, not a second list');
  is(/<fieldset className="pt-form" disabled=\{!open \|\| busy\}>/.test(page), true,
     'shut for an account that may not add, and while it is final or locked');
  // 26 Dec 2026: "so everything is compacted in one screen".
  is([(page.match(/<div className="pt-col">/g) || []).length, /className="card pt-foot"/.test(page),
      page.indexOf('className="pt-actions"') < page.indexOf('<fieldset className="pt-form"')], [2, false, true],
     'two columns of cards, with Final and Input in the bar above them');
  // 29 Dec 2026: "so the order in filling this should be".
  const order = ['label="Temporary name"', 'label="Yarn" className="pt-kind"', 'label="Collection"', 'label="Test color"',
    '<h2 className="card-title">BOM</h2>', '<h2 className="card-title">Gauge</h2>',
    '<h2 className="card-title">Body</h2>'].map((w) => page.indexOf(w));
  is(order.every((at, i) => at > (i ? order[i - 1] : 0)), true,
     'filled in as name, grassy/cotton/mercer, collection, color, BOM, gauge and body last');
  // 29 Dec 2026: "if the data ... right now in Fall so only show the base body that is from Fall".
  is(/api\.baseBodiesFor\(form\.season\)/.test(page) && /title="Base body"/.test(page) && /options=\{baseBodies\(bodies, form\)\}/.test(page)
     && /left\(se\.code, 1\) = left\(me\.code, 1\)/.test(read('backend/app/prototap.py')), true,
     'a Fall prototype is suggested the base bodies of Fall, a Spring one those of Spring');
  // 28 Dec 2026: "just make sure it's a two-year limit. And then they can always type in an old one".
  is(/^BODY_SEASONS = 2$/m.test(read('backend/app/prototap.py'))
     && /BETWEEN me\.season_number - %s AND me\.season_number/.test(read('backend/app/prototap.py')), true,
     'of its own season and the same one a year earlier: two years');
  is(read('backend/app/routers/prototap.py').indexOf('"/base-bodies"') < read('backend/app/routers/prototap.py').indexOf('"/{style_id}"'), true, 'asked by a route that is not read as an id');
  is(/"yarn_type": "yarn"/.test(read('backend/app/prototap.py')), true, 'and the server keeps the yarn');
  // 26 Dec 2026: "can we just add it by click enter instead of choosing the
  // Add Color by scrolling down?"
  is(/title="Test color"\n\s*enterAdds/.test(page)
     && /if \(enterAdds && allowNew && query\?\.trim\(\)\) pick\(same \?\? query\.trim\(\)\);\n\s*else if \(filtered\.length > 0 && query\) pick\(filtered\[0\]\);/
       .test(read('frontend/src/components/ui.jsx')), true,
     'Enter adds the test color as typed, and still takes the first match everywhere else');
  // 31 Dec 2026: "we should add button '+' ... currently it only take the already available collection".
  is([/options=\{collections\} title="Collection"\n\s*allowNew=\{false\} offerNew/.test(page),
      /setCollectionWas\(form\.collection\); set\(\{ collection: '' \}\); \}\}>\n\s*<Plus/.test(page),
      /set\(\{ collection: collectionWas \}\); setCollectionWas\(null\); \}\}>\n\s*<X/.test(page),
      /addMeta/.test(page)], [true, true, true, false],
     'a new collection has a + beside the box, the way back restores the old one, and none is made before Input');
  is(/const mayAdd = allowNew \|\| offerNew;/.test(read('frontend/src/components/ui.jsx'))
     && /if \(allowNew\) onChange\(e\.target\.value\)/.test(read('frontend/src/components/ui.jsx')), true,
     'typing one offers + Add, and half a name is never kept');
  is(/>[^<>{}]*prototypes?\b[^<>{}]*<|'New prototype'/i.test(page.replace(/\/\*[\s\S]*?\*\//g, '')), false,
     'the screen says ProtoTap, Paola’s name for it, and never prototype');
  is(/optional/i.test(page.replace(/\/\*[\s\S]*?\*\//g, '')), false, 'no box is called optional');
  const asked = page.replace(/\/\*[\s\S]*?\*\//g, '');
  is(/label="(Size|Style code|Tension|REP|Quantity)/i.test(asked), false,
     'and what Paola took off is not asked');

  is(/onClick=\{\(\) => navigate\('\/prototap\/new'\)\}/.test(read('frontend/src/sections/NewOrImport.jsx')), true,
     'it is a door beside New style');
  const app = read('frontend/src/App.jsx');
  is(['/prototap', '/prototap/new', '/prototap/:id'].every((r) => app.includes(`<Route path="${r}"`)), true,
     'with its three addresses');
  is(hits('prototype'), ['ProtoTap'], 'and "prototype" finds its card');

  const route = read('backend/app/routers/prototap.py');
  is((route.match(/@router\.(post|put)/g) || []).length,
     (route.match(/Depends\(auth\.require_proto_writer\)/g) || []).length,
     'every write asks whether the account may fill ProtoTap in');
  is(/if who\["role"\] not in PROTO_WRITERS:/.test(
       cut(read('backend/app/auth.py'), 'def require_proto_writer(', 'def require_sheet_writer(')), true,
     'which is the data entry account, the checker and the superadmin');
  is(/EXECUTE FUNCTION style_child_lock_guard\('style_id'\)/.test(
       read('backend/migrations/versions/0056_prototap.py')), true, 'a locked style’s prototype is locked too');
  is(/\(s\.name_temporary \|\| s\.repeat_pending\) && !nameMark[\s\S]{0,400}?<span className="is-temporary-name"[\s\S]{0,120}?>\{s\.name\}/.test(read('frontend/src/sections/SheetCard.jsx'))
     && /isTemporary\(FROZEN\[0\]\.key, r\) \? <span className=\"is-temporary-name\">/.test(read('frontend/src/pages/ImSheet.jsx'))
     && /r\.style\.name_temporary \|\| r\.style\.repeat_pending/.test(read('frontend/src/imsheet.js')), true,
     'a temporary name is yellow on the Matrix and in the IM Sheet, and so is a repeat');
}

// ---- A Matrix card split in two, one per reps' colour (23 Dec 2026) ----
console.log('\n-- a card split in two --');
{
  const scSrc = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
  // The pure helpers, run: byZone and the bands it reads, then the split.
  // The band helpers are one run of pure code in the card's file.
  const from = scSrc.indexOf('export const COLORWAY_ZONES');
  const to = scSrc.indexOf('/**\n * The pens applied by hand');
  let helpers = null;
  try {
    helpers = await import('data:text/javascript,' + encodeURIComponent(scSrc.slice(from, to)));
  } catch (e) { console.log('   (helpers not importable: ' + e.message + ')'); }
  is(helpers !== null, true, 'the band helpers load on their own');
  if (helpers) {
    const { isSplit, cardsOf, splitBands, partNumber, byZone } = helpers;
    const two = { id: 1, matrix_split: true, colorways: ['NIGHT NAVY', 'RED CHILE', 'FAWN', 'GLASGOW'],
      colorway_zones: { 'NIGHT NAVY': 'sample', 'RED CHILE': 'sample', FAWN: 'main', GLASGOW: 'main' } };
    const one = { ...two, colorway_zones: { ...two.colorway_zones, 'RED CHILE': 'main' } };
    is(isSplit(two), true, 'a style with two reps\' colours and the flag is split');
    is(isSplit(one), false, 'with one reps\' colour it is one card, whatever the flag says');
    is(isSplit({ ...two, matrix_split: false }), false, 'and without the flag it is one card');
    is(cardsOf([two, { id: 2, colorways: [] }]).map((c) => [c.style.id, c.part]),
       [[1, 'A'], [1, 'B'], [2, null]], 'a split style is two cards, A then B, in its place');
    is(splitBands(byZone(two), 'A'), { sample: ['NIGHT NAVY'], main: ['FAWN', 'GLASGOW'], extra: [] },
       'A keeps the first reps\' colour and everything below the black rule');
    is(splitBands(byZone(two), 'B'), { sample: ['RED CHILE'], main: [], extra: [] },
       'B has the second reps\' colour alone');
    is([partNumber('20', 'A'), partNumber('20', 'B'), partNumber('20', null)], ['20-A', '20-B', '20'],
       'numbered 20-A and 20-B');
  }
  is(/if \(part\) onArrange = null;/.test(scSrc), true,
     'a half card cannot rebuild the colour list from its slice');
  is(/const photo = partColour \? \(s\.colorway_photos\?\.\[partColour\] \|\| null\) : s\.image_path;/.test(scSrc), true,
     'B shows its reps\' colour\'s own photo, never the first colour\'s');
  is(/No \{partColour\} photo yet/.test(scSrc), true, 'and says so when there is none');
  is(/\{onSplit && \(part \|\| allBands\.sample\.length === 2\) && \(/.test(scSrc), true,
     'Split is offered on a style with two reps\' colours, Join on both halves');
  const mxSrc = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  is(/onSplit: \(s, on\) => h\.current\.save\(s, 'matrix_split', on\),/.test(mxSrc), true,
     'the Matrix saves it like any other card field, with undo');
  is(/const cards = cardsOf\(g\.items\);/.test(mxSrc) && /index=\{partNumber\(g\.numbers\[r\.id\], part\)\}/.test(mxSrc),
     true, 'and draws the two cards with their numbers');
  const psSrc = fs.readFileSync('frontend/src/pages/PrintSheet.jsx', 'utf8');
  is(/: cardsOf\(g\.items\);/.test(psSrc) && /part=\{part\}/.test(psSrc), true, 'and the printed sheet too');
  const mig = fs.readFileSync('backend/migrations/versions/0056_matrix_split.py', 'utf8');
  is(/ADD COLUMN matrix_split boolean NOT NULL DEFAULT false/.test(mig)
     && /FREE_0055 \+ \["matrix_split"\]/.test(mig), true,
     'stored on the style, and free under the lock like the card order');
  is(/"matrix_split",/.test(fs.readFileSync('backend/app/repo.py', 'utf8')), true,
     'and not copied when a style is imported into another season');
}

// ---- ProtoTap wired in (25 Dec 2026) ----
console.log('\n-- ProtoTap wired in --');
{
  const read = (f) => fs.readFileSync(f, 'utf8');
  const repoPy = read('backend/app/repo.py');
  is(/\{PROTOTAP_OF\} AS prototap/.test(repoPy) && /"prototap": s\["prototap"\]/.test(repoPy), true,
     'a loaded style says whether it began in ProtoTap');
  is(/\{PROTOTAP_OPEN\} AS prototap_open/.test(repoPy) && /\.replace\("\{PROTOTAP_OPEN\}", PROTOTAP_OPEN\)/.test(repoPy)
     && /PROTOTAP_OPEN = [^\n]*\n[^\n]*\n\s*WHERE sp\.style_id = s\.id AND sp\.final_at IS NULL\)/.test(repoPy), true,
     'and a Matrix card whether it is a ProtoTap not yet Final');
  const ed = read('frontend/src/pages/StyleEditor.jsx');
  is(/const protoHref = id && proto \? `\/prototap\/\$\{id\}` : null;/.test(ed)
     && /if \(dirty\) leaveTo\(protoHref\); else navigate\(protoHref\);/.test(ed), true,
     'the style editor goes back to its ProtoTap, asking first about unsaved work');
  is(ed.indexOf("{locked ? 'Locked' : 'Editable'}") < ed.indexOf('className="btn-ghost proto-link"'), true,
     'with a button beside the lock');
  const card = read('frontend/src/sections/SheetCard.jsx');
  is(/\{onProto && s\.prototap_open && \(/.test(card), true,
     'the Matrix card wears a flask while it is a ProtoTap not yet Final');
  const mx = read('frontend/src/pages/Matrix.jsx');
  is(/onProto: \(s\) => h\.current\.navigate\(`\/prototap\/\$\{s\.id\}`\)/.test(mx)
     && /readOnlyRef\.current\.onProto = proxyRef\.current\.onProto;/.test(mx)
     && /onProto=\{proxies\.onProto\}/.test(mx), true,
     'which opens its form, for every account: opening is reading');
  is(/@media print \{ \.sheet-proto \{ display: none !important; \} \}/.test(read('frontend/src/styles.css')), true,
     'and is not printed');
  const page = read('frontend/src/pages/ProtoTap.jsx');
  is(/<a className="btn-ghost pt-timetest" href=\{TIME_RECORDING\} target="_blank" rel="noopener noreferrer">/.test(page),
     true, 'the ProtoTap form opens Time Recording in a new tab');
  is(/const season = useSeason\(\);/.test(page), true, 'and its list opens on the season on top');
}

// ================= Four asks on the Matrix card (28 Dec 2026) =================
{
  const read = (f) => fs.readFileSync(f, 'utf8');
  const c = read('frontend/src/sections/SheetCard.jsx');
  const mx = read('frontend/src/pages/Matrix.jsx');
  const ch = read('frontend/src/sections/CardChange.jsx');
  const st = read('frontend/src/styles.css');
  // 1. NEED NEW PHOTO is on the picture, and the circles are always there.
  const above = cut(c, 'export function RepeatDots(', '\nfunction SheetCard(');
  is(/needs_photo|<button/.test(above), false, 'the circles’ row is the circles’ alone');
  is(c.indexOf('sheet-shoot') > c.indexOf('className={`sheet-photo${frameMark')
     && c.indexOf('sheet-shoot') < c.indexOf('className="sheet-photo-add"'), true,
     'the new-photo switch is inside the photo');
  is(/\.sheet-shoot \{\n\s*position: absolute; right: 3px; bottom: 3px;/.test(st), true, 'at its foot on the right');
  // 2. One click never saves.
  is(/ASKED_FIRST = \['whs_channel', 'matrix_band', 'matrix_highlight', 'photo_status'\]/.test(ch), true,
     'the number, the two bars and the photo status ask first');
  is(/onChannel: \(s, v\) => h\.current\.askChange\(s, 'whs_channel', v\)/.test(mx)
     && /onCardEdit: \(\.\.\.a\) => h\.current\.askChange\(\.\.\.a\)/.test(mx)
     && /onMarkPeek=\{showPeek\}\n\s*onEdit=\{proxies\.onCardEdit\}/.test(mx), true, 'by way of the question');
  is(/if \(!ASKED_FIRST\.includes\(key\)\) \{ save\(row, key, value\); return; \}/.test(mx), true,
     'a note or a tag, which are typed, are saved as they were');
  // 2b. TBD and Need New Photo, two boxes behind the camera (28 Dec 2026).
  is(/\{ key: 'photo_tbd', label: 'TBD', cls: 'is-tbd' \},\n\s*\{ key: 'needs_photo', label: 'Need New Photo', cls: 'is-new' \}/.test(ch)
     && /<input type="checkbox" checked=\{value\[box\]\}/.test(ch), true, 'the camera asks with two checkboxes');
  is(/\{s\.photo_tbd && <span className="shoot-tag is-tbd">TBD<\/span>\}/.test(c)
     && /\{s\.needs_photo && <span className="shoot-tag is-new">NEED NEW PHOTO<\/span>\}/.test(c), true, 'and each ticked one is on the picture');
  is(/\.shoot-tag\.is-tbd \{ background: #FFFF00;/.test(st) && /\.shoot-tag\.is-new \{ background: var\(--chan-sy\);/.test(st), true, 'TBD in yellow, the new photo in red');
  is(/if \(boxes\[key\] !== !!row\[key\]\) await save\(row, key, String\(boxes\[key\]\)\);/.test(mx), true, 'only the box that changed is saved, one after the other');
  is(/s\.needs_photo, s\.photo_tbd, s\.notes,/.test(read('backend/app/repo.py'))
     && /"past_000_mark", "needs_photo", "photo_tbd",/.test(read('backend/app/repo.py')), true, 'TBD comes with the card, and is not copied into a new season');
  // 3. A locked card is grey, and its number unless it names one channel.
  is(/if \(showLock && s\.locked\) classes\.push\('is-locked'\);/.test(c), true, 'a locked card says so all over');
  is(/\.sheet-card\.is-locked \.sheet-index:not\(\.idx-whs\):not\(\.idx-sy\),\n\.sh-style\.is-locked \.sheet-index:not\(\.idx-whs\):not\(\.idx-sy\) \{ background:/.test(st), true,
     'and keeps the 000 only and SY only colours');
  // 4. The rows are sent (their default is checked with the switch).
  const py = read('backend/app/repo.py');
  is(/m\.point = 'Tinggi \/ Length' LIMIT 1\) AS length_sm/.test(py)
     && /m\.point = 'Lebar \/ Width' LIMIT 1\) AS width_sm/.test(py), true, 'Tinggi and Lebar come with the card');
}

// ================= The review of every screen (28 Dec 2026) =================
{
  const read = (f) => fs.readFileSync(f, 'utf8');
  // Unsaved work: one guard, on every page that holds typing.
  const guard = read('frontend/src/leaveGuard.js');
  const { appPath, stepsMoved } = new Function(
    `${cut(guard, 'export const appPath', '/* The browser\'s back and forward').replace(/export /g, '')}
     return { appPath, stepsMoved };`)();
  is([appPath('#/browse?q=a'), appPath('#/'), appPath('https://example.com/#/x'), appPath('#top'), appPath(null)],
     ['/browse?q=a', '/', null, null, null], 'a link in the app is told from one out of it');
  is([stepsMoved(4, 3), stepsMoved(4, 5), stepsMoved(4, undefined), stepsMoved(undefined, 3), stepsMoved(4, 4)],
     [-1, 1, null, -1, null], 'and a step back from a step on, and from an address typed by hand');
  const mainSrc = read('frontend/src/main.jsx');
  is(/^import '\.\/leaveGuard\.js';$/m.test(mainSrc) && /^let onPop = null;/m.test(guard)
     && !/^import App /m.test(mainSrc), true,
     'the guard is listening before the router is, or Back would be gone before it was asked about');
  for (const page of ['StyleEditor', 'ProtoTap', 'Parameter']) {
    is(/const leave = useLeaveGuard\(dirty, set\w+\);/.test(read(`frontend/src/pages/${page}.jsx`)), true,
       `${page} asks before unsaved work is left, whichever way it is left`);
  }
  is(/addEventListener\('beforeunload'/.test(
    ['StyleEditor', 'ProtoTap', 'Parameter'].map((x) => read(`frontend/src/pages/${x}.jsx`)).join('')), false,
     'and none of them has a second guard of its own');

  // The question box.
  const uiSrc = read('frontend/src/components/ui.jsx');
  is(/data-first=\{\(danger && !hasAlt\) \|\| undefined\}>/.test(uiSrc)
     && /data-first=\{\(!danger && !hasAlt\) \|\| undefined\}>/.test(uiSrc)
     && /querySelector\('\[data-first\]'\)\?\.focus\(\);/.test(uiSrc), true,
     'Enter on a question that destroys something is Cancel');
  is(/if \(e\.key === 'Escape'\) \{[\s\S]{0,120}if \(!live\.current\.busy\) live\.current\.onCancel\(\);/.test(uiSrc), true,
     'and Escape is Cancel, unless it is already being done');
  is(/type === 'error' \? 7000 : 3200/.test(uiSrc), true, 'a message about a failure stays long enough to read');

  // Browse.
  const br = read('frontend/src/pages/Browse.jsx');
  is(/const mayDelete = canEditPanel\(readSession\(\)\);/.test(br)
     && /\{mayDelete && \(\n\s*<button type="button" className="icon-btn danger" title="Delete style"/.test(br), true,
     'the bin is drawn for the accounts the server will take it from');
  const head = cut(br, '<button type="button" className="acc-head"', '<span className="acc-actions">');
  is((head.match(/<button/g) || []).length, 1, 'and no button is inside another');
  is(/const \[was\] = useState\(\(\) => \(cameBack \? leftAt : null\)\);/.test(br), true,
     'Back lands on the style that was opened');
  const repoPy = read('backend/app/repo.py');
  const listSql = cut(repoPy, 'def list_styles(', 'def sheet_rows(');
  is(/concat\(se\.cat_code, se\.season_number, cc\.code,\n\s*s\.gauge, se\.style_letter, s\.style_number\)\n\s*END\) AS sku/.test(listSql), true,
     'and each row carries its SKU, by the rule the other lists keep');
  is(/count\(\*\) FROM styles s[^\n]*\n[^\n]*s\.season_id = se\.id\) AS styles/.test(repoPy), true,
     'the seasons say how many styles they hold');

  // The menus say one name for one page.
  for (const page of ['Checklist', 'ColorTable', 'Design', 'Browse']) {
    is(/\/> (Sales|Design)<\/Link>/.test(read(`frontend/src/pages/${page}.jsx`)), false,
       `${page} calls the pages what the main menu calls them`);
  }
  is(/\['rep', 'Placement'\],\n\s*\['shoot', 'Shoot Matrix'\]/.test(read('frontend/src/pages/Report.jsx')), true, 'Shoot is after Placement there too');
  is(/<Route path="\*" element=\{<NoSuchPage \/>\} \/>/.test(read('frontend/src/App.jsx')), true,
     'and an address with nothing at it says so');
}

// ---- the warehouse filter, and dragging a sheet that is narrowed ----
// 28 Dec 2026: a Shopify-only button on Matrix Master, the same on Sales
// Historical, any combination of the warehouses, and moving styles by hand
// after filtering.
console.log('\n-- the warehouse filter, and a drag on a filtered sheet --');
{
  const { warehouseKept, WAREHOUSE_FILTERS } = await import('../src/channel.js');
  const { reseated } = await import('../src/avorder.js');
  const whsBook = [
    { id: 1, whs_channel: 'SY ONLY' }, { id: 2, whs_channel: '000 ONLY' },
    { id: 3, whs_channel: 'BOTH' }, { id: 4, whs_channel: null }, { id: 5, whs_channel: 'SY ONLY' },
  ];
  const ids = (list) => list.map((r) => r.id);
  // The team's four terms, 29 Dec 2026. BOTH is under each "available".
  is(WAREHOUSE_FILTERS.map((w) => w.label),
     ['SY - Only', '000 - Only', 'SY - AV', '000 - AV'], 'four choices, and Both is not one');
  is(WAREHOUSE_FILTERS.map((w) => ids(warehouseKept(whsBook, [w.key]))), [[1, 5], [2], [1, 3, 5], [2, 3]],
     'only is that warehouse alone, available is that one and both');
  is(ids(warehouseKept(whsBook, ['sy-only', '000-only'])), [1, 2, 5], 'two ticks are either');
  is(ids(warehouseKept(whsBook, ['sy', '000'])), [1, 2, 3, 5], 'and a style in two of them is listed once');
  is(ids(warehouseKept(whsBook, [])), [1, 2, 3, 4, 5], 'nothing lit is all of it, the unrecorded ones too');
  is([warehouseKept(whsBook, null).length, warehouseKept(undefined, ['sy']), warehouseKept(null, [])], [5, [], []],
     'and a sheet that has not arrived is empty');

  const chips = fs.readFileSync('frontend/src/components/WarehousePill.jsx', 'utf8');
  const chanSrc = fs.readFileSync('backend/app/repo.py', 'utf8');
  const kinds = [...chips.matchAll(/key: '([^']+)'/g)].map((m) => m[1]);
  is(kinds, ['SY ONLY', '000 ONLY', 'BOTH'], 'a sheet names one of the three answers the column can hold');
  is(kinds.every((k) => (chanSrc.match(/^WHS_CHANNELS\b.*$/m) || [''])[0].includes(`"${k}"`)), true,
     'in the words the server keeps');

  const mxSrc = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  const repSrc = fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8');
  is([mxSrc, repSrc].map((x) => (x.match(/<WarehousePill /g) || []).length), [1, 1], 'on the Matrix and on Sales Historical');
  is(/!channelSheet && \(\n\s*<WarehousePill/.test(mxSrc)
     && /const whsAsked = channelSheet \? null : warehouses;/.test(mxSrc), true,
     'not on SY-AV and 000-AV, where a filter nobody can see would be narrowing the sheet');

  is(/others=\{yarns\.length \+ \(whsAsked\?\.length \|\| 0\) \+ bodies\.length \+ runs\.length\n\s*\+ \(shoot \? shootAsked\(shootFilter\) : 0\)\}/.test(mxSrc)
     && /const clearFilters = \(\) => \{\n\s*clearColumns\(\); setYarns\(\[\]\); setWarehouses\(\[\]\); setBodies\(\[\]\); setRuns\(\[\]\);\n\s*setShootFilter\(NO_SHOOT_ASKED\);\n\s*\};/.test(mxSrc), true,
     'and the X clears the yarns and the warehouses with the attributes');

  // Color Sequence & Diagram has it as well, over rows that have to carry
  // the column or every tick would empty the page.
  const dsWhs = fs.readFileSync('frontend/src/pages/Design.jsx', 'utf8');
  is(/<WarehousePill picked=\{warehouses\}/.test(dsWhs) && /warehouseKept\(rows, warehouses\)/.test(dsWhs), true,
     'and on Color Sequence & Diagram');
  is(/"whs_channel": r\["whs_channel"\]/.test(cut(chanSrc, 'def design_rows(', 'def _sales_index(')), true,
     'whose rows say which warehouse they sell from');
  is(/<WarehouseName channel=\{s\.whs_channel\} \/>/.test(dsWhs), true, 'and each sheet says it, by its name');
  is([...chips.matchAll(/tone: '([^']+)'/g)].map((m) => m[1]), ['is-sy', 'is-000', 'is-both'],
     'red, pink and black, as everywhere else');
  is(/inOrder\(warehouseKept\(rows, warehouses\), 'name'\)/.test(dsWhs), true, 'and the sheets run A to Z');

  // By colour was taken off on 29 Dec 2026: the style's warehouse is asked.
  is([mxSrc, repSrc, dsWhs, chips].map((x) => /byColor/i.test(x)), [false, false, false, false], 'no page filters by a colour’s warehouse');
  is(/st\["colorway_channels"\]\[cw\] = r\["cw_channel"\]/.test(cut(chanSrc, 'def design_rows(', 'def _sales_index(')), true,
     'Color Sequence is told each colour’s warehouse');

  // Two collections, and a filter hiding 2 and 4 of the first.
  const season = [1, 2, 3, 4, 5].map((id) => ({ id, collection: 'A' }))
    .concat([{ id: 8, collection: 'B' }, { id: 9, collection: 'B' }]);
  const after = moved([1, 2, 3, 4, 5], 5, 1);
  is(after, [5, 1, 2, 3, 4], 'the whole block is numbered, hidden cards included');
  is(ids(reseated(season, after)), [5, 1, 2, 3, 4, 8, 9], 'no card leaves the page, and the next collection stays put');
  is(ids(reseated(season, [9, 8])), [1, 2, 3, 4, 5, 9, 8], 'a block further down is reordered where it is');
  is(ids(season), [1, 2, 3, 4, 5, 8, 9], 'and the list handed in is left alone');
  is(ids(reseated(season, [3, 77, 1])), [3, 2, 1, 4, 5, 8, 9], 'an id that is not here takes no place');

  const mover = cut(mxSrc, '  const move = async (', '  const blockOf =');
  is(/const was = blockOf\(collectionName\)/.test(mover) && !/group\.items/.test(mover), true,
     'a drag on Matrix Master starts from the block, not from the cards on screen');
  is(/!incoming\?\.matrix_parked/.test(mover), true, 'and a card of another collection is refused');
  is(/const was = blockOf\(group\.name\)/.test(cut(mxSrc, 'const resetOrder = async', 'const live = useRef')), true,
     'Reset order clears the hidden cards as well');
}

// ---- New or Repeat ----
// "filter new and repeat styles", in every season (Paola, 2 Jan 2027).
console.log('\n-- the New / Repeat filter --');
{
  const { NEW_REPEAT, isRepeat, newRepeatKept } = await import('../src/newrepeat.js');
  const book = [
    { id: 1, last_season: null }, { id: 2, last_season: 'F26' },
    // Linked only to a LATER season: its card says NEW.
    { id: 3, last_season: null, is_repeat: true },
    // A repeat with a colour it did not have before.
    { id: 4, last_season: 'S26', is_repeat: true, new_colorways: ['FLAG'] },
    { id: 5 },
  ];
  const ids = (picked) => newRepeatKept(book, picked).map((r) => r.id);
  is(NEW_REPEAT.map((x) => x.label), ['NEW', 'REPEAT'], 'two choices, in the words of the card');
  is([ids(['new']), ids(['repeat'])], [[1, 3, 5], [2, 4]], 'each is the styles whose card says so, a repeat in a new colour being a repeat');
  is([ids([]), ids(null), ids(['new', 'repeat']), ids(['repeat', 'new'])], Array(4).fill([1, 2, 3, 4, 5]),
     'neither and both are every style, in the order they came');
  is([newRepeatKept(null, ['new']), newRepeatKept(undefined, [])], [[], []], 'and a sheet that has not arrived is empty');
  is(/\{s\.last_season \? 'EXACT REPEAT' : 'NEW'\}/.test(card) && isRepeat({ last_season: 'F26' }) && !isRepeat({ is_repeat: true }), true,
     'the card and the filter go by the same field');

  const mx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  is((mx.match(/newRepeatKept\(bodyKept\(warehouseKept\(/g) || []).length, 2, 'over the sheet and the tray');
  is((mx.match(/whsAsked, bodies, runs\]/g) || []).length, 2, 'both worked out again when a tick changes');
  is(/<BodyTypePill [^\n]*\n\s*<TickPill label="New \/ Repeat" picked=\{runs\} onPick=\{setRuns\} items=\{NEW_REPEAT\} \/>/.test(mx), true,
     'a pill after Categories, on every sheet');
  is(/bodies\.length\n\s*\|\| runs\.length\n\s*\? `\$\{kept\.length\} of \$\{rows\.length\}`/.test(mx), true,
     'and the count beside the search follows it');
}

// ---- the body type, and the Checklist's order ----
// From the meeting with Paola, 28 Dec 2026: cardigans together, V-necks
// together, the way the shop sorts them; and the tracking list in the
// Matrix's order, A to Z, or A to Z inside each collection.
console.log('\n-- the body type filter, and the order of the Checklist --');
{
  const { BODY_TYPES, bodyKept, bodyTypesOf } = await import('../src/bodytype.js');
  const { CHECKLIST_ORDERS, inOrder } = await import('../src/checklistorder.js');
  const of = (name, based_body = null) => bodyTypesOf({ name, based_body });
  is(of('MAYA V BUTTON CARDI CHUNKY'), ['cardigan', 'v', 'button'], 'a V cardigan is a cardigan and a V-neck, as on the shop');
  is([of('JUDE T NECK CHUNKY'), of('HUTTON MOCK T NECK CHUNKY'), of('SNOW COWLNECK CHUNKY')], [['t'], ['t'], ['t']],
     'T-necks, mocks and cowls are one kind');
  is([of('PERFECT TEE COTTON'), of('BEACH HALF SLEEVE TOP COTTON'), of('MONTAUK STRIPED TANK COTTON')], [['tee'], ['tee'], ['tee']],
     'and tees, tanks and short sleeves another');
  is([of('SYLVAN TOP'), of('CREWE TOP'), of('CHEVRON TOP')], [['other'], ['other'], ['other']], 'a letter inside a name is not a neckline');
  is(of('FLAG ROLL NECK COTTON', 'LOBSTER CREW'), ['roll'], 'the name outranks the base body');
  is(of('AVALON TOP COTTON', 'Lobster Crew'), ['crew'], 'which answers when the name does not');
  is([bodyTypesOf(null), of('', '')], [['other'], ['other']], 'and no answer is OTHER, never nothing');
  const book = [{ name: 'A V CARDI' }, { name: 'B CREW' }, { name: 'C TOP' }];
  const names = (list) => list.map((r) => r.name[0]).join('');
  is([bodyKept(book, ['v']), bodyKept(book, ['cardigan', 'crew']), bodyKept(book, ['other']), bodyKept(book, []), bodyKept(null, ['v'])].map(names),
     ['A', 'AB', 'C', 'ABC', ''], 'any of the ticked kinds, and none ticked is all of it');
  is(new Set(BODY_TYPES.map((b) => b.key)).size, 12, 'twelve kinds, each once');
  // "for other when is clicked then the user can enter the word themselves" (30 Dec 2026)
  const { otherKey, otherWord } = await import('../src/bodytype.js');
  const typed = [{ name: 'A LOBSTER  BACK CREW' }, { name: 'B LOBSTER TOP' }, { name: 'C TOP' }, { name: 'D VEST' }];
  is([[otherKey('lobster')], [otherKey(' lobster back ')], ['vest', otherKey('lobster')], [otherKey('   ')], [otherKey('')], [otherKey('zebra')]]
    .map((k) => names(bodyKept(typed, k))), ['AB', 'A', 'ABD', 'BC', 'BC', ''],
     'a word under OTHER is a category of its own, over every style; empty is OTHER as it was');
  is([otherWord([otherKey('half zip ')]), otherWord(['v', 'other']), otherWord([])], ['half zip ', '', ''], 'and it is kept as it was typed');
  // 29 Dec 2026: Button and Zip, meaning the full zip.
  is([of('AMORY ZIP HOODIE CHUNKY'), of('MARTA CABLE HALF ZIP CHUNKY'), of('BAY ZIP JACKET COTTON')],
     [['hoodie', 'zip'], ['collar'], ['zip']], 'a half zip is not a full one');
  is([of('PETRA ZIP TOP CHUNKY', 'LOBSTER CREW'), of('PARK BUTTON TOP', 'LOBSTER TOP')], [['crew', 'zip'], ['button']],
     'how it closes does not stop the base body saying what it is');
  const cat = fs.readFileSync('frontend/src/components/BodyTypePill.jsx', 'utf8');
  is(/label="Categories"/.test(cat) && /warned: b\.key === 'collar'/.test(cat)
     && /\.fpill-val\.is-warned \{ color: #c62828;/.test(fs.readFileSync('frontend/src/styles.css', 'utf8')), true,
     'the pill is Categories, with Collar in red');

  const mx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  const rep = fs.readFileSync('frontend/src/pages/Report.jsx', 'utf8');
  is([mx, rep].map((x) => (x.match(/<BodyTypePill /g) || []).length), [1, 1], 'on the Matrix and on Sales Historical');
  is([mx, rep].map((x) => (x.match(/bodyKept\(warehouseKept\(/g) || []).length), [2, 2],
     'over the sheet and the tray, and over the figures and what the pills offer');

  const list = [{ name: 'ZED', collection: 'LUXE' }, { name: 'ANN 10', collection: 'LUXE' },
    { name: 'ann 9', collection: 'LUXE' }, { name: 'BEA', collection: 'FALL' }];
  is(CHECKLIST_ORDERS.map((o) => inOrder(list, o.key).map((r) => r.name).join()),
     ['ZED,ANN 10,ann 9,BEA', 'ann 9,ANN 10,BEA,ZED', 'ann 9,ANN 10,ZED,BEA'],
     'as the Matrix has it, A to Z, or A to Z with the collections where they were');
  is([list[0].name, inOrder(null, 'name').length], ['ZED', 0], 'and the rows handed in are left alone');
}

// ---- the names the team uses ----
// From the meeting with Paola, 28 Dec 2026: "we've got to all have the same
// names".
console.log('\n-- the names the team uses --');
{
  const { MATRICES: M, DESIGN: D, INDEXES: I } = await import('../src/boards.js');
  const read = (f) => fs.readFileSync(`frontend/src/${f}`, 'utf8');
  // The order is stored by label, in each person's own browser.
  is(orderBoards(M, ['Sales Historical']).map((b) => b.label)[0], 'Historical',
     'an order saved under the old name still holds');
  is([orderBoards(D, ['Diagram'])[0].label, orderBoards(I, ['IM Sheet'])[0].label], ['Color Sequence', 'IM'], 'on every row');
  is(orderBoards(M, ['000-AV', 'Master']).map((b) => b.label).slice(0, 2), ['Rep Color', 'Master'],
     'the 000 sheet among them');
  // The word matrix came off both, so each has two names behind it.
  is(orderBoards(M, ['Historical Matrix', 'Rep Color Matrix', 'Master']).map((b) => b.label).slice(0, 3),
     ['Historical', 'Rep Color', 'Master'], 'by the name in between as well');
  is([hits('historical matrix'), hits('rep color matrix')], [['Historical'], ['Rep Color']], 'which still finds them');
  is(['pages/Matrix.jsx', 'pages/Report.jsx', 'pages/StyleEditor.jsx', 'pages/SalesforceSync.jsx', 'pages/Login.jsx']
    .filter((f) => /(Historical|Rep Color) Matrix/.test(read(f))), [], 'and is on no screen');
  is(orderBoards(M, ['Sales Rep']).map((b) => b.label)[0], 'Placement', 'and the reps’ sheet, now Placement');
  // "Even if you don't have shoot matrix, you should have the placeholder for it."
  is(M.filter((b) => b.soon).map((b) => [b.label, b.page]),
     [['Line Sheet', '/line-sheet']], 'one place is kept for a matrix not built yet');
  is(M.filter((b) => b.soon).every((b) => read('App.jsx').includes(`<Route path="${b.page}" element={<ComingSoon />} />`)), true,
     'at an address of its own');
  is(/\{soon && <span className="home-soon">Not built yet<\/span>\}/.test(read('pages/Home.jsx')), true, 'and its card says so');
  is([hits('line sheet'), hits('shoot')], [['Line Sheet'], ['Shoot Matrix']], 'and each is found by its name alone');
  is([hits('000-av'), hits('rep color')], [['Rep Color'], ['Rep Color']], 'and it is found by either name');
  is(I.filter((b) => b.soon), [], 'Master Data has its page now');
  is(read('App.jsx').includes('<Route path="/master-data" element={<MasterData />} />'), true, 'the season’s master data');

  const links = ['Checklist', 'Browse', 'ColorTable', 'Design', 'StyleEditor', 'Matrix'].map((f) => read(`pages/${f}.jsx`)).join('\n');
  is(/> (Sales Historical|Diagram|Checklist)<\/Link>/.test(links), false, 'no page links to another by its old name');
  is(['Matrix', 'Report', 'StyleEditor', 'SalesforceSync'].map((f) => [/Rep Color/.test(read(`pages/${f}.jsx`)),
    /(>|')000-AV/.test(read(`pages/${f}.jsx`))]), Array(4).fill([true, false]), 'the 000 sheet has one name on every screen');
  // "It's just an image and a name. It's just for planning purposes."
  const place = read('pages/Matrix.jsx');
  is([/\{!rep && \(\n\s*<div className="sy-num"/, /!rep && wantsShot && \(/, /\{!rep && \(yarnWord \|\| plyWord\) && \(/,
    /\{!rep && \(\n\s*<button type="button" className="sy-add"/, /\{!rep && \(\n\s*<span className=\{`sy-color/].map((x) => x.test(place)),
     Array(5).fill(true), 'Placement leaves out the number, the marks, the photo button and the colour');
  is(/\{rep \? \(\n\s*<span className="result-count">\n\s*\{cols\.length\} of/.test(place), true, 'and counts styles, not colours');
  // "I need to still be able to do is move things around ... my placement is my plan."
  is(/draggable=\{rep && drag \? true : undefined\}\n\s*onDragStart=\{rep \? drag\?\.handlers\.onDragStart : undefined\}\n\s*onDragEnd=\{rep \? drag\?\.handlers\.onDragEnd : undefined\}/.test(place), true,
     'the whole box drags on Placement, and only there');
  is(/\{rep && drag && \(\n\s*<span className="sheet-drag"/.test(place), true, 'by the grip a Matrix card has');
  is(/draggable=\{rep \? false : undefined\} \/>/.test(place), true, 'and its picture does not drag on its own');
  const placeMig = fs.readFileSync('backend/migrations/versions/0059_placement_order.py', 'utf8');
  is(/ADD COLUMN placement_order integer/.test(placeMig) && /DROP COLUMN placement_order/.test(placeMig)
     && /FREE_0056 \+ \["placement_order"\]/.test(placeMig), true,
     'it had an order of its own for a day, which is still in the database');
  is(/label: 'Pieces per Box', icon/.test(read('pages/StyleEditor.jsx')), true, 'the section of the style is Pieces per Box');
  is(/line\('Packaging', \(r\) => usd\(r\.pack_usd, 4\)\)/.test(read('sections/CostingSection.jsx')), true,
     'while the packaging fee in Costing is the plastic, and keeps its name');
  is(/title = 'Key', rows/.test(read('sections/LegendKey.jsx')), true, 'the marks are explained by a Key');
  is(/\/> Time Recording\n/.test(read('pages/ProtoTap.jsx')), true, 'a prototype’s minutes are recorded, not tested');
}

// ---- the rest of the 29 Dec 2026 checklist ----
console.log('\n-- save check, repeats, similar styles, Master Data --');
{
  const read = (f) => fs.readFileSync(`frontend/src/${f}`, 'utf8');
  const sim = await import('../src/similarlist.js');
  is(sim.similarNames(' F26 - A \n\nf26 - a\nB'), ['F26 - A', 'B'], 'similar styles are one to a line, no blank and none twice');
  is(sim.addSimilar('A', 'B'), 'A\nB', 'Use adds to them');
  const twenty = Array.from({ length: sim.SIMILAR_MAX }, (_, i) => `S${i}`).join('\n');
  is(sim.addSimilar(twenty, 'ONE MORE'), twenty, 'up to the limit');
  // The list as the IM has it (30 Dec 2026): "F26 ..., F25 ...".
  is(sim.similarText('F26 Chunky Crew Cotton\nF25 - Serbia Crew Cotton\nINEZ CARDI'),
     'F26 CHUNKY CREW COTTON, F25 SERBIA CREW COTTON, INEZ CARDI', 'season and name, a comma between');
  is([sim.hasSimilar('F25 - A', 'f25 a'), sim.addSimilar('F25 - A', 'F25 A'), sim.dropSimilar('F25 - A\nB', 'F25 A')],
     [true, 'F25 - A', 'B'], 'with the dash or without, it is one style');
  is([sim.addSimilar('-', 'F26 A'), sim.addSimilar('F26 A', '-'), sim.addSimilar('', '-')], ['F26 A', 'F26 A', '-'],
     'a first style replaces a dash, and a dash never joins a style');
  const simCell = ims.buildColumns({}).find((c) => c.key === 'similar_style');
  const simRow = { style: { similar_style_past: 'F26 A\nF25 - B' } };
  is([simCell.cell(simRow), simCell.note(simRow)], ['F26 A, F25 B', 'F26 A,\nF25 B'], 'the IM Sheet lists them all');
  const boxes = fs.readFileSync('frontend/src/sections/SimilarBoxes.jsx', 'utf8');
  is(/aria-multiselectable="true"/.test(boxes) && /preventDefault\(\); toggle\(o\); \}\}/.test(boxes), true, 'the options stay open while several are ticked');
  is([sim.similarShort('A\nB\nC'), sim.similarShort('A'), sim.similarShort(null)], ['A +2', 'A', ''], 'a card has one line for them');
  is(['-', 'n', '?', '', 'A'].map(sim.similarAnswered), [false, false, false, false, true], 'a dash has nothing to approve');
  is(Number(/SIMILAR_MAX = (\d+)/.exec(fs.readFileSync('backend/app/repo.py', 'utf8'))[1]), sim.SIMILAR_MAX, 'the server takes as many');

  const { similarWaits, sectionWants } = await import('../src/wants.js');
  const mark = (value) => [{ section: 'measurements', field: 'similar_style_past', value }];
  is([similarWaits({ similar_style_past: 'A' }, []), similarWaits({ similar_style_past: 'A' }, mark('A')),
    similarWaits({ similar_style_past: 'A\nB' }, mark('A'))], [true, false, true], 'yellow until approved, and again once changed');
  is(typeof sectionWants, 'function', 'and the section’s button reads it');

  const pt = await import('../src/prototap.js');
  is(pt.changes({ ...pt.blankForm(), similar_style_past: 'A\nB\n' }, pt.blankForm()), { similar_style_past: ['A', 'B'] },
     'ProtoTap sends them as a list, an open empty box left out');

  const { nextOf, sorted } = await import('../src/repeats.js');
  const three = [{ id: 1 }, { id: 2, locked: true }, { id: 3 }];
  const by = (what, there) => { const x = sorted(three, what, there); return [x.go, x.already, x.locked].map((l) => l.map((r) => r.id)); };
  is(by('repeat', new Set([3])), [[1, 2], [3], []], 'a locked style can be repeated, one that is there already cannot');
  is([by('move', new Set([2, 3])), by('delete', null)], [[[1], [3], [2]], [[1, 3], [], [2]]], 'and a locked one is neither moved nor deleted');
  const be = read('sections/BulkEdit.jsx');
  is([/onClick=\{\(\) => open\(k\)\}/.test(be), (be.match(/onClick=\{go\}/g) || []).length, /filter\(\(\[k\]\) => k === 'repeat' \|\| mayMove\)/.test(be)],
     [true, 1, true], 'every bulk edit asks first, and moving and deleting are for who may delete');
  is([nextOf('F26', ['F27', 'F26']), nextOf('S27', ['F27']), nextOf('', ['F27'])], ['F27', '', ''],
     'a repeat opens on the same half of the next year, if there is one');

  const md = await import('../src/masterdata.js');
  const col = (field, label, extra = {}) => ({ key: field || label, field, label, group: '', rule: false, color: '#cccccc', group_color: '#ffffff', w: 100, hidden: false, ...extra });
  const mdCols = [col('name', 'DESCRIPTION'), col('colour', 'COLOR'), col('rf', 'RF DATE'), col('release', 'ACTUAL RELEASE DATE'),
    col('cancel', 'CANCEL DATE'), col('status', 'STATUS'), col(null, '', { key: 'rule6', rule: true }),
    col('cc_pic', 'PIC', { group: 'COLOR CORRECT' }), col('cc_target', 'TARGET', { group: 'COLOR CORRECT' }), col('cc_actual', 'ACTUAL', { group: 'COLOR CORRECT' }),
    col('fp_pic', 'PIC', { group: 'FULL PRICE' }), col('length_sm', 'LENGTH CM'), col('width_sm', 'WIDTH CM')];
  const mdF = md.fieldsOf(mdCols);
  const day = '2026-12-31';
  const mdRow = (n, o) => ({ n, b: '.'.repeat(mdCols.length), c: mdCols.map((c) => o[c.key] || '') });
  const stage = (o) => md.itemOf(mdRow(1, o), mdF, day).stage;
  is([stage({ status: 'fixed inv', release: '2027-02-01' }), stage({ status: 'not live', release: '2027-02-01' }),
    stage({ status: 'not live', rf: '2027-02-01' }), stage({ status: 'not live' }), stage({ status: 'not live', release: 'TBD', rf: '2027-02-01' }),
    stage({ status: 'not live', release: '2026-09-01' }), stage({ status: 'not live', rf: 'CXL' }), stage({ status: 'not live', cancel: '2026-10-01' })],
  ['live', 'planned', 'planned', 'undated', 'undated', 'off', 'cancelled', 'cancelled'], 'where a colour stands is read from its status and its dates');
  const job = (target, actual, pic = 'A') => md.jobOf({ pic, start: '', target, actual }, day);
  is([job('2026-12-01', ''), job('2026-12-31', ''), job('2026-12-01', '2026-12-05'), job('2027-01-02', '2027-01-02'),
    job('', 'PAST IO AS IS'), job('N/A', 'N/A', 'N/A'), job('', '', '')],
  ['late', 'going', 'done', 'going', 'done', 'none', 'todo'], 'a job is late once its target has passed, and an actual date to come is not a finish');
  is([md.say('2026-09-01'), md.say('TBD')], ['01 - September - 2026', 'TBD'], 'a date is written out, a word is left alone');
  const mdRows = [mdRow(1, { name: 'B', colour: 'RED', release: '2026-02-01', length_sm: '51.5', width_sm: '40' }),
    mdRow(2, { name: 'A', colour: 'BLUE', release: '2025-11-01', length_sm: '0.00', width_sm: '40' }), mdRow(3, { name: 'A', colour: 'TBD' })];
  is([md.lacks(mdRows[0], mdF), md.lacks(mdRows[1], mdF), md.lacks(mdRows[2], mdF)], [false, true, true], 'no length or width at S/M, or a nought, is missing');
  is(['asc', 'desc'].map((dir) => md.sortRows(mdRows, mdCols, { key: 'release', dir }).map((r) => r.n)), [[2, 1, 3], [1, 2, 3]],
     'dates sort by the day they are, blanks last');
  is([md.searchRows(mdRows, 'february red').length, md.pickRows(mdRows, mdCols, { name: ['A'] }).length], [1, 2], 'the search reads what the cell shows');
  is(md.monthsOf(mdRows.map((r) => md.itemOf(r, mdF, day))).map((m) => m.count), [1, 0, 0, 1], 'the strip keeps its empty months');
  is(md.groupItems(mdRows.map((r) => md.itemOf(r, mdF, day)), 'release').map((g) => g.key), ['2025-11-01', '2026-02-01', ''], 'no release date goes last');
  is(md.fileOf(mdCols, mdCols, mdRows).heads.filter((h) => /PIC/.test(h)), ['COLOR CORRECT: PIC', 'FULL PRICE: PIC'], 'the file says whose PIC it is, and leaves the rules out');
  is([md.inkOn('#980000'), md.inkOn('#ffff00')], ['#FFFFFF', '#1F1F1F'], 'a heading can be read on its colour');

  const ed = read('pages/StyleEditor.jsx');
  is([(ed.match(/onClick=\{\(\) => checkedSave\(\)\}/g) || []).length, /onClick=\{\(\) => save\(/.test(ed)], [2, false],
     'both Save buttons list the changes first');
  is(/api\.previewChanges\(id, payloadOf\(asDraft\)\)/.test(ed) && /const payload = payloadOf\(asDraft\)/.test(ed), true,
     'and the list is made from what the save sends');
  is(/await checkedSave\(to\)/.test(ed), true, 'and so does saving on the way out');

  const mx = read('pages/Matrix.jsx');
  is(/if \(tablet\) setStepAsk\(\{ row, code, on \}\); else tickStep\(row, code, on\);/.test(mx), true, 'a tick asks first on the tablet, and only there');
  is(/if \(tablet && !step\.auto\) setAsking/.test(read('pages/Checklist.jsx')), true, 'on the Tracking Admin page too');
  is(/drag=\{picks \? null : dragFor/.test(mx), true, 'a card is not dragged while cards are being picked');
  is(/const mayApprove = canConfirm\(/.test(mx) && /canEditPanel\(readSession\(\)\) && <SeasonLock/.test(mx), true,
     'approving is the checking accounts’, the season lock the accounts’ that lock a style');
  is(/const repText = av === '000' && asText;/.test(mx), true, 'text or images is Rep Color’s choice alone');
  is(/const samples = av === '000'\s*\? colours\.filter\(\(c\) => byZone\(r\)\.sample\.includes\(c\)\) : \[\];/.test(mx)
     && /const blocks = \[samples\.map\(\(c\) => \[c\]\), lanes\]/.test(mx), true,
     'the Rep Sample is over the other colours, two of them side by side');
  is(/sampleOf=\{\(r\) => byZone\(r\)\.sample\}/.test(mx) && /is-samples/.test(read('sections/RepText.jsx')), true, 'in the text too');
  is(/const nameOnce = av === '000' && !asText;/.test(mx)
     && /\{nameOnce && \(\s*<div className="sy-style sy-title can-open"/.test(mx)
     && /\{!nameOnce && \(\s*<span className="sy-style can-open"/.test(mx), true,
     'as images it names the style once, and only the colour under each photo');
  is(/yarn(Badge|Word)|plyBadge/.test(read('sections/RepText.jsx')), false, 'and the text has no yarn on it');
  const sc = read('sections/SheetCard.jsx');
  is(Number(/detailRows = (\d+)/.exec(read('pages/PrintSheet.jsx'))[1]),
     (sc.slice(sc.indexOf('export const ATTRIBUTES = ['), sc.indexOf('const blank =')).match(/^  \{ key:/gm) || []).length, 'the printed sheet makes room for every attribute row');
}

{
  // "dont use number like this, instead show the dd - full name month - yyyy" (29 Dec 2026)
  const ui = fs.readFileSync('frontend/src/components/ui.jsx', 'utf8');
  is(/toLocaleDateString\('en-GB', \{ month: 'long' \}\)/.test(ui)
     && /\)\.padStart\(2, '0'\)\} - \$\{month\} - \$\{y\}`/.test(ui), true, 'a date is written 01 - July - 2026');
  is((ui.match(/type="date"/g) || []).length, 1, 'and every date box is the one that writes it so');
}

{
  // "in placement show the circle" of a repeated style (29 Dec 2026)
  const mx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  const sc = fs.readFileSync('frontend/src/sections/SheetCard.jsx', 'utf8');
  is(/\{rep && <RepeatDots s=\{r\} \/>\}/.test(mx), true, 'Placement draws the repeat circles');
  is(/<RepeatDots s=\{s\} peekAt=\{peekAt\} \/>/.test(sc)
     && (sc.match(/className="sheet-next"/g) || []).length === 1, true, 'the same ones the Matrix card draws');
}

{
  // "the first row can be 8 but the second row can be 7 and the third row can
  // be 6 ... the matrix master position should follow" (29 Dec 2026)
  console.log('\n-- Placement rows --');
  const pl = await import('../src/placement.js');
  const ids = Array.from({ length: 30 }, (_, i) => i + 1);
  const len = (list, s) => pl.rowsOf(list, s).map((r) => r.length);
  is(len(ids, null), [8, 8, 8, 6], 'eight to a row until somebody says otherwise');
  is(len(ids, [8, 7, 6, 8]), [8, 7, 6, 8, 1], 'each row as many as it was given');
  is(pl.rowsOf(ids, [8, 7, 6]).flat(), ids, 'and the order is the same one, read row by row');
  is(len(ids, [12, 0]), [8, 8, 8, 6], 'never more than eight, and a row of none is no row');
  is([pl.resized(ids, null, 1, 7), pl.resized(ids, [8, 7], 1, 8)], [[8, 7], null], 'back at eight everywhere is nothing to keep');
  const a = pl.putInRow(ids, [8, 7, 6], 3, 1);
  is([len(a.ids, a.sizes), pl.rowsOf(a.ids, a.sizes)[1]], [[7, 8, 6, 8, 1], [9, 10, 11, 12, 13, 14, 15, 3]], 'a style put in another row changes those two rows only');
  is(pl.putInRow(ids, null, 9, 0), null, 'a full row takes no more');
  const b = pl.putInRow([1, 2, 3], [1, 2], 1, 1);
  is([b.ids, len(b.ids, b.sizes)], [[2, 3, 1], [3]], 'and a row left empty is gone');
  // "add a button to extend the image ... since is max to be 8, then it gives
  // notification to reduce the number first" (30 Dec 2026)
  const wide = (id) => id === 3;
  is(pl.fullFor(ids, null, 3), 0, 'a row of eight has no place to extend one in');
  is(pl.fullFor(ids, [7], 3), -1, 'with the number at seven it does');
  is(pl.rowsOf(ids, [7], wide), pl.rowsOf(ids, [7]), 'and extending it then moves nobody');
  is([pl.fullFor(ids, [7], 4, wide), pl.fullFor(ids, [6], 4, wide)], [0, -1], 'a second one in the row needs one less again');
  is(pl.rowsOf(ids, null, wide)[0], [1, 2, 3, 4, 5, 6, 7], 'one extended on the Matrix sends the last of a full row on');
  is([pl.numberOf(ids, null, 0, wide), pl.numberOf(ids, null, 1, wide), pl.numberOf([1, 2, 3], null, 0, wide)], [7, 8, 7], 'the number counts styles');
  is(pl.putInRow(ids, [7], 9, 0, wide), null, 'a row full of places takes no more');
  is(pl.putInRow(ids, [8, 7], 3, 1, wide), null, 'nor does one place take an extended style');
  is(pl.putInRow(ids, [8, 6], 3, 1, wide).sizes, [6, 7], 'two places do, and the row it left had seven');
  is([1, 2, 3, 4, 5, 6, 7, 8].every((n) => pl.rowsOf(ids, Array(30).fill(n), (id) => id % 3 === 0)
    .every((r) => pl.placesIn(r, (id) => id % 3 === 0) <= 8)), true, 'no row is ever wider than eight places');
  const mx = fs.readFileSync('frontend/src/pages/Matrix.jsx', 'utf8');
  is(/\{\(rep \|\| nameOnce\) && mayArrange && \(\n\s*<button type="button" className="pl-extend"/.test(mx), true, 'the button is for who may arrange');
  // "also add the extension button in reps color matrix as well" (30 Dec 2026)
  is(/const isWide = \(rep \|\| nameOnce\) && !!r\.photo_extend;/.test(mx)
    && /const full = !ids \|\| row\.photo_extend/.test(mx)
    && /rep \|\| nameOnce \|\| !peek\.shot\.colour/.test(mx), true, 'and Rep Color has it too, with no row to be full');
  is(/if \(full >= 0\) \{\n\s*toast\?\.\([^;]*reduce the number of the row first[^;]*;\n\s*return;/.test(mx), true, 'a full row says so and is left as it is');
  is(/const all = reseated\(block, ids\)\.map\(\(r\) => r\.id\);/.test(mx), true, 'styles Placement does not draw keep their places on the Matrix');
  const rp = fs.readFileSync('backend/app/repo.py', 'utf8');
  const w = rp.split('def set_placement(')[1].split('\ndef ')[0];
  is(/SET placement_rows = /.test(w) && /SET matrix_order = pos\.ord/.test(w) && (w.match(/transaction\(\)/g) || []).length === 1, true,
     'the rows and the Matrix Master order are saved together');
}

{
  // "add a button here to save the picture crop" (29 Dec 2026)
  console.log('\n-- a photo cropped by hand --');
  const c = await import('../src/crop.js');
  const near = (x, y) => Object.keys(y).every((k) => Math.abs(x[k] - y[k]) < 1e-9);
  is(near(c.boxOf(c.WHOLE, c.FRAME), { x: 0, y: 0, w: 1, h: 1 }), true, 'a photo of the frame\u2019s own shape is all of it');
  const wide = c.boxOf(c.WHOLE, 2);
  is([wide.w, wide.h > 1, wide.y < 0], [1, true, true], 'a wide one is whole across, with white above and below');
  const v = { zoom: 2.4, cx: 0.4, cy: 0.61 };
  is([0.7, c.FRAME, 2].map((s) => near(c.viewOf(c.boxOf(v, s), s), v)), [true, true, true], 'a saved crop opens where it was left');
  is([0.7, 2].map((s) => { const b = c.boxOf(v, s); return Math.abs((b.w * s) / b.h - c.FRAME) < 1e-9; }), [true, true], 'and is always the shape of the frame');
  const z = c.zoomed(v, 0.7, 3.5, 0.2, 0.8);
  const at = (view) => { const b = c.boxOf(view, 0.7); return { x: b.x + 0.2 * b.w, y: b.y + 0.8 * b.h }; };
  is(near(at(z), at(v)), true, 'a zoom holds the point under the pointer');
  is([c.zoomed(v, 1, 99).zoom, c.zoomed(v, 1, 0).zoom, c.pulled(v, 1, -99, 99).cx], [6, 0.5, 1], 'and nothing goes out of reach');
  const vw = fs.readFileSync('frontend/src/components/PhotoViewer.jsx', 'utf8');
  is(/\{crop && \(\n\s*<button type="button" className="pv-crop"/.test(vw), true, 'only who may change the photo gets the button');
  const up = fs.readFileSync('backend/app/routers/uploads.py', 'utf8').split('def crop_photo(')[1];
  is([/require_panel_writer/, /refuse_if_locked/, /photo_of\(style_id, colour\) != photo/, /photos\.get\(original/].map((x) => x.test(up)),
     Array(4).fill(true), 'the server asks who, whether it is locked, whether it is still that photo, and cuts the original');
}

{
  // "add an option Checkbox Extend in here" (29 Dec 2026)
  console.log('\n-- an extended photo --');
  const read = (p) => fs.readFileSync(p, 'utf8');
  const c = await import('../src/crop.js');
  const v = { zoom: 1.7, cx: 0.45, cy: 0.5 };
  is([0.7, 1.6, 3].map((s) => { const b = c.boxOf(v, s, c.WIDE_FRAME); return Math.abs((b.w * s) / b.h - 6 / 3.4) < 1e-9; }),
     [true, true, true], 'its crop is the shape of the wide frame');
  const old = c.boxOf(v, 1.6);
  const now = c.boxOf(c.viewOf(old, 1.6, c.WIDE_FRAME), 1.6, c.WIDE_FRAME);
  is([now.w >= old.w - 1e-9, now.h >= old.h - 1e-9], [true, true], 'a crop made before Extend opens with all of it in view');
  is(/for \(const key of \['photo_tbd', 'needs_photo', 'photo_extend'\]\)/.test(read('frontend/src/pages/Matrix.jsx')), true, 'the third box is saved with the other two');
  is((read('frontend/src/pages/PrintSheet.jsx').match(/isWide\((card\.style|s)\)/g) || []).length, 2, 'and paper counts it as two places');
  is(/\.sheet-card\.is-wide \{ grid-column: span 2; \}/.test(read('frontend/src/styles.css')), true, 'the card is two columns');
}

// 30 Dec 2026: "guest can see all but have no access to edit at all".
console.log('\n-- a guest sees every page and changes nothing --');
{
  const src = (f) => fs.readFileSync(`frontend/src/${f}`, 'utf8');
  const app = src('App.jsx');
  is(/orHome\(<StyleEditor key="new" \/>\)/.test(app) && /path="\/prototap\/new" element=\{orHome\(<ProtoTap \/>\)\}/.test(app), true,
     'only the two empty forms send a guest home');
  // Every page and section that writes asks who is there. What writes is read
  // off api.js, so a new one is asked about the day it is added.
  const calls = [...src('api.js').matchAll(/^  (\w+): (?:async )?\([\s\S]*?(?=^  \w+: |^\};)/gm)];
  const writes = calls.filter((m) => /method: '(POST|PUT|PATCH|DELETE)'/.test(m[0])).map((m) => m[1]);
  is(writes.length > 50, true, 'the calls that write were read');
  // Drawn only by a page that has asked already, or their own account's.
  const askedAbove = {
    'sections/ApproveRepeats.jsx': ['pages/Matrix.jsx', 'mayApprove && ('],
    'sections/BulkEdit.jsx': ['pages/Matrix.jsx', 'mayRepeat && ('],
    'sections/SeasonLock.jsx': ['pages/Matrix.jsx', '{canEditPanel(readSession()) && <SeasonLock'],
    'sections/ImportMany.jsx': ['sections/AddStyleButton.jsx', 'disabled={!mayAdd}'],
    'sections/ImportStyle.jsx': ['pages/Matrix.jsx', '{mayArrange && (\n              <div className="sheet-card mx-add">'],
    'sections/NewSeason.jsx': ['pages/Home.jsx', '{canWrite(readSession()) && ('],
    'sections/PastSeasons.jsx': ['pages/StyleEditor.jsx', '<fieldset className="style-form" disabled={!mayEditPanel}>'],
    'sections/ReleaseBoard.jsx': ['pages/ReleasePlan.jsx', 'readOnly={!mayKeepPlan()}'],
    'sections/ReleasePhotoUpload.jsx': ['pages/ReleasePlan.jsx', 'mayKeepPlan() ? ('],
    'components/Account.jsx': ['components/Account.jsx', '{!guest && ('],
    'components/Assistant.jsx': ['App.jsx', '{canWrite(session) && <Assistant />}'],
    'pages/Login.jsx': ['pages/Login.jsx', 'api.guest()'],
  };
  const files = ['pages', 'sections', 'components'].flatMap((d) => fs.readdirSync(`frontend/src/${d}`)
    .filter((f) => f.endsWith('.jsx')).map((f) => `${d}/${f}`));
  const unasked = files.filter((f) => {
    const s = src(f);
    if (!writes.some((w) => new RegExp(`\\bapi\\.${w}\\(`).test(s))) return false;
    if (askedAbove[f]) return !src(askedAbove[f][0]).includes(askedAbove[f][1]);
    return !/\bcan(Write|Edit\w+|Confirm|AddStyle)\(/.test(s);
  });
  is(unasked, [], 'and every file that writes asks first, or is drawn by one that did');
  is(/<Sheet key=\{s\.id\} style=\{s\} onMarks=\{mayMark \? setMarks : null\} \/>/.test(src('pages/Design.jsx')), true, 'the labels on a photo stay put');
  is(/draggable=\{mayEdit && groupBy === 'palette'\}/.test(src('pages/ColorTable.jsx')), true, 'so do the colours');
  is(/if \(!mayDraw \|\| !engine/.test(src('pages/Spec.jsx')) && /readOnly: !mayDraw/.test(src('pages/Spec.jsx')), true, 'a spec opens to look at, and never saves');
  is(/\{mayArrange && \(\n\s*<button type="button" className="btn-chip ghost"\n\s*onClick=\{\(\) => resetOrder\(g\)\}/.test(src('pages/Matrix.jsx')), true, 'Reset order is for who may arrange');
  is(/if \(!mayTick\) return;/.test(src('pages/Checklist.jsx')), true, 'a tick is read, not pressed');
  // A shut <fieldset> stops a <button>; the tabs in it are not one.
  is(/export function ViewButton/.test(src('components/ui.jsx')) && /<ViewButton key=\{id\} role="tab"/.test(src('sections/BomSection.jsx')), true, 'the BOM’s two tabs still turn on a section that is shut');
}

// ---- The season summary, and a tag too long for its place (30 Dec 2026) ----
console.log('\n-- the season summary --');
{
  const s = await import(new URL('../src/summary.js', import.meta.url));
  is(s.yearsBack('F27'), ['F27', 'F26', 'F25'], 'a fall is read against the falls before it');
  is(s.yearsBack('S00'), ['S00', 'S99', 'S98'], 'and the years go round');
  is(s.yearsBack(''), [], 'no season is no columns');
  const yarn = (yarn_type, name = 'X') => s.yarnOf({ yarn_type, name });
  is([yarn('YST 80'), yarn('YCA'), yarn('YST + YCA'), yarn('POODLE'), yarn('YP + YAC')],
     ['grassy', 'cotton', 'mixed', 'grassy', 'mixed'], 'the yarn is read from the yarn');
  is([yarn('', 'MIA CREW COTTON'), yarn(null, 'FLAG SHELL MERCER'), yarn(null, 'MIA CREW CHUNKY')],
     ['cotton', 'cotton', 'grassy'], 'and from the name when none is typed in');
  const garment = (name, sleeve_length = null) => s.garmentOf({ name, sleeve_length });
  is(['TARA ZIP VEST CHUNKY', 'LEOPARD WAISTCOAT COTTON'].map((n) => garment(n, 'Sleeveless')),
     ['vest', 'vest'], 'a vest is a vest, zip or no zip');
  is(['WRAP CARDIGAN COTTON', 'BEACH BACK ZIP CARDI COTTON', 'BAY ZIP JACKET COTTON',
    'CAMDEN CROCHET BLAZER COTTON', 'SAILING ZIP HOODIE COTTON'].map((n) => garment(n, 'Long Sleeve')),
     Array(5).fill('cardigan'), 'what opens down the front is a cardigan');
  is(['MERIBEL HALF ZIP HOODIE', 'SUN BACK HOODIE COTTON', 'PETRA STRIPED ZIP TOP COTTON', 'SMITTEN CREW'].map((n) => garment(n)),
     Array(4).fill('pullover'), 'and what does not is a pullover');
  is([garment('MAUI SHELL CHUNKY COTTON', 'Sleeveless'), garment('RIBBED V TANK COTTON', 'Sleeveless')],
     ['tank', 'tank'], 'a shell is a tank');
  is([garment('SHAMROCK TEE COTTON'), garment('KERRY STRIPED POLO', 'Half Sleeve'), garment('SLOANE TOP', 'Short Sleeve')],
     ['tee', 'tee', 'tee'], 'a tee by its name or by its sleeve');

  const row = (name, collection, colours, more = {}) => ({ name, collection, whs_channel: 'BOTH',
    colorways: Object.keys(colours), colorway_channels: colours, yarn_type: 'YCA', ...more });
  // The workbook's pages, and which of them a style is on.
  const fall = s.sheetOf('F27');
  const on = (r, side = '000', season = 'F27') => s.pagesFor(r, side, s.sheetOf(season));
  is(on({ collection: 'FALL', collection_part: 'HALLOWEEN' }), ['HALLOWEEN'], 'a style is on its smaller collection');
  is(on({ collection: 'FALL' }), ['FALL'], 'or on the big one, when nobody has said');
  is(on({ collection: 'ESSENTIALS - GRASSY', collection_part: 'ESSENTIALS GRASSY, FALL BABE' }),
     ['ESSENTIALS GRASSY', 'FALL BABE'], 'or on two');
  is(on({ collection: 'LUXE', collection_part: 'COZY' }), ['LUXE'], 'moved to another collection, it is counted where it is now');
  is([on({ collection: 'FALL', collection_part: 'COZY', collection_sy: 'Spooky' }, 'sy'), on({ collection: 'FALL', collection_part: 'COZY' }, 'sy')],
     [['HALLOWEEN'], ['COZY']], 'the store has its own, and goes by 000 when it has none');
  is([on({ collection: 'TRANSITION', collection_part: 'LOVE' }, '000', 'S26'), on({ collection: 'SUMMER', collection_part: 'AMERICANA' }, '000', 'S26'),
    on({ collection: 'SPRING DAYS', collection_part: 'LUCKY' }, '000', 'S25')],
     [['LOVE'], ['AMERICANA'], ['LUCKY']], 'the springs before are read into this one’s blocks');
  is(on({ collection: 'GAME DAY (2)' }, '000', 'S26'), ['GAME DAY'], 'what the workbook has no page for keeps its name');
  is([s.partsOf('F27', 'FALL'), s.partsOf('F27', 'GAME DAY'), s.partsOf('S26', 'SUMMER'), s.partsOf('F27', '')],
     [['FALL BABE', 'HALLOWEEN', 'COZY', 'THANKSGIVING'], [], ['AMERICANA', 'SUMMER'], []], 'the editor offers what is inside the collection');

  const now = [
    row('A CREW', 'FALL', { RED: 'BOTH', BLUE: '000 ONLY', PINK: 'BOTH' }, { last_season: 'S27', collection_part: 'ESSENTIALS COTTON, COZY' }),
    row('B CARDI', 'ESSENTIALS GRASSY', { RED: 'SY ONLY' }, { yarn_type: 'YST' }),
    row('C TEE', 'FALL', { RED: null }),
  ];
  const t = s.tally(s.placesOn(now, '000', fall));
  is([t.styles, t.own, t.repeat, t.fresh, t.skus, t.ownSkus, t.average], [2, 1, 2, 0, 6, 3, 3],
     'a style in two collections is counted in both, and once where doubles are taken out');
  const u = s.tally(s.placesOn(now, 'sy', fall));
  is([u.styles, u.own, u.grassy, u.cotton, u.skus], [3, 2, 1, 2, 5], 'and on the other side when it sells there');
  is(u.pullover + u.vest + u.tank + u.tee + u.cardigan, u.styles, 'the garments add up to the styles');
  is(u.grassy + u.cotton + u.mixed, u.styles, 'and so do the yarns');
  is(s.unplaced(now), 1, 'a style with no warehouse on any colour is said, not lost');
  is([s.tally(s.placesOn(now, 'sy', fall), false).repeat, s.tally([]).average], [null, null],
     'what cannot be known is nothing, not nought');

  const blocks = s.summaryBlocks([
    { code: 'F26', rows: now, repeats: true },
    { code: 'F25', rows: [row('D CREW', 'ESSENTIALS - GRASSY', { RED: 'BOTH' }), row('E CREW', 'OTHER', { RED: 'SY ONLY' }),
      row('F CREW', 'SALE', { RED: 'BOTH' }, { collection_part: 'COZY' }), row('G CREW', 'YR', { RED: 'BOTH' })], repeats: false },
    { code: 'F24', rows: null, repeats: false },
  ]);
  is(blocks.map((b) => [b.name, b.level]), [['ESSENTIALS COTTON', 0], ['ESSENTIALS GRASSY', 0], ['FALL', 0], ['COZY', 1], ['OTHER', 0], [null, 0]],
     'the workbook’s blocks in its order, a part under its total, the grand total last');
  is(blocks[2].cells.map((c) => c && [c.styles, c.own]), [[1, 0], [0, 0], null, [1, 0], [0, 0], null],
     'the upper block keeps the double; a season not in the app is empty');
  is(blocks.at(-1).cells[1].styles + blocks.at(-1).cells[4].styles, 3, 'SALE and YR are counted nowhere');
  is(s.unplaced([row('H CREW', 'SALE', { RED: null })]), 0, 'nor said to be missing');
  is(blocks.at(-1).cells[0].styles, blocks.filter((b) => b.name && !b.level).reduce((n, b) => n + b.cells[0].styles, 0),
     'the grand total is the blocks added up');
  is(s.LINES.map((l) => l.key).every((k) => k in t), true, 'every row on the page is counted');
  // The smaller collections came from the matrix workbooks (migration 0071).
  const book = JSON.parse(fs.readFileSync('backend/migrations/0071_collections.json', 'utf8'));
  is(Object.entries(book).flatMap(([season, styles]) => Object.values(styles).flat().filter(Boolean)
    .flatMap((v) => v.split(', ')).filter((n) => !s.pagesOf(season).includes(n))), [], 'and every one of them is a page of the workbook');
  is(/"collection_part",\n/.test(rvRepo) && /s\.collection_part, s\.collection_sy,/.test(rvRepo), true, 'saved with the style and sent with the rows');

  const read = (f) => fs.readFileSync(`frontend/src/${f}`, 'utf8');
  is(/lazy\(\(\) => import\('\.\.\/sections\/SeasonSummary\.jsx'\)\)/.test(read('pages/Home.jsx')), true,
     'nothing is fetched until it is opened');
  // 31 Dec 2026: "instead of in the header, summary will be behind the widget".
  is([/page: '\/\?open=summary', label: 'Summary'/.test(read('boards.js')),
      /params\.get\('open'\) === 'summary' && createPortal\(/.test(read('pages/Home.jsx')),
      /\n  summary: \(/.test(read('components/SheetThumb.jsx'))], [true, true, true],
     'its card on the front door opens it there');
  is(/writeSeason/.test(read('sections/SeasonSummary.jsx')), false, 'looking at another season does not move the app there');

  console.log('\n-- a long tag --');
  const more = read('sections/TagMore.jsx');
  const { TAG_ROOM, oneLine, tagIsLong } = await import('data:text/javascript,' + encodeURIComponent(
    cut(more, 'export const TAG_ROOM', '/**\n * "See more"')));
  is([tagIsLong('C1/C2', TAG_ROOM.card), tagIsLong(null, TAG_ROOM.card), tagIsLong('C1/C2/C3 WITH ABBREVIATED COLOR NAMES', TAG_ROOM.text)],
     [false, false, false], 'a tag that fits is left as it is');
  is([tagIsLong('C1/C2/C3 WITH ABBREVIATED', TAG_ROOM.card), tagIsLong('C1/C2/C3\nWITH ABBREVIATED COLOR NAMES\n\nWHITE/RED', TAG_ROOM.text)],
     [true, true], 'one that does not has See more');
  is(/<TagMore name=\{r\.name\} tag=\{r\.colorway_tag\} \/>/.test(read('sections/RepText.jsx'))
     && /<TagMore name=\{s\.name\} tag=\{s\.colorway_tag\} \/>/.test(card), true, 'on Rep Color and on the card');
  is(/@media print \{\n  \.rt-tag\.is-long \{ display: block;[^}]*\}\n  \.tag-more-in \{ display: none !important; \}/.test(cssSrcEarly), true,
     'and paper, where nothing can be pressed, has all of it');
  is(oneLine('C1/C2/C3\nWITH  ABBREVIATED\n\n WHITE/RED '), 'C1/C2/C3 WITH ABBREVIATED WHITE/RED', 'in the box its lines are one, a space between them');
  is(/defaultValue=\{oneLine\(s\.colorway_tag\)\}/.test(card) && /next === oneLine\(s\.colorway_tag\)\.toUpperCase\(\)/.test(card), true,
     'passing through a tag of several lines does not save it as one');
}

{
  console.log('\n-- the assistant --');
  const { lineReader, withEvent, withCard, placeOf, ownLink, blocksOf } = await import(
    'data:text/javascript,' + encodeURIComponent(fs.readFileSync('frontend/src/assistant.js', 'utf8')));
  const route = fs.readFileSync('backend/app/routers/assistant.py', 'utf8');
  is((route.match(/@router\./g) || []).length, (route.match(/Depends\(auth\.require_writer\)/g) || []).length,
     'every route asks for an account, reading too: a guest has no password and a question costs money');
  is(/\{canWrite\(session\) && <Assistant \/>\}/.test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true,
     'and a guest is not shown the button');
  const saves = fs.readFileSync('backend/app/assistant/tools.py', 'utf8');
  is(/edit(s|ing)\.save\(|write_style|save_style|transaction\(/.test(saves), false, 'no tool Claude can call saves anything');
  const panel = fs.readFileSync('frontend/src/components/Assistant.jsx', 'utf8');
  is(/api\.saveCard/.test(panel), true, 'the button does');
  is([/claude-\w+-\d/.test(panel), /api\.assistantModels\(\)\.then\(setOffer\)/.test(panel)], [false, true],
     'no model is named on the page: which there are, and the first one, is for the server to say');
  is(/const chosen = offer\.models\.some\(\(m\) => m\.id === model\) \? model : offer\.start;/.test(panel)
    && /localStorage\.setItem\(MODEL, id\)/.test(panel), true, 'a choice stays on this computer, as long as Claude still has that model');

  const read = lineReader();
  is([read('{"a":1}\n{"b"'), read(':2}\n'), read('\n')], [[{ a: 1 }], [{ b: 2 }], []], 'a line cut in two is one line');
  let turns = [{ who: 'me', parts: [{ text: 'q' }] }, { who: 'claude', parts: [], step: null }];
  for (const e of [{ type: 'text', text: 'Let ' }, { type: 'text', text: 'me look.' }, { type: 'step', tool: 'find', about: 'x' },
    { type: 'text', text: 'Found.' }, { type: 'card', card: { id: 7, status: 'waiting' } }]) turns = withEvent(turns, e);
  is(turns[1], { who: 'claude', parts: [{ text: 'Let me look.' }, { text: 'Found.' }, { card: { id: 7, status: 'waiting' } }], step: null },
     'words run on, and start again after a lookup');
  is(withCard(turns, { id: 7, status: 'saved' })[1].parts[2].card.status, 'saved', 'an answered card is changed in place');
  is([placeOf('/edit/947', 'S27'), placeOf('/matrix', '')],
     [{ page: '/edit/947', season: 'S27', style_id: 947 }, { page: '/matrix', season: null, style_id: null }], 'it knows the style that is open');

  is([ownLink('#/edit/947'), ownLink('https://example.com'), ownLink('javascript:alert(1)'), ownLink('#/x"y')],
     ['#/edit/947', null, null, null], 'only a page of this app is a link');
  is(blocksOf('## Head\nSome text\nmore\n\n| a | b |\n|---|:-:|\n| 1 | 2 |\n| 3 |\n\n2. two\n   goes on\n3. three\n\n- x\n  - y'), [
    { type: 'heading', text: 'Head' }, { type: 'text', text: 'Some text\nmore' },
    { type: 'table', head: ['a', 'b'], rows: [['1', '2'], ['3']] },
    { type: 'list', ordered: true, items: [{ text: 'two goes on', deep: false }, { text: 'three', deep: false }], start: 2 },
    { type: 'list', ordered: false, items: [{ text: 'x', deep: false }, { text: 'y', deep: true }] }], 'headings, tables and lists');
  is(blocksOf('a | b\nis not a table').length, 1, 'a bar in a sentence is not a table');
  is(blocksOf('```\n| x |').length, 1, 'code still being written is code');
  is(/dangerouslySetInnerHTML/.test(fs.readFileSync('frontend/src/markdown.jsx', 'utf8')), false, 'an answer is never HTML');
}

{
  console.log('\n-- the graph, drawn --');
  const v = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync('frontend/src/graphview.js', 'utf8')));
  is(/path="\/graph" element=\{orHome\(<Graph \/>\)\}/.test(fs.readFileSync('frontend/src/App.jsx', 'utf8')), true, 'for the accounts, like the chat it belongs to');
  const thing = (kind, name) => ({ id: `${kind}:${name}`, kind, name });
  const p = v.pictureOf({
    things: [thing('style', 'B CREW'), thing('style', 'A CREW'), thing('colour', 'KHAKI'), thing('yarn', 'YCA KHAKI - 749'),
      thing('gauge', '3GG'), thing('collection', 'S27 BEACH'), thing('style', 'ALONE')],
    links: [[0, 2], [1, 2], [0, 3], [1, 3], [2, 3], [0, 4], [1, 4], [0, 5], [1, 5]] });
  is([p.dots, p.lines.length], [[0, 1, 2, 3, 5, 6], 7], 'a gauge is not drawn');
  is([v.linkedTo(p, 4), v.linkedTo(p, 0).map((g) => g.kind)],
     [[{ kind: 'style', list: [1, 0] }], ['collection', 'colour', 'yarn', 'gauge']], 'but it is in the lists, and has its own');
  const server = fs.readFileSync('backend/app/assistant/graph.py', 'utf8');
  const made = new Set([...server.matchAll(/self\._node\("([^"]+)"/g), ...server.matchAll(/\("([^"]+)", "\w+"\)/g)].map((m) => m[1]));
  is([made.size, [...made].filter((k) => !v.LOOK[k])], [13, ['season', 'garment']], 'every kind the server makes has a name here, but for the two it leaves out');
  is([v.search(p, 'khaki'), v.search(p, 'crew a'), v.search(p, ' '), v.mostLinked(p, 2)], [[2, 3], [1], [], [0, 1]], 'found by its words, the closest first');

  const run = () => { const at = v.settle(p); let steps = 1; while (at.step()) steps += 1; return { ...at, steps }; };
  const at = run();
  is([[...at.x], [...at.y], at.steps], [[...run().x], [...run().y], v.STEPS], 'the same picture every time');
  is([...at.x, ...at.y].every(Number.isFinite), true, 'and every thing has a place in it');
  const apart = (a, b) => Math.hypot(at.x[a] - at.x[b], at.y[a] - at.y[b]);
  is(apart(0, 4) < apart(5, 4), true, 'a style lies nearer its own collection than one that is not in it');
  const none = v.settle(v.pictureOf({ things: [], links: [] }));
  is([none.step(), v.fitTo(none, [], 300, 200)], [true, { zoom: 1, x: 150, y: 100 }], 'nothing at all is drawn as nothing');

  const whole = v.fitTo(at, [...p.dots.keys()], 800, 600);
  const spot = (d, view) => [at.x[d] * view.zoom + view.x, at.y[d] * view.zoom + view.y];
  is([...p.dots.keys()].every((d) => { const [x, y] = spot(d, whole); return x >= 43 && x <= 757 && y >= 43 && y <= 557; }), true, 'all of it is in sight');
  const [px, py] = spot(2, whole);
  is(spot(2, v.zoomAt(whole, 1.7, px, py)).map(Math.round), [px, py].map(Math.round), 'what is under the pointer stays there');
  is([v.under(px + 1, py, at, whole, 4), v.under(px + 1, py, at, whole, 4, (d) => d !== 2), v.under(-90, -90, at, whole, 14)], [2, -1, -1], 'the one pressed, unless it is hidden');
  const name = (x, ...ys) => ({ x, ys, w: 50, h: 17 });
  is(v.roomFor([name(0, 0), name(10, 5, 40), name(20, 8, 45), name(200, 0)], 9).map((n) => [n.x, n.y]), [[0, 0], [10, 40], [200, 0]],
     'a name goes above when below is taken, and is left out when both are');
}

console.log('\n-- Other: tags for what the name does not say --');
// 31 Dec 2026: "what do you think if we have another attribute that's just other".
{
  const o = await import('../src/othertags.js');
  const a = await import('../src/attrs.js');
  is(o.tagList(' fair  isle, Flag\nFLAG\n\n'), ['FAIR ISLE', 'FLAG'], 'in capitals, none blank and none twice');
  is([o.toggleTag('FLAG', 'CAR'), o.toggleTag('FLAG\nCAR', 'FLAG')], ['FLAG\nCAR', 'CAR'], 'pressed on, pressed off');
  is(o.tagsOffered(['SHEEP\nFLAG', null]).filter((t) => ['FLAG', 'SHEEP'].includes(t)), ['FLAG', 'SHEEP'],
     'what one style has is offered on the next, once');
  const rows = [{ id: 1, other_tags: 'FAIR ISLE\nFLAG' }, { id: 2, other_tags: 'CAR' }, { id: 3, other_tags: null }];
  const keep = (f) => rows.filter((r) => a.passesFilters(r, { other_tags: f })).map((r) => r.id);
  is([keep(['FLAG']), keep(['FLAG', 'CAR']), keep(['']), keep({ not: ['flag'] })], [[1], [1, 2], [3], [2, 3]],
     'a tick keeps every style with that tag, whatever else is on it');
  is(a.valuesFor(rows, [{ key: 'other_tags' }], {}).other_tags, ['CAR', 'FAIR ISLE', 'FLAG', ''],
     'and the filter offers one tag to a row, not the list of a style');
  is(a.cellText(rows[0], 'other_tags'), 'FAIR ISLE, FLAG', 'a cell has them on one line');
  const read = (p) => fs.readFileSync(p, 'utf8');
  const src = (p) => read(`frontend/src/${p}`);
  const cardSrc = src('sections/SheetCard.jsx');
  const keys = [...cut(cardSrc, 'export const ATTRIBUTES = [', 'const blank = ').matchAll(/\{ key: '(\w+)'/g)].map((m) => m[1]);
  is([keys.indexOf('other_tags') + 1, keys.includes('sleeve_length')], [keys.indexOf('length_sm'), false],
     'the row is right above Tinggi, and the sleeve length is gone');
  is([/always=\{\['other_tags'\]\}/.test(src('pages/Matrix.jsx')), /onTags=\{editColors \? proxies\.onTags : null\}/.test(src('pages/Matrix.jsx')),
      /a\.key === 'other_tags' && onTags && !s\.locked/.test(cardSrc)], [true, true, true],
     'its filter is always on the bar, and the row is pressed while Editing is on and the style is not locked');
  const repo = read('backend/app/repo.py');
  is([/"key": "other_tags", "label": "Other"/.test(repo), /"key": "sleeve_category", "label": "Armhole"/.test(repo),
      /"key": "sleeve_length"/.test(repo), /Summary tells a tee by it\.\n\s*s\.sleeve_length,/.test(repo)],
     [true, true, false, true], 'the server names the columns; the sleeve length still comes, for the summary’s tees');
  is([`TAGS_MAX, TAG_LONGEST = ${o.TAGS_MAX}, ${o.TAG_LONGEST}`, '"length_category", "other_tags",\n    # Yarn']
       .map((w) => (repo + read('backend/app/auth.py')).includes(w)), [true, true], 'the same limits, and the editor’s to fill in');
}

// ---- Shoot Matrix, as the workbook has it (2 Jan 2027) ----
{
  console.log('\n-- Shoot Matrix --');
  const read = (f) => fs.readFileSync(f, 'utf8');
  const sh = await import('../src/shoot.js');
  const repo = read('backend/app/repo.py');
  const keysOf = (name) => [...new RegExp(`${name} = \\{([^}]*)\\}`).exec(repo)[1].matchAll(/"(\w+)":/g)].map((m) => m[1]);
  for (const name of ['SHOOT_MODELS', 'SHOOT_KINDS', 'SHOOT_MARKS', 'SHOOT_TURNS']) {
    is(sh[name].map((x) => x.key), keysOf(name), `${name}: the page and the server have the same ones`);
  }
  is(repo.includes(`SHOOT_NOTE_LONGEST = ${sh.SHOOT_NOTE_LONGEST}`), true, 'and a note of the same length');

  is(sh.tidyPlan({ kind: null, models: [{ who: 'M', quick: false, later: true }], marks: ['best', 'cc'], note: '  CC  FROM MINK ' }),
     { models: [{ who: 'M', later: true }], marks: ['cc', 'best'], note: 'CC FROM MINK' }, 'what is off is left out');
  is(sh.tidyPlan({ note: ' ' }), {}, 'and nothing said is nothing');
  is([sh.samePlan({ models: [{ who: 'I', quick: false }] }, { models: [{ who: 'I' }] }), sh.samePlan({}, { kind: 'quick' })], [true, false], 'so Save knows whether anything changed');
  is(sh.toggleModel({ kind: 'quick' }, 'I').models, [{ who: 'I', quick: true }], 'a model in a quick shoot is a quick shot');
  is(sh.toggleModel({ kind: 'regular' }, 'I').models, [{ who: 'I' }], 'and in a regular one is not');
  is(sh.toggleModel({ models: [{ who: 'I' }, { who: 'M' }] }, 'I').models, [{ who: 'M' }], 'pressed again, off');
  is(sh.toggleTurn({ models: [{ who: 'I' }, { who: 'M' }] }, 'M', 'again').models, [{ who: 'I' }, { who: 'M', again: true }], 'each model has her own turns');

  const c = { plan: { kind: 'quick', models: [{ who: 'I', quick: true }], marks: ['best'] }, need: false, photo: '/x' };
  const ask = (f, of = c) => sh.shootKept(of, { ...sh.NO_SHOOT_ASKED, ...f });
  is([ask({}), ask({ plans: ['quick'] }), ask({ plans: ['regular'] }), ask({ plans: ['regular', 'quick'] }), ask({ plans: ['none'] })],
     [true, true, false, true, false], 'the Shoot filter keeps any of what is ticked');
  is([ask({ plans: ['quick'], models: ['I'] }), ask({ plans: ['quick'], models: ['M'] })], [true, false], 'and two filters have to agree');
  const bare = { plan: {}, need: true, photo: null };
  is([ask({ plans: ['none'] }, bare), ask({ more: ['need'] }, bare), ask({ more: ['nophoto'] }, bare), ask({ more: ['nophoto'] }), ask({ more: ['best'] }), ask({ more: ['again'] })],
     [true, true, true, false, true, false], 'a colour with nothing planned, no photo, or wanting one is found too');
  is(sh.shootAsked({ plans: ['quick'], models: ['I', 'M'], more: [] }), 3, 'and the X counts them');

  const src = read('frontend/src/sections/ShootSheet.jsx');
  const mx = read('frontend/src/pages/Matrix.jsx');
  is(/\[\.\.\.bands\.sample, \.\.\.bands\.main, \.\.\.bands\.extra\]/.test(src), true, 'the colours run as on the card');
  is(/`sheet-index idx-\$\{CHANNEL_MARK\[r\.whs_channel\] \|\| 'none'\}`/.test(src), true, "the number is the Matrix's own cell, filled by warehouse");
  is(/onPlan=\{mayArrange \? openShoot : null\}/.test(mx), true, 'only who may arrange the Matrix marks a picture');
  is(/if \(row\.locked\) \{/.test(cut(mx, 'const openShoot', 'const [printing')), true, 'and not on a locked style');
  is(/colorway_shoot: renameKey\(r\.colorway_shoot, colour, to\)/.test(mx), true, 'a renamed colour keeps its plan');
  is(/\.sh-ring, \.sh-marks, \.sh-note, \.sh-stars, \.sh-shot \.sy-wanted \{ pointer-events: none; \}/.test(read('frontend/src/styles.css')), true, 'the marks are never what is pressed');
  is(/@page shoot|page: shoot/.test(read('frontend/src/styles.css')), false, 'no named page: Chrome breaks the sheet under its first row');
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
