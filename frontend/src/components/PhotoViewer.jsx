/**
 * A garment photo, bigger — and then as big as the screen.
 *
 * The sheet draws a photo at about 160px wide, inside a frame whose shape the
 * workbook fixed. Most shots sit in it happily. The ones carrying the front
 * AND the back of a sweater are twice as wide as the frame, so at sheet size
 * the pair is two thumbnails of a garment rather than a picture of one. This
 * is where somebody goes to actually look at it.
 *
 * TWO STAGES, because they answer two different questions:
 *
 *   1. "which one is that?" — the whole photo over the sheet, as large as the
 *      window allows. One click to get here, Escape to leave.
 *   2. "what is the stitch doing there?" — the photo filling the screen,
 *      zoomable and pannable. Reached by clicking the photo in stage 1,
 *      because that is where the hand already is.
 *
 * NOTHING IS CROPPED in either stage. The sheet crops nothing now either, but
 * a 160px frame is not where you settle an argument about a colour.
 *
 * Unless somebody asks for it: the button at the photo's corner (29 Dec
 * 2026) opens PhotoCrop. `crop` is { styleId, wide, onSave } where the photo is
 * the caller's to change, and null where it is only to look at.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crop, X, ZoomIn, ZoomOut } from 'lucide-react';
import PhotoCrop from './PhotoCrop.jsx';

// How far in the full-screen stage will go. 1 is the whole photo on the
// glass; 6 is as close as the files reward — the imported shots are around
// 1,400px on their long side, and past 6x they are showing their own pixels.
export const MAX_ZOOM = 6;
// A click on the photo, when it was not a drag, goes here and back.
const CLICK_ZOOM = 2.5;
// A pointer that moved less than this was aiming, not dragging.
const DRAG_SLOP = 4;

// useLayoutEffect is right in a browser and warns under a server renderer.
// Same hook, no noise — as Design.jsx does for the same reason.
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export default function PhotoViewer({ src, label = '', onClose, crop = null }) {
  const [cropping, setCropping] = useState(false);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(1);
  const boxRef = useRef(null);
  // Where the box has to be scrolled to once the canvas has its new size. A
  // zoom cannot write the scroll itself: the thing being scrolled is still
  // the old size until React has painted, and the browser clamps the value.
  const pending = useRef(null);
  // The live drag lives in a ref — a pointermove fires dozens of times a
  // second and none of them should re-render the photo.
  const drag = useRef(null);
  const [dragging, setDragging] = useState(false);

  // Escape steps back one stage rather than closing both: somebody deep in a
  // zoom usually wants the photo again, not the sheet.
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'Escape') return;
      if (cropping) { setCropping(false); return; }
      if (full) { setFull(false); setZoom(1); } else onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [full, onClose, cropping]);

  // The sheet behind must hold still while the screen is covered, or the
  // wheel scrolls a page nobody can see and the photo is somewhere else
  // when it comes back.
  useEffect(() => {
    const had = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = had; };
  }, []);

  useBeforePaint(() => {
    const box = boxRef.current;
    const want = pending.current;
    if (!box || !want) return;
    box.scrollLeft = want.x;
    box.scrollTop = want.y;
    pending.current = null;
  }, [zoom, full]);

  /**
   * Zoom to `next`, holding the point under the pointer where it is.
   *
   * The canvas is a multiple of the window, so the photo's scale and the
   * box's scroll are one fact told twice: grow the canvas without moving the
   * scroll and the shoulder you were looking at slides off the left edge.
   * `at` is that point in box coordinates; without one the window's middle
   * is held, which is what the buttons want.
   */
  const zoomTo = (next, at = null) => {
    const z = Math.min(Math.max(next, 1), MAX_ZOOM);
    if (z === zoom) return;
    const box = boxRef.current;
    if (box) {
      const x = at ? at.x : box.clientWidth / 2;
      const y = at ? at.y : box.clientHeight / 2;
      const by = z / zoom;
      pending.current = {
        x: Math.max(0, (box.scrollLeft + x) * by - x),
        y: Math.max(0, (box.scrollTop + y) * by - y),
      };
    }
    setZoom(z);
  };

  const atPointer = (e) => {
    const box = boxRef.current?.getBoundingClientRect();
    return box ? { x: e.clientX - box.left, y: e.clientY - box.top } : null;
  };

  // The wheel is attached by hand, not through onWheel: React registers wheel
  // listeners as passive, so preventDefault inside one is refused and the
  // page scrolls as well as the photo zooming.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const wheel = (e) => {
      e.preventDefault();
      zoomTo(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), atPointer(e));
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => box.removeEventListener('wheel', wheel);
  }, [full, zoom]);

  // Panning. Dragging moves the scroll under the pointer rather than moving
  // the photo, so a flick of the mouse covers the same ground the scrollbars
  // would — and a drag that went nowhere is a click, which zooms instead.
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const box = boxRef.current;
    if (!box) return;
    drag.current = {
      x: e.clientX, y: e.clientY,
      left: box.scrollLeft, top: box.scrollTop,
      moved: false,
    };
    box.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const at = drag.current;
    const box = boxRef.current;
    if (!at || !box) return;
    const dx = e.clientX - at.x;
    const dy = e.clientY - at.y;
    if (!at.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    at.moved = true;
    setDragging(true);
    box.scrollLeft = at.left - dx;
    box.scrollTop = at.top - dy;
  };

  const onPointerUp = (e) => {
    const at = drag.current;
    drag.current = null;
    setDragging(false);
    boxRef.current?.releasePointerCapture?.(e.pointerId);
    // A click, then: in and back out again, at the point clicked.
    if (at && !at.moved) {
      zoomTo(zoom > 1 ? 1 : CLICK_ZOOM, atPointer(e));
    }
  };

  const view = cropping ? (
    <div className="pv-back">
      <PhotoCrop styleId={crop.styleId} src={src} label={label}
        wide={crop.wide} onSave={crop.onSave}
        onDone={(saved) => { if (saved) onClose(); else setCropping(false); }} />
    </div>
  ) : full ? (
    <div className="pv-full">
      <div
        className={`pv-stage${zoom > 1 ? ' is-zoomed' : ''}`
          + `${dragging ? ' is-dragging' : ''}`}
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}>
        {/* A multiple of the window, with the photo contained inside it: at
            1 the whole garment is on the glass, at 3 it is three windows
            wide and the box scrolls. Scaling by transform instead would
            leave the box believing there was nothing to scroll. */}
        <div className="pv-canvas"
          style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
          <img src={src} alt={label} draggable="false" />
        </div>
      </div>

      <div className="pv-bar">
        <button type="button" className="pv-btn" disabled={zoom <= 1}
          title="Zoom out" aria-label="Zoom out"
          onClick={() => zoomTo(zoom / 1.5)}>
          <ZoomOut size={16} />
        </button>
        {/* Doubles as the reset: the number is the thing you want to put
            back to 100%. */}
        <button type="button" className="pv-at" disabled={zoom === 1}
          title="Back to the whole photo" onClick={() => zoomTo(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" className="pv-btn" disabled={zoom >= MAX_ZOOM}
          title="Zoom in" aria-label="Zoom in"
          onClick={() => zoomTo(zoom * 1.5)}>
          <ZoomIn size={16} />
        </button>
        {label && <span className="pv-label">{label}</span>}
        <button type="button" className="pv-btn" title="Close"
          aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
    </div>
  ) : (
    <div className="pv-back"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <figure className="pv-box" role="dialog" aria-modal="true"
        aria-label={label || 'Photo'}>
        <div className="pv-hold">
          <img className="pv-shot" src={src} alt={label}
            title="Click to fill the screen"
            onClick={() => setFull(true)} />
          {crop && (
            <button type="button" className="pv-crop" title="Zoom or move the photo on the card"
              onClick={() => setCropping(true)}>
              <Crop size={16} /> Crop
            </button>
          )}
        </div>
        {label && <figcaption>{label}</figcaption>}
        <button type="button" className="pv-close" title="Close"
          aria-label="Close" onClick={onClose}>
          <X size={18} />
        </button>
      </figure>
    </div>
  );

  // To the body, not into the card: the sheet card clips its own contents so
  // a long name cannot escape its column, and this has to escape.
  return createPortal(view, document.body);
}

