import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, TriangleAlert, ChevronDown, ImagePlus } from 'lucide-react';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import { useToast } from '../components/ui.jsx';
import { useSeason } from '../season.js';
// Keeping the plan is the operator's job, asked for on 10 Dec 2026.
// Everybody reads it: the dates are what the rest of the work is timed
// against. The API refuses the writes regardless
// (auth.require_plan_writer); this is so nothing is offered that 403s.
import { canEditPlan, readSession } from '../session.js';
import ReleasePhotoUpload from '../sections/ReleasePhotoUpload.jsx';
import ReleaseBoard from '../sections/ReleaseBoard.jsx';
import DoublePhotos from '../sections/DoublePhotos.jsx';

// Plan or Releases, remembered in this browser.
const MODE_KEY = 'im-master:release-plan-mode';
const readMode = () => { try { return localStorage.getItem(MODE_KEY) || 'plan'; } catch { return 'plan'; } };
import { cardPhoto, firstTab, fmtRelease, fmtSynced, fmtTab, problemText } from '../releasePlan.js';

// Today as the calendar writes it, in the reader's own day.
const todayIso = () => new Date().toLocaleDateString('sv-SE');

/**
 * The season's release plan: which styles go out on which date, in PDM's
 * own photos.
 *
 * The releases are the Marketing Calendar's — its dates, names, TBD and
 * cancelled, and its collections. The styles in them are planned on the
 * board (Plan, sections/ReleaseBoard.jsx): dragged from the season's SY-AV
 * styles onto a release and a collection. Releases shows the result, one
 * tab per release, the way the Blast Planner will read it.
 * A style shows its SY-AV colours, each with the photo the bucket has under
 * its name: the sheet names styles, not colours
 * (docs/superpowers/specs/2026-12-03-release-plan-design.md, D1 and D6).
 */
/* Read once for the module rather than per component. The token lives in
   storage and the role on it cannot change while the page is open, and
   three components would otherwise ask the same question three ways. */
const mayKeepPlan = () => canEditPlan(readSession());

