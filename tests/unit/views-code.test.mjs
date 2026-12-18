import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { schema as algorithm } from '../../engine/src/views/algorithm/schema.js';
import { schema as simulation } from '../../engine/src/views/simulation/schema.js';
import { schema as chart } from '../../engine/src/views/chart/schema.js';
import { schema as custom } from '../../engine/src/views/custom/schema.js';
import { algorithmModel, frameAt } from '../../engine/src/views/algorithm/model.js';
import { chartScale, chartModel } from '../../engine/src/views/chart/model.js';
import { advance, samples } from '../../engine/src/views/simulation/model.js';
import { createModel } from '../../engine/src/sandbox/model.js';

const schemas = { algorithm, simulation, chart, custom };

function findings(type, fields) {
  const doc = normalize({ vx: 1, meta: { title: 'Sample' },
    views: [{ type, id: 'example', title: 'Example', ...fields }] }, schemas);
  return validate(doc, schemas).filter(f => f.severity === 'error').map(f => f.code);
}

test('execution source, frame, input, plot and chart schema findings use the format codes', () => {
  const algo = 'binary-search', model = { file: 'model.js' };
  const structures = [{ id: 'a', type: 'array' }];
  const frames = [{ s: { a: { values: [1] } } }];
  const params = [{ type: 'number', id: 'n', label: 'Size', value: 2, min: 1, max: 5 }];
  for (const [type, fields, code] of [
    ['algorithm', { algo, frames, structures }, 'E070'],
    ['algorithm', { algo, values: { array: [3, 1] } }, 'E070'],
    ['algorithm', { algo, code: { code: 'find()' } }, 'E072'],
    ['algorithm', { algo, lineMap: { unknown: 1 } }, 'E072'],
    ['algorithm', { structures, frames: [{ s: { a: { hl: { 1: 'read' } } } }] }, 'E071'],
    ['algorithm', { structures, frames, basis: 'recorded' }, 'E059'],
    ['simulation', { model, params, presets: [{ label: 'Large', values: { n: 9 } }] }, 'E046'],
    ['simulation', { model, plots: [{ id: 'p', label: 'Error', y: 'missing' }] }, 'E034'],
    ['simulation', { model, dt: 0 }, 'E005'],
    ['chart', { kind: 'function', series: [{ name: 'f', fn: 'x' }] }, 'E076'],
    ['chart', { kind: 'heatmap', matrix: { rows: ['r'], cols: ['c'], values: [[]] } }, 'E076'],
    ['chart', { kind: 'line', x: { domain: [0, 3] }, series: [{ name: 'f', fn: 'x + q' }] }, 'E044'],
    ['chart', { kind: 'bar', y: { scale: 'log' }, series: [{ name: 'f', points: [[1, 0]] }] }, 'E076'],
    ['custom', { code: { file: 'view.js' }, height: -1 }, 'E005'],
    ['custom', { code: { file: 'view.js' }, inputs: [...params, ...params] }, 'E010']
  ]) {
    const codes = findings(type, fields);
    assert.ok(codes.includes(code), type + ' expected ' + code + ' in ' + codes);
  }
  assert.deepEqual(findings('algorithm', { structures, frames }), []);
  assert.deepEqual(findings('simulation', { model, params }), []);
  assert.deepEqual(findings('chart', { kind: 'scatter', series: [{ name: 'a', points: [[1, 2]] }] }), []);
  assert.deepEqual(findings('custom', { code: { file: 'chart.js' }, inputs: params }), []);
});

test('binary search re-traces changed inputs and restores marks, variables, code and counters on seek', () => {
  const view = { algo: 'binary-search' };
  const input = { array: [1, 3, 5], target: 5 };
  const trace = algorithmModel(view, input);
  const frames = trace.frames.map((_, i) => frameAt(trace, i));
  const first = frames.find(f => f.event === 'compare');
  assert.deepEqual(first.lines, [4]);
  assert.equal(first.structures[0].items[1].mark, 'compare');
  assert.deepEqual(first.structures[0].items[1].pointers, ['mid']);
  assert.equal(first.counters.comparisons, 1);
  assert.equal(frames.at(-1).counters.comparisons, 2);
  assert.deepEqual(frames.at(-1).structures[0].items.map(c => c.mark), ['dim', 'dim', 'found']);
  assert.ok(frames.some(f => f.variables.some(v => v.key === 'lo' && v.changed && v.before === 0)));
  for (const f of frames.reverse()) assert.deepEqual(frameAt(trace, f.index), f);
  const second = algorithmModel(view, { ...input, target: 3 });
  assert.equal(second.result, 1);
  assert.ok(second.frames.length < trace.frames.length);
  assert.equal(frameAt(second, 0).counters.comparisons, 0);
  assert.equal(trace.result, 2);
});

