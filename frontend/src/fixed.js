/**
 * Answers that are the same on every style, so nobody types them.
 *
 * Asked for on 14 Dec 2026: "make the Value for Construction MACHINE KNIT
 * is automatic and uneditable. Also with Tension make it Always LIHAT POLA
 * for now" — and, of Tension, "also uneditable".
 *
 * "For now" is the part to remember: to let Tension be typed again, take it
 * out of here and out of FIXED in backend/app/repo.py and put back what
 * that comment lists. The column is still there.
 *
 * The five packing answers joined them the same day: "for packaging, Make
 * the value for all of the attributes as in the screenshot by default and
 * uneditable ... the only is editable for Pacakgin is the PIECES PER BOX
 * section". Ship via and the special customer order instructions joined on
 * 25 Dec 2026.
 *
 * A mirror of that FIXED, and of BOX beside it, which are the ones the IM
 * Sheet and a loaded style are read from. frontend/test/sheet.test.mjs
 * holds them equal.
 *
 * `construction` is the knit method. The Matrix's own Construction — the
 * stitch pattern, matrix_construction — is a different field and is typed.
 */
export const FIXED = {
  construction: 'MACHINE KNIT',
  tension: 'LIHAT POLA',
  bagging_method: 'MIX BULK PACKING',
  polybag_sticker: 'PCS PER BAG STICKER ONLY',
  packing_method: 'LGHT VAC PACK',
  packing_in_box: 'FLAT',
  box_labeling: 'BARCODED SHIPPING LABEL',
  ship_via: 'SEA OR AIR OK',
  special_instructions: 'AS USUAL. NOTHING SPECIAL',
};

/**
 * The box, in cm, every NEW style is given. Not in FIXED: a style made
 * before 14 Dec 2026 keeps the carton its own season was packed in, because
 * its freight is costed on that one. The server writes it when a style is
 * made; this copy is what the page shows until then.
 */
export const BOX = { box_length_cm: 48, box_depth_cm: 41, box_height_cm: 39 };
