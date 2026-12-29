/**
 * The arithmetic of a photo crop (components/PhotoCrop.jsx).
 *
 * The frame is the one the sheets draw a photo in: .sheet-photo, .sy-shot
 * and .pmx-photo are all 3 by 3.4. A crop of that shape fills it. An
 * extended Matrix card (photo_extend) has twice the width, WIDE_FRAME.
 *
 * A view is { zoom, cx, cy }: how large the photo is, 1 being the whole of
 * it in the frame, and which point of it, as a fraction of its own width
 * and height, is in the middle. What is saved is a box: { x, y, w, h } as
 * fractions of the photo. It may reach past the photo, and is white there.
 */
export const FRAME = 3 / 3.4;
export const WIDE_FRAME = 6 / 3.4;
// Smaller than whole leaves white around a garment that fills its photo.
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 6;
export const WHOLE = { zoom: 1, cx: 0.5, cy: 0.5 };

const between = (n, low, high) => Math.min(high, Math.max(low, n));

/** The middle of the frame is always on the photo. */
export const held = ({ zoom, cx, cy }) => ({
  zoom: between(zoom, MIN_ZOOM, MAX_ZOOM), cx: between(cx, 0, 1), cy: between(cy, 0, 1),
});

/** The frame's size in photos, for a photo `shape` wide to one high. */
const spanOf = (shape, zoom, frame) => (shape > frame
  ? { w: 1 / zoom, h: shape / frame / zoom }
  : { w: frame / shape / zoom, h: 1 / zoom });

export const boxOf = (view, shape, frame = FRAME) => {
  const { w, h } = spanOf(shape, view.zoom, frame);
  return { x: view.cx - w / 2, y: view.cy - h / 2, w, h };
};

/** The view a saved box was, so a crop opens where it was left. One cut for
 *  the other frame opens with all of it in view. */
export const viewOf = (box, shape, frame = FRAME) => {
  if (!box) return WHOLE;
  const all = spanOf(shape, 1, frame);
  return held({
    zoom: Math.min(all.w / box.w, all.h / box.h),
    cx: box.x + box.w / 2, cy: box.y + box.h / 2,
  });
};

/** The photo pulled by dx, dy, in frame widths and heights. */
export const pulled = (view, shape, dx, dy, frame = FRAME) => {
  const { w, h } = spanOf(shape, view.zoom, frame);
  return held({ ...view, cx: view.cx - dx * w, cy: view.cy - dy * h });
};

/** Zoomed to `zoom`, the point at px, py of the frame staying where it is. */
export const zoomed = (view, shape, zoom, px = 0.5, py = 0.5, frame = FRAME) => {
  const next = between(zoom, MIN_ZOOM, MAX_ZOOM);
  const was = spanOf(shape, view.zoom, frame);
  const now = spanOf(shape, next, frame);
  return held({
    zoom: next,
    cx: view.cx + (px - 0.5) * (was.w - now.w),
    cy: view.cy + (py - 0.5) * (was.h - now.h),
  });
};

export const isWhole = (v) => Math.abs(v.zoom - 1) < 0.005
  && Math.abs(v.cx - 0.5) < 0.002 && Math.abs(v.cy - 0.5) < 0.002;
