import { SHAPES, array, enumeration, object, own, list, record } from '../../shared/shapes.js';
import { MAX_NODES, MAX_GROUPS, MAX_EDGES, MAX_GROUP_DEPTH, MIN_GRID_COORD, MAX_GRID_COORD,
  MIN_MANUAL_COORD, MAX_MANUAL_COORD } from '../../shared/caps.js';
import { expandedPaths, detached } from '../../shared/normalize.js';
import { isId, stepId } from '../../shared/ids.js';
import { defaultStatus } from '../../shared/evidence.js';
import { parseRef } from '../../shared/refs.js';
import { topology, resolveEndpoint, keyedEdges, visibleModel, connection } from './model.js';

const variants = new Map([
  ['architecture', ['layered', 'TB', 'flow', 'process']],
  ['flowchart', ['layered', 'TB', 'flow', 'process']],
  ['state', ['layered', 'LR', 'transition', 'state']],
  ['dependency', ['layered', 'LR', 'dependency', 'process']],
  ['concept', ['radial', 'TB', 'relation', 'concept']],
  ['erd', ['layered', 'LR', 'relation', 'data']],
  ['class', ['layered', 'TB', 'relation', 'data']],
  ['tree', ['layered', 'TB', 'contains', 'process']],
  ['network', ['layered', 'LR', 'flow', 'network']]
]);
const row = object({ name: 'String', type: 'String', key: enumeration('pk fk uk'), note: 'Label' }, 'name');
const nodeShape = object({
  id: 'Id', name: 'Label', kind: 'Kind', icon: 'BuiltinKind', sub: 'Label', summary: 'Text',
  covers: array('Id'), group: 'Id', rows: array(row), status: 'Status', emphasis: enumeration('primary muted'),
  x: 'Number', y: 'Number', drill: 'Id'
}, 'id', SHAPES.Entity.aliases);
const groupShape = object({
  id: 'Id', label: 'Label', kind: enumeration('boundary layer lane zone'), parent: 'Id',
  nodes: array('Id'), collapsed: 'Boolean', summary: 'Text'
}, 'id label', { name: 'label', title: 'label', description: 'summary', desc: 'summary', text: 'summary' });
const edgeShape = object({
  id: 'Id', from: 'Id', to: 'Id', label: 'Label',
  kind: enumeration('flow async return data event dependency contains inherits implements relation transition sync'),
  card: { kind: 'tuple', items: ['String', 'String'] }, bidir: 'Boolean', status: 'Status', text: 'Text', refs: 'Refs'
}, 'from to', SHAPES.Step.aliases);
const shape = object({
  ...SHAPES.ViewBase.fields, type: { kind: 'const', value: 'graph' },
  variant: enumeration([...variants.keys()].join(' ')),
  layout: object({ mode: enumeration('layered lanes radial grid manual'), dir: enumeration('TB LR'),
    spacing: enumeration('compact normal roomy'), sameAs: 'Id' }),
  nodes: array({ kind: 'union', items: ['Id', nodeShape] }, MAX_NODES),
  groups: array(groupShape, MAX_GROUPS), edges: array(edgeShape, MAX_EDGES),
  flow: { kind: 'union', items: ['Id', 'Flow'] }, scenario: 'Id'
}, 'id type title', SHAPES.ViewBase.aliases);

function fill(item, key, value) {
  if (own(item, key) === undefined && value != null) item[key] = value;
}

function status(ctx, owner, basis) {
  const refs = own(owner, 'refs') ?? own(owner, 'ref');
  const disk = (Array.isArray(refs) ? refs : [refs]).some(ref =>
    own(ctx.doc.rendered?.sources, parseRef(ref)?.src)?.origin === 'disk');
  return defaultStatus(basis, disk);
}

// View normalization runs before the shared flow pass assigns step ids.
function stepsOf(flow) {
  const scenarios = list(own(flow, 'scenarios')).filter(record).map(s => {
    let ordinal = 0;
    return { id: s.id, extends: s.extends, upto: s.upto, steps: list(s.steps).map(step => {
      if (!record(step) || step.use !== undefined) return step;
      ordinal++;
      return { ...step, id: step.id ?? stepId(s.id, ordinal) };
    }) };
  });
  const paths = expandedPaths({ scenarios });
  return scenarios.flatMap(s => paths.get(s.id)?.steps ?? []);
}

function deriveEdges(view, steps, kind) {
  const index = topology(view);
  const open = new Set();
  const pairs = new Map();
  for (const step of steps) {
    if (!step.from || !step.to) continue;
    const from = resolveEndpoint(index, step.from, open).id;
    const to = resolveEndpoint(index, step.to, open).id;
    if (!from || !to || from === to) continue;
    const pair = [from, to].sort().join('>');
    if (!pairs.has(pair)) pairs.set(pair, Object.assign(Object.create(null), { from, to, kind: 'async' }));
    if (!step.async && !['event', 'emit'].includes(step.kind)) pairs.get(pair).kind = kind;
  }
  return [...pairs.values()];
}

