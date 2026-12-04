import { useEffect, useState } from 'react';
import PhotoViewer from '../components/PhotoViewer.jsx';
import { doubleLabel } from '../releasePlan.js';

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
 * A double photo slot over a style's colours on the board: the photo picked
 * for it, else the first offered (releasePlan.js, styleDoubles) from
 * `start`. ‹ › go through the style's other double photos; "Use this" picks
 * the one shown for the slot, "Picked" lets it go. A click on the photo
 * shows it full size. On paper, just the photo.
 */
export function DoubleHead({ photos, start = 0, picked = null, onPick, printOnly = false }) {
  const first = () => {
    const at = picked ? photos.findIndex((p) => p.photo_url === picked) : -1;
    return at >= 0 ? at : Math.min(start, Math.max(photos.length - 1, 0));
  };
  const [at, setAt] = useState(first);
  const [open, setOpen] = useState(false);
  useEffect(() => { setAt(first()); }, [picked, photos.length]);
  if (!photos.length) return <div className="rpb-dh is-empty" aria-hidden="true" />;
  const cur = photos[at % photos.length];
  const label = cur.people.map(inColours).join(', with ');
  const step = (n) => setAt((i) => (i + n + photos.length) % photos.length);
  const isPicked = picked === cur.photo_url;
  return (
    <div className="rpb-dh">
      <button type="button" className="rpb-dh-photo" disabled={printOnly} title={label}
        onClick={() => setOpen(true)}>
        <img src={cur.photo_url} alt={`Double photo: ${label}`} loading={printOnly ? 'eager' : 'lazy'}
          draggable="false" />
        <b className="rp-d" aria-hidden="true">D</b>
      </button>
      {!printOnly && (
        <div className="rpb-dh-bar">
          {onPick && (
            <button type="button" className={`rpb-dh-pick${isPicked ? ' on' : ''}`}
              title={isPicked ? 'Picked for this release — click to let it choose again' : 'Show this photo here'}
              onClick={() => onPick(isPicked ? null : cur.photo_url)}>
              {isPicked ? '✓ Picked' : 'Use this'}
            </button>
          )}
          {photos.length > 1 && (
            <span className="rpb-dh-step">
              <button type="button" aria-label="Previous double photo" onClick={() => step(-1)}>‹</button>
              <span>{(at % photos.length) + 1}/{photos.length}</span>
              <button type="button" aria-label="Next double photo" onClick={() => step(1)}>›</button>
            </span>
          )}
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
