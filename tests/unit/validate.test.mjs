import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHEMAS } from '../../scripts/lib/schemas.mjs';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';

const example = name => JSON.parse(readFileSync(new URL('../../examples/' + name + '.vx.json', import.meta.url)));
const booking = () => example('flow-notes');
const normal = doc => normalize(doc, SCHEMAS);
const check = (doc, phase = 'authoring') => validate(normal(doc), SCHEMAS, { phase });
const metadata = () => ({ docId: 'booking', created: '2026-01-01T00:00:00Z', generator: 'visual-explain 1', sources: {} });

test('both authoring examples are valid', () => {
  for (const doc of [example('minimal'), booking()]) {
    assert.deepEqual(check(doc).filter(f => f.severity === 'error'), []);
  }
});

const flow = 'flows.booking';
const ok = flow + '.scenarios[0]';
const step = ok + '.steps[0]';
const block = 'views[0].blocks[0]';
const cases = [
  ['E001', 'vx', d => d.vx = 2],
  ['E002', 'meta.titel', d => d.meta.titel = 'oops'],
  ['E002', 'entities.db.label', d => d.entities.db.label = 'Duplicate'],
  ['E003', 'views[0].type', d => d.views[0].type = 'unregistered'],
  ['E004', 'meta.title', d => delete d.meta.title],
  ['E005', block + '.answer', (d, f, s, b) => b[0] = { t: 'quiz', q: '?', options: ['a', 'b'], answer: 2 }],
  ['E006', 'views[0].blocks', d => d.views[0].blocks = Array(201).fill('line')],
  ['E007', 'views[0].id', d => d.views[0].id = '9invalid'],
  ['E010', flow + '.scenarios[2].steps[0].id', (d, f) => f.scenarios[2].steps[0].id = 'send'],
  ['E010', flow + '.watch[0].id', (d, f) => f.watch[0].id = 'seats'],
  ['E011', flow + '.inputs[0].id', (d, f) => f.inputs[0].id = 'len'],
  ['E011', step + '.id', (d, f, s) => s[0].id = 'first'],
  ['E012', 'entities.api.kind', d => d.entities.api.kind = 'unlisted'],
  ['E020', 'meta.title', d => d.meta.title = { ar: '', en: '' }],
  ['E021', 'meta.title.en', d => d.meta.title.en += '\u202e'],
  ['E022', 'meta.langs', d => d.meta.langs = ['en', 'en']],
  ['E034', 'entities.api.dependsOn[0]', d => d.entities.api.dependsOn = ['nowhere']],
  ['E034', step + '.against', (d, f, s) => s[0].against = 'save'],
  ['E041', step, (d, f, s) => s[0].at = 'db'],
  ['E042', flow + '.scenarios[2].extends', (d, f) => f.scenarios[2].extends = 'down'],
  ['E042', flow + '.scenarios[1].upto', (d, f, s) => s[1].par = s[2].par = 'write'],
  ['E043', flow + '.select[0].use', (d, f) => f.select[0].use = 'missing'],
  ['E044', step + '.when', (d, f, s) => s[0].when = 'saved > 0'],
  ['E044', flow + '.watch[0].init', (d, f) => f.watch[0].init = '{{saved}}'],
  ['E044', step + '.text.en', (d, f, s) => s[0].text.en = '{{seats > 0 ? 1 : pow(10, 999)}}'],
  ['E045', flow + '.scenarios[1].given', (d, f) => f.scenarios[1].given.seats = 2],
  ['E046', flow + '.inputs[0].value', (d, f) => f.inputs[0].value = -1],
  ['E046', flow + '.scenarios[1].given.foo', (d, f) => f.scenarios[1].given.foo = 2],
  ['E047', ok + '.steps[2]', (d, f, s) => {
    s[0].par = s[2].par = 'batch';
    s[0].set = { saved: 0 };
    s[1].when = 'offline';
  }],
  ['E048', step + '.set.missing', (d, f, s) => s[0].set = { missing: 2 }],
  ['E049', step + '.data.seats', (d, f) => f.scenarios[0].basis = 'recorded'],
  ['E050', 'entities.db.refs', d => d.entities.db.refs = 'reserve:4'],
  ['E050', 'entities.db.refs', d => d.entities.db.refs = 'http:1'],
  ['E051', 'sources.reserve', d => d.sources.reserve.path = 'code.js'],
  ['E057', 'rendered', d => d.rendered = metadata()],
  ['E057', block + '.mml', (d, f, s, b) => b[0] = { t: 'formula', tex: 'a', mml: { text: 'a' } }],
  ['E058', 'meta.project', d => d.meta.project = '../bad'],
  ['E059', flow + '.origin', (d, f) => f.basis = 'runtime'],
  ['E063', block + '.view', (d, f, s, b) => b[0] = { t: 'figure', view: 'start' }],
  ['E066', flow + '.select[0].when', (d, f) => f.select[0].when = 'matches("a", "(a+)+")'],
  ['E073', block + '.marks.bad', (d, f, s, b) => b[0] = { t: 'json', value: {}, marks: { bad: 'added' } }],
  ['E074', block + '.value', (d, f, s, b) => b[0] = { t: 'json', format: 'matrix', value: [[1], [1, 2]] }],
  ['E080', 'tour.stops[0].focus[0]', d => d.tour.stops[0].focus = ['api']],
  ['E090', 'meta.summary.en', d => d.meta.summary.en = '[bad](#step:booking/down/missing)'],
  ['E091', 'sources.http.cite.url', d => d.sources.http.cite.url = 'http://example.org'],
  ['W200', 'meta.langs', d => delete d.meta.title.en],
  ['W201', 'meta.lang', d => {
    const small = example('minimal');
    small.meta.title = small.views[0].title = small.views[0].blocks[0] = 'Hello';
    Object.assign(d, small);
    for (const k of ['tour', 'entities', 'glossary', 'flows']) delete d[k];
  }],
  ['W210', step + '.label', (d, f, s) => s[0].label = 's'.repeat(65)],
  ['W215', 'meta.title.ar', d => d.meta.title.ar = 'المسار API2'],
  ['W216', 'meta.summary.ar', d => d.meta.summary.ar = 'أ ← ب'],
  ['W217', 'meta.summary.ar', d => d.meta.summary.ar = 'الملف src/api'],
  ['W230', ok + '.steps[1].text', (d, f, s) => delete s[1].text],
  ['W231', flow + '.scenarios[1].id', (d, f) => f.select.shift()],
  ['W232', flow + '.scenarios[1].outcome', (d, f) => f.inputs[0].value = 0],
  ['W235', flow + '.scenarios[1].upto', (d, f, s) => {
    delete s[1].id;
    f.scenarios[1].upto = f.scenarios[2].upto = 'ok.2';
  }],
  ['W236', ok + '.steps[3].data', (d, f, s) => {
    f.inputs.push({ id: 'code', label: 'Code', type: 'text', value: 'ticket' });
    s[3].data.type = 'ticket';
  }],
  ['W240', 'entities.client.status', d => d.entities.client.status = 'verified'],
  ['W241', step + '.refs', (d, f) => f.basis = 'code-derived'],
  ['W245', block + '.items[0].refs', (d, f, s, b) =>
    b[0] = { t: 'hypotheses', items: [{ state: 'confirmed', claim: 'abc' }] }],
  ['W250', flow + '.basis', d => delete d.meta.basis],
  ['W260', 'entities.client.status', d => d.entities.client.status = 'measured'],
  ['W272', step + '.data', (d, f, s) => s[0].data.contact = 'alice@sample.org'],
  ['W277', 'sources.reserve.lang', d => d.sources.reserve.lang = 'unlisted'],
  ['W280', 'sources.unused', d => d.sources.unused = { code: 'x' }],
  ['W290', 'views[1].level', d => d.views[0].level = 3],
  ['W310', block + '.lines', (d, f, s, b) => b[0] = { t: 'log', lines: ['took 2 ms'], basis: 'illustrative' }],
  ['W320', 'meta.summary.en', d => d.meta.summary.en = '[example.org](https://example.com)'],
  ['W400', 'meta.modes[0]', d => d.meta.modes = ['deep']]
];

