import { edgeKey, isId } from '../../shared/ids.js';
import { list, own, record } from '../../shared/shapes.js';

/** Build the containment and coverage indexes once per view.
 * @param {object} view @returns {object}
 */
export function topology(view) {
  const nodes = new Map(), groups = new Map(), parent = new Map(), covers = new Map();
  const declared = new Set();
  for (const n of list(own(view, 'nodes'))) {
    const id = typeof n === 'string' ? n : own(n, 'id');
    if (!isId(id)) continue;
    nodes.set(id, typeof n === 'string' ? { id } : n);
    if (isId(own(n, 'group'))) parent.set(id, n.group);
    for (const key of list(own(n, 'covers'))) if (!covers.has(key)) covers.set(key, id);
  }
  for (const g of list(own(view, 'groups'))) {
    if (!isId(own(g, 'id'))) continue;
    groups.set(g.id, g);
    if (own(g, 'collapsed')) declared.add(g.id);
    if (isId(own(g, 'parent'))) parent.set(g.id, g.parent);
    for (const key of list(own(g, 'nodes'))) if (nodes.has(key)) parent.set(key, g.id);
  }
  const ancestors = new Map(), members = new Map();
  for (const key of [...nodes.keys(), ...groups.keys()]) {
    const chain = [];
    for (let p = parent.get(key); groups.has(p) && !chain.includes(p); p = parent.get(p)) {
      chain.unshift(p);
      if (nodes.has(key)) members.set(p, (members.get(p) ?? 0) + 1);
    }
    ancestors.set(key, chain);
  }
  return { nodes, groups, parent, covers, ancestors, declared, members };
}

/** @param {object} index @param {string} key @param {Set<string>} [collapsed]
 * @returns {{how:string,id:string|null}}
 */
export function resolveEndpoint(index, key, collapsed = index.declared) {
  const direct = index.nodes.has(key);
  const id = direct ? key : index.covers.get(key);
  if (!id) return { how: 'off', id: null };
  const group = index.ancestors.get(id).find(g => collapsed.has(g));
  return group ? { how: 'group', id: group } : { how: direct ? 'node' : 'covers', id };
}

/** @param {object} view @returns {object[]} */
export function keyedEdges(view) {
  const counts = new Map();
  const edges = [];
  for (const edge of list(own(view, 'edges'))) {
    if (!record(edge)) continue;
    const pair = edgeKey(own(edge, 'from'), own(edge, 'to'));
    if (!pair) continue;
    const n = (counts.get(pair) ?? 0) + 1;
    counts.set(pair, n);
    edges.push({ ...edge, key: own(edge, 'id') ?? edgeKey(edge.from, edge.to, n) });
  }
  return edges;
}

/** @param {number} scale @returns {string} */
export function zoomBand(scale) {
  return scale < 0.5 ? 'blocks' : scale < 0.85 ? 'compact' : 'full';
}

/** @param {object} node @param {object} entities @returns {string[]} */
export function filtersOf(node, entities) {
  const tags = list(own(own(entities, node.id), 'tags')).filter(tag => typeof tag === 'string');
  const kind = own(node, 'kind'), status = own(node, 'status');
  return [...(typeof kind === 'string' ? ['kind:' + kind] : []), ...(typeof status === 'string' ? ['status:' + status] : []),
    ...tags.map(tag => 'tag:' + tag)];
}

/** Filters are an emphasis layer. They never remove a playback endpoint.
 * @param {object} view
 * @param {{collapsed?:Set<string>,filters?:Set<string>,level?:number,zoom?:number,band?:string,entities?:object}} [options]
 * @returns {object}
 */
export function visibleModel(view, options = {}) {
  const index = topology(view);
  const band = options.band ?? zoomBand(options.zoom ?? 1);
  const collapsed = new Set(options.collapsed ?? index.declared);
  if (band === 'blocks') {
    for (const id of index.groups.keys()) if (!index.parent.has(id)) collapsed.add(id);
  }
  const representative = new Map(), matches = new Set();
  for (const [id, chain] of index.ancestors) {
    representative.set(id, chain.find(g => collapsed.has(g)) ?? id);
  }
  const nodes = [], groups = [], edges = [];
  for (const [id, node] of index.nodes) {
    const visible = representative.get(id);
    if (!options.filters?.size || filtersOf(node, options.entities).some(f => options.filters.has(f))) {
      matches.add(visible);
    }
    if (visible === id) nodes.push({ ...node, group: index.parent.get(id), dimmed: !matches.has(id) });
  }
  for (const [id, group] of index.groups) {
    if (representative.get(id) !== id) continue;
    groups.push({ ...group, collapsed: collapsed.has(id), count: index.members.get(id) ?? 0,
      depth: index.ancestors.get(id).length, dimmed: collapsed.has(id) && !matches.has(id) });
  }
  const bundles = new Map(), byKey = new Map(), pairs = new Map();
  for (const edge of keyedEdges(view)) {
    const from = representative.get(edge.from), to = representative.get(edge.to);
    if (!from || !to || (from === to && (edge.from !== from || edge.to !== to))) continue;
    const pair = edgeKey(from, to);
    const bundle = collapsed.has(from) || collapsed.has(to);
    const bucket = pair + (edge.bidir ? ':both' : '');
    let item = bundle && bundles.get(bucket);
    if (!item) {
      item = { ...edge, from, to, count: 0, keys: [], members: [] };
      edges.push(item);
      if (!pairs.has(pair)) pairs.set(pair, item);
      if (bundle) bundles.set(bucket, item);
    }
    item.keys.push(edge.key);
    item.members.push(edge);
    item.count++;
    byKey.set(edge.key, item);
  }
  return { id: view.id, layout: view.layout ?? {}, level: options.level ?? view.level, band,
    nodes, groups, edges, index, representative, matches, collapsed, byKey, pairs };
}

/** @param {object} model @param {string[]} leaves @returns {Map} */
export function flowRanks(model, leaves) {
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

/** @param {object} model @param {object} step @returns {object} */
export function connection(model, step) {
  const resolve = key => resolveEndpoint(model.index, key, model.collapsed).id;
  if (step.at) return { to: resolve(step.at), local: true, outside: !resolve(step.at) };
  const from = resolve(step.from), to = resolve(step.to);
  if (!from || !to) return { from, to, outside: true };
  if (from === to) return { to, local: true };
  const via = isId(step.via) && model.byKey.get(step.via);
  const edge = via && ((via.from === from && via.to === to) || (via.to === from && via.from === to))
    ? via : model.pairs.get(edgeKey(from, to)) ?? model.pairs.get(edgeKey(to, from));
  return { from, to, edge: edge?.key, reverse: edge?.to === from, temporary: !edge };
}
