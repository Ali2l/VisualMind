import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_FRAMES } from '../../engine/src/shared/caps.js';
import { checkFrames } from '../../engine/src/shared/protocol.js';
import { TRACERS } from '../../engine/src/tracers/index.js';
import { createFrameValidator, defineTracer } from '../../engine/src/tracers/frames.js';
import { caption } from '../../engine/src/tracers/strings.js';

const graph = { nodes: ['A', 'B', 'C', 'D'], edges: [['A', 'B'], ['A', 'C'], ['B', 'D']] };
const tree = { root: 'b', nodes: [
  { id: 'b', value: 2, left: 'a', right: 'c' }, { id: 'a', value: 1 }, { id: 'c', value: 3 }
] };
const cases = [
  ['linear-search', { array: [3, 1], target: 1 }, 'loop', 1, { comparisons: 2 }],
  ['binary-search', { array: [1, 3], target: 3 }, 'init', 1, { comparisons: 2 }],
  ['bubble-sort', { array: [2, 1] }, 'outer', [1, 2], { comparisons: 1, swaps: 1 }],
  ['insertion-sort', { array: [2, 1] }, 'outer', [1, 2], { comparisons: 1, writes: 2 }],
  ['merge-sort', { array: [2, 1] }, 'split', [1, 2], { comparisons: 1, writes: 2 }],
  ['quick-sort', { array: [2, 1] }, 'partition', [1, 2], { comparisons: 1, swaps: 1 }],
  ['bfs', { graph }, 'init', ['A', 'B', 'C', 'D'], { visits: 4, edgeChecks: 6 }],
  ['dfs', { graph }, 'init', ['A', 'B', 'D', 'C'], { visits: 4, edgeChecks: 6 }],
  ['tree-traversal', { tree }, 'go-left', [1, 2, 3], { visits: 3 }],
  ['stack-queue', { ops: ['push 4', 'push 1', 'pop', 'enqueue 2', 'enqueue 5', 'dequeue'] },
    'push', { stack: [4], queue: [5] }, { pushes: 4, pops: 2 }],
  ['fibonacci', { n: 3 }, 'recurse', 2, { calls: 5, additions: 2 }]
];

function trace(id, inputs) {
  const trace = TRACERS[id].trace(inputs);
  assert.equal(trace.ok, true, id + ' ' + JSON.stringify(trace.finding));
  return trace;
}

function invalid(id, ...cases) {
  for (const values of cases) {
    const output = TRACERS[id].trace(values);
    assert.equal(output.ok, false, id + ' ' + JSON.stringify(values));
    assert.equal(output.finding.code, 'E070');
    assert.ok(output.finding.hint.includes(id));
    assert.deepEqual(output.frames, []);
  }
}

test('each built-in starts with the given data and ends with its answer and hand-counted totals', () => {
  for (const [id, inputs, firstAnchor, result, counters] of cases) {
    const { frames, result: actual } = trace(id, inputs);
    const first = frames[0];
    const last = frames.at(-1);
    assert.deepEqual(actual, result, id);
    assert.equal(TRACERS[id].anchors[first.line - 1], firstAnchor, id);
    assert.equal(last.event, id.endsWith('search') ? 'found' : 'done', id);
    assert.deepEqual(last.counters, counters, id);
    if (inputs.array) {
      assert.deepEqual(first.s.array.values, inputs.array);
      if (id.endsWith('search')) {
        assert.equal(last.s.array.hl[result], 'found');
        assert.equal(last.s.array.values[result], inputs.target);
      } else {
        assert.deepEqual(last.s.array.values, result);
        assert.deepEqual(last.s.array.sorted, [0, 1]);
      }
    } else if (inputs.graph) {
      assert.deepEqual(first.s[id === 'bfs' ? 'queue' : 'stack'].items, ['A']);
      assert.deepEqual(last.s.order.values, result);
    } else if (inputs.tree) {
      assert.equal(first.s.tree.ptr.node, tree.root);
      assert.deepEqual(last.s.output.values, result);
    } else if (inputs.ops) {
      assert.deepEqual(first.s.stack.items, [4]);
      assert.deepEqual([last.s.stack.items, last.s.queue.items], [result.stack, result.queue]);
    } else {
      assert.deepEqual(first.s.values.values, [null, null, null, null]);
      assert.equal(last.s.values.values[inputs.n], result);
    }
    if (last.s.calls) assert.deepEqual(last.s.calls.frames, []);
  }
});

