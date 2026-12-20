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
    const r = Math.min(32, distance(p, a) / 2, distance(p, b) / 2);
    if (r) d += ' L' + xy(mix(p, a, r / distance(p, a))) + ' Q' + xy(p) + ' ' + xy(mix(p, b, r / distance(p, b)));
  }
  return d + ' L' + xy(points.at(-1));
}

function endpoints(a, b, bends) {
  const outer = bends.filter(p => !inside(p, a) && !inside(p, b));
  return [clip(a, outer[0] ?? center(b)), ...outer, clip(b, outer.at(-1) ?? center(a))];
}

// Keep the layered route up to the obstruction. Move the approach across
// the top of the receiving node, leaving group boundaries traversable.
function approach(a, b, boxes, points) {
  if (b.y + b.height < a.y) return approach(b, a, boxes, points.reverse()).reverse();
  if (a.y + a.height >= b.y) return points;
  const blocked = path => boxes.find(box => box !== a && box !== b && crossesBox(path, box, 3));
  let hit = blocked(points);
  if (!hit) return points;
  const low = b.x + 10, high = b.x + b.width - 10;
  const landing = x => Math.max(low, Math.min(high, x));
  const desired = points.at(-1).x;
  // A steep fan-out can clip a taller sibling at either end of a rank.
  // Keep the lateral movement in the gap between ranks.
  if (points.length > 2 && points[1].y > a.y + a.height + 8 && points.at(-2).y < b.y - 8 &&
      (hit.y <= a.y + a.height || hit.y + hit.height >= b.y)) {
    const start = { x: Math.max(a.x + 10, Math.min(a.x + a.width - 10, points[0].x)), y: a.y + a.height };
    const end = { x: landing(desired), y: b.y };
    points = [start, { x: start.x, y: points[1].y - 8 }, ...points.slice(1, -1),
      { x: end.x, y: points.at(-2).y + 8 }, end];
    hit = blocked(points);
    if (!hit) return points;
  }
  const choices = [hit.x - 8, hit.x + hit.width + 8];
  const cost = x => Math.abs(x - desired) + 2 * Math.abs(x - landing(x));
  for (const x of choices.sort((l, r) => cost(l) - cost(r))) {
    const above = hit.y - 6, below = hit.y + hit.height + 6;
    const path = points.slice(0, -1).filter((p, i) => !i || p.y < above - Math.abs(x - p.x) / 2);
    if (path[0].y >= above) continue;
    path.push({ x, y: above }, { x, y: below });
    if (below >= b.y) continue;
    path.push({ x: landing(x), y: b.y });
    if (!blocked(path)) return path;
  }
  return points;
}

// Bound the fallback to four doglegs around the first remaining obstacle.
// Check each against the entire drawing, including the approach to both ends.
function detour(a, b, boxes, hit, points) {
  const p = center(a), q = center(b);
  if (a === b) {
    const left = points.map(({ x, y }) => ({ x: 2 * p.x - x, y }));
    return boxes.some(box => box !== a && crossesBox(left, box)) ? null : left;
  }
  const choices = [];
  if (p.x !== q.x) {
    for (const y of [Math.min(a.y, b.y, hit.y) - 8,
      Math.max(a.y + a.height, b.y + b.height, hit.y + hit.height) + 8]) {
      choices.push(endpoints(a, b, [{ x: p.x, y }, { x: q.x, y }]));
    }
  }
  if (p.y !== q.y) {
    for (const x of [Math.min(a.x, b.x, hit.x) - 8,
      Math.max(a.x + a.width, b.x + b.width, hit.x + hit.width) + 8]) {
      choices.push(endpoints(a, b, [{ x, y: p.y }, { x, y: q.y }]));
    }
  }
  const length = ([s, u, v, t]) => distance(s, u) + distance(u, v) + distance(v, t);
  return choices.sort((l, r) => length(l) - length(r))
    .find(path => !boxes.some(box => crossesBox(path, box)));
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
    points = approach(a, b, boxes, endpoints(a, b, bends));
  }
  const hit = boxes.find(box => box !== a && box !== b && crossesBox(points, box));
  const alternate = hit && detour(a, b, boxes, hit, points);
  if (alternate) points = alternate;
  // Simple fan-outs have room for a continuous cubic between ranks.
  // Keep the obstacle-tested bends when the swept area is occupied.
  let d;
  const start = points[0], end = points.at(-1);
  const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
  const width = Math.abs(start.x - end.x), height = Math.abs(start.y - end.y);
  if (a !== b && !offset && width && height && !hit &&
      !boxes.some(box => box !== a && box !== b && intersects({ x: left, y: top, width, height }, box, 3))) {
    const vertical = a.y + a.height <= b.y || b.y + b.height <= a.y;
    const u = vertical ? { x: start.x, y: top + height / 2 } : { x: left + width / 2, y: start.y };
    const v = vertical ? { x: end.x, y: top + height / 2 } : { x: left + width / 2, y: end.y };
    const facing = vertical
      ? start.y === (a.y < b.y ? a.y + a.height : a.y) && end.y === (a.y < b.y ? b.y : b.y + b.height)
      : start.x === (a.x < b.x ? a.x + a.width : a.x) && end.x === (a.x < b.x ? b.x : b.x + b.width);
    if (facing) {
      d = 'M' + xy(start) + ' C' + xy(u) + ' ' + xy(v) + ' ' + xy(end);
      // Plate placement, tangents and crossing checks use the same curve.
      points = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        const mid = mix(u, v, t);
        return mix(mix(mix(start, u, t), mid, t), mix(mid, mix(v, end, t), t), t);
      });
    }
  }
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  return { points, d: d ?? smooth(points), lengths, exhausted: Boolean(hit && !alternate) };
}

