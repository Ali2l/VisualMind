import { isId } from '../shared/ids.js';
import { plain } from '../shared/protocol.js';
import { cells, defineTracer, select } from './frames.js';

const graph = {
  nodes: ['A', 'B', 'C', 'D', 'E', 'F'],
  edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['D', 'E'], ['E', 'F']]
};

function validGraph(g) {
  if (!plain(g) || Object.keys(g).some(k => !['nodes', 'edges', 'directed'].includes(k)) ||
      (Object.hasOwn(g, 'directed') && typeof g.directed !== 'boolean') ||
      !Array.isArray(g.nodes) || !g.nodes.length || g.nodes.length > 16 ||
      !Array.isArray(g.edges) || g.edges.length > 40) return false;
  const ids = new Set(g.nodes);
  if (ids.size !== g.nodes.length || !Array.from(ids).every(isId)) return false;
  for (const edge of g.edges) {
    if (!Array.isArray(edge) || edge.length !== 2 || !ids.has(edge[0]) || !ids.has(edge[1])) return false;
  }
  return true;
}

/** Shared adjacency, edge accounting and stage snapshots for the two traversals.
 * @param {string} id @param {object} lines @param {Function} walk
 */
export function graphTracer(id, lines, walk) {
  const container = id === 'bfs' ? 'queue' : 'stack';
  return defineTracer({
    id, lines,
    inputs: [{ id: 'graph', type: 'graph', value: graph }, select('start', graph.nodes)],
    checks: { graph: validGraph },
    hint: id + ' | graph: 1–16 distinct node ids, up to 40 edges, optional directed boolean, ' +
      JSON.stringify(graph) + ' | start: node id, first by default',
    structures: { graph: 'graph', [container]: container, order: 'array' },
    counters: ['visits', 'edgeChecks']
  }, ({ graph, start }, emit, count) => {
    const nodes = graph.nodes.map(id => ({ id }));
    const neighbors = new Map(graph.nodes.map(id => [id, []]));
    const directed = graph.directed ?? false;
    const edges = graph.edges.map(([from, to]) => {
      neighbors.get(from).push(to);
      if (!directed && from !== to) neighbors.get(to).push(from);
      return { from, to, directed };
    });
    const order = [];
    const frontier = [start];
    const labels = Object.create(null);
    function step(anchor, event, node, next) {
      if (event === 'visit') {
        order.push(node);
        count.visits++;
      }
      const hl = Object.create(null);
      const ehl = Object.create(null);
      const vars = { start, node };
      for (const id of frontier) hl[id] = 'frontier';
      for (const id of order) hl[id] = 'visited';
      hl[node] = 'active';
      if (next !== undefined) {
        vars.next = next;
        ehl[node + '>' + next] = event === 'push' ? 'frontier' : 'read';
        if (anchor === 'neighbor') count.edgeChecks++;
      }
      const active = frontier.indexOf(next ?? node);
      emit(anchor, event, vars, {
        graph: { nodes, edges, hl, ehl, labels },
        [container]: { items: frontier, hl: active < 0 ? {} : { [active]: 'active' } },
        order: cells(order, {}, event === 'visit' ? { [order.length - 1]: 'write' } : {})
      });
    }
    walk(frontier, neighbors, step, labels);
    const hl = Object.create(null);
    for (const id of order) hl[id] = 'visited';
    emit('done', 'done', { start, visits: order.length }, {
      graph: { nodes, edges, hl, ehl: {}, labels },
      [container]: { items: frontier, hl: {} }, order: cells(order)
    });
    return order;
  });
}

export const tracer = graphTracer('bfs', {
  init: 'queue = [start], distance[start] = 0',
  loop: 'while queue is not empty',
  dequeue: '  node = dequeue()',
  visit: '  visit(node)',
  neighbor: '  for each next in neighbors[node]',
  enqueue: '    if unseen then distance[next] = distance[node] + 1, enqueue(next)',
  done: 'return order'
}, (queue, neighbors, step, labels) => {
  labels[queue[0]] = '0';
  step('init', 'push', queue[0]);
  while (queue.length) {
    step('loop', 'info', queue[0]);
    const node = queue.shift();
    step('dequeue', 'pop', node);
    step('visit', 'visit', node);
    for (const next of neighbors.get(node)) {
      step('neighbor', 'read', node, next);
      if (Object.hasOwn(labels, next)) continue;
      labels[next] = String(Number(labels[node]) + 1);
      queue.push(next);
      step('enqueue', 'push', node, next);
    }
  }
});
