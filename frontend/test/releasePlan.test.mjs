/**
 * The release plan page's words and dates.
 *
 *   node --test frontend/test/releasePlan.test.mjs     (from the project root)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  boxLegend, doubleLabel, fmtDay, fmtRelease, fmtSheetDate, headerDoubles, LEGEND, problemText,
  splitByDate, zoneBlocks,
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

test('a collection is headed by the doubles that show most of the release', () => {
  const tee = { style_id: 1, name: 'FLAG V TEE COTTON', double_photos: [
    { photo_url: '/a1.jpg', shoot: 'S26', colours: ['FLAG'], with: [{ style_id: 2, name: 'LOBSTER ROLL', colours: [] }] },
    { photo_url: '/a2.jpg', shoot: 'S26', colours: ['FLAG'], with: [{ style_id: 2, name: 'LOBSTER ROLL', colours: [] }] },
    { photo_url: '/b.jpg', shoot: 'F26', colours: ['FLAG'], with: [] },
  ] };
  const lobster = { style_id: 2, name: 'LOBSTER ROLL', double_photos: [
    { photo_url: '/a1.jpg', shoot: 'S26', colours: [], with: [{ style_id: 1, name: 'FLAG V TEE COTTON', colours: ['FLAG'] }] },
    { photo_url: '/c.jpg', shoot: 'S25', colours: [], with: [{ style_id: 9, name: 'ELSEWHERE', colours: [] }] },
  ] };
  const got = headerDoubles([tee, lobster], new Set([1, 2]));
  // The two frames of the pair are one group, first; then the others.
  assert.deepEqual(got.map((g) => [g.photos.map((p) => p.photo_url), g.score]),
    [[['/a1.jpg', '/a2.jpg'], 2], [['/b.jpg'], 1], [['/c.jpg'], 1]]);
  assert.deepEqual(got[0].people.map((x) => x.name), ['FLAG V TEE COTTON', 'LOBSTER ROLL']);
  assert.equal(got[2].people.find((x) => x.style_id === 9).here, false);
});

test('a double photo heads the styles in it, as on the sheet', () => {
  const pair = (other) => ({ photo_url: `/pair-${other}.jpg`, shoot: 'S26', colours: [], with: [{ style_id: other, name: String(other), colours: [] }] });
  const americana = { style_id: 5, name: 'AMERICANA V', double_photos: [] };
  const tee = { style_id: 1, name: 'FLAG V TEE', double_photos: [pair(2), { photo_url: '/tee.jpg', shoot: 'S26', colours: [], with: [] }] };
  const lobster = { style_id: 2, name: 'LOBSTER ROLL', double_photos: [pair(1)] };
  const flag = { style_id: 3, name: 'FLAG CREW', double_photos: [{ photo_url: '/flag.jpg', shoot: 'S26', colours: [], with: [] }] };
  const blocks = zoneBlocks([americana, tee, flag, lobster], new Set([1, 2, 3, 5]));
  assert.deepEqual(blocks.map((b) => [b.ids, b.double && b.double.photos[0].photo_url]),
    [[[1, 2], '/pair-1.jpg'], [[5], null], [[3], null]]);
});