/** @param {object} path @param {number} t @returns {object} */
export function pointAt(path, t) {
  const { lengths, points } = path;
  const s = lengths.at(-1) * t;
  let i = 1;
  while (i < lengths.length - 1 && s > lengths[i]) i++;
  return mix(points[i - 1], points[i], (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
}

/** An unlabeled edge still has a focusable control at its midpoint.
 * @param {object} path @returns {object}
 */
export function edgeBox(path) {
  if (path.label) return path.label;
  const middle = pointAt(path, 0.5);
  return { x: middle.x - 16, y: middle.y - 16, width: 32, height: 32 };
}

function plate(path, size, obstacles) {
  const { width, height } = size;
  function at(p) {
    return { x: p.x - width / 2, y: p.y - height / 2, width, height };
  }
  const free = b => !obstacles.some(other => intersects(b, other, 4));
  // Search outwards along the actual path before using a nearby free spot.
  const steps = Math.min(256, Math.ceil(path.lengths.at(-1) / 4));
  for (let i = 0; i <= steps; i++) {
    const delta = i / (2 * (steps || 1));
    for (const k of [0.5 - delta, 0.5 + delta]) {
      const box = at(pointAt(path, k));
      if (free(box)) return box;
    }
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

/** The same inset row positions the controls and protects the title.
 * @param {object} group @returns {object}
 */
export function titleBox(group) {
  return { x: group.x + 36, y: group.y + 4, width: group.titleWidth, height: group.title };
}

/** Only the title strip of an expanded group is an obstacle.
 * @param {Map} boxes @returns {object[]}
 */
export function obstaclesFor(boxes) {
  return [...boxes.values()].map(b => b.expanded ? titleBox(b) : b);
}

/** @param {object} model @param {Map} boxes @param {Map} labels @param {Map} [hints] @param {boolean} [fallback]
 * @returns {Map}
 */
export function routes(model, boxes, labels, hints = new Map(), fallback = false) {
  const paths = new Map(), counts = new Map(), used = new Map();
  const obstacles = obstaclesFor(boxes);
  const plates = obstacles.slice();
  // Paths may cross borders, but their labels must clear all four sides.
  for (const { expanded, x, y, width, height } of boxes.values()) {
    if (!expanded) continue;
    plates.push({ x, y, width, height: 0 }, { x, y: y + height, width, height: 0 },
      { x, y, width: 0, height }, { x: x + width, y, width: 0, height });
  }
  const pair = e => [e.from, e.to].sort().join('>');
  for (const e of model.edges) counts.set(pair(e), (counts.get(pair(e)) ?? 0) + 1);
  for (const edge of model.edges) {
    const a = boxes.get(edge.from), b = boxes.get(edge.to);
    if (!a || !b) continue;
    const key = pair(edge), i = used.get(key) ?? 0;
    used.set(key, i + 1);
    const offset = a === b ? i * 16 : (i - (counts.get(key) - 1) / 2) * (edge.from < edge.to ? 36 : -36);
    const path = route(a, b, obstacles, fallback ? [] : hints.get(edge.key), offset);
    const label = labels.get(edge.key) ?? (edge.count > 1 ? { width: 48, height: 28 } : null);
    if (label?.width && label?.height) {
      path.label = plate(path, label, plates);
      plates.push(path.label);
    }
    paths.set(edge.key, path);
  }
  return paths;
}
