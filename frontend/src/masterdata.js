/**
 * Master Data's rows, apart from the page that draws them.
 *
 * The rows are the MASTER DATA PLANNING sheet's (backend/app/master_data.py):
 * one per style and colour, a text per column, a date as YYYY-MM-DD. The
 * Spreadsheet view draws them as they are. The Advanced view asks each one
 * where it stands: on the site or not, when it comes out, and which of the
 * four jobs before that — video, colour correcting, the full-price listing,
 * the sale listing — is done, waiting or late.
 */
import { compare } from './attrs.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (v) => ISO.test(v || '');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
/** 2026-09-01 as "01 - September - 2026", the way the app writes a date. */
export const say = (v) => {
  if (!isDate(v)) return v || '';
  const [y, m, d] = v.split('-');
  return `${d} - ${MONTHS[Number(m) - 1]} - ${y}`;
};
/** 2026-09-01 as "Sep 2026", for the release strip. */
export const monthOf = (v) => `${MONTHS[Number(v.slice(5, 7)) - 1].slice(0, 3)} ${v.slice(0, 4)}`;

/** Today where the reader is, not in Greenwich. */
export const todayIso = (now = new Date()) => [now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');

/** { field: column index } */
export const fieldsOf = (columns) => Object.fromEntries(
  columns.map((c, i) => [c.field, i]).filter(([f]) => f));

/** Nothing said: blank, or one of the ways the sheet writes "does not apply". */
export const isNone = (v) => !v || /^(n\/?a|-|x|#.+[!?A])$/i.test(v.trim());
const isTbd = (v) => /^tb[da]\b/i.test((v || '').trim());

/* ---- the Spreadsheet view --------------------------------------------- */
export const textOf = (row, i) => say(row.c[i]);

/** Black or white, whichever can be read on that colour. */
export const inkOn = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#1F1F1F' : '#FFFFFF';
};

/** Runs of columns under one group heading: [{ label, color, span, key }]. */
export const bandsOf = (columns) => columns.reduce((runs, c) => {
  const last = runs[runs.length - 1];
  if (last && !c.rule && !last.rule && last.label === c.group && last.color === c.group_color) {
    last.span += 1; last.width += c.w;
  } else {
    runs.push({ key: c.key, label: c.rule ? '' : c.group, rule: c.rule,
      color: c.group_color, span: 1, width: c.w });
  }
  return runs;
}, []);

// The sheet's own widths, with room for what is wider here: a date written
// out in full, a heading's longest word beside its funnel, a style's name.
const ROOM = { name: 280, colour: 210, code: 122, past_code: 122 };
export const widthOf = (column, rows, i) => {
  if (column.rule) return 14;
  const dated = rows.some((r) => isDate(r.c[i]));
  const word = Math.max(0, ...column.label.split(/[\s-]+/).map((w) => w.length));
  return Math.max(dated ? 176 : 84, Math.min(170, word * 9 + 44), ROOM[column.field] || 0,
    Math.min(320, column.width));
};

const S_M = ['length_sm', 'width_sm'];
/** A style with no length or no width at S/M, the size the others are graded from. */
export const lacks = (row, fields) => S_M.some((f) => {
  const v = fields[f] === undefined ? '' : row.c[fields[f]];
  return isNone(v) || Number(v) === 0;
});

export const searchRows = (rows, query) => {
  const wanted = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!wanted.length) return rows;
  return rows.filter((r) => {
    const all = r.c.map(say).join(' ').toLowerCase();
    return wanted.every((w) => all.includes(w));
  });
};

/** picks: { column key: [texts kept] }. Each column narrows the rest. */
export const pickRows = (rows, columns, picks, except = null) => {
  const held = columns.map((c, i) => [i, c.key !== except && picks[c.key]])
    .filter(([, kept]) => Array.isArray(kept)).map(([i, kept]) => [i, new Set(kept)]);
  return held.length ? rows.filter((r) => held.every(([i, kept]) => kept.has(textOf(r, i)))) : rows;
};

export const sortRows = (rows, columns, sort) => {
  const i = sort ? columns.findIndex((c) => c.key === sort.key) : -1;
  if (i < 0) return rows;
  const way = sort.dir === 'desc' ? -1 : 1;
  // Blanks last whichever way it runs, and a date by the day it is.
  return [...rows].sort((a, b) => {
    const [x, y] = [a.c[i], b.c[i]];
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return way * (isDate(x) && isDate(y) ? (x < y ? -1 : Number(x > y)) : compare(x, y));
  });
};

/* ---- the Advanced view ------------------------------------------------- */
export const STAGES = ['live', 'planned', 'undated', 'off', 'cancelled'];
export const JOBS = ['video', 'cc', 'fp', 'sale'];

/**
 * The day a colour comes out: the actual date, or the planned RF date while
 * nobody has written an actual one. A colour put back to TBD has no day.
 */
export const dayOf = (get) => {
  const [rf, release] = [get('rf'), get('release')];
  if (isDate(release)) return release;
  return !isTbd(release) && isDate(rf) ? rf : '';
};

/**
 * Where a colour stands. The sheet's own STATUS says whether it is on the
 * site; the rest is read from its dates. Null when the season has no sheet
 * and so no status.
 */
