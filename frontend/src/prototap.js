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

import { similarNames } from './similarlist.js';
import { kindOfCode, yarnOf } from './yarn.js';

const text = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');

/** A box as a number, or null when it is empty. 0 is an answer. */
export const num = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

export const blankYarn = () => ({ yarn: '', ply: '' });

// Names are written in capitals; the other words stay as they are typed.
const NAMES = ['season', 'temporary_name', 'final_name', 'collection', 'test_color', 'based_body'];
const WORDS = ['yarn_type', 'sleeve_category'];
const FIGURES = ['lebar_cm', 'tinggi_cm', 'panel_g', 'finished_g'];

export const blankForm = (season = '') => ({
  ...Object.fromEntries([...NAMES, ...WORDS, ...FIGURES].map((k) => [k, ''])),
  season, similar_style_past: '', gauge: [], yarns: [], knit: {}, operations: {},
});

/** What the server sent, as boxes: a blank is '' and never null. */
export const toForm = (saved) => ({
  ...blankForm(), ...saved,
  yarns: (saved.yarns || []).map((y) => ({
    yarn: y.yarn, ply: y.ply ?? '',
  })),
  similar_style_past: saved.similar_style_past ?? '',
  ...Object.fromEntries(FIGURES.map((k) => [k, saved[k] ?? ''])),
});

/** Tap a machine on, or off again. The server writes them in one order. */
export const tapMachine = (gauge, machine, machines) => {
  const on = gauge.includes(machine)
    ? gauge.filter((m) => m !== machine) : [...gauge, machine];
  return machines.filter((m) => on.includes(m));
};

/**
 * The base bodies to suggest, of `rows` (/api/prototap/base-bodies): "when
 * you pick the yarn, then the base bodies are only of that yarn … and same
 * with gauge" (28 Dec 2026). One is offered when a style made on it is of the
 * yarn picked and its main machine, the one in its IM code, is the main one
 * picked: the first, as tapMachine keeps them. The others picked are trims.
 * A code that is none of the four kinds, a blend, is offered those of its own
 * code. Any other can still be typed.
 */
export const baseBodies = (rows, { yarn_type: type, gauge }) => {
  const kind = kindOfCode(type) || (/poodle/i.test(type) ? 'poodle' : null);
  const ofYarn = (r) => !type || (kind
    ? yarnOf(r.name, r.yarn_type, r.name_temporary) === kind : r.yarn_type === type);
  return [...new Set((rows || [])
    .filter((r) => ofYarn(r) && (!gauge.length || r.gauge === gauge[0]))
    .map((r) => r.body))];
};

/** The fields a prototype cannot be input without, as a set of their keys. */
export const missing = (form) => new Set(
  ['season', 'temporary_name', 'collection'].filter((k) => !text(form[k])));

const badNumber = (v) => { const n = num(v); return n !== null && !(n >= 0); };

/** Which boxes hold something that cannot be stored: `yarn.0.yarn`. */
export const problems = (form) => {
  const bad = new Set();
  form.yarns.forEach((y, i) => {
    if (!text(y.yarn) && num(y.ply) !== null) bad.add(`yarn.${i}.yarn`);
  });
  for (const k of FIGURES) if (badNumber(form[k])) bad.add(k);
  for (const group of ['knit', 'operations']) {
    for (const [k, v] of Object.entries(form[group])) if (badNumber(v)) bad.add(`${group}.${k}`);
  }
  return bad;
};

const yarnLines = (yarns) => yarns
  .map((y) => ({ yarn: text(y.yarn).toUpperCase(), ply: num(y.ply) }))
  .filter((y) => y.yarn || y.ply !== null);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What has been changed on `form` since `base`, as the server takes it. */
export const changes = (form, base) => {
  const out = {};
  for (const k of NAMES) {
    const said = text(form[k]).toUpperCase();
    if (said !== text(base[k]).toUpperCase()) out[k] = said;
  }
  for (const k of WORDS) if (text(form[k]) !== text(base[k])) out[k] = text(form[k]);
  // Up to six similar styles, sent as the list they are.
  const similar = similarNames(form.similar_style_past);
  if (!same(similar, similarNames(base.similar_style_past))) out.similar_style_past = similar;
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
