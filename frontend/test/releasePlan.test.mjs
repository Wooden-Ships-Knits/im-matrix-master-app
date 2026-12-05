/**
 * The release plan page's words and dates.
 *
 *   node --test frontend/test/releasePlan.test.mjs     (from the project root)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxLegend, doubleLabel, fmtDay, fmtRelease, fmtSheetDate, LEGEND, moveItem, orderColours, problemText,
  splitByDate, styleDoubles,
} from '../src/releasePlan.js';

test('a day reads the same in every time zone', () => {
  assert.equal(fmtDay('2027-01-09'), 'Sat 9 Jan 2027');
});

test('releases of one or more days', () => {
  assert.equal(fmtRelease('2027-01-02', null), 'Sat 2 Jan 2027');
  assert.equal(fmtRelease('2027-01-16', '2027-01-17'), 'Sat 16 – Sun 17 Jan 2027');
  assert.equal(fmtRelease('2027-05-29', '2027-05-31'), 'Sat 29 – Mon 31 May 2027');
  assert.equal(fmtRelease('2027-01-31', '2027-02-01'), 'Sun 31 Jan – Mon 1 Feb 2027');
  assert.equal(fmtRelease(null, null), 'No date yet');
});

test('problems read as sentences', () => {
  assert.equal(
    problemText({ kind: 'release_not_a_tab', row: 85, style: 'PERFECT TEE COTTON', value: 'DARKEST INDIGO' }),
    'INDEX row 85: “DARKEST INDIGO” (for PERFECT TEE COTTON) is not a tab in the sheet');
  assert.equal(
    problemText({ kind: 'style_not_found', row: 108, name: 'SUNRISE ZIP HOODIE COTTON' }),
    'INDEX row 108: no style called “SUNRISE ZIP HOODIE COTTON” in this season');
  assert.equal(
    problemText({ kind: 'date_not_in_calendar', release: 'JAN 2-NH REPEATS', date: '2027-01-02' }),
    'JAN 2-NH REPEATS: the Marketing Calendar has no release on Sat 2 Jan 2027, so it is shown on its own');
  assert.equal(
    problemText({ kind: 'photos_unreachable', message: 'bucket unreachable' }),
    'The colour photos could not be listed, so the last list was kept: bucket unreachable');
});

test('undated releases are split off', () => {
  const { dated, undated } = splitByDate([{ date: '2027-01-02' }, { date: null }]);
  assert.equal(dated.length, 1);
  assert.equal(undated.length, 1);
  assert.deepEqual(splitByDate(undefined), { dated: [], undated: [] });
});

test('tab dates are short', async () => {
  const { fmtTab } = await import('../src/releasePlan.js');
  assert.equal(fmtTab('2027-01-02', null), '2 Jan');
  assert.equal(fmtTab('2027-01-16', '2027-01-17'), '16–17 Jan');
  assert.equal(fmtTab('2027-01-31', '2027-02-01'), '31 Jan–1 Feb');
  assert.equal(fmtTab(null, null), 'No date');
});

test('the first tab is the next release to come', async () => {
  const { firstTab } = await import('../src/releasePlan.js');
  const rs = [{ id: 'a', date: '2027-01-02' }, { id: 'b', date: '2027-01-09', end_date: '2027-01-10' },
              { id: 'c', date: null }];
  assert.equal(firstTab(rs, '2026-12-03'), 'a');
  assert.equal(firstTab(rs, '2027-01-10'), 'b');   // still under way
  assert.equal(firstTab(rs, '2027-03-01'), 'b');   // all past: the last one
  assert.equal(firstTab([{ id: 'c', date: null }], '2027-01-01'), 'c');
  assert.equal(firstTab([], '2027-01-01'), null);
});

test('a card shows an SY colour, not the sample colour off SY', async () => {
  const { cardPhoto } = await import('../src/releasePlan.js');
  const arden = { photo_url: '/uploads/s27/arden_soft-apricot.jpg',
    colors: [{ name: 'BREAKER WHITE', photo_url: '/uploads/s27/colours/arden_breaker-white.jpg' }] };
  assert.deepEqual(cardPhoto(arden),
    { url: '/uploads/s27/colours/arden_breaker-white.jpg', colour: 'BREAKER WHITE' });
  const noneShot = { photo_url: '/uploads/main.jpg', colors: [{ name: 'KHAKI', photo_url: null }] };
  assert.deepEqual(cardPhoto(noneShot), { url: '/uploads/main.jpg', colour: null });
  assert.deepEqual(cardPhoto({ photo_url: null, colors: [] }), { url: '', colour: null });
});

test('a photo uploaded on the release plan is the card photo', async () => {
  const { cardPhoto } = await import('../src/releasePlan.js');
  assert.deepEqual(
    cardPhoto({ release_photo: '/uploads/s27/release-plan/a+b-t.jpg', photo_url: '/m.jpg',
      colors: [{ name: 'NAVY', photo_url: '/n.jpg' }] }),
    { url: '/uploads/s27/release-plan/a+b-t.jpg', colour: null });
});

test('a double photo says who is in it, and in which colours', () => {
  assert.equal(doubleLabel('KATE STRIPED V COTTON', {
    colours: ['CAPRICE PINK'],
    with: [{ style_id: 12, name: 'MINI DAISY V COTTON', colours: ['CHERRY PASTILLE'] }],
  }), 'KATE STRIPED V COTTON in CAPRICE PINK, with MINI DAISY V COTTON in CHERRY PASTILLE');
  assert.equal(doubleLabel('JULIA CREW LIGHTWEIGHT', { colours: ['HALF MOON', 'PURE SNOW'], with: [] }),
    'JULIA CREW LIGHTWEIGHT in HALF MOON and PURE SNOW');
  assert.equal(doubleLabel('X', { colours: [], with: [{ name: 'Y', colours: [] }] }), 'X, with Y');
  assert.equal(
    problemText({ kind: 'double_folder_unknown', folder: 'OLD NAME CREW COTTON' }),
    'Dropbox has double photos in “OLD NAME CREW COTTON”, and no style of this season is called that');
});

test('a colour box goes by its mark, else by SY-AV', () => {
  const marks = { 'cal-1|7|NAVY': { legend: 'future_release', source: 'manual' } };
  assert.deepEqual(boxLegend(marks, 'cal-1', 7, 'NAVY', true), { key: 'future_release', source: 'manual' });
  assert.deepEqual(boxLegend(marks, 'cal-2', 7, 'NAVY', true), { key: 'new', source: 'sy' });
  assert.deepEqual(boxLegend({}, 'cal-1', 7, 'RED', false), { key: 'repeat', source: 'sy' });
  assert.equal(LEGEND.length, 6);
  assert.equal(LEGEND.find((l) => l.key === 'repeat').fill, '#00B0F0');
});

test('dates as the sheet writes them', () => {
  assert.equal(fmtSheetDate('2026-12-04T05:00:00Z'), 'Fri, Dec 4, 26');
  assert.match(fmtSheetDate('2026-12-04T05:00:00Z', true), /^Fri, Dec 4, 26 · \d\d:\d\d$/);
  assert.equal(fmtSheetDate(null), '');
});

test('a style offers its two-colour double photos first', () => {
  const maui = { style_id: 4, name: 'MAUI V CHUNKY', double_photos: [
    { photo_url: '/flat.jpg', shoot: 'S26', colours: ['KHAKI'], with: [] },
    { photo_url: '/two.jpg', shoot: 'S25', colours: ['BREAKER WHITE', 'SUN GLOW'], with: [] },
    { photo_url: '/pair.jpg', shoot: 'S26', colours: ['BLACK'], with: [{ style_id: 7, name: 'X', colours: [] }] },
  ] };
  assert.deepEqual(styleDoubles(maui, new Set([4, 7])).map((d) => d.photo_url), ['/two.jpg', '/pair.jpg', '/flat.jpg']);
});

test('colour cells keep the order they were dragged into', () => {
  const colours = ['NAVY', 'RED', 'WHITE', 'SAGE'].map((name) => ({ name }));
  const names = (list) => list.map((c) => c.name);
  assert.deepEqual(names(orderColours(colours, null)), ['NAVY', 'RED', 'WHITE', 'SAGE']);
  // SAGE is new on SY-AV since the order was saved, and GONE has left it.
  assert.deepEqual(names(orderColours(colours, ['WHITE', 'GONE', 'NAVY', 'RED'])),
    ['WHITE', 'NAVY', 'RED', 'SAGE']);
});

test('an item is moved to where it was dropped', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(['a', 'b', 'c', 'd'], 3, 1), ['a', 'd', 'b', 'c']);
  const same = ['a', 'b'];
  assert.equal(moveItem(same, 1, 1), same);
  assert.equal(moveItem(same, 0, 5), same);
});