export const stageOf = (get, today) => {
  const status = get('status');
  if (status === null) return null;
  if (!isNone(status) && !/^not live$/i.test(status)) return 'live';
  const [rf, release, cancel] = [get('rf'), get('release'), get('cancel')];
  if (isDate(cancel) || [rf, release].some((v) => /^cxl/i.test(v || ''))) return 'cancelled';
  if (dayOf(get) > today) return 'planned';
  if (!release || isTbd(release)) return 'undated';
  return 'off';
};

/**
 * One job, from its person and its three dates.
 *
 * done: finished, or finished by reusing something ("PAST IO AS IS").
 * late: its target has passed and nobody has written an actual date.
 * going: somebody has it, or it has a date ahead. An ACTUAL date still to
 * come is a plan, not a finish. todo: nothing written. none: N/A.
 */
export const jobOf = ({ pic, start, target, actual }, today) => {
  const all = [pic, start, target, actual];
  if (all.every((v) => v === null)) return null;
  if (all.every((v) => !v)) return 'todo';
  if (actual && !isNone(actual) && !isTbd(actual) && !(isDate(actual) && actual > today)) return 'done';
  if (all.every((v) => isNone(v))) return 'none';
  if (/^n\/?a$/i.test(actual || '')) return 'none';
  if (isDate(target) && target < today && !isDate(actual)) return 'late';
  return 'going';
};

const videoOf = (v) => {
  if (v === null) return null;
  if (/^have/i.test(v)) return 'done';
  return /^need/i.test(v) ? 'todo' : (v && !isNone(v) ? 'going' : 'none');
};

export const itemOf = (row, fields, today) => {
  // null: the season has no such column. '': it has, and the cell is empty.
  const get = (f) => (fields[f] === undefined ? null : (row.c[fields[f]] || ''));
  const first = (...names) => names.map(get).find((v) => !isNone(v)) || '';
  const release = dayOf(get);
  const jobs = JOBS.map((key) => {
    if (key === 'video') return { key, state: videoOf(get('video')), said: get('video') || '' };
    const parts = { pic: get(`${key}_pic`), start: get(`${key}_start`),
      target: get(`${key}_target`), actual: get(`${key}_actual`) };
    return { key, state: jobOf(parts, today), ...parts };
  }).filter((j) => j.state !== null);
  const stage = stageOf(get, today);
  return {
    row, name: get('name') || '', colour: get('colour') || '', code: get('code') || '',
    collection: first('collection_sy', 'collection_000'), yarn: first('yarn'),
    fullPrice: first('price_full', 'price_full_im'), salePrice: first('price_sale', 'price_sale_im'),
    status: first('status'), release, stage, jobs,
    stock: Number(get('stock')) || 0, samples: Number(get('samples')) || 0,
    sales: get('sales_short'),
    // A cancelled colour has no work left, whatever its dates say.
    late: stage === 'cancelled' ? 0 : jobs.filter((j) => j.state === 'late').length,
    missing: lacks(row, fields),
  };
};

export const FILTERS = [...STAGES, 'late', 'missing'];
export const passes = (item, filter) => (!filter
  || (filter === 'late' ? item.late > 0 : filter === 'missing' ? item.missing : item.stage === filter));

export const countsOf = (items) => Object.fromEntries(
  FILTERS.map((f) => [f, items.filter((i) => passes(i, f)).length]));

/** Every month from the first release to the last, the empty ones too. */
export const monthsOf = (items) => {
  const dated = items.filter((i) => i.release && i.stage !== 'cancelled').map((i) => i.release.slice(0, 7)).sort();
  if (!dated.length) return [];
  const out = [];
  let [y, m] = dated[0].split('-').map(Number);
  const last = dated[dated.length - 1];
  for (let key = dated[0]; key <= last && out.length < 36;) {
    const month = key;
    out.push({ key: month, count: dated.filter((d) => d === month).length });
    m += 1; if (m > 12) { m = 1; y += 1; }
    key = `${y}-${String(m).padStart(2, '0')}`;
  }
  return out;
};

/** by 'style': one card per style. by 'release': one per release day. */
export const groupItems = (items, by = 'style') => {
  const groups = new Map();
  for (const i of items) {
    const key = by === 'release' ? i.release : i.name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  }
  const list = [...groups].map(([key, of]) => ({ key, items: of }));
  // A release with no day yet goes last.
  return by === 'release'
    ? list.sort((a, b) => (!a.key) - (!b.key) || (a.key < b.key ? -1 : 1))
    : list.sort((a, b) => compare(a.key, b.key));
};

/* ---- the file ---------------------------------------------------------- */
/** The columns drawn, without the red rules between the sections. */
export const fileOf = (columns, drawn, rows) => {
  const at = drawn.filter((c) => !c.rule).map((c) => [c, columns.indexOf(c)]);
  return {
    columns: at.map(([c]) => c),
    // "PIC" and "WIDTH CM" stand under several groups: a file has one
    // heading row, so those say which.
    heads: at.map(([c]) => (at.filter(([o]) => o.label === c.label).length > 1 && c.group
      ? `${c.group}: ${c.label}` : c.label)),
    rows: rows.map((r) => at.map(([, i]) => textOf(r, i))),
  };
};
