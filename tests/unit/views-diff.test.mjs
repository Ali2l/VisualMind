import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { normalize, viewInfo } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { resolve } from '../../engine/src/shared/flow.js';
import { parseUnifiedDiff } from '../../engine/src/shared/unidiff.js';
import { diffModel } from '../../engine/src/ui/diff-view.js';
import { schema as graph } from '../../engine/src/views/graph/schema.js';
import { schema as timeline } from '../../engine/src/views/timeline/schema.js';
import { schema as data } from '../../engine/src/views/data/schema.js';
import { schema as compare } from '../../engine/src/views/compare/schema.js';
import { schema as changes } from '../../engine/src/views/changes/schema.js';
import { compareModel, graphUnion } from '../../engine/src/views/compare/model.js';
import { changesModel, diffPages } from '../../engine/src/views/changes/model.js';
import { initialState, input, seek, applyHash, transitions } from '../../engine/src/core/actions.js';
import { inputCursors, playerFor } from '../../engine/src/core/cursors.js';
import { snapshot } from '../../engine/src/core/api.js';

const schemas = { graph, compare, changes, timeline, data };
const example = name => JSON.parse(readFileSync(new URL('../../examples/' + name + '.vx.json', import.meta.url)));
const errors = doc => validate(normalize(doc, schemas), schemas).filter(f => f.severity === 'error');

function check(doc, cases) {
  for (const [code, edit] of cases) {
    const raw = structuredClone(doc);
    edit(raw.views.at(-1), raw);
    const findings = errors(raw);
    assert.ok(findings.some(f => f.code === code), code + ' ' + edit + ' ' + JSON.stringify(findings));
  }
}

test('compare validates targets, criteria, scenario and typed fixed values even for forward references', () => {
  const raw = example('compare-rest-graphql');
  raw.flows.card.inputs = [{ id: 'n', label: 'Count', type: 'number', min: 0, value: 1, validate: 'n < 5' }];
  assert.deepEqual(errors(raw), []);
  check(raw, [
    ['E060', v => v.panes.pop()],
    ['E060', v => v.panes[0].view = v.id],
    ['E060', v => v.panes[1].view = 'missing'],
    ['E060', v => v.criteria[0].values.pop()],
    ['E060', v => v.criteria[1].best = 2],
    ['E043', v => v.panes[1].scenario = 'absent'],
    ['E046', v => v.panes[0].values = { unknown: 3 }],
    ['E046', v => v.panes[0].values = { n: '2' }],
    ['E046', v => v.panes[1].values = { n: 7 }],
    ['E065', (v, d) => {
      d.views[1].flow = 'second';
      d.flows.second = { ...d.flows.card, inputs: [{ id: 'n', label: 'Toggle', type: 'toggle', value: false }] };
    }]
  ]);
  raw.views.unshift(raw.views.pop());
  const doc = normalize(raw, schemas);
  assert.equal(doc.views[0].align, true);
  assert.equal(viewInfo(doc, doc.views[0]).elements.filter(e => e.id === 'shop').length, 1);
});

test('the shared playhead waits on the shorter outcome and exposes only a same-flow fork', () => {
  const raw = example('compare-rest-graphql');
  raw.flows.card.inputs = [{ id: 'n', label: 'Count', type: 'number', value: 1 }];
  raw.views[2].panes[1].values = { n: 7 };
  const doc = normalize(raw, schemas);
  const panes = doc.views[2].panes.map(p => ({ flowId: 'card', resolution: resolve(doc.flows.card, p.scenario, {}) }));
  const start = compareModel([...panes, { count: 2 }], -1);
  assert.deepEqual(start.positions.map(p => p.pos), [-1, -1, 0]);
  const end = compareModel(panes, 100);
  assert.deepEqual([end.pos, end.count, end.diverge], [3, 4, 1]);
  assert.deepEqual(end.positions.map(p => p.pos), [3, 2]);
  assert.equal(compareModel(panes, 2).positions[1].ended, true);
  assert.equal(compareModel([panes[0], panes[0]], 1).diverge, null);
  assert.equal(compareModel([panes[0], { ...panes[1], flowId: 'other' }], 1).diverge, null);
  const state = input(seek(initialState(doc), 3), { id: 'n', raw: 2, immediate: true });
  assert.deepEqual(snapshot(state).panes.map(p => [p.position, p.scenario, p.inputs.n]),
    [[3, 'resource', 2], [2, 'invalid', 7]]);
  const still = transitions.setPaneMode(state, 'overlay');
  assert.equal(snapshot(still).count, null);
  assert.equal(snapshot(transitions.setPaneMode(seek(still, 1), 'side')).position, 3);
});

