import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  expandScenario, resolve, beatsOf, select, rulesOf, startCursor, pickScenario, landing, positionOfStep
} from '../../engine/src/shared/flow.js';
import { effectiveBasis, defaultStatus, evidenceLabel } from '../../engine/src/shared/evidence.js';

const local = (label, fields = {}) => ({ at: 'api', label, ...fields });
const send = (label, fields = {}) => ({ from: 'api', to: 'db', label, ...fields });
const input = (id, value) => ({ id, type: 'number', value, label: id });
const ids = result => result.steps.map(s => s.id);

test('expansion keeps written ids through nested inclusive slices and inherits only parent init', () => {
  const flow = { scenarios: [
    { id: 'root', init: { set: { a: 1, b: 2 }, badge: { api: 'old', db: 'up' } },
      steps: [local('A'), local('B', { id: 'named' }), local('C')] },
    { id: 'child', extends: 'root', upto: 'named',
      init: { set: { b: 3 }, badge: { api: 'new' } }, steps: [local('D')] },
    { id: 'all', extends: 'child', steps: [local('E')] },
    { id: 'slice', steps: [local('F'), { use: 'all', from: 'named', upto: 'child.1' }, local('G')] }
  ] };
  assert.deepEqual(ids(expandScenario(flow, 'root')), ['root.1', 'named', 'root.3']);
  const all = expandScenario(flow, 'all');
  assert.deepEqual(all.errors, []);
  assert.deepEqual(ids(all), ['root.1', 'named', 'child.1', 'all.1']);
  assert.deepEqual({ ...all.init.set }, { a: 1, b: 3 });
  assert.deepEqual({ ...all.init.badge }, { api: 'new', db: 'up' });
  const slice = expandScenario(flow, 'slice');
  assert.deepEqual(ids(slice), ['slice.1', 'named', 'child.1', 'slice.2']);
  assert.deepEqual(Object.keys(slice.init.set), []);
  assert.deepEqual(Object.keys(slice.init.badge), []);
});

test('expansion reports cycles, unknown scenarios, bad bounds, split runs and duplicate copies', () => {
  const base = { id: 'base', steps: [local('A', { par: 'p' }), local('B', { par: 'p' })] };
  for (const [extra, code] of [
    [{ extends: 's' }, 'E042'],
    [{ steps: [{ use: 'missing' }] }, 'E042'],
    [{ extends: 'base', upto: 'missing' }, 'E042'],
    [{ extends: 'base', upto: 'base.1' }, 'E042'],
    [{ steps: [{ use: 'base', from: 'base.2' }] }, 'E042'],
    [{ steps: [{ use: 'base' }, { use: 'base' }] }, 'E010']
  ]) {
    const flow = { scenarios: [base, { id: 's', steps: [], ...extra }] };
    assert.equal(expandScenario(flow, 's').errors[0].code, code);
    assert.equal(resolve(flow, 's', {}).errors[0].code, code);
  }
});

test('filtering preserves ids, merges surviving par runs and maps hidden step positions', () => {
  const flow = { inputs: [input('level', 0)], scenarios: [{ id: 's', steps: [
    local('off', { when: 'level' }), local('A', { par: 'p' }), local('off', { when: 'false' }),
    local('B', { par: 'p' }), local('C'), local('D', { par: 'p' })
  ] }] };
  const expanded = expandScenario(flow, 's');
  const result = resolve(flow, 's', { level: 0 });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(ids(result), ['s.2', 's.4', 's.5', 's.6']);
  assert.deepEqual(result.off, [{ id: 's.1', after: -1 }, { id: 's.3', after: 0 }]);
  assert.deepEqual(result.beats, [[0, 1], [2], [3]]);
  assert.deepEqual(result.beats, beatsOf(result.steps));
  assert.deepEqual(result.beatOf, [0, 0, 1, 2]);
  assert.equal(positionOfStep(result, expanded.steps, 's.5'), 1);
  assert.equal(positionOfStep(result, expanded.steps, 's.3'), 0);
  assert.equal(positionOfStep(result, expanded.steps, 's.1'), -1);
});

