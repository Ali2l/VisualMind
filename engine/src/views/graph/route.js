/** @param {object} box @returns {{x:number,y:number}} */
export function center(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** @param {object} a @param {object} b @param {number} [gap] @returns {boolean} */
export function intersects(a, b, gap = 0) {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

function inside(p, box) {
  return p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;
}

function clip(box, p) {
  const c = center(box);
  const dx = p.x - c.x, dy = p.y - c.y;
  const k = 0.5 / (Math.max(Math.abs(dx) / box.width, Math.abs(dy) / box.height) || 1);
  return { x: c.x + dx * k, y: c.y + dy * k };
}

// Intersect the parameter intervals in which the segment lies inside each slab.
function crosses(a, b, box, gap) {
  let lo = 0, hi = 1;
  for (const axis of ['x', 'y']) {
    const min = box[axis] - gap;
    const max = box[axis] + box[axis === 'x' ? 'width' : 'height'] + gap;
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (a[axis] <= min || a[axis] >= max) return false;
    } else {
      const p = (min - a[axis]) / delta, q = (max - a[axis]) / delta;
      lo = Math.max(lo, Math.min(p, q));
      hi = Math.min(hi, Math.max(p, q));
      if (hi <= lo) return false;
    }
  }
  return true;
}

/** @param {object[]} points @param {object} box @param {number} [gap] @returns {boolean} */
export function crossesBox(points, box, gap = 0) {
  for (let i = 1; i < points.length; i++) if (crosses(points[i - 1], points[i], box, gap)) return true;
  return false;
}

const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const xy = p => p.x + ' ' + p.y;

function smooth(points) {
  let d = 'M' + xy(points[0]);
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1];
    const r = Math.min(10, distance(p, a) / 2, distance(p, b) / 2);
    if (r) d += ' L' + xy(mix(p, a, r / distance(p, a))) + ' Q' + xy(p) + ' ' + xy(mix(p, b, r / distance(p, b)));
  }
  return d + ' L' + xy(points.at(-1));
}

function endpoints(a, b, bends) {
  const outer = bends.filter(p => !inside(p, a) && !inside(p, b));
  return [clip(a, outer[0] ?? center(b)), ...outer, clip(b, outer.at(-1) ?? center(a))];
}

function detour(a, b, boxes, initial) {
  const blocked = points => boxes.some(box => box !== a && box !== b && crossesBox(points, box, 4));
  if (!blocked(initial)) return initial;
  const p = center(a), q = center(b);
  const candidates = [];
  const xs = new Set(), ys = new Set();
  for (const box of boxes) {
    xs.add(box.x - 14);
    xs.add(box.x + box.width + 14);
    ys.add(box.y - 14);
    ys.add(box.y + box.height + 14);
  }
  for (const x of xs) candidates.push([{ x, y: p.y }, { x, y: q.y }]);
  for (const y of ys) candidates.push([{ x: p.x, y }, { x: q.x, y }]);
  const cost = v => distance(p, v[0]) + distance(v[0], v[1]) + distance(v[1], q);
  candidates.sort((u, v) => cost(u) - cost(v));
  for (const bends of candidates) {
    if (inside(bends[0], a) || inside(bends[1], b)) continue;
    const path = endpoints(a, b, bends);
    if (path.length === 4 && !blocked(path)) return path;
  }
  return initial;
}

/** Geometry for one edge, also used for temporary playback connectors.
 * @param {object} a @param {object} b @param {object[]} boxes
 * @param {object[]} [bends] @param {number} [offset] @returns {object}
 */
export function route(a, b, boxes, bends = [], offset = 0) {
  const p = center(a), q = center(b);
  let points;
  if (a === b) {
    const x = a.x + a.width, y = p.y, r = 32 + Math.abs(offset);
    points = [{ x, y: y - 10 }, { x: x + r, y: y - 24 }, { x: x + r, y: y + 24 }, { x, y: y + 10 }];
  } else {
    if (!bends.length && offset) {
      const m = mix(p, q, 0.5), k = offset / (distance(p, q) || 1);
      bends = [{ x: m.x - (q.y - p.y) * k, y: m.y + (q.x - p.x) * k }];
    }
    points = detour(a, b, boxes, endpoints(a, b, bends));
  }
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  return { points, d: smooth(points), lengths };
}

/** @param {object} path @param {number} t @returns {object} */
export function pointAt(path, t) {
  const { lengths, points } = path;
  const s = lengths.at(-1) * t;
  let i = 1;
  while (i < lengths.length - 1 && s > lengths[i]) i++;
  return mix(points[i - 1], points[i], (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
}

function plate(path, size, obstacles) {
  const { width, height } = size;
  function at(p) {
    return { x: p.x - width / 2, y: p.y - height / 2, width, height };
  }
  const free = b => !obstacles.some(other => intersects(b, other, 4));
  for (const k of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const box = at(pointAt(path, k));
    if (free(box)) return box;
  }
  const p = pointAt(path, 0.5);
  // Once past the rightmost obstacle a free plate is guaranteed.
  let right = p.x;
  for (const b of obstacles) right = Math.max(right, b.x + b.width);
  for (let radius = 16; radius < right - p.x + width; radius += 16) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const box = at({ x: p.x + dx * radius, y: p.y + dy * radius });
      if (free(box)) return box;
    }
  }
  return at({ x: right + width / 2 + 4, y: p.y });
}

/** @param {object} model @param {Map} boxes @param {Map} labels @param {Map} [hints] @param {boolean} [fallback]
 * @returns {Map}
 */
export function routes(model, boxes, labels, hints = new Map(), fallback = false) {
  const paths = new Map(), counts = new Map(), used = new Map();
  const obstacles = [...boxes.values()].filter(b => !b.expanded);
  const plates = obstacles.concat([...boxes.values()].filter(b => b.expanded).map(b => ({ ...b, height: b.title })));
  const pair = e => [e.from, e.to].sort().join('>');
  for (const e of model.edges) counts.set(pair(e), (counts.get(pair(e)) ?? 0) + 1);
  for (const edge of model.edges) {
    const a = boxes.get(edge.from), b = boxes.get(edge.to);
    if (!a || !b) continue;
    const key = pair(edge), i = used.get(key) ?? 0;
    used.set(key, i + 1);
    const offset = a === b ? i * 16 : (i - (counts.get(key) - 1) / 2) * (edge.from < edge.to ? 36 : -36);
    const path = fallback ? route(a, b, []) : route(a, b, obstacles, hints.get(edge.key), offset);
    const label = edge.count > 1 ? { width: 48, height: 28 } : labels.get(edge.key);
    if (label?.width && label?.height) {
      path.label = plate(path, label, plates);
      plates.push(path.label);
    }
    paths.set(edge.key, path);
  }
  return paths;
}