test('author and precomputed frames retain content and counters, clear ephemeral marks and reject bad patches', () => {
  const structures = [{ id: 'a', type: 'array' }];
  const frames = [
    { s: { a: { values: [4, 7], ptr: { i: 0 }, hl: { 0: 'read' } } }, counters: { reads: 1 } },
    { vars: { i: 2 }, calc: [{ expr: 'i + 1' }] },
    { s: { a: { ptr: { i: 1 }, hl: { 1: 'found' } } } }
  ];
  const trace = algorithmModel({ structures, frames });
  const reply = algorithmModel({ tracer: { file: 'run.js' } }, {}, { frames });
  assert.deepEqual(frameAt(reply, 1), frameAt(trace, 1));
  assert.equal(frameAt(trace, 2).structures[0].items[1].mark, 'found');
  const middle = frameAt(trace, 1);
  assert.equal(middle.counters.reads, 1);
  assert.equal(middle.calc[0].value, 3);
  assert.equal(middle.structures[0].items[0].mark, undefined);
  assert.deepEqual(middle.structures[0].items[0].pointers, ['i']);
  assert.equal(algorithmModel({}, {}, { frames: frames.slice(2) }).error.code, 'E071');
});

test('linear, category and log ticks use Latin digits, keep zero for bars and leave gaps in sampled lines', () => {
  const scale = chartScale([2, 8], {}, true);
  assert.deepEqual(scale.ticks.map(t => t.label), ['0', '2', '4', '6', '8']);
  assert.equal(scale.at(6), 0.75);
  assert.ok(Math.abs(chartScale([2, 2]).at(2) - 0.5) < 1e-12);
  const log = chartScale([1, 10000], { scale: 'log' });
  assert.deepEqual(log.ticks.map(t => t.label), ['1', '10', '100', '1000', '10000']);
  assert.equal(log.at(100), 0.5);
  assert.equal(log.at(0), undefined);
  assert.deepEqual(chartScale(['B', 'A', 'B']).ticks.map(t => t.at), [0.25, 0.75]);
  const view = { kind: 'function', x: { domain: [0, 199] }, series: [{ name: 'f', fn: 'a / x' }] };
  const line = chartModel(view, { a: 2 });
  assert.equal(line.all.length, 200);
  assert.equal(line.all[0].y, null);
  assert.equal(line.points.length, 199);
  assert.equal(line.points.at(-1).x, 199);
  assert.equal(chartModel(view, { a: 4 }).all[1].y, 2 * line.all[1].y);
});

test('a seeded Worker model advances identically across tick batches, bounds lag and resets sample history', () => {
  const dt = 1 / 128;
  function run(count, delta) {
    const instance = createModel({
      init: p => ({ seed: p.seed, x: 0 }),
      step(s, p, dt) {
        s.seed = (s.seed * 1664525 + 1013904223) >>> 0;
        s.x += dt * (s.seed / 4294967296);
      },
      draw(g, s) { g.circle(s.x, 0, 1); },
      readouts: s => ({ position: s.x })
    }, { seed: 42 }, {});
    let acc = 0, frame;
    for (let i = 0; i < count; i++) {
      const batch = advance(acc, delta, 1, dt, false);
      acc = batch.acc;
      frame = instance.tick(batch.steps, dt);
    }
    return frame;
  }
  const result = run(128, dt * 1000);
  assert.equal(result.time, 1);
  assert.deepEqual(run(16, dt * 8000), result);
  assert.deepEqual(advance(0, 500, 4, dt, false), { steps: 8, acc: 0, slow: true });
  assert.deepEqual(advance(0, 125, 1, dt, true), { steps: 0, acc: 8 * dt, slow: true });
  const history = samples([], result, 10);
  assert.deepEqual(samples(history, result, 10), history);
  assert.equal(samples(history, run(1, dt * 1000), 10).length, 1);
});