test('every built-in produces repeatable, complete frames accepted by the Worker validator', () => {
  assert.deepEqual(Object.keys(TRACERS).sort(), cases.map(([id]) => id).sort());
  for (const tracer of Object.values(TRACERS)) {
    const { frames } = trace(tracer.id, {});
    assert.deepEqual(tracer.run(tracer.defaults), frames, tracer.id);
    const lines = tracer.pseudocode.split('\n');
    const checkFrame = createFrameValidator(tracer.structures, lines.length);
    assert.equal(checkFrames(frames, { checkFrame }).ok, true, tracer.id);
    for (const frame of frames) {
      assert.ok(lines[frame.line - 1] && frame.event && frame.vars);
      assert.ok(frame.text.ar && frame.text.en);
      assert.doesNotMatch(frame.text.ar + frame.text.en, /undefined|\{\w+\}/);
      assert.deepEqual(caption(tracer.explain(frame)), frame.text);
      assert.deepEqual(Object.keys(frame.s), tracer.structures.map(s => s.id));
      assert.deepEqual(Object.keys(frame.counters), tracer.counters);
    }
  }
});

test('searches handle one item, duplicates and misses, and reject invalid lists and targets', () => {
  for (const id of ['linear-search', 'binary-search']) {
    assert.equal(trace(id, { array: [-999], target: -999 }).result, 0);
    assert.equal(trace(id, { array: [2, 2], target: 2 }).result, 0);
    const miss = trace(id, { array: [1], target: 2 });
    assert.equal(miss.result, -1);
    assert.equal(miss.frames.at(-1).event, 'not-found');
    invalid(id, { array: [] }, { array: [1.1] }, { target: '2' }, { target: -1000 }, { array: Array(25).fill(1) });
  }
  invalid('binary-search', { array: [2, 1] });
});

test('sorts preserve repeated values, handle negatives and enforce size and integer bounds', () => {
  for (const id of ['bubble-sort', 'insertion-sort', 'merge-sort', 'quick-sort']) {
    const array = [2, -1, 3, -1, 2];
    assert.deepEqual(trace(id, { array }).result, [-1, -1, 2, 2, 3]);
    assert.deepEqual(array, [2, -1, 3, -1, 2]);
    invalid(id, { array: [] }, { array: [1] }, { array: [1, '2'] }, { array: [1, 1000] }, { array: Array(17).fill(2) });
  }
  for (const pivot of ['first', 'middle', 'last']) {
    assert.deepEqual(trace('quick-sort', { array: [5, 5, 1, 3], pivot }).result, [1, 3, 5, 5]);
  }
  invalid('quick-sort', { pivot: 'random' });
});

test('graph traversals respect start, direction, cycles and parallel edges and require valid endpoints and ids', () => {
  for (const id of ['bfs', 'dfs']) {
    assert.deepEqual(trace(id, { graph: { nodes: ['X'], edges: [] } }).result, ['X']);
    const cycle = { nodes: ['X', 'Y', 'Z'], directed: true, edges: [['X', 'Y'], ['Y', 'X'], ['Y', 'X'], ['Z', 'Y']] };
    const { result, frames } = trace(id, { graph: cycle, start: 'Y' });
    assert.deepEqual(result, ['Y', 'X']);
    assert.deepEqual(frames.at(-1).counters, { visits: 2, edgeChecks: 3 });
    if (id === 'bfs') assert.equal(frames.at(-1).s.graph.labels.X, '1');
    invalid(id, { graph: { nodes: [], edges: [] } }, { graph: { nodes: ['A', 'A'], edges: [] } },
      { graph: { nodes: ['A'], edges: [['A', 'B']] } }, { graph, start: 'unknown' },
      { graph: { nodes: Array.from({ length: 17 }, (_, i) => 'n' + i), edges: [] } },
      { graph: { nodes: ['A'], edges: Array(41).fill(['A', 'A']) } });
  }
});

