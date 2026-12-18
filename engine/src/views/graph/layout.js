import { edgeBox, intersects, routes } from './route.js';

const pad = 16;
const gap = 40;

/** Padded rectangle in stage coordinates, excluding the floating controls.
 * @param {object} viewport @param {object} [insets] @returns {object}
 */
export function fitArea(viewport, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const padding = 32;
  return {
    x: left + padding, y: top + padding,
    width: Math.max(1, viewport.width - left - right - 2 * padding),
    height: Math.max(1, viewport.height - top - bottom - 2 * padding)
  };
}

/** Fit can go below the manual zoom floor when the whole drawing requires it.
 * @param {object} bounds @param {object} area @param {number} [maxScale] @returns {object}
 */
export function fitBounds(bounds, area, maxScale = 2.5) {
  const k = Math.min(maxScale, area.width / (bounds.width || 1), area.height / (bounds.height || 1));
  return {
    x: area.x + area.width / 2 - ((bounds.x ?? 0) + bounds.width / 2) * k,
    y: area.y + area.height / 2 - ((bounds.y ?? 0) + bounds.height / 2) * k,
    k
  };
}

/** Choose the larger fit beside or between the corner controls.
 * @param {object} bounds @param {object} viewport @param {object} insets
 */
export function stageArea(bounds, viewport, { top = 0, bottom = 0, left = 0, right = 0 } = {}) {
  const rows = fitArea(viewport, { top, bottom });
  const sides = fitArea(viewport, { left, right });
  const scale = fitBounds(bounds, sides).k;
  if (scale <= fitBounds(bounds, rows).k) return rows;
  // Keep the drawing centred on the stage if both side margins fit.
  const margin = Math.max(left, right);
  const centered = fitArea(viewport, { left: margin, right: margin });
  return fitBounds(bounds, centered).k >= scale ? centered : sides;
}

function bounds(items) {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    x = Math.min(x, item.x);
    y = Math.min(y, item.y);
    right = Math.max(right, item.x + (item.width ?? 0));
    bottom = Math.max(bottom, item.y + (item.height ?? 0));
  }
  if (!items.length) return { x: 0, y: 0, width: 0, height: 0 };
  return { x, y, width: right - x, height: bottom - y };
}

function geometry(model, sizes) {
  const children = new Map(), boxes = new Map();
  children.set(null, []);
  for (const g of model.groups) if (!g.collapsed) children.set(g.id, []);
  for (const item of [...model.nodes, ...model.groups]) {
    const { id } = item;
    if (boxes.has(id)) continue;
    const size = sizes.nodes.get(id);
    const width = Math.min(240, Math.max(120, Math.ceil(size?.width || 0)));
    const height = Math.max(44, Math.ceil(size?.height || 0));
    const expanded = children.has(id);
    const header = sizes.titles?.get(id);
    const title = expanded ? Math.max(32, Math.ceil(header?.height ?? 0)) : height;
    const titleWidth = Math.ceil(header?.width ?? width);
    boxes.set(id, { x: 0, y: 0, width, height, title, titleWidth, expanded, rank: 0 });
    const parent = model.index.parent.get(id);
    (children.get(parent) ?? children.get(null)).push(id);
  }
  const leaves = [...boxes.keys()].filter(id => !children.has(id));
  return { model, sizes, boxes, children, leaves, hints: new Map(), horizontal: model.layout.dir === 'LR' };
}

