import { useEffect, useRef, useState } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { LOOK, fitTo, roomFor, settle, sizeOf, under, zoomAt } from '../graphview.js';

const INK = '#26262A';
const fontOf = (strong) => [strong ? 600 : 500, strong ? '13px' : '12px', 'Inter,sans-serif'].join(' ');

/** The outline of one thing, in the shape of its kind. */
const outline = (ctx, corners, x, y, r) => {
  if (!corners) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 2 * Math.PI); return; }
  corners.forEach(([cx, cy], n) => (n ? ctx.lineTo(x + cx * r, y + cy * r) : ctx.moveTo(x + cx * r, y + cy * r)));
  ctx.closePath();
};

/** The same shape beside a name, in the lists and the legend. */
export const Shape = ({ kind }) => {
  const { color, corners } = LOOK[kind];
  return (
    <svg className="gr-shape" viewBox="-1.6 -1.6 3.2 3.2" aria-hidden="true">
      {!color ? <circle r="0.7" fill="none" stroke="currentColor" strokeWidth="0.4" />
        : corners ? <polygon points={corners.join(' ')} fill={color} /> : <circle r="1" fill={color} />}
    </svg>
  );
};

export const linksOf = (n) => (n === 1 ? '1 link' : `${n} links`);

/** The dots of one thing and of all it is linked to. */
const litUp = ({ near, at }, i) => new Set([i, ...near[i]].map((n) => at.get(n)).filter((d) => d !== undefined));

