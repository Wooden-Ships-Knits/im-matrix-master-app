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
 * The double photos over a collection, as the sheet has its pictures of
 * two models above the styles: large, marked D, one per pair of styles and
 * colours (a burst of frames shows its first, and how many there are), the
 * pairs showing the most of the release first (releasePlan.js,
 * headerDoubles). A click shows it full size; "+N more" opens every frame.
 * On paper, the first `max` pairs and nothing to click.
 */
export function DoubleHeader({ styles, release, max = 6, printOnly = false }) {
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  const groups = headerDoubles(styles, release);
  if (!groups.length) return null;
  const tiles = all && !printOnly
    ? groups.flatMap((g) => g.photos.map((p) => ({ ...p, people: g.people, frames: 1 })))
    : groups.slice(0, max).map((g) => ({ ...g.photos[0], people: g.people, frames: g.photos.length }));
  const total = groups.reduce((n, g) => n + g.photos.length, 0);
  return (
    <div className="rpb-dhead" aria-label="Double photos">
      <ul>
        {tiles.map((d) => (
          <li key={d.photo_url}>
            <button type="button" className="rpb-dhead-photo" disabled={printOnly}
              title={d.people.map(inColours).join(', with ')} onClick={() => setOpen(d)}>
              <img src={d.photo_url} alt="" loading={printOnly ? 'eager' : 'lazy'} draggable="false" />
              <b className="rp-d" aria-hidden="true">D</b>
              {d.frames > 1 && <span className="rpb-dhead-frames">{d.frames} frames</span>}
            </button>
            <span className="rpb-dhead-who">
              {d.people.map((p) => (
                <span key={p.style_id} className={p.here ? undefined : 'is-elsewhere'}>{inColours(p)}</span>
              ))}
              {d.shoot && <em>{d.shoot} shoot</em>}
            </span>
          </li>
        ))}
        {!printOnly && !all && total > tiles.length && (
          <li className="rpb-dhead-more">
            <button type="button" onClick={() => setAll(true)}>
              All {total} double photos
            </button>
          </li>
        )}
        {!printOnly && all && (
          <li className="rpb-dhead-more">
            <button type="button" onClick={() => setAll(false)}>Fewer</button>
          </li>
        )}
      </ul>
      {open && (
        <PhotoViewer src={open.photo_url}
          label={`Double photo${open.shoot ? ` (${open.shoot} shoot)` : ''} — ${open.people.map(inColours).join(', with ')}`}
          onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