function normalize(view, ctx) {
  fill(view, 'level', 2);
  fill(view, 'variant', 'architecture');
  const [mode, dir, edgeKind, nodeKind] = variants.get(view.variant) ?? variants.get('architecture');
  fill(view, 'layout', Object.create(null));
  if (record(view.layout)) {
    fill(view.layout, 'mode', mode);
    fill(view.layout, 'dir', dir);
    fill(view.layout, 'spacing', 'normal');
  }
  if (record(view.flow) && isId(view.id)) view.flow = ctx.addFlow(view.id + '.flow', view.flow);
  const flow = ctx.flowById(view.flow);
  const steps = flow && (view.nodes === undefined || view.edges === undefined) ? stepsOf(flow) : [];
  if (view.nodes === undefined) {
    const ids = new Set();
    for (const g of list(view.groups)) for (const id of list(g?.nodes)) if (isId(id)) ids.add(id);
    for (const s of steps) for (const id of [s.from, s.to, s.at]) if (isId(id)) ids.add(id);
    view.nodes = [...ids];
  }
  for (const [i, raw] of list(view.nodes).entries()) {
    const n = typeof raw === 'string' ? detached({ id: raw }) : raw;
    if (!record(n)) continue;
    view.nodes[i] = n;
    const entity = ctx.entity(n.id);
    for (const key of ['name', 'kind', 'icon', 'sub', 'summary', 'status', 'drill']) {
      const aliases = Object.keys(nodeShape.aliases).filter(k => nodeShape.aliases[k] === key);
      if (aliases.some(k => own(n, k) !== undefined)) continue;
      const alias = aliases.find(k => own(entity, k) !== undefined);
      fill(n, key, detached(own(entity, key) ?? own(entity, alias)));
    }
    fill(n, 'kind', nodeKind);
    fill(n, 'status', entity && status(ctx, entity, ctx.doc.meta?.basis) || defaultStatus(view.basis, false));
  }
  for (const g of list(view.groups)) {
    if (!record(g)) continue;
    fill(g, 'kind', 'boundary');
    fill(g, 'collapsed', false);
  }
  if (view.edges === undefined && flow) view.edges = deriveEdges(view, steps, edgeKind);
  for (const e of list(view.edges)) {
    if (!record(e)) continue;
    if (e.kind === 'sync') e.kind = 'flow';
    fill(e, 'kind', edgeKind);
    fill(e, 'bidir', false);
    fill(e, 'status', status(ctx, e, view.basis));
  }
}

function refs(view) {
  const refs = [];
  if (view.flow !== undefined) refs.push({ path: 'flow', space: 'flow', id: view.flow });
  if (view.scenario !== undefined) refs.push({ path: 'scenario', space: 'scenario', id: view.scenario });
  for (const [i, n] of list(view.nodes).entries()) {
    if (n?.drill !== undefined) refs.push({ path: `nodes[${i}].drill`, space: 'view', id: n.drill });
  }
  return refs;
}

function cursors(view) {
  const flowId = own(view, 'flow');
  if (!isId(flowId)) return [];
  return view.scenario === undefined ? [{ key: flowId, flowId }] :
    [{ key: flowId + '@' + view.id, flowId, scenario: view.scenario }];
}

function addressables(view, ctx) {
  const { nodes, groups } = topology(view);
  const targets = [];
  for (const [id, n] of nodes) {
    targets.push({ id, type: 'entity', entity: ctx.entity(id) ? id : undefined, label: n.name });
  }
  for (const [id, g] of groups) targets.push({ id, type: 'group', label: g.label });
  for (const e of keyedEdges(view)) targets.push({ id: e.key, type: 'edge', label: e.label ?? e.key });
  return targets;
}

/** @param {object} view @param {string} id @param {object} ctx
 * @param {Set<string>} [collapsed] @returns {{how:string,id:string|null}}
 */
export function endpoint(view, id, ctx, collapsed) {
  return resolveEndpoint(topology(view), id, collapsed);
}