/** Everything, once: the lines, the shapes, and the names there is room for. */
const paint = (ctx, { picture, place, view, hidden, picked, over, width, height, sharp }) => {
  const { things, near, dots, at, lines } = picture;
  const kindOf = (d) => things[dots[d]].kind;
  const seen = (d) => !hidden.includes(kindOf(d));
  const px = (d) => place.x[d] * view.zoom + view.x;
  const py = (d) => place.y[d] * view.zoom + view.y;
  const size = (d) => sizeOf(place.degree[d], view.zoom);
  ctx.clearRect(0, 0, width, height);

  // What is picked stands out with all it is linked to. One that is not drawn,
  // a gauge, still lights up its styles. Under the pointer only the lines do:
  // the whole picture going dim at every move of the mouse is a flicker.
  const lit = picked === null ? null : litUp(picture, picked);
  const mine = picked === null ? undefined : at.get(picked);
  const marked = [mine, over].filter((d) => d >= 0 && seen(d));

  const draw = (which, color, line) => {
    ctx.beginPath();
    for (const [a, b] of which) { ctx.moveTo(px(a), py(a)); ctx.lineTo(px(b), py(b)); }
    ctx.strokeStyle = color; ctx.lineWidth = line; ctx.stroke();
  };
  const both = lines.filter(([a, b]) => seen(a) && seen(b));
  // As thin as the screen can draw, so that where many run together is darker
  // and not one grey stain.
  draw(both, `${INK}${lit ? '0D' : '1F'}`, 1 / sharp);
  for (const d of marked) draw(both.filter((l) => l.includes(d)), `${INK}66`, 1.2);

  // The big ones first, so a small one is never hidden under them, and the
  // collections over everything: they are what the eye steers by.
  const last = (d) => kindOf(d) === 'collection';
  const order = [...dots.keys()].filter(seen)
    .sort((a, b) => last(a) - last(b) || place.degree[b] - place.degree[a]);
  for (const bright of lit ? [false, true] : [true]) {
    ctx.globalAlpha = bright ? 1 : 0.13;
    for (const d of order) {
      if (lit && lit.has(d) !== bright) continue;
      const { color, corners } = LOOK[kindOf(d)];
      ctx.beginPath(); outline(ctx, corners, px(d), py(d), size(d));
      ctx.fillStyle = color; ctx.fill();
      if (bright) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
  }
  ctx.globalAlpha = 1;
  for (const d of marked) {
    ctx.beginPath(); ctx.arc(px(d), py(d), size(d) + 5, 0, 2 * Math.PI);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }

  // Names: the chosen one, the collections, then the most linked. Zooming in
  // makes room for more of them.
  const first = (d) => (d === mine ? 2 : last(d) ? 1 : 0);
  const named = order.filter((d) => (lit ? lit.has(d) : first(d) || size(d) > 6 || order.length < 40))
    .sort((a, b) => first(b) - first(a));
  // The place of the chosen one itself is taken first, so no name covers it.
  const names = marked.includes(mine)
    ? [{ x: px(mine) - size(mine) - 6, ys: [py(mine) - size(mine) - 6], w: 2 * size(mine) + 12, h: 2 * size(mine) + 12 }] : [];
  for (const d of named) {
    const x = px(d); const y = py(d); const r = size(d);
    if (x < -20 || y < -20 || x > width + 20 || y > height + 20) continue;
    const strong = first(d) > 0;
    ctx.font = fontOf(strong);
    const w = ctx.measureText(things[dots[d]].name).width;
    const gap = d === mine ? 7 : 2;
    names.push({ x: x - w / 2 - 4, ys: [y + r + gap, y - r - gap - 17], w: w + 8, h: 17, d, strong });
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const { x, y, w, d, strong } of roomFor(names, 70)) {
    if (d === undefined) continue;
    ctx.font = fontOf(strong);
    ctx.strokeStyle = '#FFFFFFEB'; ctx.lineWidth = 4;
    ctx.strokeText(things[dots[d]].name, x + w / 2, y + 9);
    ctx.fillStyle = INK; ctx.fillText(things[dots[d]].name, x + w / 2, y + 9);
  }
};

/**
 * The drawing. Drag to move it, wheel or two fingers to zoom, press a thing
 * to pick it. The lists beside it hold the same for a keyboard and a reader.
 */
export default function GraphPicture({ picture, hidden, picked, onPick, label }) {
  const canvas = useRef(null);
  const now = useRef({ view: { zoom: 1, x: 0, y: 0 }, touched: false, over: -1, fingers: new Map() });
  const [tip, setTip] = useState(null);
  const latest = useRef({});
  latest.current = { hidden, picked, onPick };

  const redraw = () => {
    const me = now.current;
    if (me.frame) return;
    me.frame = requestAnimationFrame(() => { me.frame = 0; me.draw?.(); });
  };

  // A new season: everything finds its place again, and the picture with it.
  useEffect(() => {
    const me = now.current;
    const el = canvas.current;
    const ctx = el.getContext('2d');
    const place = settle(picture);
    const all = [...picture.dots.keys()];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let busy = true;
    Object.assign(me, { place, touched: false, over: -1 });
    me.draw = () => {
      const { width, height } = el.getBoundingClientRect();
      const sharp = window.devicePixelRatio || 1;
      if (el.width !== Math.round(width * sharp) || el.height !== Math.round(height * sharp)) {
        el.width = Math.round(width * sharp); el.height = Math.round(height * sharp);
      }
      if (busy) {
        const until = performance.now() + 14;
        do { busy = place.step(); } while (busy && performance.now() < until);
        redraw();
      }
      if (!me.touched) me.view = fitTo(place, all, width, height);
      if (busy && still) return;
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
      paint(ctx, { picture, place, view: me.view, over: me.over, width, height, sharp, ...latest.current });
    };
    redraw();
    const sized = new ResizeObserver(redraw);
    sized.observe(el);
    // Not through React: the page would scroll as well, and only a listener
    // that says so may stop that.
    const wheel = (e) => {
      e.preventDefault();
      const { left, top } = el.getBoundingClientRect();
      me.touched = true;
      // Some browsers count lines and not pixels; a pinch on a touchpad comes as small steps with ctrl.
      const far = e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 0.01 : 0.0016);
      me.view = zoomAt(me.view, Math.exp(-far), e.clientX - left, e.clientY - top);
      redraw();
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(me.frame); me.frame = 0; me.draw = null;
      sized.disconnect(); el.removeEventListener('wheel', wheel);
    };
  }, [picture]);

  // One picked from a list can lie outside the part somebody zoomed in on:
  // then the picture goes there, far enough back to show all it is linked to.
  useEffect(() => {
    const me = now.current;
    if (picked !== null && me.touched) {
      const { width, height } = canvas.current.getBoundingClientRect();
      const lit = [...litUp(picture, picked)];
      const own = picture.at.get(picked);
      const inSight = (d) => {
        const x = me.place.x[d] * me.view.zoom + me.view.x; const y = me.place.y[d] * me.view.zoom + me.view.y;
        return x > 10 && y > 10 && x < width - 10 && y < height - 10;
      };
      if (!(own === undefined ? lit : [own]).some(inSight)) me.view = fitTo(me.place, lit, width, height);
    }
    redraw();
  }, [hidden, picked]);

  const spot = (e) => {
    const { left, top } = canvas.current.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top];
  };
  const thingAt = (e) => {
    const { place, view } = now.current;
    const may = (d) => !hidden.includes(picture.things[picture.dots[d]].kind);
    return under(...spot(e), place, view, e.pointerType === 'mouse' ? 4 : 14, may);
  };
  const hover = (over, e) => {
    const me = now.current;
    if (over === me.over) return;
    me.over = over;
    setTip(over < 0 ? null : { i: picture.dots[over], at: spot(e) });
    redraw();
  };

  const down = (e) => {
    if (e.button) return;
    const me = now.current;
    canvas.current.setPointerCapture(e.pointerId);
    me.fingers.set(e.pointerId, spot(e));
    me.moved = me.fingers.size > 1 ? Infinity : 0;
  };
  const move = (e) => {
    const me = now.current;
    // A menu that opened over the picture can keep the release to itself.
    if (e.pointerType === 'mouse' && !e.buttons) me.fingers.clear();
    const was = me.fingers.get(e.pointerId);
    if (!was) { if (e.pointerType === 'mouse') hover(thingAt(e), e); return; }
    const is = spot(e);
    const other = [...me.fingers].find(([id]) => id !== e.pointerId)?.[1];
    me.moved += Math.hypot(is[0] - was[0], is[1] - was[1]);
    me.fingers.set(e.pointerId, is);
    if (me.moved < 5) return;
    hover(-1, e);
    me.touched = true;
    if (other) {
      const apart = ([x, y]) => Math.hypot(x - other[0], y - other[1]) || 1;
      me.view = zoomAt(me.view, apart(is) / apart(was), (is[0] + other[0]) / 2, (is[1] + other[1]) / 2);
    }
    // Two fingers move the picture together, so each of them half of the way.
    const part = other ? 0.5 : 1;
    me.view = { ...me.view, x: me.view.x + (is[0] - was[0]) * part, y: me.view.y + (is[1] - was[1]) * part };
    redraw();
  };
  const up = (e) => {
    const me = now.current;
    if (me.fingers.delete(e.pointerId) && me.moved < 5 && e.type === 'pointerup') {
      const d = thingAt(e);
      onPick(d < 0 ? null : picture.dots[d]);
    }
  };

  const zoom = (by) => {
    const me = now.current;
    const { width, height } = canvas.current.getBoundingClientRect();
    me.touched = true;
    me.view = zoomAt(me.view, by, width / 2, height / 2);
    redraw();
  };
  const whole = () => { now.current.touched = false; redraw(); };

  return (
    <div className="gr-picture">
      <canvas ref={canvas} role="img" aria-label={label}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={(e) => hover(-1, e)} />
      {tip && tip.i !== picked && (
        <div className={`gr-tip${tip.at[1] < 80 ? ' is-under' : ''}`}
          style={{ '--at': `${tip.at[0]}px`, top: tip.at[1] }}>
          <b>{picture.things[tip.i].name}</b>
          <span>{LOOK[picture.things[tip.i].kind].word} · {linksOf(picture.near[tip.i].length)}</span>
        </div>
      )}
      <div className="gr-zoom">
        <button type="button" className="icon-btn" title="Zoom in" aria-label="Zoom in"
          onClick={() => zoom(1.5)}><Plus size={18} /></button>
        <button type="button" className="icon-btn" title="Zoom out" aria-label="Zoom out"
          onClick={() => zoom(1 / 1.5)}><Minus size={18} /></button>
        <button type="button" className="icon-btn" title="The whole picture" aria-label="The whole picture"
          onClick={whole}><Maximize size={18} /></button>
      </div>
    </div>
  );
}
