import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useSeason, seasonName } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import SignOut from '../components/SignOut.jsx';
import { usd, pct, band, BAND_LABEL, ESTIMATED } from '../costing.js';

/**
 * Margins for the season chosen on the front door, read only.
 *
 * Board: one line per style — the 000 margin (landed cost against WHLS) and
 * the SY margin (SY landed against retail), each on the finishing that
 * channel sells the style with, held against the band the season's IM
 * MASTER headers state. A figure that leans on an estimate says so.
 *
 * Data checks: the app's landed cost against Excel's own, row by row, and
 * what the IM loader and the estimator found to look at — the slips in the
 * sheet, the styles costed from patterns, the rows that are not styles.
 */

const KIND = {
  same: 'Same as Excel', excel: 'Excel is off its own recipe', estimate: 'App fills a gap with an estimate',
  differs: 'Differs, no cause found', no_app_row: 'Not in the app', cannot_cost: 'App cannot cost it yet',
};

function pickRow(rows, channel) {
  const key = channel === '000' ? 'chosen_000' : 'chosen_sy';
  return rows.find((r) => r[key] === true) || rows.find((r) => r.variant === 'FAF') || rows[0];
}

function Margin({ value, low, high, min, max }) {
  const b = band(value, min, max);
  const spread = low != null && high != null && Math.abs(Number(high) - Number(low)) >= 0.005;
  return (
    <span className={b ? `m-${b}` : ''} title={b ? BAND_LABEL[b] : undefined}>
      {pct(value)}
      {spread && <span className="mg-spread"> {pct(low, 0)}–{pct(high, 0)}</span>}
    </span>
  );
}

