import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ExternalLink, TriangleAlert, ChevronDown } from 'lucide-react';
import { api } from '../api.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import { useToast } from '../components/ui.jsx';
import { useSeason } from '../season.js';
import { fmtRelease, fmtSynced, problemText, splitByDate } from '../releasePlan.js';

/**
 * The season's release plan: which styles go out on which date, in PDM's
 * own photos.
 *
 * The plan itself is the team's Google Sheet — INDEX says which release
 * each style is in, one tab per release date — pulled into PDM by Sync.
 * A style shows its SY-AV colours, each with the photo the bucket has under
 * its name: the sheet names styles, not colours
 * (docs/superpowers/specs/2026-12-03-release-plan-design.md, D1 and D6).
 */
export default function ReleasePlan() {
  const toast = useToast();
  const season = useSeason();
  const [plan, setPlan] = useState(null);
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const load = (s) => api.releasePlan(s).then((p) => {
    setPlan(p);
    setSheet(p.source?.sheet_url || '');
  });

  useEffect(() => {
    if (!season) { setPlan(null); return undefined; }
    let live = true;
    setPlan(null);
    api.releasePlan(season)
      .then((p) => { if (live) { setPlan(p); setSheet(p.source?.sheet_url || ''); } })
      .catch((err) => {
        if (!live) return;
        setPlan({ releases: [], problems: [], source: null });
        toast?.(err.message || 'Could not load the release plan', 'error');
      });
    return () => { live = false; };
  }, [season]);

  const saveSheet = async () => {
    setBusy(true);
    try {
      const p = await api.setReleasePlanSheet(season, sheet.trim());
      setPlan(p);
      setSheet(p.source?.sheet_url || '');
      toast?.('Sheet linked — press Sync to read it');
    } catch (err) {
      toast?.(err.message || 'Could not save that link', 'error');
    } finally {
      setBusy(false);
    }
  };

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
  const { dated, undated } = splitByDate(plan?.releases);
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
              <input className="input rp-sheet" value={sheet} aria-label="Release-plan sheet"
                placeholder="Link to this season's release-plan Google Sheet"
                onChange={(e) => setSheet(e.target.value)} />
              <button type="button" className="btn btn-ghost"
                disabled={busy || !sheet.trim() || sheet.trim() === linked}
                onClick={saveSheet}>Save link</button>
              {linked && (
                <a className="btn btn-ghost" href={linked} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} /> Open
                </a>
              )}
              <button type="button" className="btn btn-save" disabled={busy || !src}
                onClick={sync}>
                <RefreshCw size={15} className={busy ? 'rp-spin' : undefined} />
                {busy ? ' Syncing…' : ' Sync'}
              </button>
            </div>
          )}
          {src && (
            <p className="rp-status">
              {src.synced_at ? `Last synced ${fmtSynced(src.synced_at)}` : 'Not synced yet'}
              {problems.length > 0 && ` · ${problems.length} need${problems.length === 1 ? 's' : ''} checking`}
              {src.last_error && (
                <span className="rp-error"> · Last sync failed: {src.last_error}</span>
              )}
            </p>
          )}
        </section>

        {season && plan === null && <p className="result-count">Loading…</p>}

        {dated.map((r) => <ReleaseBlock key={r.id} release={r} />)}

        {undated.length > 0 && (
          <>
            <h2 className="rp-group">No date yet</h2>
            {undated.map((r) => <ReleaseBlock key={r.id} release={r} />)}
          </>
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

function ReleaseBlock({ release: r }) {
  return (
    <section className={`card card-pad rp-release${r.cancelled ? ' is-cancelled' : ''}`}>
      <header className="rp-head">
        <h3 className="rp-date">{fmtRelease(r.date, r.end_date)}</h3>
        <span className="rp-tab">{r.name}</span>
        {r.tentative && <span className="rp-badge">TBD</span>}
        {r.cancelled && <span className="rp-badge rp-badge-cancel">Cancelled</span>}
        {r.calendar_names?.length > 0 && (
          <span className="rp-cal">{r.calendar_names.join(' · ')}</span>
        )}
        <span className="rp-count">
          {r.styles.length} style{r.styles.length === 1 ? '' : 's'}
        </span>
      </header>
      {r.styles.length === 0 ? (
        <p className="result-count">INDEX puts no style in this release.</p>
      ) : (
        <div className="rp-grid">
          {r.styles.map((s) => <StyleCard key={s.style_id} s={s} />)}
        </div>
      )}
    </section>
  );
}

function StyleCard({ s }) {
  // Pointing at a colour puts its photo in the frame; the style's photo
  // comes back when the pointer leaves.
  const [shown, setShown] = useState(null);
  const photo = shown || s.photo_url;
  return (
    <Link to={`/edit/${s.style_id}`} className="rp-card">
      <div className="rp-photo">
        {photo
          ? <img src={photo} alt={s.name} loading="lazy" />
          : <span>No photo</span>}
      </div>
      <div className="rp-name">{s.name}</div>
      <div className="rp-meta">
        <span>{s.collection || '—'}</span>
        {s.slot === 2 && <span className="rp-slot">Release 2</span>}
      </div>
      {s.colors.length === 0 ? (
        <p className="rp-nosy">Not on SY</p>
      ) : (
        <ul className="rp-colors" aria-label="SY colours">
          {s.colors.map((c, i) => (
            <li key={`${i}-${c.name}`} className="rp-color" title={c.name}
              onMouseEnter={() => c.photo_url && setShown(c.photo_url)}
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
