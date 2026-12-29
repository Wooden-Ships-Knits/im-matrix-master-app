import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { SIMILAR_MAX, addSimilar, similarNames } from '../similarlist.js';

/**
 * Every earlier style this one is like, so a new style can be priced
 * against what sold before. Asked for at the 20 Dec 2026 meeting ("show
 * every match, not only one") and made the next update's first job.
 *
 * The matching is the server's (backend/app/similar.py): base body,
 * construction, the icon in the name, zippers and buttons, from earlier
 * seasons only. It reads what is SAVED, which is why the panel says so
 * when the form has changed one of those under it.
 *
 * Shown under the Index Matrix, beside the "Similar style from past
 * season" box it can fill. Drawn outside the section's <fieldset>, so a
 * read-only account can still look through the matches and open them;
 * only the Use button needs the right to edit, and it is left off for an
 * account without it.
 */

// The pieces of a match, strongest first, as the chips name them.
export const PIECES = [
  ['base_body', 'Base body'],
  ['construction', 'Construction'],
  ['icons', 'Icon'],
  ['zipper', 'Zipper'],
  ['buttons', 'Buttons'],
];

const FIRST = 20;

const usd = (v) => (v == null ? null : `$${Number(v).toFixed(2)}`);

/** What the "Similar style from past season" box is given for a match. */
export const similarLabel = (m) => `${m.season} - ${m.name}`;

/** The matches that share every piece in `need`. */
export const sharing = (matches, need) => (
  (matches || []).filter((m) => [...need].every((k) => m.on.includes(k))));

/** What a chip says for one piece a match shares. */
const pieceText = (m, key) => {
  if (key === 'icons') return `Icon: ${m.shared_icons.join(', ')}`;
  return PIECES.find(([k]) => k === key)[1];
};

/** What a chip says for a trim one style has and the other has not. */
const differsText = (m, key) => {
  const word = key === 'zipper' ? 'zipper' : 'buttons';
  const has = key === 'zipper' ? m.has_zipper : m.has_buttons;
  return has ? `Has ${word}` : `No ${word}`;
};

function Price({ label, value }) {
  const shown = usd(value);
  return (
    <span className={`sim-price${shown ? '' : ' is-empty'}`}>
      <span>{label}</span> {shown || '—'}
    </span>
  );
}