for (const [code, path, change] of cases) {
  test(code + ' at ' + path, () => {
    const doc = booking();
    const f = doc.flows.booking;
    change(doc, f, f.scenarios[0].steps, doc.views[0].blocks);
    const findings = check(doc);
    const finding = findings.find(item => item.code === code && item.path === path);
    assert.ok(finding, JSON.stringify(findings));
    assert.equal(finding.severity, code.startsWith('E') ? 'error' : 'warning');
    assert.ok(finding.message.includes(path) && finding.hint);
    if (path === 'meta.titel') assert.match(finding.hint, /did you mean "title"/i);
    if (code === 'E003') {
      assert.match(finding.hint, /notes/);
      assert.equal(findings.filter(f => f.severity === 'error').length, 1);
    }
  });
}

test('W291 names the opening static graph even when a later graph binds the flow', () => {
  const doc = booking();
  doc.views[0].hidden = true;
  doc.views.splice(1, 0,
    { id: 'map', type: 'graph', title: 'Map', nodes: ['api'] },
    { id: 'journey', type: 'graph', title: 'Journey', flow: 'booking' });
  const findings = check(doc);
  assert.deepEqual(findings.filter(f => f.severity === 'error'), []);
  const warnings = findings.filter(f => f.code === 'W291');
  assert.deepEqual(warnings.map(f => [f.severity, f.path]), [['warning', 'views[1].id']]);
  assert.match(warnings[0].message, /"map".*Bind it to a flow or put a flow-bound graph first/);
});

