/**
 * The release plan page's words and dates.
 *
 *   node --test frontend/test/releasePlan.test.mjs     (from the project root)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtDay, fmtRelease, problemText, splitByDate } from '../src/releasePlan.js';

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
