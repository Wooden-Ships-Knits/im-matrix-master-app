import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CirclePlus, ClipboardList, TextSearch, ListChecks, Printer, RotateCcw, Plus, Trash2, Check, X, Palette, SwatchBook, Filter, ImagePlus, Shirt } from 'lucide-react';
import { CheckBox, Field, useToast } from '../components/ui.jsx';
import { api } from '../api.js';
import { commaDecimal, pointDecimal, roundFixed } from '../format.js';
import { effectiveChannel } from '../channel.js';
import { readSeason, writeSeason, useSeason, seasonName } from '../season.js';
import { colorwayPhoto } from '../photo.js';
// The same card the printed sheet draws, so what is arranged here is
// what comes out of the printer.
import SheetCard, { numberCards, rowMainRows } from '../sections/SheetCard.jsx';
import AddStyle from '../sections/AddStyle.jsx';
import ImportStyle from '../sections/ImportStyle.jsx';
import PriceCard from '../sections/PriceCard.jsx';
import Wordmark from '../components/Wordmark.jsx';
import TbdTray from '../sections/TbdTray.jsx';
import LegendKey from '../sections/LegendKey.jsx';
import ColumnFilter from '../components/ColumnFilter.jsx';
import PhotoViewer, { usePhotoPeek } from '../components/PhotoViewer.jsx';

/**
 * Matrix Master, as the team sets it up.
 *
 * Two jobs on one page, because they are the same sitting: filling in what
 * each garment is, and arranging the order the boss will see them in. Both
 * are worked across a whole collection at once, which is why neither belongs
 * on the per-style editor.
 *
 * The order is saved on the style, not in this browser — it is a decision the
 * team makes together, and the printed sheet reads the same column.
 */
/**
 * A cell's value on the Attributes grid, as the text the cell SHOWS.
 *
 * Not the column underneath it. Weight is the reason: stored as 0.2435 and
 * shown as "0,244", a filter built on the stored number would offer a list
 * of values that appear nowhere on the screen being filtered.
 */
export const cellText = (r, key) => {
  if (key === 'name') return r.name || '';
  if (key === 'weight_sm') return commaDecimal(roundFixed(r.weight_sm, 3));
  return String(r[key] ?? '');
};

/**
 * Order two cells, for the column-header sort.
 *
 * `numeric`, so "3GG" sorts before "12GG" rather than after it — these
 * columns are full of numbers written inside words.
 *
 * Blanks go last BOTH ways, as a spreadsheet does: an empty cell is the
 * absence of an answer, not the smallest one, so it belongs at the end
 * whichever direction the answers run in. That is why the direction is
 * applied inside the comparator rather than by negating its result —
 * negating it sent every blank to the TOP of a Z-A sort, which is how this
 * was first written and what frontend/test/sheet.test.mjs now holds shut.
 */
export const compare = (a, b, dir = 'asc') => {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;
  const cmp = a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  return dir === 'desc' ? -cmp : cmp;
};

/**
 * One style's row on the Attributes grid, memoised.
 *
 * 313 rows x (fields + 2) cells is thousands of inputs; before this, every
 * search keystroke and every delete-gate toggle re-rendered all of them.
 * Every prop is primitive or identity-stable (the row object is replaced
 * only when patched; onSave/onDelete are the page's stable proxies;
 * `fields` is fetched-once state), so the shallow compare holds and a
 * keystroke re-renders nothing here at all.
 */
