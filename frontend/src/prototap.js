/**
 * The rules of the ProtoTap form, apart from the screen that draws it.
 *
 * What is asked comes from Paola's reviews of 18 and 19 Dec 2026 and the
 * meeting of 20 Dec (backend/app/prototap.py has the list, and which of the
 * two each field is from). The machines come from the
 * server (/api/prototap/options), so there is one list of them.
 *
 * A save sends what was CHANGED and nothing else (`changes`). A prototype
 * is opened again for weeks and its style is worked on in between, on other
 * screens; sending every box back would undo that.
 */

const text = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** A box as a number, or null when it is empty. 0 is an answer. */
export const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export const blankYarn = () => ({ yarn: '', ply: '', before_g: '', after_g: '' });

// Names are written in capitals; the other words stay as they are typed.
const NAMES = ['season', 'temporary_name', 'final_name', 'collection', 'test_color'];
const WORDS = ['based_body', 'sleeve_category'];
const FIGURES = ['lebar_cm', 'tinggi_cm', 'panel_g', 'finished_g'];

export const blankForm = (season = '') => ({
  ...Object.fromEntries([...NAMES, ...WORDS, ...FIGURES].map((k) => [k, ''])),
  season, gauge: [], yarns: [], knit: {}, operations: {},
});

/** What the server sent, as boxes: a blank is '' and never null. */
export const toForm = (saved) => ({
  ...blankForm(), ...saved,
  yarns: (saved.yarns || []).map((y) => ({
    yarn: y.yarn, ply: y.ply ?? '', before_g: y.before_g ?? '', after_g: y.after_g ?? '',
  })),
  ...Object.fromEntries(FIGURES.map((k) => [k, saved[k] ?? ''])),
});

/** Tap a machine on, or off again. The server writes them in one order. */
export const tapMachine = (gauge, machine, machines) => {
  const on = gauge.includes(machine)
    ? gauge.filter((m) => m !== machine) : [...gauge, machine];
  return machines.filter((m) => on.includes(m));
};

/** The fields a prototype cannot be input without, as a set of their keys. */
export const missing = (form) => new Set(
  ['season', 'temporary_name', 'collection'].filter((k) => !text(form[k])));

const badNumber = (v) => { const n = num(v); return n !== null && !(n >= 0); };

/** Which boxes hold something that cannot be stored: `yarn.0.after_g`. */
export const problems = (form) => {
  const bad = new Set();
  form.yarns.forEach((y, i) => {
    const said = [y.ply, y.before_g, y.after_g].some((v) => num(v) !== null);
    if (!text(y.yarn) && said) bad.add(`yarn.${i}.yarn`);
    for (const k of ['before_g', 'after_g']) if (badNumber(y[k])) bad.add(`yarn.${i}.${k}`);
    const [before, after] = [num(y.before_g), num(y.after_g)];
    if (before !== null && after !== null && after > before) bad.add(`yarn.${i}.after_g`);
  });
  for (const k of FIGURES) if (badNumber(form[k])) bad.add(k);
  for (const group of ['knit', 'operations']) {
    for (const [k, v] of Object.entries(form[group])) if (badNumber(v)) bad.add(`${group}.${k}`);
  }
  return bad;
};

/** Grams of a yarn knitted in, or null until it is weighed twice. */
export const usedGrams = (y) => {
  const [before, after] = [num(y.before_g), num(y.after_g)];
  return before === null || after === null || !(before >= after) ? null : before - after;
};

const yarnLines = (yarns) => yarns
  .map((y) => ({ yarn: text(y.yarn).toUpperCase(), ply: num(y.ply),
                 before_g: num(y.before_g), after_g: num(y.after_g) }))
  .filter((y) => y.yarn || y.ply !== null || y.before_g !== null || y.after_g !== null);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What has been changed on `form` since `base`, as the server takes it. */
export const changes = (form, base) => {
  const out = {};
  for (const k of NAMES) {
    const said = text(form[k]).toUpperCase();
    if (said !== text(base[k]).toUpperCase()) out[k] = said;
  }
  for (const k of WORDS) if (text(form[k]) !== text(base[k])) out[k] = text(form[k]);
  if (!same(form.gauge, base.gauge)) out.gauge = form.gauge;
  if (!same(yarnLines(form.yarns), yarnLines(base.yarns))) out.yarns = yarnLines(form.yarns);
  for (const k of FIGURES) {
    if (num(form[k]) !== num(base[k])) out[k] = num(form[k]);
  }
  for (const group of ['knit', 'operations']) {
    const moved = Object.keys({ ...base[group], ...form[group] })
      .filter((k) => num(form[group][k]) !== num(base[group][k]));
    if (moved.length) out[group] = Object.fromEntries(moved.map((k) => [k, num(form[group][k])]));
  }
  return out;
};