test('a compare of stages and timeline moments shares the longest transport and respects both minima', () => {
  const doc = normalize({ vx: 1, meta: { title: 'Compare', lang: 'en', modes: ['compare'] }, views: [
    { type: 'timeline', id: 'times', title: 'Times', hidden: true,
      events: [{ at: 1, title: 'One' }, { at: 2, title: 'Two' }] },
    { type: 'data', id: 'steps', title: 'Steps', hidden: true,
      stages: [1, 2, 3].map(n => ({ id: 's' + n, label: 'Stage ' + n, value: n })) },
    { type: 'compare', id: 'both', title: 'Both',
      panes: [{ view: 'times', title: 'Times' }, { view: 'steps', title: 'Steps' }] }
  ] }, schemas);
  const start = initialState(doc);
  assert.deepEqual(inputCursors(start).map(c => c.pos), [0, 0]);
  assert.equal(playerFor(start).count, 3);
  assert.equal(playerFor(start).diverge, null);
  const last = applyHash(start, { i: 2 });
  assert.deepEqual(inputCursors(last).map(c => c.pos), [1, 2]);
  assert.deepEqual(inputCursors(seek(last, -1)).map(c => c.pos), [0, 0]);
});

test('changes requires evidence, validates Git arguments, and normalizes and checks each side as a graph', () => {
  const raw = example('changes-fixture');
  assert.deepEqual(errors(raw), []);
  check(raw, [
    ['E061', v => { delete v.git; delete v.after; }],
    ['E064', v => v.git.base = 'main..topic'],
    ['E064', v => v.git.head = '--stat'],
    ['E064', v => v.git = { mode: 'range' }],
    ['E064', v => v.git = { mode: 'commit', head: 'main', mergeBase: false }],
    ['E064', v => v.git.paths = ['../out']],
    ['E064', v => v.git.paths = Array(51).fill('src')],
    ['E091', v => v.git.pr = { url: 'javascript:bad' }],
    ['E005', v => v.git.pr = { number: 0 }],
    ['E034', v => v.modified.push('missing')],
    ['E034', v => v.impacts[0].entity = 'missing'],
    ['E030', v => v.before.nodes.push('unknown')],
    ['E031', v => v.after.edges[0].to = 'unknown'],
    ['E040', v => v.before.flow = 'unknown'],
    ['E043', v => v.after.scenario = 'unknown']
  ]);
  const v = raw.views[0];
  for (const mode of ['unstaged', 'staged', 'working', 'commit']) {
    v.git = { mode };
    assert.deepEqual(errors(raw), []);
    const rendered = { docId: 'fixture', created: '2026-01-01', generator: 'test', sources: {},
      diffs: { orders: { mode, files: [], scope: { shown: 0, changed: 0 } } } };
    const resolved = normalize({ ...raw, rendered }, schemas);
    assert.deepEqual(validate(resolved, schemas, { schema: 'resolved' }).filter(f => f.severity === 'error'), []);
  }
  delete v.git;
  for (const side of ['before', 'after']) {
    v[side].flow = { scenarios: [{ id: side, title: side, steps: [{ at: 'create', label: 'Run' }] }] };
    v[side].scenario = side;
  }
  assert.deepEqual(errors(raw), []);
  const doc = normalize(raw, schemas);
  assert.deepEqual(Object.keys(doc.flows), ['orders.before', 'orders.after']);
  assert.deepEqual(snapshot(initialState(doc)).panes.map(p => p.key), ['orders#before', 'orders#after']);
});

