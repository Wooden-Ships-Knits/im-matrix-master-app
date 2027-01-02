import {
  memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Download, Lock, Pencil, Upload, X } from 'lucide-react';
import { api } from '../api.js';
import { serverText } from '../i18n/index.js';
import { canEditSheet, canWrite, readSession } from '../session.js';
import { useView } from '../view.js';
import { useToast } from '../components/ui.jsx';
import { readSeason, useSeason, seasonName, writeSeason } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';
import AddStyleButton from '../sections/AddStyleButton.jsx';
import ColumnPicker from '../components/ColumnPicker.jsx';
import ColumnFilter from '../components/ColumnFilter.jsx';
import { csvOf, download } from '../csv.js';
import { xlsxOf } from '../xlsx.js';
import {
  FROZEN, HEAD_PAINT, IM_GROUPS, ROW_ID, bareColumns, buildColumns, canEditCell, cellTarget, draftOf,
  expandRows, filterRows, isTemporary, markRows, mergeStyle, nextEditable, optionsFor, paintOf, planImport, reachOf,
  rowIdOf,
  reader, sizesOf, sortRows, suggestionsFor, whyLocked, windowOf,
} from '../imsheet.js';

/**
 * The IM Sheet: the season chosen on the front door, laid out the way its
 * IM MASTER workbook is. Everybody reads it; the superadmin account types
 * into it (14 Dec 2026 — see CellEditor).
 *
 * Asked for on 12 Dec 2026: "we will list it out like the template of IM
 * MASTER each season with our proper data ... we will show it like the IM
 * excel file where the breakdown each style is percolor and per size."
 *
 * One row per size and colour of a style, sizes outermost — the workbook's
 * own order — under the workbook's own headings. Which rows and which
 * columns is imsheet.js; this file is the sheet they are drawn on.
 *
 * The sheet is long and wide at once: S27 is about 2,800 rows and, with
 * its yarn slots, about 150 columns. Drawn whole that is 400,000 cells and
 * a page that takes ten seconds to scroll. So only the rows on screen are
 * drawn. Every row is one height (styles.css, --ims-row) and the table is
 * laid out fixed, which is what makes "which rows are on screen" a
 * division rather than a measurement.
 */

// Must match --ims-row in styles.css. The window is worked out from it, so
// a row drawn taller than this scrolls the sheet out from under its bar.
const ROW_H = 30;
// The same for Tablet View, where --ims-row is 42px.
const ROW_H_TABLET = 42;

// Where each frozen column is held. The second sits where the first ends.
const LEFT = FROZEN.map((_, i) => FROZEN.slice(0, i).reduce((sum, c) => sum + c.w, 0));
// How much of the pane's left edge the frozen columns cover.
const FROZEN_W = FROZEN.reduce((sum, c) => sum + c.w, 0);

// The colours a heading can be given, in the order a click walks them.
// Asked for on 18 Dec 2026: "in IM, the header can be clicked and each time
// changes the color". Green is the heading's own and comes first, so a
// heading clicked all the way round is back to how the sheet draws it.
// Kept on the server per season (migration 0054), so the team sees the
// same marks; the list must match im_sheet.HEADER_COLORS there.
export const HEAD_COLORS = ['green', 'yellow', 'grey', 'red', 'blue', 'pink', 'black'];
const HEAD_NAMES = {
  green: 'Green', yellow: 'Yellow', grey: 'Grey', red: 'Red',
  blue: 'Blue', pink: 'Pink', black: 'Black',
};
export const nextColor = (color) => (
  HEAD_COLORS[(HEAD_COLORS.indexOf(color || 'green') + 1) % HEAD_COLORS.length]);

// Which columns are drawn, remembered. null is "all of them", and is what
// is stored for it — so a column added to the sheet later shows up for
// somebody who has never narrowed it (the same rule as Browse's picker).
const COLS_KEY = 'im-master:imsheet-cols';
const readCols = () => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(COLS_KEY) || 'null');
    return Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
};
const writeCols = (keys) => {
  try {
    if (keys === null) window.localStorage.removeItem(COLS_KEY);
    else window.localStorage.setItem(COLS_KEY, JSON.stringify(keys));
  } catch { /* a choice that cannot be remembered still works for this tab */ }
};

/**
 * The funnel in one heading: ColumnFilter, handed its column's values only
 * once somebody reaches for it.
 *
 * What a column has to offer is every row asked what it says there, and
 * the sheet has a hundred columns: worked out for all of them it is a
 * quarter of a second when the season loads and a tenth on every letter
 * typed into the search. Nobody is looking at a hundred lists. So a funnel
 * is `armed` by the press (or the focus) that is about to open it — which
 * lands before the click does — and from then on keeps its own list up to
 * date, which is 3ms.
 */