test('W291 skips pages without flows and pages opening on notes or a bound graph', () => {
  const doc = booking();
  doc.views.push({ id: 'map', type: 'graph', title: 'Map', nodes: ['api'] });
  for (const page of [example('graph'), doc, example('demos/3-request-lifecycle')]) {
    assert.deepEqual(check(page).filter(f => f.code === 'W291'), []);
  }
});

test('E040 is checked through registry references', () => {
  const doc = example('minimal');
  doc.views[0].flow = 'missing';
  const base = SCHEMAS.notes;
  const schemas = new Map([['notes', {
    ...base, shape: { ...base.shape, fields: { ...base.shape.fields, flow: 'Id' } },
    refs: v => [{ space: 'flow', path: 'flow', id: v.flow }]
  }]]);
  const findings = validate(normalize(doc, schemas), schemas, { phase: 'authoring' });
  assert.deepEqual(findings.map(f => [f.code, f.path]), [['E040', 'views[0].flow']]);
});

test('findings follow authored paths, reject prototype keys and stop at a bounded count', () => {
  const doc = JSON.parse('{"vx":2,"meta":{"__proto__":{"polluted":1},"title":""},"views":[]}');
  const findings = check(doc);
  assert.deepEqual(findings.map(f => f.path), ['vx', 'meta.__proto__', 'meta.title', 'meta.lang', 'views']);
  assert.equal(findings[1].code, 'E011');
  assert.equal({}.polluted, undefined);
  for (let i = 0; i < 500; i++) doc['typo' + i] = i;
  assert.equal(check(doc).length, 100);
});

test('deep payloads are refused without overflowing the call stack', () => {
  const doc = example('minimal');
  let value = {};
  for (let n = 0; n < 12000; n++) value = { child: value };
  doc.views[0].blocks = [{ t: 'json', value }];
  assert.ok(check(doc).some(f => f.code === 'E006'));
});

