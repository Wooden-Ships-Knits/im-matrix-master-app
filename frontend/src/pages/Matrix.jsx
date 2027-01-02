import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  useSyncExternalStore } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CirclePlus, ClipboardList, TextSearch, ListChecks, Printer, RotateCcw, Plus, Trash2, Check, X, Palette, SwatchBook, Filter, ImagePlus, Shirt, GripVertical, Undo2, Minus, FoldHorizontal, UnfoldHorizontal } from 'lucide-react';
import { CheckBox, CheckBoxMenu, ConfirmDialog, Field, useToast }
  from '../components/ui.jsx';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import { channelCrossings, effectiveChannel, warehouseKept } from '../channel.js';
// ⌘Z. The stack is the app's, not this page's — see undo.js. This board was
// where it started, and it still records the most steps.
import { forget, record, snapshot, subscribe, undoLast } from '../undo.js';
// What a cell says, how two cells order, and which rows a set of
// answers keeps. Out of this page since the bar went on all six
// sheets and Sales Historical started asking the same questions.
import { cellText, compare, passesFilters, valuesFor, wordsOf } from '../attrs.js';
import { readSeason, writeSeason, useSeason, seasonName } from '../season.js';
import { colorwayPhoto } from '../photo.js';
// How one style's colours are shared out down short columns, so a
// style with nine of them is not one tall column beside a row of
// stubs with a sideways scrollbar under the lot.
import { PER_COLUMN, spread } from '../lanes.js';
import {
  MAX_PER_ROW, fullFor, numberOf, placesIn, placesOf, putInRow, resized, rowsOf,
} from '../placement.js';
import { AV_ORDER_KEY, avOrdered, avPlaced, moved, reseated } from '../avorder.js';
// Mercer, cotton or grassy, and chunky or 1 ply — all four read off
// the style's name, which is the only place any of them is written.
import { YARN_LABEL, yarnBadge, yarnKept, plyBadge, yarnKindsFor } from '../yarn.js';
// A colour the team has not settled on. Written into the colour's own
// name, in three different shapes — see tbd.js.
import { isTbd } from '../tbd.js';
// Deleting a style is the style panel's job, and the panel is the
// operator's since 9 Dec 2026. The Attributes grid is the second place a
// style can be removed from, so it asks the same question.
import { canAddStyle, canConfirm, canEditMatrix, canEditPanel, canWrite, readSession } from '../session.js';
// The two pens that take a colour off SY — kept in step with
// SY_STOPPED_PENS in backend/app/repo.py, which is what drops them
// from the sheet in the first place.
import { stoppedForSy } from '../systop.js';
// The same card the printed sheet draws, so what is arranged here is
// what comes out of the printer.
import CardChange, { ASKED_FIRST } from '../sections/CardChange.jsx';
import SheetCard, { ATTRIBUTES, DEFAULT_ROWS, COLORWAY_ZONES, MARK_KEYS, RepeatDots, byZone, cardsOf,
  isSplit, nameOn, numberCards, partNumber, rowMainRows, zoneOf } from '../sections/SheetCard.jsx';
import AddStyle from '../sections/AddStyle.jsx';
import ImportStyle from '../sections/ImportStyle.jsx';
import PriceCard from '../sections/PriceCard.jsx';
import Wordmark from '../components/Wordmark.jsx';
import TbdTray from '../sections/TbdTray.jsx';
import CxlBlock from '../sections/CxlBlock.jsx';
import BulkEdit from '../sections/BulkEdit.jsx';
import ApproveRepeats from '../sections/ApproveRepeats.jsx';
import SeasonLock from '../sections/SeasonLock.jsx';
import RepText from '../sections/RepText.jsx';
import { useView } from '../view.js';
import { serverText } from '../i18n/index.js';
import LegendKey, { markFill, markRing, MARK_LOOKUP }
  from '../sections/LegendKey.jsx';
// The scratch board moved to the front door on 7 Dec 2026. It is not a
// view of a sheet — nothing on it writes to a style — and sitting above
// every sheet it pushed the thing the page is for down the screen.
import { useLevelRules } from '../levelrules.js';
import { OtherTagsPanel } from '../sections/OtherTags.jsx';
import ShootSheet, { ShootPanel, needsShot, shotOf } from '../sections/ShootSheet.jsx';
import { NO_SHOOT_ASKED, SHOOT_MODELS, SHOOT_MORE, SHOOT_PLANS, isPlanned, planOf, samePlan,
  shootAsked } from '../shoot.js';