function Funnel({ column, rows, picks, textOf, setPicks, sort, setSort }) {
  const [armed, setArmed] = useState(false);
  const values = useMemo(
    () => (armed ? optionsFor(rows, [column], picks, textOf)[column.key] : []),
    [armed, rows, column, picks, textOf]);
  const arm = () => setArmed(true);
  return (
    <span className="ims-funnel" onPointerDownCapture={arm} onFocusCapture={arm}>
      <ColumnFilter
        label={column.label}
        values={values}
        selected={Array.isArray(picks[column.key]) ? picks[column.key] : null}
        onChange={(kept) => setPicks((was) => {
          const next = { ...was };
          // Absent, not an empty list: "no filter" has one spelling.
          if (kept === null) delete next[column.key]; else next[column.key] = kept;
          return next;
        })}
        sort={sort?.key === column.key ? sort.dir : null}
        onSort={(dir) => setSort(dir ? { key: column.key, dir } : null)} />
    </span>
  );
}

/**
 * The box a cell becomes while it is typed into.
 *
 * Asked for on 14 Dec 2026: "in IM SHEET, i expect they can input data
 * from here but only by the Super admin role that is able to do that."
 *
 * It opens with the value as it would be typed (63.5, not "$63.50") and
 * selected, so typing replaces it and an arrow key edits it. Enter saves.
 * Tab saves and opens the next cell along the row that can be typed into,
 * Shift+Tab the one before — which is how a row gets filled in without the
 * mouse. Escape puts the cell back as it was. Clicking away saves, the way
 * a spreadsheet does: the typing is not thrown away by a stray click.
 *
 * A box that is closed saying what it opened with saves nothing.
 *
 * A value the server refuses leaves the box open, outlined in red, with
 * the reason said — "write the figure with a point", "not a duty category
 * of this season". Closing it there would lose what was typed and leave
 * the cell looking as if it had been accepted.
 */
function CellEditor({ column, row, stylesRef, onSave, onClose, onRefused }) {
  const e = column.edit;
  const [first] = useState(() => draftOf(column, row));
  const [draft, setDraft] = useState(first);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const box = useRef(null);
  // Said once. Enter saves and the box goes read-only, which some browsers
  // answer with a blur — and a blur saves too.
  const settled = useRef(false);
  const listId = useId();
  // What the season already says here, read once as the box opens.
  const [offers] = useState(() => suggestionsFor(column, stylesRef.current));

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // Into view, and clear of the frozen columns: Tab can open a cell that
    // is off to the right, or one that has scrolled under the name.
    const td = el.closest('td');
    const pane = el.closest('.ims-wrap');
    if (td && pane) {
      const left = td.offsetLeft - FROZEN_W;
      const right = td.offsetLeft + td.offsetWidth;
      if (left < pane.scrollLeft) pane.scrollLeft = Math.max(0, left);
      else if (right > pane.scrollLeft + pane.clientWidth) pane.scrollLeft = right - pane.clientWidth;
    }
    el.focus({ preventScroll: true });
    if (el.select) el.select();
  }, []);

  const finish = async (said, move = 0) => {
    if (settled.current) return;
    if (said === first) { settled.current = true; onClose(row, column, move); return; }
    settled.current = true;
    setBusy(true); setBad('');
    try {
      await onSave(row, column, said);
      onClose(row, column, move);
    } catch (err) {
      const why = err?.message || 'That did not save.';
      settled.current = false;
      setBusy(false); setBad(why);
      onRefused(why);
      requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
    }
  };

  const onKeyDown = (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); finish(draft); }
    else if (ev.key === 'Tab') { ev.preventDefault(); finish(draft, ev.shiftKey ? -1 : 1); }
    else if (ev.key === 'Escape') {
      ev.preventDefault();
      settled.current = true;
      onClose(row, column, 0);
    }
  };

  const shared = {
    ref: box,
    className: `ims-cell${bad ? ' is-bad' : ''}${busy ? ' is-busy' : ''}`,
    'aria-label': `${column.label}${column.edit.says ? `, ${column.edit.says}` : ''} — ${reachOf(column)}`,
    'aria-invalid': bad ? true : undefined,
    title: bad || undefined,
    onKeyDown,
  };

  if (e.kind === 'choice' || e.kind === 'flag') {
    // One of a few answers: picked, and saved as it is picked.
    const choices = e.kind === 'flag' ? ['X'] : e.choices;
    return (
      <select {...shared} value={draft} disabled={busy}
        onChange={(ev) => { setDraft(ev.target.value); finish(ev.target.value); }}
        onBlur={() => finish(draft)}>
        <option value="">{e.kind === 'flag' ? '(not ticked)' : '(blank)'}</option>
        {/* A value from before the list was closed stays choosable, so
            opening the box does not quietly change it. */}
        {first && !choices.includes(first) && <option value={first}>{first}</option>}
        {choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    );
  }
  const figure = e.kind === 'num' || e.kind === 'int';
  return (
    <>
      <input {...shared} type="text" value={draft} readOnly={busy}
        inputMode={figure ? 'decimal' : undefined} autoComplete="off" spellCheck={false}
        list={offers.length > 0 ? listId : undefined}
        onChange={(ev) => { setDraft(ev.target.value); if (bad) setBad(''); }}
        onBlur={() => finish(draft)} />
      {offers.length > 0 && (
        <datalist id={listId}>
          {offers.map((o) => <option key={o} value={o} />)}
        </datalist>
      )}
    </>
  );
}