test('input-only rules, ordered initialization, simultaneous writes and before/after scopes', () => {
  const flow = {
    id: 'work', inputs: [input('n', 3)],
    watch: [{ id: 'a', init: '{{n + 1}}' }, { id: 'b', init: '{{a * 2}}' }, { id: 'c' }],
    scenarios: [
      { id: 's', when: 'n > 1', because: 'n={{n}}',
        init: { set: { a: '{{b + 1}}' }, badge: { api: '{{a}}' } },
        steps: [
          local('a={{a}}', { par: 'p', when: 'n > 0', dur: '{{n * 50}}', in: '{{a}}',
            set: { a: '{{b}}', b: '{{a}}' }, out: '{{a}}', badge: { api: '{{a}}' },
            text: { en: '{{b}}' }, calc: [{ expr: 'a * b' }, { show: 'literal', value: '{{a}}' }],
            decision: { q: 'value?', a: '{{b}}' }, attempt: '{{b}}',
            predict: { q: '{{a}}', options: ['{{b}}', 'other'], answer: 0 } }),
          local('also', { par: 'p', in: '{{a}}', set: { c: '{{a + b}}' }, out: '{{c}}' }),
          send('send', { data: { total: '{{c}}' }, unset: ['b'], badge: { api: null }, text: 'b={{b}}' })
        ] },
      { id: 'fallback', steps: [local('other')] }
    ]
  };
  const result = resolve(flow, 's', { n: 3 });
  assert.deepEqual(result.errors, []);
  assert.equal(result.pick.because, 'n=3');
  assert.deepEqual({ ...result.initial.watch }, { a: 9, b: 8, c: null });
  assert.equal(result.initial.badges.api, '4');
  const [first, second, third] = result.steps;
  assert.deepEqual([first.in, first.out, first.dur, first.attempt], [9, 8, 100, 9]);
  assert.deepEqual([first.label, first.text.en, first.decision.a, first.predict.q], ['a=8', '9', '9', '8']);
  assert.equal(first.calc[0].value, 72);
  assert.equal(first.calc[1].value, '{{a}}');
  assert.deepEqual([second.in, second.out, third.data.total], [8, 17, 17]);
  assert.deepEqual({ ...result.states[0].watch }, { a: 8, b: 9, c: 17 });
  assert.deepEqual(result.states[0].changed, ['a', 'b', 'c']);
  assert.equal(result.states[0].badges.api, '8');
  assert.ok(!Object.hasOwn(result.states[1].watch, 'b'));
  assert.ok(!Object.hasOwn(result.states[1].badges, 'api'));
  assert.equal(third.text, 'b=null');
});

test('one failing template keeps its placeholder, skips its assignment and reports one error', () => {
  const flow = { watch: [{ id: 'count', init: 7 }], scenarios: [
    { id: 's', steps: [local('count={{count}}', { set: { count: '{{1/0}}' } })] }
  ] };
  const result = resolve(flow, 's', {});
  assert.equal(result.errors.length, 1);
  assert.equal(result.steps[0].set.count, `⟦${result.errors[0].message}⟧`);
  assert.equal(result.steps[0].label, 'count=7');
  assert.equal(result.states[0].watch.count, 7);
  assert.deepEqual(result.states[0].changed, []);
});

test('visits count passes, keep the last outcome and ignore skipped steps', () => {
  const flow = { scenarios: [{ id: 's', steps: [
    send('request'), send('retry', { outcome: 'retry' }), local('failed', { outcome: 'error' }),
    send('skip', { outcome: 'skip' }), send('explicit', { via: 'route', outcome: 'warn' })
  ] }] };
  const { states } = resolve(flow, 's', {});
  assert.deepEqual(states[0].visited.nodes.db, { count: 1, outcome: 'ok' });
  assert.deepEqual(states[2].visited.nodes.api, { count: 3, outcome: 'error' });
  assert.deepEqual(states[2].visited.edges['api>db'], { count: 2, outcome: 'retry' });
  assert.deepEqual(states[3].visited, states[2].visited);
  assert.deepEqual(states[4].visited.edges.route, { count: 1, outcome: 'warn' });
});

test('snapshot bases follow channels, slot overlap, explicit overrides and hidden steps', () => {
  const flow = { scenarios: [{ id: 's', steps: [
    send('a', { channel: 'mail', data: { k: 1 }, par: 'p' }),
    local('b', { channel: 'mail', in: { k: 2 }, out: { k: 3 }, par: 'p' }),
    send('c', { channel: 'mail', data: { k: 4 } }),
    send('d', { channel: 'mail', data: null, against: 'first' }),
    local('e', { in: [1], out: [2], channel: 'mail', against: 'none' }),
    send('f', { against: 's.2', data: true }),
    send('hidden', { when: 'false', data: 1 }),
    send('g', { against: 's.7', channel: 'mail', data: 2 }),
    local('h', { in: { a: 1 }, out: { b: 2 } })
  ] }] };
  const result = resolve(flow, 's', {});
  assert.deepEqual(result.errors, []);
  const ref = (stepId, slot) => ({ stepId, slot });
  assert.deepEqual(result.steps.map(step => step.base), [
    { data: null }, { in: ref('s.1', 'data'), out: ref('s.2', 'in') },
    { data: ref('s.2', 'out') }, { data: ref('s.1', 'data') }, { in: null, out: null },
    { data: ref('s.2', 'out') }, { data: null }, { in: null, out: null }
  ]);
  const last = result.states[0].snapshots.mail;
  assert.deepEqual([last.stepId, last.slot, last.value.k], ['s.2', 'out', 3]);
  assert.equal(result.states.at(-1).snapshots.mail.value, 2);
});

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Reflect.ownKeys(value)) freeze(value[key]);
  }
}