test('core aliases normalize once, without changing the input', () => {
  const doc = booking();
  const f = doc.flows.booking;
  const s = f.scenarios[0];
  const item = s.steps[0];
  const stop = doc.tour.stops[0];
  const card = { title: 'A', text: 'B' };
  const callout = { t: 'callout', tone: 'info', text: 'B' };
  doc.views[0].blocks.push(callout, { t: 'cards', items: [card] });
  doc.entities.api.summary = 'service';
  s.desc = 'Booked';
  const pairs = [
    [doc.entities.api, 'name', 'label title'], [doc.entities.api, 'summary', 'description desc text'],
    [doc.views[0], 'title', 'name label'], [s, 'title', 'name label'], [s, 'desc', 'description text summary'],
    [stop, 'title', 'name label'], [stop, 'text', 'description desc'],
    [card, 'title', 'name label'], [card, 'text', 'description desc'], [callout, 'text', 'description desc'],
    [f.inputs[0], 'label', 'name title'], [item, 'label', 'name title'], [item, 'text', 'description desc'],
    [doc.glossary[0], 'def', 'definition description text'], [doc.entities.db, 'refs', 'ref'], [f, 'inputs', 'params']
  ];
  const expected = normal(doc);
  for (const [obj, key, aliases] of pairs) {
    const value = obj[key];
    delete obj[key];
    for (const name of aliases.split(' ')) {
      obj[name] = value;
      const snapshot = structuredClone(doc);
      assert.deepEqual(normal(doc), expected);
      assert.deepEqual(doc, snapshot);
      delete obj[name];
    }
    obj[key] = value;
  }
  for (const [kind, result] of Object.entries({ call: 'request', return: 'response', result: 'response', emit: 'event',
    error: 'error', wait: 'wait', retry: 'retry' })) {
    item.kind = kind;
    const out = normal(doc).flows.booking.scenarios[0].steps[0];
    assert.equal(kind === result ? out.outcome : out.kind, result);
  }
  delete item.kind;
  item.status = 'warn';
  item.when = 'seats !== 0';
  item.text.en = 'a === b {{seats === 2 ? "===" : "!"}}';
  stop.seek = 'booking/ok/send';
  doc.tour.stops[1].seek = 'booking/down';
  const value = normal(doc);
  const first = value.flows.booking.scenarios[0].steps[0];
  assert.equal(first.outcome, 'warn');
  assert.equal(first.when, 'seats != 0');
  assert.equal(first.text.en, 'a === b {{seats == 2 ? "===" : "!"}}');
  assert.deepEqual({ ...value.tour.stops[0].at }, { scenario: 'ok', step: 'send' });
  assert.deepEqual({ ...value.tour.stops[1].at }, { scenario: 'down' });
  assert.deepEqual(normal(value), value);
});

test('generated ids, defaults, shorthand blocks, decisions and rules are idempotent', () => {
  const doc = booking();
  const flow = doc.flows.booking;
  delete flow.select;
  flow.scenarios[1].when = 'seats < 1';
  flow.scenarios[2].when = 'offline';
  delete flow.scenarios[0].steps[0].id;
  flow.scenarios[0].steps[0].decision = { q: '?', a: 'yes', options: ['yes', 'no'] };
  delete doc.entities.client.kind;
  delete doc.meta.lang;
  const value = normal(doc);
  assert.deepEqual(normal(value), value);
  assert.deepEqual(value.meta.langs, ['ar', 'en']);
  assert.equal(value.views[0].hidden, false);
  assert.equal(value.views[0].level, 1);
  assert.equal(value.views[0].blocks[0].t, 'p');
  assert.equal(value.entities.client.kind, 'process');
  assert.equal(value.entities.client.status, 'illustrative');
  assert.equal(value.glossary[0].id, 'ledger');
  assert.equal(value.tour.autostart, false);
  assert.deepEqual(value.flows.booking.select.map(r => r.use), ['empty', 'down', 'ok']);
  const step = value.flows.booking.scenarios[0].steps[0];
  assert.deepEqual([step.id, step.format, step.dur, step.async, step.outcome], ['ok.1', 'json', 1, false, 'ok']);
  assert.equal(step.decision.options[0].label, 'yes');
});

test('resolved schema requires render metadata, viewer reports missing runtime marks', () => {
  const doc = booking();
  assert.ok(check(doc, 'resolved').some(f => f.code === 'E004' && f.path === 'rendered'));
  doc.rendered = metadata();
  const item = doc.flows.booking.scenarios[0].steps[0];
  item.data = '{{seats}}';
  item.marks = { absent: 'removed' };
  const resolved = validate(normal(doc), SCHEMAS, { schema: 'resolved' });
  assert.ok(!resolved.some(f => f.code === 'W302' || f.severity === 'error'));
  assert.ok(check(doc, 'viewer').some(f => f.code === 'W302' && f.path === step + '.marks.absent'));
});