function layered(state, dagre) {
  const { model, boxes, children, hints, sizes, horizontal } = state;
  const graph = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  graph.setGraph({ rankdir: horizontal ? 'LR' : 'TB', nodesep: 40, ranksep: 64, edgesep: 16,
    marginx: 24, marginy: 24 });
  graph.setDefaultEdgeLabel(() => ({}));
  const ids = new Map();
  const extra = model.layout.spacing === 'roomy' ? 24 : model.layout.spacing === 'compact' ? -12 : 0;
  for (const [id, b] of boxes) {
    const key = 'n' + ids.size;
    ids.set(id, key);
    graph.setNode(key, { width: b.width + extra, height: b.height + extra });
  }
  for (const [parent, members] of children) {
    if (parent) for (const id of members) graph.setParent(ids.get(id), ids.get(parent));
  }
  function leaf(id) {
    const seen = new Set();
    while (children.has(id)) {
      if (seen.has(id)) throw new Error('Cyclic group');
      seen.add(id);
      id = children.get(id)[0];
    }
    return ids.get(id);
  }
  const refs = [];
  for (const [i, e] of model.edges.entries()) {
    const v = leaf(e.from), w = leaf(e.to), name = 'e' + i;
    if (!v || !w || v === w) continue;
    const label = sizes.edgeLabels?.get(e.key);
    graph.setEdge(v, w, label ? { width: label.width, height: label.height, labelpos: 'c' } : {}, name);
    refs.push({ v, w, name, key: e.key });
  }
  dagre.layout(graph);
  for (const [id, b] of boxes) {
    const { x, y, rank } = graph.node(ids.get(id));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid coordinate');
    b.x = x - b.width / 2;
    b.y = y - b.height / 2;
    b.rank = rank ?? (horizontal ? x : y);
  }
  for (const ref of refs) {
    const points = graph.edge(ref.v, ref.w, ref.name).points;
    if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid route');
    hints.set(ref.key, points.slice(1, -1).map(({ x, y }) => ({ x, y })));
  }
}

function shift(state, id, dx, dy) {
  const box = state.boxes.get(id);
  box.x += dx;
  box.y += dy;
  for (const child of state.children.get(id) ?? []) shift(state, child, dx, dy);
}

function enclose(state, id, children) {
  const group = state.boxes.get(id);
  if (!group || !children.length) return;
  const rect = bounds(children.map(key => state.boxes.get(key)));
  // Leave a vertical approach to the first member beside the header.
  group.width = Math.max(group.titleWidth + 44, rect.width + 2 * pad);
  group.height = rect.height + group.title + 2 * pad;
  group.x = rect.x - (group.width - rect.width) / 2;
  group.y = rect.y - group.title - pad;
  group.rank = Math.min(...children.map(key => state.boxes.get(key).rank));
}

// Reserve real title space bottom-up. A move translates the entire subtree.
function pack(state, grid = false) {
  const { children, boxes, horizontal } = state;
  let moved = false;
  function arrange(id) {
    const members = children.get(id);
    if (!members) return;
    for (const child of members) arrange(child);
    const placed = [];
    let x = 0, y = 0, row = 0;
    const cols = Math.ceil(Math.sqrt(members.length));
    for (const [i, child] of members.entries()) {
      const box = boxes.get(child);
      if (grid) {
        if (i && i % cols === 0) { x = 0; y += row + gap; row = 0; }
        shift(state, child, x - box.x, y - box.y);
        x += box.width + gap;
        row = Math.max(row, box.height);
        box.rank = y;
      } else {
        // Separate siblings only. A parent intentionally contains its children.
        let collision;
        while ((collision = placed.find(other => intersects(box, other, 8)))) {
          const dx = collision.x + collision.width + gap - box.x;
          const dy = collision.y + collision.height + gap - box.y;
          const across = horizontal ? dy > dx : dx <= dy;
          shift(state, child, across ? dx : 0, across ? 0 : dy);
          moved = true;
        }
      }
      placed.push(box);
    }
    enclose(state, id, members);
  }
  arrange(null);
  if (moved || grid) state.hints.clear();
}

function flowRanks(model, leaves) {
  const incoming = new Map(leaves.map(id => [id, 0])), out = new Map(), rank = new Map();
  for (const { from, to } of model.edges) {
    if (from === to || !incoming.has(from) || !incoming.has(to)) continue;
    if (!out.has(from)) out.set(from, []);
    out.get(from).push(to);
    incoming.set(to, incoming.get(to) + 1);
  }
  const queue = leaves.filter(id => !incoming.get(id));
  for (const id of queue) {
    for (const to of out.get(id) ?? []) {
      rank.set(to, Math.max(rank.get(to) ?? 0, (rank.get(id) ?? 0) + 1));
      incoming.set(to, incoming.get(to) - 1);
      if (!incoming.get(to)) queue.push(to);
    }
  }
  return rank;
}