/**
 * One row of the sheet. Held (`memo`), because the sheet is drawn again on
 * every frame of a scroll and all but the two or three rows that have just
 * come into view are exactly as they were.
 *
 * `typing` is null on every row but the one with a box open in it — the
 * key of the column the box is in, and what the box needs — so opening a
 * cell draws that one row again and no other.
 */
const Row = memo(function Row({ r, m, drawn, textOf, mayEdit, typing, found }) {
  const name = textOf(r, FROZEN[0].key);
  const colour = textOf(r, FROZEN[1].key);
  return (
    <tr data-r={r.key}
      className={`${m.newStyle ? 'is-style ' : ''}${m.newSize ? 'is-size ' : ''}${m.shade ? 'is-shade ' : ''}${found ? 'is-found' : ''}`.trim() || undefined}>
      <td className="ims-frozen ims-desc" style={{ left: 0 }} data-k={FROZEN[0].key}>
        <Link to={`/edit/${r.style.id}`} title={`${name} — open this style`}>
          {isTemporary(FROZEN[0].key, r) ? <span className="is-temporary-name">{name}</span> : name}
        </Link>
        {m.newStyle && r.style.status === 'draft'
          && <span className="badge-draft">DRAFT</span>}
      </td>
      <td className="ims-frozen ims-edge" style={{ left: `${LEFT[1]}px` }}
        data-k={FROZEN[1].key} title={colour || undefined}>
        {colour}
      </td>
      {drawn.map((c) => {
        if (typing && typing.col === c.key) {
          return (
            <td key={c.key} data-k={c.key} className={`ims-typing${c.num ? ' num' : ''}`}>
              <CellEditor column={c} row={r} {...typing.box} />
            </td>
          );
        }
        const said = textOf(r, c.key);
        const can = mayEdit && canEditCell(c, r);
        // Only where a cell can be cut short: a figure always fits its
        // column, a sentence may not.
        const least = c.low ? c.low(r) : null;
        const long = c.note ? c.note(r) : !c.num && said.length > 18 ? said : '';
        return (
          <td key={c.key} data-k={c.key}
            className={`${c.num ? 'num' : ''}${can ? ' can-edit' : ''}${least ? ' is-low' : ''}`.trim() || undefined}
            title={least ? `${least[0]} is below the margin threshold, ${least[1]}` : can
              ? `${long ? `${long} — ` : ''}Double-click to type${c.edit.says ? ` ${c.edit.says}` : ''} · changes ${reachOf(c)}`
              : long || undefined}>
            {isTemporary(c.key, r)
              ? <span className="is-temporary-name">{said}</span> : said}
          </td>
        );
      })}
    </tr>
  );
});