import ColumnFilter from '../components/ColumnFilter.jsx';
import AttrFilter from '../components/AttrFilter.jsx';
import TickPill from '../components/FilterPill.jsx';
import WarehousePill from '../components/WarehousePill.jsx';
import BodyTypePill from '../components/BodyTypePill.jsx';
import { bodyKept } from '../bodytype.js';
import { NEW_REPEAT, newRepeatKept } from '../newrepeat.js';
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
 * One style's row on the Attributes grid, memoised.
 *
 * Read only. The grid is what a table is good for — a season's attributes
 * side by side, sorted and filtered, 313 rows of it — and the typing happens
 * in the style editor's Index Matrix section, which is the one place these
 * fields are entered. The style name opens that editor.
 *
 * 313 rows x (fields + 1) cells, so the memo stays: every prop is primitive
 * or identity-stable (the row object is replaced only when patched;
 * onDelete is the page's stable proxy; `fields` is fetched-once state), so
 * the shallow compare holds and a search keystroke re-renders nothing here
 * at all.
 */
const AttrRow = memo(function AttrRow({ r, fields, confirming,
                                        onDelete, onAskDelete, onKeepIt,
                                        mayDelete = true }) {
  return (
    <tr>
      <th scope="row" className="chk-style">
        <Link to={`/edit/${r.id}`}>{r.name}</Link>
        <span className="chk-code">{r.style_code}</span>
      </th>
      {fields.map((f) => (
        <td key={f.key} className={`mx-read${f.numeric ? ' num' : ''}`}
          title={f.label}>
          {f.key === 'other_tags' ? cellText(r, f.key) : r[f.key] ?? ''}
        </td>
      ))}

      {/* Removing a style takes its colourways, sizes, sales
          and checklist ticks with it, so it asks first. The
          confirm replaces the button on the row that asked,
          rather than a dialog that has to name the style
          again. */}
      <td className="mx-del-col">
        {!mayDelete ? null : confirming ? (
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
// Shoot was hidden from 23 Dec 2026 to 2 Jan 2027, when it came back as the
// workbook has it (ShootSheet.jsx).
const SHEETS = ['master', 'pricing', 'syav', '000av', 'shoot', 'rep'];

// The sheets of one colour per frame. Two of them ask which channel the
// colour sells on. Shoot asks nothing — a garment is photographed in a
// colour whoever it is going to be sold to — and has a body of its own.
//
// Placement ('rep', and Sales Rep until 28 Dec 2026) is a third of the AV
// sheets' body: the colours above the thin black rule on the Matrix card, the ones the
// reps carry. It asks no channel either, and reads the bands the card draws
// (byZone). It is what Paola lays the line sheet out from, "just an image and
// a name", so nothing else is drawn on it.
const AV_OF = { syav: 'sy', '000av': '000', shoot: 'all', rep: 'rep' };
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
 *
 * It is also where the thin black rule is pulled level across each row —
 * see levelrules.js. The grid is the only thing that knows which cards end
 * up beside which.
 */
function SheetGrid({ children }) {
  const ref = useRef(null);
  const [columns, setColumns] = useState(0);
  useLevelRules(ref);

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
 * checklist chips (P, S, C-PB, SW-S/P, SW-R) and the attribute rows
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
const BLOCKS_VERSION = 3;

/** The attribute rows a card can carry, for checking a stored choice. */
const ATTR_KEY = new Set(ATTRIBUTES.map((a) => a.key));

/** A stored choice without the rows a card no longer has. Null, which is all of
 *  them, when every row is in it; the usual ones when none it asked for is left. */
const keptRows = (keys) => {
  const kept = keys.filter((k) => ATTR_KEY.has(k));
  if (kept.length === ATTR_KEY.size) return null;
  return kept.length || !keys.length ? kept : DEFAULT_ROWS;
};

const readBlocks = () => {
  try {
    const raw = window.localStorage.getItem(BLOCKS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      checklist: parsed?.checklist !== false,
      details: parsed?.details !== false,
      // null is all of them. A stored list is filtered against the card's
      // own keys, so a renamed or dropped attribute cannot leave somebody
      // with a sheet that is missing a row for no reason they can see.
      //
      // A choice kept from before the sheet opened on DEFAULT_ROWS (28 Dec
      // 2026) is let go once, so every browser starts from the four that
      // were asked for. What is picked after that is kept, all of them too.
      // A list from before Other was a row (version 2) gets it once.
      detailKeys: !(parsed?.v >= 2) ? DEFAULT_ROWS
        : Array.isArray(parsed.detailKeys)
          ? keptRows([...parsed.detailKeys,
            ...(parsed.v === 2 && parsed.detailKeys.length ? ['other_tags'] : [])])
          : null,
      editing: parsed?.editing !== false,
      notes: parsed?.notes !== false,
      colorways: parsed?.colorways !== false,
    };
  } catch {
    return {
      checklist: true, details: true, detailKeys: DEFAULT_ROWS, editing: true, notes: true,
      colorways: true,
    };
  }
};

const writeBlocks = (value) => {
  try { window.localStorage.setItem(BLOCKS_KEY, JSON.stringify({ ...value, v: BLOCKS_VERSION })); }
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
  const [colorwayTags, setColorwayTags] = useState([]);
  // What this season's hand marks mean. {} is the ordinary answer: no
  // season has been explained yet, and the marks still draw.
  const [markNotes, setMarkNotes] = useState({});
  // The mark the pointer is over: { keys, x, y }. One popup for the whole
  // sheet, because .sheet-card clips its contents.
  const [markPeek, setMarkPeek] = useState(null);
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
  // Attributes is the same season as a table, for reading across styles
  // rather than down one; it is reached by asking for it, in the tab bar
  // or with ?tab=grid. Neither tab types an attribute: that is the style
  // editor's Index Matrix section, one style at a time.
  const [tab, setTab] = useState(params.get('tab') === 'grid' ? 'grid' : 'layout');
  // What each card carries on the Layout tab — see BLOCKS_KEY above.
  const [blocks, setBlocks] = useState(readBlocks);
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
  const rep = av === 'rep';
  // The two sheets that ask about a channel, SY-AV and 000-AV. Shoot and
  // Placement carry every channel's colours.
  const channelSheet = av === 'sy' || av === '000';
  // Rep Color as photos or as text (29 Dec 2026), kept in the address.
  const [asText, setAsText] = useState(() => params.get('view') === 'text');
  const repText = av === '000' && asText;
  // Its photos say the colour alone: the style is named once, over them
  // (30 Dec 2026: "we dont have to restate the name of the style").
  const nameOnce = av === '000' && !asText;
  // The row field this sheet arranges by, or null where the sheet has no
  // order of its own (Master, Pricing, Shoot). Having it as a key rather
  // than a flag is what lets one sort and one mover serve all three.
  const avKey = AV_ORDER_KEY[sheet] || null;
  // The Shoot sheet's own three filters, and the picture being marked.
  const [shootFilter, setShootFilter] = useState(NO_SHOOT_ASKED);
  const [shootOf, setShootOf] = useState(null);
  // Seven tabs are wider than a tablet: the one that is open is brought in.
  useEffect(() => {
    const bring = () => document.querySelector('.mx-sheets .tab.on')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    bring();
    // And again in the app's own letters, which are wider.
    document.fonts?.ready.then(bring);
  }, [sheet, !rows]);
  const shootPick = (key) => (keys) => setShootFilter((was) => ({ ...was, [key]: keys }));

  // SY-AV only. A colour pencilled blue (discontinued for SY) or red (held
  // for SY) is not for sale, so it is off the availability sheet — which is
  // the whole point of the mark. Shown when this asks, because a hold that
  // cannot be seen cannot be released.
  const [syStopped, setSyStopped] = useState(false);
  // Which yarns the sheet is showing. Empty is all of them — see
  // yarnKept. Not kept in the URL and not saved: it is a way of
  // reading the season you are already on, like the search box,
  // and a filter that outlives the visit is a filter that greets
  // the next person with two thirds of the book missing.
  const [yarns, setYarns] = useState([]);
  // Which warehouses, the same way. SY-AV and 000-AV already ARE the answer
  // to that question, so the pill is not drawn there and does not count:
  // a filter that cannot be seen must not be narrowing the sheet.
  const [warehouses, setWarehouses] = useState([]);
  const whsAsked = channelSheet ? null : warehouses;
  // And which garments: cardigans, crewnecks, V-necks. On every sheet.
  const [bodies, setBodies] = useState([]);
  // And whether it ran before: the NEW or EXACT REPEAT on its card.
  const [runs, setRuns] = useState([]);
  // One file input for the whole sheet, and the cell that opened it.
  // One per frame would be a thousand hidden inputs on a full season.
  const syFileRef = useRef(null);
  const syTarget = useRef(null);
  // One viewer for the whole sheet, for the same reason as the one input: a
  // cell is about 120px and these sheets are read to compare colours.
  const peek = usePhotoPeek();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  /**
   * The way back out of a misdrag on an availability sheet.
   *
   * A drag is press, move, release, so an accidental one is rare — but it
   * is silent when it happens, and a card that has quietly moved three
   * places is the kind of thing nobody notices until the sheet is printed.
   *
   * Each entry is one whole block as it stood BEFORE an arrangement, newest
   * last: { collection, ids, wasPlaced }. `wasPlaced` is what makes undoing
   * the FIRST drag correct — the block was following the Matrix Master then,
   * so putting it back means nulling, not writing today's Master numbers in.
   *
   * In memory, and only for this visit. It is an "oops", not a history: a
   * stack that survived a reload would be offering to undo something the
   * person stopped thinking about hours ago, and a stack kept on the server
   * would be a second opinion about the order for everyone else.
   */
  // The stack itself lives in undo.js, so ⌘Z and the block's own Undo
  // button are reading one list rather than two that can disagree.
  const { steps: undoSteps } = useSyncExternalStore(subscribe, snapshot);
  // A different sheet, season or collection is a different set of blocks,
  // and an entry from the last one would be an Undo button that moved cards
  // the person never touched.
  useEffect(() => { forget(); }, [sheet, season, collection]);

  useEffect(() => {
    // Not swallowed: with meta missing the Season select renders only
    // "Choose a season…" with zero options and the page is a dead end that
    // looks like an empty database. Say what actually happened.
    api.meta().then(setMeta)
      .catch((e) => toast?.(e.message || 'Could not load the season lists — reload the page', 'error'));
  }, []); // eslint-disable-line
  useEffect(() => { api.matrixFields().then(setFields).catch(() => setFields([])); }, []);
  useEffect(() => { api.checklistSteps().then(setSteps).catch(() => setSteps([])); }, []);
  useEffect(() => {
    api.colorwayTags().then(setColorwayTags).catch(() => setColorwayTags([]));
  }, []);

  // Per season, because the meaning is: "purple" in one season is not what
  // it meant in the last. Cleared while the next season's answer is in
  // flight, so a popup cannot show the old season's words.
  useEffect(() => {
    setMarkNotes({});
    if (!season) return undefined;
    let live = true;
    api.markNotes(season)
      .then((got) => { if (live) setMarkNotes(got || {}); })
      .catch(() => { /* the marks still draw; only the why is missing */ });
    return () => { live = false; };
  }, [season]);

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
                                ['sheet', sheet === 'master' ? '' : sheet],
                                ['view', repText ? 'text' : '']]) {
      if (value) next.set(key, value); else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [season, collection, tab, sheet, repText]);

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
      ...(AV_OF[sheet] === 'sy' || AV_OF[sheet] === '000'
        ? { channel: AV_OF[sheet],
            ...(syStopped ? { with_stopped: true } : {}) }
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
  useEffect(() => { load(); },
    [season, collection, sheet, syStopped]); // eslint-disable-line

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
    const placed = yarnKept((rows || []).filter((r) => !r.matrix_parked), yarns);
    const here = newRepeatKept(bodyKept(warehouseKept(placed, whsAsked), bodies), runs);
    return q ? here.filter((r) => matches(r, q)) : here;
  }, [rows, query, yarns, whsAsked, bodies, runs]);

  // The tray narrows with the sheet. A yarn filter that emptied the
  // grid and left forty cotton styles waiting beside it would be the
  // page disagreeing with itself about what is being looked at.
  const parked = useMemo(() => {
    const q = query.trim().toLowerCase();
    const waiting = yarnKept((rows || []).filter((r) => r.matrix_parked), yarns);
    const here = newRepeatKept(bodyKept(warehouseKept(waiting, whsAsked), bodies), runs);
    return q ? here.filter((r) => matches(r, q)) : here;
  }, [rows, query, yarns, whsAsked, bodies, runs]);

  const columns = useMemo(
    () => [
      { key: 'name', label: 'Style' },
      ...fields.map((f) => ({ key: f.key, label: f.label, numeric: f.numeric })),
    ],
    [fields],
  );

  const passes = (r, except = null) => passesFilters(r, colFilters, except);

  const gridRows = useMemo(() => {
    const out = shown.filter((r) => passes(r));
    if (!colSort) return out;
    // A copy: `shown` is memoised and feeds the Layout tab, which must keep
    // the saved arrangement whatever this grid is sorted by.
    return [...out].sort(
      (a, b) => compare(cellText(a, colSort.key), cellText(b, colSort.key), colSort.dir));
  }, [shown, colFilters, colSort]);

  // What each column still has to offer, counted the way a spreadsheet
  // counts it — see valuesFor.
  const colOptions = useMemo(() => valuesFor(shown, columns, colFilters),
    [shown, colFilters, columns]);

  const filterCount = Object.values(colFilters).filter(Boolean).length;
  const clearColumns = () => { setColFilters({}); setColSort(null); };
  // The X at the end of the pills: every pill on the row, not the columns
  // alone. The search beside them is not one of them and stays.
  const clearFilters = () => {
    clearColumns(); setYarns([]); setWarehouses([]); setBodies([]); setRuns([]);
    setShootFilter(NO_SHOOT_ASKED);
  };

  const setColumnFilter = (key, kept) => setColFilters((was) => {
    const next = { ...was };
    // Deleted rather than set to null, so `filterCount` and `passes` both
    // read "no filter" off the same fact.
    if (kept === null) delete next[key]; else next[key] = kept;
    return next;
  });

  const headFilter = (c) => {
    const f = colFilters[c.key];
    return (
      <ColumnFilter
        label={c.label}
        values={colOptions[c.key] || []}
        // Ticks can only draw a list of values. A CONTAINS filter from
        // the bar is named in the panel instead — see ColumnFilter.
        selected={Array.isArray(f) ? f : null}
        contains={wordsOf(f).has}
        without={wordsOf(f).not}
        onContains={() => setColumnFilter(c.key, null)}
        onChange={(kept) => setColumnFilter(c.key, kept)}
        sort={colSort?.key === c.key ? colSort.dir : null}
        onSort={(dir) => setColSort(dir ? { key: c.key, dir } : null)}
      />
    );
  };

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

  // `track` false is the undo of a cell calling the same writer. One
  // writer, so the optimistic value, the race guard and the revert cannot
  // drift apart — and the step is not recorded a second time, which would
  // leave ⌘Z toggling the cell for ever.
  const save = async (row, key, value, track = true) => {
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
      // Recorded once the server has it. A write that failed has already
      // been put back on screen, so there is nothing to take back.
      if (track) {
        const named = columns.find((c) => c.key === key)?.label
          || { matrix_split: 'Split', needs_photo: 'NEED NEW PHOTO', photo_tbd: 'TBD',
            photo_extend: 'Extend' }[key] || key;
        record(`${row.name} · ${named}`,
          () => save({ id: row.id, name: row.name, [key]: value }, key, before, false),
          null, null,
          () => save({ id: row.id, name: row.name, [key]: before }, key, value, false));
      }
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
    // The whole block, not the cards on screen: the search and the
    // filters each hide some, and numbering only the rest would
    // leave the hidden ones on their old numbers, mixed in among the new.
    // The block as it stood is also what ⌘Z puts back.
    const was = blockOf(collectionName).map((r) => r.id);
    let ids = moved(was, fromId, toId);
    if (!was.includes(fromId)) {
      // Dragged out of the tray: it has no position to move from, so it is
      // inserted rather than shuffled. setMatrixOrder clears matrix_parked
      // for everything it numbers, which is what takes it out of the tray.
      // A card of another collection is refused, as moved() refuses it.
      const incoming = (rows || []).find((r) => r.id === fromId);
      const to = was.indexOf(toId);
      if (!incoming?.matrix_parked || to < 0) return;
      ids = [...was.slice(0, to), fromId, ...was.slice(to)];
    }
    if (ids === was) return;              // dropped on itself, or not ours

    // Shown straight away, then confirmed. The whole block is sent, so the
    // server never has to work out what the screen meant by "third".
    // matrix_parked is cleared here as well as on the server: leaving it set
    // would draw the style in the grid and in the tray at the same time.
    setRows((prev) => reseated(prev, ids).map((r) => (
      r.id === fromId && r.matrix_parked ? { ...r, matrix_parked: false } : r)));
    try {
      await api.setMatrixOrder(ids);
      // Through refresh rather than a second optimistic reorder: putting a
      // block back is rare, and a reorder written twice in two places is
      // the thing that moves cards twice.
      record(`the move in ${collectionName}`,
        async () => { await api.setMatrixOrder(was); refresh(); },
        { collection: collectionName }, null,
        async () => { await api.setMatrixOrder(ids); refresh(); });
    } catch (err) {
      toast?.(err.message || 'Could not save the order', 'error');
      refresh();
    }
  };

  // Every unparked style of one collection, whatever the sheet is drawing.
  //
  // The AV grid shows a subset three ways over: the server drops styles
  // with no colour on this channel, the search drops more, the column
  // filters drop more again. Renumbering only what is on screen would
  // leave the rest holding positions from before, and the next load would
  // sort the two sets against each other — so a filtered drag would quietly
  // rearrange cards nobody could see. The whole block is written instead,
  // and the hidden cards keep the places they already had.
  const blockOf = (collectionName) => (rows || []).filter(
    (r) => !r.matrix_parked
      && (r.collection || 'No collection') === collectionName);

  // Twenty deep. Far more than anybody walks back by hand, and small enough
  // that it is plainly a few clicks of regret rather than a document history.
  // What the block was, and the one call that puts it back. `wasPlaced` is
  // what makes undoing the FIRST drag correct — the block was following the
  // Matrix Master then, so putting it back means nulling, not writing
  // today's Master numbers in. The collection travels as meta because this
  // page draws its own Undo button, on the block the move happened in.
  const remember = (collection_, ids, wasPlaced, next = null, nextPlaced = true) => record(
    `the move in ${collection_}`,
    () => writeAv(ids, wasPlaced, 'Could not undo that'),
    { collection: collection_ }, null,
    next ? () => writeAv(next, nextPlaced, 'Could not do that again') : null);

  /**
   * Drag a card on SY-AV or 000-AV.
   *
   * Writes that sheet's own order and nothing else. The Matrix Master is
   * the running order the team agreed on; arranging a photo session does
   * not get to rewrite it, which is why this is not `move` with a flag.
   */
  /**
   * Write one block's order on this sheet: on screen first, then to the
   * server. `placed` false clears instead, which is how a block goes back
   * to following the Matrix Master.
   *
   * One writer for the drag, the reset and the undo, so the three cannot
   * drift apart on the thing that is easy to get wrong — what the optimistic
   * update puts in the rows, which has to be exactly what the next load
   * will fetch, or the cards move twice.
   */
  const writeAv = async (ids, placed, whenWrong) => {
    const rank = new Map(ids.map((id, i) => [id, i + 1]));
    setRows((prev) => (prev || []).map((r) => (rank.has(r.id)
      ? { ...r, [avKey]: placed ? rank.get(r.id) : null } : r)));
    try {
      await api.setAvOrder(sheet, ids, !placed);
    } catch (err) {
      toast?.(err.message || whenWrong, 'error');
      refresh();
    }
  };

  const moveAv = async (collectionName, fromId, toId) => {
    if (!avKey || fromId === toId) return;
    const block = blockOf(collectionName);
    const was = avOrdered(block, avKey).map((r) => r.id);
    const ids = moved(was, fromId, toId);
    if (ids === was) return;              // dropped on itself, or not ours
    // Remembered before anything moves, and remembered as it WAS — including
    // whether the block had been arranged at all, which is what undoing the
    // very first drag needs to know.
    remember(collectionName, was, avPlaced(block, avKey), ids, true);
    await writeAv(ids, true, 'Could not save the order');
  };

  /**
   * Put one block back to following the Matrix Master on this sheet.
   *
   * Nulls, not a rewrite into Master order: null IS "follow the Master", so
   * a block that is cleared goes on following it as the Master changes.
   * Copying today's Master numbers across would freeze them instead.
   */
  const resetAv = async (collectionName) => {
    if (!avKey) return;
    const block = blockOf(collectionName);
    if (!block.length) return;
    // Undoable too. Putting a block back is one click and throws away every
    // arrangement in it, which is the most expensive thing on this sheet to
    // do by accident.
    remember(collectionName, avOrdered(block, avKey).map((r) => r.id), true,
      block.map((r) => r.id), false);
    await writeAv(block.map((r) => r.id), false, 'Could not clear the order');
  };

  /**
   * Write one block of Placement: the Matrix Master's order, and how many
   * each row holds. On screen first, like the other orders. One writer for
   * the change and for taking it back.
   */
  const writePlacement = async (name, ids, sizes) => {
    setRows((prev) => reseated(prev, ids).map((r) => (
      r.collection === name ? { ...r, placement_rows: sizes } : r)));
    try {
      await api.setPlacement(season, name, ids, sizes);
    } catch (err) {
      toast?.(err.message || 'Could not save the order', 'error');
      refresh();
    }
  };

  // The styles of a block that Placement draws, whatever the filters hide:
  // a row is full or not by what is in it, not by what is being looked at.
  const placedOf = (name) => blockOf(name)
    .filter((r) => byZone(r).sample.length > 0).map((r) => r.id);

  const changePlacement = (name, ids, sizes) => {
    const block = blockOf(name);
    const was = block.map((r) => r.id);
    const wasSizes = block[0]?.placement_rows || null;
    // `ids` are the ones Placement draws. The rest of the block keeps its
    // places on the Matrix Master, between the ones that moved.
    const all = reseated(block, ids).map((r) => r.id);
    record(`the move in ${name}`, () => writePlacement(name, was, wasSizes),
      { collection: name }, null, () => writePlacement(name, all, sizes));
    writePlacement(name, all, sizes);
  };

  /**
   * Extend on a Placement box or a Rep Color style: twice as wide, so a front
   * and a back in one picture are drawn as big as the other sweaters. The same
   * box as Extend behind the camera on the Matrix card. On Placement, which
   * gives its `ids`, a full row is not pushed over: the person makes the room,
   * by the row's own number.
   */
  const extendPhoto = (row, ids, sizes, wide) => {
    if (row.locked) {
      toast?.(`${row.name} is locked. Unlock it to change it.`, 'error');
      return;
    }
    const full = !ids || row.photo_extend ? -1 : fullFor(ids, sizes, row.id, wide);
    if (full >= 0) {
      toast?.(`Row ${full + 1} is full. An extended picture takes two places,`
        + ' so reduce the number of the row first.', 'error');
      return;
    }
    save(row, 'photo_extend', String(!row.photo_extend));
  };

  /** The button beside the block head. ⌘Z runs the same step. */
  const undoAv = async () => {
    const label = await undoLast();
    if (label) toast?.(`Undone — ${label}`);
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

  // The pen colour on a colourway name. Shown straight away, then confirmed
  // by the server's echo.
  const markColour = async (style, colour, mark, track = true) => {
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
      if (track) {
        record(`the pen on ${colour}`,
          () => markColour({ id: style.id, colorway_marks: { [colour]: mark } },
            colour, before, false),
          null, null,
          () => markColour({ id: style.id, colorway_marks: { [colour]: before } },
            colour, mark, false));
      }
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

  /**
   * Show this part of a photo: the style's, or one colour's own. `was` is
   * the crop before it, null being the whole photo. Every save is a new
   * file, so taking it back has to name the newest one.
   */
  const cropPhoto = async (style, colour, photo, box, was) => {
    let now = photo;
    const put = async (b) => {
      const { image_path: path } = await api.cropPhoto(style.id, { photo: now, color: colour, box: b });
      now = path;
      patchRow(style.id, (r) => (colour
        ? { ...r, colorway_photos: { ...(r.colorway_photos || {}), [colour]: path } }
        : { ...r, image_path: path }));
    };
    try {
      await put(box);
      record(`the crop of ${style.name}`, () => put(was), null, null, () => put(box));
      toast?.(box ? `Crop saved for ${style.name}` : `${style.name} shows the whole photo`);
      return true;
    } catch (err) {
      toast?.(err.message || 'Could not save that crop', 'error');
      return false;
    }
  };

  // Moving a colourway between the bands, or within one. Shown straight away
  // and confirmed after — the row is rebuilt from what was dropped, so the
  // card does not blink while the server agrees.
  //
  // A colour carried across the red rule changes channel with it: the band
  // under the rule IS the SY-only list, so a colour sitting there and a pen
  // saying it goes to 000 would be the card contradicting itself. The rule
  // is the server's (repo.channel_for_zone) and so is the answer that is
  // kept — it is worked out here as well only so the pen changes as the
  // row lands instead of a round trip later.
  const arrangeColours = async (style, items, track = true) => {
    const before = {
      colorways: style.colorways,
      colorway_zones: style.colorway_zones,
      colorway_channels: style.colorway_channels,
    };
    const crossed = channelCrossings(
      items, style.colorway_zones, style.whs_channel);
    patchRow(style.id, (r) => ({
      ...r,
      colorways: items.map((x) => x.color),
      colorway_zones: Object.fromEntries(items.map((x) => [x.color, x.zone])),
      colorway_channels: { ...(r.colorway_channels || {}), ...crossed },
    }));
    try {
      const said = await api.arrangeColorways(style.id, items);
      // The server is the one that decided; where it disagrees with the
      // guess above, it wins. Nothing crossed means nothing to reconcile.
      const channels = said?.channels;
      if (channels && Object.keys(channels).length) {
        patchRow(style.id, (r) => ({
          ...r,
          colorway_channels: { ...(r.colorway_channels || {}), ...channels },
        }));
      }
      // Band by band, which is the shape the card sends and the order the
      // server files them in. A colour dragged across the red rule changes
      // which channel it sells on, so this is one of the more expensive
      // things on the sheet to do by accident.
      if (track) {
        const was = COLORWAY_ZONES.flatMap(
          (z) => (before.colorways || [])
            .filter((c) => zoneOf(before, c) === z)
            .map((color) => ({ color, zone: z })));
        record(`the bands on ${style.name}`,
          () => arrangeColours({ id: style.id, name: style.name, ...before },
            was, false));
      }
    } catch (err) {
      patchRow(style.id, (r) => ({ ...r, ...before }));
      toast?.(err.message || 'Could not move that colourway', 'error');
    }
  };

  // The background behind a colourway name. Same shape as the pen above it,
  // against a different field.
  const highlightColour = async (style, colour, value, track = true) => {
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
      if (track) {
        record(`the highlight on ${colour}`,
          () => highlightColour({ id: style.id, colorway_highlights: { [colour]: value } },
            colour, before, false),
          null, null,
          () => highlightColour({ id: style.id, colorway_highlights: { [colour]: before } },
            colour, value, false));
      }
    } catch (err) {
      apply(before);
      toast?.(err.message || 'Could not highlight that row', 'error');
    }
  };

  // How a colour is to be photographed: the Shoot sheet's marks, the same way.
  const planShoot = async (style, colour, plan, track = true) => {
    const before = planOf(style, colour);
    if (samePlan(before, plan)) return;
    const apply = (v) => patchRow(style.id, (r) => {
      const plans = { ...(r.colorway_shoot || {}) };
      if (isPlanned(v)) plans[colour] = v; else delete plans[colour];
      return { ...r, colorway_shoot: plans };
    });
    apply(plan);
    try {
      await api.shootColorway(style.id, colour, plan);
      if (track) {
        const at = (v) => ({ id: style.id, colorway_shoot: { [colour]: v } });
        record(`the shoot marks on ${colour}`,
          () => planShoot(at(plan), colour, before, false), null, null,
          () => planShoot(at(before), colour, plan, false));
      }
    } catch (err) {
      apply(before);
      toast?.(err.message || 'Could not save the shoot marks', 'error');
    }
  };
  // NEED NEW PHOTO on one picture: the first colour's is the style's own.
  const flagShot = async (style, colour, on, track = true) => {
    if (colour === style.colorways?.[0]) { await save(style, 'needs_photo', String(on)); return; }
    const apply = (v) => patchRow(style.id, (r) => {
      const flags = { ...(r.colorway_needs_photo || {}) };
      if (v) flags[colour] = true; else delete flags[colour];
      return { ...r, colorway_needs_photo: flags };
    });
    apply(on);
    try {
      await api.colorwayNeedsPhoto(style.id, colour, on);
      if (track) {
        record(`NEED NEW PHOTO on ${colour}`, () => flagShot(style, colour, !on, false), null, null,
          () => flagShot(style, colour, on, false));
      }
    } catch (err) {
      apply(!on);
      toast?.(err.message || 'Could not save that', 'error');
    }
  };
  const openShoot = (row, colour) => {
    if (row.locked) {
      // The server would refuse it, as for a card's boxes (askChange).
      toast?.(`${row.name} is locked. Unlock it to change it.`, 'error');
      return;
    }
    setShootOf({ row, colour });
  };
  // A photo far down the page is not fetched until it is scrolled to, and
  // would print as an empty frame.
  const [printing, setPrinting] = useState(false);
  const printShoot = async () => {
    setPrinting(true);
    await Promise.all([...document.querySelectorAll('.sh-block img')].map((img) => {
      img.loading = 'eager';
      return img.complete ? null : new Promise((done) => {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    }));
    setPrinting(false);
    window.print();
  };

  // Renaming and adding change the list itself, so both take the row back
  // from the server rather than guessing — the name is the key the pen, the
  // background and the sales figures are all filed under.
  // Rewrite one row in place rather than refetching the season at all. Even a
  // quiet refresh replaces every row object and re-renders forty cards that
  // did not change; this touches the one that did.
  const patchRow = (id, fn) => setRows(
    (prev) => prev.map((r) => (r.id === id ? fn(r) : r)));

  /**
   * Tick or untick one checklist step from a card's chip (22 Dec 2026).
   *
   * The same write as the Checklist page, signed with the account's name
   * rather than a typed one — on this screen everybody is signed in. Shown
   * at once and put back if the server refuses. A second press on the
   * same chip while the first is in flight is dropped, as the Checklist
   * page does, so a double click cannot tick and untick in a race.
   */
  const stepBusy = useRef(new Set());
  const tickStep = async (row, code, on, track = true) => {
    const key = `${row.id}:${code}`;
    if (stepBusy.current.has(key)) return undefined;
    const was = row.steps?.[code] || null;
    if (Boolean(was) === on) return undefined;
    const who = readSession()?.username || null;
    const put = (mark) => patchRow(row.id, (r) => {
      const st = { ...(r.steps || {}) };
      if (mark) st[code] = mark; else delete st[code];
      return { ...r, steps: st };
    });
    stepBusy.current.add(key);
    put(on ? { by: who, at: new Date().toISOString() } : null);
    try {
      const saved = await api.setStep(row.id, code, on, who);
      if (on && saved?.done_at) put({ by: saved.done_by, at: saved.done_at });
      if (track) {
        const named = steps.find((st) => st.code === code)?.label || code;
        const at = { id: row.id, name: row.name };
        record(`${row.name} · ${named}`,
          () => tickStep({ ...at, steps: on ? { [code]: true } : {} }, code, !on, false),
          null, null,
          () => tickStep({ ...at, steps: on ? {} : { [code]: true } }, code, on, false));
      }
      return true;
    } catch (err) {
      put(was);
      toast?.(err.message || 'Could not save that tick', 'error');
      return false;
    } finally {
      stepBusy.current.delete(key);
    }
  };

  /* On the tablet a tick asks first, and says afterwards what was saved
     (29 Dec 2026): a thumb lands on the wrong chip, a mouse seldom does. */
  const tablet = useView() === 'tablet';
  const [stepAsk, setStepAsk] = useState(null);
  const stepName = (code) => {
    const st = steps.find((x) => x.code === code);
    return st ? `${st.short || code} (${serverText(st.label)})` : code;
  };
  const askStep = (row, code, on) => {
    if (tablet) setStepAsk({ row, code, on }); else tickStep(row, code, on);
  };
  const sayStep = async () => {
    const { row, code, on } = stepAsk;
    setStepAsk(null);
    if (await tickStep(row, code, on)) {
      toast?.(on ? `Saved: ${stepName(code)} is done on ${row.name}`
        : `Saved: ${stepName(code)} is not done on ${row.name}`, 'success');
    }
  };

  /**
   * The style lock from a card's corner (22 Dec 2026), the same switch as
   * the style editor's. Locking is one press; unlocking asks first
   * (unlockAsk), as the editor does. Not on the undo stack: ⌘Z taking a
   * lock off would be the one unlock that never asked.
   */
  const [unlockAsk, setUnlockAsk] = useState(null);
  const lockBusy = useRef(new Set());
  /* A click on one of a card's boxes asks before it is saved
     (CardChange.jsx). What is typed, the note and the tag, does not: nobody
     types by mistake. Undo and redo call save() and are not asked either. */
  const [changeAsk, setChangeAsk] = useState(null);
  // The card whose Other tags are open.
  const [tagsOf, setTagsOf] = useState(null);
  const askChange = (row, key, value) => {
    if (!ASKED_FIRST.includes(key)) { save(row, key, value); return; }
    if (row.locked) {
      // The server would refuse it. Said now, not after a yes.
      toast?.(`${row.name} is locked. Unlock it to change it.`, 'error');
      return;
    }
    setChangeAsk({ row, key, value });
  };
  /* The boxes behind the camera, those that changed. One after the other:
     each save answers with the whole card, and of several at once the later answer
     could still be holding an earlier box as it was. */
  const savePhotoStatus = async (row, boxes) => {
    for (const key of ['photo_tbd', 'needs_photo', 'photo_extend']) {
      if (boxes[key] !== !!row[key]) await save(row, key, String(boxes[key]));
    }
  };

  const lockStyle = async (row, on, asked = false) => {
    if (!on && !asked) { setUnlockAsk(row); return; }
    if (lockBusy.current.has(row.id)) return;
    lockBusy.current.add(row.id);
    try {
      const r = await api.setStyleLock(row.id, on);
      patchRow(row.id, (x) => ({ ...x, locked: !!r.locked_at }));
      toast?.(on ? `${row.name} locked` : `${row.name} can be edited again`, 'success');
    } catch (err) {
      toast?.(err.message || 'Could not change the lock', 'error');
    } finally {
      lockBusy.current.delete(row.id);
    }
  };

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

  const renameColour = async (style, colour, name, track = true) => {
    try {
      const saved = await api.renameColorway(style.id, colour, name);
      const to = saved?.color || name;
      // The name is the key the pen, the background and the sales figures
      // are filed under, so renaming it back moves all of them back too —
      // which is why this goes through the same call rather than a patch.
      if (track && to !== colour) {
        record(`the rename to ${to}`,
          () => renameColour({ id: style.id }, to, colour, false),
          null, null,
          () => renameColour({ id: style.id }, colour, to, false));
      }
      patchRow(style.id, (r) => ({
        ...r,
        colorways: r.colorways.map((c) => (c === colour ? to : c)),
        colorway_marks: renameKey(r.colorway_marks, colour, to),
        colorway_highlights: renameKey(r.colorway_highlights, colour, to),
        colorway_shoot: renameKey(r.colorway_shoot, colour, to),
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
  // Read once, like the editor does: the token is in storage and the role
  // on it cannot change while the page is open. The API refuses the delete
  // either way (auth.require_panel_writer) — this is so the bin is not
  // offered to somebody it will answer 403 to.
  const mayDeleteStyle = canEditPanel(readSession());
  /* The bin at the foot of the Matrix Master layout.
   *
   * `binAsk` is the row a card was dropped on it, or null. `binOver` is
   * only whether a drag is currently above it, which is what lights it
   * up — kept apart so the lighting cannot outlive the drag.
   */
  const [binAsk, setBinAsk] = useState(null);

  // The season's deleted styles, asked again after each delete here. They
  // answer the collection picked and the search, as the cards above do.
  const [cxl, setCxl] = useState([]);
  const [cxlAsk, setCxlAsk] = useState(0);
  const showsCxl = sheet === 'master' && tab === 'layout' && !!season;
  useEffect(() => { setCxl([]); }, [season]);
  useEffect(() => {
    if (!showsCxl) return undefined;
    let live = true;
    api.cxl(season).then((got) => { if (live) setCxl(got); })
      .catch((e) => { if (live) toast?.(e.message || 'Could not load CXL', 'error'); });
    return () => { live = false; };
  }, [season, showsCxl, cxlAsk]); // eslint-disable-line
  const cxlShown = cxl.filter((s) => (!collection || s.collection === collection)
    && s.name.toLowerCase().includes(query.trim().toLowerCase()));
  const [binOver, setBinOver] = useState(false);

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
  // yarn lines with it. The server keeps a copy of all of it, which is the
  // CXL block at the foot of the layout.
  const deleteStyle = async (style) => {
    setConfirmDelete(null);
    try {
      await api.deleteStyle(style.id);
      toast?.(`${style.name} moved to CXL`);
      setRows((prev) => prev.filter((r) => r.id !== style.id));
      setCxlAsk((n) => n + 1);
    } catch (err) {
      toast?.(err.message || 'Could not remove that style', 'error');
      refresh();
    }
  };

  // Out of CXL again, with everything it went in with and in its old place.
  const restoreStyle = async (gone) => {
    try {
      const back = await api.restoreStyle(gone.id);
      toast?.(back.left_behind
        ? `${back.name} is restored, except for a few details that no longer fit`
        : `${back.name} is restored`);
      // Its collection may have been made again for it.
      setMeta(await api.meta());
    } catch (err) {
      toast?.(err.message || 'Could not restore that style', 'error');
    }
    setCxlAsk((n) => n + 1);
    refresh();
  };

  const resetOrder = async (group) => {
    // The whole block, hidden cards too — see move().
    const was = blockOf(group.name).map((r) => r.id);
    try {
      await api.setMatrixOrder(was, true);
      refresh();
      // The most expensive thing on this sheet to do by accident: one click
      // throws away every number in the block.
      record(`the reset in ${group.name}`,
        async () => { await api.setMatrixOrder(was); refresh(); },
        { collection: group.name }, null,
        async () => { await api.setMatrixOrder(was, true); refresh(); });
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
    save, markColour, highlightColour, arrangeColours, renameColour, tickStep,
    lockStyle, askChange, askStep,
    addColour, deleteColour, addPhoto, addColorwayPhoto, cropPhoto, move, deleteStyle, navigate,
    dragging, over,
    // Which list a dragged card belongs to is the SHEET's question, not the
    // card's: the same card moves within the Matrix Master on one sheet and
    // within SY-AV's own order on another. Both travel live so a cached
    // handler cannot drop into the sheet it was built on.
    moveAv, avKey,
    // The keyboard shortcut is bound once, for the life of the sheet, so
    // what it does has to be read at the moment it is pressed.
  };
  // ⌘Z itself is bound once for the whole app (components/UndoKeys.jsx).
  // It was bound here first, when the availability sheets were the only
  // screen with anything to take back.

  const proxyRef = useRef(null);
  if (!proxyRef.current) {
    const h = live;
    proxyRef.current = {
      onEdit: (...a) => h.current.save(...a),
      // The Matrix card's own: the same save, with a question first where
      // one click is all it takes. The price cards type, and use onEdit.
      onCardEdit: (...a) => h.current.askChange(...a),
      onTags: (s) => setTagsOf(s),
      onStep: (s, code, on) => h.current.askStep(s, code, on),
      onLock: (s, on) => h.current.lockStyle(s, on),
      // The operator's (MATRIX_WRITERS), like everything else here: the
      // read-only set below turns it off for anybody else.
      onRename: (s, name) => h.current.save(s, 'name', name),
      onChannel: (s, v) => h.current.askChange(s, 'whs_channel', v),
      onMarkColour: (...a) => h.current.markColour(...a),
      onHighlightColour: (...a) => h.current.highlightColour(...a),
      onArrange: (...a) => h.current.arrangeColours(...a),
      onRenameColour: (...a) => h.current.renameColour(...a),
      onAddColour: (...a) => h.current.addColour(...a),
      onDeleteColour: (...a) => h.current.deleteColour(...a),
      onPhoto: (...a) => h.current.addPhoto(...a),
      // The B half of a split card's photo is its reps' colour's own.
      onColourPhoto: (...a) => h.current.addColorwayPhoto(...a),
      onCrop: (...a) => h.current.cropPhoto(...a),
      // Split a style with two reps' colours into two cards, or join it.
      onSplit: (s, on) => h.current.save(s, 'matrix_split', on),
      onOpen: (s) => h.current.navigate(`/edit/${s.id}`),
      // The flask on a card still in ProtoTap opens its form (25 Dec 2026).
      onProto: (s) => h.current.navigate(`/prototap/${s.id}`),
      onDelete: (...a) => h.current.deleteStyle(...a),
    };
  }
  /* Arranging the Matrix is the operator's job, asked for on 10 Dec
     2026. Everybody else READS it — the sheets are how the team sees the
     season, and an editor filling a style's figures in has to find it on
     a sheet first.

     Done by handing the cards NOTHING rather than by a flag they check.
     A card draws a handle because it was given something to call, so a
     proxy object of nulls draws the sheet with no handles at all —
     including handles added to the card later, which a flag threaded
     through twenty props would not cover. `onOpen` stays: opening a
     style is reading, and the editor is where their own job is.

     The API refuses every one of these regardless
     (auth.require_matrix_writer). This is so nothing is offered that
     will answer 403. */
  const mayArrange = canEditMatrix(readSession());
  const readOnlyRef = useRef(null);
  if (!readOnlyRef.current) {
    readOnlyRef.current = Object.fromEntries(
      Object.keys(proxyRef.current).map((k) => [k, null]));
    readOnlyRef.current.onOpen = proxyRef.current.onOpen;
    // Opening a ProtoTap form is reading too.
    readOnlyRef.current.onProto = proxyRef.current.onProto;
  }
  const proxies = mayArrange ? proxyRef.current : readOnlyRef.current;
  const editColors = blocks.editing;
  // Ticking is not arranging: the checklist is everybody's who can write
  // (auth.WRITERS — the API's own rule for a tick), so an editor who may
  // not move a card may still say the spec is done.
  const onStep = canWrite(readSession()) ? proxyRef.current.onStep : null;
  // The lock is the accounts that may delete a style (styles.py, /lock),
  // whatever the Editing switch says: a lock is not arranging the sheet.
  const onLock = canEditPanel(readSession()) ? proxyRef.current.onLock : null;

  /* Picking cards for a bulk edit (BulkEdit.jsx): a Set of style ids while
     it is going on, or null. For the accounts that may repeat a style. Another season is other cards, so it starts again there. */
  const [picks, setPicks] = useState(null);
  const mayRepeat = canEditPanel(readSession()) || canAddStyle(readSession());
  const mayApprove = canConfirm(readSession());
  const pickCard = useCallback((s) => setPicks((was) => {
    const next = new Set(was);
    if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
    return next;
  }), []);
  const stopPicking = useCallback(() => setPicks(null), []);
  useEffect(() => { setPicks(null); }, [season, sheet, tab]);

  // The top of the undo stack, or null. Read once rather than per block:
  // only the collection the last move happened in offers the button.
  const undoable = undoSteps.length ? undoSteps[undoSteps.length - 1] : null;

  // One datalist payload for every card, rebuilt only when a list changes.
  const cardOptions = useMemo(
    () => ({ colorway_tags: colorwayTags }), [colorwayTags]);

  /**
   * One drag-prop object per card, cached by row id and rebuilt only when
   * the row's name or collection changes (the title embeds both). The
   * handlers read the LIVE drag state through the ref, so a cached handler
   * can never act on a stale `dragging`. The isDragging/isOver flags travel
   * as separate primitive props, so a drag re-renders two cards, not 313.
   */
  const dragCache = useRef(new Map());
  const dragFor = (groupName, r) => {
    // Nothing to hide on screen, so it has to be withheld here: a card
    // with no handles is still draggable unless the props stop coming.
    if (!mayArrange) return null;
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
          const h = live.current;
          (h.avKey ? h.moveAv : h.move)(group, h.dragging, id);
          setDragging(null); setOver(null);
        },
      },
    };
    dragCache.current.set(id, { title, obj, group: groupName });
    return obj;
  };


  // Typing shows at once; only leaving the box writes. The field is one
  // row of a table every card on the sheet reads off, so a write per
  // keystroke would be a write per keystroke.
  // What the note said when somebody started typing in it. The typed value
  // is in `markNotes` from the first keystroke, so by the time the box is
  // left the old words are only here.
  const noteWas = useRef(new Map());
  const saveMarkNote = (mark, note, commit, track = true) => {
    if (!noteWas.current.has(mark)) noteWas.current.set(mark, markNotes[mark] ?? '');
    setMarkNotes((prev) => ({ ...prev, [mark]: note }));
    if (!commit) return;
    const was = noteWas.current.get(mark) ?? '';
    noteWas.current.delete(mark);
    api.setMarkNote(season, mark, note)
      .then((all) => {
        setMarkNotes(all || {});
        // ⌘Z inside the box is the box's own undo, and that is the one being
        // asked for. This is for after it has been left.
        if (track && note !== was) {
          record(`the note on ${mark}`, () => saveMarkNote(mark, was, true, false),
            null, null, () => saveMarkNote(mark, note, true, false));
        }
      })
      .catch((e) => toast?.(e.message, 'error'));
  };

  // Identity-stable, for the same reason: this goes to every card, and a
  // handler rebuilt each render would defeat the memo on all 300.
  const showPeek = useCallback((keys, el) => {
    if (!keys?.length || !el) { setMarkPeek(null); return; }
    const r = el.getBoundingClientRect();
    setMarkPeek({ keys, x: r.left + r.width / 2, y: r.bottom + 7 });
  }, []);

  // Joined once rather than per card: the cards are memoised on a shallow
  // compare, so an array built in the loop would re-render all 300 of them
  // on every keystroke in the search box.
  const detailKeys = useMemo(
    () => (blocks.detailKeys === null ? null : blocks.detailKeys.join(',')),
    [blocks.detailKeys]);

  // The printed sheet takes the same switches in its address, so what was
  // set up on screen is what comes out of the printer rather than a sheet
  // with two blocks back on it — the chosen rows included, or the paper
  // would carry rows the screen had been narrowed to three.
  const printHref = `/print?${new URLSearchParams(
    Object.entries({
      season,
      collection,
      ...(blocks.checklist ? {} : { checklist: '0' }),
      // Every row unticked is the block off, and says so in one word
      // rather than as an empty list the address would then have to
      // tell apart from an absent one.
      ...(blocks.details && detailKeys !== '' ? {} : { details: '0' }),
      // Only when it is a subset. No `rows` is all of them, which is
      // also what a link made before this means.
      ...(detailKeys ? { rows: detailKeys } : {}),
      ...(blocks.colorways ? {} : { colorways: '0' }),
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
              onClick={() => setSheet('000av')}>Rep Color</button>
            <button type="button" role="tab" aria-selected={sheet === 'rep'}
              className={`card-title tab${sheet === 'rep' ? ' on' : ''}`}
              onClick={() => setSheet('rep')}>Placement</button>
            <button type="button" role="tab" aria-selected={sheet === 'shoot'}
              className={`card-title tab${sheet === 'shoot' ? ' on' : ''}`}
              onClick={() => setSheet('shoot')}>Shoot Matrix</button>
            {/* The sixth matrix, and the only one that is somewhere else:
                it asks for a period as well as a season, which is a form
                rather than a sheet. A link, not a tab — it goes to its own
                screen — but it belongs in this row, because the row is how
                you get from one matrix to another. */}
            <Link to="/report" className="card-title tab"
              title="Historical — its own screen">Historical</Link>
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

          <BandRight />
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
            <CheckBox label="Tracking Admin" checked={blocks.checklist}
              onChange={showBlock('checklist')}
              title="The prepared-steps chips: P, S, C-PB, SW-S/P, SW-R" />
            {/* "Attributes", the word the sheet uses for those rows —
                the same word as the tab above, which is the tab that
                shows nothing but them. The prop stays `details`: it is
                SheetCard's name for the block, and renaming a label is
                not a reason to rename an interface. */}
            <CheckBoxMenu label="Attributes" checked={blocks.details}
              onChange={showBlock('details')}
              title="The attribute rows at the foot of the card: armhole, other, Tinggi, Lebar, similar styles"
              items={ATTRIBUTES}
              picked={blocks.detailKeys}
              onPick={showBlock('detailKeys')} />
            <CheckBox label="Colorways" checked={blocks.colorways}
              onChange={showBlock('colorways')}
              title="The tag and the color names on each card" />
            {/* Not a block of the card but the handles ON one. Off, the
                sheet is the sheet — which is how it is read, and how it
                is shown to somebody who should not be changing it. */}
            {/* The strip under the photograph. It is drawn on every card
                whether or not that style has a note, because taking it
                away on the empty ones would leave the names in a row
                sitting at different heights. */}
            <CheckBox label="Notes" checked={blocks.notes}
              onChange={showBlock('notes')}
              title="The note strip under each photograph" />
            {/* Nothing to show or hide when none of it is offered. */}
            {mayArrange && (
            <CheckBox label="Editing" checked={blocks.editing}
              onChange={showBlock('editing')}
              title={'The controls on each colourway — the pen, the'
                + ' highlighter, remove — and the + that adds one'} />
            )}
          </div>
          )}

          {/* The availability sheets' one switch, in the same place as
              Matrix Master's three. It was a full-width white card of
              its own below the bar, holding a single tick box — the
              same 70px of page the search cost before it moved up here
              on 1 Dec, and this one pushed the sheet down to say one
              thing about it.

              The AV sheets are a list of what sells, and the tick lets
              the stopped colours in beside it. */}
          {season && channelSheet && rows?.length > 0 && (
          <div className="mx-bar-shows">
            {av === '000' && (
              <span className="mx-bar-as" role="group" aria-label="Show the colors as">
                <button type="button" aria-pressed={!asText}
                  className={asText ? undefined : 'on'} onClick={() => setAsText(false)}>Images</button>
                <button type="button" aria-pressed={asText}
                  className={asText ? 'on' : undefined} onClick={() => setAsText(true)}>Text</button>
              </span>
            )}
            {av === 'sy' && (
              // SY only. The two pens are about SY, and a colour
              // stopped for SY may still be selling on 000 — so
              // 000-AV never hides anything and has no box to tick.
              <CheckBox label="Show held and discontinued"
                checked={syStopped} onChange={setSyStopped}
                title={'Colours pencilled blue (discontinued for SY) or'
                  + ' red (held for SY). Off this sheet by default —'
                  + ' they are not for sale. Shown here so a hold can'
                  + ' be released.'} />
            )}
          </div>
          )}

          {/* The filters, a pill each — see FilterPill.jsx. In one box so
              the row wraps between pills and never inside one.

              YARN, on every sheet. The name is the only record of it, so
              the ticks read the same string the badges on the photographs
              are printed from. The ORDER is the season's: a season whose
              code starts with F reads GRASSY first. yarn.js holds both
              orders.

              WAREHOUSE, everywhere but SY-AV and 000-AV, which are the
              answer to it. CATEGORIES and NEW / REPEAT, on all of them.

              Then a pill for each column narrowed on the Attributes grid, so
              the two views of Matrix Master never disagree about which
              styles are being looked at. */}
          {season && rows?.length > 0 && (
            <div className="mx-bar-filter">
              {shoot && (
                <>
                  <TickPill label="Shoot" picked={shootFilter.plans} onPick={shootPick('plans')}
                    items={SHOOT_PLANS} />
                  <TickPill label="Model" picked={shootFilter.models} onPick={shootPick('models')}
                    items={SHOOT_MODELS} />
                  <TickPill label="Marks" picked={shootFilter.more} onPick={shootPick('more')}
                    items={SHOOT_MORE} />
                </>
              )}
              <TickPill label="Yarn" picked={yarns} onPick={setYarns}
                items={yarnKindsFor(season).map((kind) => ({
                  key: kind,
                  label: YARN_LABEL[kind],
                  title: {
                    grassy: 'Styles whose name says none of the other three',
                    // The one kind the name can miss — see yarn.js.
                    poodle: 'Styles with POODLE in the name or in the yarn column',
                  }[kind] || `Styles with ${YARN_LABEL[kind]} in the name`,
                }))} />
              {!channelSheet && (
                <WarehousePill picked={warehouses} onPick={setWarehouses} />
              )}
              <BodyTypePill picked={bodies} onPick={setBodies} />
              <TickPill label="New / Repeat" picked={runs} onPick={setRuns} items={NEW_REPEAT} />
              <AttrFilter
                columns={columns}
                filters={colFilters}
                setFilters={setColFilters}
                always={['other_tags']}
                options={colOptions}
                others={yarns.length + (whsAsked?.length || 0) + bodies.length + runs.length
                  + (shoot ? shootAsked(shootFilter) : 0)}
                onClear={clearFilters}
              />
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
                  {query.trim() || filterCount || yarns.length || whsAsked?.length || bodies.length
                    || runs.length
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
                  {season && canWrite(readSession()) && (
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

            {season && (shoot ? (
              <button type="button" className="btn-chip" disabled={printing || !groups.length}
                onClick={printShoot}>
                <Printer size={15} /> {printing ? 'Getting the photos…' : 'Print'}
              </button>
            ) : (
              <Link className="btn-chip" to={printHref}>
                <Printer size={15} /> Print
              </Link>
            ))}
          </div>
        </div>
      </header>

      <main className="page page-wide">
        {sheet === 'master' && tab === 'grid' && shown.length > 0 && mayArrange && (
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
              {mayArrange
                ? `Nothing in ${collection || season} yet. Add the first`
                  + ' style — naming a collection that does not exist'
                  + ' creates it.'
                : `Nothing in ${collection || season} yet. The operator`
                  + ' account adds the first style.'}
            </p>
            {mayArrange && (
              <AddStyle season={season} collections={collections}
                collection={collection} busy={creating}
                onAdd={(c, n) => addStyle(c, n)} />
            )}
          </section>
        )}
        {/* The Attributes grid says it itself, above its own headings. */}
        {rows?.length > 0 && (shown.length === 0
          || (kept.length === 0 && !(sheet === 'master' && tab === 'grid'))) && (
          <p className="result-count">
            {query.trim() && shown.length === 0
              ? `No style matches “${query}”.` : 'No style answers the filter.'}
          </p>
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
                    {/* A number's column is read down, so its heading sits
                        over the digits; everything else reads from the left
                        edge, where its value starts. */}
                    {columns.map((c) => (
                      <th key={c.key}
                        className={c.key === 'name' ? 'chk-style'
                          : (c.numeric ? 'mx-num' : undefined)}>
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
                      onDelete={proxies.onDelete}
                      onAskDelete={setConfirmDelete}
                      onKeepIt={setConfirmDelete}
                      mayDelete={mayDeleteStyle}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* The sheet itself. The cards are the ones that print, so the
            arrangement is judged in the shape it will be read in rather than
            in a table that looks nothing like it. What is editable here is
            the arrangement and the colourways — the attributes are read. */}
        {/* The datalist the colourway-tag field on every card names. Once,
            here, instead of a copy inside each of 300+ cards — identical ids
            collapsed in the browser but the duplicate option nodes were
            real. */}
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
          <LegendKey flow
            // Only with a season: the notes are that season's, and a key
            // offering to explain the marks of no season at all would be
            // writing into nothing.
            markNotes={season ? markNotes : null}
            onMarkNote={season && blocks.editing && mayArrange
              ? saveMarkNote : null} />
        )}

        {/* What is done to several styles at once (29 Dec 2026): repeat, move
            or delete them, approve the repeats, lock the season. Each
            for the accounts that may, and nothing drawn for the rest. */}
        {sheet === 'master' && tab === 'layout' && season && groups.length > 0 && (
          picks ? (
            <BulkEdit season={season} mayMove={canEditPanel(readSession())}
              styles={(rows || []).filter((r) => picks.has(r.id))}
              seasons={(meta?.seasons || []).map((x) => x.code)}
              onCancel={stopPicking}
              onDone={(did) => {
                stopPicking();
                if (did === 'repeat') return;
                refresh();
                if (did === 'delete') setCxlAsk((n) => n + 1);
              }} />
          ) : (
            <div className="mx-many">
              {mayRepeat && (
                <button type="button" className="btn-chip" onClick={() => setPicks(new Set())}
                  title="Pick styles, then repeat, move or delete them">
                  <ListChecks size={14} aria-hidden="true" /> Bulk edit
                </button>
              )}
              {mayApprove && (
                <ApproveRepeats rows={(rows || []).filter((r) => r.repeat_pending)}
                  onApproved={(ids) => setRows((prev) => prev.map(
                    (r) => (ids.includes(r.id) ? { ...r, repeat_pending: false } : r)))} />
              )}
              {canEditPanel(readSession()) && <SeasonLock season={season} onChanged={refresh} />}
            </div>
          )
        )}

        {sheet === 'master' && tab === 'layout' && groups.map((g) => (
          <section className="card mx-sheet" key={g.name}>
            <div className="mx-layout-head">
              <h3 className="card-title">{g.name}</h3>
              <span className="result-count">{g.items.length} styles</span>
              {mayArrange && (
              <button type="button" className="btn-chip ghost"
                onClick={() => resetOrder(g)}
                title="Back to alphabetical order">
                <RotateCcw size={15} /> Reset order
              </button>
              )}
            </div>
            <SheetGrid>
              {(columns) => {
                // A split style is two cards (cardsOf), so the rows the
                // red rule is levelled across are counted in cards. The B
                // half has no main band of its own: it is padded to its
                // row like any other card.
                const cards = cardsOf(g.items);
                const bandRows = rowMainRows(
                  cards.map(({ style, part }) => (part === 'B' ? {} : style)), columns,
                  cards.map(({ style }) => style.photo_extend));
                return (<>
              {cards.map(({ style: r, part }, i) => (
                <SheetCard
                  key={part ? `${r.id}-${part}` : r.id}
                  style={r}
                  part={part}
                  index={partNumber(g.numbers[r.id], part)}
                  onSplit={proxies.onSplit}
                  onColourPhoto={proxies.onColourPhoto}
                  onProto={proxies.onProto}
                  view="matrix"
                  steps={blocks.checklist ? steps : []}
                  details={blocks.details}
                  notes={blocks.notes}
                  colorways={blocks.colorways}
                  detailKeys={detailKeys}
                  onMarkPeek={showPeek}
                  onEdit={proxies.onCardEdit}
                  onStep={onStep}
                  showLock
                  onLock={onLock}
                  // A style locked in the style editor keeps its name:
                  // the database would refuse the rename (migration 0055).
                  onRename={r.locked ? null : proxies.onRename}
                  onChannel={proxies.onChannel}
                  // The colourway controls are the Editing switch. A
                  // card draws each of them because it was handed the
                  // thing to call; handed nothing, it draws the colour
                  // and no handles. Dragging to rearrange stays — it
                  // has nothing on screen to hide.
                  onMarkColour={editColors ? proxies.onMarkColour : null}
                  onHighlightColour={editColors ? proxies.onHighlightColour : null}
                  onArrange={proxies.onArrange}
                  minMainRows={bandRows[i]}
                  wide={!!r.photo_extend}
                  onRenameColour={editColors ? proxies.onRenameColour : null}
                  onAddColour={editColors ? proxies.onAddColour : null}
                  onDeleteColour={editColors ? proxies.onDeleteColour : null}
                  onPhoto={proxies.onPhoto}
                  onCrop={proxies.onCrop}
                  onTags={editColors ? proxies.onTags : null}
                  onOpen={proxies.onOpen}
                  focused={focused === r.id}
                  onPick={picks ? pickCard : null}
                  isPicked={!!picks?.has(r.id)}
                  drag={picks ? null : dragFor(g.name, r)}
                  isDragging={dragging === r.id}
                  isOver={!!(over === r.id && dragging && dragging !== r.id)}
                />
              ))}

              {/* An empty slot at the end of the block. A style added here
                  belongs to this collection and this season by virtue of
                  where it was added, so neither has to be asked for. */}
              {/* Adding a style is arranging the book, so it goes with
                  the rest of it. */}
              {mayArrange && (
              <div className="sheet-card mx-add">
                {adding === g.name ? (
                  <form className="mx-add-form"
                    onSubmit={(e) => { e.preventDefault(); addStyle(g.name); }}>
                    {/* Upper-cased as it is typed, like every other place a
                        name is entered. A style name is the key sales data is
                        matched on, so one typed in lower case is a second name
                        for the same garment. */}
                    <input
                      className="mx-add-input"
                      autoFocus
                      value={newName}
                      placeholder="Style name"
                      aria-label={`New style in ${g.name}`}
                      onChange={(e) => setNewName(e.target.value.toUpperCase())}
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
              )}
                </>);
              }}
            </SheetGrid>
          </section>
        ))}

        {showsCxl && rows && (
          <CxlBlock items={cxlShown} onRestore={mayDeleteStyle ? restoreStyle : null} />
        )}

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
                  onCrop={proxies.onCrop}
                />
              ))}
            </div>
          </section>
        ))}

        {/* ---------- SY-AV and 000-AV: one picture per COLOUR ----------
            The Matrix Master sheet shows a garment; these show what is
            actually available to sell on a channel, which is a colour.
            Columns are styles in the sheet's own order; rows are that
            style's colours on this channel.

            THE NUMBERS ARE THESE SHEETS' OWN. They used to be Matrix
            Master's, which meant a sheet showing 23 of a collection's 68
            styles numbered them 1, 2, 4, 10, 11, 16 … — the Master's
            numbers with holes where a style does not sell on this
            channel. Nobody reads a column by that: the hole says
            nothing, and the gaps make two neighbouring columns look
            like they are far apart. So they count 1, 2, 3 down what is
            actually drawn.

            Plain integers, too. The Master gives a web-only style "S1",
            "S2" — a second sequence running beside the first, which it
            needs because its sheet carries both kinds. On SY-AV every
            style is on SY, so an S-number would mark nothing out.

            Two sheets, one body: SY-AV and 000-AV ask the same question of
            the two channels, and a colour sold BOTH ways is on both of
            them — they are not two halves of one list.

            Read-only except for the photos. Everything else about a colour
            is edited where it is edited — the Matrix card and the style
            editor — and a third place to change it would be a third place
            to disagree. */}
        {shoot && season && rows?.length > 0 && (
          <ShootSheet groups={groups} season={season} asked={shootFilter} peek={peek}
            onOpen={proxies.onOpen} onPlan={mayArrange ? openShoot : null} />
        )}
        {av && !shoot && groups.map((g) => {
          // This sheet's own running order, which is the Matrix Master's
          // until somebody drags a card — see avorder.js.
          const placed = avPlaced(g.items, avKey);
          // Placement's rows, over the whole block (placement.js).
          const sizes = rep ? g.items[0]?.placement_rows || null : null;
          const plIds = rep ? placedOf(g.name) : [];
          const extended = new Set(rep
            ? blockOf(g.name).filter((r) => r.photo_extend).map((r) => r.id) : []);
          const wide = (id) => extended.has(id);
          const plRows = rowsOf(plIds, sizes, wide);
          const cols = avOrdered(g.items, avKey)
            .map((r) => ({
              row: r,
              // Already narrowed by the server (channel=sy|000), so
              // this is the row's colours as they come.
              colours: (r.colorways || []).filter((c) => (
                // On Placement, the colours above the thin black rule: the
                // band the card draws them in, so a colour of an SY-only
                // style (whose card draws no sample band) is not here.
                !rep || byZone(r).sample.includes(c)))
                // Alphabetical down the column: ALMOND BUTTER above BLACK.
                //
                // Stored order is the CARD's — the sample colour first,
                // then the sold ones, then the SY-only ones below the red
                // rule. That order is the bands, and the bands are drawn
                // on the Matrix card. These sheets draw no bands, so all
                // it did here was put the sample colour on top and make
                // the rest look unsorted.
                //
                // The same comparator the Attributes grid sorts by, so a
                // colour called "WILD LILAC 2" lands after "WILD LILAC"
                // rather than between it and "WILD LILAC 10".
                //
                // filter() already returned a new array, so sorting it
                // cannot reorder the style's own colourways — which the
                // photo rule below still reads.
                .sort((a, b) => compare(a, b)),
            }))
            .filter((c) => c.colours.length > 0)
            // One box per style on Placement. A second reps' colour gets one
            // of its own only when it has a photo: without one it was the
            // same name under an empty frame, and read as a duplicate.
            .map((c) => {
              if (!rep) return c;
              const shot = c.colours.filter((x) => c.row.colorway_photos?.[x]
                || (x === c.row.colorways?.[0] && c.row.image_path));
              return { ...c, colours: shot.length ? shot : c.colours.slice(0, 1) };
            });
          const seat = new Map();
          const seen = new Set(cols.map((c) => c.row.id));
          // A filter that empties a row takes the row with it.
          const drawn = plRows.map((ids, at) => ({ at, ids: ids.filter((id) => seen.has(id)) }))
            .filter((x) => x.ids.length);
          drawn.forEach((x, y) => x.ids.forEach((id, i) => seat.set(id,
            [y + 1, placesIn(x.ids.slice(0, i), wide) + 1])));
          // Rows are changed with every style in view, or not at all.
          const maySize = rep && mayArrange && g.name !== 'No collection'
            && seen.size === plIds.length;
          const total = cols.reduce((n, c) => n + c.colours.length, 0);
          return (
            <section className="card mx-sheet" key={g.name}>
              <div className="mx-layout-head">
                <h3 className="card-title">{g.name}</h3>
                {rep ? (
                  <span className="result-count">
                    {cols.length} of {g.items.length} styles{placed && ' · arranged'}
                  </span>
                ) : (
                <span className="result-count">
                  {total} colour{total === 1 ? '' : 's'}
                  {` on ${AV_LABEL[av]}`}
                  {' · '}{cols.length} of {g.items.length} styles
                  {placed && ' · arranged'}
                </span>
                )}
                {/* Only once there is something to go back FROM. A block
                    that has never been dragged is already following the
                    Master, and a button that undoes nothing is a button
                    that makes you wonder what it did. */}
                {placed && mayArrange && (
                  <button type="button" className="btn-chip ghost"
                    title={`Put ${g.name} back to the Matrix Master order`}
                    onClick={() => resetAv(g.name)}>
                    Matrix Master order
                  </button>
                )}
                {/* On the block the last move happened in, so it is where
                    the eye already is. The stack is this visit's only. */}
                {undoable?.meta?.collection === g.name && (
                  <button type="button" className="btn-chip ghost"
                    title={`Undo the last move in ${g.name}`
                      + ' \u2014 \u2318Z, and only while this page is open'}
                    onClick={undoAv}>
                    <Undo2 size={12} /> Undo
                  </button>
                )}
              </div>
              {cols.length === 0 ? (
                <p className="card-sub">
                  {rep
                    ? `No colour in ${g.name} is above the black line yet.`
                      + ' Drag one there on the Matrix Master card.'
                    : `No colour in ${g.name} is recorded as selling on `
                      + `${AV_LABEL[av]}.`}
                  {channelSheet
                    && ' A colour with no warehouse is not on this sheet.'}
                  {channelSheet && av === 'sy' && !syStopped
                    && ' Held and discontinued colours are hidden too.'}
                </p>
              ) : repText ? (
                <RepText cols={cols} sampleOf={(r) => byZone(r).sample} onOpen={proxies.onOpen} />
              ) : (
                <div className={`sy-grid${rep ? ' pl-grid' : ''}${nameOnce ? ' is-named-once' : ''}`}>
                  {cols.map(({ row: r, colours }, at) => {
                    // One style, however many columns its colours need.
                    // The number sits over the lot of them rather than
                    // over the first, so a style that runs on is read as
                    // one thing and not as two numbered the same.
                    const isWide = (rep || nameOnce) && !!r.photo_extend;
                    // Rep Color puts the Rep Sample at the very top, in a row
                    // of its own, two of them side by side (30 Dec 2026).
                    // The rest run down the columns under it, one shorter so
                    // that no style is taller for it.
                    const samples = av === '000'
                      ? colours.filter((c) => byZone(r).sample.includes(c)) : [];
                    const rest = colours.filter((c) => !samples.includes(c));
                    const lanes = spread(rest, samples.length ? PER_COLUMN - 1 : PER_COLUMN);
                    const blocks = [samples.map((c) => [c]), lanes]
                      .filter((b) => b.some((lane) => lane.length));
                    // Arrangeable on the two availability sheets and on
                    // Placement.
                    //
                    // Drop onto any part of the style, but drag only by its
                    // number. The cells below carry a click that opens the
                    // photo and a double-click that opens the style; a
                    // draggable frame would start a drag out of both, and
                    // the picture itself would become the drag image.
                    //
                    // Placement has no number, and moving the boxes is what
                    // it is for: the whole box drags, as a Matrix card does,
                    // by the same grip. Its pictures are not draggable, so
                    // what moves under the pointer is the box.
                    const drag = avKey || rep ? dragFor(g.name, r) : null;
                    // What it is knitted in and how heavy, both read off
                    // the name — see yarn.js. Worked out once for the
                    // style and not once per colour: every colour of a
                    // style is the same yarn in the same weight.
                    const yarnWord = yarnBadge(r.name, r.yarn_type, r.name_temporary);
                    const plyWord = plyBadge(r.name, r.name_temporary, r.ply);
                    return (
                    // How many grid tracks this style takes. The grid
                    // needs it as a number it can span, because a row's
                    // rule is drawn by the groups in it and they only
                    // line up when the grid knows their width.
                    <div
                      className={`sy-group${
                        dragging === r.id ? ' dragging' : ''}${
                        over === r.id && dragging !== r.id ? ' is-over' : ''}${
                        isWide ? ' is-wide' : ''}`}
                      key={r.id}
                      // Same attribute the layout card carries: it is what
                      // ?style= scrolls to, and without it "Show in Matrix
                      // → SY-AV" opened the sheet and left you to find the
                      // style yourself.
                      data-style-id={r.id}
                      style={rep
                        ? { gridRow: seat.get(r.id)?.[0], gridColumnStart: seat.get(r.id)?.[1] }
                        : { '--lanes': Math.max(...blocks.map((b) => b.length)) * (isWide ? 2 : 1) }}
                      draggable={rep && drag ? true : undefined}
                      onDragStart={rep ? drag?.handlers.onDragStart : undefined}
                      onDragEnd={rep ? drag?.handlers.onDragEnd : undefined}
                      onDragOver={drag?.handlers.onDragOver}
                      onDragLeave={drag?.handlers.onDragLeave}
                      onDrop={drag?.handlers.onDrop}>
                      {rep && drag && (
                        <span className="sheet-drag" aria-hidden="true" title={drag.title}>
                          <GripVertical size={13} />
                        </span>
                      )}
                      {(rep || nameOnce) && mayArrange && (
                        <button type="button" className="pl-extend" aria-pressed={isWide}
                          title={isWide ? (rep ? `Put ${r.name} back to one place`
                            : `Put the photos of ${r.name} back to one column`)
                            : `Extend ${r.name}: twice as wide, for a front and back photo`}
                          onClick={() => (rep ? extendPhoto(r, plIds, sizes, wide) : extendPhoto(r))}>
                          {isWide ? <FoldHorizontal size={13} /> : <UnfoldHorizontal size={13} />}
                        </button>
                      )}
                      {/* Once per style, over its photos. */}
                      {rep && <RepeatDots s={r} />}
                      {!rep && (
                      <div className="sy-num"
                        title={drag ? drag.title : r.name}
                        draggable={drag ? true : undefined}
                        onDragStart={drag?.handlers.onDragStart}
                        onDragEnd={drag?.handlers.onDragEnd}>
                        {at + 1}
                        {/* An affordance, not a target: the whole number
                            strip is the handle, and the grip only says so. */}
                        {drag && (
                          <GripVertical className="sy-grip" size={12}
                            aria-hidden="true" />
                        )}
                      </div>
                      )}
                      {nameOnce && (
                        <div className="sy-style sy-title can-open"
                          title={`Double-click to open ${r.name}`}
                          onDoubleClick={() => proxies.onOpen(r)}>
                          {nameOn(r, av)}
                        </div>
                      )}
                      {blocks.map((block) => (
                      <div key={block[0][0]}
                        className={`sy-lanes${samples.includes(block[0][0]) ? ' is-samples' : ''}`}>
                        {block.map((lane) => (
                          // The first colour of the column names it:
                          // these are a stable slice of an ordered list,
                          // so the key does not move when another style's
                          // colours change.
                          <div className="sy-col" key={lane[0]}>
                            {lane.map((c) => {
                              // The style's own photo is the FIRST colour's
                              // photo — see colorwayPhoto. First in the style's
                              // list, not first on this sheet: the SY filter can
                              // drop the real first colour off the top.
                              const firstColour = c === r.colorways?.[0];
                              const src = colorwayPhoto(
                                r.colorway_photos?.[c], firstColour,
                                r.image_path);
                              const ownShot = !!r.colorway_photos?.[c];
                              // Flagged for the photographer. The flag
                              // follows the photo, so the first colour's is
                              // the style's own — the same split the editor
                              // makes, and the reason there is one flag per
                              // picture rather than two per colour.
                              const wantsShot = firstColour
                                ? !!r.needs_photo
                                : !!r.colorway_needs_photo?.[c];
                              // Blue is discontinued for SY, red is held
                              // for SY. Both are off this sheet unless the
                              // box above asks for them — and when it does,
                              // the name is written in the pen, which is
                              // the only thing saying WHICH of the two it
                              // is. Any other pen means something about the
                              // colour rather than about selling it, and is
                              // the Matrix card's business, not this sheet's.
                              const stopPen = stoppedForSy(
                                r.colorway_marks?.[c]) ? r.colorway_marks[c] : '';
                              // Said by the colour, or said by the style on its
                              // behalf — a colour of a one-channel garment has
                              // nowhere else to go. Only a colour nobody has
                              // placed at all is marked unrecorded.
                              const said = effectiveChannel(
                                r.colorway_channels?.[c], r.whs_channel);
                              // SY-AV shows the name the store lists the
                              // garment under, where it has one. On 000-AV
                              // this is r.name — see nameOn.
                              const avName = nameOn(r, av);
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
                                      src && { src, label: `${r.name} · ${c}`,
                                        style: r, colour: ownShot ? c : null },
                                      () => proxies.onOpen(r))}>
                                    {src
                                      ? <img src={src} alt={`${r.name} in ${c}`}
                                          loading="lazy" decoding="async"
                                          draggable={rep ? false : undefined} />
                                      : (
                                        <span className="sy-empty">
                                          <Shirt size={28} strokeWidth={1.3} />
                                        </span>
                                      )}
                                    {/* Across the head of the photograph,
                                        not the foot: the foot is where the
                                        yarn and weight badges sit, and the
                                        two would cover each other on the
                                        cells that carry both. */}
                                    {!rep && wantsShot && (
                                      <span className="sy-wanted">
                                        NEED NEW PHOTO
                                      </span>
                                    )}
                                    {/* Over the foot of the photograph, the
                                        way the workbook has always drawn
                                        them. Not down in the caption: the
                                        caption is read, and these are
                                        scanned across a row of forty. */}
                                    {!rep && (yarnWord || plyWord) && (
                                      <span className="sy-badges">
                                        {yarnWord && (
                                          <span className="sy-badge yarn">
                                            {yarnWord}
                                          </span>
                                        )}
                                        {plyWord && (
                                          <span className={`sy-badge ${plyWord
                                            === 'CHUNKY' ? 'chunky' : 'ply'}`}>
                                            {plyWord}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {!rep && (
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
                                    )}
                                  </div>
                                  <figcaption>
                                    {/* Opens the style, like the frame above
                                        it. The colour below is not a link to
                                        anything.

                                        On SY-AV this is the name the garment
                                        is listed under on the store, where it
                                        has one of its own — the sheet IS the
                                        store's window. 000-AV keeps
                                        the line-sheet name, and so does the
                                        tooltip on all three: it is the key
                                        the workbook and the sales report are
                                        both read by, so there has to be a way
                                        back to it from the name that replaced
                                        it. See nameOn. */}
                                    {!nameOnce && (
                                    <span className="sy-style can-open"
                                      title={[
                                        avName !== r.name && `Line sheet: ${r.name}`,
                                        `Double-click to open ${r.name}`,
                                      ].filter(Boolean).join(' · ')}
                                      onDoubleClick={() => proxies.onOpen(r)}>
                                      {avName}
                                    </span>
                                    )}
                                    {/* Marked where it is read. A colour
                                        called TBD is a decision somebody
                                        still owes, and on a sheet of forty
                                        names in grey it is invisible. */}
                                    {!rep && (
                                    <span className={`sy-color${
                                      isTbd(c) ? ' tbd' : ''}${
                                      stopPen ? ` pen-${stopPen}` : ''}`}
                                      title={stopPen === 'blue'
                                        ? 'Discontinued for SY'
                                        : (stopPen === 'red'
                                          ? 'Held for SY' : undefined)}>{c}</span>
                                    )}
                                    {/* Said so, or merely not ruled out. The
                                        sheet never passes the second off as the
                                        first. */}
                                                    {channelSheet && !said && (
                                      <span className="sy-unsaid">channel not set</span>
                                    )}
                                  </figcaption>
                                </figure>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                      ))}
                    </div>
                    );
                  })}
                  {/* Room at the end of a row, while one of its block is
                      being dragged. */}
                  {maySize && plIds.includes(dragging) && drawn.map((x, y) => (
                    placesIn(x.ids, wide) + placesOf(dragging, wide) <= MAX_PER_ROW
                    && !x.ids.includes(dragging) && (
                      <div className={`pl-slot${over === `slot-${x.at}` ? ' is-over' : ''}`}
                        key={`slot-${x.at}`}
                        style={{
                          gridRow: y + 1,
                          gridColumn: `${placesIn(x.ids, wide) + 1} / span ${placesOf(dragging, wide)}`,
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (over !== `slot-${x.at}`) setOver(`slot-${x.at}`);
                        }}
                        onDragLeave={() => setOver(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          const next = putInRow(plIds, sizes, dragging, x.at, wide);
                          setDragging(null); setOver(null);
                          if (next) changePlacement(g.name, next.ids, next.sizes);
                        }}>
                        Put it here
                      </div>
                    )))}
                  {maySize && drawn.map((x, y) => {
                    const size = numberOf(plIds, sizes, x.at, wide);
                    const most = MAX_PER_ROW - x.ids.filter(wide).length;
                    const set = (n) => {
                      const next = resized(plIds, sizes, x.at, n, wide);
                      if (n > size && numberOf(plIds, next, x.at, wide) <= size) {
                        // The next style is extended and one place is left.
                        toast?.(`Row ${x.at + 1} has one place left, and the next style`
                          + ' takes two.', 'error');
                        return;
                      }
                      changePlacement(g.name, plIds, next);
                    };
                    return (
                      <div className="pl-size" key={`size-${x.at}`} role="group"
                        aria-label={`Styles in row ${x.at + 1}`}
                        title={`Row ${x.at + 1} holds up to ${size}`}
                        style={{ gridRow: y + 1 }}>
                        <button type="button" aria-label="One more" disabled={size >= most}
                          onClick={() => set(size + 1)}><Plus size={14} /></button>
                        <b>{size}</b>
                        <button type="button" aria-label="One less" disabled={size <= 1}
                          onClick={() => set(size - 1)}><Minus size={14} /></button>
                      </div>
                    );
                  })}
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
        {peek.shot && (
          <PhotoViewer src={peek.shot.src} label={peek.shot.label} onClose={peek.close}
            crop={mayArrange && !peek.shot.style.locked ? {
              styleId: peek.shot.style.id,
              // A colour's own photo is in a wide frame on Placement and Rep
              // Color, and on the Matrix only on a split card.
              wide: !!peek.shot.style.photo_extend
                && (rep || nameOnce || !peek.shot.colour || isSplit(peek.shot.style)),
              onSave: (box, was) => cropPhoto(peek.shot.style, peek.shot.colour,
                peek.shot.src, box, was),
            } : null} />
        )}

        {av && season && groups.length === 0 && (
          <section className="card card-pad">
            <p className="card-sub">
              {shoot ? 'Nothing to shoot'
                : rep ? 'Nothing to place' : `Nothing on ${AV_LABEL[av]}`}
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

        {sheet === 'master' && tab === 'layout' && season && mayArrange && (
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

        {/* ---- The bin ----
            On the Master's layout only, which is the one sheet whose cards
            are dragged. Fixed to the corner rather than placed in a block:
            a card can be dragged out of any of them, and a bin that lived
            in one would mean scrolling a 230-card sheet to reach it.

            Always on screen, not summoned by the drag. A target that only
            appears once you are already dragging is one nobody finds; this
            one can be read at rest, and says what to do with it.

            Pressing it deletes nothing. It is a place to drop a card, and
            a press says so rather than doing something a press should not
            be able to do. */}
        {mayArrange && mayDeleteStyle
          && sheet === 'master' && tab === 'layout' && season && groups.length > 0 && (
          <button type="button"
            className={`mx-bin${binOver ? ' is-over' : ''}`}
            title="Drag a style here to delete it"
            onClick={() => toast?.('Drag a style onto the bin to delete it')}
            onDragOver={(e) => {
              if (!live.current.dragging) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (!binOver) setBinOver(true);
            }}
            onDragLeave={() => setBinOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              // Read before anything clears it: the card's own onDragEnd
              // fires straight after this and sets `dragging` to null.
              const id = live.current.dragging;
              setBinOver(false);
              setDragging(null); setOver(null);
              const row = rows.find((r) => r.id === id);
              if (row) setBinAsk(row);
            }}>
            <Trash2 size={22} aria-hidden="true" />
            <span className="mx-bin-cap">CXL (Cancel)</span>
          </button>
        )}

        {/* One popup for the whole sheet. .sheet-card is overflow: hidden, so
            a popup drawn inside a card is cut off at its own column; fixed,
            at the bar's own coordinates, it is not. Clamped to the window,
            because a card at the right edge would push it off-screen.

            pointer-events: none in the CSS: it hangs directly under the bar
            the pointer is on, and a popup that could take the hover would
            flicker between appearing and dismissing itself. */}
        {markPeek && (
          <div className="mark-peek" role="tooltip"
            style={{
              left: Math.min(Math.max(markPeek.x, 130), window.innerWidth - 130),
              top: markPeek.y,
            }}>
            {/* Of the HAND marks, only the explained ones are listed —
                unless none of them is, which is the thing worth saying. The
                rest of the key is always shown: those rows say what they
                mean already. */}
            {(markPeek.keys.filter((k) => !MARK_KEYS.includes(k)).length
              || markPeek.keys.some((k) => markNotes[k])
                ? markPeek.keys.filter(
                    (k) => !MARK_KEYS.includes(k) || markNotes[k])
                : markPeek.keys.slice(0, 1)
            ).map((key) => {
              const row = MARK_LOOKUP[key];
              const hand = MARK_KEYS.includes(key);
              return (
                <p className="mark-peek-line" key={key}>
                  {/* The panel's own chip and the panel's own words: this
                      IS the legend row, not a second copy of it. */}
                  <span className="legend-item">
                    {row?.mark && !row.token
                      ? <span className="legend-mark" aria-hidden="true">{row.mark}</span>
                      : <span
                          className={`legend-swatch${row?.round ? ' round' : ''}`
                            + `${row?.cross ? ' crossed' : ''}${row?.mark ? ' starred' : ''}`}
                          aria-hidden="true"
                          style={{
                            background: markFill(row) || 'transparent',
                            ...(markRing(row)
                              ? { boxShadow: `0 0 0 2px ${markRing(row)}` } : null),
                          }}>{row?.mark}</span>}
                    <span className="legend-label">{row?.label || key}</span>
                  </span>
                  {hand && (
                    <span
                      className={`mark-peek-note${markNotes[key] ? '' : ' is-blank'}`}>
                      {markNotes[key] || 'Nobody has written what this means yet'}
                    </span>
                  )}
                </p>
              );
            })}
          </div>
        )}

        {/* The gate. Deleting a style takes eight tables with it, so a card
            landing in the bin asks before anything goes. */}
        <ConfirmDialog
          open={!!binAsk}
          danger
          title={binAsk ? `Delete ${binAsk.name}?` : ''}
          message={'It leaves every sheet and goes to CXL, at the foot of the Matrix, with'
            + ' everything on it. It can be restored from there.'}
          confirmLabel="Delete it"
          cancelLabel="Keep it"
          onConfirm={() => { const r = binAsk; setBinAsk(null); deleteStyle(r); }}
          onCancel={() => setBinAsk(null)}
        />

        {shootOf && (
          <ShootPanel style={shootOf.row} colour={shootOf.colour} onClose={() => setShootOf(null)}
            onSave={async (plan, need) => {
              const { row, colour } = shootOf;
              setShootOf(null);
              await planShoot(row, colour, plan);
              if (need !== needsShot(row, colour)) await flagShot(row, colour, need);
            }}
            onPhoto={() => {
              syTarget.current = { style: shootOf.row, colour: shootOf.colour };
              setShootOf(null);
              syFileRef.current?.click();
            }}
            onSee={() => {
              const { row, colour } = shootOf;
              setShootOf(null);
              peek.show({ src: shotOf(row, colour), label: `${row.name} · ${colour}`, style: row,
                colour: row.colorway_photos?.[colour] ? colour : null });
            }} />
        )}
        {tagsOf && (
          <OtherTagsPanel style={tagsOf} onClose={() => setTagsOf(null)}
            offered={[...(meta?.options?.other_tags || []), ...(rows || []).map((r) => r.other_tags)]}
            onSave={(value) => save(tagsOf, 'other_tags', value)} />
        )}
        <CardChange ask={changeAsk}
          onPick={(value) => setChangeAsk((was) => was && { ...was, value })}
          onConfirm={() => {
            const { row, key, value } = changeAsk;
            setChangeAsk(null);
            if (key === 'photo_status') savePhotoStatus(row, value);
            else save(row, key, value);
          }}
          onCancel={() => setChangeAsk(null)} />

        <ConfirmDialog
          open={!!stepAsk}
          title={!stepAsk ? '' : stepAsk.on
            ? `Are you sure ${stepName(stepAsk.code)} is done?`
            : `Are you sure ${stepName(stepAsk.code)} is not done?`}
          message={stepAsk?.row.name || ''}
          confirmLabel="Yes" cancelLabel="No"
          onConfirm={sayStep}
          onCancel={() => setStepAsk(null)}
        />

        {/* Unlocking from a card's corner asks, as the style editor does. */}
        <ConfirmDialog
          open={!!unlockAsk}
          title={unlockAsk ? `Make ${unlockAsk.name} editable?` : ''}
          message={'Once it is editable, anybody who can edit styles can change'
            + ' or delete its information again.'}
          confirmLabel="Yes, make it editable"
          cancelLabel="Keep it locked"
          onConfirm={() => { const r = unlockAsk; setUnlockAsk(null); lockStyle(r, false, true); }}
          onCancel={() => setUnlockAsk(null)}
        />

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