// Members with the same flow rank occupy adjacent tracks in their lane.
// Reserve the widest rank before starting the next lane.
function tracks(model, lanes, leaves, rank) {
  const bands = new Map([...lanes, null].map(id => [id, new Map()]));
  for (const id of leaves) {
    const lane = [id, ...model.index.ancestors.get(id)].find(k => bands.has(k));
    const band = bands.get(lane ?? null), r = rank.get(id) ?? 0;
    if (!band.has(r)) band.set(r, []);
    band.get(r).push(id);
  }
  const result = new Map();
  let start = 0;
  for (const band of bands.values()) {
    let width = 0;
    for (const members of band.values()) {
      members.forEach((id, i) => result.set(id, start + i));
      width = Math.max(width, members.length);
    }
    start += width;
  }
  return result;
}

function place(state, mode) {
  const { model, boxes, leaves, horizontal } = state;
  const step = model.layout.spacing === 'roomy' ? 96 : model.layout.spacing === 'compact' ? 40 : 64;
  const width = Math.max(120, ...leaves.map(id => boxes.get(id).width)) + step;
  const height = Math.max(44, ...leaves.map(id => boxes.get(id).height)) + step;
  const rank = flowRanks(model, leaves);
  const lanes = model.groups.filter(g => g.kind === 'lane').map(g => g.id);
  const band = mode === 'lanes' ? tracks(model, lanes, leaves, rank) : null;
  let ring = 0, start = 0;
  for (const [i, id] of leaves.entries()) {
    const b = boxes.get(id), n = model.index.nodes.get(id);
    if (mode === 'radial') {
      if (i >= start + (ring || 1 / 6) * 6) { start = i; ring++; }
      const angle = 2 * Math.PI * (i - start) / (6 * ring || 1);
      b.x = Math.cos(angle) * width * ring - b.width / 2;
      b.y = Math.sin(angle) * height * ring - b.height / 2;
      b.rank = ring;
    } else if (mode === 'lanes') {
      const cross = band.get(id);
      b.rank = rank.get(id) ?? 0;
      b.x = (horizontal ? b.rank : cross) * width;
      b.y = (horizontal ? cross : b.rank) * height;
    } else {
      const grid = mode === 'grid';
      b.x = (n?.x ?? i) * (grid ? width : 1);
      b.y = (n?.y ?? 0) * (grid ? height : 1);
      b.rank = n?.y ?? 0;
    }
  }
  pack(state);
  if (mode === 'lanes') {
    const all = bounds([...boxes.values()]);
    for (const id of lanes) {
      const b = boxes.get(id);
      if (!b.expanded || model.index.parent.has(id)) continue;
      if (horizontal) { b.x = all.x; b.width = all.width; }
      else { b.y = all.y; b.height = all.height; }
    }
  }
}

/** Reproject a cached layout onto a semantic tier or a sameAs subset.
 * @param {object} model @param {Map} source @param {object} sizes
 * @param {Map} [hints] @param {boolean} [fallback] @returns {object}
 */
export function project(model, source, sizes, hints = new Map(), fallback = false) {
  const boxes = new Map();
  for (const item of [...model.nodes, ...model.groups]) {
    const box = source.get(item.id);
    if (box) boxes.set(item.id, item.collapsed && box.expanded ? { ...box, expanded: false } : box);
  }
  const paths = routes(model, boxes, sizes.edgeLabels ?? new Map(), hints, fallback);
  const items = [...boxes.values()];
  for (const path of paths.values()) {
    items.push(...path.points, edgeBox(path));
  }
  return { boxes, paths, bounds: bounds(items), fallback };
}

/** @param {object} model @param {{nodes:Map,titles?:Map,edgeLabels?:Map}} sizes
 * @param {object} [dagre] @returns {object}
 */
export function layout(model, sizes, dagre = globalThis.dagre) {
  const state = geometry(model, sizes);
  let fallback = false;
  if (!model.layout.mode || model.layout.mode === 'layered') {
    try {
      layered(state, dagre);
      pack(state);
    } catch {
      fallback = true;
      pack(state, true);
    }
  } else place(state, model.layout.mode);
  return project(model, state.boxes, sizes, state.hints, fallback);
}