function Sheet({ season, focusId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [find, setFind] = useState('');
  const [size, setSize] = useState('');
  const [picked, setPicked] = useState(readCols);
  // Columns nobody has filled in anywhere in the season are left out until
  // asked for. The workbook draws all of them, and most of a new season's
  // are empty — F26 has no yarn lines at all — so the sheet would open on
  // a screen of headings with nothing under them.
  const [showBare, setShowBare] = useState(false);
  // What the headings' funnels keep, and the one column the sheet is sorted
  // by. Asked for on 12 Dec 2026: "make the header filterable". The same
  // funnel and the same rules as Browse's sheet (ColumnFilter, attrs.js):
  // a column that is absent from `picks` has no filter, and `sort` null is
  // the workbook's own order.
  const [picks, setPicks] = useState({});
  const [sort, setSort] = useState(null);
  // Typing into the sheet: the superadmin account's, and nobody else's
  // (session.js, SHEET_WRITERS). `typing` is the one cell with a box open
  // in it — { row, col }, a row's key and a column's — or null. `touched`
  // is the columns typed into since the season was loaded: they stay drawn
  // even when emptied, or clearing the last value in a column would take
  // the column out from under the hand that is filling it in.
  const mayEdit = useMemo(() => canEditSheet(readSession()), []);
  const tablet = useView() === 'tablet';
  const rowH = tablet ? ROW_H_TABLET : ROW_H;
  const [typing, setTyping] = useState(null);
  const [touched, setTouched] = useState(() => new Set());
  const showToast = useToast();
  // Import (22 Dec 2026): the file being read, and the summary of what it
  // would change, shown until the person says yes or no.
  const pickFile = useRef(null);
  const [review, setReview] = useState(null);       // { name, plan }
  const [importing, setImporting] = useState(false);
  // Export's menu: Excel or CSV (22 Dec 2026, "make the export can be
  // selected to be in .xlsx format"). Shut by a click anywhere else or Esc.
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportMenu = useRef(null);
  useEffect(() => {
    if (!exportOpen) return undefined;
    const away = (e) => { if (!exportMenu.current?.contains(e.target)) setExportOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setExportOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [exportOpen]);
  // Heading colours: column key -> colour, green left out. Anybody signed
  // in but a guest may click one round (the server checks the same).
  const mayTint = useMemo(() => canWrite(readSession()), []);
  const [tints, setTintState] = useState({});
  // The same map, read by a click: quick clicks each start from the colour
  // the one before left, not from the last render's.
  const tintsNow = useRef({});
  const setTints = useCallback((next) => {
    tintsNow.current = next;
    setTintState(next);
  }, []);
  // The newest click on each heading. Three quick clicks send three saves,
  // and an older answer arriving last must not put an older colour back.
  // Never reset: a save still on its way from the season just left must
  // not match a click in the next one.
  const tintSeq = useRef({});
  // And the season on screen, so an answer for the one just left is dropped.
  const seasonNow = useRef(season);
  seasonNow.current = season;

  useEffect(() => {
    setData(null); setError('');
    // Another season has other values in every column; a filter carried
    // over would keep "SPRING TWO" in a season that has no such collection
    // and open it on an empty sheet.
    setPicks({}); setSort(null);
    setTyping(null); setTouched(new Set());
    setTints({});
    let live = true;
    api.imSheet(season)
      .then((d) => { if (live) { setData(d); setTints(d.header_colors || {}); } })
      .catch((e) => { if (live) setError(e.message || 'The sheet did not load.'); });
    return () => { live = false; };
  }, [season]);

  // A style's rows are made once and kept for as long as the style is the
  // same object. An edit replaces ONE style (mergeStyle), so the other two
  // thousand rows are the rows they were: nothing held against them — what
  // their cells say, their drawn <tr> — has to be worked out again.
  const rowsOf = useRef(new WeakMap());
  const all = useMemo(() => (data?.styles || []).flatMap((style) => {
    let mine = rowsOf.current.get(style);
    if (!mine) { mine = expandRows([style]); rowsOf.current.set(style, mine); }
    return mine;
  }), [data]);
  // On what the columns are made FROM, not on `data`: an edit changes the
  // styles and none of these three, and the columns — with every funnel
  // and every remembered cell hanging off them — stay as they are.
  const season0 = data?.season;
  const slots0 = data?.max_slot;
  const ops0 = data?.operations;
  const columns = useMemo(
    () => buildColumns({ season: season0, max_slot: slots0, operations: ops0 }),
    [season0, slots0, ops0]);
  const sizes = useMemo(() => sizesOf(data?.styles), [data]);
  // Bare across the SEASON, not across what the search left: a column must
  // not vanish because the three rows on screen happen to be empty in it.
  const bare = useMemo(() => bareColumns(columns, all), [columns, all]);

  const every = useMemo(() => [...FROZEN, ...columns], [columns]);
  const textOf = useMemo(() => reader(every), [every]);

  // The search and the size first, then the funnels, then the sort. Kept
  // apart because the funnels' own lists are counted over `searched`: what
  // a column has to offer is what the search and the size left in it.
  const searched = useMemo(() => filterRows(all, { find, size }), [all, find, size]);
  const rows = useMemo(
    () => sortRows(filterRows(searched, { picks, textOf }), sort, every, textOf),
    [searched, picks, sort, every, textOf]);
  const marks = useMemo(() => markRows(rows), [rows]);

  const drawn = useMemo(() => columns.filter((c) => (
    (picked === null || picked.includes(c.key))
    && (showBare || !bare.has(c.key) || touched.has(c.key))
  )), [columns, picked, showBare, bare, touched]);

  // The sections over the headings: each run of columns from one section
  // gets one cell across it, as the workbook's merged header cells do.
  const bands = useMemo(() => {
    const title = Object.fromEntries(IM_GROUPS);
    const out = [];
    drawn.forEach((c) => {
      const last = out[out.length - 1];
      if (last && last.group === c.group) last.span += 1;
      else out.push({ group: c.group, title: title[c.group] || c.group, span: 1 });
    });
    return out;
  }, [drawn]);

  /* ---- the window ---------------------------------------------------- */
  const wrap = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);
  const frame = useRef(0);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const measure = () => setViewH(el.clientHeight || 600);
    measure();
    // The pane is sized off the window (styles.css), so it changes height
    // when the window does and at no other time.
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [data]);

  // A search that leaves 12 rows must not leave the pane scrolled to where
  // row 1,900 used to be, looking at nothing.
  useEffect(() => {
    if (wrap.current) wrap.current.scrollTop = 0;
    setScrollTop(0);
  }, [find, size, season, picks, sort]);

  // "Show in IM Sheet" on the style page sends ?style=<id>: the pane opens
  // at that garment's first row, and its rows are marked for a moment so
  // the eye finds them. Once, when the season arrives — after that the
  // sheet is the reader's. The row is found by counting, not by looking
  // for it on the page: only the rows on screen are drawn. Below the
  // effect above, which would otherwise put the pane back to the top.
  const [found, setFound] = useState(null);
  const foundDone = useRef(false);
  useEffect(() => {
    if (!focusId || foundDone.current || !data || !wrap.current) return;
    foundDone.current = true;
    const at = rows.findIndex((r) => r.style.id === focusId);
    if (at < 0) return;
    wrap.current.scrollTop = at * rowH;
    setScrollTop(wrap.current.scrollTop);
    setFound(focusId);
  }, [focusId, data, rows]);
  useEffect(() => {
    if (!found) return undefined;
    const t = setTimeout(() => setFound(null), 2500);
    return () => clearTimeout(t);
  }, [found]);

  const onScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    // Once a frame, not once an event: a trackpad sends a scroll event far
    // more often than the screen is painted.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setScrollTop(top));
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const win = windowOf(rows.length, rowH, scrollTop, viewH);
  const shown = rows.slice(win.first, win.last);

  /* ---- typing into a cell --------------------------------------------- */
  // What the box's callbacks read. Refs, so the callbacks are the same
  // functions from one draw to the next and a held Row is not drawn again
  // for them.
  const drawnRef = useRef(drawn);
  drawnRef.current = drawn;
  const stylesRef = useRef(null);
  stylesRef.current = data?.styles || null;

  const saveCell = useCallback(async (row, column, said) => {
    const { style } = await api.setImSheetCell(cellTarget(column, row, said));
    setData((was) => (was ? mergeStyle(was, style) : was));
    setTouched((was) => (was.has(column.key) ? was : new Set(was).add(column.key)));
  }, []);
  const closeCell = useCallback((row, column, move) => {
    // Tab: the next cell along that can be typed into, on the same row.
    const next = move ? nextEditable(drawnRef.current, row, column.key, move) : null;
    setTyping(next ? { row: row.key, col: next } : null);
  }, []);
  const refused = useCallback((why) => showToast(why, 'error'), [showToast]);
  const box = useMemo(
    () => ({ stylesRef, onSave: saveCell, onClose: closeCell, onRefused: refused }),
    [saveCell, closeCell, refused]);

  // One listener on the body rather than one on each of 5,000 cells. A
  // double click, because a single one is how a cell is read and its text
  // selected: a sheet that opened a box under every click could not be
  // looked at without something being changed.
  // On glass one tap opens a cell: a double tap is a gesture the browser
  // may want for itself. A cell that cannot be typed in says why to a
  // double click; to a tap, which may only have been a touch on the way
  // to a scroll, it says nothing.
  const tapCell = (ev) => openCell(ev, true);
  const openCell = (ev, quiet = false) => {
    if (!mayEdit) return;
    const td = ev.target.closest('td[data-k]');
    if (!td || td.classList.contains('ims-typing')) return;
    const row = shown.find((r) => r.key === td.parentElement.dataset.r);
    const column = [...FROZEN, ...drawn].find((c) => c.key === td.dataset.k);
    if (!row || !column) return;
    // The name is a link to the style's page, and is how it is renamed.
    if (column.key === FROZEN[0].key) return;
    const why = whyLocked(column, row);
    if (why) { if (!quiet) showToast(why, 'error'); return; }
    // The double click selected a word of the cell; the box selects its own.
    window.getSelection()?.removeAllRanges();
    setTyping({ row: row.key, col: column.key });
  };

  // One click: the next colour at once, saved behind it. Should the save
  // fail, the heading goes back to what it was and the reason is said.
  const cycleTint = useCallback((key) => {
    const with_ = (map, color) => {
      const out = { ...map };
      if (color === 'green') delete out[key]; else out[key] = color;
      return out;
    };
    const was = tintsNow.current[key] || 'green';
    const to = nextColor(was);
    setTints(with_(tintsNow.current, to));
    const seq = (tintSeq.current[key] || 0) + 1;
    tintSeq.current[key] = seq;
    api.setImSheetHeaderColor(season, key, to)
      .then((d) => {
        // Only this heading's answer is taken: another heading clicked
        // meanwhile has its own save on the way.
        if (tintSeq.current[key] !== seq || seasonNow.current !== season) return;
        setTints(with_(tintsNow.current, (d.header_colors || {})[key] || 'green'));
      })
      .catch((e) => {
        if (tintSeq.current[key] !== seq || seasonNow.current !== season) return;
        setTints(with_(tintsNow.current, was));
        showToast(e.message || 'The colour was not saved.', 'error');
      });
  }, [season, showToast, setTints]);

  // The headings, with a funnel in each. Held, because the sheet is drawn
  // again on every frame of a scroll and a hundred funnels have nothing to
  // say about that: they change when a filter, the sort or the columns do.
  // What a funnel offers is counted over `searched` — what the search and
  // the size left — and narrowed by the other funnels (optionsFor).
  const head = useMemo(() => {
    // The heading's name is the button: the funnel beside it keeps its own
    // click, so filtering is never one stray click away from a colour.
    const label = (c) => {
      const now = tints[c.key] || 'green';
      if (!mayTint) return <span className="ims-label">{c.label}</span>;
      return (
        <button type="button" className="ims-label ims-tint-btn"
          onClick={() => cycleTint(c.key)}
          aria-label={`${c.label}: heading colour ${HEAD_NAMES[now]}. Click for ${HEAD_NAMES[nextColor(now)]}.`}
          title={`${c.label} — ${tablet ? 'tap' : 'click'} for the next colour`}>
          {c.label}
        </button>
      );
    };
    const tintOf = (c) => (tints[c.key] ? ` ims-tint-${tints[c.key]}` : '');
    const funnel = (c) => (
      <Funnel column={c} rows={searched} picks={picks} textOf={textOf}
        setPicks={setPicks} sort={sort} setSort={setSort} />
    );
    return (
      <thead>
        <tr className="ims-bands">
          <th colSpan={FROZEN.length} className="ims-frozen" style={{ left: 0 }}>
            {seasonName(season)}
          </th>
          {bands.map((b, i) => (
            <th key={`${b.group}-${i}`} colSpan={b.span} className={`ims-band ims-g-${b.group}`}>
              <span className="ims-band-title">{serverText(b.title)}</span>
            </th>
          ))}
        </tr>
        <tr className="ims-heads">
          {FROZEN.map((c, i) => (
            <th key={c.key} className={`ims-frozen${tintOf(c)}`} style={{ left: `${LEFT[i]}px` }}>
              <span className="colf-head">
                {label(c)}
                {funnel(c)}
              </span>
            </th>
          ))}
          {drawn.map((c) => (
            <th key={c.key}
              className={`${c.num ? 'num ' : ''}ims-g-${c.group}${bare.has(c.key) ? ' is-bare' : ''}${tintOf(c)}`}
              title={bare.has(c.key) ? `${c.label} — nothing entered this season` : c.label}>
              <span className="colf-head">
                {label(c)}
                {funnel(c)}
              </span>
            </th>
          ))}
        </tr>
      </thead>
    );
  }, [season, bands, drawn, bare, searched, picks, sort, textOf, tints, mayTint, cycleTint, tablet]);

  if (error) return <p className="costing-missing">{error}</p>;
  if (!data) return <p className="muted">Loading {seasonName(season)}…</p>;

  const styleCount = new Set(rows.map((r) => r.style.id)).size;
  const span = FROZEN.length + drawn.length;
  const width = [...FROZEN, ...drawn].reduce((sum, c) => sum + c.w, 0);

  // Said above the sheet as well as on each funnel: with a hundred columns
  // scrolling sideways, the one that is filtering is usually off screen —
  // and it may not be drawn at all, if its column has since been hidden.
  const held = Object.keys(picks);
  const heldNames = held.map((k) => every.find((c) => c.key === k)?.label || k);
  const sortName = sort && (every.find((c) => c.key === sort.key)?.label || sort.key);

  const exportAs = async (kind) => {
    setExportOpen(false);
    const cols = [...FROZEN, ...drawn];
    const when = new Date().toISOString().slice(0, 10);
    // What is on screen: these columns, the rows the search and the
    // funnels left, in the order they are sorted, with the text the cells
    // show — the same promise Browse's sheet makes (csv.js).
    // ROW ID last: which style, size and colour the row is, so Import can
    // find the row again whatever was done to the name or the order.
    const heads = [...cols.map((c) => c.label), ROW_ID];
    const body = rows.map((r) => [...cols.map((c) => c.cell(r)), rowIdOf(r)]);
    const name = `im-sheet-${season.toLowerCase()}-${when}`;
    if (kind === 'csv') { download(`${name}.csv`, csvOf(heads, body)); return; }
    // The workbook: figures as numbers, the heading and the two frozen
    // columns held still (xlsx.js). A season is a few seconds to build.
    setExporting(true);
    try {
      // No widths: each column is fitted to what is in it (xlsx.js).
      const blob = await xlsxOf(heads, body, {
        sheet: season,
        freeze: FROZEN.length,
        // The highlights as the sheet has them: the headings' colours, a
        // margin under its threshold, a temporary name. ROW ID has none.
        headPaint: cols.map((c) => HEAD_PAINT[tints[c.key]]),
        paint: (ri, i) => (cols[i] ? paintOf(cols[i], rows[ri]) : null),
      });
      download(`${name}.xlsx`, blob);
    } catch (e) {
      showToast(e.message || 'The workbook could not be made', 'error');
    } finally {
      setExporting(false);
    }
  };

  // Import (22 Dec 2026): the export, edited and sent back. Read first,
  // shown as a list of every cell it would change, stored only on yes.
  const readFile = async (file) => {
    if (!file) return;
    setImporting(true);
    try {
      const got = await api.readImSheetFile(file);
      const plan = planImport(got.rows, every, all);
      if (plan.error) showToast(plan.error, 'error');
      else setReview({ name: file.name, plan });
    } catch (e) {
      showToast(e.message || 'That file could not be read', 'error');
    } finally {
      setImporting(false);
      if (pickFile.current) pickFile.current.value = '';
    }
  };
  const applyImport = async () => {
    const cells = review.plan.changes.map((c) => c.cell);
    setImporting(true);
    try {
      const r = await api.setImSheetCells(season, cells);
      const d = await api.imSheet(season);
      if (seasonNow.current === season) setData(d);
      setReview(null);
      showToast(`Updated ${r.cells} cell${r.cells === 1 ? '' : 's'} on ${r.styles} style${r.styles === 1 ? '' : 's'}`);
    } catch (e) {
      showToast(e.message || 'Nothing was updated', 'error');
    } finally {
      setImporting(false);
    }
  };

  const hidden = columns.filter((c) => bare.has(c.key)).length;

  return (
    <>
      <div className="ims-toolbar">
        <input className="input ims-find" type="search" value={find}
          placeholder="Find a style or a colour"
          aria-label="Find a style, a colour or a style number"
          onChange={(e) => setFind(e.target.value)} />

        <div className="seg" role="group" aria-label="Size">
          <button type="button" className={`seg-btn${size === '' ? ' on' : ''}`}
            aria-pressed={size === ''} onClick={() => setSize('')}>All sizes</button>
          {sizes.map((z) => (
            <button key={z} type="button" className={`seg-btn${size === z ? ' on' : ''}`}
              aria-pressed={size === z} onClick={() => setSize(size === z ? '' : z)}>{z}</button>
          ))}
        </div>

        <ColumnPicker
          columns={columns}
          groups={IM_GROUPS}
          shown={picked}
          fixedLabel="Description and colour"
          onChange={(next) => { setPicked(next); writeCols(next); }} />

        {hidden > 0 && (
          <label className="ims-bare" title="Columns of the workbook that nothing in this season fills in yet">
            <input type="checkbox" checked={showBare}
              onChange={(e) => setShowBare(e.target.checked)} />
            Empty columns <span className="ims-n">{hidden}</span>
          </label>
        )}

        {mayEdit && (
          <span className="ims-hint"
            title="Enter saves · Tab saves and moves along the row · Esc puts it back">
            <Pencil size={13} aria-hidden="true" /> {tablet ? 'Tap' : 'Double-click'} a cell to type in it
          </span>
        )}

        {(held.length > 0 || sort) && (
          <button type="button" className="btn-chip ims-clear"
            title={[
              held.length > 0 && `Filtered on ${heldNames.join(', ')}`,
              sort && `Sorted by ${sortName}, ${sort.dir === 'asc' ? 'A to Z' : 'Z to A'}`,
            ].filter(Boolean).join(' · ')}
            onClick={() => { setPicks({}); setSort(null); }}>
            <X size={14} />
            {held.length > 0
              ? `Clear ${held.length} filter${held.length === 1 ? '' : 's'}${sort ? ' and sort' : ''}`
              : 'Clear sort'}
          </button>
        )}

        <p className="result-count ims-count">
          {styleCount.toLocaleString('en-US')} style{styleCount === 1 ? '' : 's'}
          {' · '}{rows.length.toLocaleString('en-US')} row{rows.length === 1 ? '' : 's'}
          {rows.length !== all.length && ` of ${all.length.toLocaleString('en-US')}`}
        </p>

        <div className="ims-export" ref={exportMenu}>
          <button type="button" className="btn-chip export"
            onClick={() => setExportOpen((o) => !o)}
            disabled={rows.length === 0 || exporting}
            aria-haspopup="menu" aria-expanded={exportOpen}
            title="The sheet as it stands — these columns, these rows — as Excel or CSV">
            <Download size={14} /> {exporting ? 'Exporting…' : 'Export'} <ChevronDown size={13} aria-hidden="true" />
          </button>
          {exportOpen && (
            <div className="ims-export-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => exportAs('xlsx')}>
                Excel <span>.xlsx</span>
              </button>
              <button type="button" role="menuitem" onClick={() => exportAs('csv')}>
                CSV <span>.csv</span>
              </button>
            </div>
          )}
        </div>

        {mayEdit && (
          <>
            <input ref={pickFile} type="file" hidden
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => readFile(e.target.files?.[0])} />
            <button type="button" className="btn-chip export ims-import-btn"
              onClick={() => pickFile.current?.click()} disabled={importing || !data}
              title="Send back an exported sheet (.csv or .xlsx). Every cell it would change is listed before anything is saved.">
              <Upload size={14} /> {importing && !review ? 'Reading…' : 'Import'}
            </button>
          </>
        )}
      </div>

      {review && (
        <ImportReview name={review.name} plan={review.plan} busy={importing}
          onCancel={() => !importing && setReview(null)} onConfirm={applyImport} />
      )}

      {all.length === 0 ? (
        <p className="muted ims-none">{seasonName(season)} has no styles yet.</p>
      ) : (
        <div className="ims-wrap" ref={wrap} onScroll={onScroll}>
          <table className="ims" style={{ width: `${width}px` }}>
            <colgroup>
              {[...FROZEN, ...drawn].map((c) => (
                <col key={c.key} style={{ width: `${c.w}px` }} />
              ))}
            </colgroup>
            {head}
            <tbody onDoubleClick={mayEdit ? (ev) => openCell(ev) : undefined}
              onClick={mayEdit && tablet ? tapCell : undefined}>
              {win.above > 0 && (
                <tr className="ims-gap" style={{ height: `${win.above}px` }}>
                  <td colSpan={span} />
                </tr>
              )}
              {rows.slice(win.first, win.last).map((r, i) => (
                <Row key={r.key} r={r} m={marks[win.first + i]} drawn={drawn} textOf={textOf}
                  mayEdit={mayEdit} found={found === r.style.id}
                  typing={typing && typing.row === r.key ? { col: typing.col, box } : null} />
              ))}
              {win.below > 0 && (
                <tr className="ims-gap" style={{ height: `${win.below}px` }}>
                  <td colSpan={span} />
                </tr>
              )}
            </tbody>
          </table>
          {/* Under the headings, not instead of them. The funnel that left
              nothing is in a heading; taking the headings away with the
              rows shut its panel in the middle of "clear these, tick one"
              and left no way back but the button above. */}
          {rows.length === 0
            && <p className="muted ims-none">Nothing in this season answers to that.</p>}
        </div>
      )}
    </>
  );
}

