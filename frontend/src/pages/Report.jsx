import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, CirclePlus, Download, Printer, Send, Check, Undo2, Trash2, Ruler, ListChecks, Palette, SwatchBook } from 'lucide-react';
import { api } from '../api.js';
import { inEnglish } from '../i18n/index.js';
import BandRight from '../components/BandRight.jsx';
import {
  Field, TextInput, DateRange, ConfirmDialog, useToast,
} from '../components/ui.jsx';
import Wordmark from '../components/Wordmark.jsx';
// The same bar as the other five sheets, over the same rules: these
// are the season's styles too, and "every 1 Ply" is the same
// sentence whether the card shows a photo or a figure.
import AttrFilter from '../components/AttrFilter.jsx';
import { passesFilters, valuesFor } from '../attrs.js';
import WarehousePill from '../components/WarehousePill.jsx';
import { allColorways, warehouseKept } from '../channel.js';
import BodyTypePill from '../components/BodyTypePill.jsx';
import { bodyKept } from '../bodytype.js';
// The same card the Matrix draws and the printer prints, so the figures
// are read in the shape they will be handed over in.
import SheetCard, { sum, numberCards, repeatVerdict } from '../sections/SheetCard.jsx';
import LegendKey, { SALES_LEGEND } from '../sections/LegendKey.jsx';
import { useSeason, writeSeason, seasonName } from '../season.js';

// The other five matrices, so the row at the top of this page is the row
// at the top of theirs and the last tab is not a one-way door. They are
// links rather than tabs because they are another screen — and the
// season is not in them: every one of those sheets reads the app's.
const MATRICES = [
  ['', 'Matrix Master'], ['pricing', 'Pricing Matrix'],
  ['syav', 'SY-AV Matrix'], ['000av', 'Rep Color'], ['rep', 'Placement'],
];

// The one kind this page makes and the only kind it lists. The reports
// table still carries the others — a pricing or costing report filed
// before this page narrowed is not deleted, it is simply not here.
const KIND = 'sales history';

