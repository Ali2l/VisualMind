import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { pickText } from '../../engine/src/shared/text.js';
import { initialState, transitions as actions } from '../../engine/src/core/actions.js';
import { cursorAt } from '../../engine/src/core/cursors.js';
import { snapshot } from '../../engine/src/core/api.js';
import { schema } from '../../engine/src/views/graph/schema.js';
import { visibleModel } from '../../engine/src/views/graph/model.js';
import { fitArea, fitBounds, layout, stageArea } from '../../engine/src/views/graph/layout.js';
import { crossesBox, route, titleBox } from '../../engine/src/views/graph/route.js';
import { marksAt } from '../../engine/src/views/graph/packets.js';
import { arabicGraph } from '../fixtures/stress/documents.mjs';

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

test('large labels advise the author about panning only while their cards start expanded', () => {
  const doc = arabicGraph(), view = doc.views[0];
  const warnings = () => validate(normalize(doc, registry), registry, { phase: 'authoring' })
    .filter(f => f.code === 'W222');
  const initial = warnings();
  assert.deepEqual(initial.map(f => f.path), ['views[0].nodes']);
  assert.match(initial[0].hint, /collapsed: true/);
  view.groups = [{ id: 'all', label: 'API', nodes: view.nodes.map(n => n.id), collapsed: true }];
  assert.deepEqual(warnings(), []);
  view.groups[0].collapsed = false;
  for (const node of view.nodes) node.name = node.id;
  assert.deepEqual(warnings(), []);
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

test('routing tries both sides before accepting a crossing within the detour budget', () => {
  const card = (x, y) => ({ x, y, width: 120, height: 44 });
  const a = card(0, 0), b = card(340, 0), middle = card(170, 0);
  const boxes = [a, b, middle, card(170, -50)];
  const clear = route(a, b, boxes);
  assert.equal(clear.exhausted, false);
  assert.ok(boxes.every(box => !crossesBox(clear.points, box)));
  boxes.push(card(170, 50));
  const blocked = route(a, b, boxes);
  assert.equal(blocked.exhausted, true);
  assert.ok(crossesBox(blocked.points, middle));
});

test('graph fit enlarges small drawings and shrinks large ones inside the padded space between controls', () => {
  const desktop = fitArea({ width: 1440, height: 900 }, { top: 56, bottom: 56 });
  assert.equal(fitBounds({ width: 180, height: 240 }, desktop).k, 2.5);
  assert.equal(fitBounds({ width: 180, height: 400 }, desktop).k, 724 / 400);

  const controls = { top: 56, bottom: 56, left: 152, right: 0 };
  const stage = { width: 1050, height: 500 };
  const detail = { width: 473, height: 584 };
  const beside = stageArea(detail, stage, controls);
  assert.equal(fitBounds(detail, beside).k, 436 / 584);
  assert.ok(beside.x >= controls.left + 32);
  const wide = { width: 1200, height: 300 };
  assert.deepEqual(stageArea(wide, stage, controls), fitArea(stage, { top: 56, bottom: 56 }));

  const phone = fitArea({ width: 390, height: 610 }, { top: 72, bottom: 56 });
  assert.deepEqual(phone, { x: 32, y: 104, width: 326, height: 418 });
  const epsilon = 1e-9;
  for (const [width, height] of [[652, 500], [400, 836], [2000, 900]]) {
    const { x, y, k } = fitBounds({ x: -54, y: 80, width, height }, phone);
    assert.equal(k, Math.min(326 / width, 418 / height));
    const left = x - 54 * k, top = y + 80 * k;
    assert.ok(left >= 32 - epsilon && left + width * k <= 390 - 32 + epsilon);
    assert.ok(top >= 72 + 32 - epsilon && top + height * k <= 610 - 56 - 32 + epsilon);
  }
});

test('detail reserves slim headers and lands on top of members without crossing titles', () => {
  const model = visibleModel(normalize(fixture(), registry).views[1]);
  const nodes = new Map(model.nodes.map(({ id }, i) =>
    [id, { width: [149, 152, 148, 158, 142, 158][i], height: i === 0 || i === 4 ? 66 : 44 }]));
  const titles = new Map();
  for (const { id } of model.groups) {
    nodes.set(id, { width: 220, height: 76 });
    titles.set(id, { width: 177, height: 33 });
  }
  const edgeLabels = new Map([['client>gateway', { width: 62, height: 30 }], ['orders>db', { width: 36, height: 30 }]]);
  const { boxes, paths } = layout(model, { nodes, titles, edgeLabels }, dagre);
  for (const group of model.groups) {
    const box = boxes.get(group.id), header = titleBox(box);
    assert.equal(header.height, 33);
    assert.ok(header.y >= box.y);
    for (const member of group.nodes) assert.ok(boxes.get(member).y > header.y + header.height);
    for (const path of paths.values()) {
      assert.ok(!crossesBox(path.points, header));
      if (!path.label) continue;
      assert.ok(separate(header, path.label));
      for (const y of [box.y, box.y + box.height]) assert.ok(separate({ ...box, y, height: 0 }, path.label));
    }
  }
  for (const id of ['gateway', 'db', 'queue']) {
    const path = paths.get(model.edges.find(e => e.to === id).key);
    const target = boxes.get(id), end = path.points.at(-1);
    assert.equal(end.y, target.y);
    assert.ok(end.x > target.x && end.x < target.x + target.width);
    assert.ok(path.points.at(-2).y < end.y);
  }
  assert.ok(paths.get('client>gateway').label);
});

test('request lifecycle playback and seek produce the same marks at every beat', () => {
  const doc = normalize(fixture(), registry);
  const model = visibleModel(doc.views[1]), flow = doc.flows['place-order'];
  const start = actions.go(initialState(doc), 'detail');
  const read = state => [snapshot(state), marksAt(model, cursorAt(state), flow)];
  const count = snapshot(start).count;
  assert.equal(count, 10);
  let state = start;
  for (let i = 0; i < count; i++) {
    state = actions.next(state);
    assert.deepEqual(read(state), read(actions.seek(start, i)), 'next ' + i);
  }
  for (let i = count - 2; i >= -1; i--) {
    state = actions.prev(state);
    assert.deepEqual(read(state), read(actions.seek(start, i)), 'prev ' + i);
  }
});

test('a wider measured label expands its card and containing group', () => {
  const model = visibleModel({ nodes: [{ id: 'web', name: 'تطبيق المتجر', sub: 'Web' }],
    groups: [{ id: 'apps', nodes: ['web'] }] });
  const draw = width => layout(model, { nodes: new Map([['web', { width, height: 66 }]]) }, dagre);
  const narrow = draw(138.2), wide = draw(214.6);
  assert.equal(wide.boxes.get('web').width, 215);
  assert.equal(wide.boxes.get('apps').width - narrow.boxes.get('apps').width, 76);
  assert.equal(wide.bounds.width, wide.boxes.get('apps').width);
});

test('the render to html edge reserves the entire measured label and wrapped status badges', () => {
  const model = visibleModel({ nodes: [{ id: 'render' }, { id: 'html' }],
    edges: [{ from: 'render', to: 'html', label: { ar: 'يحفظ', en: 'Save' }, status: 'verified' }] });
  const key = 'render>html';
  for (const size of [{ width: 64, height: 32 }, { width: 201, height: 96 }]) {
    const { boxes, paths, bounds } = layout(model, { nodes: new Map(), edgeLabels: new Map([[key, size]]) }, dagre);
    const plate = paths.get(key).label;
    assert.deepEqual([plate.width, plate.height], [size.width, size.height]);
    assert.ok([...boxes.values()].every(box => separate(plate, box)));
    assert.ok(plate.x >= bounds.x && plate.x + plate.width <= bounds.x + bounds.width);
    assert.ok(plate.y >= bounds.y && plate.y + plate.height <= bounds.y + bounds.height);
  }
});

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
      const rect = b.expanded ? titleBox(b) : b;
      assert.ok(obstacles.every(other => separate(rect, other)), id);
      obstacles.push(rect);
    }
    for (const { from, to, key } of model.edges) {
      const { points, label } = result.paths.get(key);
      for (const [id, box] of result.boxes) {
        if (id !== from && id !== to) assert.ok(!crossesBox(points, box.expanded ? titleBox(box) : box), key + ' crosses ' + id);
      }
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