test('30 backward seeks recover exact independent states from a deterministic detached result', () => {
  const flow = {
    inputs: [{ id: 'items', type: 'list', value: [1] }],
    watch: [{ id: 'n', init: 0 }], scenarios: [{ id: 'run', steps: Array.from({ length: 30 }, (_, i) =>
      local('count {{n}}', {
        set: { n: '{{n + 1}}' }, badge: { api: i % 3 ? '{{n}}' : null },
        out: { list: '{{items}}' }, blocks: [{ t: 'p', text: '{{n}}' }]
      })) }]
  };
  const inputs = { items: [2, 3] };
  const result = resolve(flow, 'run', inputs);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result, resolve(flow, 'run', inputs));
  freeze(result);
  flow.scenarios[0].steps[0].blocks[0].text = 'changed';
  inputs.items.push(4);
  assert.equal(result.steps[0].blocks[0].text, '{{n}}');
  assert.deepEqual(result.inputs.items, [2, 3]);
  assert.deepEqual(result.steps[0].out.list, [2, 3]);
  const read = pos => pos === -1 ? result.initial : result.states[pos];
  const forward = [];
  for (let i = -1; i < 30; i++) {
    const state = read(i);
    assert.equal(state.watch.n, i + 1);
    assert.equal(state.badges.api, i > 0 && i % 3 ? String(i + 1) : undefined);
    forward.push(JSON.stringify(state));
  }
  for (let i = 29; i >= -1; i--) assert.equal(JSON.stringify(read(i)), forward[i + 1]);
});

function choices() {
  const scenarios = [
    { id: 'normal', given: { size: 2 }, because: 'default' },
    { id: 'large', when: 'size > 5', given: { size: 8 }, because: 'large {{size}}' },
    { id: 'fast', when: 'rate > 0', given: { rate: 1 } },
    { id: 'other', given: { rate: 2 } }
  ];
  return { inputs: [input('size', 1), input('rate', 0)], scenarios };
}

test('explicit and scenario rules agree, first match wins and all three modes start correctly', () => {
  const flow = choices();
  const explicit = { inputs: flow.inputs, scenarios: flow.scenarios.map(({ id }) => ({ id })), select: [
    { use: 'large', when: 'size > 5', because: 'large {{size}}' },
    { use: 'fast', when: 'rate > 0' }, { use: 'normal', because: 'default' }
  ] };
  assert.deepEqual(rulesOf(flow), rulesOf(explicit));
  assert.deepEqual(select(explicit, { size: 7, rate: 1 }), { rule: 0, scenarioId: 'large', because: 'large 7' });
  const auto = startCursor(flow);
  assert.deepEqual([auto.mode, auto.scenarioId, auto.inputs.size], ['auto', 'normal', 1]);
  const fixed = startCursor(flow, { scenario: 'large' });
  assert.deepEqual([fixed.mode, fixed.scenarioId, fixed.inputs.size], ['fixed', 'large', 8]);
  assert.deepEqual(pickScenario(flow, fixed, 'fast'), fixed);
  const plain = { inputs: flow.inputs, scenarios: [flow.scenarios[0], flow.scenarios[3]] };
  const manual = startCursor(plain);
  assert.deepEqual([manual.mode, manual.scenarioId, manual.inputs.size], ['manual', 'normal', 2]);
  assert.equal(select(plain, manual.inputs), null);
  const picked = pickScenario(plain, manual, 'other');
  assert.deepEqual([picked.mode, picked.scenarioId, picked.inputs.size, picked.inputs.rate], ['manual', 'other', 2, 2]);
});

test('manual picks try current inputs, defaults, then manual mode and leave a repeated pick alone', () => {
  const flow = choices();
  const first = pickScenario(flow, { mode: 'auto', scenarioId: 'normal', inputs: { size: 3, rate: 0 } }, 'fast');
  assert.deepEqual([first.mode, first.scenarioId, first.inputs.size, first.inputs.rate], ['auto', 'fast', 3, 1]);
  const second = pickScenario(flow, startCursor(flow), 'large');
  const reset = pickScenario(flow, second, 'fast');
  assert.deepEqual([reset.mode, reset.scenarioId, reset.inputs.size, reset.inputs.rate], ['auto', 'fast', 1, 1]);
  const manual = pickScenario(flow, second, 'other');
  assert.deepEqual([manual.mode, manual.scenarioId, manual.inputs.size, manual.inputs.rate], ['manual', 'other', 1, 2]);
  assert.deepEqual(pickScenario(flow, manual, 'other'), manual);
  const auto = startCursor(flow);
  assert.deepEqual(pickScenario(flow, auto, 'normal'), auto);
});

