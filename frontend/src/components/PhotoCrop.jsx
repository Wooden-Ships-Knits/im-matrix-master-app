import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { api } from '../api.js';
import {
  FRAME, MAX_ZOOM, MIN_ZOOM, WHOLE, WIDE_FRAME, boxOf, isWhole, pulled, viewOf, zoomed,
} from '../crop.js';

/**
 * Choose the part of a photo the sheets show: drag it, zoom it, save it.
 *
 * Always works on the original, so a crop that was too tight can be let out
 * again. Saving the whole photo takes the crop off.
 *
 * `onSave(box, was)` gets the new box and the one before it, null being the
 * whole photo, and answers whether it was saved. `wide` is an extended card.
 */
export default function PhotoCrop({ styleId, src, label, wide = false, onSave, onDone }) {
  const into = wide ? WIDE_FRAME : FRAME;
  const [photo, setPhoto] = useState(null);     // { original, box }
  const [shape, setShape] = useState(0);
  const [view, setView] = useState(WHOLE);
  const [wrong, setWrong] = useState('');
  const [saving, setSaving] = useState(false);
  const frame = useRef(null);
  const fingers = useRef(new Map());

  useEffect(() => {
    let live = true;
    api.photoCrop(styleId, src)
      .then((p) => { if (live) setPhoto(p); })
      .catch((e) => { if (live) setWrong(e.message || 'Could not open that photo'); });
    return () => { live = false; };
  }, [styleId, src]);

  // By hand, because React's own wheel listener cannot stop the page.
  useEffect(() => {
    const box = frame.current;
    if (!box || !shape) return undefined;
    const wheel = (e) => {
      e.preventDefault();
      const at = box.getBoundingClientRect();
      const by = Math.exp(-e.deltaY * 0.0016);
      setView((v) => zoomed(v, shape, v.zoom * by,
        (e.clientX - at.left) / at.width, (e.clientY - at.top) / at.height, into));
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => box.removeEventListener('wheel', wheel);
  }, [shape, into]);

  // One finger or the mouse moves the photo, two fingers zoom it.
  const down = (e) => {
    if (!shape || (e.pointerType === 'mouse' && e.button !== 0)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const at = e.currentTarget.getBoundingClientRect();
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    const now = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, now);
    const share = other ? 2 : 1;
    const by = other
      ? Math.hypot(now.x - other.x, now.y - other.y)
        / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y))
      : 1;
    setView((v) => {
      const next = pulled(v, shape, (now.x - was.x) / at.width / share,
        (now.y - was.y) / at.height / share, into);
      return other ? zoomed(next, shape, next.zoom * by,
        ((now.x + other.x) / 2 - at.left) / at.width,
        ((now.y + other.y) / 2 - at.top) / at.height, into) : next;
    });
  };
  const up = (e) => fingers.current.delete(e.pointerId);

  const keys = (e) => {
    const by = { ArrowLeft: [0.02, 0], ArrowRight: [-0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
    if (!by || !shape) return;
    e.preventDefault();
    setView((v) => pulled(v, shape, ...by, into));
  };

  const save = async () => {
    setSaving(true);
    const ok = await onSave(isWhole(view) ? null : boxOf(view, shape, into), photo.box);
    setSaving(false);
    if (ok) onDone(true);
  };

  const box = shape ? boxOf(view, shape, into) : null;
  const zoom = (z) => setView((v) => zoomed(v, shape, z(v.zoom), 0.5, 0.5, into));
  return (
    <div className="pc" role="dialog" aria-modal="true" aria-label={`Crop the photo of ${label}`}>
      <div className={`pc-frame${wide ? ' is-wide' : ''}`} ref={frame} tabIndex={0} role="group"
        aria-label="Drag the photo, or use the arrow keys"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={keys}>
        {photo && (
          <img src={photo.original} alt={label} draggable="false"
            onLoad={(e) => {
              const s = e.currentTarget.naturalWidth / e.currentTarget.naturalHeight;
              setShape(s);
              setView(viewOf(photo.box, s, into));
            }}
            onError={() => setWrong('Could not open that photo')}
            style={box ? {
              width: `${100 / box.w}%`, height: `${100 / box.h}%`,
              left: `${(-box.x / box.w) * 100}%`, top: `${(-box.y / box.h) * 100}%`,
            } : { opacity: 0 }} />
        )}
      </div>
      <p className="pc-say">{wrong || 'Drag the photo to move it. This is how the card will show it.'}</p>
      <div className="pc-bar">
        <button type="button" className="pv-btn" title="Zoom out" aria-label="Zoom out"
          disabled={!shape || view.zoom <= MIN_ZOOM} onClick={() => zoom((z) => z / 1.1)}>
          <ZoomOut size={18} />
        </button>
        <input type="range" aria-label="Zoom" disabled={!shape} step="0.01"
          min={Math.log(MIN_ZOOM)} max={Math.log(MAX_ZOOM)} value={Math.log(view.zoom)}
          onChange={(e) => { const to = Math.exp(Number(e.target.value)); zoom(() => to); }} />
        <button type="button" className="pv-btn" title="Zoom in" aria-label="Zoom in"
          disabled={!shape || view.zoom >= MAX_ZOOM} onClick={() => zoom((z) => z * 1.1)}>
          <ZoomIn size={18} />
        </button>
        <b className="pc-at">{Math.round(view.zoom * 100)}%</b>
      </div>
      <div className="pc-do">
        <button type="button" className="btn" disabled={!shape || isWhole(view)}
          onClick={() => setView(WHOLE)}>Whole photo</button>
        <button type="button" className="btn" disabled={saving} onClick={() => onDone(false)}>Cancel</button>
        <button type="button" className="btn btn-save" disabled={!shape || saving} onClick={save}>
          {saving ? 'Saving…' : 'Save crop'}
        </button>
      </div>
    </div>
  );
}
