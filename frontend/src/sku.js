/**
 * The style code, and the parts it is made of.
 *
 * K58C3W795 is category, season number, content, gauge, style letter, style
 * number (schema.md §2.3). Three of the six come from the SEASON and three
 * are the style's own, which is why it is assembled rather than typed.
 *
 * Out of StyleEditor.jsx because two screens read it now: the editor draws
 * the six cells, and the Salesforce list builds a variant code per colour
 * and size from the same six. A second copy of the order would be a second
 * answer to "what is this garment called".
 */

/** The six parts, in order, with '' or null where one is missing. */
export const skuPartsOf = (form, seasons = []) => {
  const season = (seasons || []).find((s) => s.code === form?.season);
  return [
    season?.cat_code, season?.season_number, form?.content_code,
    form?.gauge_code, season?.style_letter, form?.style_number,
  ];
};

/**
 * The code the parts make, or '' when one of them is missing.
 *
 * All six or nothing: `concat` in Postgres skips a NULL part and hands back
 * K58W, which reads as a code and is not one. The same rule is in
 * repo.sheet_rows, so the sheet and the editor cannot disagree about
 * whether a style has a code.
 */
export const derivedSkuOf = (form, seasons = []) => {
  const parts = skuPartsOf(form, seasons);
  return parts.every((p) => p !== '' && p != null) ? parts.join('') : '';
};

/** What a style is filed under: the typed code if there is one, else the parts. */
export const skuOf = (form, seasons = []) =>
  (form?.sku_code || derivedSkuOf(form, seasons));

/**
 * One variant's code: the style, then the colour, then the size.
 *
 * A variant is a colour in a size — the thing a shop sells and the thing
 * Salesforce calls a product variant. The separator is a hyphen and the
 * colour keeps its own spelling: these are read by people before they are
 * read by anything else, and a colour squashed to six letters is a colour
 * nobody recognises on a packing list.
 */
export const variantCode = (style, colour, size) => {
  const parts = [style, colour, size].map((p) => String(p ?? '').trim()).filter(Boolean);
  return parts.join('-').toUpperCase();
};

/**
 * The size a rep sample is made in.
 *
 * One size, because a sample is a garment to be carried and shown rather
 * than a size run: the rep takes the S/M. A colour above the black rule in
 * any other size is an ordinary variant — it can be sent, it just is not
 * the sample.
 *
 * Named here because two screens ask the question and the answer is a
 * decision, not a fact about the data: when it changes, it changes once.
 */
export const SAMPLE_SIZE = 'S/M';

/**
 * What a sample's code carries that an ordinary variant's does not.
 *
 * On the end, after the size: BREAKER WHITE-S/M becomes BREAKER WHITE-S/M-S.
 * Salesforce is told the sample apart from the garment that way, and the
 * sheets here draw the same thing so the code on the screen is the code
 * that goes.
 */
export const SAMPLE_SUFFIX = '-S';

/** A variant code, as the sample of that variant. */
export const sampleCode = (code) => (code ? `${code}${SAMPLE_SUFFIX}` : code);

/**
 * Every variant of a style: each colour in each size, colours in the order
 * the BOM lists them and sizes in the sheet's own order.
 *
 * A style with no colour, or none of the sizes ticked, has no variants —
 * not one empty one. There is nothing to sell until it has both.
 */
export const variantsOf = (form, { seasons = [], sizeOrder = [] } = {}) => {
  const style = skuOf(form, seasons);
  // `rep` rides along: the band a colour sits in on the Matrix Master card
  // is what says it is the sample the rep carries, and the screens that
  // list variants have to say so. It is read here rather than looked up
  // again, so one list of variants carries one answer.
  const colours = (form?.colorways || [])
    .filter((c) => c.name)
    .map((c) => ({ name: c.name, rep: c.zone === 'sample' }));
  const sizes = [...(form?.sizes || [])]
    .sort((a, b) => sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size))
    .map((s) => s.size)
    .filter(Boolean);
  const out = [];
  for (const colour of colours) {
    for (const size of sizes) {
      out.push({
        colour: colour.name,
        size,
        // The band AND the size: a sample is the S/M of a colour above the
        // black rule, and the same colour in a bigger size is an ordinary
        // variant.
        rep: colour.rep && size === SAMPLE_SIZE,
        code: variantCode(style, colour.name, size),
      });
    }
  }
  return out;
};
