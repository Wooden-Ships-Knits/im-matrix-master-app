import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useSeason, seasonName } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';
import { ConfirmDialog } from '../components/ui.jsx';
import { canWrite, readSession } from '../session.js';
import { mountSpecBuilder, scratchPolaDoc, exampleState } from '../spec/builder.js';

/**
 * Spec & Pola: the paper spec and the pola, drawn and kept in the app.
 *
 * /spec                  the season's styles, which have a sheet, and the
 *                        loose sheets (a pola started from scratch)
 * /spec/style/:styleId   one style's sheet. It is created on the first change,
 *                        so opening a style leaves no empty row behind.
 * /spec/sheet/:sheetId   a loose sheet
 *
 * The editor itself is spec/builder.js. This page loads the sheet, hands it
 * the style's SPEC sticker, and saves the sheet whole a moment after each
 * change. Every save names the version it started from, so two people
 * cannot silently overwrite each other (migration 0040).
 *
 * A guest opens the sheets there are, to read, print or export. Nothing is
 * drawn, so nothing is saved.
 */

const SAVE_AFTER_MS = 700;
const DRAFT = 'im-master:spec-draft:';

const timeOf = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  const today = new Date().toDateString() === d.toDateString();
  return today ? `${p(d.getHours())}:${p(d.getMinutes())}`
    : `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

function Band({ title }) {
  return (
    <header className="band mx-bar">
      <div className="band-row">
        <Wordmark />
        <div className="mx-sheets">
          <Link to="/spec" className={`card-title tab${title ? '' : ' on'}`}>Spec &amp; Pola</Link>
          {title && <span className="card-title tab on">{title}</span>}
        </div>
        <SeasonTag />
        <BandRight />
      </div>
    </header>
  );
}

function SheetCounts({ r }) {
  if (!r.sheet_id) return <span className="muted">No sheet yet</span>;
  const bits = [];
  if (r.measures) bits.push(`${r.measures} measurement${r.measures === 1 ? '' : 's'}`);
  if (r.pieces) bits.push(`${r.pieces} pola piece${r.pieces === 1 ? '' : 's'}`);
  return <span>{bits.join(' · ') || 'Started, still empty'}</span>;
}

function SpecList() {
  const season = useSeason();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState(null);
  const mayDraw = canWrite(readSession());

  const load = useCallback(() => {
    setError('');
    api.specSheets(season).then(setData).catch((e) => setError(e.message));
  }, [season]);
  useEffect(() => { setData(null); load(); }, [load]);

  const styles = data?.styles || [];
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return styles.filter((r) => {
      if (show === 'with' && !r.sheet_id) return false;
      if (show === 'without' && r.sheet_id) return false;
      const hay = `${r.name} ${r.style_code || ''} ${r.collection || ''}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [styles, q, show]);
  const withSheet = styles.filter((r) => r.sheet_id).length;

  const startLoose = async (example) => {
    setBusy(true); setError('');
    try {
      const made = await api.createSpec({ doc: example ? exampleState() : scratchPolaDoc() });
      navigate(`/spec/sheet/${made.id}${example ? '' : '?tab=pola'}`);
    } catch (e) {
      setError(e.message); setBusy(false);
    }
  };
  const dropLoose = async () => {
    try { await api.deleteSpec(dropping.sheet_id); setDropping(null); load(); } catch (e) { setError(e.message); setDropping(null); }
  };

  let groupName = null;
  return (
    <>
      <Band />
      <main className="page">
        <section className="card card-pad">
          <div className="sp-head">
            <div>
              <h2 className="card-title">Spec &amp; Pola{season ? ` · ${seasonName(season)}` : ''}</h2>
              <p className="card-sub">
                One sheet per style: the measurements drawn on the garment, X/S to X/L graded
                by the Grading St2 standard, the notes, and the pola pieces. Sheets save as you work.
              </p>
            </div>
            {mayDraw && (
              <div className="sp-actions">
                <button type="button" className="btn btn-save" disabled={busy} onClick={() => startLoose(false)}>
                  New pola from scratch
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => startLoose(true)}
                  title="A copy of the AUTUMN LEAF CREW CHUNKY paper spec, to see how a finished sheet looks">
                  Open the worked example
                </button>
              </div>
            )}
          </div>
          {error && <p className="sp-error">{error}</p>}
          {!season ? (
            <p className="muted">Choose a season on the <Link to="/">main menu</Link> to see its styles.</p>
          ) : !data ? (
            !error && <p className="muted">Loading…</p>
          ) : (
            <>
              <div className="sp-filters">
                <input className="input sp-find" type="search" placeholder="Find a style, code or collection"
                  value={q} onChange={(e) => setQ(e.target.value)} />
                <select className="input sp-show" value={show} onChange={(e) => setShow(e.target.value)}>
                  <option value="all">All {styles.length} styles</option>
                  <option value="with">With a sheet ({withSheet})</option>
                  <option value="without">Without a sheet ({styles.length - withSheet})</option>
                </select>
              </div>
              {shown.length === 0 ? (
                <p className="muted">No style matches.</p>
              ) : (
                <table className="data-table sp-table">
                  <thead>
                    <tr><th>Style</th><th>Code</th><th>On the sheet</th><th>Last revision</th><th>Saved</th><th /></tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => {
                      const head = r.collection !== groupName ? (groupName = r.collection) : undefined;
                      return [
                        head !== undefined && (
                          <tr key={`g-${r.collection}`} className="sp-group"><td colSpan={6}>{r.collection || 'No collection'}</td></tr>
                        ),
                        <tr key={r.style_id}>
                          <td><Link to={`/spec/style/${r.style_id}`} className="sp-name">{r.name}</Link></td>
                          <td className="sp-code">{r.style_code}</td>
                          <td><SheetCounts r={r} /></td>
                          <td>{r.last_revision || <span className="muted">–</span>}</td>
                          <td>{r.updated_at ? timeOf(r.updated_at) : <span className="muted">–</span>}</td>
                          <td className="sp-go">
                            {(r.sheet_id || mayDraw) && (
                              <Link to={`/spec/style/${r.style_id}`} className="btn-ghost sp-open">
                                {r.sheet_id ? 'Open' : 'Start'}
                              </Link>
                            )}
                          </td>
                        </tr>,
                      ];
                    })}
                  </tbody>
                </table>
              )}
            </>
          )}
        </section>

        {data?.loose?.length > 0 && (
          <section className="card card-pad sp-loose">
            <h2 className="card-title">Loose sheets</h2>
            <p className="card-sub">Started from scratch, not a style&apos;s yet.</p>
            <table className="data-table sp-table">
              <thead><tr><th>Name</th><th>On the sheet</th><th>Saved</th><th /></tr></thead>
              <tbody>
                {data.loose.map((r) => (
                  <tr key={r.sheet_id}>
                    <td><Link to={`/spec/sheet/${r.sheet_id}`} className="sp-name">{r.title}</Link></td>
                    <td><SheetCounts r={r} /></td>
                    <td>{timeOf(r.updated_at)}</td>
                    <td className="sp-go">
                      <Link to={`/spec/sheet/${r.sheet_id}`} className="btn-ghost sp-open">Open</Link>
                      {mayDraw && (
                        <button type="button" className="btn-ghost danger sp-open" onClick={() => setDropping(r)}>Delete</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
      <ConfirmDialog open={!!dropping} danger title="Delete this sheet?"
        message={`"${dropping?.title}" and everything drawn on it will be gone. Export it first to keep a copy.`}
        confirmLabel="Delete" onConfirm={dropLoose} onCancel={() => setDropping(null)} />
    </>
  );
}

function SpecEditor({ styleId, sheetId }) {
  const [params] = useSearchParams();
  const hostRef = useRef(null);
  const engineRef = useRef(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [draft, setDraft] = useState(null);
  const [reload, setReload] = useState(0);
  const mayDraw = canWrite(readSession());
  const saver = useRef({ id: null, version: null, timer: 0, saving: false, dirty: false, changes: 0, conflict: false });
  const draftKey = DRAFT + (styleId ? `style-${styleId}` : `sheet-${sheetId}`);

  useEffect(() => {
    let live = true;
    setMeta(null); setError(''); setConflict(false);
    (styleId ? api.specForStyle(styleId) : api.specSheet(sheetId))
      .then((m) => { if (live) setMeta(m); })
      .catch((e) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [styleId, sheetId, reload]);

  // A copy of the sheet is kept in this browser while a save is on its way,
  // and dropped once the server has it. One left behind is a save that never
  // arrived: a dropped connection, a session that ran out, a closed tab.
  const writeDraft = (doc) => {
    try { localStorage.setItem(draftKey, JSON.stringify({ at: new Date().toISOString(), doc })); } catch { /* full or blocked */ }
  };
  const clearDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* fine */ } };

  // saved | pending | saving | failed | conflict, on the editor's element.
  const mark = (state) => { if (hostRef.current) hostRef.current.dataset.save = state; };

  const save = useCallback(async (force = false) => {
    const s = saver.current; const engine = engineRef.current;
    if (!mayDraw || !engine || s.saving || (s.conflict && !force) || (!s.dirty && !force)) return;
    s.saving = true; s.dirty = false;
    const seen = s.changes;
    const doc = engine.getDoc();
    writeDraft(doc);
    engine.setSaveState('Saving…'); mark('saving');
    try {
      const out = s.id == null
        ? await api.createSpec({ style_id: styleId ? Number(styleId) : null, doc })
        : await api.saveSpec(s.id, { doc, version: s.version, force });
      s.id = out.id; s.version = out.version; s.conflict = false;
      setConflict(false);
      if (s.changes === seen) clearDraft();
      engine.setSaveState(`Saved ${timeOf(out.updated_at)}`);
      mark(s.changes === seen ? 'saved' : 'pending');
    } catch (e) {
      s.dirty = true;
      if (e.status === 409) {
        s.conflict = true; setConflict(true);
        engine.setSaveState('Not saved: someone else saved this sheet', true); mark('conflict');
      } else {
        engine.setSaveState(`Not saved: ${e.message}`, true); mark('failed');
      }
    } finally {
      s.saving = false;
      // Changes made while the save was out go in the next one. A failed save
      // waits for the next change rather than retrying in a loop.
      if (s.changes !== seen && !s.conflict) {
        clearTimeout(s.timer); s.timer = setTimeout(() => save(), SAVE_AFTER_MS);
      }
    }
  }, [styleId, draftKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!meta || !hostRef.current) return undefined;
    const s = saver.current;
    Object.assign(s, { id: meta.sheet?.id ?? null, version: meta.sheet?.version ?? null, dirty: false, changes: 0, conflict: false });
    const schedule = () => {
      s.dirty = true; s.changes += 1;
      if (s.conflict) return;
      mark('pending');
      clearTimeout(s.timer);
      s.timer = setTimeout(() => save(), SAVE_AFTER_MS);
    };
    const startFrom = async (id) => {
      try {
        const other = await api.specSheet(id);
        const doc = { ...other.sheet.doc, revisions: [], baseline: null, example: false };
        engineRef.current?.replaceDoc(doc, `Started from ${other.style?.season || ''} ${other.style?.name || other.sheet.title}. Undo brings the empty sheet back.`);
      } catch (e) { engineRef.current?.setSaveState(`Could not open that sheet: ${e.message}`, true); }
    };
    const engine = mountSpecBuilder(hostRef.current, {
      doc: meta.sheet?.doc || null,
      sticker: meta.style?.sticker || null,
      tab: params.get('tab') === 'pola' ? 'pola' : 'spec',
      loose: !meta.style,
      related: meta.related || [],
      readOnly: !mayDraw,
      onChange: schedule,
      onStartFrom: startFrom,
    });
    engineRef.current = engine;
    engine.setSaveState(s.id ? `Saved ${timeOf(meta.sheet.updated_at)}`
      : mayDraw ? 'Saves with your first change' : 'No sheet yet');
    mark('saved');
    document.body.classList.add('sb-full');
    if (!mayDraw) {
      return () => {
        engine.destroy(); engineRef.current = null;
        document.body.classList.remove('sb-full');
      };
    }
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
      const newer = d && (!meta.sheet || new Date(d.at) > new Date(meta.sheet.updated_at));
      if (newer) setDraft(d); else if (d) clearDraft();
    } catch { /* unreadable draft: ignore */ }
    const warn = (e) => { if (s.dirty || s.saving) { e.preventDefault(); e.returnValue = ''; } };
    // A tab closed or reloaded inside the wait before a save: send it anyway.
    // keepalive lets the request outlive the page (up to 64KB, which a sheet
    // rarely reaches); the copy in this browser covers it when it does not.
    const flush = () => {
      if (!s.dirty || s.conflict || s.saving) return;
      const doc = engine.getDoc();
      writeDraft(doc);
      const sent = s.id == null
        ? api.createSpec({ style_id: styleId ? Number(styleId) : null, doc }, { keepalive: true })
        : api.saveSpec(s.id, { doc, version: s.version }, { keepalive: true });
      sent.then(clearDraft).catch(() => { /* the draft stays */ });
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pagehide', flush);
      clearTimeout(s.timer);
      if (s.dirty && !s.conflict) save();   // leaving the page: send what is pending
      engine.destroy(); engineRef.current = null;
      document.body.classList.remove('sb-full');
    };
  }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = meta ? (meta.style ? `${meta.style.name} · ${meta.style.season}` : meta.sheet?.title) : '';
  return (
    <>
      <Band title={title || '…'} />
      {conflict && (
        <div className="sp-bar sp-bar-bad">
          <span>Someone else saved this sheet after you opened it. Your changes are not saved yet.</span>
          <button type="button" className="btn-ghost" onClick={() => { clearDraft(); setReload((n) => n + 1); }}>Load theirs</button>
          <button type="button" className="btn btn-danger" onClick={() => save(true)}>Save mine over theirs</button>
        </div>
      )}
      {draft && (
        <div className="sp-bar">
          <span>Changes made on this computer at {timeOf(draft.at)} never reached the server.</span>
          <button type="button" className="btn btn-save" onClick={() => { engineRef.current?.replaceDoc(draft.doc, 'Unsaved changes brought back'); setDraft(null); }}>Bring them back</button>
          <button type="button" className="btn-ghost" onClick={() => { clearDraft(); setDraft(null); }}>Discard</button>
        </div>
      )}
      {error ? (
        <main className="page"><section className="card card-pad"><p className="sp-error">{error}</p><Link to="/spec">All sheets</Link></section></main>
      ) : (
        <div className="sb-host" ref={hostRef}>{!meta && <p className="muted sp-loading">Loading…</p>}</div>
      )}
    </>
  );
}

export default function Spec() {
  const { styleId, sheetId } = useParams();
  if (styleId || sheetId) {
    return <SpecEditor key={styleId ? `s${styleId}` : `k${sheetId}`} styleId={styleId} sheetId={sheetId} />;
  }
  return <SpecList />;
}