export default function ReleasePlan() {
  const toast = useToast();
  const season = useSeason();
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mode, setModeState] = useState(readMode);
  const setMode = (m) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* fine */ } };
  // The release whose tab is open. Kept across a Sync while it still
  // exists; otherwise the next release to come.
  const [tab, setTab] = useState(null);
  const tabRefs = useRef({});

  const load = (s) => api.releasePlan(s).then(setPlan);

  useEffect(() => {
    if (!season) { setPlan(null); return undefined; }
    let live = true;
    setPlan(null);
    api.releasePlan(season)
      .then((p) => { if (live) setPlan(p); })
      .catch((err) => {
        if (!live) return;
        setPlan({ releases: [], problems: [], source: null });
        toast?.(err.message || 'Could not load the release plan', 'error');
      });
    return () => { live = false; };
  }, [season]);

  const sync = async () => {
    setBusy(true);
    try {
      const p = await api.syncReleasePlan(season);
      setPlan(p);
      toast?.('Release plan synced');
    } catch (err) {
      toast?.(err.message || 'Sync failed', 'error');
      // The failure is recorded on the source; show it under the bar.
      load(season).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const src = plan?.source;
  const problems = plan?.problems || [];
  const releases = plan?.releases || [];
  const openId = releases.some((r) => r.id === tab) ? tab : firstTab(releases, todayIso());
  const open = releases.find((r) => r.id === openId);

  useEffect(() => {
    tabRefs.current[openId]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [openId]);

  // Left and right move between tabs, as a tab list should.
  const onTabKey = (e) => {
    const at = releases.findIndex((r) => r.id === openId);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step === undefined || at < 0) return;
    e.preventDefault();
    const next = releases[Math.min(Math.max(at + step, 0), releases.length - 1)];
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  return (
    <>
      {/* A bare band, like the Matrix and Browse since 30 Nov: the front
          door is the way between boards, and the wordmark is the way back
          to it. */}
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <SeasonTag />
          <BandRight />
        </div>
      </header>

      {/* Full width: a release reads like the sheet, style columns side by side. */}
      <main className="page page-wide">
        <section className="card card-pad">
          <div className="rp-titlebar">
            <h2 className="card-title">Release Plan</h2>
            {season && (
              <div className="rp-modes" role="tablist" aria-label="View">
                {[['plan', 'Plan'], ['releases', 'Releases']].map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={mode === k}
                    className={mode === k ? 'on' : undefined} onClick={() => setMode(k)}>{label}</button>
                ))}
              </div>
            )}
          </div>
          {!season && <p className="result-count">Choose a season on the main menu.</p>}
          {season && (
            <div className="rp-source">
              <ul className="rp-sources">
                <li>
                  <b>Releases</b> Marketing Calendar
                  {!plan?.calendar && <em> · not set up</em>}
                </li>
                <li>
                  <b>Styles</b> SY-AV, planned on the board
                </li>
                {plan?.doubles && (
                  <li>
                    <b>Shoot photos</b> Dropbox
                    {plan.doubles.folders?.length > 0 && ` ${plan.doubles.folders.join(', ')}`}
                    {` · ${plan.doubles.photos} double · ${plan.doubles.repeat_photos || 0} repeat colour`}
                    {plan.doubles.pending > 0 && <em> · {plan.doubles.pending} waiting to be copied</em>}
                  </li>
                )}
              </ul>
              {mayKeepPlan() && (<>
                <button type="button" className={`btn btn-ghost${uploading ? ' on' : ''}`}
                  aria-expanded={uploading} onClick={() => setUploading((v) => !v)}>
                  <ImagePlus size={15} /> Upload photo
                </button>
                <button type="button" className="btn btn-save" disabled={busy || !plan}
                  onClick={sync}>
                  <RefreshCw size={15} className={busy ? 'rp-spin' : undefined} />
                  {busy ? ' Syncing…' : ' Sync'}
                </button>
              </>)}
            </div>
          )}
          {src && (
            <p className="rp-status">
              {src.synced_at ? `Last synced ${fmtSynced(src.synced_at)}` : 'Not synced yet'}
              {plan?.sync_minutes > 0 && ` · syncs by itself every ${plan.sync_minutes} min`}
              {problems.length > 0 && ` · ${problems.length} need${problems.length === 1 ? 's' : ''} checking`}
              {src.last_error && (
                <span className="rp-error"> · Last sync failed: {src.last_error}</span>
              )}
              {plan?.doubles?.last_error && (
                <span className="rp-error"> · Dropbox: {plan.doubles.last_error}</span>
              )}
            </p>
          )}
        </section>

        {season && uploading && (
          <ReleasePhotoUpload season={season} onClose={() => setUploading(false)}
            onUploaded={() => load(season).catch(() => {})} />
        )}

        {season && plan === null && <p className="result-count">Loading…</p>}

        {season && plan && mode === 'plan' && (
          <ReleaseBoard season={season} readOnly={!mayKeepPlan()}
            onChanged={() => load(season).catch(() => {})} />
        )}

        {mode === 'releases' && releases.length > 0 && (
          <nav className="rp-tabs" role="tablist" aria-label="Releases" onKeyDown={onTabKey}>
            {releases.map((r) => (
              <button key={r.id} type="button" role="tab" id={`rp-tab-${r.id}`}
                ref={(el) => { tabRefs.current[r.id] = el; }}
                aria-selected={r.id === openId} aria-controls="rp-panel"
                tabIndex={r.id === openId ? 0 : -1} title={r.name}
                className={`rp-tabbtn${r.id === openId ? ' on' : ''}`
                  + `${r.tentative ? ' is-tbd' : ''}${r.cancelled ? ' is-cancelled' : ''}`}
                onClick={() => setTab(r.id)}>
                <span className="rp-tabdate">{fmtTab(r.date, r.end_date)}</span>
                <span className="rp-tabname">{r.name}</span>
                <span className="rp-tabcount">{r.styles.length}</span>
              </button>
            ))}
          </nav>
        )}

        {mode === 'releases' && open && (
          <div id="rp-panel" role="tabpanel" aria-labelledby={`rp-tab-${open.id}`}>
            <ReleaseBlock release={open} season={season}
              onChanged={() => load(season).catch(() => {})} />
          </div>
        )}

        {problems.length > 0 && (
          <section className="card card-pad rp-problems">
            <button type="button" className="rp-problems-toggle" aria-expanded={showProblems}
              onClick={() => setShowProblems((v) => !v)}>
              <TriangleAlert size={16} /> Needs checking ({problems.length})
              <ChevronDown size={16} className={showProblems ? 'rp-open' : undefined} />
            </button>
            {showProblems && (
              <ul className="rp-problem-list">
                {problems.map((p, i) => <li key={i}>{problemText(p)}</li>)}
              </ul>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function ReleaseBlock({ release: r, season, onChanged }) {
  // The release's styles under its collections, in the board's order; the
  // ones placed under no collection last.
  const groups = [...(r.collections || []), ''].map((c) => ({
    name: c, styles: r.styles.filter((s) => (s.release_collection || '') === c),
  })).filter((g) => g.styles.length);
  return (
    <section className={`card card-pad rp-release${r.cancelled ? ' is-cancelled' : ''}`}>
      <header className="rp-head">
        <h3 className="rp-date">{fmtRelease(r.date, r.end_date)}</h3>
        <span className="rp-name-rel">{r.name}</span>
        {r.tentative && <span className="rp-badge">TBD</span>}
        {r.cancelled && <span className="rp-badge rp-badge-cancel">Cancelled</span>}

        <span className="rp-count">
          {r.styles.length} style{r.styles.length === 1 ? '' : 's'}
        </span>
      </header>
      {r.styles.length === 0 ? (
        <p className="result-count">Nothing planned yet — drag styles onto this release in Plan.</p>
      ) : groups.map((g) => (
        <div key={g.name || '-'} className="rp-group-block">
          {(r.collections || []).length > 0 && (
            <h4 className="rp-collection">{g.name || 'No collection'} <small>{g.styles.length}</small></h4>
          )}
          <div className="rp-grid">
            {g.styles.map((s) => (
              <StyleCard key={`${r.key}-${s.style_id}`} s={s} releaseKey={r.key}
                season={season} onNoteSaved={onChanged} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

// A card is the style, its colours and the team's note. The photo and the
// name open the style editor; a colour chip only changes the photo, and the
// note is written in place — neither of those leaves the page.
function StyleCard({ s, releaseKey, season, onNoteSaved }) {
  const toast = useToast();
  const [picked, setPicked] = useState(null);       // a colour chosen by click
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(s.note || '');
  const [saving, setSaving] = useState(false);
  const base = cardPhoto(s);
  const photo = picked?.url || base.url;
  const showing = picked ? picked.colour : base.colour;

  const saveNote = async () => {
    setSaving(true);
    try {
      await api.setReleaseNote(season, releaseKey, s.style_id, draft);
      setEditing(false);
      onNoteSaved?.();
    } catch (err) {
      toast?.(err.message || 'Could not save the note', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rp-card">
      <Link to={`/edit/${s.style_id}`} className="rp-card-link" title="Open in the style editor">
        <div className="rp-photo">
          {photo
            ? <img src={photo} alt={showing ? `${s.name} in ${showing}` : s.name} loading="lazy" />
            : <span>No photo</span>}
        </div>
        <div className="rp-name">{s.name}</div>
      </Link>
      {s.colors.length === 0 ? (
        <p className="rp-nosy">Not on SY</p>
      ) : (
        <ul className="rp-colors" aria-label="SY colours">
          {s.colors.map((c, i) => (
            <li key={`${i}-${c.name}`}>
              <button type="button" title={c.photo_url ? `Show ${c.name}` : `${c.name} — no photo`}
                className={`rp-color${c.name === showing ? ' on' : ''}`}
                aria-pressed={c.name === showing} disabled={!c.photo_url}
                onClick={() => setPicked({ url: c.photo_url, colour: c.name })}>
                {c.photo_url ? <img src={c.photo_url} alt="" loading="lazy" /> : <i aria-hidden="true" />}
                <span>{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <DoublePhotos style={s} />
      <div className="rp-notes">
        {s.sheet_note && <span className="rp-sheetnote" title="From the sheet's INDEX">{s.sheet_note}</span>}
        {editing ? (
          <div className="rp-note-edit">
            <textarea className="input" rows={2} maxLength={500} value={draft} autoFocus
              placeholder="A note on this style in this release"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveNote(); }
                if (e.key === 'Escape') { setEditing(false); setDraft(s.note || ''); }
              }} />
            <div className="rp-note-acts">
              <button type="button" className="btn btn-ghost" disabled={saving}
                onClick={() => { setEditing(false); setDraft(s.note || ''); }}>Cancel</button>
              <button type="button" className="btn btn-save" disabled={saving} onClick={saveNote}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        ) : s.note ? (
          /* A note somebody else wrote still reads, for everybody. It
             stops being a button for the accounts that cannot save one:
             a thing that opens a box and then refuses the box is worse
             than a line of text. */
          mayKeepPlan() ? (
            <button type="button" className="rp-note" title="Edit the note"
              onClick={() => { setDraft(s.note); setEditing(true); }}>{s.note}</button>
          ) : <span className="rp-note is-read">{s.note}</span>
        ) : mayKeepPlan() ? (
          <button type="button" className="rp-note-add" onClick={() => { setDraft(''); setEditing(true); }}>
            + Note
          </button>
        ) : null}
      </div>
    </article>
  );
}
