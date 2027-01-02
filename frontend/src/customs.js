/**
 * What customs charges the garment as: the duty category and the HS code.
 *
 * Asked for on 25 Dec 2026, with the Shipping section on screen: "all of
 * these field ... can be automated". The duty category follows the first
 * letter of the content code — or the yarn, on a style with no code yet —
 * and the HS code follows the duty category.
 *
 * A mirror of DUTY_BY_CONTENT, DUTY_BY_YARN and HS_CODES in
 * backend/app/repo.py, where the evidence is written down and which is what
 * a save stores. This copy is for the style page, which shows the answer
 * before the style is saved. frontend/test/sheet.test.mjs holds them equal.
 */
export const DUTY_BY_CONTENT = { C: '345', A: '345', Y: '446', P: '446' };
export const DUTY_BY_YARN = {
  'COTTON ACRYLIC': '345',
  'SMALL COTTON': '345',
  'NEW GRASSY (95A 5W)': '446',
  'YP ( POODLE)': '446',
};
export const HS_CODES = { 345: '6110.20.2020', 446: '6110.30.1520' };

const tidy = (v) => String(v ?? '').trim().toUpperCase();

/** The duty category of a content code, or of a yarn; '' when neither says. */
export const dutyFor = (content, yarn) => (
  DUTY_BY_CONTENT[tidy(content).slice(0, 1)] || DUTY_BY_YARN[tidy(yarn)] || '');

export const hsCodeFor = (duty) => HS_CODES[tidy(duty)] || '';

/** What a form's duty category is read off, as one text. */
export const dutyBasis = (form) => `${tidy(form.content_code)}|${tidy(form.material)}`;

/**
 * The duty category a save of this form would leave.
 *
 * The stored one while the content code and the yarn are the ones it was
 * loaded with (`duty_basis`), which is the server's rule: a style keeps the
 * category it has until one of the two changes.
 */
export const dutyOf = (form) => (
  form.duty_category && form.duty_basis === dutyBasis(form)
    ? String(form.duty_category) : dutyFor(form.content_code, form.material));
