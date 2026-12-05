/* A colour nobody has settled on yet.
 *
 * The workbook writes it into the colour's NAME rather than into a status
 * column, and in more than one shape. All five in the book today:
 *
 *     TBD                        the whole name — the colour is not chosen
 *     DARKEST INDIGO TBD         chosen, but not confirmed
 *     TBD YELLOW/BREAKER WHITE   one half of a two-colour name is open
 *
 * So it is a WORD in the name, not the name itself — matching only an exact
 * "TBD" would miss two of the three shapes, and a plain `includes` would
 * catch a colour legitimately called something like "TBDURRA".
 *
 * The same test the colour table already applies to a yarn status
 * (ColorTable.jsx, palKey), kept deliberately in step: both answer "has
 * anybody decided this yet", and two different answers to that on two
 * screens would be two different meanings for one word.
 */
export const isTbd = (name) => /\bTBD\b/.test(String(name || '').toUpperCase());