export default function SimilarStyles({ styleId, stamp, current, changed, onUse }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [need, setNeed] = useState(() => new Set());
  const [all, setAll] = useState(false);
  // The last Use: which match, and what the box said before it. Undo is
  // offered while the box still holds that match.
  const [last, setLast] = useState(null);

  // Asked again whenever what is saved changes (`stamp`), so a base body
  // saved a moment ago is matched on without leaving the screen.
  useEffect(() => {
    let live = true;
    setError('');
    api.similarStyles(styleId)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message || 'Could not load the matches'); });
    return () => { live = false; };
  }, [styleId, stamp]);

  const shown = useMemo(() => sharing(data?.matches, need), [data, need]);

  const toggle = (key) => {
    setAll(false);
    setNeed((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  if (error) {
    return (
      <div className="sim-panel">
        <div className="group-label">Similar styles from earlier seasons</div>
        <p className="muted">{error}</p>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="sim-panel">
        <div className="group-label">Similar styles from earlier seasons</div>
        <p className="muted">Looking for matches…</p>
      </div>
    );
  }

  const me = data.style;
  const list = all ? shown : shown.slice(0, FIRST);
  // What the boxes above hold already. Use adds to them, up to six.
  const named = similarNames(current).map((n) => n.toUpperCase());
  const missing = [];
  if (!me.based_body) missing.push('base body');
  if (!me.matrix_construction) missing.push('construction');

  return (
    <div className="sim-panel">
      <div className="group-label has-note">
        Similar styles from earlier seasons
        <span className="group-note">
          {data.total === 0 ? 'No matches'
            : data.total === 1 ? '1 match'
              : `${data.total} matches`}
          {data.total > data.matches.length
            ? `, the closest ${data.matches.length} shown` : ''}
        </span>
      </div>

      <p className="sim-about">
        Matched on what is saved for this style:
        {' '}<b>{me.based_body || 'no base body'}</b>
        {' · '}<b>{me.matrix_construction || 'no construction'}</b>
        {' · '}{me.icons.length ? <>icon <b>{me.icons.join(', ')}</b></> : 'no icon in the name'}
        {me.has_zipper ? ' · zipper' : ''}
        {me.has_buttons ? ' · buttons' : ''}
      </p>
      {changed && (
        <p className="sim-note">
          The name, base body or construction has changed. Save to match on the new one.
        </p>
      )}
      {missing.length > 0 && (
        <p className="sim-note">
          This style has no {missing.join(' or ')} yet, so the matches lean on the
          {' '}{missing.length === 2 ? 'name' : 'rest'}.
        </p>
      )}

      {data.total > 0 && (
        <div className="sim-filter" role="group" aria-label="Only matches that share">
          <span className="muted">Must share:</span>
          {PIECES.map(([key, label]) => (
            <button key={key} type="button"
              className={`sim-chip is-toggle${need.has(key) ? ' on' : ''}`}
              aria-pressed={need.has(key)}
              onClick={() => toggle(key)}>
              {label}
            </button>
          ))}
          {need.size > 0 && (
            <span className="muted">{shown.length} of {data.matches.length}</span>
          )}
        </div>
      )}

      {data.total > 0 && shown.length === 0 && (
        <p className="muted">No match shares all of those.</p>
      )}

      <ul className="sim-list">
        {list.map((m) => {
          const label = similarLabel(m);
          const inField = named.includes(label.toUpperCase())
            || named.includes(String(m.name).toUpperCase());
          return (
            <li key={m.id} className={`sim-row${inField ? ' is-current' : ''}`}>
              <div className="sim-photo">
                {m.image_path
                  ? <img src={m.image_path} alt="" loading="lazy" decoding="async" />
                  : <span aria-hidden="true">No photo</span>}
              </div>
              <div className="sim-main">
                <div className="sim-name">
                  <Link to={`/edit/${m.id}`}>{m.name}</Link>
                  <span className="sim-season">{m.season}{m.collection ? ` · ${m.collection}` : ''}</span>
                  {m.same_style && <span className="sim-tag">Same style, ran before</span>}
                  {inField && <span className="sim-tag is-current">In the boxes above</span>}
                </div>
                <div className="sim-spec">
                  {m.based_body || 'No base body'} · {m.matrix_construction || 'No construction'}
                </div>
                <div className="sim-chips">
                  {m.on.map((key) => (
                    <span key={key} className={`sim-chip is-${key}`}>{pieceText(m, key)}</span>
                  ))}
                  {m.differs.map((key) => (
                    <span key={key} className="sim-chip is-differs"
                      title="One of the two has this and the other has not: it moves the price">
                      {differsText(m, key)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="sim-prices">
                <Price label="WHS" value={m.whls_line_price_usd} />
                <Price label="Retail" value={m.whls_retail_price_usd} />
                {(m.final_sale_price_usd != null || m.final_sample_price_usd == null)
                  ? <Price label="Sale" value={m.final_sale_price_usd} />
                  : <Price label="Sample" value={m.final_sample_price_usd} />}
              </div>
              {onUse && (
                <div className="sim-actions">
                  <button type="button" className="btn-ghost sim-use"
                    disabled={inField || named.length >= SIMILAR_MAX}
                    title={`Add "${label}" to the similar styles`}
                    onClick={() => {
                      setLast({ id: m.id, before: current ?? '' });
                      onUse(addSimilar(current, label));
                    }}>
                    {inField ? 'In use' : 'Use'}
                  </button>
                  {last?.id === m.id && inField && (
                    <button type="button" className="btn-ghost sim-undo"
                      title={last.before
                        ? 'Take it out again'
                        : 'Empty the box again'}
                      onClick={() => { onUse(last.before); setLast(null); }}>
                      Undo
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!all && shown.length > FIRST && (
        <button type="button" className="btn-ghost sim-more" onClick={() => setAll(true)}>
          Show all {shown.length}
        </button>
      )}
    </div>
  );
}
