import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ExternalLink, TriangleAlert, ChevronDown, ImagePlus } from 'lucide-react';
import { api } from '../api.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import { useToast } from '../components/ui.jsx';
import { useSeason } from '../season.js';
import ReleasePhotoUpload from '../sections/ReleasePhotoUpload.jsx';
import { cardPhoto, firstTab, fmtRelease, fmtSynced, fmtTab, problemText } from '../releasePlan.js';

// Today as the calendar writes it, in the reader's own day.
const todayIso = () => new Date().toLocaleDateString('sv-SE');

/**
 * The season's release plan: which styles go out on which date, in PDM's
 * own photos.
 *
 * The releases are the Marketing Calendar's — its dates, names, TBD and
 * cancelled. The styles in them come from the season's Google Sheet, whose
 * INDEX puts each style in a tab; a tab joins the calendar release on its
 * day. The sheet is set on the server (RELEASE_PLAN_SHEETS), not pasted
 * here. Sync pulls all of it into PDM.
 * A style shows its SY-AV colours, each with the photo the bucket has under
 * its name: the sheet names styles, not colours
 * (docs/superpowers/specs/2026-12-03-release-plan-design.md, D1 and D6).
 */
export default function ReleasePlan() {
  const toast = useToast();
  const season = useSeason();
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [uploading, setUploading] = useState(false);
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
  const linked = src?.sheet_url || '';

  return (
    <>
      {/* A bare band, like the Matrix and Browse since 30 Nov: the front
          door is the way between boards, and the wordmark is the way back
          to it. */}
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <SeasonTag />
        </div>
      </header>

      <main className="page">
        <section className="card card-pad">
          <h2 className="card-title">Release Plan</h2>
          {!season && <p className="result-count">Choose a season on the main menu.</p>}
          {season && (
            <div className="rp-source">
              <ul className="rp-sources">
                <li>
                  <b>Releases</b> Marketing Calendar
                  {!plan?.calendar && <em> · not set up</em>}
                </li>
                <li>
                  <b>Styles</b>{' '}
                  {linked ? (
                    <a href={linked} target="_blank" rel="noreferrer">
                      {season} release-plan sheet <ExternalLink size={13} />
                    </a>
                  ) : <em>no sheet for {season} (RELEASE_PLAN_SHEETS)</em>}
                </li>
              </ul>
              <button type="button" className={`btn btn-ghost${uploading ? ' on' : ''}`}
                aria-expanded={uploading} onClick={() => setUploading((v) => !v)}>
                <ImagePlus size={15} /> Upload photo
              </button>
              <button type="button" className="btn btn-save" disabled={busy || !plan}
                onClick={sync}>
                <RefreshCw size={15} className={busy ? 'rp-spin' : undefined} />
                {busy ? ' Syncing…' : ' Sync'}
              </button>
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
            </p>
          )}
        </section>

        {season && uploading && (
          <ReleasePhotoUpload season={season} onClose={() => setUploading(false)}
            onUploaded={() => load(season).catch(() => {})} />
        )}

        {season && plan === null && <p className="result-count">Loading…</p>}

        {/* A season without a sheet still has its releases, from the
            calendar, but nothing can say which styles are in them. Said
            once, here, rather than "no tab" under every release. */}
        {season && plan && !linked && (
          <section className="card card-pad rp-nosheet">
            <b>No release-plan sheet is set for {season}, so no styles can be shown.</b>
            {' '}The releases below come from the Marketing Calendar alone. To fill them, add
            this season&rsquo;s sheet on the server: <code>RELEASE_PLAN_SHEETS={season}:&lt;sheet id&gt;</code>,
            then Sync. Spring 27 has one.
          </section>
        )}

        {releases.length > 0 && (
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

        {open && (
          <div id="rp-panel" role="tabpanel" aria-labelledby={`rp-tab-${open.id}`}>
            <ReleaseBlock release={open} sheetless={!linked} />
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

function ReleaseBlock({ release: r, sheetless }) {
  return (
    <section className={`card card-pad rp-release${r.cancelled ? ' is-cancelled' : ''}`}>
      <header className="rp-head">
        <h3 className="rp-date">{fmtRelease(r.date, r.end_date)}</h3>
        <span className="rp-name-rel">{r.name}</span>
        {r.tentative && <span className="rp-badge">TBD</span>}
        {r.cancelled && <span className="rp-badge rp-badge-cancel">Cancelled</span>}
        {!r.calendar_id && <span className="rp-badge">Not in calendar</span>}
        {r.calendar_id && r.tabs.length > 0 && (
          <span className="rp-tab">Sheet: {r.tabs.join(' · ')}</span>
        )}
        <span className="rp-count">
          {r.styles.length} style{r.styles.length === 1 ? '' : 's'}
        </span>
      </header>
      {r.styles.length === 0 ? (
        <p className="result-count">
          {r.tabs.length ? 'INDEX puts no style in this release.'
            : sheetless ? 'No sheet for this season.' : 'No tab in the sheet for this date yet.'}
        </p>
      ) : (
        <div className="rp-grid">
          {r.styles.map((s) => (
            <StyleCard key={s.style_id} s={s} />
          ))}
        </div>
      )}
    </section>
  );
}

// A card is the style and its colours, nothing else: collection, slot
// and sheet tab are in the API for whoever needs them, not on the card.
function StyleCard({ s }) {
  // Pointing at a colour puts its photo in the frame; the style's photo
  // comes back when the pointer leaves.
  const [shown, setShown] = useState(null);
  const base = cardPhoto(s);
  const photo = shown?.url || base.url;
  const showing = shown ? shown.colour : base.colour;
  return (
    <Link to={`/edit/${s.style_id}`} className="rp-card">
      <div className="rp-photo">
        {photo
          ? <img src={photo} alt={showing ? `${s.name} in ${showing}` : s.name} loading="lazy" />
          : <span>No photo</span>}
      </div>
      <div className="rp-name">{s.name}</div>
      {s.colors.length === 0 ? (
        <p className="rp-nosy">Not on SY</p>
      ) : (
        <ul className="rp-colors" aria-label="SY colours">
          {s.colors.map((c, i) => (
            <li key={`${i}-${c.name}`} title={c.name}
              className={`rp-color${c.name === showing ? ' on' : ''}`}
              onMouseEnter={() => c.photo_url && setShown({ url: c.photo_url, colour: c.name })}
              onMouseLeave={() => setShown(null)}>
              {c.photo_url ? <img src={c.photo_url} alt="" loading="lazy" /> : <i aria-hidden="true" />}
              <span>{c.name}</span>
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}