/**
 * The state and the handlers a photo frame needs to open the viewer.
 *
 * A frame already opens the style on a double-click, which is the gesture the
 * team has, so a single click cannot act at once: the first half of every
 * double-click would open the viewer and the second would open the editor
 * behind it. The click waits to see whether a second one follows — the same
 * wait every double-clickable thing makes, and the reason a photo takes a
 * quarter of a second to appear.
 *
 *     const peek = usePhotoPeek();
 *     <div {...peek.frame(photo && { src: photo, label: name }, openStyle)} />
 *     {peek.shot && <PhotoViewer {...peek.shot} onClose={peek.close} />}
 */
export const DOUBLE_CLICK_MS = 240;

export function usePhotoPeek() {
  const [shot, setShot] = useState(null);
  const waiting = useRef(null);
  useEffect(() => () => clearTimeout(waiting.current), []);

  return {
    shot,
    close: () => setShot(null),
    /** Open one at once, for a frame whose click is already something else. */
    show: setShot,
    /**
     * @param {{src: string, label?: string}|null|false} photo
     *   what to show, or nothing when the frame is empty
     * @param {Function|undefined} onDouble what the frame already did
     */
    frame: (photo, onDouble) => ({
      onClick: photo ? (e) => {
        // A control inside the frame says so by stopping the click; this is
        // the frame's own.
        if (e.target !== e.currentTarget && e.target.tagName !== 'IMG') return;
        clearTimeout(waiting.current);
        if (!onDouble) { setShot(photo); return; }
        waiting.current = setTimeout(() => setShot(photo), DOUBLE_CLICK_MS);
      } : undefined,
      onDoubleClick: onDouble ? (e) => {
        clearTimeout(waiting.current);
        onDouble(e);
      } : undefined,
    }),
  };
}
