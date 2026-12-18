import { landing } from '../../shared/flow.js';
import { visibleModel } from '../graph/model.js';

/** Project one playhead onto flow beats and zero-based frame/stage players.
 * @param {object[]} panes @param {number} g
 */
export function compareModel(panes, g) {
  const counts = panes.map(p => p.resolution?.beats.length ?? p.count ?? 0);
  const count = Math.max(0, ...counts);
  const pos = Math.max(-1, Math.min(g, count - 1));
  let diverge = null;
  const positions = panes.map((pane, i) => {
    for (let j = 0; j < i; j++) {
      const other = panes[j];
      if (!pane.resolution || !other.resolution || !pane.flowId || pane.flowId !== other.flowId) continue;
      const { k } = landing(pane.resolution, other.resolution, pos);
      if (k < Math.max(counts[i], counts[j])) diverge = Math.min(diverge ?? k, k);
    }
    const last = counts[i] - 1;
    return { count: counts[i], pos: last < 0 ? -1 : Math.max(pane.resolution ? -1 : 0, Math.min(pos, last)),
      ended: last >= 0 && pos >= last };
  });
  return { count, pos, positions, diverge };
}

/** Preserve side membership independently of the union used for layout.
 * @param {object[]} graphs @param {string[]} [modified]
 */
export function graphUnion(graphs, modified = []) {
  const sides = graphs.map(v => visibleModel(v, { collapsed: new Set() }));
  const nodes = new Map(), groups = new Map(), edges = new Map();
  const changed = new Set(modified);
  for (const side of sides) {
    for (const n of side.nodes) if (!nodes.has(n.id)) nodes.set(n.id, n);
    for (const g of side.groups) if (!groups.has(g.id)) groups.set(g.id, { ...g, nodes: [] });
    for (const e of side.edges) if (!edges.has(e.key)) edges.set(e.key, { ...e, id: e.key });
  }
  // A group can move between parents. Never introduce a cycle by combining
  // two individually valid forests. Membership is already on each node.
  for (const g of groups.values()) {
    const seen = new Set([g.id]);
    for (let p = g.parent; groups.has(p); p = groups.get(p).parent) {
      if (seen.has(p)) { delete g.parent; break; }
      seen.add(p);
    }
  }
  const union = visibleModel({ ...graphs[0], nodes: [...nodes.values()], groups: [...groups.values()],
    edges: [...edges.values()] }, { collapsed: new Set() });
  function status(type, id) {
    const has = side => type === 'edge' ? side.byKey.has(id) : side.index.nodes.has(id);
    if (sides.every(has)) return type === 'node' && changed.has(id) ? 'modified' : 'unchanged';
    if (sides.length !== 2) return 'only';
    return has(sides[0]) ? 'removed' : 'added';
  }
  return { union, sides, status };
}