test('landing stops at the fourth shared beat of ok and db-down, retaining the initial position', () => {
  const flow = { scenarios: [
    { id: 'ok', steps: Array.from({ length: 8 }, (_, i) => local('step ' + i)) },
    { id: 'db-down', extends: 'ok', upto: 'ok.4', steps: [local('fail'), local('retry'), local('stop')] }
  ] };
  const ok = resolve(flow, 'ok', {});
  const down = resolve(flow, 'db-down', {});
  assert.deepEqual(landing(ok, down, 6), { pos: 3, k: 4, moved: true });
  assert.deepEqual(landing(ok, down, -1), { pos: -1, k: 4, moved: false });
});

test('landing compares written steps without ids and distinguishes different beat sizes', () => {
  const shared = local('value {{n}}', { out: { v: '{{n}}' } });
  const flow = { inputs: [input('n', 1)], scenarios: [
    { id: 'a', steps: [shared, local('one', { par: 'p' })] },
    { id: 'b', steps: [shared, local('one', { par: 'p' }), local('two', { par: 'p' })] }
  ] };
  const a = resolve(flow, 'a', { n: 1 });
  const b = resolve(flow, 'b', { n: 2 });
  assert.deepEqual(landing(a, b, 1), { pos: 0, k: 1, moved: true });
});

test('evidence uses the closest basis and the default status table', () => {
  const doc = { meta: { basis: 'proposed' } };
  const view = { basis: 'illustrative' };
  const flow = { basis: 'code-derived' };
  const scenario = { basis: 'recorded' };
  assert.equal(effectiveBasis(doc, { scenario, flow, view }), 'recorded');
  assert.equal(effectiveBasis(doc, { flow, view }), 'code-derived');
  assert.equal(effectiveBasis(doc, { view }), 'illustrative');
  assert.equal(effectiveBasis(doc), 'proposed');
  assert.equal(effectiveBasis({}, {}), null);
  assert.equal(defaultStatus('code-derived', true), 'verified');
  assert.equal(defaultStatus('code-derived', false), 'inferred');
  for (const basis of ['runtime', 'recorded']) assert.equal(defaultStatus(basis, false), 'verified');
  for (const basis of ['illustrative', 'conceptual', 'hypothetical', 'proposed', null]) {
    assert.equal(defaultStatus(basis, true), basis);
  }
});

test('the declared page basis wins over a single verified source', () => {
  const doc = { meta: { basis: 'illustrative' }, views: [{ type: 'chart', source: { status: 'verified' } }] };
  assert.equal(evidenceLabel({ doc }), 'illustrative');
});

test('mixed explicit and inherited evidence has no shared label', () => {
  const doc = { entities: { api: { status: 'verified' } },
    views: [{ type: 'timeline', basis: 'illustrative', spans: [{ label: 'Read' }] }] };
  assert.equal(evidenceLabel({ doc }), null);
  const flows = { request: { scenarios: [{ steps: [local('Read')] }] } };
  const views = [{ type: 'sequence', basis: 'illustrative', flow: 'request' }];
  assert.equal(evidenceLabel({ doc: { entities: doc.entities, flows, views } }), null);
  assert.equal(evidenceLabel({ statuses: ['verified', 'inferred'] }), null);
});

test('unanimous verified evidence can label a page with no declared basis', () => {
  const doc = { entities: { api: { status: 'verified' } },
    views: [{ type: 'chart', source: { status: 'verified' } }] };
  assert.equal(evidenceLabel({ doc }), 'verified');
  doc.views[0].source.status = 'inferred';
  assert.equal(evidenceLabel({ doc }), null);
});

test('a chart and its source suppress only labels already displayed by their parent', () => {
  const page = evidenceLabel({ doc: { meta: { basis: 'illustrative' } } });
  const chart = evidenceLabel({ basis: 'conceptual', enclosing: page });
  assert.equal(chart, 'conceptual');
  assert.equal(evidenceLabel({ status: 'illustrative', enclosing: chart }), 'illustrative');
  assert.equal(evidenceLabel({ status: 'conceptual', enclosing: chart }), null);
  assert.equal(evidenceLabel({ status: 'verified', enclosing: page }), 'verified');
});

test('missing evidence supplies no label and cannot suppress a local claim', () => {
  assert.equal(evidenceLabel({ doc: { entities: { api: {} } } }), null);
  assert.equal(evidenceLabel({ status: undefined, enclosing: 'verified' }), null);
  assert.equal(evidenceLabel({ status: 'illustrative', enclosing: null }), 'illustrative');
});
