import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { api } from '../api.js';
import { useSeason, seasonName } from '../season.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';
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

/*
 * The board shows one channel at a time. Side by side, the two channels
 * were eleven columns and two margins a line to read across; apart, each is
 * five figures, and the band, the target and the filters are that channel's
 * own.
 */
const CHANNELS = {
  '000': {
    label: 'Wholesale', code: '000', pick: '000', sells: 'sells_000',
    min: 'min_whls_margin', target: 'target_whls_margin', max: 'max_whls_margin',
    cost: 'landed_usd', costLabel: 'Landed',
    price: 'whls', priceLabel: 'WHLS', dp: 2,
    margin: 'margin_whls', low: 'margin_whls_low', high: 'margin_whls_high',
    atTarget: 'whls_at_target',
  },
  sy: {
    label: 'Retail', code: 'SY', pick: 'SY', sells: 'sells_sy',
    min: 'min_retail_margin', target: 'target_retail_margin', max: 'max_retail_margin',
    cost: 'sy1_usd', costLabel: 'SY landed',
    price: 'retail', priceLabel: 'Retail', dp: 0,
    margin: 'margin_retail_1pc', low: 'margin_retail_low', high: 'margin_retail_high',
    atTarget: 'retail_at_target',
  },
};

const PRICE_EST = new Set(['whls', 'retail']);