test('tree orders, one node, repeated values, invalid links and size limits', () => {
  const id = 'tree-traversal';
  assert.deepEqual(trace(id, { tree: { root: 'a', nodes: [{ id: 'a', value: 'x' }] } }).result, ['x']);
  assert.deepEqual(trace(id, { tree, order: 'preorder' }).result, [2, 1, 3]);
  assert.deepEqual(trace(id, { tree, order: 'postorder' }).result, [1, 3, 2]);
  assert.deepEqual(trace(id, { order: 'level' }).result, [8, 3, 10, 1, 6, 14]);
  const nodes = Array.from({ length: 16 }, (_, i) =>
    i ? { id: 'n' + i, value: 1, left: 'n' + (i - 1) } : { id: 'n0', value: 1 });
  assert.deepEqual(trace(id, { tree: { root: 'n1', nodes: nodes.slice(0, 2) } }).result, [1, 1]);
  invalid(id, { tree: { root: 'x', nodes: [] } }, { tree: { root: 'n15', nodes } },
    { tree: { root: 'a', nodes: [{ id: 'a', value: 1, left: 'a' }] } },
    { tree: { root: 'a', nodes: [tree.nodes[1], tree.nodes[1]] } }, { order: 'reverse' });
});

test('stack and queue handle repeated items and underflow and reject invalid operations', () => {
  const id = 'stack-queue';
  assert.deepEqual(trace(id, { ops: ['push -1'] }).result.stack, [-1]);
  const { frames, result } = trace(id, { ops: ['dequeue', 'push 4', 'push 4'] });
  assert.equal(frames[0].event, 'info');
  assert.deepEqual(frames.at(-1).counters, { pushes: 2, pops: 0 });
  assert.deepEqual(result.stack, [4, 4]);
  invalid(id, { ops: [] }, { ops: ['push 1000'] }, { ops: ['pop 4'] }, { ops: Array(21).fill('push 1') });
});

test('Fibonacci covers zero, one, repeated subproblems and the three methods', () => {
  const id = 'fibonacci';
  for (const method of ['recursive', 'memo', 'iterative']) {
    assert.equal(trace(id, { n: 0, method }).result, 0);
    assert.equal(trace(id, { n: 1, method }).result, 1);
    const { frames, result } = trace(id, { n: 6, method });
    assert.equal(result, 8);
    if (method === 'memo') assert.ok(frames.some(f => f.s.memo.hl['2'] === 'read'));
    if (method === 'iterative') assert.deepEqual(frames.at(-1).counters, { calls: 0, additions: 5 });
  }
  invalid(id, { n: [] }, { n: null }, { n: -1 }, { n: 1.5 }, { n: 13 }, { method: 'fast' });
});

test('the first frame over budget stops execution and preserves exactly the recorded prefix', () => {
  // Legal built-in inputs finish below the cap. Exercise the same recorder past it.
  const tracer = defineTracer({
    id: 'linear-search', inputs: [], lines: { loop: 'loop' }, counters: [], structures: { array: 'array' }
  }, (_, emit) => {
    for (let i = 0; i <= MAX_FRAMES; i++) emit('loop', 'read', { i }, { array: { values: [i] } });
    assert.fail('recording continued past the budget');
  });
  const output = tracer.trace();
  assert.equal(output.ok, false);
  assert.equal(output.truncated, true);
  assert.equal(output.overflow, true);
  assert.equal(output.finding.code, 'E006');
  assert.equal(output.finding.message, 'error.budget');
  assert.equal(output.frames.length, MAX_FRAMES);
  assert.deepEqual(output.frames[0].s.array.values, [0]);
  assert.deepEqual(output.frames.at(-1).s.array.values, [MAX_FRAMES - 1]);
});