/* ---- the import's summary ---------------------------------------------- */
// Which rows one change reaches, said the way the cell's own box says it.
const whereOf = (c) => ({
  style: 'All sizes and colours',
  size: `${c.row.size?.size} · all colours`,
  colour: `${c.row.cw?.ws_tag_color || 'Colour'} · all sizes`,
}[c.column.edit.on]);

const SHOW_CHANGES = 400;

function ImportReview({ name, plan, busy, onCancel, onConfirm }) {
  const { changes, locked, problems, unmatched, fixed } = plan;
  const n = changes.length;
  const styles = new Set(changes.map((c) => c.row.style.id)).size;
  const lockedStyles = [...new Set(locked.map((c) => c.row.style.style_name))];
  const plural = (k, word) => `${k.toLocaleString('en-US')} ${word}${k === 1 ? '' : 's'}`;
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog ims-import" role="dialog" aria-modal="true" aria-label="Import summary">
        <h3>{n ? `Update ${plural(n, 'cell')} on ${plural(styles, 'style')}?` : 'Nothing to update'}</h3>
        <p className="ims-import-file">
          {name} · {plural(plan.read, 'row')} read.
          {n ? ' Nothing is saved until you press Update.' : ' Every cell the file can change already says what the file says.'}
        </p>

        {n > 0 && (
          <div className="ims-import-list">
            <table>
              <thead>
                <tr><th>Style</th><th>Where</th><th>Column</th><th>Now</th><th>New</th></tr>
              </thead>
              <tbody>
                {changes.slice(0, SHOW_CHANGES).map((c) => (
                  <tr key={c.target}>
                    <td>{c.row.style.style_name}</td>
                    <td className="ims-import-where">{whereOf(c)}</td>
                    <td>{c.column.label}</td>
                    <td className="ims-import-now">{c.now || <em>blank</em>}</td>
                    <td className="ims-import-new">{c.next || <em>blank</em>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {n > SHOW_CHANGES && (
              <p className="muted">…and {plural(n - SHOW_CHANGES, 'more change')}, all of which will be saved.</p>
            )}
          </div>
        )}

        {lockedStyles.length > 0 && (
          <p className="ims-import-note">
            <Lock size={13} aria-hidden="true" /> {plural(locked.length, 'change')} left alone,
            because {lockedStyles.length === 1 ? 'this style is' : 'these styles are'} locked:
            {' '}{lockedStyles.slice(0, 8).join(', ')}{lockedStyles.length > 8 ? ` and ${lockedStyles.length - 8} more` : ''}.
            Unlock in the style editor to change {lockedStyles.length === 1 ? 'it' : 'them'}.
          </p>
        )}
        {problems.length > 0 && (
          <div className="ims-import-note is-bad">
            <strong>{plural(problems.length, 'cell')} will not be imported:</strong>
            <ul>
              {problems.slice(0, 12).map((p, i) => (
                <li key={i}>Row {p.line}, {p.name}: {p.text}</li>
              ))}
              {problems.length > 12 && <li>…and {problems.length - 12} more</li>}
            </ul>
          </div>
        )}
        {unmatched.length > 0 && (
          <p className="ims-import-note">
            {plural(unmatched.length, 'row')} of the file {unmatched.length === 1 ? 'is' : 'are'} not
            in this season and {unmatched.length === 1 ? 'was' : 'were'} skipped
            {' '}(row {unmatched.slice(0, 6).map((u) => u.line).join(', ')}{unmatched.length > 6 ? ', …' : ''}).
          </p>
        )}
        {fixed.length > 0 && (
          <p className="ims-import-note">
            Changed in the file but not typed in the sheet, so not imported:
            {' '}{fixed.slice(0, 10).join(', ')}{fixed.length > 10 ? ` and ${fixed.length - 10} more` : ''}.
          </p>
        )}

        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            {n ? 'Cancel' : 'Close'}
          </button>
          {n > 0 && (
            <button type="button" className="btn btn-save" onClick={onConfirm} disabled={busy} autoFocus>
              {busy ? 'Updating…' : `Update ${plural(n, 'cell')}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ImSheet() {
  // A link can name the season and the style (the style page's "Show in IM
  // Sheet"). The season is adopted before the first paint, as the Matrix
  // does with its own link, so the whole app is in the one the link meant.
  const [params] = useSearchParams();
  const linked = params.get('season');
  useLayoutEffect(() => {
    if (linked && linked !== readSeason()) writeSeason(linked);
  }, []); // eslint-disable-line
  const season = useSeason();
  const focusId = (!linked || linked === season) ? Number(params.get('style')) || null : null;
  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets">
            <span className="card-title tab on">IM</span>
          </div>
          {/* The front door's own button, asked for here on 14 Dec 2026:
              "let's add a button to add a new style. the same way as the
              button in the homepage." */}
          <AddStyleButton />
          <SeasonTag />
          <BandRight />
        </div>
      </header>
      <main className="page ims-page">
        {!season
          ? <p className="muted">Choose a season on the <Link to="/">main menu</Link>.</p>
          : <Sheet season={season} focusId={focusId} />}
      </main>
    </>
  );
}
