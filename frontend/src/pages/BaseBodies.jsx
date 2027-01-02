import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { seasonName } from '../season.js';
import { filterBodies, priceRange, sortBodies } from '../basebodies.js';
import Wordmark from '../components/Wordmark.jsx';
import BandRight from '../components/BandRight.jsx';

/**
 * Every style, grouped by the base body it is built on.
 *
 * Asked for at the 20 Dec 2026 meeting, "for example all the raglans
 * together", and made the next update's first job with the similar-style
 * matches on 22 Dec. Every season at once by default, since the point is
 * to see one body across the seasons it ran in; the season box narrows it.
 *
 * Read only. The base body is typed in the style editor's Index Matrix,
 * and one body written two ways ("STC" and "STC Cotton", "+ 1 cm") is one
 * group here: backend/app/similar.py, body_key.
 */

const FIRST = 12;

const usd = (v) => `$${Number(v).toFixed(2)}`;

function Body({ group }) {
  const [all, setAll] = useState(false);
  const range = priceRange(group.styles);
  const seasons = [];
  for (const s of group.styles) if (s.season && !seasons.includes(s.season)) seasons.push(s.season);
  const others = group.spellings.filter((x) => x !== group.body);
  const list = all ? group.styles : group.styles.slice(0, FIRST);

  return (
    <section className="card card-pad bb-group">
      <div className="bb-head">
        <h2 className="bb-title">{group.body}</h2>
        <span className="bb-count">
          {group.count === 1 ? '1 style' : `${group.count} styles`}
        </span>
        <span className="bb-seasons">{seasons.join(' · ')}</span>
        {range && (
          <span className="bb-range" title="Wholesale price, lowest to highest">
            WHS {range[0] === range[1] ? usd(range[0]) : `${usd(range[0])} – ${usd(range[1])}`}
          </span>
        )}
      </div>
      {others.length > 0 && (
        <p className="bb-also">Also written: {others.join(' · ')}</p>
      )}
      <ul className="bb-styles">
        {list.map((s) => (
          <li key={s.id} className="bb-style">
            <Link to={`/edit/${s.id}`} className="bb-link">
              <span className="bb-photo">
                {s.image_path
                  ? <img src={s.image_path} alt="" loading="lazy" decoding="async" />
                  : <span aria-hidden="true">No photo</span>}
              </span>
              <span className="bb-name">{s.name}</span>
              <span className="bb-meta">
                {s.season}{s.collection ? ` · ${s.collection}` : ''}
              </span>
              <span className="bb-meta">{s.matrix_construction || 'No construction'}</span>
              <span className="bb-price">
                {s.whls_line_price_usd != null ? `WHS ${usd(s.whls_line_price_usd)}` : 'No WHS price'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {group.styles.length > FIRST && (
        <button type="button" className="btn-ghost bb-more" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${group.styles.length}`}
        </button>
      )}
    </section>
  );
}

export default function BaseBodies() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [season, setSeason] = useState('');
  const [by, setBy] = useState('count');

  useEffect(() => {
    api.baseBodies()
      .then(setGroups)
      .catch((e) => setError(e.message || 'Could not load the base bodies'));
  }, []);

  // The seasons that have a base body at all, newest first.
  const seasons = useMemo(() => {
    const at = new Map();
    for (const g of groups || []) {
      for (const s of g.styles) if (s.season) at.set(s.season, s.season_number ?? 0);
    }
    return [...at.entries()].sort((a, b) => b[1] - a[1]).map(([code]) => code);
  }, [groups]);

  const shown = useMemo(
    () => sortBodies(filterBodies(groups, { q, season }), by), [groups, q, season, by]);
  const styleCount = shown.reduce((n, g) => n + g.count, 0);

  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets">
            <span className="card-title tab on">Base Bodies</span>
          </div>
          <BandRight />
        </div>
      </header>
      <main className="page">
        <section className="card card-pad bb-bar">
          <label className="bb-search">
            <span className="sr-only">Search base bodies</span>
            <input className="input" type="search" value={q} autoFocus
              placeholder="Search a base body, e.g. raglan"
              onChange={(e) => setQ(e.target.value)} />
          </label>
          <select className="input bb-select" value={season} aria-label="Season"
            onChange={(e) => setSeason(e.target.value)}>
            <option value="">Every season</option>
            {seasons.map((c) => <option key={c} value={c}>{seasonName(c)}</option>)}
          </select>
          <select className="input bb-select" value={by} aria-label="Order"
            onChange={(e) => setBy(e.target.value)}>
            <option value="count">Most styles first</option>
            <option value="name">A to Z</option>
          </select>
          {groups && (
            <span className="bb-total muted" aria-live="polite">
              {shown.length === 1 ? '1 base body' : `${shown.length} base bodies`}
              {', '}{styleCount === 1 ? '1 style' : `${styleCount} styles`}
            </span>
          )}
        </section>

        {error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
        {!error && !groups && <p className="muted">Loading the base bodies…</p>}
        {groups && shown.length === 0 && (
          <section className="card card-pad">
            <p className="muted">No base body matches{q ? ` “${q}”` : ''}{season ? ` in ${seasonName(season)}` : ''}.</p>
          </section>
        )}
        {shown.map((g) => <Body key={g.key} group={g} />)}
      </main>
    </>
  );
}
