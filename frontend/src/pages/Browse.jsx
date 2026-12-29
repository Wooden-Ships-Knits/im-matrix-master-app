import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useNavigationType } from 'react-router-dom';
import { CirclePlus, Play, Pencil, Shirt, Trash2, Download, ClipboardList, ListChecks, Palette, SwatchBook } from 'lucide-react';
import { api } from '../api.js';
import { inEnglish } from '../i18n/index.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';
import { useSeason, writeSeason, readSeason, applySeasonTheme } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import { canEditPanel, readSession } from '../session.js';
import { skuOf } from '../sku.js';
import BandRight from '../components/BandRight.jsx';
import ColumnPicker from '../components/ColumnPicker.jsx';
// The funnel the Matrix grid has had since the bands went on: sort, search,
// tick what to keep. Same component, same null-means-all, so the two tables
// are narrowed the same way by the same hands.
import ColumnFilter from '../components/ColumnFilter.jsx';
import { compare, passesFilters, valuesFor } from '../attrs.js';
import { csvOf, download } from '../csv.js';

const fmt$ = (v) => (v == null ? '—' : `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
const fmtKg = (v) => (v == null ? '—' : Number(v).toFixed(3));
const fmtNum = (v) => (v == null ? '—' : String(v));
const dash = (v) => (v === '' || v == null ? '—' : v);

/**
 * A figure that belongs to a size, read off a row that is a colour.
 *
 * The sheet is one row per colour, so weight and everything costing hangs
 * off it arrive folded across the style's sizes. Equal ends print as one
 * number; different ends print as a range, because that is what is true —
 * an X/S and an X/L of the same garment do not weigh the same. Every style
 * has exactly one size row today, so every one of these prints a single
 * figure until the size tables are filled in.
 */
const span = (lo, hi, f) => {
  if (lo == null && hi == null) return '—';
  return Number(lo) === Number(hi) ? f(lo) : `${f(lo)} – ${f(hi)}`;
};

/**
 * The sheet's columns, in the order the IM reads them.
 *
 * One list, read by the heading row and the body both, so a column cannot
 * be added to one and missed in the other — which is the whole failure mode
 * of a wide table written out twice.
 */
// The sections are the picker's, and they are the workbook's own order:
// what the row IS, where it is made, what it is made of, what it sells for,
// what it costs to land, and how it ships.
export const SHEET_GROUPS = [
  ['what it is', 'What it is'],
  ['made', 'Where it is made'],
  ['garment', 'The garment'],
  ['money', 'What it sells for'],
  ['landed', 'What it costs to land'],
  ['ship', 'How it ships'],
];

const SHEET_COLS = [
  { key: 'colorway', group: 'what it is', label: 'Colorway', cell: (r) => dash(r.colorway) },
  { key: 'season', group: 'what it is', label: 'Season', cell: (r) => dash(r.season) },
  { key: 'sku', group: 'what it is', label: 'SKU', cell: (r) => dash(r.sku) },
  { key: 'collection', group: 'what it is', label: 'Collection', cell: (r) => dash(r.collection) },
  { key: 'whs', group: 'made', label: 'Warehouse', cell: (r) => dash(r.whs_channel) },
  { key: 'fin', group: 'made', label: 'Finishing', cell: (r) => dash(r.finishing_location) },
  { key: 'content', group: 'garment', label: 'Content', cell: (r) => dash(r.content) },
  { key: 'gauge', group: 'garment', label: 'Gauge', cell: (r) => dash(r.gauge_code) },
  { key: 'num', group: 'garment', label: 'Style #', cell: (r) => dash(r.style_number) },
  { key: 'sizes', group: 'garment', label: 'Sizes', cell: (r) => dash(r.sizes) },
  { key: 'wt', group: 'garment', label: 'WT KG', num: true, cell: (r) => span(r.wt_lo, r.wt_hi, fmtKg) },
  { key: 'pcs', group: 'garment', label: 'PCS / box', num: true, cell: (r) => span(r.pcs_lo, r.pcs_hi, fmtNum) },
  { key: 'whls', group: 'money', label: 'WHLS', num: true, cell: (r) => fmt$(r.whls_line_price_usd) },
  { key: 'retail', group: 'money', label: 'Retail', num: true, cell: (r) => fmt$(r.whls_retail_price_usd) },
  { key: 'sale', group: 'money', label: 'Sale', num: true, cell: (r) => fmt$(r.final_sale_price_usd) },
  { key: 'sample', group: 'money', label: 'Sample', num: true, cell: (r) => fmt$(r.final_sample_price_usd) },
  { key: 'cost', group: 'landed', label: 'Total cost', num: true, cell: (r) => span(r.cost_lo, r.cost_hi, fmt$) },
  { key: 'duty', group: 'landed', label: 'Duty to USA', num: true, cell: (r) => span(r.duty_lo, r.duty_hi, fmt$) },
  { key: 'dhl', group: 'landed', label: 'DHL vol.', num: true, cell: (r) => span(r.dhl_lo, r.dhl_hi, fmt$) },
  { key: 'landed', group: 'landed', label: 'Landed', num: true, cell: (r) => span(r.landed_lo, r.landed_hi, fmt$) },
  { key: 'hs', group: 'ship', label: 'HS code', cell: (r) => dash(r.hs_code) },
  { key: 'dutycat', group: 'ship', label: 'Duty category', cell: (r) => dash(r.duty_category) },
  { key: 'ship', group: 'ship', label: 'Ship via', cell: (r) => dash(r.ship_via) },
  { key: 'packing', group: 'ship', label: 'Packing', cell: (r) => dash(r.packing_method) },
];

// Which columns the sheet draws, remembered. Stored only when it is
// narrowed: "all of them" has to go on meaning all of them, including a
// column added after somebody last touched this panel.
const COLS_KEY = 'im-master:browse-cols';
const readCols = () => {
  try {
    const raw = window.localStorage.getItem(COLS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
};
const writeCols = (keys) => {
  try {
    if (keys === null) window.localStorage.removeItem(COLS_KEY);
    else window.localStorage.setItem(COLS_KEY, JSON.stringify(keys));
  } catch { /* a choice that cannot be remembered still works for this tab */ }
};

// Which view Browse opens in, remembered. Somebody who works in the sheet
// works in the sheet, and being put back in the cards on every visit is a
// click they did not ask for. Per browser, like the season.
const SHEET_KEY = 'im-master:browse-sheet';
const readSheetView = () => {
  try { return window.localStorage.getItem(SHEET_KEY) === '1'; } catch { return false; }
};

// Where the list was when a style was opened from it, so that Back lands on
// that style again and not at the top of 224 of them. In memory and used
// once: it is the way back from one visit, not a setting.
// Read as the page is made and forgotten in the effect: React's strict mode
// runs an effect twice, and the second run would find it already gone.
let leftAt = null;

/**
 * The style list.
 *
 * `readOnly` is what a guest sees: the same search and the same details, with
 * nothing that changes anything. The API refuses a guest's writes anyway —
 * this is so the screen does not offer a button that would only fail.
 */
export default function Browse({ readOnly = false }) {
  const navigate = useNavigate();
  const showToast = useToast();
  // Whether a style exists at all is the operator's (session.js). The data
  // entry and checking accounts had a bin on every row, which asked "are
  // you sure?" and then was refused by the server.
  const mayDelete = !readOnly && canEditPanel(readSession());
  const cameBack = useNavigationType() === 'POP';
  const [was] = useState(() => (cameBack ? leftAt : null));
  const returnTo = useRef(null);

  // Where the season filter starts: the one chosen on the front door.
  // Browse used to open on every season at once, which is right for
  // "find me that style from two years ago" and wrong for the other
  // ninety-nine times, when the style is in the season being worked on.
  // Read once, on the way in — this is a starting point, not a lock, and
  // a page whose filter moved under you mid-search would be worse.
  const season = useSeason();

  const [meta, setMeta] = useState(null);
  const [filters, setFilters] = useState(
    { season, q: '', collection: '', color: '', size: '' });
  // What is in the box, which is not yet what was searched for. The filters
  // are in the band now and there is no Search button, so a keystroke is
  // what starts a search — after a pause, or on Enter.
  const [typed, setTyped] = useState('');
  const [results, setResults] = useState(null);
  // the filters that produced what is on screen, which is what exports
  const [applied, setApplied] = useState(
    { season, q: '', collection: '', color: '', size: '' });
  const [openId, setOpenId] = useState(null);
  const [details, setDetails] = useState({});   // id -> full style
  const [toDelete, setToDelete] = useState(null);
  // Sheet view: the same styles, one row per colour, every column of the IM.
  const [sheet, setSheet] = useState(readSheetView);
  const [rows, setRows] = useState(null);
  // null is every column. See readCols.
  // { [column key]: string[] } — the values kept. A key that is absent is
  // a column with no filter, which is not the same as one keeping every
  // value it can see today: a style added tomorrow has to appear without
  // anybody clearing anything.
  const [sheetFilters, setSheetFilters] = useState({});
  const [sheetSort, setSheetSort] = useState(null);
  const [cols, setCols] = useState(readCols);

  // All seasons means no season, and the app says so in colour.
  //
  // A list of every season on screen while the app wears one season's
  // palette is the page contradicting itself. So while the filter is on
  // All seasons, the colours drop back to the neutral ones the front
  // door wears before a season is picked.
  //
  // The chosen season itself is NOT cleared — leaving Browse puts its
  // colours straight back, and the Matrix opens where it always did.
  // This is the one screen that is allowed to be outside a season, so it
  // is the only one that may say so, and only while it is on screen.
  useEffect(() => {
    applySeasonTheme(filters.season ? readSeason() : '', true);
    return () => applySeasonTheme(readSeason(), true);
  }, [filters.season]);

  // The filters as they stand right now, for the timer below: a search
  // fired 350ms after a keystroke must carry the season that was picked
  // 100ms ago, not the one that was there when the key went down.
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Typing searches on its own, once the typing stops. Short enough that
  // it feels like the list is following you, long enough that a style name
  // is not eleven searches.
  useEffect(() => {
    const t = setTimeout(() => {
      if (typed === filtersRef.current.q) return;
      const next = { ...filtersRef.current, q: typed };
      setFilters(next);
      search(next);
    }, 350);
    return () => clearTimeout(t);
  }, [typed]); // eslint-disable-line

  useEffect(() => { api.meta().then(setMeta).catch(() => {}); }, []);

  // The sheet is fetched, not folded out of the list: the list carries a
  // name and a count per style, and the sheet is 24 columns per colour.
  // Asked for only when it is on screen, and again whenever the filters
  // that produced the list change, so the two views never disagree about
  // what was searched for.
  useEffect(() => {
    if (!sheet) return undefined;
    let live = true;
    setRows(null);
    api.styleRows(applied)
      .then((r) => { if (live) setRows(r); })
      .catch((err) => {
        if (!live) return;
        showToast(err.message, 'error');
        setRows([]);
      });
    return () => { live = false; };
  }, [sheet, applied]); // eslint-disable-line
  useEffect(() => {
    leftAt = null;
    // Only on the way BACK, and only while the app is still in that season.
    if (was && (!was.filters.season || was.filters.season === season)) {
      returnTo.current = was.id;
      setFilters(was.filters);
      setTyped(was.filters.q);
      search(was.filters);
      return;
    }
    search();   // the season chosen on the front door
  }, []); // eslint-disable-line

  useLayoutEffect(() => {
    if (!results || !returnTo.current) return;
    const row = document.getElementById(`style-${returnTo.current}`);
    returnTo.current = null;
    row?.scrollIntoView({ block: 'center' });
    row?.querySelector('.acc-head')?.focus({ preventScroll: true });
  }, [results]);

  const openStyle = (id) => {
    leftAt = { id, filters: applied };
    navigate(`/edit/${id}`);
  };

  async function search(f = filters) {
    setResults(null);
    try {
      setResults(await api.listStyles(f));
      setApplied(f);
      setOpenId(null);
    } catch (err) {
      showToast(err.message, 'error');
      setResults([]);
    }
  }

  async function toggle(id) {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    if (!details[id]) {
      try {
        const full = await api.getStyle(id);
        setDetails((d) => ({ ...d, [id]: full }));
      } catch (err) { showToast(err.message, 'error'); }
    }
  }

  async function confirmDelete() {
    const s = toDelete;
    setToDelete(null);
    try {
      await api.deleteStyle(s.id);
      setResults((r) => r.filter((x) => x.id !== s.id));
      showToast(`“${s.name}” deleted`);
    } catch (err) { showToast(err.message, 'error'); }
  }

  /**
   * The columns with nothing in any of them, for what was found.
   *
   * Not hidden. They are the workbook's columns and an empty one is a real
   * answer — nobody has entered it — so the heading says so and the column
   * stays where the eye expects it. Today 13 of the 24 are in here on every
   * season: the prices and everything costing derives from them are not in
   * the database yet (usage.md §9).
   */
  // What the sheet actually draws, in the sheet's own order.
  // Every column the sheet can be narrowed by, the style included: it is
  // the one column that is always drawn, and "show me these four garments"
  // is a question the sheet gets asked.
  const filterCols = useMemo(
    () => [{ key: 'style', label: 'Style' },
      ...SHEET_COLS.map((c) => ({ key: c.key, label: c.label }))],
    []);

  const drawnCols = useMemo(
    () => (cols === null ? SHEET_COLS : SHEET_COLS.filter((c) => cols.includes(c.key))),
    [cols]);

  /**
   * What a sheet cell SAYS, which is what the funnel has to offer.
   *
   * Not the column underneath it: WT KG is two numbers folded into "0,244 –
   * 0,310" and the prices are formatted, so a filter built on the stored
   * value would list values that appear nowhere on the screen being
   * filtered. The dash is read as blank, because that is what it means —
   * and "(Blank)" is a real choice here, the same as on the grid: which
   * colours still have no warehouse is the question this sheet gets asked.
   */
  const sheetText = useCallback((r, key) => {
    if (key === 'style') return r.style || '';
    const col = SHEET_COLS.find((c) => c.key === key);
    if (!col) return '';
    const shown = col.cell(r);
    return shown === '—' ? '' : String(shown ?? '');
  }, []);

  // Filtered, then sorted. One column at a time, like the spreadsheet.
  const sheetRows = useMemo(() => {
    const kept = (rows || []).filter(
      (r) => passesFilters(r, sheetFilters, null, sheetText));
    if (!sheetSort) return kept;
    return [...kept].sort((x, y) => compare(
      sheetText(x, sheetSort.key), sheetText(y, sheetSort.key), sheetSort.dir));
  }, [rows, sheetFilters, sheetSort, sheetText]);

  // What each column still has to offer, counted over the rows the OTHER
  // columns allow — narrowing one narrows the next, as a spreadsheet does.
  const sheetOptions = useMemo(
    () => (sheet && rows ? valuesFor(rows, filterCols, sheetFilters, sheetText) : {}),
    [sheet, rows, filterCols, sheetFilters, sheetText]);

  const setSheetFilter = (key, kept) => setSheetFilters((was) => {
    const next = { ...was };
    // Absent, not an empty list: "no filter" has one spelling, so the
    // funnel and the row count cannot disagree about whether there is one.
    if (kept === null) delete next[key]; else next[key] = kept;
    return next;
  });

  const headFunnel = (key, label) => (
    <ColumnFilter
      label={label}
      values={sheetOptions[key] || []}
      selected={Array.isArray(sheetFilters[key]) ? sheetFilters[key] : null}
      onChange={(kept) => setSheetFilter(key, kept)}
      sort={sheetSort?.key === key ? sheetSort.dir : null}
      onSort={(dir) => setSheetSort(dir ? { key, dir } : null)} />
  );

  /**
   * The sheet as a file: the columns left on screen, the rows the funnels
   * left in them, in the order they were sorted, with the text that is
   * drawn in them.
   *
   * The card list still downloads the server's CSV, which is a different
   * question — one row per style, size and colourway, every column there
   * is. This one answers "give me what I am looking at", which is what a
   * filtered sheet is for.
   */
  // In English whatever the screen says: the file goes to people and Excel.
  const exportSheet = () => inEnglish(() => {
    const cols = [{ key: 'style', label: 'Style' },
      ...drawnCols.map((c) => ({ key: c.key, label: c.label }))];
    const text = csvOf(
      cols.map((c) => c.label),
      sheetRows.map((r) => cols.map((c) => sheetText(r, c.key))));
    const when = new Date().toISOString().slice(0, 10);
    download(`im-${(applied.season || 'all').toLowerCase()}-sheet-${when}.csv`, text);
  });

  const bareCols = useMemo(() => {
    const out = new Set(SHEET_COLS.map((c) => c.key));
    for (const r of (rows || [])) {
      for (const c of SHEET_COLS) {
        if (out.has(c.key) && c.cell(r) !== '—') out.delete(c.key);
      }
      if (out.size === 0) break;
    }
    return out;
  }, [rows]);

  // A collection belongs to a season (collections.season_id), so the list
  // is the season's own. With no season picked there is no one list, so it
  // offers every name there has ever been — which is what matches, since
  // the filter is on the name.
  const collections = filters.season
    ? (meta?.collections_by_season?.[filters.season] || [])
    : (meta?.collections || []);


  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          {/* Hidden — 30 Nov 2026, the same way the Matrix and Sales
              Historical hid them. The front door is how you get from one
              board to another now, and the wordmark is the way back to
              it; these five put the whole app in the band of a screen
              that is one click in. The routes all still work; uncomment
              to put them back.
          {!readOnly && (<>
              <Link to="/checklist" className="band-link"><ListChecks size={18} /> Tracking Admin</Link>
            <Link to="/report" className="band-link"><ClipboardList size={18} /> Historical</Link>
            <Link to="/colors" className="band-link"><SwatchBook size={18} /> Color Table</Link>
            <Link to="/design" className="band-link"><Palette size={18} /> Color Sequence</Link>
          </>)} */}
          {/* The view switch. In the band rather than over the list,
              because it changes the whole screen under it — and a guest
              gets it too: it changes how the same styles are drawn, not
              what may be done to them. */}
          <label className="band-switch" title="Every column, one row per colour">
            <input type="checkbox" checked={sheet}
              onChange={(e) => {
                setSheet(e.target.checked);
                try {
                  window.localStorage.setItem(SHEET_KEY, e.target.checked ? '1' : '0');
                } catch { /* a view that cannot be remembered still works */ }
              }} />
            <span className="band-switch-track"><span className="band-switch-knob" /></span>
            Sheet view
          </label>
          {/* The filters, in the band since 9 Dec. They were a Query card
              at the top of the page: a panel the width of the screen, and
              a Search button, to hold three controls above the thing they
              filter. Here they are beside the view they change, and the
              list under them is the whole page.

              No labels over them. "All seasons" and "All collections" are
              the words the boxes carry when they are not set, and the
              third is a search box with a placeholder — a label above each
              would be three more words saying what the box already says. */}
          <div className="band-filters">
            <select className="band-input" aria-label="Season"
              value={filters.season}
              onChange={(e) => {
                const code = e.target.value;
                // A season has its own collections, so one that belongs to
                // the season being left cannot stay in the box.
                const next = { ...filters, season: code, collection: '' };
                setFilters(next);
                search(next);
                // Picking a season here is picking THE season: the rest of
                // the app follows. "All seasons" is a wider search, not a
                // change of season, so it leaves the chosen one alone.
                if (code) writeSeason(code);
              }}>
              <option value="">All seasons</option>
              {meta?.seasons.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
            </select>

            <select className="band-input" aria-label="Collection"
              value={filters.collection}
              onChange={(e) => {
                const next = { ...filters, collection: e.target.value };
                setFilters(next);
                search(next);
              }}>
              <option value="">All collections</option>
              {collections.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            <input className="band-input band-find" type="search"
              aria-label="Style name" placeholder="Find a style"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                // Enter does not wait out the pause. Nothing else happens
                // on it — there is no form here to submit by accident.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const next = { ...filters, q: typed };
                setFilters(next);
                search(next);
              }} />
          </div>
          {readOnly && <span className="band-guest">Viewing as guest</span>}
          {/* Here as well as on the front door, because a guest never
              sees the front door: this is the whole app for them, and
              without it "Continue as guest" lasts twelve hours. */}
          <BandRight />
        </div>
      </header>

      <main className="page page-wide">
        {/* -------- Results -------- */}
        {results === null && <div className="spinner" aria-label="Loading" />}
        {results?.length === 0 && (
          <p className="result-count">No styles match — try clearing a filter, or add a new style.</p>
        )}
        {results?.length > 0 && (
          <div className="result-bar">
            <p className="result-count">
              {results.length} style{results.length === 1 ? '' : 's'} found
              {sheet && rows !== null
                && ` · ${sheetRows.length} row${sheetRows.length === 1 ? '' : 's'}`}
              {/* Both numbers while a funnel is on: a count that quietly
                  changed would read as rows having gone missing. */}
              {sheet && rows !== null && sheetRows.length !== rows.length
                && ` of ${rows.length}`}
            </p>
            {sheet && (
              <ColumnPicker
                columns={SHEET_COLS}
                groups={SHEET_GROUPS}
                shown={cols}
                fixedLabel="Style"
                onChange={(next) => {
                setCols(next);
                writeCols(next);
                // A filter on a column nobody can see is a filter nobody
                // can find, and the row count would be short for no reason
                // the screen gives. Hiding a column clears its funnel.
                if (next !== null) {
                  setSheetFilters((was) => Object.fromEntries(
                    Object.entries(was).filter(
                      ([k]) => k === 'style' || next.includes(k))));
                  setSheetSort((s) => (
                    s && s.key !== 'style' && !next.includes(s.key) ? null : s));
                }
              }} />
            )}
            {/* Two different questions under one word, and which one you
                are asking is which view you are in. On the cards it is the
                server's: every column, one row per style, size and
                colourway. On the sheet it is the sheet — because the
                funnels narrow by what the cells SAY, and a download that
                ignored them would hand somebody the whole season after
                they had cut it to four rows. */}
            {sheet ? (
              <button type="button" className="btn-chip export"
                onClick={exportSheet}
                title="The sheet as it stands — these columns, these rows">
                <Download size={16} /> Export CSV
              </button>
            ) : (
              <a className="btn-chip export"
                href={`/api/styles/export.csv?${new URLSearchParams(
                  Object.entries(applied).filter(([, v]) => v)).toString()}`}
                title="One row per style, size and colourway, matching these filters">
                <Download size={16} /> Export CSV
              </a>
            )}
          </div>
        )}

        {!sheet && results?.map((s) => (
          <section key={s.id} id={`style-${s.id}`} className="card acc is-list">
            {/* The row is two things side by side, the button that opens it
                and the buttons that act on it. They were one inside the
                other, which a keyboard cannot reach into. */}
            <div className="acc-line">
            <button type="button" className="acc-head" onClick={() => toggle(s.id)}
              aria-expanded={openId === s.id}>
              <Play size={16} fill="currentColor"
                className={`caret ${openId === s.id ? 'open' : ''}`} />
              {/* The garment. A name like FLAG CREW and FLAG V are told
                  apart by the picture long before they are by the words. */}
              <span className="acc-thumb" aria-hidden="true">
                {s.image_path
                  ? <img src={s.image_path} alt="" loading="lazy" decoding="async" />
                  : <Shirt size={18} strokeWidth={1.5} />}
              </span>
              {s.season && <span className="acc-season">{s.season}</span>}
              {/* Single click opens the colours, double click opens the
                  style — the pair the Matrix cards and the Salesforce list
                  already use, so the hand knows it before it is told. The
                  pencil is still there for the hand that does not.
                  A guest is sent nowhere: the editor is not theirs, which
                  is also why the pencil is not drawn for them. */}
              <span className="acc-name"
                title={readOnly ? undefined : `${s.name} — double-click to open it`}
                onDoubleClick={readOnly ? undefined : (ev) => {
                  ev.stopPropagation();
                  openStyle(s.id);
                }}>
                {s.name}
              </span>
              <span className="acc-count">({s.colorway_count} colorway{s.colorway_count === 1 ? '' : 's'})</span>
              {s.status === 'draft' && <span className="badge-draft">DRAFT</span>}
              {s.sku && <span className="acc-sku">{s.sku}</span>}
            </button>
              <span className="acc-actions">
                {!readOnly && (
                  <button type="button" className="icon-btn" title="Edit style"
                    aria-label={`Edit ${s.name}`}
                    onClick={() => openStyle(s.id)}>
                    <Pencil size={18} />
                  </button>
                )}
                {mayDelete && (
                  <button type="button" className="icon-btn danger" title="Delete style"
                    aria-label={`Delete ${s.name}`}
                    onClick={() => setToDelete(s)}>
                    <Trash2 size={18} />
                  </button>
                )}
              </span>
            </div>

            {openId === s.id && (
              <div className="acc-body">
                {!details[s.id] && <div className="spinner" />}
                {details[s.id]?.colorways.map((cw) => (
                  <div key={cw.id}>
                    <div className="cw-title">{cw.name}</div>
                    <div className="data-table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Size</th><th>SKU</th><th>WT KG</th>
                            <th>WHLS</th><th>Retail</th><th>BOM</th><th>Misc.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(details[s.id].sizes.length ? details[s.id].sizes : [{ size: '—' }]).map((sz) => (
                            <tr key={sz.size}>
                              <td><strong>{sz.size}</strong></td>
                              <td>{skuOf(details[s.id], meta?.seasons) || '—'}</td>
                              <td>{fmtKg(sz.weight_kg)}</td>
                              <td>{fmt$(details[s.id].wholesale_price)}</td>
                              <td>{fmt$(details[s.id].retail_price)}</td>
                              <td className="bom-cell">
                                {cw.bom.length === 0 && <span className="muted">—</span>}
                                {cw.bom.map((b, i) => (
                                  <div key={i}>
                                    {b.percent != null && <>{b.percent}% </>}
                                    {b.yarn || b.note || ''}
                                    {b.ends != null && <span className="muted"> · {b.ends} end{b.ends === 1 ? '' : 's'}</span>}
                                  </div>
                                ))}
                              </td>
                              <td className="muted">
                                {[details[s.id].construction, details[s.id].ship_via]
                                  .filter(Boolean).join(' · ') || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
                {details[s.id]?.colorways.length === 0 && (
                  <p className="muted">No colorways yet — open Edit to add them.</p>
                )}
              </div>
            )}
          </section>
        ))}

        {/* -------- Sheet view -------- */}
        {sheet && results?.length > 0 && (rows === null
          ? <div className="spinner" aria-label="Loading" />
          : (
            <div className="sheetview-wrap">
              <table className="sheetview">
                <thead>
                  <tr>
                    <th className="sheetview-style">
                      <span className="colf-head">
                        <span>Style</span>
                        {headFunnel('style', 'Style')}
                      </span>
                    </th>
                    {drawnCols.map((c) => (
                      <th key={c.key}
                        className={`${c.num ? 'num' : ''}${bareCols.has(c.key) ? ' is-bare' : ''}`.trim() || undefined}
                        title={bareCols.has(c.key)
                          ? 'Nothing entered in this column yet' : undefined}>
                        <span className="colf-head">
                          <span>{c.label}</span>
                          {headFunnel(c.key, c.label)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sheetRows.map((r, i) => {
                    // The first row of a garment carries the rule above it.
                    // The name is on every row all the same, the way the
                    // workbook writes it: a row of a sheet has to say what
                    // it is about on its own, or it cannot be copied out.
                    const first = i === 0 || sheetRows[i - 1].style_id !== r.style_id;
                    return (
                      <tr key={`${r.style_id}-${r.colorway || i}`}
                        className={first ? 'is-first' : undefined}>
                        <td className="sheetview-style">
                          {/* The column is capped so it can stay put while
                              you read across, so a long name is cut — the
                              whole of it is on hover either way. */}
                          {readOnly
                            ? <span className="sheetview-name" title={r.style}>{r.style}</span>
                            : (
                              <Link className="sheetview-name" to={`/edit/${r.style_id}`}
                                title={`${r.style} — open this style`}>
                                {r.style}
                              </Link>
                            )}
                          {first && r.status === 'draft'
                            && <span className="badge-draft">DRAFT</span>}
                        </td>
                        {drawnCols.map((c) => (
                          <td key={c.key} className={c.num ? 'num' : undefined}>
                            {c.cell(r)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
      </main>

      <ConfirmDialog
        open={!!toDelete}
        danger
        title={toDelete ? `Delete ${toDelete.name}?` : ''}
        message={'It leaves every sheet, with its colourways, sizes, sales and'
          + ' yarn lines, and is kept in CXL at the foot of the Matrix. It cannot'
          + ' be put back from there.'}
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
