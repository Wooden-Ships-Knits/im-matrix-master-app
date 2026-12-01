import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, CirclePlus, Download, Printer, Send, Check, Undo2, Trash2, Ruler, ListChecks, Palette, SwatchBook } from 'lucide-react';
import { api } from '../api.js';
import {
  Field, TextInput, DateRange, ConfirmDialog, useToast,
} from '../components/ui.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useSeason, writeSeason, seasonName } from '../season.js';

// The other five matrices, so the row at the top of this page is the row
// at the top of theirs and the last tab is not a one-way door. They are
// links rather than tabs because they are another screen — and the
// season is not in them: every one of those sheets reads the app's.
const MATRICES = [
  ['', 'Matrix Master'], ['pricing', 'Pricing Matrix'],
  ['syav', 'SY-AV Matrix'], ['000av', '000-AV Matrix'], ['shoot', 'Shoot'],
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
 * The Sales Historical Matrix: what the season's styles actually sold,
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

  async function run(e) {
    e.preventDefault();
    // Without a season there is nothing to fetch and no report to file it
    // against. A blank collection is a real choice — the sheet then covers
    // the whole season, one section per collection.
    if (!season) { showToast('Pick a season', 'error'); return; }
    const scope = sales.collection.trim();
    try {
      await api.createReport({
        title: `Sales history — ${scope || `${season}, all collections`}`,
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
      <header className="band">
        <div className="band-row">
          <Wordmark />
          {/* Hidden — 30 Nov 2026, the same way the Matrix hid them. The
              row of sheets at the top of the page is how you get from
              here to the other matrices now, and these five put the whole
              app back in the band of a screen that is one click in. The
              routes all still work; uncomment to put them back.
          <Link to="/matrix" className="band-link"><Ruler size={18} /> Matrix</Link>
          <Link to="/browse" className="band-link"><Search size={18} /> Browse / Edit</Link>
          <Link to="/checklist" className="band-link"><ListChecks size={18} /> Checklist</Link>
          <Link to="/colors" className="band-link"><SwatchBook size={18} /> Color Table</Link>
          <Link to="/design" className="band-link"><Palette size={18} /> Design</Link> */}
        </div>
      </header>

      <main className="page">
        <section className="card card-pad">
          <div className="mx-sheets">
            {MATRICES.map(([sheet, label]) => (
              <Link key={label} className="card-title tab"
                to={`/matrix${sheet ? `?sheet=${sheet}` : ''}`}>{label}</Link>
            ))}
            <span className="card-title tab on">Sales Historical</span>
          </div>

          <form className="form-grid" onSubmit={run} style={{ marginTop: 14 }}>
              {/* Picked here, as on the Matrix, and it moves the whole app
                  rather than this page alone. */}
              <Field label="Season" hint={seasonName(season) || 'Required'}>
                <select className="input" value={season} required
                  onChange={(e) => writeSeason(e.target.value)}>
                  <option value="">Choose a season…</option>
                  {(meta?.seasons || []).map((x) => (
                    <option key={x.code} value={x.code}>{x.code}</option>
                  ))}
                </select>
              </Field>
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
                <Link className="btn-chip" to={previewHref}>
                  <Printer size={15} /> Preview the sheet
                </Link>
              </div>
          </form>
        </section>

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