function SortTh({ k, sort, setSort, children, className = '' }) {
  const on = sort.key === k;
  const Icon = sort.dir > 0 ? ArrowUp : ArrowDown;
  return (
    <th className={className} aria-sort={on ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
      <button type="button" className={`th-sort${on ? ' on' : ''}`}
        onClick={() => setSort(on ? { key: k, dir: -sort.dir } : { key: k, dir: 1 })}>
        {children}{on && <Icon size={12} strokeWidth={2.5} />}
      </button>
    </th>
  );
}

function Board({ season }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [sort, setSort] = useState({ key: 'name', dir: 1 });
  const [params, setParams] = useSearchParams();
  const ch = params.get('ch') === 'sy' ? 'sy' : '000';
  const c = CHANNELS[ch];

  useEffect(() => {
    if (!season) return;
    setData(null); setError('');
    api.costingSeason(season).then(setData).catch((e) => setError(e.message));
  }, [season]);

  const s = data?.season || {};

  // One entry per style, holding the row each channel sells it on.
  const styles = useMemo(() => {
    const by = new Map();
    (data?.rows || []).forEach((r) => {
      if (!by.has(r.style_id)) by.set(r.style_id, []);
      by.get(r.style_id).push(r);
    });
    return [...by.values()].map((rows) => ({
      id: rows[0].style_id,
      name: rows[0].style_name,
      rows: { '000': pickRow(rows, '000'), sy: pickRow(rows, 'SY') },
      undecided: rows.length > 1 && !rows.some((r) => r.chosen_000 || r.chosen_sy),
    }));
  }, [data]);

  // The styles this channel sells, each with its figures and flags.
  const lines = useMemo(() => styles
    .filter((x) => x.rows[ch][c.sells])
    .map((x) => {
      const r = x.rows[ch];
      const est = r.estimated || [];
      return {
        ...x, r,
        b: band(r[c.margin], s[c.min], s[c.max]),
        costEst: est.filter((e) => !PRICE_EST.has(e)),
        priceEst: est.includes(c.price),
        missing: r.missing || [],
      };
    }), [styles, ch, c, s]);

  const FILTERS = {
    all: () => true,
    low: (x) => x.b === 'low',
    ok: (x) => x.b === 'ok',
    high: (x) => x.b === 'high',
    est: (x) => x.costEst.length > 0 || x.priceEst,
    missing: (x) => x.missing.length > 0,
  };
  const count = (k) => lines.filter(FILTERS[k]).length;

  const num = (v) => (v == null ? null : Number(v));
  const value = {
    name: (x) => x.name,
    cost: (x) => num(x.r[c.cost]),
    price: (x) => num(x.r[c.price]),
    margin: (x) => num(x.r[c.margin]),
  }[sort.key];
  const needle = q.trim().toLowerCase();
  const shown = lines
    .filter((x) => !needle || x.name.toLowerCase().includes(needle))
    .filter(FILTERS[show] || FILTERS.all)
    .sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      if (va == null || vb == null) return (va == null) - (vb == null);   // blanks last, either way
      return (typeof va === 'string' ? va.localeCompare(vb) : va - vb) * sort.dir;
    });

  if (error) return <p className="costing-missing">{error}</p>;
  if (!data) return <p className="muted">Loading {seasonName(season)}…</p>;

  const pills = [
    ['all', 'All'],
    ['low', 'Below band', 'low'],
    ['ok', 'In band', 'ok'],
    ['high', 'Above band', 'high'],
    ['est', 'Estimated'],
    ['missing', 'Missing input', 'miss'],
  ].filter(([k]) => k === 'all' || k === show || count(k) > 0);

  const setChannel = (k) => {
    setParams(k === 'sy' ? { ch: 'sy' } : {}, { replace: true });
    setShow('all');
  };

  return (
    <>
      <div className="mg-toolbar">
        <div className="seg mg-channel" role="tablist" aria-label="Warehouse">
          {Object.entries(CHANNELS).map(([k, x]) => (
            <button key={k} type="button" role="tab" aria-selected={ch === k}
              className={`seg-btn${ch === k ? ' on' : ''}`} onClick={() => setChannel(k)}>
              {x.label} <span className="mg-channel-code">{x.code}</span>
              <span className="mg-channel-n">{styles.filter((y) => y.rows[k][x.sells]).length}</span>
            </button>
          ))}
        </div>
        <div className="mg-target">
          {s[c.target] == null ? <span className="muted">No {c.priceLabel} target in the sheet</span> : (
            <>
              <span>Target <b>{pct(s[c.target], 1)}</b></span>
              <span className="mg-target-band">band {pct(s[c.min], 1)} – {pct(s[c.max], 1)}</span>
            </>
          )}
        </div>
        <input className="input mg-find" placeholder="Find a style" value={q}
          onChange={(e) => setQ(e.target.value)} aria-label="Find a style" />
      </div>

      <div className="mg-pills" role="group" aria-label="Show">
        {pills.map(([k, label, dot]) => (
          <button key={k} type="button" aria-pressed={show === k}
            className={`mg-pill${show === k ? ' on' : ''}`} onClick={() => setShow(k)}>
            {dot && <span className={`mg-dot ${dot}`} />}
            {label}<span className="mg-pill-n">{count(k)}</span>
          </button>
        ))}
      </div>

      <div className="mg-scroll">
        <table className="calc-table mg-table">
          <thead>
            <tr>
              <SortTh k="name" sort={sort} setSort={setSort}>Style</SortTh>
              <th className="mg-fin-col">Finishing</th>
              <SortTh k="cost" sort={sort} setSort={setSort} className="n">{c.costLabel}</SortTh>
              <SortTh k="price" sort={sort} setSort={setSort} className="n">{c.priceLabel}</SortTh>
              <SortTh k="margin" sort={sort} setSort={setSort} className="n mg-margin-col">Margin</SortTh>
              <th className="n">At target</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={6} className="mg-empty">No {c.label.toLowerCase()} styles match.</td></tr>
            )}
            {shown.map((x) => (
              <tr key={x.id}>
                <td>
                  <Link to={`/edit/${x.id}`} className="mg-style">{x.name}</Link>
                  {x.missing.length > 0 && (
                    <span className="mg-flag miss">missing {x.missing.map((m) => ESTIMATED[m] || m).join(', ')}</span>
                  )}
                </td>
                <td className="mg-fin-col">
                  <span className={`mg-fin${x.undecided ? ' undecided' : ''}`}
                    title={x.undecided ? 'FAF or FAH not decided yet: FAF shown' : undefined}>
                    {x.r.variant}{x.undecided ? '?' : ''}
                  </span>
                </td>
                <td className="n">
                  {usd(x.r[c.cost])}
                  {x.costEst.length > 0 && (
                    <sup className="est-mark"
                      title={`Cost uses ${x.costEst.length} estimated input${x.costEst.length > 1 ? 's' : ''}: ${
                        x.costEst.map((e) => ESTIMATED[e] || e).join(', ')}`}>
                      est.
                    </sup>
                  )}
                </td>
                <td className="n">
                  {usd(x.r[c.price], c.dp)}
                  {x.priceEst && <sup className="est-mark" title={`Estimated ${c.priceLabel} price`}>est.</sup>}
                </td>
                <td className="n mg-margin-col">
                  <div className="mg-margin"
                    title={[
                      x.b && BAND_LABEL[x.b],
                      x.r[c.low] != null && x.r[c.high] != null
                        && `${pct(x.r[c.low])} – ${pct(x.r[c.high])} across sizes`,
                    ].filter(Boolean).join(' · ') || undefined}>
                    <span className={`mg-m${x.b ? ` ${x.b}` : ''}`}>{pct(x.r[c.margin])}</span>
                  </div>
                </td>
                <td className="n mg-at">{usd(x.r[c.atTarget], c.dp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="calc-note">
        Figures at M/L; hover a margin for its band and its spread across sizes.
        {' '}<span className="est-mark">est.</span> = leans on an estimate
        · <span className="mg-fin undecided">FAF?</span> = FAF/FAH not decided, FAF shown · &ldquo;At
        target&rdquo; = the {c.priceLabel} that gives the target margin.
        {s.rates_source?.file && (
          <> Rates from {s.rates_source.file}
            {s.rates_source.targets_from && s.rates_source.targets_from !== season
              ? `, targets from ${s.rates_source.targets_from}` : ''}.</>
        )}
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
          <BandRight />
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
