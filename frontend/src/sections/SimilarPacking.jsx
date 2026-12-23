import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { missingSizes, packingInUse, packingSnapshot } from '../packing.js';
import { sharing } from './SimilarStyles.jsx';

/**
 * Pieces per box from a style built the same way. Asked for on 23 Dec 2026,
 * from the 18 Dec meeting's "base body, construction and ribbing as packing
 * inputs instead of width and height": under the Packaging section, every
 * style that shares this one's base body or construction and has its boxes
 * filled in, with its pieces per box by size. Use copies them into this
 * style's boxes, the way Use under the Index Matrix fills "Similar style
 * from past season".
 *
 * The matching is the server's (packing_matches in backend/app/similar.py)
 * and reads what is SAVED. Every season counts, this one included: a box
 * filled in this season is as good a guide to the carton as an older one.
 *
 * Outside the section's <fieldset>, so a read-only account can still look;
 * Use is only handed to an account that may edit.
 */

export const PACK_PIECES = [
  ['base_body', 'Base body'],
  ['construction', 'Construction'],
  ['ribbing', 'Bottom rib'],
];

const FIRST = 20;

const ribText = (rib) => (rib === 'Y' ? 'bottom rib' : rib === 'N' ? 'no bottom rib' : 'bottom rib not filled');

export default function SimilarPacking({ styleId, stamp, changed, sizes, onUse, onUndo }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [need, setNeed] = useState(() => new Set());
  const [all, setAll] = useState(false);
  // The last Use: which match, and what the boxes held before it. Undo is
  // offered while the boxes still hold that match's figures; once they are
  // typed over or another match is used, the snapshot is no longer theirs.
  const [last, setLast] = useState(null);

  useEffect(() => {
    let live = true;
    setError('');
    api.similarPacking(styleId)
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

  const title = <div className="group-label">Pieces per box from similar styles</div>;
  if (error) return <div className="sim-panel">{title}<p className="muted">{error}</p></div>;
  if (!data) return <div className="sim-panel">{title}<p className="muted">Looking for matches…</p></div>;

  const me = data.style;
  const mine = sizes || [];
  const list = all ? shown : shown.slice(0, FIRST);
  const missing = [];
  if (!me.based_body) missing.push('base body');
  if (!me.matrix_construction) missing.push('construction');

  return (
    <div className="sim-panel">
      <div className="group-label has-note">
        Pieces per box from similar styles
        <span className="group-note">
          {data.total === 0 ? 'No matches'
            : data.total === 1 ? '1 match'
              : `${data.total} matches`}
          {data.total > data.matches.length
            ? `, the closest ${data.matches.length} shown` : ''}
        </span>
      </div>

      <p className="sim-about">
        Styles with their boxes filled in, matched on what is saved for this one:
        {' '}<b>{me.based_body || 'no base body'}</b>
        {' · '}<b>{me.matrix_construction || 'no construction'}</b>
        {' · '}{ribText(me.ribbing)}
      </p>
      {changed && (
        <p className="sim-note">
          The base body, construction or bottom rib has changed. Save to match on the new one.
        </p>
      )}
      {missing.length === 2 && (
        <p className="sim-note">
          This style has no base body or construction yet, so nothing can be matched.
          Fill them in under the Index Matrix.
        </p>
      )}
      {mine.length === 0 && (
        <p className="sim-note">Tick this style&apos;s sizes before using a match.</p>
      )}

      {data.total > 0 && (
        <div className="sim-filter" role="group" aria-label="Only matches that share">
          <span className="muted">Must share:</span>
          {PACK_PIECES.map(([key, label]) => (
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
          const inUse = packingInUse(mine, m.pcs);
          const lacks = missingSizes(mine, m.pcs);
          const usable = mine.length > lacks.length;
          return (
            <li key={m.id} className={`sim-row${inUse ? ' is-current' : ''}`}>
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
                  {inUse && <span className="sim-tag is-current">In the boxes above</span>}
                </div>
                <div className="sim-spec">
                  {m.based_body || 'No base body'} · {m.matrix_construction || 'No construction'}
                  {' · '}{ribText(m.ribbing)}
                </div>
                <div className="sim-chips">
                  {m.on.map((key) => (
                    <span key={key} className={`sim-chip is-${key}`}>
                      {key === 'ribbing'
                        ? (m.ribbing === 'Y' ? 'Both: bottom rib' : 'Both: no bottom rib')
                        : PACK_PIECES.find(([k]) => k === key)[1]}
                    </span>
                  ))}
                  {m.differs.map((key) => (
                    <span key={key} className="sim-chip is-differs"
                      title="One has a bottom rib and the other has not: it changes how the garment folds">
                      {m.ribbing === 'Y' ? 'Has bottom rib' : 'No bottom rib'}
                    </span>
                  ))}
                </div>
              </div>
              <div className="pack-boxes" aria-label="Pieces per box">
                {m.pcs.map((p) => {
                  const ours = mine.some((x) => String(x.size).toUpperCase() === String(p.size).toUpperCase());
                  return (
                    <span key={p.size} className={`pack-box${ours ? '' : ' is-other'}`}
                      title={ours ? undefined : 'This style does not come in this size'}>
                      <span className="pack-size">{p.size}</span>
                      <span className="pack-n">{p.pcs_per_box}</span>
                    </span>
                  );
                })}
                {lacks.length > 0 && mine.length > 0 && (
                  <span className="pack-lacks">No figure for {lacks.join(', ')}</span>
                )}
              </div>
              {onUse && (
                <div className="sim-actions">
                  <button type="button" className="btn-ghost sim-use"
                    disabled={inUse || !usable}
                    title={usable
                      ? `Put ${m.name}'s pieces per box in this style's boxes`
                      : 'It has no figure for any of this style\'s sizes'}
                    onClick={() => {
                      setLast({ id: m.id, before: packingSnapshot(mine) });
                      onUse(m.pcs);
                    }}>
                    {inUse ? 'In use' : 'Use'}
                  </button>
                  {onUndo && last?.id === m.id && inUse && (
                    <button type="button" className="btn-ghost sim-undo"
                      title="Put back the pieces per box this style had before"
                      onClick={() => { onUndo(last.before); setLast(null); }}>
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
