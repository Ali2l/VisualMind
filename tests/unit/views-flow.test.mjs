import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { resolve } from '../../engine/src/shared/flow.js';
import { pickText } from '../../engine/src/shared/text.js';
import { createActions, initialState } from '../../engine/src/core/actions.js';
import { cursorHandle } from '../../engine/src/core/cursors.js';
import { createStore } from '../../engine/src/core/store.js';
import { schema as sequence } from '../../engine/src/views/sequence/schema.js';
import { schema as timeline } from '../../engine/src/views/timeline/schema.js';
import { schema as data } from '../../engine/src/views/data/schema.js';
import { beatPlayer, sequenceModel, sequencePosition, travelMs } from '../../engine/src/views/sequence/model.js';
import { timelineModel, timelinePosition } from '../../engine/src/views/timeline/model.js';
import { timelineLayout, nearestMoment } from '../../engine/src/views/timeline/layout.js';
import { dataModel, dataPosition } from '../../engine/src/views/data/model.js';

const schemas = { sequence, timeline, data };
const fixture = JSON.parse(readFileSync(new URL('../fixtures/views-flow.doc.json', import.meta.url)));
const doc = normalize(fixture, schemas);
const flow = doc.flows.orders;
const resolution = resolve(flow, 'checkout', {});
const [messages, timing, pipeline, payloads] = doc.views;

test('view schema findings cover frame bounds, endpoints, span dependencies, stage values and lineage', () => {
  assert.deepEqual(validate(doc, schemas).filter(x => x.severity === 'error'), []);
  for (const [code, edit] of [
    ['E040', ([v]) => v.participants = ['api', 'client']],
    ['E043', ([v]) => v.scenario = 'missing'],
    ['E075', ([v]) => v.frames[0].from = 'missing'],
    ['E006', ([v]) => v.participants = Array.from({ length: 25 }, (_, i) => 'p' + i)],
    ['E005', ([, v]) => v.spans[0].end = -1],
    ['E010', ([, v]) => v.spans[0].id = 'client'],
    ['E034', ([, v]) => v.spans[1].after = ['commit']],
    ['E034', ([, v]) => v.spans[1].lane = 'absent'],
    ['E067', ([, v]) => v.measured = true],
    ['E076', ([, v]) => delete v.spans],
    ['E076', ([,, v]) => v.flow = 'orders'],
    ['E034', ([,, v]) => v.lineage[0].from = 'missing'],
    ['E073', ([,, v]) => v.lineage[0].to = 'parsed:unknown'],
    ['E073', ([,, v]) => v.stages[1].marks = { absent: 'modified' }],
    ['E074', ([,, v]) => v.stages[0].format = 'vector']
  ]) {
    const source = structuredClone(fixture);
    edit(source.views);
    const findings = validate(normalize(source, schemas), schemas);
    assert.ok(findings.some(f => f.code === code), code + ' ' + edit);
  }
});

test('sequence preserves lane order, local work, parallel bands, frame visibility and outside endpoints', () => {
  const model = sequenceModel(messages, flow, resolution, doc.entities);
  assert.deepEqual(model.lanes.map(l => l.id), ['client', 'api', 'db']);
  assert.equal(model.rows[1].local, true);
  assert.equal(model.rows[2].open, true);
  assert.equal(model.rows[4].dashed, true);
  const current = sequencePosition(model, 1);
  assert.deepEqual(current.rows.map(row => row.state), ['visited', 'active', 'active', 'upcoming', 'upcoming']);
  assert.deepEqual(current.current, [1, 2]);
  assert.deepEqual(current.frames.map(f => [f.first, f.last]), [[1, 2]]);
  assert.equal(sequencePosition(model, 0, true).frames.length, 0);
  const subset = sequenceModel({ participants: [{ id: 'api', name: 'Service' }, 'client'] }, flow, resolution);
  assert.deepEqual(subset.rows[2].missing, ['db']);
  assert.equal(subset.rows[2].end, 2);
  assert.equal(sequencePosition(subset, -1).rows.length, 0);
  assert.equal(sequencePosition(subset, 1).rows.length, 3);
  assert.equal(travelMs([{ dur: 2 }, { dur: 8, async: true }]), 1800);
});

