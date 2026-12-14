/**
 * Which hang tag goes on the garment: it follows the season.
 *
 * Asked for on 14 Dec 2026:
 *
 *   "Hang tag For SPRING: #1 PALM OR #2 BEACH + XSMALL WHITE TAG
 *    Hang tag for FALL: #3 HORSE OR #4 DESERT + XSMALL WHITE TAG
 *    make this automatic and uneditable"
 *
 * A mirror of HANG_TAGS in backend/app/repo.py, which is the one the IM
 * Sheet and a loaded style are read from. This copy is for the style page:
 * it shows the tag for the season picked on the form, which a style that
 * has not been saved yet — or one being moved to another season — has not
 * told the server about. frontend/test/sheet.test.mjs holds the two equal.
 *
 * Keyed by the first letter of the season's code: S27 is a spring, F26 a
 * fall. The database makes that letter from the season's type, so a season
 * added next year has its tag without anything being filled in.
 */
export const HANG_TAGS = {
  S: '#1 PALM OR #2 BEACH + XSMALL WHITE TAG',
  F: '#3 HORSE OR #4 DESERT + XSMALL WHITE TAG',
};

/** The tag for a season code, or '' for a style that is in no season yet. */
export const hangTagFor = (season) => (
  HANG_TAGS[String(season || '').trim().toUpperCase().slice(0, 1)] || '');