function Board({ season }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState('name');

  useEffect(() => {
    if (!season) return;
    setData(null); setError('');
    api.costingSeason(season).then(setData).catch((e) => setError(e.message));
  }, [season]);

  const s = data?.season || {};
  const styles = useMemo(() => {
    const by = new Map();
    (data?.rows || []).forEach((r) => {
      if (!by.has(r.style_id)) by.set(r.style_id, []);
      by.get(r.style_id).push(r);
    });
    return [...by.values()].map((rows) => {
      const w = pickRow(rows, '000');
      const y = pickRow(rows, 'SY');
      const est = [...new Set(rows.flatMap((r) => r.estimated || []))];
      const missing = [...new Set(rows.flatMap((r) => r.missing || []))];
      return {
        id: w.style_id, name: w.style_name, collection: w.collection, w, y, est, missing,
        sells000: w.sells_000, sellsSy: w.sells_sy,
        bw: w.sells_000 ? band(w.margin_whls, s.min_whls_margin, s.max_whls_margin) : null,
        by: y.sells_sy ? band(y.margin_retail_1pc, s.min_retail_margin, s.max_retail_margin) : null,
        undecided: rows.length > 1 && !rows.some((r) => r.chosen_000 || r.chosen_sy),
      };
    });
  }, [data, s.min_whls_margin, s.max_whls_margin, s.min_retail_margin, s.max_retail_margin]);

  const count = (f) => styles.filter(f).length;
  const shown = styles
    .filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()))
    .filter((x) => ({
      all: true,
      low: x.bw === 'low' || x.by === 'low',
      high: x.bw === 'high' || x.by === 'high',
      est: x.est.length > 0,
      missing: x.missing.length > 0,
    }[show]))
    .sort((a, b) => {
      if (sort === 'whls') return (a.w.margin_whls ?? 9) - (b.w.margin_whls ?? 9);
      if (sort === 'retail') return (a.y.margin_retail_1pc ?? 9) - (b.y.margin_retail_1pc ?? 9);
      return a.name.localeCompare(b.name);
    });

  if (error) return <p className="costing-missing">{error}</p>;
  if (!data) return <p className="muted">Loading {seasonName(season)}…</p>;

  const target = (lo, t, hi) => (t == null ? 'none in the sheet'
    : `${pct(t, 1)} (${pct(lo, 1)} – ${pct(hi, 1)})`);
  const chips = [
    ['all', `All ${styles.length}`],
    ['low', `Below the band ${count((x) => x.bw === 'low' || x.by === 'low')}`],
    ['high', `Above the band ${count((x) => x.bw === 'high' || x.by === 'high')}`],
    ['est', `Using estimates ${count((x) => x.est.length > 0)}`],
    ['missing', `Missing an input ${count((x) => x.missing.length > 0)}`],
  ];

  return (
    <>
      <div className="mg-head">
        <div className="mg-targets">
          <span><b>WHLS</b> target {target(s.min_whls_margin, s.target_whls_margin, s.max_whls_margin)}</span>
          <span><b>Retail</b> target {target(s.min_retail_margin, s.target_retail_margin, s.max_retail_margin)}</span>
          {s.rates_source?.file && (
            <span className="muted">rates from {s.rates_source.file}
              {s.rates_source.targets_from && s.rates_source.targets_from !== season
                ? ` · targets from ${s.rates_source.targets_from}` : ''}</span>
          )}
        </div>
        <input className="input mg-find" placeholder="Find a style" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Find a style" />
      </div>
      <div className="mg-chips" role="tablist">
        {chips.map(([k, label]) => (
          <button key={k} type="button" className={`btn-chip${show === k ? '' : ' ghost'}`}
            onClick={() => setShow(k)}>{label}</button>
        ))}
      </div>

      <div className="calc-scroll">
        <table className="calc-table mg-table">
          <thead>
            <tr>
              <th><button type="button" className="th-sort" onClick={() => setSort('name')}>Style</button></th>
              <th>000</th>
              <th className="n">Landed</th>
              <th className="n">WHLS</th>
              <th className="n"><button type="button" className="th-sort" onClick={() => setSort('whls')}>WHLS margin</button></th>
              <th className="n">At target</th>
              <th>SY</th>
              <th className="n">SY landed</th>
              <th className="n">Retail</th>
              <th className="n"><button type="button" className="th-sort" onClick={() => setSort('retail')}>Retail margin</button></th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((x) => (
              <tr key={x.id}>
                <td><Link to={`/edit/${x.id}`} className="mg-style">{x.name}</Link></td>
                <td>{x.sells000 ? x.w.variant : <span className="muted">—</span>}</td>
                <td className="n">{x.sells000 ? usd(x.w.landed_usd) : ''}</td>
                <td className="n">{x.sells000 ? usd(x.w.whls) : ''}{x.sells000 && (x.w.estimated || []).includes('whls')
                  && <sup className="est-mark" title="Estimated WHLS price">est.</sup>}</td>
                <td className="n">{x.sells000 && (
                  <Margin value={x.w.margin_whls} low={x.w.margin_whls_low} high={x.w.margin_whls_high}
                    min={s.min_whls_margin} max={s.max_whls_margin} />)}</td>
                <td className="n muted">{x.sells000 ? usd(x.w.whls_at_target) : ''}</td>
                <td>{x.sellsSy ? x.y.variant : <span className="muted">—</span>}</td>
                <td className="n">{x.sellsSy ? usd(x.y.sy1_usd) : ''}</td>
                <td className="n">{x.sellsSy ? usd(x.y.retail, 0) : ''}{x.sellsSy && (x.y.estimated || []).includes('retail')
                  && <sup className="est-mark" title="Estimated retail price">est.</sup>}</td>
                <td className="n">{x.sellsSy && (
                  <Margin value={x.y.margin_retail_1pc} low={x.y.margin_retail_low} high={x.y.margin_retail_high}
                    min={s.min_retail_margin} max={s.max_retail_margin} />)}</td>
                <td className="mg-notes">
                  {x.missing.length > 0 && <span className="mg-flag miss">missing {x.missing.join(', ')}</span>}
                  {x.est.filter((e) => e !== 'whls' && e !== 'retail').length > 0 && (
                    <span className="mg-flag est" title={x.est.map((e) => ESTIMATED[e] || e).join(', ')}>
                      cost uses {x.est.filter((e) => e !== 'whls' && e !== 'retail').length} estimate
                      {x.est.filter((e) => e !== 'whls' && e !== 'retail').length > 1 ? 's' : ''}
                    </span>)}
                  {x.undecided && <span className="mg-flag">FAF/FAH not decided — FAF shown</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="calc-note">
        At M/L, the size each sheet types first; a small range beside a margin is its spread across the other
        sizes. &ldquo;At target&rdquo; is the WHLS that would give the season&rsquo;s target margin, to the next half dollar.
      </p>
      {data.uncosted?.length > 0 && (
        <p className="calc-note">
          Not costed ({data.uncosted.length}): {data.uncosted.map((u) => (
            <span key={u.style_id}>
              <Link to={`/edit/${u.style_id}`}>{u.style_name}</Link>
              {u.flagged === 'STYLE_NAME_HAS_SIZE' ? ' (a size row made into a style)'
                : u.flagged === 'STYLE_NOT_A_STYLE' ? ' (not a style)' : ''}
              {'; '}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

function Checks({ season }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (!season) return;
    setData(null); setError('');
    api.costingChecks(season).then(setData).catch((e) => setError(e.message));
  }, [season]);

  if (error) return <p className="costing-missing">{error}</p>;
  if (!data) return <p className="muted">Loading {seasonName(season)}…</p>;
  const xl = data.excel[0];

  return (
    <>
      {xl ? (
        <section className="calc-block" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
          <div className="calc-head">
            Against Excel <span className="calc-tag">{xl.rows} costed IM rows</span>
          </div>
          <p className="mg-score">
            <b>{pct((xl.kinds.same || 0) / Math.max(1, xl.comparable), 1)}</b> of the rows the app can compare
            land on Excel&rsquo;s own figure ({xl.kinds.same || 0} of {xl.comparable}).
          </p>
          <table className="calc-table">
            <thead><tr><th>What</th><th className="n">Rows</th><th className="n">Styles</th><th>e.g.</th></tr></thead>
            <tbody>
              {xl.reasons.filter((r) => r.kind !== 'same').map((r) => (
                <tr key={r.reason} className={r.kind === 'differs' ? 'mg-unexplained' : ''}>
                  <td><span className="muted">{KIND[r.kind]}:</span> {r.reason}</td>
                  <td className="n">{r.rows}</td>
                  <td className="n">{r.styles}</td>
                  <td className="muted">
                    {r.examples.slice(0, 2).map((e) => (
                      <span key={e.row} title={e.reason !== r.reason ? e.reason : undefined}>
                        {e.style_id ? <Link to={`/edit/${e.style_id}`}>r{e.row}</Link> : `r${e.row}`}
                        {e.step ? ` ${e.step} ${e.delta > 0 ? '+' : ''}${e.delta}` : ''}{'  '}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <p className="muted">No IM MASTER has been loaded for {seasonName(season)}.</p>
      )}

      <section className="calc-block">
        <div className="calc-head">To check <span className="calc-tag">review queue</span></div>
        {data.review.length === 0 && <p className="muted">Nothing open.</p>}
        <ul className="mg-rules">
          {data.review.map((r) => (
            <li key={r.rule} className={`sev-${r.severity}`}>
              <button type="button" className="mg-rule" onClick={() => setOpen(open === r.rule ? null : r.rule)}>
                <b>{r.title}</b> <span className="mg-count">{r.items.length}</span>
                <span className="muted"> — {r.description}</span>
              </button>
              {open === r.rule && (
                <ul className="mg-items">
                  {r.items.map((i) => {
                    const name = i.raw_value.split(' · ').slice(1).join(' · ');
                    const first = i.detail?.rows?.[0];
                    return (
                      <li key={i.raw_value}>
                        {i.style_id ? <Link to={`/edit/${i.style_id}`}>{name}</Link> : name}
                        {first ? <span className="muted"> — row {first.row}{first.raw ? `: ${String(first.raw).slice(0, 80)}` : ''}
                          {i.detail.row_count > 1 ? ` (+${i.detail.row_count - 1})` : ''}</span> : null}
                        {i.detail?.estimated ? <span className="muted"> — estimated {i.detail.estimated.length} inputs</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function Margins() {
  const season = useSeason();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'checks' ? 'checks' : 'board';

  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets">
            <button type="button" className={`card-title tab${tab === 'board' ? ' on' : ''}`}
              onClick={() => setParams({})}>Margins</button>
            <button type="button" className={`card-title tab${tab === 'checks' ? ' on' : ''}`}
              onClick={() => setParams({ tab: 'checks' })}>Data checks</button>
          </div>
          <SeasonTag />
          <SignOut />
        </div>
      </header>
      <main className="page">
        <section className="card card-pad">
          {!season ? (
            <p className="muted">Choose a season on the <Link to="/">main menu</Link>.</p>
          ) : tab === 'board' ? <Board season={season} /> : <Checks season={season} />}
        </section>
      </main>
    </>
  );
}
