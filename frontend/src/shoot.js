/**
 * How a colour is to be photographed: the marks of the Shoot Matrix.
 *
 * The workbook's own legend, kept on the colour (style_colorways.shoot,
 * migration 0074) as { kind, models, marks, note } with whatever is off left
 * out. In step with SHOOT_MODELS and the rest in backend/app/repo.py; the
 * sheet tests fail if the two drift.
 */
export const SHOOT_MODELS = [
  { key: 'H', label: 'HOLLY' }, { key: 'I', label: 'ILENE' },
  { key: 'M', label: 'MIEKE' }, { key: 'A', label: 'ANASTASIA' },
];
export const SHOOT_KINDS = [
  { key: 'quick', label: 'Quick shoot' }, { key: 'regular', label: 'Regular shoot' },
];
export const SHOOT_MARKS = [
  { key: 'cc', label: 'Color correct' }, { key: 'ai', label: 'Plan for AI' },
  { key: 'have', label: 'Already have image' }, { key: 'best', label: 'Best for CC' },
  { key: 'video', label: 'Video only', title: 'No photos, unless there is extra time' },
];
// What one model's letter can say besides who: Q, the letter in blue, and a
// second one in yellow.
export const SHOOT_TURNS = [
  { key: 'quick', label: 'Quick shot' }, { key: 'later', label: 'Another season' },
  { key: 'again', label: 'Reshoot' },
];
export const SHOOT_NOTE_LONGEST = 120;

export const planOf = (style, colour) => style?.colorway_shoot?.[colour] || {};

/** The plan as the server keeps it, so "nothing changed" can be told. */
export const tidyPlan = ({ kind, models = [], marks = [], note = '' }) => {
  const text = note.trim().replace(/\s+/g, ' ');
  return {
    ...(kind ? { kind } : {}),
    ...(models.length ? { models: models.map((m) => ({
      who: m.who,
      ...Object.fromEntries(SHOOT_TURNS.filter((t) => m[t.key]).map((t) => [t.key, true])),
    })) } : {}),
    ...(marks.length ? { marks: SHOOT_MARKS.map((m) => m.key).filter((k) => marks.includes(k)) } : {}),
    ...(text ? { note: text } : {}),
  };
};
export const samePlan = (a, b) => JSON.stringify(tidyPlan(a || {})) === JSON.stringify(tidyPlan(b || {}));
export const isPlanned = (plan) => Object.keys(plan || {}).length > 0;

/** A model pressed: on, or off with everything said about it. On in a quick
 *  shoot is a quick shot, which is how the workbook writes nearly all of them. */
export const toggleModel = (plan, who) => {
  const models = plan.models || [];
  return { ...plan,
    models: models.some((m) => m.who === who) ? models.filter((m) => m.who !== who)
      : [...models, { who, ...(plan.kind === 'quick' ? { quick: true } : {}) }] };
};
export const toggleTurn = (plan, who, turn) => ({ ...plan,
  models: (plan.models || []).map((m) => (m.who === who ? { ...m, [turn]: !m[turn] } : m)) });
export const toggleMark = (plan, mark) => {
  const marks = plan.marks || [];
  return { ...plan, marks: marks.includes(mark) ? marks.filter((k) => k !== mark) : [...marks, mark] };
};

/* The three filters of the sheet. Inside one, any of what is ticked; of two,
   both: Ilene's quick shoots. */
export const SHOOT_PLANS = [...SHOOT_KINDS, { key: 'none', label: 'Nothing planned yet' }];
export const SHOOT_MORE = [...SHOOT_MARKS,
  { key: 'need', label: 'Need new photo' }, { key: 'nophoto', label: 'No photo yet' },
  { key: 'later', label: 'Planning for another season' }, { key: 'again', label: 'Reshoot' }];
export const NO_SHOOT_ASKED = { plans: [], models: [], more: [] };
export const shootAsked = (f) => f.plans.length + f.models.length + f.more.length;

/** Does a colour answer them? `said` is { plan, need, photo }. */
export const shootKept = ({ plan, need, photo }, { plans, models, more }) => (
  (!plans.length || plans.some((k) => (k === 'none' ? !isPlanned(plan) : plan.kind === k)))
  && (!models.length || (plan.models || []).some((m) => models.includes(m.who)))
  && (!more.length || more.some((k) => ({
    need: () => !!need, nophoto: () => !photo,
    later: () => (plan.models || []).some((m) => m.later),
    again: () => (plan.models || []).some((m) => m.again),
  }[k] || (() => (plan.marks || []).includes(k)))())));