const AttrRow = memo(function AttrRow({ r, fields, confirming, onSave,
                                        onDelete, onAskDelete, onKeepIt }) {
  return (
    <tr>
      <th scope="row" className="chk-style">
        <Link to={`/edit/${r.id}`}>{r.name}</Link>
        <span className="chk-code">{r.style_code}</span>
      </th>
      {/* The S/M weight. The server grades the other sizes
          from it on save, as the style editor does. */}
      <td>
        <input
          className="mx-cell"
          defaultValue={commaDecimal(roundFixed(r.weight_sm, 3))}
          inputMode="decimal"
          aria-label={`Weight S/M (kg) — ${r.name}`}
          title="S/M, in kg. The other sizes are graded from it."
          onBlur={(e) => {
            // Shown rounded, so an untouched cell is not
            // saved back as its own rounding.
            if (e.target.value === commaDecimal(roundFixed(r.weight_sm, 3))) return;
            onSave(r, 'weight_sm', pointDecimal(e.target.value));
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
        />
      </td>
      {fields.map((f) => (
        <td key={f.key}>
          <input
            className="mx-cell"
            defaultValue={r[f.key] ?? ''}
            inputMode={f.numeric ? 'numeric' : undefined}
            aria-label={`${f.label} — ${r.name}`}
            onBlur={(e) => onSave(r, f.key, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
          />
        </td>
      ))}

      {/* Removing a style takes its colourways, sizes, sales
          and checklist ticks with it, so it asks first. The
          confirm replaces the button on the row that asked,
          rather than a dialog that has to name the style
          again. */}
      <td className="mx-del-col">
        {confirming ? (
          <span className="mx-del-gate">
            <button type="button" className="sheet-colour-yes"
              title={`Remove ${r.name} and everything filed under it`}
              aria-label={`Confirm removing ${r.name}`}
              onClick={() => onDelete(r)}>
              <Check size={12} strokeWidth={3} />
            </button>
            <button type="button" className="sheet-colour-no"
              title="Keep it"
              aria-label={`Keep ${r.name}`}
              onClick={() => onKeepIt(null)}>
              <X size={12} strokeWidth={3} />
            </button>
          </span>
        ) : (
          <button type="button" className="mx-del"
            title={`Remove ${r.name}`}
            aria-label={`Remove ${r.name}`}
            onClick={() => onAskDelete(r.id)}>
            <Trash2 size={15} />
          </button>
        )}
      </td>
    </tr>
  );
});

// The sheets this page can show. 'master' is the default and is left out of
// the URL; the others name themselves in it, so a sheet can be linked to.
const SHEETS = ['master', 'pricing', 'syav', '000av', 'shoot'];

// Three sheets of one colour per frame. Two of them ask which channel the
// colour sells on; the third asks nothing — a garment is photographed in a
// colour whoever it is going to be sold to — and is about which of them
// still has no photograph. Same body for all three.
const AV_OF = { syav: 'sy', '000av': '000', shoot: 'all' };
const AV_LABEL = { sy: 'SY', '000': '000' };

/**
 * One collection's grid of cards, which knows how many it is fitting across.
 *
 * The column track is `repeat(auto-fill, minmax(160px, 1fr))`, so the count
 * is the browser's decision and the only way to know it is to ask the laid-
 * out element. The children are given it because the main band's height is a
 * fact about a card's ROW — see rowMainRows in SheetCard.jsx.
 *
 * The observer watches the grid's box, so it also fires when the cards get
 * taller. That cannot loop: a height change leaves the column count where it
 * was, and an unchanged count sets no state.
 */
function SheetGrid({ children }) {
  const ref = useRef(null);
  const [columns, setColumns] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const read = () => {
      // The COMPUTED value of grid-template-columns is the resolved track
      // list — "186.4px 186.4px …" — one entry per column, whatever the
      // author wrote. Counting the entries counts the columns.
      const tracks = window.getComputedStyle(el).gridTemplateColumns;
      const n = tracks && tracks !== 'none' ? tracks.split(' ').length : 0;
      setColumns((was) => (was === n ? was : n));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  return <div className="sheet-grid" ref={ref}>{children(columns)}</div>;
}
// Defined AFTER AttrRow on purpose: frontend/test/sheet.test.mjs reads the
// pure sort helpers above by slicing this file from `export const compare =`
// to `const AttrRow = memo(`, and that slice has to stay free of JSX.

/**
 * Which blocks the cards carry on the Layout tab.
 *
 * The printed sheet has had these two switches since it was built: the
 * checklist chips (IM, IM-P, Y%, P, S …) and the ten attribute rows
 * under them are what makes a card tall, and a sheet read for the
 * arrangement does not need either. The screen is read the same way and
 * had no such switch, so the Layout tab drew every chip and every empty
 * attribute row of 36 cards whatever the job was.
 *
 * In this browser rather than in the address: it is how one person
 * likes to look at the sheet, not something to send anybody in a link.
 * Every access is guarded — storage throws in a private window — and a
 * sheet that cannot remember the choice simply draws both.
 */
const BLOCKS_KEY = 'im-master:mx-blocks';

const readBlocks = () => {
  try {
    const raw = window.localStorage.getItem(BLOCKS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      checklist: parsed?.checklist !== false,
      details: parsed?.details !== false,
      editing: parsed?.editing !== false,
    };
  } catch { return { checklist: true, details: true, editing: true }; }
};

const writeBlocks = (value) => {
  try { window.localStorage.setItem(BLOCKS_KEY, JSON.stringify(value)); }
  catch { /* a sheet that cannot remember it still draws both */ }
};

export default function Matrix() {
  const toast = useToast();
  const navigate = useNavigate();
  // A link can open the page already pointed somewhere — the style editor's
  // "Show in Matrix" sends ?season=&collection=&tab=layout&style=<id>. Read
  // once, as starting values: after that the page's own controls own them.
  const [params, setParams] = useSearchParams();
  const focusId = Number(params.get('style')) || null;
  const [meta, setMeta] = useState(null);
  const [fields, setFields] = useState([]);
  const [steps, setSteps] = useState([]);
  const [yarnCodes, setYarnCodes] = useState([]);
  const [colorwayTags, setColorwayTags] = useState([]);
  // The collection an import is being made into, or null. Held by name
  // rather than as a boolean: the dialog has to know which block it was
  // opened from, because that is the collection the copy lands in.
  const [importInto, setImportInto] = useState(null);
  const [rows, setRows] = useState(null);
  // The season is chosen on the front door and read from there — this page
  // has no picker of its own any more. A link can still point at one, and
  // it wins: somebody sending /matrix?season=F29 means F29. It is adopted
  // rather than held locally, so the band, the sheet and whatever is opened
  // next cannot end up in three different seasons.
  //
  // A layout effect, not an ordinary one: it runs before the first paint,
  // so the page does not show the remembered season and then swap.
  useLayoutEffect(() => {
    const fromLink = params.get('season');
    if (fromLink && fromLink !== readSeason()) writeSeason(fromLink);
  }, []); // eslint-disable-line
  const season = useSeason();
  const [collection, setCollection] = useState(params.get('collection') || '');
  const [query, setQuery] = useState('');
  // The Attributes grid's column filters, the spreadsheet's own kind.
  //   colFilters  { [column key]: string[] } — the values kept. A key that
  //               is absent is a column with no filter, which is not the
  //               same as one keeping every value it can see today: a style
  //               added tomorrow has to appear without anyone clearing
  //               anything.
  //   colSort     { key, dir } or null. One column at a time, like the
  //               spreadsheet — two sorts at once is a thing people ask for
  //               and then cannot read.
  // Both are the grid's alone. The Layout tab shows the arrangement the team
  // saved, and a sort applied over here must not silently reorder it.
  const [colFilters, setColFilters] = useState({});
  const [colSort, setColSort] = useState(null);
  // Layout is the one the team opens the Matrix for — the sheet as it
  // will be read — so it is the first tab and the one you land on.
  // Attributes is the filling-in job, reached by asking for it, in the
  // tab bar or with ?tab=grid.
  const [tab, setTab] = useState(params.get('tab') === 'grid' ? 'grid' : 'layout');
  // What each card carries on the Layout tab — see BLOCKS_KEY above.
  const [blocks, setBlocks] = useState(readBlocks);
  // Which attributes the bar is filtering on, in the order they were
  // added — one empty slot to start with. The filters THEMSELVES are
  // colFilters, the same ones the Attributes grid writes: one filter
  // over two views, or narrowing the sheet and then switching tabs
  // would quietly show a different set of styles.
  //
  // A list rather than one key because the questions are asked
  // together: 1 Ply AND Raglan AND Cropped is the sheet somebody is
  // actually looking for, and asking them one at a time means reading
  // the answer three times.
  const [filterKeys, setFilterKeys] = useState(['']);
  const showBlock = (key) => (on) => {
    const next = { ...blocks, [key]: on };
    setBlocks(next);
    writeBlocks(next);
  };
  // Which of the two sheets the page is showing. The season and collection
  // pickers are shared, so this is a mode rather than another tab —
  // Attributes and Layout are two views of the Matrix Master, and the
  // Pricing Matrix is not a third view of it.
  const [sheet, setSheet] = useState(
    () => (SHEETS.includes(params.get('sheet')) ? params.get('sheet') : 'master'));
  // 'sy', '000', 'all' for the shoot sheet, or null on the other two.
  const av = AV_OF[sheet] || null;
  const shoot = av === 'all';
  // The shoot sheet is a list of work, so it opens on what is left: the
  // colours with no photograph. Untick to see the whole season.
  const [shootLeft, setShootLeft] = useState(true);

  // Shown on the availability sheets only. A colour with no channel recorded has
  // not been said to sell on SY, so it is off by default — but every one of
  // the imported colourways is in that state until somebody fills them in,
  // and an empty sheet looks broken rather than unfilled.
  const [syUnset, setSyUnset] = useState(false);
  // One file input for the whole sheet, and the cell that opened it.
  // One per frame would be a thousand hidden inputs on a full season.
  const syFileRef = useRef(null);
  const syTarget = useRef(null);
  // One viewer for the whole sheet, for the same reason as the one input: a
  // cell is about 120px and these sheets are read to compare colours.
  const peek = usePhotoPeek();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);

  useEffect(() => {
    // Not swallowed: with meta missing the Season select renders only
    // "Choose a season…" with zero options and the page is a dead end that
    // looks like an empty database. Say what actually happened.
    api.meta().then(setMeta)
      .catch((e) => toast?.(e.message || 'Could not load the season lists — reload the page', 'error'));
  }, []); // eslint-disable-line
  useEffect(() => { api.matrixFields().then(setFields).catch(() => setFields([])); }, []);
  useEffect(() => { api.checklistSteps().then(setSteps).catch(() => setSteps([])); }, []);
  useEffect(() => { api.yarnCodes().then(setYarnCodes).catch(() => setYarnCodes([])); }, []);
  useEffect(() => {
    api.colorwayTags().then(setColorwayTags).catch(() => setColorwayTags([]));
  }, []);

  // A season is required. Without one this would read every style of every
  // season into one screen, and "COTTON" would appear five times over —
  // collections belong to a season, so the page has no meaning until one is
  // picked.
  // The selection lives in the URL as well as in state, so leaving the page
  // and coming back — or reloading, or sharing the link — lands on the same
  // screen instead of the empty season picker. Replaced rather than pushed:
  // changing a filter is not a place in history to go back to.
  useEffect(() => {
    const next = new URLSearchParams(params);
    for (const [key, value] of [['season', season], ['collection', collection],
                                // Layout is the default now, so it is
                                // ATTRIBUTES that has to be written down:
                                // the address carries what is not the
                                // default, or a reload would undo it.
                                ['tab', tab === 'grid' ? 'grid' : ''],
                                ['sheet', sheet === 'master' ? '' : sheet]]) {
      if (value) next.set(key, value); else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [season, collection, tab, sheet]);

  // Which load is the current one. A slow response for the season you just
  // left must not paint over the one you are looking at — out-of-order
  // responses are routine when flicking between seasons on a slow link.
  const loadSeq = useRef(0);

  const load = (quiet = false) => {
    const seq = ++loadSeq.current;
    if (!season) { setRows(null); return; }
    // Blanking unmounts every card. The page then collapses to the height of
    // a spinner, the browser clamps the scroll to the new maximum, and when
    // the rows come back you are at the top — so adding a style to a long
    // sheet threw you back to the start of it.
    //
    // Only a change of season or collection blanks, because that genuinely is
    // different content and the top is where you want to be. Everything else
    // refreshes in place.
    if (!quiet) setRows(null);
    // include_parked: this is the only screen with somewhere to show them.
    //
    // `channel` is which availability sheet is asking. The colourways
    // come back already narrowed to it — one rule, in SQL, rather than
    // the same rule written twice and left to agree. Master, Pricing
    // and Shoot send nothing and get every colour.
    api.matrix({
      season,
      collection,
      include_parked: true,
      ...(AV_OF[sheet] && AV_OF[sheet] !== 'all'
        ? { channel: AV_OF[sheet], ...(syUnset ? { with_unset: true } : {}) }
        : {}),
    })
      .then((r) => { if (seq === loadSeq.current) setRows(r); })
      .catch((e) => {
        if (seq !== loadSeq.current) return;
        setRows([]);
        // An empty sheet and a failed fetch are different facts; the old
        // catch showed the first for the second.
        toast?.(e.message || 'Could not load the sheet', 'error');
      });
  };

  // Refetch without taking the page away. The scroll position is kept by
  // simply never removing what holds it up.
  const refresh = () => load(true);

  // The sheet is part of the question now, so changing it asks again.
  // Blanking rather than refreshing in place: a different sheet is
  // different content, and showing the old one underneath while the new
  // one loads would be showing the wrong colours.
  useEffect(() => { load(); }, [season, collection, sheet, syUnset]); // eslint-disable-line

  // Only this season's blocks. A collection carried over from the previous
  // season would silently match nothing, so it is dropped when the season
  // changes rather than left showing a name that no longer applies.
  const collections = meta?.collections_by_season?.[season] || [];
  useEffect(() => {
    // Not before meta arrives: until then every collection looks unknown, and
    // one given in the link would be dropped before it could be checked.
    if (!meta) return;
    if (collection && !collections.includes(collection)) setCollection('');
  }, [season, meta]);

  // Bring the linked style into view once its card is drawn, and mark it so
  // the eye finds it among the rest. Only the first time the rows arrive.
  const [focused, setFocused] = useState(null);
  const focusDone = useRef(false);
  useEffect(() => {
    if (!focusId || focusDone.current || !rows?.length) return;
    focusDone.current = true;
    const el = document.querySelector(`[data-style-id="${focusId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFocused(focusId);
  }, [rows, tab]);
  useEffect(() => {
    if (!focused) return undefined;
    const t = setTimeout(() => setFocused(null), 2500);
    return () => clearTimeout(t);
  }, [focused]);

  const matches = (r, q) => `${r.name} ${r.style_code || ''}`.toLowerCase().includes(q);

  // The grid is the running order, so a parked style is not in it. It is in
  // the tray instead, until someone drops it onto a card.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const placed = (rows || []).filter((r) => !r.matrix_parked);
    return q ? placed.filter((r) => matches(r, q)) : placed;
  }, [rows, query]);

  const parked = useMemo(() => {
    const q = query.trim().toLowerCase();
    const waiting = (rows || []).filter((r) => r.matrix_parked);
    return q ? waiting.filter((r) => matches(r, q)) : waiting;
  }, [rows, query]);

  const columns = useMemo(
    () => [
      { key: 'name', label: 'Style' },
      { key: 'weight_sm', label: 'Weight S/M (kg)' },
      ...fields.map((f) => ({ key: f.key, label: f.label })),
    ],
    [fields],
  );

  const byText = (a, b) => compare(a, b);

  const passes = (r, except = null) => Object.entries(colFilters).every(
    ([key, kept]) => key === except || !kept || kept.includes(cellText(r, key)));

  const gridRows = useMemo(() => {
    const out = shown.filter((r) => passes(r));
    if (!colSort) return out;
    // A copy: `shown` is memoised and feeds the Layout tab, which must keep
    // the saved arrangement whatever this grid is sorted by.
    return [...out].sort(
      (a, b) => compare(cellText(a, colSort.key), cellText(b, colSort.key), colSort.dir));
  }, [shown, colFilters, colSort]);

  // What each column offers to tick. Counted over the rows the OTHER columns
  // allow, the way a spreadsheet does, so narrowing one column narrows the
  // choices in the next — plus whatever this column already keeps, or a
  // value could be ticked off and then be impossible to tick back on.
  const colOptions = useMemo(() => {
    const out = {};
    for (const c of columns) {
      const seen = new Set(colFilters[c.key] || []);
      for (const r of shown) if (passes(r, c.key)) seen.add(cellText(r, c.key));
      out[c.key] = [...seen].sort(byText);
    }
    return out;
  }, [shown, colFilters, columns]);

  const filterCount = Object.values(colFilters).filter(Boolean).length;
  const clearColumns = () => { setColFilters({}); setColSort(null); };

  const setColumnFilter = (key, kept) => setColFilters((was) => {
    const next = { ...was };
    // Deleted rather than set to null, so `filterCount` and `passes` both
    // read "no filter" off the same fact.
    if (kept === null) delete next[key]; else next[key] = kept;
    return next;
  });

  const headFilter = (c) => (
    <ColumnFilter
      label={c.label}
      values={colOptions[c.key] || []}
      selected={colFilters[c.key] ?? null}
      onChange={(kept) => setColumnFilter(c.key, kept)}
      sort={colSort?.key === c.key ? colSort.dir : null}
      onSort={(dir) => setColSort(dir ? { key: c.key, dir } : null)}
    />
  );

  // Collections keep server order; only the cards inside one are arrangeable,
  // because which collection a style belongs to is data, not layout.
  // Searched, then filtered. The Layout tab used to ignore the column
  // filters entirely — they were the grid's — but the filter is now on
  // the bar above both, so it has to mean the same thing on both.
  const kept = useMemo(() => shown.filter((r) => passes(r)),
    [shown, colFilters]);                        // eslint-disable-line

  const groups = useMemo(() => {
    const out = [];
    for (const r of kept) {
      const name = r.collection || 'No collection';
      let g = out.find((x) => x.name === name);
      if (!g) { g = { name, items: [] }; out.push(g); }
      g.items.push(r);
    }
    // Numbered here so it happens once per collection rather than once per
    // card, and so the S sequence is counted over the whole block.
    //
    // The main band's height is NOT worked out here. It is a fact about a
    // card's neighbours, and its neighbours are the cards in the same row of
    // the grid — which depends on how many the grid is fitting across, which
    // only the rendered grid knows. SheetGrid measures that and rowMainRows
    // turns it into a figure per card.
    return out.map((g) => ({ ...g, numbers: numberCards(g.items) }));
  }, [kept]);

  // Saved on blur rather than per keystroke: a cell is a thought, not a
  // stream, and a request per character would race itself.
  // Everything travels to the server as text, including flags. Put back into
  // the row as text, "false" is a non-empty string and therefore true — which
  // is why clearing NEED NEW PHOTO saved correctly and left the banner up.
  const asStored = (v) => {
    if (v === '') return null;
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v;
  };

  // The last save STARTED per row, so the echo of an earlier save cannot
  // overwrite a later one's optimistic value: the grid is built for rapid
  // tab-blur edits, and two quick cells on one row race their responses.
  const saveSeq = useRef(new Map());

  const save = async (row, key, value) => {
    const before = row[key] ?? '';
    if (String(value) === String(before)) return;
    const seq = (saveSeq.current.get(row.id) || 0) + 1;
    saveSeq.current.set(row.id, seq);
    const patch = (fields) => setRows((prev) => prev.map(
      (r) => (r.id === row.id ? { ...r, ...fields } : r)));

    patch({ [key]: asStored(value) });          // shown straight away
    try {
      // The server answers with the stored values, in their real types. That
      // is the authority — the guess above only has to be close enough to
      // avoid a flicker.
      const saved = await api.updateMatrix(row.id, { [key]: value });
      // The write itself landed either way; only the ECHO is stale when a
      // newer save on this row has started since.
      if (saved && typeof saved === 'object'
          && saveSeq.current.get(row.id) === seq) patch(saved);
      // A tag nobody had used before joins the list the moment it is saved,
      // rather than at the next page load. The server will offer it to
      // everyone else from their next load — this is only so the person who
      // invented it sees it on the card they are about to fill in next.
      // On an availability sheet the server decided which colours are
      // here, so a channel that just changed can move a colour — or a
      // whole style — off this sheet or onto it. Ask again, quietly:
      // the page keeps its place, and the card simply leaves.
      if (key === 'whs_channel' && AV_OF[sheet] && AV_OF[sheet] !== 'all') {
        refresh();
      }
      if (key === 'colorway_tag') {
        const added = saved?.colorway_tag;
        if (added) {
          setColorwayTags((prev) => (prev.includes(added) ? prev : [...prev, added]));
        }
      }
    } catch (err) {
      // Reverting is also an echo: skip it if a newer save owns the row.
      if (saveSeq.current.get(row.id) === seq) {
        patch({ [key]: before === '' ? null : before });
      }
      toast?.(err.message || 'Could not save that', 'error');
    }
  };

  const move = async (collectionName, fromId, toId) => {
    if (fromId === toId) return;
    const group = groups.find((g) => g.name === collectionName);
    if (!group) return;
    const ids = group.items.map((r) => r.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (to < 0) return;
    if (from < 0) {
      // Dragged out of the tray: it has no position to move from, so it is
      // inserted rather than shuffled. setMatrixOrder clears matrix_parked
      // for everything it numbers, which is what takes it out of the tray.
      const incoming = (rows || []).find((r) => r.id === fromId);
      if (!incoming) return;
      ids.splice(to, 0, fromId);
    } else {
      ids.splice(to, 0, ids.splice(from, 1)[0]);
    }

    // Shown straight away, then confirmed. The whole block is sent, so the
    // server never has to work out what the screen meant by "third".
    // From every row, not just this block's: a style coming out of the tray
    // is not in group.items yet, and byId.get would hand back undefined.
    const byId = new Map((rows || []).map((r) => [r.id, r]));
    // matrix_parked is cleared here as well as on the server: leaving it set
    // would draw the style in the grid and in the tray at the same time.
    const reordered = ids.map((id) => ({ ...byId.get(id), matrix_parked: false }));
    setRows((prev) => {
      const others = prev.filter((r) => (r.collection || 'No collection') !== collectionName);
      return [...others, ...reordered].sort(
        (a, b) => groups.findIndex((g) => g.name === (a.collection || 'No collection'))
                - groups.findIndex((g) => g.name === (b.collection || 'No collection')));
    });
    try {
      await api.setMatrixOrder(ids);
    } catch (err) {
      toast?.(err.message || 'Could not save the order', 'error');
      refresh();
    }
  };

  // Which collection block is having a style added to it, if any.
  const [adding, setAdding] = useState(null);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  // The collection is passed in rather than read from state: on the Layout
  // tab it comes from the block the slot sits in, and on an empty season
  // there is no block, so it has to be typed. Naming one that does not exist
  // creates it — save_style does get_or_create on the collection.
  const addStyle = async (collectionName, typed = null) => {
    const name = (typed ?? newName).trim();
    if (!name || creating) return;
    setCreating(true);
    try {
      // status: 'active' on purpose. save_style defaults a new style to
      // 'draft', and the sheet filters drafts out — so a style added here
      // would be created and then immediately vanish from the page that
      // created it.
      await api.createStyle({
        name,
        season,
        collection: collectionName === 'No collection' ? '' : collectionName,
        status: 'active',
      });
      setNewName('');
      setAdding(null);
      // save_style numbers the collection so this lands last, which is
      // where the slot that created it sits. It used to be left unordered
      // and fell wherever its name happened to sort.
      refresh();
    } catch (err) {
      toast?.(err.message || 'Could not add that style', 'error');
    } finally {
      setCreating(false);
    }
  };

  // A style with no position yet. Created into the collection on screen, so
  // it knows where it belongs even though it does not know where it sits.
  const addParked = async (typed) => {
    const name = (typed || '').trim();
    if (!name || !collection || creating) return;
    setCreating(true);
    try {
      await api.createStyle({
        name,
        season,
        collection,
        status: 'active',
        matrix_parked: true,
      });
      refresh();
    } catch (err) {
      toast?.(err.message || 'Could not add that style', 'error');
    } finally {
      setCreating(false);
    }
  };

  // The pen colour on a colourway name. Shown straight away, then confirmed,
  // the same way an attribute cell is.
  const markColour = async (style, colour, mark) => {
    const before = style.colorway_marks?.[colour] || '';
    const apply = (value) => setRows((prev) => prev.map((r) => {
      if (r.id !== style.id) return r;
      const marks = { ...(r.colorway_marks || {}) };
      if (value) marks[colour] = value; else delete marks[colour];
      return { ...r, colorway_marks: marks };
    }));
    apply(mark);
    try {
      await api.markColorway(style.id, colour, mark);
    } catch (err) {
      apply(before);
      toast?.(err.message || 'Could not colour that name', 'error');
    }
  };

  // A photo, straight onto the card. The row is updated from what the server
  // returns rather than from a local object URL, so what is on screen is the
  // stored file — a blob that only exists in this tab would look identical
  // and vanish on reload.
  const addPhoto = async (style, file) => {
    try {
      const { image_path: path } = await api.uploadImage(style.id, file);
      setRows((prev) => prev.map(
        (r) => (r.id === style.id ? { ...r, image_path: path } : r)));
      toast?.(`Photo added to ${style.name}`);
    } catch (err) {
      toast?.(err.message || 'Could not add that photo', 'error');
    }
  };

  // A photo of one COLOUR, for the SY-AV sheet. Separate from the style's
  // own photo above: they are pictures of different things, and the sheet
  // that shows one never shows the other in its place.
  const addColorwayPhoto = async (style, colour, file) => {
    try {
      const { image_path: path } = await api.uploadColorwayImage(
        style.id, colour, file);
      patchRow(style.id, (r) => ({
        ...r,
        colorway_photos: { ...(r.colorway_photos || {}), [colour]: path },
      }));
      toast?.(`Photo added to ${style.name} · ${colour}`);
    } catch (err) {
      toast?.(err.message || 'Could not add that photo', 'error');
    }
  };

  // Moving a colourway between the bands, or within one. Shown straight away
  // and confirmed after — the row is rebuilt from what was dropped, so the
  // card does not blink while the server agrees.
  const arrangeColours = async (style, items) => {
    const before = {
      colorways: style.colorways,
      colorway_zones: style.colorway_zones,
    };
    patchRow(style.id, (r) => ({
      ...r,
      colorways: items.map((x) => x.color),
      colorway_zones: Object.fromEntries(items.map((x) => [x.color, x.zone])),
    }));
    try {
      await api.arrangeColorways(style.id, items);
    } catch (err) {
      patchRow(style.id, (r) => ({ ...r, ...before }));
      toast?.(err.message || 'Could not move that colourway', 'error');
    }
  };

  // The background behind a colourway name. Same shape as the pen above it,
  // against a different field.
  const highlightColour = async (style, colour, value) => {
    const before = style.colorway_highlights?.[colour] || '';
    const apply = (v) => setRows((prev) => prev.map((r) => {
      if (r.id !== style.id) return r;
      const lit = { ...(r.colorway_highlights || {}) };
      if (v) lit[colour] = v; else delete lit[colour];
      return { ...r, colorway_highlights: lit };
    }));
    apply(value);
    try {
      await api.highlightColorway(style.id, colour, value);
    } catch (err) {
      apply(before);
      toast?.(err.message || 'Could not highlight that row', 'error');
    }
  };

  // Renaming and adding change the list itself, so both take the row back
  // from the server rather than guessing — the name is the key the pen, the
  // background and the sales figures are all filed under.
  // Rewrite one row in place rather than refetching the season at all. Even a
  // quiet refresh replaces every row object and re-renders forty cards that
  // did not change; this touches the one that did.
  const patchRow = (id, fn) => setRows(
    (prev) => prev.map((r) => (r.id === id ? fn(r) : r)));

  // Renaming moves a colourway's key: the pen and the background are filed
  // under the name, so they have to move with it or they are left behind
  // pointing at a colourway that no longer exists.
  const renameKey = (map, from, to) => {
    if (!map || !(from in map)) return map;
    const next = { ...map };
    next[to] = next[from];
    delete next[from];
    return next;
  };

  const renameColour = async (style, colour, name) => {
    try {
      const saved = await api.renameColorway(style.id, colour, name);
      const to = saved?.color || name;
      patchRow(style.id, (r) => ({
        ...r,
        colorways: r.colorways.map((c) => (c === colour ? to : c)),
        colorway_marks: renameKey(r.colorway_marks, colour, to),
        colorway_highlights: renameKey(r.colorway_highlights, colour, to),
      }));
    } catch (err) {
      toast?.(err.message || 'Could not rename that colourway', 'error');
      refresh();          // the typed name is wrong; take the row back as stored
    }
  };

  // The name comes from the field on the card now, not a dialog.
  const addColour = async (style, name, zone = 'main') => {
    try {
      const saved = await api.addColorway(style.id, name, zone);
      const added = saved?.color || name.toUpperCase();
      // Appended, which is where the server puts it: sort_order is max + 1.
      // The band has to be recorded here too, or the new colour renders in
      // the middle band until the next load whichever button was pressed.
      patchRow(style.id, (r) => ({
        ...r,
        colorways: [...r.colorways, added],
        colorway_zones: { ...(r.colorway_zones || {}), [added]: saved?.zone || zone },
      }));
    } catch (err) {
      toast?.(err.message || 'Could not add that colourway', 'error');
    }
  };

  // Removing a colourway takes its yarn lines, operation overrides and any
  // fetched sales with it, so the toast says what went rather than a bare
  // "deleted" — by then there is nothing left to look at.
  const deleteColour = async (style, colour) => {
    try {
      const gone = await api.deleteColorway(style.id, colour);
      const also = [
        gone.yarns && `${gone.yarns} yarn line${gone.yarns === 1 ? '' : 's'}`,
        gone.sales && `${gone.sales} sales row${gone.sales === 1 ? '' : 's'}`,
        gone.operations && `${gone.operations} operation${gone.operations === 1 ? '' : 's'}`,
      ].filter(Boolean);
      toast?.(`${colour} removed${also.length ? `, with ${also.join(' and ')}` : ''}`);
      patchRow(style.id, (r) => {
        const marks = { ...(r.colorway_marks || {}) };
        const lit = { ...(r.colorway_highlights || {}) };
        delete marks[colour];
        delete lit[colour];
        return {
          ...r,
          colorways: r.colorways.filter((c) => c !== colour),
          colorway_marks: marks,
          colorway_highlights: lit,
          // The quantities were fetched against that colourway and went with
          // it, so the sales table must not keep showing its row.
          sales: r.sales
            ? Object.fromEntries(
              Object.entries(r.sales).filter(([c]) => c !== colour))
            : r.sales,
        };
      });
    } catch (err) {
      toast?.(err.message || 'Could not remove that colourway', 'error');
    }
  };

  // The style whose delete is waiting to be confirmed. One at a time: the
  // confirm replaces that row's button, so two at once would be two rows
  // asking the same question.
  const [confirmDelete, setConfirmDelete] = useState(null);

  // Picking a season here moves the whole app to it, not just this page:
  // the front door, the checklist and a new style's code all read the
  // same one, and a team that has moved on to F29 has moved on
  // everywhere. There is no local season to fall out of step.
  const chooseSeason = (code) => writeSeason(code);

  // Adding a season is at the front door (Home.jsx), which is the screen
  // that lists them. Adding a COLLECTION is here: a collection belongs to
  // a season, and this is where the blocks of a season are worked on.
  const [addingCollection, setAddingCollection] = useState(false);
  const [newCollection, setNewCollection] = useState('');

  // Same shape as adding a season, against the collection picker. Scoped to
  // the chosen season, which is why the control is only offered once there is
  // one — a collection with no season has nowhere to go.
  const addCollection = async () => {
    const name = newCollection.trim().toUpperCase();
    if (!name) {
      toast?.('Give the collection a name', 'error');
      return;
    }
    try {
      await api.addMeta('collection', name, season);
      const fresh = await api.meta();
      setMeta(fresh);
      setNewCollection('');
      setAddingCollection(false);
      setCollection(name);      // land on the collection that was just made
      toast?.(`${name} added to ${season}`);
    } catch (err) {
      toast?.(err.message || 'Could not add that collection', 'error');
    }
  };

  // Deleting a style takes its colourways, sizes, sales, checklist ticks and
  // yarn lines with it — eight tables cascade off styles. The server counts
  // what went and the toast says so, because afterwards there is nothing
  // left to look at.
  const deleteStyle = async (style) => {
    setConfirmDelete(null);
    try {
      const gone = await api.deleteStyle(style.id);
      const also = Object.entries(gone?.removed || {})
        .map(([what, n]) => `${n} ${what}`);
      toast?.(`${style.name} removed`
        + (also.length ? `, with ${also.join(', ')}` : ''));
      setRows((prev) => prev.filter((r) => r.id !== style.id));
    } catch (err) {
      toast?.(err.message || 'Could not remove that style', 'error');
      refresh();
    }
  };

  const resetOrder = async (group) => {
    try {
      await api.setMatrixOrder(group.items.map((r) => r.id), true);
      refresh();
    } catch (err) {
      toast?.(err.message || 'Could not reset the order', 'error');
    }
  };

  /**
   * Stable proxies for everything a memoised card calls.
   *
   * The real handlers above stay plain functions, recreated every render,
   * which is what keeps their closures over season / collection / groups /
   * refresh permanently fresh — the audit's verifier caught that wrapping
   * them in useCallback would freeze refresh() over the first render's
   * season. The cards instead receive these proxies: identity-stable for
   * the life of the page, delegating to whatever the CURRENT render's
   * handler is. memo() gets stability, the handlers keep their closures,
   * and there is no dependency list to get wrong.
   */
  const live = useRef({});
  live.current = {
    save, markColour, highlightColour, arrangeColours, renameColour,
    addColour, deleteColour, addPhoto, move, deleteStyle, navigate,
    dragging, over,
  };
  const proxyRef = useRef(null);
  if (!proxyRef.current) {
    const h = live;
    proxyRef.current = {
      onEdit: (...a) => h.current.save(...a),
      onChannel: (s, v) => h.current.save(s, 'whs_channel', v),
      onMarkColour: (...a) => h.current.markColour(...a),
      onHighlightColour: (...a) => h.current.highlightColour(...a),
      onArrange: (...a) => h.current.arrangeColours(...a),
      onRenameColour: (...a) => h.current.renameColour(...a),
      onAddColour: (...a) => h.current.addColour(...a),
      onDeleteColour: (...a) => h.current.deleteColour(...a),
      onPhoto: (...a) => h.current.addPhoto(...a),
      onOpen: (s) => h.current.navigate(`/edit/${s.id}`),
      onDelete: (...a) => h.current.deleteStyle(...a),
    };
  }
  const proxies = proxyRef.current;

  // One datalist payload for every card, rebuilt only when a list changes.
  const cardOptions = useMemo(
    () => ({ yarn_codes: yarnCodes, colorway_tags: colorwayTags }),
    [yarnCodes, colorwayTags]);

  /**
   * One drag-prop object per card, cached by row id and rebuilt only when
   * the row's name or collection changes (the title embeds both). The
   * handlers read the LIVE drag state through the ref, so a cached handler
   * can never act on a stale `dragging`. The isDragging/isOver flags travel
   * as separate primitive props, so a drag re-renders two cards, not 313.
   */
  const dragCache = useRef(new Map());
  const dragFor = (groupName, r) => {
    const title = `Drag to move ${r.name} within ${groupName}`;
    const hit = dragCache.current.get(r.id);
    if (hit && hit.title === title) return hit.obj;
    const id = r.id;
    const obj = {
      title,
      handlers: {
        draggable: true,
        onDragStart: (e) => {
          setDragging(id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(id));
        },
        onDragEnd: () => { setDragging(null); setOver(null); },
        onDragOver: (e) => {
          if (!live.current.dragging) return;
          e.preventDefault();
          if (live.current.over !== id) setOver(id);
        },
        onDragLeave: () => { if (live.current.over === id) setOver(null); },
        onDrop: (e) => {
          e.preventDefault();
          const group = dragCache.current.get(id)?.group;
          live.current.move(group, live.current.dragging, id);
          setDragging(null); setOver(null);
        },
      },
    };
    dragCache.current.set(id, { title, obj, group: groupName });
    return obj;
  };


  // The printed sheet takes the same two switches in its address, so
  // what was set up on screen is what comes out of the printer rather
  // than a sheet with two blocks back on it.
  const printHref = `/print?${new URLSearchParams(
    Object.entries({
      season,
      collection,
      ...(blocks.checklist ? {} : { checklist: '0' }),
      ...(blocks.details ? {} : { details: '0' }),
    }).filter(([, v]) => v))}`;

  return (
    <>
      {/* One bar, not three.
          .....................................................................
          This screen used to open with a 75px band, a 230px card of
          pickers and a tab row under that — some 300px of furniture
          before the first garment, on top of a 1440px cap that left the
          grid in the middle of a wide monitor with margins either side.
          The sheet is the page; everything else is how you steer it, and
          steering fits on one line.

          So: the wordmark, the six sheets, the season, the collection,
          the two views and the search are one dark bar, sticky, and the
          grid starts under it and runs the full width of the glass.

          Sticky rather than fixed: it scrolls like part of the page and
          then stays, so nothing has to reserve space for it.
          ..................................................................... */}
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />

          {/* Two sheets over one season and collection. A switch rather
              than two pages, because picking the season again to see what
              the same styles cost is the kind of step that stops people
              looking. */}
          <div className="mx-sheets" role="tablist" aria-label="Which sheet">
            <button type="button" role="tab" aria-selected={sheet === 'master'}
              className={`card-title tab${sheet === 'master' ? ' on' : ''}`}
              onClick={() => setSheet('master')}>Matrix Master</button>
            <button type="button" role="tab" aria-selected={sheet === 'pricing'}
              className={`card-title tab${sheet === 'pricing' ? ' on' : ''}`}
              onClick={() => setSheet('pricing')}>Pricing Matrix</button>
            <button type="button" role="tab" aria-selected={sheet === 'syav'}
              className={`card-title tab${sheet === 'syav' ? ' on' : ''}`}
              onClick={() => setSheet('syav')}>SY-AV Matrix</button>
            <button type="button" role="tab" aria-selected={sheet === '000av'}
              className={`card-title tab${sheet === '000av' ? ' on' : ''}`}
              onClick={() => setSheet('000av')}>000-AV Matrix</button>
            <button type="button" role="tab" aria-selected={sheet === 'shoot'}
              className={`card-title tab${sheet === 'shoot' ? ' on' : ''}`}
              onClick={() => setSheet('shoot')}>Shoot</button>
            {/* The sixth matrix, and the only one that is somewhere else:
                it asks for a period as well as a season, which is a form
                rather than a sheet. A link, not a tab — it goes to its own
                screen — but it belongs in this row, because the row is how
                you get from one matrix to another. */}
            <Link to="/report" className="card-title tab"
              title="Sales Historical — its own screen">Sales Historical</Link>
          </div>

          {/* The two views of Matrix Master, beside the sheets rather than
              on a row of their own: they are one level down from them and
              a whole line for two words was most of what the old tab row
              cost. */}
          {season && sheet === 'master' && (
          <div className="mx-bar-views" role="tablist" aria-label="Which view">
            <button type="button" role="tab" aria-selected={tab === 'layout'}
              className={`card-title tab${tab === 'layout' ? ' on' : ''}`}
              onClick={() => setTab('layout')}>Layout</button>
            <button type="button" role="tab" aria-selected={tab === 'grid'}
              className={`card-title tab${tab === 'grid' ? ' on' : ''}`}
              onClick={() => setTab('grid')}>Attributes</button>
          </div>
          )}

        </div>

        {/* The second line: what the cards carry, at the left, and what
            decides which cards, at the right. Two lines written as two
            rather than one line left to wrap, because a wrapped row
            puts its tail wherever the width happens to end it — and
            the switches belong at the start of a line, not trailing
            the tabs on one screen and leading the season on the next. */}
        <div className="band-row mx-bar-line">
          {/* What the cards carry. Only on Layout: the Attributes tab
              IS the details, and a switch to hide them there would
              empty the page. */}
          {season && sheet === 'master' && tab === 'layout' && (
          <div className="mx-bar-shows">
            <CheckBox label="Checklist" checked={blocks.checklist}
              onChange={showBlock('checklist')}
              title="The prepared-steps chips: IM, IM-P, Y%, P, S …" />
            {/* "Attributes", the word the sheet uses for those rows —
                the same word as the tab above, which is the tab that
                shows nothing but them. The prop stays `details`: it is
                SheetCard's name for the block, and renaming a label is
                not a reason to rename an interface. */}
            <CheckBox label="Attributes" checked={blocks.details}
              onChange={showBlock('details')}
              title={'The attribute rows at the foot of the card: weight,'
                + ' gauge, construction, base body, sleeve, ply, yarn'} />
            {/* Not a block of the card but the handles ON one. Off, the
                sheet is the sheet — which is how it is read, and how it
                is shown to somebody who should not be changing it. */}
            <CheckBox label="Editing" checked={blocks.editing}
              onChange={showBlock('editing')}
              title={'The controls on each colourway — the pen, the'
                + ' highlighter, remove — and the + that adds one'} />
          </div>
          )}

          {/* Narrow the sheet — every 1 Ply, every Raglan, both at
              once. Selects rather than a box to type in: the values
              are a closed list the season already has, and a typed
              "ragln" finds nothing while looking like an empty season.

              It writes the Attributes grid's own filters, so the two
              views never disagree about which styles are being looked
              at. */}
          {season && sheet === 'master' && rows?.length > 0 && (
          <div className="mx-bar-filter">
            {filterKeys.map((key, slot) => (
              // The slot's position is its identity: these are not
              // reordered, and two empty slots are not the same slot.
              // eslint-disable-next-line react/no-array-index-key
              <span className="mx-bar-pair" key={slot}>
                <select className="input" value={key}
                  aria-label={`Filter ${slot + 1}, which attribute`}
                  onChange={(e) => {
                    const picked = e.target.value;
                    setColFilters((was) => {
                      const next = { ...was };
                      // The attribute this slot used to ask about is
                      // no longer being asked, so its answer goes too.
                      if (key) delete next[key];
                      return next;
                    });
                    setFilterKeys((was) => {
                      const next = [...was];
                      next[slot] = picked;
                      // An emptied slot in the middle of the row is a
                      // gap to nowhere; only the last one is kept, so
                      // there is always somewhere to start.
                      return picked || next.length === 1
                        ? next : next.filter((_, i) => i !== slot);
                    });
                  }}>
                  <option value="">Filter…</option>
                  {columns.filter((c) => c.key !== 'name'
                    && (c.key === key || !filterKeys.includes(c.key)))
                    .map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                </select>

                {key && (
                  <select className="input mx-bar-value"
                    value={(colFilters[key] || [])[0] ?? ''}
                    aria-label={`${columns.find((c) => c.key === key)?.label} is`}
                    onChange={(e) => setColFilters((was) => {
                      const next = { ...was };
                      // "Any" is not a value to keep — it is this
                      // column saying nothing, which is the filter
                      // removed.
                      if (e.target.value === '') delete next[key];
                      else next[key] = [e.target.value];
                      return next;
                    })}>
                    <option value="">Any</option>
                    {(colOptions[key] || []).map((v) => (
                      <option key={v} value={v}>{v === '' ? '(blank)' : v}</option>
                    ))}
                  </select>
                )}
              </span>
            ))}

            {/* Only once the last slot is answering something: a row
                of empty pickers is a row of nothing. */}
            {filterKeys[filterKeys.length - 1] && (
              <button type="button" className="btn-chip ghost"
                onClick={() => setFilterKeys((was) => [...was, ''])}
                title="Narrow it further">
                <Plus size={14} /> Add filter
              </button>
            )}

            {filterCount > 0 && (
              <button type="button" className="btn-chip ghost"
                onClick={() => { clearColumns(); setFilterKeys(['']); }}
                title={filterCount === 1 ? 'Show every style again'
                  : `${filterCount} filters — show every style again`}>
                <X size={14} /> Clear{filterCount > 1 ? ` (${filterCount})` : ''}
              </button>
            )}
          </div>
          )}

          {/* Everything that steers the sheet, at the right. No labels:
              a select showing F26 over the word "Season" is the word
              spending a line to name what the value already says. The
              titles carry it for anyone who needs it spelled out. */}
          <div className="mx-bar-pick">
            {season && rows?.length > 0 && (
              <span className="mx-bar-find">
                <input className="input" type="search" value={query}
                  placeholder="Find a style" aria-label="Find a style"
                  onChange={(e) => setQuery(e.target.value)} />
                <span className="result-count">
                  {query.trim() || filterCount
                    ? `${kept.length} of ${rows.length}`
                    : `${rows.length} styles`}
                </span>
              </span>
            )}

            {/* The season is chosen at the front door and this agrees with
                it: picking here moves the whole app, so the next screen
                opens where this one was left. It is on the sheet because
                this is where seasons are compared — a sheet is read
                against last year's. Adding a season stayed at the front
                door. */}
            <select className="input mx-bar-season" value={season}
              aria-label="Season"
              title={seasonName(season) || 'Choose a season'}
              onChange={(e) => chooseSeason(e.target.value)}>
              <option value="">Season…</option>
              {(meta?.seasons || []).map((x) => (
                <option key={x.code} value={x.code}>{x.code}</option>
              ))}
            </select>

            <span className="mx-season-pick">
              {addingCollection ? (
                <>
                  <input className="input" autoFocus value={newCollection}
                    placeholder="e.g. CHRISTMAS COTTON" aria-label="New collection name"
                    onChange={(e) => setNewCollection(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); addCollection(); }
                      if (e.key === 'Escape') { setNewCollection(''); setAddingCollection(false); }
                    }} />
                  <button type="button" className="btn-chip" onClick={addCollection}>Add</button>
                  <button type="button" className="btn-chip ghost"
                    onClick={() => { setNewCollection(''); setAddingCollection(false); }}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <select className="input mx-bar-coll" value={collection}
                    disabled={!season} aria-label="Collection"
                    title={season ? `${collections.length} collections in ${season}` : ''}
                    onChange={(e) => setCollection(e.target.value)}>
                    <option value="">
                      {season ? 'All collections' : '—'}
                    </option>
                    {collections.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {/* Hidden rather than disabled before a season is chosen:
                      there is nothing to add it to yet, and a button that
                      refuses every click is worse than no button. */}
                  {season && (
                    <button type="button" className="mx-season-add"
                      title={`Add a collection to ${season}`}
                      aria-label={`Add a collection to ${season}`}
                      onClick={() => setAddingCollection(true)}>
                      <Plus size={15} strokeWidth={2.6} />
                    </button>
                  )}
                </>
              )}
            </span>

            {season && (
              <Link className="btn-chip" to={printHref}>
                <Printer size={15} /> Print
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="page page-wide">
        {sheet === 'master' && tab === 'grid' && shown.length > 0 && (
          <section className="card card-pad mx-empty" style={{ marginTop: 18 }}>
            <AddStyle season={season} collections={collections}
              collection={collection} busy={creating}
              onAdd={(c, n) => addStyle(c, n)} />
          </section>
        )}
        
        {/* The search moved into the bar — 1 Dec 2026. It was a card of
            its own holding one field, which is 70px of page to say
            "Find a style" above a box that says it again in its
            placeholder. */}
        {!season && (
          <p className="result-count mx-waiting">
            No season chosen. The sheet is built one season at a time —
            pick one on the <Link to="/">main menu</Link> and this opens in
            it.
          </p>
        )}

        {season && rows === null && <div className="spinner" aria-label="Loading" />}
        {/* A season with nothing in it still needs a way in — otherwise the
            first style of a new season has nowhere to be created. */}
        {rows?.length === 0 && (
          <section className="card card-pad mx-empty">
            <p className="card-sub">
              Nothing in {collection || season} yet. Add the first style —
              naming a collection that does not exist creates it.
            </p>
            <AddStyle season={season} collections={collections}
              collection={collection} busy={creating}
              onAdd={(c, n) => addStyle(c, n)} />
          </section>
        )}
        {rows?.length > 0 && shown.length === 0 && (
          <p className="result-count">No style matches “{query}”.</p>
        )}



        {sheet === 'master' && tab === 'grid' && shown.length > 0 && (
          <section className="card chk-card">
            {filterCount > 0 && (
              <div className="colf-applied">
                <Filter size={13} aria-hidden="true" />
                <span>
                  {gridRows.length} of {shown.length} styles
                  {' · '}{filterCount} column{filterCount === 1 ? '' : 's'} filtered
                </span>
                <button type="button" className="btn-chip ghost" onClick={clearColumns}>
                  <X size={14} /> Clear filters
                </button>
              </div>
            )}
            {gridRows.length === 0 && (
              <p className="result-count colf-empty">
                No style gets past the column filters.
              </p>
            )}
            <div className="chk-scroll">
              <table className="chk-grid mx-grid">
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c.key} className={c.key === 'name' ? 'chk-style' : undefined}>
                        <span className="colf-head">
                          <span>{c.label}</span>
                          {headFilter(c)}
                        </span>
                      </th>
                    ))}
                    <th className="mx-del-col" aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {gridRows.map((r) => (
                    <AttrRow
                      key={r.id}
                      r={r}
                      fields={fields}
                      confirming={confirmDelete === r.id}
                      onSave={proxies.onEdit}
                      onDelete={proxies.onDelete}
                      onAskDelete={setConfirmDelete}
                      onKeepIt={setConfirmDelete}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* The sheet itself, editable. The cards are the ones that print,
            so the arrangement and the attributes are judged in the shape they
            will be read in rather than in a table that looks nothing like it. */}
        {/* The datalists every card's inputs name. Once, here, instead of
            a copy inside each of 300+ cards — identical ids collapsed in
            the browser but the duplicate option nodes were real. */}
        {sheet === 'master' && tab === 'layout' && (
          Object.entries(cardOptions).map(([name, values]) => (
            <datalist key={name} id={`${name}-list`}>
              {values.map((v) => <option key={v} value={v} />)}
            </datalist>
          ))
        )}

        {/* The key, above the sheet rather than over it. What goes in
            it is the LEGEND array in LegendKey.jsx — the rows are
            written by hand, not read from the database. */}
        {sheet === 'master' && tab === 'layout' && season && groups.length > 0 && (
          <LegendKey flow />
        )}

        {sheet === 'master' && tab === 'layout' && groups.map((g) => (
          <section className="card mx-sheet" key={g.name}>
            <div className="mx-layout-head">
              <h3 className="card-title">{g.name}</h3>
              <span className="result-count">{g.items.length} styles</span>
              <button type="button" className="btn-chip ghost"
                onClick={() => resetOrder(g)}
                title="Back to alphabetical order">
                <RotateCcw size={15} /> Reset order
              </button>
            </div>
            <SheetGrid>
              {(columns) => {
                const bandRows = rowMainRows(g.items, columns);
                return (<>
              {g.items.map((r, i) => (
                <SheetCard
                  key={r.id}
                  style={r}
                  index={g.numbers[r.id]}
                  view="matrix"
                  steps={blocks.checklist ? steps : []}
                  details={blocks.details}
                  options={cardOptions}
                  onEdit={proxies.onEdit}
                  onChannel={proxies.onChannel}
                  // The colourway controls are the Editing switch. A
                  // card draws each of them because it was handed the
                  // thing to call; handed nothing, it draws the colour
                  // and no handles. Dragging to rearrange stays — it
                  // has nothing on screen to hide.
                  onMarkColour={blocks.editing ? proxies.onMarkColour : null}
                  onHighlightColour={blocks.editing ? proxies.onHighlightColour : null}
                  onArrange={proxies.onArrange}
                  minMainRows={bandRows[i]}
                  onRenameColour={blocks.editing ? proxies.onRenameColour : null}
                  onAddColour={blocks.editing ? proxies.onAddColour : null}
                  onDeleteColour={blocks.editing ? proxies.onDeleteColour : null}
                  onPhoto={proxies.onPhoto}
                  onOpen={proxies.onOpen}
                  focused={focused === r.id}
                  drag={dragFor(g.name, r)}
                  isDragging={dragging === r.id}
                  isOver={!!(over === r.id && dragging && dragging !== r.id)}
                />
              ))}

              {/* An empty slot at the end of the block. A style added here
                  belongs to this collection and this season by virtue of
                  where it was added, so neither has to be asked for. */}
              <div className="sheet-card mx-add">
                {adding === g.name ? (
                  <form className="mx-add-form"
                    onSubmit={(e) => { e.preventDefault(); addStyle(g.name); }}>
                    <input
                      className="mx-add-input"
                      autoFocus
                      value={newName}
                      placeholder="Style name"
                      aria-label={`New style in ${g.name}`}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') { setAdding(null); setNewName(''); }
                      }}
                    />
                    <div className="mx-add-actions">
                      <button type="submit" className="btn-chip"
                        disabled={!newName.trim() || creating}>
                        {creating ? 'Adding…' : 'Add'}
                      </button>
                      <button type="button" className="btn-chip ghost"
                        onClick={() => { setAdding(null); setNewName(''); }}>
                        Cancel
                      </button>
                    </div>
                    {/* The other way to fill this slot. Most of a new
                        season's sheet is last season's, and typing a repeat
                        out again loses the link to the season it repeats
                        from — which is what the sales report reads. */}
                    <button type="button" className="mx-add-import"
                      onClick={() => { setAdding(null); setNewName('');
                                       setImportInto(g.name); }}>
                      Import an existing style
                    </button>
                  </form>
                ) : (
                  <button type="button" className="mx-add-open"
                    onClick={() => { setAdding(g.name); setNewName(''); }}>
                    <Plus size={26} strokeWidth={1.6} />
                    <span>Add a style<br />to {g.name}</span>
                  </button>
                )}
              </div>
                </>);
              }}
            </SheetGrid>
          </section>
        ))}

        {/* The Pricing Matrix. The same styles in the same order as the
            layout sheet — same blocks, same two running sequences for the
            numbers — because a price is looked up by where the garment sits
            on the sheet, and two sheets numbered differently would mean
            counting columns twice.

            Parked styles are left out, as they are on the layout sheet: a
            style with no position has no column to be priced in. */}
        {sheet === 'pricing' && groups.map((g) => (
          <section className="card mx-sheet" key={g.name}>
            <div className="mx-layout-head">
              <h3 className="card-title">{g.name}</h3>
              <span className="result-count">{g.items.length} styles</span>
            </div>
            <div className="pmx-grid">
              {g.items.map((r) => (
                <PriceCard
                  key={r.id}
                  style={r}
                  index={g.numbers[r.id]}
                  onEdit={proxies.onEdit}
                  onOpen={proxies.onOpen}
                  // The style's own photo, the same one the Matrix card
                  // shows — so a picture added here turns up there and on
                  // the printed sheet.
                  onPhoto={proxies.onPhoto}
                />
              ))}
            </div>
          </section>
        ))}

        {/* ---------- SY-AV and 000-AV: one picture per COLOUR ----------
            The Matrix Master sheet shows a garment; these show what is
            actually available to sell on a channel, which is a colour.
            Columns are styles in the sheet's own order and numbering, so a
            column here is the same column there; rows are that style's
            colours on this channel.

            Two sheets, one body: SY-AV and 000-AV ask the same question of
            the two channels, and a colour sold BOTH ways is on both of
            them — they are not two halves of one list.

            Read-only except for the photos. Everything else about a colour
            is edited where it is edited — the Matrix card and the style
            editor — and a third place to change it would be a third place
            to disagree. */}
        {av && groups.length > 0 && (
          <section className="card card-pad sy-head">
            {shoot ? (
              <CheckBox label="Only the ones still to shoot"
                checked={shootLeft} onChange={setShootLeft}
                title={'A colour with no photograph of its own. The first'
                  + ' colour of a style counts the style photo as its own,'
                  + ' because that is the one the team shoots.'} />
            ) : (
              <CheckBox label="Show colours with no channel recorded"
                checked={syUnset} onChange={setSyUnset}
                title={'A colour with no channel has not been said to sell on'
                  + ` ${AV_LABEL[av]}. Every imported colourway is in that`
                  + ' state until the channels are filled in.'} />
            )}
          </section>
        )}

        {av && groups.map((g) => {
          const cols = g.items
            .map((r) => ({
              row: r,
              // Already narrowed by the server (channel=sy|000), so
              // this is the row's colours as they come. The only cut
              // left is the shoot sheet's, which is about photos.
              colours: (r.colorways || []).filter((c) => (
                // On the shoot sheet, the ones with no photograph — which
                // is the same rule the frame below draws by, so what is
                // listed is exactly what comes up empty.
                !shoot || !shootLeft
                || !colorwayPhoto(r.colorway_photos?.[c],
                  c === (r.colorways || [])[0], r.image_path))),
            }))
            .filter((c) => c.colours.length > 0);
          const total = cols.reduce((n, c) => n + c.colours.length, 0);
          return (
            <section className="card mx-sheet" key={g.name}>
              <div className="mx-layout-head">
                <h3 className="card-title">{g.name}</h3>
                <span className="result-count">
                  {total} colour{total === 1 ? '' : 's'}
                  {shoot ? (shootLeft ? ' to shoot' : ' in all')
                    : ` on ${AV_LABEL[av]}`}
                  {' · '}{cols.length} of {g.items.length} styles
                </span>
              </div>
              {cols.length === 0 ? (
                <p className="card-sub">
                  {shoot
                    ? `Every colour in ${g.name} has been shot.`
                    : `No colour in ${g.name} is recorded as selling on `
                      + `${AV_LABEL[av]}.`}
                  {!shoot && !syUnset
                    && ' Tick the box above to show the colours whose'
                    + ' channel nobody has filled in yet.'}
                </p>
              ) : (
                <div className="sy-grid">
                  {cols.map(({ row: r, colours }) => (
                    <div className="sy-col" key={r.id}>
                      <div className="sy-num" title={r.name}>
                        {g.numbers[r.id]}
                      </div>
                      {colours.map((c) => {
                        // The style's own photo is the FIRST colour's
                        // photo — see colorwayPhoto. First in the style's
                        // list, not first on this sheet: the SY filter can
                        // drop the real first colour off the top.
                        const src = colorwayPhoto(
                          r.colorway_photos?.[c],
                          c === (r.colorways || [])[0],
                          r.image_path);
                        const ownShot = !!r.colorway_photos?.[c];
                        // Said by the colour, or said by the style on its
                        // behalf — a colour of a one-channel garment has
                        // nowhere else to go. Only a colour nobody has
                        // placed at all is marked unrecorded.
                        const said = effectiveChannel(
                          r.colorway_channels?.[c], r.whs_channel);
                        return (
                          <figure className="sy-cell" key={c}>
                            {/* The Matrix card's frame, cell-sized: a
                                single click opens the photo, a double-click
                                opens the style, and the Add button appears
                                on hover. The frame itself is not that
                                button — a single click anywhere on a photo
                                opening a file dialog is a dialog nobody
                                asked for. */}
                            <div className="sy-shot can-open"
                              title={[src && 'Click to see the photo',
                                      `double-click to open ${r.name}`]
                                .filter(Boolean).join(' · ')}
                              {...peek.frame(
                                src && { src, label: `${r.name} · ${c}` },
                                () => proxies.onOpen(r))}>
                              {src
                                ? <img src={src} alt={`${r.name} in ${c}`}
                                    loading="lazy" decoding="async" />
                                : (
                                  <span className="sy-empty">
                                    <Shirt size={28} strokeWidth={1.3} />
                                  </span>
                                )}
                              <button type="button" className="sy-add"
                                title={ownShot
                                  ? `Replace the photo of ${r.name} in ${c}`
                                  : `Add a photo of ${r.name} in ${c}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  syTarget.current = { style: r, colour: c };
                                  syFileRef.current?.click();
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}>
                                <ImagePlus size={12} />
                                {/* What it does to THIS COLOUR, not what
                                    is on screen: the first colour shows
                                    the style's photo and still has none of
                                    its own. */}
                                {ownShot ? 'Replace' : 'Add photo'}
                              </button>
                            </div>
                            <figcaption>
                              {/* Opens the style, like the frame above
                                  it. The colour below is not a link to
                                  anything. */}
                              <span className="sy-style can-open"
                                title={`Double-click to open ${r.name}`}
                                onDoubleClick={() => proxies.onOpen(r)}>
                                {r.name}
                              </span>
                              <span className="sy-color">{c}</span>
                              {/* Said so, or merely not ruled out. The
                                  sheet never passes the second off as the
                                  first. */}
                                              {!shoot && !said && (
                                <span className="sy-unsaid">channel not set</span>
                              )}
                            </figcaption>
                          </figure>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {/* One input for the whole sheet; the cell that opened it is in a
            ref. One per frame is a thousand hidden inputs on a full
            season, and they all do the same thing. */}
        {av && (
          <input ref={syFileRef} type="file" accept="image/*" hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              const at = syTarget.current;
              e.target.value = '';
              syTarget.current = null;
              if (f && at) addColorwayPhoto(at.style, at.colour, f);
            }} />
        )}

        {/* The photo, opened — one viewer for every cell on the sheet. */}
        {peek.shot && <PhotoViewer {...peek.shot} onClose={peek.close} />}

        {av && season && groups.length === 0 && (
          <section className="card card-pad">
            <p className="card-sub">
              {shoot ? 'Nothing to shoot' : `Nothing on ${AV_LABEL[av]}`}
              {' here yet — no styles in '}{season}
              {collection ? ` · ${collection}` : ''}.
            </p>
          </section>
        )}

        {sheet === 'pricing' && season && groups.length === 0 && (
          <section className="card card-pad">
            <p className="card-sub">
              Nothing to price here yet — no styles in {season}
              {collection ? ` · ${collection}` : ''}.
            </p>
          </section>
        )}

        {/* ------------------------------------------------------------
            The TBD tray is hidden — 1 Dec 2026. It hovered over the
            sheet at the top right, holding styles that have no block
            yet so they are one short drag from one. Asked for off the
            screen: there is nothing parked in the seasons being worked
            on, so it was a panel over the cards saying "nothing here".

            Nothing else changed: parked styles still load (`parked`
            above), they are simply not shown. Uncomment to put it back
            — but it will want a home that is not on top of the sheet,
            which is what the Legend below just stopped doing.

        {sheet === 'master' && tab === 'layout' && season && (
          <TbdTray
            items={parked}
            collection={collection}
            season={season}
            busy={creating || !collection}
            onAdd={addParked}
            onDelete={deleteStyle}
            onDragStart={setDragging}
            onDragEnd={() => { setDragging(null); setOver(null); }}
          />
        )}
            ------------------------------------------------------------ */}

        {/* Rendered once for the page, not once per block: it is a modal, and
            one per collection would be fifty identical dialogs in the tree
            waiting for a flag that only one of them can have. */}
        {importInto && season && (
          <ImportStyle
            season={season}
            collection={importInto}
            onClose={() => setImportInto(null)}
            onImported={(made, from) => {
              setImportInto(null);
              toast?.(`${made.name} imported from ${from.season}`
                      + ` and linked as the same garment`, 'success');
              refresh();
            }}
          />
        )}

      </main>
    </>
  );
}
