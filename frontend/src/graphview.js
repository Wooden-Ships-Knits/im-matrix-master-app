/**
 * The picture of the graph Claude finds its way with (pages/Graph.jsx),
 * without its screen: where each thing goes, what is under the pointer, and
 * which names there is room for.
 */

/**
 * The kinds of things, in the order the page lists them. One with a colour is
 * drawn; the others are only in the lists, because nearly every style hangs
 * on a material or a gauge and drawing those would pull the picture into one
 * knot.
 *
 * The four colours can be told apart by everybody, also by somebody colour
 * blind, and each kind has a shape of its own besides. `corners` has the same
 * area as a circle of radius 1, so a size means the same in every shape.
 */
export const KINDS = [
  { key: 'collection', word: 'Collection', label: 'Collections', color: '#26262A',
    corners: [[0.95, 0.55], [0, 1.1], [-0.95, 0.55], [-0.95, -0.55], [0, -1.1], [0.95, -0.55]] },
  { key: 'style', word: 'Style', label: 'Styles', color: '#257DE0' },
  { key: 'colour', word: 'Colour', label: 'Colours', color: '#EE7FAC',
    corners: [[0, -1.555], [1.347, 0.778], [-1.347, 0.778]] },
  { key: 'yarn', word: 'Yarn', label: 'Yarns', color: '#F2A600',
    corners: [[0, -1.253], [1.253, 0], [0, 1.253], [-1.253, 0]] },
  { key: 'base body', word: 'Base body', label: 'Base bodies', color: '#008A17',
    corners: [[-0.886, -0.886], [0.886, -0.886], [0.886, 0.886], [-0.886, 0.886]] },
  { key: 'smaller collection', word: 'Smaller collection', label: 'Smaller collections' },
  // A style has one of each of these, hardly ever two.
  { key: 'SY collection', word: 'SY collection' },
  { key: 'yarn type', word: 'Yarn type' },
  { key: 'material', word: 'Material' },
  { key: 'gauge', word: 'Gauge' },
  { key: 'construction', word: 'Construction' },
];
/** The same by their key. */
export const LOOK = Object.fromEntries(KINDS.map((k) => [k.key, k]));
const rankOf = (kind) => KINDS.indexOf(LOOK[kind]);

/**
 * The server's answer, ready to be drawn: `near` is what each thing is linked
 * to, `dots` the things that are drawn, `lines` the links between two of
 * those, as places in `dots`.
 */
export const pictureOf = ({ things, links }) => {
  const near = things.map(() => []);
  for (const [a, b] of links) { near[a].push(b); near[b].push(a); }
  const dots = things.map((_, i) => i).filter((i) => LOOK[things[i].kind].color);
  const at = new Map(dots.map((i, d) => [i, d]));
  const lines = links.filter(([a, b]) => at.has(a) && at.has(b)).map(([a, b]) => [at.get(a), at.get(b)]);
  return { things, near, dots, at, lines };
};

/** What one thing is linked to, by kind: [{kind, list}], names in order. */
export const linkedTo = ({ things, near }, i) => {
  const by = new Map();
  for (const j of near[i]) {
    const { kind } = things[j];
    if (!by.has(kind)) by.set(kind, []);
    by.get(kind).push(j);
  }
  return [...by].sort((a, b) => rankOf(a[0]) - rankOf(b[0]))
    .map(([kind, list]) => ({ kind, list: list.sort((a, b) => things[a].name.localeCompare(things[b].name)) }));
};

/** The things with the most links, the first the most. */
export const mostLinked = ({ near, dots }, n) => [...dots]
  .sort((a, b) => near[b].length - near[a].length || a - b).slice(0, n);

/** Things whose name has every word of the question, the closest first. */
export const search = ({ things }, text) => {
  const said = text.trim().toUpperCase();
  const words = said.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (name) => (name === said ? 0 : name.startsWith(said) ? 1 : 2);
  return things.map((t, i) => [t.name.toUpperCase(), i])
    .filter(([name]) => words.every((w) => name.includes(w)))
    .sort((a, b) => rank(a[0]) - rank(b[0]) || rankOf(things[a[1]].kind) - rankOf(things[b[1]].kind)
      || a[0].localeCompare(b[0]))
    .map(([, i]) => i);
};

/**
 * Where everything goes. Linked things pull each other close and all things
 * push each other away, a step at a time and less with every step, until they
 * lie still. Nothing is rolled, so a season looks the same every time.
 *
 * Each step looks at every pair, 2 to 5 ms for a season. The whole database
 * at once would need a cleverer way.
 */
