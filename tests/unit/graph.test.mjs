import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { pickText } from '../../engine/src/shared/text.js';
import { schema } from '../../engine/src/views/graph/schema.js';
import { visibleModel } from '../../engine/src/views/graph/model.js';
import { layout } from '../../engine/src/views/graph/layout.js';

const registry = { graph: schema };
const fixture = () => JSON.parse(readFileSync(new URL('../fixtures/graph.doc.json', import.meta.url)));
const vendor = new URL('../../engine/vendor/dagre/dagre.min.js', import.meta.url);
const dagre = runInNewContext(readFileSync(vendor, 'utf8') + '\ndagre', { structuredClone });

test('graph validation locates unknown nodes, repeated ids, group cycles and dangling edges', () => {
  const cases = [
    ['E030', 'nodes[4]', v => v.nodes.push('ghost')],
    ['E010', 'nodes[4].id', v => v.nodes.push('client')],
    ['E032', 'groups[0].parent', v => {
      v.groups[0].parent = 'outer';
      v.groups.push({ id: 'outer', label: 'Outer', parent: 'catalog' });
    }],
    ['E031', 'edges[0].to', v => { v.edges[0].to = 'ghost'; }]
  ];
  for (const [code, field, change] of cases) {
    const doc = fixture();
    change(doc.views[0]);
    const findings = validate(normalize(doc, registry), registry, { phase: 'authoring' });
    assert.ok(findings.some(f => f.code === code && f.path === 'views[0].' + field), JSON.stringify(findings));
  }
});

test('collapse reattaches and merges parallel edges, filters keep the topology intact', () => {
  const view = normalize(fixture(), registry).views[0];
  view.edges.push({ from: 'client', to: 'cache' });
  const closed = visibleModel(view);
  assert.deepEqual(closed.nodes.map(n => n.id), ['client', 'db']);
  assert.equal(closed.groups[0].count, 2);
  assert.deepEqual(closed.edges.map(e => [e.from, e.to, e.count]),
    [['client', 'catalog', 2], ['catalog', 'db', 1]]);
  const open = visibleModel(view, { collapsed: new Set(), filters: new Set(['kind:service', 'kind:store']) });
  assert.equal(open.edges.length, 4);
  assert.deepEqual(open.nodes.filter(n => !n.dimmed).map(n => n.id), ['api', 'db']);
  const blocks = visibleModel(view, { collapsed: new Set(), zoom: 0.4, filters: new Set(['kind:cache']) });
  assert.deepEqual(blocks.edges, closed.edges);
  assert.deepEqual([...blocks.matches], ['catalog']);
});

test('endpoints resolve directly, through coverage, to the outer visible group, or off-view', () => {
  const view = normalize(fixture(), registry).views[0];
  view.nodes[1].covers = ['worker'];
  view.groups[0].parent = 'outer';
  view.groups.push({ id: 'outer', label: 'Outer', collapsed: true });
  const endpoint = (id, set) => schema.endpoint(view, id, {}, set);
  assert.deepEqual(endpoint('client'), { how: 'node', id: 'client' });
  assert.deepEqual(endpoint('api'), { how: 'group', id: 'outer' });
  assert.deepEqual(endpoint('worker', new Set(['catalog'])), { how: 'group', id: 'catalog' });
  assert.deepEqual(endpoint('worker', new Set()), { how: 'covers', id: 'api' });
  assert.deepEqual(endpoint('other'), { how: 'off', id: null });
});

function sample(n, count, nested) {
  const nodes = Array.from({ length: n }, (_, i) => ({
    id: 'n' + i, group: nested ? 'g' + Math.floor(i / 10) : undefined
  }));
  const groups = nested ? [{ id: 'outer' }, ...Array.from({ length: 4 }, (_, i) =>
    ({ id: 'g' + i, parent: 'outer' }))] : [];
  const cols = n === 300 ? 20 : 5;
  const edges = Array.from({ length: count }, (_, i) => {
    const source = i % (n - cols);
    const row = Math.floor(source / cols) + 1;
    const column = (source + Math.floor(i / (n - cols))) % cols;
    return { id: 'e' + i, from: nodes[source].id, to: nodes[row * cols + column].id };
  });
  const sizes = {
    nodes: new Map(nodes.map(({ id }, i) => [id, { width: 125 + i % 5 * 20, height: 44 + i % 4 * 12 }])),
    edgeLabels: new Map(edges.filter((e, i) => i % 4 === 0).map(({ id }) => [id, { width: 68, height: 26 }]))
  };
  return { model: visibleModel({ nodes, edges, groups }), sizes };
}

function separate(a, b) {
  return a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
}

for (const [n, count, nested] of [[10, 10, false], [40, 47, true], [300, 500, false]]) {
  test(`deterministic layout of ${n} nodes and ${count} edges without overlap`, t => {
    const { model, sizes } = sample(n, count, nested);
    const start = performance.now();
    const result = layout(model, sizes, dagre);
    t.diagnostic(`${n} nodes, ${count} edges, pure layout ${(performance.now() - start).toFixed(2)} ms`);
    assert.equal(result.fallback, false);
    assert.equal(result.boxes.size, n + model.groups.length);
    assert.equal(result.paths.size, count);
    assert.deepEqual(layout(model, sizes, dagre), result);
    const obstacles = [];
    for (const [id, b] of result.boxes) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
      const parent = result.boxes.get(model.index.parent.get(id));
      if (parent) {
        assert.ok(b.x > parent.x && b.y > parent.y + parent.title);
        assert.ok(b.x + b.width < parent.x + parent.width && b.y + b.height < parent.y + parent.height);
      }
      const rect = b.expanded ? { ...b, height: b.title } : b;
      assert.ok(obstacles.every(other => separate(rect, other)), id);
      obstacles.push(rect);
    }
    for (const { label } of result.paths.values()) {
      if (!label) continue;
      assert.ok(obstacles.every(other => separate(label, other)));
      obstacles.push(label);
    }
  });
}

test('RTL label direction mirrors, stage coordinates follow layout.dir in both languages', () => {
  const doc = fixture();
  doc.views[0].layout = { dir: 'LR' };
  const graphs = ['ar', 'en'].map(lang => {
    doc.meta.lang = lang;
    const view = normalize(doc, registry).views[0];
    assert.equal(pickText(view.nodes[0].name, lang).dir, lang === 'ar' ? 'rtl' : 'ltr');
    const result = layout(visibleModel(view), { nodes: new Map() }, dagre);
    assert.ok(result.boxes.get('client').x < result.boxes.get('db').x);
    return result;
  });
  assert.deepEqual(...graphs);
});
