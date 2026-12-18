import { isId } from '../shared/ids.js';
import { plain } from '../shared/protocol.js';
import { cells, defineTracer, select } from './frames.js';

const tree = {
  root: 'n8',
  nodes: [
    { id: 'n8', value: 8, left: 'n3', right: 'n10' },
    { id: 'n3', value: 3, left: 'n1', right: 'n6' },
    { id: 'n10', value: 10, right: 'n14' },
    { id: 'n1', value: 1 }, { id: 'n6', value: 6 }, { id: 'n14', value: 14 }
  ]
};

function validTree(tree) {
  if (!plain(tree) || Object.keys(tree).some(k => k !== 'root' && k !== 'nodes') ||
      !isId(tree.root) || !Array.isArray(tree.nodes) || !tree.nodes.length || tree.nodes.length > 15) return false;
  const nodes = new Map();
  for (const node of tree.nodes) {
    if (!plain(node) || Object.keys(node).some(k => !['id', 'value', 'left', 'right'].includes(k)) ||
        !isId(node.id) || nodes.has(node.id)) return false;
    const v = node.value;
    if (typeof v !== 'string' && (!Number.isInteger(v) || Math.abs(v) > 999)) return false;
    nodes.set(node.id, node);
  }
  const pending = [tree.root];
  while (pending.length) {
    const id = pending.pop();
    const node = nodes.get(id);
    if (!node) return false; // Missing, repeated or cyclic child.
    nodes.delete(id);
    for (const key of ['left', 'right']) {
      if (Object.hasOwn(node, key)) pending.push(node[key]);
    }
  }
  return nodes.size === 0;
}

export const tracer = defineTracer({
  id: 'tree-traversal',
  inputs: [
    { id: 'tree', type: 'tree', value: tree },
    select('order', ['inorder', 'preorder', 'postorder', 'level'])
  ],
  checks: { tree: validTree },
  hint: 'tree-traversal | tree: binary tree of 1–15 nodes with distinct ids and string or integer [-999,999] values, ' +
    JSON.stringify(tree) + ' | order: inorder (default), preorder, postorder or level',
  structures: { tree: 'tree', calls: 'callstack', queue: 'queue', output: 'array' },
  counters: ['visits'],
  lines: {
    visit: 'visit(node): append value before, between or after the two recursive calls',
    'go-left': '  if left then traverse(left)',
    'go-right': '  if right then traverse(right)',
    return: '  return',
    enqueue: 'level: enqueue root, then enqueue each visited node’s children left to right',
    dequeue: '  while queue is not empty, visit(dequeue())',
    done: 'return output'
  }
}, ({ tree, order }, emit, count) => {
  const { root, nodes } = tree;
  const byId = new Map(nodes.map(node => [node.id, node]));
  const visited = new Set();
  const output = [];
  const calls = [];
  const queue = [];

  function step(anchor, event, node, child) {
    const hl = Object.create(null);
    for (const id of visited) hl[id] = 'visited';
    for (const id of queue) hl[id] = 'frontier';
    const vars = { order };
    const ptr = {};
    if (node !== undefined) {
      vars.node = node;
      ptr.node = node;
      hl[node] = 'active';
    }
    if (child !== undefined) {
      vars.child = child;
      hl[child] = 'frontier';
    }
    emit(anchor, event, vars, {
      tree: { nodes, root, ptr, hl },
      calls: { frames: calls },
      queue: { items: queue, hl: event === 'push' ? { [queue.length - 1]: 'frontier' } : {} },
      output: cells(output, {}, event === 'visit' ? { [output.length - 1]: 'write' } : {})
    });
  }

  function visit(id) {
    visited.add(id);
    output.push(byId.get(id).value);
    count.visits++;
    step('visit', 'visit', id);
  }
  function traverse(id) {
    const { left, right } = byId.get(id);
    calls.push({ fn: 'traverse', vars: { node: id } });
    if (order === 'preorder') visit(id);
    if (left) {
      step('go-left', 'call', id, left);
      traverse(left);
    }
    if (order === 'inorder') visit(id);
    if (right) {
      step('go-right', 'call', id, right);
      traverse(right);
    }
    if (order === 'postorder') visit(id);
    step('return', 'return', id);
    calls.pop();
  }

  if (order === 'level') {
    queue.push(root);
    step('enqueue', 'push', root);
    while (queue.length) {
      const id = queue.shift();
      step('dequeue', 'pop', id);
      visit(id);
      const { left, right } = byId.get(id);
      for (const child of [left, right]) {
        if (!child) continue;
        queue.push(child);
        step('enqueue', 'push', child);
      }
    }
  } else traverse(root);
  step('done', 'done');
  return output;
});
