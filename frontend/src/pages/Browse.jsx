import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CirclePlus, Play, Pencil, Trash2, Download, ClipboardList, Ruler, ListChecks, Palette, SwatchBook } from 'lucide-react';
import { api } from '../api.js';
import { Field, Combo, ConfirmDialog, useToast } from '../components/ui.jsx';
import { useSeason, writeSeason, readSeason, applySeasonTheme } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SignOut from '../components/SignOut.jsx';
import SfUpload from '../sections/SfUpload.jsx';

const fmt$ = (v) => (v == null ? '—' : `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
const fmtKg = (v) => (v == null ? '—' : Number(v).toFixed(3));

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

  // Two views under one header: the style list, and the Salesforce upload
  // (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7).
  // In the address (/#/browse?view=salesforce) so a reload stays put. A
  // guest never gets the second one: no tab, and the address alone does
  // not open it — the API would refuse every call anyway.
  const [params, setParams] = useSearchParams();
  const view = !readOnly && params.get('view') === 'salesforce' ? 'salesforce' : 'styles';
  const showView = (next) => setParams(next === 'salesforce' ? { view: 'salesforce' } : {}, { replace: true });

  // Where the season filter starts: the one chosen on the front door.
  // Browse used to open on every season at once, which is right for
  // "find me that style from two years ago" and wrong for the other
  // ninety-nine times, when the style is in the season being worked on.
  // Read once, on the way in — this is a starting point, not a lock, and
  // a page whose filter moved under you mid-search would be worse.
  const season = useSeason();

  const [meta, setMeta] = useState(null);
  const [filters, setFilters] = useState({ season, q: '', color: '', size: '' });
  const [results, setResults] = useState(null);
  // the filters that produced what is on screen, which is what exports
  const [applied, setApplied] = useState({ season, q: '', color: '', size: '' });
  const [openId, setOpenId] = useState(null);
  const [details, setDetails] = useState({});   // id -> full style
  const [toDelete, setToDelete] = useState(null);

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

  useEffect(() => { api.meta().then(setMeta).catch(() => {}); }, []);
  useEffect(() => { search(); /* the season chosen on the front door */ }, []); // eslint-disable-line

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

  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }));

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
            <Link to="/matrix" className="band-link"><Ruler size={18} /> Matrix</Link>
            <Link to="/checklist" className="band-link"><ListChecks size={18} /> Checklist</Link>
            <Link to="/report" className="band-link"><ClipboardList size={18} /> Sales</Link>
            <Link to="/colors" className="band-link"><SwatchBook size={18} /> Color Table</Link>
            <Link to="/design" className="band-link"><Palette size={18} /> Design</Link>
          </>)} */}
          {!readOnly && (
            <div className="browse-views" role="tablist" aria-label="What to browse">
              <button type="button" role="tab" aria-selected={view === 'styles'}
                className={`card-title tab${view === 'styles' ? ' on' : ''}`}
                onClick={() => showView('styles')}>Styles</button>
              <button type="button" role="tab" aria-selected={view === 'salesforce'}
                className={`card-title tab${view === 'salesforce' ? ' on' : ''}`}
                onClick={() => showView('salesforce')}>Salesforce upload</button>
            </div>
          )}
          {readOnly && <span className="band-guest">Viewing as guest</span>}
          {/* Here as well as on the front door, because a guest never
              sees the front door: this is the whole app for them, and
              without it "Continue as guest" lasts twelve hours. */}
          <SignOut />
        </div>
      </header>

      {view === 'salesforce' ? <SfUpload seasons={meta?.seasons || []} /> : (
      <main className="page">
        {/* -------- Query panel -------- */}
        <section className="card query-card">
          <h2 className="query-title">Query</h2>
          <form className="query-grid" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <Field label="Season">
              {/* Searches on pick. Choosing from a list is a decision, not a
                  keystroke — there is nothing more to type afterwards, so
                  making it wait for the button just adds a step. The text
                  fields still wait for Search or Enter. */}
              <select className="input" value={filters.season}
                onChange={(e) => {
                  const code = e.target.value;
                  const next = { ...filters, season: code };
                  setFilters(next);
                  search(next);
                  // Picking a season here is picking THE season: the rest
                  // of the app follows, so going on to the Matrix does not
                  // land you back in the one you just left. "All seasons"
                  // is a wider search, not a change of season, so it
                  // leaves the chosen one alone.
                  if (code) writeSeason(code);
                }}>
                <option value="">All seasons</option>
                {meta?.seasons.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
              </select>
            </Field>
            <Field label="Style">
              <Combo value={filters.q} onChange={set('q')} placeholder="Any style name"
                options={(results || []).map((r) => r.name)} allowNew />
            </Field>
            <Field label="Color">
              <Combo value={filters.color} onChange={set('color')} placeholder="Any colorway"
                options={meta?.colorNames || []} allowNew />
            </Field>
            {/* <Field label="Size">
              <select className="input" value={filters.size}
                onChange={(e) => set('size')(e.target.value)}>
                <option value="">All sizes</option>
                {meta?.sizes.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field> */}
            <button type="submit" className="btn btn-search">Search</button>
          </form>
        </section>

        {/* -------- Results -------- */}
        {results === null && <div className="spinner" aria-label="Loading" />}
        {results?.length === 0 && (
          <p className="result-count">No styles match — try clearing a filter, or add a new style.</p>
        )}
        {results?.length > 0 && (
          <div className="result-bar">
            <p className="result-count">{results.length} style{results.length === 1 ? '' : 's'} found</p>
            <a className="btn-chip export"
              href={`/api/styles/export.csv?${new URLSearchParams(
                Object.entries(applied).filter(([, v]) => v)).toString()}`}
              title="One row per style, size and colourway, matching these filters">
              <Download size={16} /> Export CSV
            </a>
          </div>
        )}

        {results?.map((s) => (
          <section key={s.id} className="card acc">
            <button type="button" className="acc-head" onClick={() => toggle(s.id)}
              aria-expanded={openId === s.id}>
              <Play size={16} fill="currentColor"
                className={`caret ${openId === s.id ? 'open' : ''}`} />
              {s.season && <span className="acc-season">{s.season}</span>}
              <span className="acc-name">{s.name}</span>
              <span className="acc-count">({s.colorway_count} colorway{s.colorway_count === 1 ? '' : 's'})</span>
              <span className="acc-actions" onClick={(e) => e.stopPropagation()}>
                {s.status === 'draft' && <span className="badge-draft">DRAFT</span>}
                {!readOnly && (<>
                  <button type="button" className="icon-btn" title="Edit style"
                    aria-label={`Edit ${s.name}`}
                    onClick={() => navigate(`/edit/${s.id}`)}>
                    <Pencil size={19} />
                  </button>
                  <button type="button" className="icon-btn danger" title="Delete style"
                    aria-label={`Delete ${s.name}`}
                    onClick={() => setToDelete(s)}>
                    <Trash2 size={19} />
                  </button>
                </>)}
              </span>
            </button>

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
                              <td>{details[s.id].sku_code || '—'}</td>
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
      </main>
      )}

      <ConfirmDialog
        open={!!toDelete}
        danger
        title="Delete this style?"
        message={toDelete ? `“${toDelete.name}” and all of its colorways, BOM lines and measurements will be removed. This cannot be undone.` : ''}
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
