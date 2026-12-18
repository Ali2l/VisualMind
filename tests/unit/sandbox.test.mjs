import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as caps from '../../engine/src/shared/caps.js';
import { checkDisplayList, checkFrames, checkTree } from '../../engine/src/shared/protocol.js';
import { createRecorder, diamond, measureText } from '../../engine/src/sandbox/recorder.js';
import { runTracer } from '../../engine/src/sandbox/tracer.js';
import { h, svg } from '../../engine/src/sandbox/tree.js';

const list = [
  ['fill', '#123'], ['stroke', 'orange', null], ['alpha', 0.5], ['dash', 2, 3],
  ['font', 20, { bold: true, mono: false }], ['save'], ['translate', -1, 3],
  ['rotate', Math.PI], ['scale', 2, 2], ['restore'],
  ['line', 1, 2, 3, 4], ['arrow', 0, 1, 2, 3], ['rect', 1, 2, 3, 4, null],
  ['circle', 2, 3, 4], ['ellipse', 1, 2, 3, 4], ['arc', 1, 2, 3, 0, 1],
  ['poly', [[0, 0], [10, 10]], null], ['text', 'مرحبا', 4, 5, { align: 'center' }]
];

test('display list accepts all G operations and enforces argument types, counts and limits', () => {
  assert.equal(checkDisplayList(list).ok, true);
  const poly = n => ['poly', Array(n).fill([0, 1]), true];
  for (const bad of [
    [['image', 0, 0]], [['rotate', Infinity]], [['rect', 0, 1, 2, 3]],
    [['text', 'a'.repeat(caps.MAX_DRAW_TEXT + 1), 1, 1, null]],
    Array(caps.MAX_COMMANDS + 1).fill(['restore']),
    [['font', 12, { style: 'bold' }]], [['fill', 'currentColor']], [['stroke', '#123456', 0]],
    Array(caps.MAX_SAVE_DEPTH + 1).fill(['save']), [poly(caps.MAX_POLY_POINTS + 1)],
    Array(11).fill(poly(caps.MAX_POLY_POINTS))
  ]) assert.equal(checkDisplayList(bad).ok, false);
});

test('tree accepts plain HTML and SVG, refuses unsafe attributes and out-of-bounds trees', () => {
  const allowed = h('div', { style: { padding: '4px' } },
    h('button', { key: 'key', data: { x: 1 }, on: { click: 'choose' } }, 'pick', 1, null),
    svg('svg', { viewBox: '0 0 10 10' }, svg('circle', { r: 2, fill: '#123' })));
  assert.equal(checkTree(allowed).ok, true);
  let deep = h('div');
  for (let i = 0; i < caps.MAX_TREE_DEPTH; i++) deep = h('div', null, deep);
  for (const bad of [
    h('script'), h('div', { unknown: true }), h('button', { onclick: 'pick' }),
    h('p', { style: { background: 'URL(x)' } }), h('div', { title: 'javascript:bad' }),
    h('button', { on: { click: 'bad handler' } }),
    h('div', null, ...Array(caps.MAX_TREE_ELEMENTS).fill(h('span'))), deep,
    h('span', null, 'a'.repeat(caps.MAX_TREE_TEXT + 1))
  ]) assert.equal(checkTree(bad).ok, false);
});

test('frame validation limits counts, rejects overflow, unsafe JSON and invalid shapes', () => {
  const checkFrame = frame => frame.line === 1;
  const frames = Array(caps.MAX_FRAMES).fill({ line: 1 });
  assert.equal(checkFrames(frames, { checkFrame }).ok, true);
  assert.equal(checkFrames(frames, { checkFrame, overflow: true }).ok, false);
  assert.equal(checkFrames(frames.concat({ line: 1 }), { checkFrame }).ok, false);
  assert.equal(checkFrames([{ line: 2 }], { checkFrame }).ok, false);
  for (const vars of [{ x: undefined }, { x: NaN }, new Map(), JSON.parse('{"__proto__":1}')]) {
    assert.equal(checkFrames([{ line: 1, vars }], { checkFrame }).ok, false);
  }
});

test('recorder snapshots every operation, expands kit shapes and approximates text width', () => {
  const { g, list: recorded } = createRecorder();
  for (const [name, ...args] of list) {
    if (args.at(-1) === null) args.pop();
    g[name](...args);
  }
  assert.deepEqual(recorded, list);
  diamond(g, 5, 6, 2);
  assert.deepEqual(recorded.at(-1), ['poly', [[5, 4], [7, 6], [5, 8], [3, 6]], true]);
  assert.deepEqual(measureText('abc', 10), { width: 18 });
});

test('tracer clones frames at record time and stops at the frame limit', () => {
  const result = runTracer({
    run(inputs, t) {
      const frame = { vars: { x: 0 } };
      for (let i = 0; i <= caps.MAX_FRAMES; i++) {
        frame.vars.x = i;
        t.frame(frame);
      }
    }
  }, {});
  assert.equal(result.frames.length, caps.MAX_FRAMES);
  assert.equal(result.overflow, true);
  assert.equal(result.frames[0].vars.x, 0);
  assert.equal(result.frames.at(-1).vars.x, caps.MAX_FRAMES - 1);
});