test('graph membership and explicit modifications are independent of the union layout', () => {
  const { before, after, modified } = normalize(example('changes-fixture'), schemas).views[0];
  before.nodes.push({ id: 'old' });
  before.edges = [{ from: 'old', to: 'create' }];
  const model = graphUnion([before, after], modified);
  assert.equal(model.union.nodes.length, 3);
  assert.equal(model.status('node', 'create'), 'modified');
  assert.equal(model.status('node', 'old'), 'removed');
  assert.equal(model.status('node', 'replay'), 'added');
  assert.equal(model.status('edge', 'old>create'), 'removed');
  assert.equal(model.status('edge', 'replay>create'), 'added');
  assert.equal(model.sides[1].index.nodes.has('old'), false);
});

test('Git evidence wins over authored files, preserves counts and links only present, readable lines', () => {
  const files = parseUnifiedDiff(`--- /dev/null
+++ b/new.js
@@ -0,0 +1 @@
+added
--- a/changed.js
+++ b/changed.js
@@ -2 +2 @@
-old
+new
@@ -55 +55 @@
-second
+replacement
--- a/gone.js
+++ /dev/null
@@ -3 +0,0 @@
-gone
diff --git a/old.js b/moved.js
rename from old.js
rename to moved.js
diff --git a/.env b/.env
@@ -1 +1 @@
-old
+hidden`);
  delete files[1].stats;
  files.at(-1).withheld = true;
  const view = { id: 'patch', git: { mode: 'working' }, files: [{ path: 'invented', status: 'modified' }],
    notes: [{ t: 'p', text: 'See `changed.js:55` or `gone.js:3`.' },
      { t: 'p', text: 'Missing `changed.js:10` and withheld `.env:1`.' }],
    after: { nodes: ['api'] } };
  const scope = { changed: 7, shown: 5 };
  const rendered = { diffs: { patch: { mode: 'range', base: 'aaa', head: 'bbb', files, scope } } };
  const model = changesModel(view, rendered, { api: { files: ['old.js'] } });
  assert.deepEqual(model.files.map(f => f.status), ['added', 'modified', 'deleted', 'renamed', 'modified']);
  assert.deepEqual([model.mode, model.base, model.head, model.scope], ['range', 'aaa', 'bbb', scope]);
  assert.deepEqual(model.totals, { added: 4, removed: 4 });
  assert.deepEqual([...model.files[3].nodes], ['api']);
  assert.deepEqual(model.files[4].hunks, []);
  assert.equal(model.notes.length, 1);
  assert.deepEqual(model.notes[0].links.map(l => [l.file, l.hunk, l.anchor]),
    [['file.2', 1, '+55'], ['file.3', 0, '-3']]);
  assert.deepEqual(changesModel(view, {}).files, []);
  assert.equal(changesModel({ files: view.files }, rendered).files[0].path, 'invented');
});

test('both layouts page a long hunk without losing a line and respect per-file and byte limits', () => {
  const lines = Array.from({ length: 2001 }, (_, i) => ({ t: '+', new: i + 1, s: 'new' }));
  const file = { path: 'long', status: 'added', hunks: [{ header: '@@ -0,0 +1,2001 @@', lines }] };
  const [long, cut] = changesModel({ files: [file, { ...file, path: 'cut', hunks: [
    { header: '@@', lines: [{ t: '+', s: 'a'.repeat(600000) }] }] }] }, {}).files;
  assert.equal(long.truncated, true);
  assert.equal(cut.truncated, true);
  assert.equal(cut.hunks[0].lines.length, 0);
  for (const mode of ['unified', 'side-by-side']) {
    const pages = diffPages(diffModel(long, mode).rows);
    assert.ok(pages.every(p => p.rows.length <= 80 && p.rows[0].header === file.hunks[0].header));
    assert.deepEqual(pages.flatMap(p => p.rows.slice(1).map(r => (r.right ?? r).new)),
      lines.slice(0, 2000).map(line => line.new));
  }
});