const when = (t) => (t ? new Date(t).toLocaleDateString(undefined,
  { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const day = (t, withYear = true) => (t
  ? new Date(`${t}T00:00:00`).toLocaleDateString(undefined,
    { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })
  : '');

/** "1 Aug – 31 Aug 2026", or what is known of it. */
const period = (f = {}) => {
  const { start_date: from, end_date: to } = f;
  if (!from && !to) return '';
  if (from && to) {
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${day(from, !sameYear)} – ${day(to)}`;
  }
  return from ? `from ${day(from)}` : `up to ${day(to)}`;
};

/**
 * Historical: what the season's styles actually sold,
 * over a period, on both channels.
 *
 * This screen was the general report desk — any kind of report, named and
 * carried through draft, submitted and approved. Only one kind was ever
 * run, so it is now that one kind and nothing else: the Matrix Master
 * form that stood beside it had already been commented out, and the tab
 * bar above two tabs with one of them gone was a tab bar over nothing.
 *
 * A run is still a report in the table underneath, with the same trail of
 * who prepared it and who approved it. What is held is the FILTERS, not a
 * copy of the rows, so opening one shows the figures as they are now —
 * what gets approved is the view, not a frozen sheet.
 *
 * The season comes from the front door like everywhere else. The period
 * does not: a season's sales are asked about over whatever weeks are
 * being looked at, and that is the question this page exists to ask.
 */
export default function Report() {
  const season = useSeason();
  // Only for the season list in the picker.
  const [meta, setMeta] = useState(null);
  const [rows, setRows] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [preparedBy, setPreparedBy] = useState('');
  // The attribute columns the bar can ask about, and what it is
  // asking. Fetched rather than read off the rows: a column with no
  // value filled in anywhere is still a column, and the list has to
  // be the same one the Matrix offers or the two bars differ.
  const [fields, setFields] = useState([]);
  const [colFilters, setColFilters] = useState({});
  const [query, setQuery] = useState('');
  // Which warehouses, the same pill as on the Matrix.
  const [warehouses, setWarehouses] = useState([]);
  const [whsByColor, setWhsByColor] = useState(false);
  const [bodies, setBodies] = useState([]);
  // One period, not one per channel: the Sales Report service takes a
  // single start_date/end_date and returns both sides of it. Salesforce
  // becomes the WHS 000 column, Shopify the SY column. The keys match
  // that service's own parameters so nothing has to be translated later.
  const [sales, setSales] = useState({
    collection: '', range: { from: '', to: '' },
    threshold: '', whsThreshold: '',
  });
  // Seeded once from the last run, so the dates and thresholds come back
  // the way they were left. Stored on the report rather than in this
  // browser, so it follows whoever runs it next. Not the season: that is
  // the app's now, and a remembered one would fight the front door.
  const seeded = useRef(false);
  const showToast = useToast();
  const navigate = useNavigate();

  // The sheet itself, on the page.
  //
  // It used to take a click on Preview to see a single figure: the form
  // filed a report and you went to the print layout to find out what it
  // said. The sheet is the page now — same cards as the Matrix Master,
  // and the numbers follow the period, so moving the dates re-asks the
  // question rather than filing a second report.
  const [sheetRows, setSheetRows] = useState(null);   // null until the first answer
  // Re-asking, with the last answer still on screen.
  const [busy, setBusy] = useState(false);
  // Which windows have actually been pulled. An empty sheet looks the
  // same whether nothing sold or nothing was fetched; this is what lets
  // the page say which.
  const [periods, setPeriods] = useState(null);
  // Bumped when Run finishes, to re-read figures that have just landed.
  const [stamp, setStamp] = useState(0);

  // Every report, in the order they were run. There is no status filter
  // any more: the draft/submitted/approved/rejected row was a workflow
  // the team does not run — nobody sends a sales sheet for approval, so
  // four of the five pills always matched nothing. The statuses are
  // still on the rows; see below.
  const load = () =>
    api.listReports().then((all) => {
      const mine = all.filter((r) => r.kind === KIND);
      setRows(mine);
      if (!seeded.current) {
        const f = mine[0]?.filters;
        if (f) {
          setSales({
            collection: f.collection || '',
            range: { from: f.start_date || '', to: f.end_date || '' },
            threshold: f.sy_threshold || '',
            whsThreshold: f.whs_000_threshold || '',
          });
        }
        seeded.current = true;
      }
    }).catch((e) => {
      showToast(e.message, 'error'); setRows([]);
    });

  useEffect(() => { load(); /* eslint-disable-line */ }, []);
  useEffect(() => { api.meta().then(setMeta).catch(() => {}); }, []);
  useEffect(() => { api.matrixFields().then(setFields).catch(() => setFields([])); }, []);

  // The figures, for whatever is in the form. Debounced because a date
  // input reports every half-typed year on its way to a real one, and
  // each of those is a query over a season's sales.
  const { from, to } = sales.range;
  const scope = sales.collection.trim();
  useEffect(() => {
    if (!season) { setSheetRows([]); return undefined; }
    // The old figures stay up, greyed, while the new ones are fetched.
    // Blanking the sheet on every change of the date would mean typing a
    // period over an empty page, which is the Preview click again.
    setBusy(true);
    let live = true;
    const t = setTimeout(() => {
      api.matrix({ season, collection: scope, start_date: from, end_date: to })
        .then((r) => { if (live) { setSheetRows(r); setBusy(false); } })
        .catch(() => { if (live) { setSheetRows([]); setBusy(false); } });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [season, scope, from, to, stamp]);

  useEffect(() => {
    if (!season) { setPeriods([]); return; }
    api.salesPeriods(season).then(setPeriods).catch(() => setPeriods([]));
  }, [season, stamp]);

  // The collections of this season, and the one the sheet is filtered to.
  //
  // It was filtering by a collection with no field on the page: the scope
  // is seeded from the last run, so a report filed against AMERICANA left
  // every later season showing "nothing here" with nothing to say why.
  // A filter nobody can see is a broken page.
  const collections = meta?.collections_by_season?.[season] || [];
  useEffect(() => {
    // Not before meta arrives: until then every collection looks unknown.
    if (!meta) return;
    if (scope && !collections.includes(scope)) {
      setSales((x) => ({ ...x, collection: '' }));
    }
  }, [season, meta]);   // eslint-disable-line

  // Has this exact window been pulled? Both dates have to be set to ask:
  // an open-ended period is every row there is, not a window.
  const fetched = Boolean(from && to) && (periods || []).some(
    (p) => p.period_start === from && p.period_end === to);

  // What the bar can ask about, in the Matrix's own order and wording.
  const columns = useMemo(
    () => [
      { key: 'name', label: 'Style' },
      { key: 'weight_sm', label: 'Weight S/M (kg)' },
      ...fields.map((f) => ({ key: f.key, label: f.label })),
    ],
    [fields],
  );

  // The rows the bar and the find box are letting through, and what
  // each attribute still has to offer over them. Searched by the same
  // two things the Matrix searches by, so a style found there is found
  // here.
  const matches = (r, q) => (
    `${r.name} ${r.style_code || ''}`.toLowerCase().includes(q));
  const kept = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bodyKept(warehouseKept(sheetRows, warehouses, whsByColor), bodies).filter(
      (r) => passesFilters(r, colFilters) && (!q || matches(r, q)));
  }, [sheetRows, colFilters, query, warehouses, whsByColor, bodies]);
  const filterCount = Object.values(colFilters).filter(Boolean).length;
  const colOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const searched = bodyKept(warehouseKept(sheetRows, warehouses, whsByColor), bodies)
      .filter((r) => !q || matches(r, q));
    return valuesFor(searched, columns, colFilters);
  }, [sheetRows, columns, colFilters, query, warehouses, whsByColor, bodies]);   // eslint-disable-line

  // One collection per block, in server order. No hand order here — that
  // is the printed sheet's, and this page is the question, not the
  // handout.
  const blocks = useMemo(() => {
    const out = [];
    for (const r of kept) {
      const name = r.collection || 'No collection';
      let group = out.find((g) => g.name === name);
      if (!group) { group = { name, items: [] }; out.push(group); }
      group.items.push(r);
    }
    return out.map((g) => ({ ...g, numbers: numberCards(g.items) }));
  }, [kept]);

  // Each channel judged on its own quantity against its own threshold,
  // and shown on its own surface: the frame around the photo is SY, the
  // highlight behind the name is WHS 000. The same rule the printed
  // sheet marks with, from the same function, so a card cannot be green
  // here and plain on paper.
  //
  // On everything the style sold, hidden colours too: whether it should
  // repeat does not change with what the page is showing. The card's own
  // TOTAL is of the colours above it.
  const soldAll = (r, channel) => sum({ ...r, colorways: allColorways(r) }, channel);
  const syMark = (r) => (r.next_season_loaded
    ? repeatVerdict(r.repeats_next, soldAll(r, 'sy'), sales.threshold) : null);
  const whsMark = (r) => (r.next_season_loaded
    ? repeatVerdict(r.repeats_next, soldAll(r, 'whs_000'), sales.whsThreshold) : null);

  async function run(e) {
    e.preventDefault();
    // Without a season there is nothing to fetch and no report to file it
    // against. A blank collection is a real choice — the sheet then covers
    // the whole season, one section per collection.
    if (!season) { showToast('Pick a season', 'error'); return; }
    const scope = sales.collection.trim();
    try {
      await api.createReport({
        // Saved with the report and printed, so it is the same words for
        // whoever opens it next.
        title: inEnglish(() => `Historical matrix — ${scope || `${season}, all collections`}`),
        kind: KIND,
        season,
        prepared_by: preparedBy,
        filters: {
          // Left out when blank rather than sent empty: the print sheet
          // reads these straight into its query string, and collection=
          // would be a filter matching nothing instead of no filter.
          ...(scope ? { collection: scope } : {}),
          season,
          start_date: sales.range.from,
          end_date: sales.range.to,
          sy_threshold: sales.threshold,
          whs_000_threshold: sales.whsThreshold,
          view: 'sales',
        },
      });
      showToast('Report created — fetching sales…');
      load();

      // The figures are the point, so Run gets them. Both sources are live
      // calls; the report is already saved if this fails, and the fetch can
      // be repeated without creating another.
      setFetching(true);
      try {
        const done = await api.fetchSales(
          season, sales.range.from, sales.range.to);
        const summary = done
          .map((d) => `${d.channel === 'SY' ? 'SY' : '000'} ${d.matched}`)
          .join(', ');
        const missed = done.reduce((n, d) => n + d.unmatched, 0);
        showToast(`Sales loaded — ${summary}`
          + (missed ? `, ${missed} unmatched` : ''));
        setStamp((n) => n + 1);    // the sheet re-reads what just landed
      } catch (err) {
        showToast(`Report saved, but the fetch failed: ${err.message}`, 'error');
      } finally {
        setFetching(false);
      }
    } catch (err) { showToast(err.message, 'error'); }
  }

  async function move(r, status) {
    const extra = {};
    if (status === 'approved' || status === 'rejected') {
      const by = window.prompt(
        status === 'approved' ? 'Approved by?' : 'Sent back by?', '');
      if (by === null) return;
      extra.by = by;
      extra.note = window.prompt('Anything to add?', '') || '';
    }
    try {
      await api.setReportStatus(r.id, status, extra);
      showToast(
        status === 'submitted' ? 'Sent for approval'
          : status === 'approved' ? 'Approved'
            : status === 'rejected' ? 'Sent back' : 'Reopened');
      load();
    } catch (err) { showToast(err.message, 'error'); }
  }

  async function confirmDelete() {
    const r = toDelete;
    setToDelete(null);
    try { await api.deleteReport(r.id); showToast(`“${r.title}” deleted`); load(); }
    catch (err) { showToast(err.message, 'error'); }
  }

  const exportHref = (r) => {
    const qs = new URLSearchParams(
      Object.entries(r.filters || {}).filter(([, v]) => v));
    return `/api/styles/export.csv?${qs}`;
  };

  // The sheet this page is for, before it is filed as a run.
  const previewHref = `/print?${new URLSearchParams(
    Object.entries({
      view: 'sales', collection: sales.collection, season,
      start_date: sales.range.from, end_date: sales.range.to,
      // The sheet colours against these; without them the preview prints
      // plain while the saved report does not.
      sy_threshold: sales.threshold,
      whs_000_threshold: sales.whsThreshold,
    }).filter(([, v]) => v))}`;

  return (
    <>
      {/* The same bar as the Matrix, in the same two lines: the name
          and the row of sheets above, and everything that decides which
          cards below — the filter at the left, the search and the
          pickers at the right.

          It had them on one line, with the season and the collection
          riding up beside the tabs, which made this the one sheet whose
          header was a different shape from the other five. What stays
          on the page is the part that is this screen's own question:
          over which weeks, and above what.

          The five band links are still hidden (30 Nov): the row of
          sheets is how you get from here to the other matrices. */}
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />

          <div className="mx-sheets">
            {MATRICES.map(([sheet, label]) => (
              <Link key={label} className="card-title tab"
                to={`/matrix${sheet ? `?sheet=${sheet}` : ''}`}>{label}</Link>
            ))}
            <span className="card-title tab on">Historical</span>
          </div>
          <BandRight />
        </div>

        {/* The second line. Narrowing the figures to the garments the
            question is about: a season's sales run to three hundred
            cards, and "how did the 1 Ply crews do" was a thing to read
            by eye until now.

            It narrows what is DRAWN, not what was pulled — the report
            filed underneath still holds the period and the thresholds,
            which is the question that was asked. */}
        <div className="band-row mx-bar-line">
          {sheetRows?.length > 0 && (
            <div className="mx-bar-filter">
              <WarehousePill picked={warehouses} onPick={setWarehouses}
                byColor={whsByColor} onByColor={setWhsByColor} />
              <BodyTypePill picked={bodies} onPick={setBodies} />
              <AttrFilter
                columns={columns}
                filters={colFilters}
                setFilters={setColFilters}
                options={colOptions}
                others={warehouses.length + bodies.length}
                onClear={() => { setColFilters({}); setWarehouses([]); setBodies([]); }}
              />
            </div>
          )}

          {/* Everything that steers the sheet, at the right, in the
              Matrix's own order: find, season, collection, print. No
              labels — a select showing F26 over the word "Season" is
              the word spending a line to name what the value already
              says. */}
          <div className="mx-bar-pick">
            {sheetRows?.length > 0 && (
              <span className="mx-bar-find">
                <input className="input" type="search" value={query}
                  placeholder="Find a style" aria-label="Find a style"
                  onChange={(e) => setQuery(e.target.value)} />
                <span className="result-count">
                  {query.trim() || filterCount || warehouses.length || bodies.length
                    ? `${kept.length} of ${sheetRows.length}`
                    : `${sheetRows.length} styles`}
                  {whsByColor && warehouses.length > 0
                    && ` · ${kept.reduce((n, r) => n + r.colorways.length, 0)} colors`}
                </span>
              </span>
            )}

            {/* Picked here, as on the Matrix, and it moves the whole app
                rather than this page alone. */}
            <select className="input mx-bar-season" value={season}
              aria-label="Season"
              title={seasonName(season) || 'Choose a season'}
              onChange={(e) => writeSeason(e.target.value)}>
              <option value="">Season…</option>
              {(meta?.seasons || []).map((x) => (
                <option key={x.code} value={x.code}>{x.code}</option>
              ))}
            </select>

            {/* The filter the sheet is actually drawn through. It was a
                secret for a day — seeded from the last run with no field
                on the page — so wherever it goes it goes in sight.

                No + beside it, unlike the Matrix: a collection is made
                where styles are put into it, and this page only reads. */}
            <select className="input mx-bar-coll" value={sales.collection}
              disabled={!season} aria-label="Collection"
              title={season ? `${collections.length} collections in ${season}` : ''}
              onChange={(e) => setSales((x) => (
                { ...x, collection: e.target.value }))}>
              <option value="">
                {season ? 'All collections' : '—'}
              </option>
              {collections.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>

            {/* Where it is on every other sheet. It was in the form's
                submit row beside Run, which read as a second way to run
                the report rather than as the printer. */}
            {season && (
              <Link className="btn-chip" to={previewHref}>
                <Printer size={15} /> Print
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="page page-wide">
        <section className="card card-pad">
          <form className="form-grid" onSubmit={run}>
              <Field label="Sales period" className="span-2">
                <DateRange value={sales.range}
                  onChange={(v) => setSales((s) => ({ ...s, range: v }))} />
              </Field>
              <Field label="SY Threshold">
                <TextInput value={sales.threshold}
                  onChange={(v) => setSales((s) => ({ ...s, threshold: v }))}
                  placeholder="e.g. 10" />
              </Field>
              <Field label="000 Wholesale Threshold">
                <TextInput value={sales.whsThreshold}
                  onChange={(v) => setSales((s) => ({ ...s, whsThreshold: v }))}
                  placeholder="e.g. 10" />
              </Field>
              <Field label="Prepared by">
                <TextInput value={preparedBy} onChange={setPreparedBy}
                  placeholder="Your name" />
              </Field>
              <div className="rep-submit">
                <button type="submit" className="btn btn-save" disabled={fetching}>
                  {fetching ? 'Fetching sales…' : 'Run'}
                </button>
              </div>
          </form>
        </section>

        {/* The figures. Below the form because the form is the question
            and this is the answer, and above the filed runs because the
            runs are a record of questions already asked. */}
        {sheetRows === null && <div className="spinner" aria-label="Loading" />}
        {sheetRows?.length === 0 && season && (
          <p className="result-count">
            Nothing in {seasonName(season)}{scope && ` — ${scope}`} yet.
          </p>
        )}
        {sheetRows?.length > 0 && !fetched && (
          <p className="result-count">
            {from && to
              ? 'These dates have not been pulled yet — press Run.'
              : 'Set a period and press Run for the figures.'}
          </p>
        )}

        {/* A sheet narrowed down to nothing has to say so. Without this
            the cards simply vanish, which reads as a season with no
            sales in it rather than as a search with no hits. */}
        {sheetRows?.length > 0 && kept.length === 0 && (
          <p className="result-count">
            {query.trim()
              ? `No style matches \u201c${query.trim()}\u201d.`
              : 'No style answers the filter.'}
          </p>
        )}

        {/* The key, above the sheet rather than over it: a panel that
            hovers is beside whichever cards it happens to cover. Shut
            until it is wanted. */}
        {sheetRows?.length > 0 && <LegendKey rows={SALES_LEGEND} flow />}

        <div className={`rep-sheet${busy ? ' is-busy' : ''}`} aria-busy={busy}>
        {blocks.map((g) => (
          <section className="card mx-sheet" key={g.name}>
            <div className="mx-layout-head">
              <h3 className="card-title">{g.name}</h3>
              <span className="result-count">{g.items.length} styles</span>
            </div>
            <div className="sheet-grid">
              {g.items.map((r) => (
                <SheetCard
                  key={r.id}
                  style={r}
                  index={g.numbers[r.id]}
                  view="sales"
                  // SEND TO PB and the like are for the Matrix (28 Dec 2026).
                  notes={false}
                  frameMark={syMark(r)}
                  nameMark={whsMark(r)}
                  onOpen={(style) => navigate(`/edit/${style.id}`)}
                />
              ))}
            </div>
          </section>
        ))}
        </div>

        {rows === null && <div className="spinner" aria-label="Loading" />}
        {rows?.length === 0 && (
          <p className="result-count">Nothing run yet.</p>
        )}

        {rows?.map((r) => (
          <section key={r.id} className="card rep">
            <div className="rep-head">
              <span className={`rep-status ${r.status}`}>{r.status}</span>
              <span className="rep-title">{r.title}</span>
              {r.season && <span className="acc-season">{r.season}</span>}
              {period(r.filters) && (
                <span className="rep-period" title="The period this report covers">
                  {period(r.filters)}
                </span>
              )}
              {r.filters?.whs_000_threshold && (
                <span className="rep-threshold" title="WHS 000 highlight threshold">
                  000 ≥ {r.filters.whs_000_threshold}
                </span>
              )}
              {r.filters?.sy_threshold && (
                <span className="rep-threshold" title="SY highlight threshold">
                  SY ≥ {r.filters.sy_threshold}
                </span>
              )}
              <span className="rep-actions">
                <Link className="icon-btn" title="Printable review sheet"
                  aria-label={`Print ${r.title}`}
                  to={`/print?${new URLSearchParams(
                    Object.entries({ ...(r.filters || {}), title: r.title })
                      .filter(([, v]) => v))}`}>
                  <Printer size={18} />
                </Link>
                <a className="icon-btn" href={exportHref(r)} title="Export this report as CSV"
                  aria-label={`Export ${r.title}`}><Download size={18} /></a>
                {r.status === 'draft' && (
                  <button type="button" className="btn-chip" onClick={() => move(r, 'submitted')}>
                    <Send size={15} /> Submit
                  </button>
                )}
                {r.status === 'submitted' && (
                  <>
                    <button type="button" className="btn-chip ok"
                      onClick={() => move(r, 'approved')}><Check size={15} /> Approve</button>
                    <button type="button" className="btn-chip ghost"
                      onClick={() => move(r, 'rejected')}><Undo2 size={15} /> Send back</button>
                  </>
                )}
                {(r.status === 'approved' || r.status === 'rejected') && (
                  <button type="button" className="btn-chip ghost" onClick={() => move(r, 'draft')}>
                    <Undo2 size={15} /> Reopen
                  </button>
                )}
                <button type="button" className="icon-btn danger" title="Delete report"
                  aria-label={`Delete ${r.title}`} onClick={() => setToDelete(r)}>
                  <Trash2 size={18} />
                </button>
              </span>
            </div>

            {r.note && <p className="rep-note">{r.note}</p>}

            <p className="rep-trail">
              {r.prepared_by ? `Prepared by ${r.prepared_by}` : 'Prepared'} · {when(r.created_at)}
              {r.submitted_at && <> · submitted {when(r.submitted_at)}</>}
              {r.decided_at && (
                <> · {r.status === 'approved' ? 'approved' : 'sent back'} by{' '}
                  {r.decided_by || 'someone'} {when(r.decided_at)}
                  {r.decision_note && <> — “{r.decision_note}”</>}
                </>
              )}
            </p>
          </section>
        ))}
      </main>

      <ConfirmDialog
        open={!!toDelete}
        danger
        title="Delete this run?"
        message={toDelete
          ? `“${toDelete.title}” will be removed. The styles it covers are not affected.`
          : ''}
        confirmLabel="Delete"
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
