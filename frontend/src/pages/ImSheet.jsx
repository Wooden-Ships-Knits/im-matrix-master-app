import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, X } from 'lucide-react';
import { api } from '../api.js';
import { useSeason, seasonName } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';
import ColumnPicker from '../components/ColumnPicker.jsx';
import ColumnFilter from '../components/ColumnFilter.jsx';
import { csvOf, download } from '../csv.js';
import {
  FROZEN, IM_GROUPS, bareColumns, buildColumns, expandRows, filterRows,
  markRows, optionsFor, reader, sizesOf, sortRows, windowOf,
} from '../imsheet.js';

/**
 * The IM Sheet: the season chosen on the front door, laid out the way its
 * IM MASTER workbook is. Read only.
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

// Where each frozen column is held. The second sits where the first ends.
const LEFT = FROZEN.map((_, i) => FROZEN.slice(0, i).reduce((sum, c) => sum + c.w, 0));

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
 * One row of the sheet. Held (`memo`), because the sheet is drawn again on
 * every frame of a scroll and all but the two or three rows that have just
 * come into view are exactly as they were.
 */
const Row = memo(function Row({ r, m, drawn, textOf }) {
  const name = textOf(r, FROZEN[0].key);
  const colour = textOf(r, FROZEN[1].key);
  return (
    <tr className={`${m.newStyle ? 'is-style ' : ''}${m.newSize ? 'is-size ' : ''}${m.shade ? 'is-shade' : ''}`.trim() || undefined}>
      <td className="ims-frozen ims-desc" style={{ left: 0 }}>
        <Link to={`/edit/${r.style.id}`} title={`${name} — open this style`}>{name}</Link>
        {m.newStyle && r.style.status === 'draft'
          && <span className="badge-draft">DRAFT</span>}
      </td>
      <td className="ims-frozen ims-edge" style={{ left: `${LEFT[1]}px` }}
        title={colour || undefined}>
        {colour}
      </td>
      {drawn.map((c) => {
        const said = textOf(r, c.key);
        return (
          <td key={c.key} className={c.num ? 'num' : undefined}
            // Only where a cell can be cut short: a figure always fits
            // its column, a sentence may not.
            title={!c.num && said.length > 18 ? said : undefined}>
            {said}
          </td>
        );
      })}
    </tr>
  );
});

function Sheet({ season }) {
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

  useEffect(() => {
    setData(null); setError('');
    // Another season has other values in every column; a filter carried
    // over would keep "SPRING TWO" in a season that has no such collection
    // and open it on an empty sheet.
    setPicks({}); setSort(null);
    let live = true;
    api.imSheet(season)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message || 'The sheet did not load.'); });
    return () => { live = false; };
  }, [season]);

  const all = useMemo(() => expandRows(data?.styles), [data]);
  const columns = useMemo(() => buildColumns(data), [data]);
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
    (picked === null || picked.includes(c.key)) && (showBare || !bare.has(c.key))
  )), [columns, picked, showBare, bare]);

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

  const onScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    // Once a frame, not once an event: a trackpad sends a scroll event far
    // more often than the screen is painted.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setScrollTop(top));
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const win = windowOf(rows.length, ROW_H, scrollTop, viewH);

  // The headings, with a funnel in each. Held, because the sheet is drawn
  // again on every frame of a scroll and a hundred funnels have nothing to
  // say about that: they change when a filter, the sort or the columns do.
  // What a funnel offers is counted over `searched` — what the search and
  // the size left — and narrowed by the other funnels (optionsFor).
  const head = useMemo(() => {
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
              <span className="ims-band-title">{b.title}</span>
            </th>
          ))}
        </tr>
        <tr className="ims-heads">
          {FROZEN.map((c, i) => (
            <th key={c.key} className="ims-frozen" style={{ left: `${LEFT[i]}px` }}>
              <span className="colf-head">
                <span className="ims-label">{c.label}</span>
                {funnel(c)}
              </span>
            </th>
          ))}
          {drawn.map((c) => (
            <th key={c.key}
              className={`${c.num ? 'num ' : ''}ims-g-${c.group}${bare.has(c.key) ? ' is-bare' : ''}`}
              title={bare.has(c.key) ? `${c.label} — nothing entered this season` : c.label}>
              <span className="colf-head">
                <span className="ims-label">{c.label}</span>
                {funnel(c)}
              </span>
            </th>
          ))}
        </tr>
      </thead>
    );
  }, [season, bands, drawn, bare, searched, picks, sort, textOf]);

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

  const exportCsv = () => {
    const cols = [...FROZEN, ...drawn];
    const when = new Date().toISOString().slice(0, 10);
    // What is on screen: these columns, the rows the search and the
    // funnels left, in the order they are sorted, with the text the cells
    // show — the same promise Browse's sheet makes (csv.js).
    download(`im-sheet-${season.toLowerCase()}-${when}.csv`,
      csvOf(cols.map((c) => c.label), rows.map((r) => cols.map((c) => c.cell(r)))));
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

        <button type="button" className="btn-chip export" onClick={exportCsv}
          disabled={rows.length === 0}
          title="The sheet as it stands — these columns, these rows">
          <Download size={14} /> Export
        </button>
      </div>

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
            <tbody>
              {win.above > 0 && (
                <tr className="ims-gap" style={{ height: `${win.above}px` }}>
                  <td colSpan={span} />
                </tr>
              )}
              {rows.slice(win.first, win.last).map((r, i) => (
                <Row key={r.key} r={r} m={marks[win.first + i]} drawn={drawn} textOf={textOf} />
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

export default function ImSheet() {
  const season = useSeason();
  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets">
            <span className="card-title tab on">IM Sheet</span>
          </div>
          <SeasonTag />
          <BandRight />
        </div>
      </header>
      <main className="page ims-page">
        {!season
          ? <p className="muted">Choose a season on the <Link to="/">main menu</Link>.</p>
          : <Sheet season={season} />}
      </main>
    </>
  );
}