function validate(view, ctx) {
  const { report } = ctx;
  const nodes = list(view.nodes), groups = list(view.groups), edges = list(view.edges);
  if (!nodes.length) report('E030', 'nodes', 'No nodes');
  if (nodes.length > MAX_NODES || groups.length > MAX_GROUPS || edges.length > MAX_EDGES) return;
  const model = visibleModel(view);
  const ids = new Set(), members = new Map(), occupied = new Set(), covered = new Set();
  const index = model.index;
  function register(id, field) {
    if (!isId(id)) return;
    if (ids.has(id)) report('E010', field + '.id', id);
    ids.add(id);
  }
  function assign(id, group, path) {
    if (!index.nodes.has(id) || !index.groups.has(group) || (members.has(id) && members.get(id) !== group)) {
      report('E032', path, id);
    } else {
      members.set(id, group);
      occupied.add(group);
    }
  }
  const mode = view.layout?.mode;
  for (const [i, n] of nodes.entries()) {
    if (!record(n)) continue;
    const p = `nodes[${i}]`;
    register(n.id, p);
    if (!ctx.entity(n.id) && n.name === undefined) report('E030', p, n.id);
    if (n.group !== undefined) assign(n.id, n.group, p + '.group');
    for (const [j, key] of list(n.covers).entries()) {
      if (covered.has(key) || index.nodes.has(key)) report('E030', `${p}.covers[${j}]`, key);
      covered.add(key);
    }
    if (mode === 'manual' || mode === 'grid') {
      for (const k of ['x', 'y']) {
        const v = n[k];
        if (v === undefined) report('E004', p + '.' + k, k);
        else if (!Number.isFinite(v) || (mode === 'grid'
          ? !Number.isInteger(v) || v < MIN_GRID_COORD || v > MAX_GRID_COORD
          : v < MIN_MANUAL_COORD || v > MAX_MANUAL_COORD)) report('E005', p + '.' + k, v);
      }
    }
    const names = typeof n.name === 'string' ? [n.name] : Object.values(n.name ?? {});
    if (names.some(s => typeof s === 'string' && s.length > 48)) report('W210', p + '.name', n.name);
    if (['verified', 'measured'].includes(n.status) && !ctx.entity(n.id)?.refs && !ctx.entity(n.id)?.ref) {
      report(n.status === 'verified' ? 'W240' : 'W260', p + '.status', n.status);
    }
  }
  for (const [i, g] of groups.entries()) {
    if (!record(g)) continue;
    const p = `groups[${i}]`;
    register(g.id, p);
    for (const [j, id] of list(g.nodes).entries()) assign(id, g.id, `${p}.nodes[${j}]`);
    if (g.parent !== undefined) {
      if (!index.groups.has(g.parent) || index.ancestors.get(g.id)?.includes(g.id)) report('E032', p + '.parent', g.parent);
      else if (index.ancestors.get(g.id)?.length >= MAX_GROUP_DEPTH) report('E006', p + '.parent', g.parent);
      occupied.add(g.parent);
    }
  }
  groups.forEach((g, i) => {
    if (record(g) && !occupied.has(g.id)) report('E033', `groups[${i}]`, g.id);
  });
  for (const [i, e] of edges.entries()) {
    if (!record(e)) continue;
    const p = `edges[${i}]`;
    register(e.id, p);
    for (const k of ['from', 'to']) {
      if (!index.nodes.has(e[k]) && !index.groups.has(e[k])) report('E031', p + '.' + k, e[k]);
    }
    if (!list(e.refs).length && ['verified', 'measured'].includes(e.status)) {
      report(e.status === 'verified' ? 'W240' : 'W260', p + '.status', e.status);
    }
  }
  const seen = new Set([view.id]);
  for (let id = view.layout?.sameAs; id !== undefined;) {
    const target = ctx.view(id);
    if (target?.type !== 'graph' || seen.has(id)) {
      report('E034', 'layout.sameAs', id);
      break;
    }
    seen.add(id);
    id = target.layout?.sameAs;
  }
  if (nodes.length > 60 || (nodes.length > 25 && !groups.length)) report('W220', 'nodes', nodes.length);
  if ((view.level === 1 && nodes.length > 9) || (view.level === 2 && nodes.length > 15 && !groups.length)) {
    report('W221', 'nodes', nodes.length);
  }
  const flow = ctx.flow(view.flow);
  // The shared target index also includes nodes and groups. A via which
  // matches one of those must still name an explicit edge on a bound graph.
  const edgeIds = new Set();
  for (const other of list(ctx.doc.views)) {
    if (other?.type !== 'graph' || other.flow !== view.flow) continue;
    for (const edge of list(other.edges)) if (isId(edge?.id)) edgeIds.add(edge.id);
  }
  for (const [id, path] of expandedPaths(flow)) {
    let outside = false;
    for (const [i, s] of path.steps.entries()) {
      if (isId(s.via) && !edgeIds.has(s.via) && (index.nodes.has(s.via) || index.groups.has(s.via))) {
        report('E034', `flow.${path.path}.steps[${i}].via`, s.via, 'Use the id of an edge in a graph bound to this flow.');
      }
      const result = connection(model, s);
      if (result.outside) outside = true;
      if (result.temporary && index.nodes.has(result.from) && index.nodes.has(result.to)) {
        report('W300', 'edges', s.id);
      }
    }
    if (outside) report('W301', 'flow.' + path.path, id);
  }
}

export const schema = { type: 'graph', shape, modes: ['architecture'], normalize, validate,
  refs, cursors, addressables, endpoint };