export const STEPS = 260;
export const settle = ({ things, dots, lines }) => {
  const count = dots.length;
  const [x, y, vx, vy, degree] = Array.from({ length: 5 }, () => new Float64Array(count));
  for (const [a, b] of lines) { degree[a] += 1; degree[b] += 1; }
  // A white yarn is in nearly everything and says little about any of it, so
  // the more links, the less each one pulls. A collection pulls harder: that
  // is what puts its styles around it and the collections apart.
  const isHub = (d) => things[dots[d]].kind === 'collection';
  const pull = lines.map(([a, b]) => Math.min(1,
    (isHub(a) || isHub(b) ? 8 : 1) / Math.sqrt(degree[a] * degree[b])));
  // From the middle outwards like the seeds of a sunflower, the most linked first.
  [...degree.keys()].sort((a, b) => degree[b] - degree[a] || a - b).forEach((i, n) => {
    const far = 14 * Math.sqrt(n + 0.5);
    x[i] = far * Math.cos(n * 2.399963); y[i] = far * Math.sin(n * 2.399963);
  });
  let left = STEPS;
  const step = () => {
    if (!left) return false;
    const heat = (left / STEPS) ** 2;
    left -= 1;
    lines.forEach(([a, b], n) => {
      const dx = x[b] + vx[b] - x[a] - vx[a]; const dy = y[b] + vy[b] - y[a] - vy[a];
      const far = Math.hypot(dx, dy) || 1;
      const by = ((far - 34) / far) * heat * pull[n];
      // The one with more links moves less.
      const share = degree[a] / (degree[a] + degree[b]);
      vx[b] -= dx * by * share; vy[b] -= dy * by * share;
      vx[a] += dx * by * (1 - share); vy[a] += dy * by * (1 - share);
    });
    for (let i = 0; i < count; i += 1) {
      const xi = x[i]; const yi = y[i];
      let fx = 0; let fy = 0;
      for (let j = i + 1; j < count; j += 1) {
        const dx = xi - x[j]; const dy = yi - y[j];
        const push = (70 * heat) / Math.max(dx * dx + dy * dy, 20);
        fx += dx * push; fy += dy * push;
        vx[j] -= dx * push; vy[j] -= dy * push;
      }
      // A little towards the middle, or what has no links would drift off;
      // less so sideways, because a screen is wider than it is high.
      vx[i] += fx - xi * 0.03 * heat; vy[i] += fy - yi * 0.06 * heat;
    }
    for (let i = 0; i < count; i += 1) {
      vx[i] *= 0.6; vy[i] *= 0.6;
      x[i] += vx[i]; y[i] += vy[i];
    }
    return left > 0;
  };
  return { x, y, degree, step };
};

/** How big a thing is on the screen: by its links, and a little by the zoom. */
export const sizeOf = (degree, zoom) => (2.9 + 1.12 * Math.sqrt(degree)) * Math.min(2, Math.max(0.48, Math.sqrt(zoom)));

/** The zoom and place at which these are all in sight. */
export const fitTo = ({ x, y }, which, width, height, pad = 44) => {
  let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
  for (const i of which) {
    left = Math.min(left, x[i]); right = Math.max(right, x[i]);
    top = Math.min(top, y[i]); bottom = Math.max(bottom, y[i]);
  }
  if (left > right) return { zoom: 1, x: width / 2, y: height / 2 };
  const zoom = Math.min(2.4, Math.max(1, width - 2 * pad) / (right - left || 1),
    Math.max(1, height - 2 * pad) / (bottom - top || 1));
  return { zoom, x: width / 2 - (zoom * (left + right)) / 2, y: height / 2 - (zoom * (top + bottom)) / 2 };
};

/** Zoomed in or out with the spot under the pointer staying where it is. */
export const zoomAt = (view, by, px, py) => {
  const zoom = Math.min(8, Math.max(0.12, view.zoom * by));
  const real = zoom / view.zoom;
  return { zoom, x: px - (px - view.x) * real, y: py - (py - view.y) * real };
};

/** The one under the pointer, or the nearest within `reach`; -1 for none. */
export const under = (px, py, { x, y, degree }, view, reach, may = () => true) => {
  let best = -1; let least = Infinity;
  for (let i = 0; i < x.length; i += 1) {
    const far = Math.hypot(x[i] * view.zoom + view.x - px, y[i] * view.zoom + view.y - py);
    const edge = far - sizeOf(degree[i], view.zoom);
    if (edge < reach && edge < least && may(i)) { best = i; least = edge; }
  }
  return best;
};

/**
 * The names there is room for, the first ones first. Each has a box `w` by
 * `h` and the tops `ys` it may have; one that hits an earlier name in all of
 * them is left out.
 */
export const roomFor = (names, most) => {
  const kept = [];
  for (const n of names) {
    if (kept.length >= most) break;
    const y = n.ys.find((top) => !kept.some((k) => n.x < k.x + k.w && k.x < n.x + n.w
      && top < k.y + k.h && k.y < top + n.h));
    if (y !== undefined) kept.push({ ...n, y });
  }
  return kept;
};