test('parallel sequence rows and payload cards seek the shared beat from another position', () => {
  const store = createStore(initialState(doc));
  const cursor = cursorHandle(store, 'orders');
  const host = { actions: createActions(store, () => {}), tx: value => pickText(value, 'ar') };
  const model = sequenceModel(messages, flow, cursor.resolution, doc.entities);
  const player = beatPlayer(cursor, host, cursor.resolution.steps, model.beats);
  for (const row of model.rows.filter(row => row.parallel)) {
    player.seek(3);
    assert.equal(cursor.pos, 3);
    player.seek(row.beat);
    assert.equal(cursor.pos, 1);
    assert.deepEqual(sequencePosition(model, cursor.pos).current, [1, 2]);
  }
  host.actions.go(payloads.id);
  const data = dataModel(payloads, cursor.resolution);
  for (const card of data.stages) {
    player.seek(card.beat - 1);
    assert.equal(cursor.pos, card.beat - 1);
    player.seek(card.beat);
    assert.ok(dataPosition(data, cursor.pos).active.includes(card));
  }
});

test('timeline groups starts, stacks overlaps, keeps dependencies and handles dated events in written order', () => {
  const model = timelineModel(timing, doc.entities);
  const layout = timelineLayout(model, 390);
  assert.deepEqual(model.moments, [0, 1, 5]);
  assert.deepEqual(model.beats, [[0], [1, 2], [3]]);
  assert.notEqual(layout.boxes[1].row, layout.boxes[2].row);
  assert.deepEqual(model.dependencies, [{ from: 1, to: 3 }]);
  assert.deepEqual(timelinePosition(model, 1).states, ['active', 'active', 'active', 'upcoming']);
  assert.equal(nearestMoment(layout.positions, layout.positions[2] - 2), 2);
  const events = timelineModel({ events: [{ at: 'May', title: 'A' }, { at: 'April', title: 'B' }] });
  assert.deepEqual(events.moments, ['May', 'April']);
  assert.deepEqual(timelinePosition(events, 1).states, ['visited', 'active']);
});

test('data uses per-step pairs, explicit overrides, channel filtering and against bases', () => {
  const model = dataModel(payloads, resolution);
  assert.deepEqual(model.positions, [0, 1, 3]);
  assert.deepEqual(dataPosition(model, 1).active.map(s => s.id), ['convert', 'save']);
  assert.equal(dataPosition(model, 1).next, 3);
  assert.deepEqual({ ...model.byId.get('convert').marks }, {
    qty: 'transformed', price: 'modified', old: 'removed', token: 'rejected', ok: 'added'
  });
  assert.equal(model.byId.get('result').before, model.stages[0].value);
  const changed = structuredClone(flow);
  const steps = changed.scenarios[0].steps;
  steps[1].against = 'none';
  steps[1].marks = { ok: 'added' };
  steps[2].channel = 'other';
  steps[4].against = 'first';
  const filtered = dataModel(payloads, resolve(changed, 'checkout', {}));
  assert.equal(filtered.stages.length, 3);
  assert.deepEqual({ ...filtered.stages[1].marks }, { ok: 'added' });
  assert.equal(filtered.stages[2].before, filtered.stages[0].value);
  const explicit = dataModel(pipeline);
  assert.equal(explicit.stages[1].marks.qty, 'transformed');
  assert.equal(explicit.lineage[0].to.path, 'qty');
});

test('seeking back to a position produces identical marks in every view', () => {
  for (const [model, position] of [
    [sequenceModel(messages, flow, resolution), sequencePosition],
    [timelineModel(timing), timelinePosition],
    [dataModel(pipeline), dataPosition],
    [dataModel(payloads, resolution), dataPosition]
  ]) {
    position(model, 0);
    const forward = structuredClone(position(model, 1));
    position(model, 2);
    assert.deepEqual(structuredClone(position(model, 1)), forward);
  }
});

test('2,000 resolved steps keep the visible sequence window bounded and data positions seekable', () => {
  // Authored scenarios stop at 500. Stress the two consumers of a longer resolution directly.
  const steps = Array.from({ length: 2000 }, (_, i) => ({ id: 's' + i, label: 'Change', at: 'api', out: { n: i } }));
  const long = { steps, beats: steps.map((_, i) => [i]), beatOf: steps.map((_, i) => i) };
  const start = performance.now();
  const seq = sequenceModel({ participants: ['api'], reveal: 'all' }, flow, long);
  const stages = dataModel({}, long);
  assert.equal(sequencePosition(seq, 1000).rows.length, 81);
  assert.equal(dataPosition(stages, 1999).active[0].before.n, 1998);
  assert.equal(dataPosition(stages, 1000).active[0].marks.n, 'modified');
  assert.ok(performance.now() - start < 1000);
});
