import { useState } from 'react';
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
