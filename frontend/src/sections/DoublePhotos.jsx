import { useState } from 'react';
import PhotoViewer from '../components/PhotoViewer.jsx';
import { doubleLabel, headerDoubles } from '../releasePlan.js';

/**
 * A style's double photos: the shoot's pictures of two styles or more (or
 * the style in two colours), from Dropbox, where the file name has a "D"
 * before the frame (release_plan/doubles.py). Marked D, a few at a time;
 * a click shows one large, with who else is in it.
 */
export default function DoublePhotos({ style, max = 4 }) {
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  const list = style?.double_photos || [];
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, max);
  return (
    <div className="rp-doubles">
      <span className="rp-doubles-head">
        <b className="rp-d" aria-hidden="true">D</b>
        {list.length} double photo{list.length === 1 ? '' : 's'}
      </span>
      <ul>
        {shown.map((d, i) => (
          <li key={`${i}-${d.photo_url}`}>
            <button type="button" className="rp-double" title={doubleLabel(style.name, d)}
              aria-label={`Double photo: ${doubleLabel(style.name, d)}`} onClick={() => setOpen(d)}>
              <img src={d.photo_url} alt="" loading="lazy" draggable="false" />
              <b className="rp-d" aria-hidden="true">D</b>
            </button>
          </li>
        ))}
        {list.length > shown.length && (
          <li>
            <button type="button" className="rp-doubles-more" onClick={() => setAll(true)}
              title="Show them all">+{list.length - shown.length}</button>
          </li>
        )}
      </ul>
      {open && (
        <PhotoViewer src={open.photo_url}
          label={`Double photo${open.shoot ? ` (${open.shoot} shoot)` : ''} — ${doubleLabel(style.name, open)}`}
          onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

const inColours = (p) => (p.colours?.length ? `${p.name} in ${p.colours.join(' and ')}` : p.name);

/**
 * One double photo, as large as its tile: marked D; a burst of frames steps
 * through with ‹ ›; a click shows it full size. On paper, the first frame
 * and nothing to click.
 */
export function DoubleHead({ group, printOnly = false }) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  if (!group) return <div className="rpb-dh is-empty" aria-hidden="true" />;
  const frames = group.photos;
  const cur = frames[at % frames.length];
  const label = group.people.map(inColours).join(', with ');
  const step = (n) => setAt((i) => (i + n + frames.length) % frames.length);
  return (
    <div className="rpb-dh">
      <button type="button" className="rpb-dh-photo" disabled={printOnly} title={label}
        onClick={() => setOpen(true)}>
        <img src={cur.photo_url} alt={`Double photo: ${label}`} loading={printOnly ? 'eager' : 'lazy'}
          draggable="false" />
        <b className="rp-d" aria-hidden="true">D</b>
      </button>
      {!printOnly && frames.length > 1 && (
        <div className="rpb-dh-step">
          <button type="button" aria-label="Previous frame" onClick={() => step(-1)}>‹</button>
          <span>{(at % frames.length) + 1}/{frames.length}</span>
          <button type="button" aria-label="Next frame" onClick={() => step(1)}>›</button>
        </div>
      )}
      {open && (
        <PhotoViewer src={cur.photo_url}
          label={`Double photo${cur.shoot ? ` (${cur.shoot} shoot)` : ''} — ${label}`}
          onClose={() => setOpen(false)} />
      )}
    </div>
  );
}

/**
 * The double photos over a collection, as the sheet has its pictures of
 * two models above the styles: one tile per pair of styles and colours
 * (releasePlan.js, headerDoubles), the pairs showing the most of the
 * release first, each as wide as the columns of the styles in it — two
 * styles, two columns. The first `max`, then the rest on asking.
 */
export function DoubleStrip({ styles, release, max = 6, printOnly = false }) {
  const [all, setAll] = useState(false);
  const groups = headerDoubles(styles, release);
  if (!groups.length) return null;
  const shown = all && !printOnly ? groups : groups.slice(0, max);
  const rest = groups.length - max;
  return (
    <div className="rpb-dstrip-wrap">
      <ul className="rpb-dstrip" aria-label="Double photos">
        {shown.map((g) => (
          <li key={g.key} className="rpb-dtile"
            style={{ gridColumn: `span ${Math.min(Math.max(g.people.length, 1), 4)}` }}>
            <DoubleHead group={g} printOnly={printOnly} />
            <span className="rpb-dhead-who">
              {g.people.map((p) => (
                <span key={p.style_id} className={p.here ? undefined : 'is-elsewhere'}>{inColours(p)}</span>
              ))}
              {g.photos[0]?.shoot && <em>{g.photos[0].shoot} shoot</em>}
            </span>
          </li>
        ))}
      </ul>
      {!printOnly && rest > 0 && (
        <button type="button" className="rpb-dstrip-more" onClick={() => setAll((v) => !v)}>
          {all ? 'Fewer double photos' : `+${rest} more double photo${rest === 1 ? '' : 's'}`}
        </button>
      )}
    </div>
  );
}
