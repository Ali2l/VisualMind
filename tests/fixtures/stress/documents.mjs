import { readFileSync } from 'node:fs';

export function shell() {
  return JSON.parse(readFileSync(new URL('../../../examples/flow-notes.vx.json', import.meta.url), 'utf8'));
}

function documentWith(...views) {
  return { vx: 1, meta: { title: 'Stress', basis: 'illustrative', lang: 'en' }, views };
}

export function sequence(steps, scenarios = 1) {
  const doc = documentWith({
    id: 'exchange', type: 'sequence', title: 'Requests', flow: 'requests', participants: ['n0', 'n1']
  });
  doc.entities = { n0: { name: 'Client' }, n1: { name: 'Server' } };
  doc.flows = { requests: { scenarios: Array.from({ length: scenarios }, (_, s) => ({
    id: 'run' + s, title: 'Run ' + s,
    steps: Array.from({ length: steps }, (_, i) => ({
      id: 's' + s + '.' + i, from: 'n' + (i % 2), to: 'n' + (1 - i % 2), label: 'Message ' + i
    }))
  })) } };
  return doc;
}

export function graph(count) {
  const doc = sequence(2);
  const groups = [];
  for (let i = 0; i < count / 10; i++) {
    if (i % 5 === 0) groups.push({ id: 'zone' + i, label: 'Zone ' + i });
    groups.push({ id: 'row' + i, label: 'Row ' + i, parent: 'zone' + (i - i % 5) });
  }
  doc.views = [{
    type: 'graph', id: 'network', title: 'Network', flow: 'requests', groups, layout: { mode: 'grid' },
    nodes: Array.from({ length: count }, (_, i) => ({
      id: 'n' + i, name: 'Service ' + i, group: 'row' + Math.floor(i / 10), x: i % 10, y: Math.floor(i / 10)
    })),
    edges: Array.from({ length: 500 }, (_, i) => ({
      from: 'n' + (i % count), to: 'n' + ((i + 1 + 10 * Math.floor(i / count)) % count)
    }))
  }];
  return doc;
}

export function arabicGraph() {
  const doc = sequence(2);
  doc.meta.lang = 'ar';
  doc.meta.title = 'نظام الحجز';
  const label = 'التحقق من حالة طلب الحجز API-v2 واسترجاع بيانات العميل من orders/123 ';
  doc.views = [{
    type: 'graph', id: 'arabic', title: 'رحلة طلب الحجز', flow: 'requests',
    nodes: Array.from({ length: 4 }, (_, i) => ({ id: 'n' + i, name: label.repeat(2) + i })),
    edges: Array.from({ length: 3 }, (_, i) => ({ from: 'n' + i, to: 'n' + (i + 1), label: label + i }))
  }];
  return doc;
}

export function largeDiff() {
  const doc = sequence(2);
  const side = { flow: 'requests', nodes: ['n0', 'n1'] };
  // Evidence is capped at 2,000 lines per file. Keep all 5,000 in a single changes view.
  const files = Array.from({ length: 5 }, (_, f) => ({
    path: 'part-' + f + '.txt', status: 'modified',
    hunks: [{ header: '@@ -1,500 +1,500 @@', lines: Array.from({ length: 1000 }, (_, i) =>
      i < 500 ? { t: '-', old: i + 1, s: 'old ' + f + '.' + i } : { t: '+', new: i - 499, s: 'new ' + f + '.' + i }) }]
  }));
  doc.views = [{ id: 'patch', type: 'changes', title: 'Changes', files, before: side, after: side }];
  return doc;
}

export function largeJson() {
  // Single-column rows keep the payload under the 200 KB JSON limit.
  return documentWith({
    id: 'rows', type: 'data', title: 'Rows', stages: [
      { id: 'input', label: 'Rows', value: Array.from({ length: 20_000 }, (_, i) => [i]) },
      { id: 'count', label: 'Count', value: 20_000 }
    ]
  });
}

const image = '<img src=x onerror=globalThis.__pwned=1>';
const script = '<script>globalThis.__pwned=2</script>';
const attribute = '" onmouseover="globalThis.__pwned=3" data-pwned="yes';
const bidi = '\u202e\u202c\u202a\u202b\u202d\u2066\u2067\u2068\u2069\u200f';
const targets = ['javascript:globalThis.__pwned=4', 'data:text/html,' + script];
const label = image + '</script>' + script + '<!--' + attribute + '\u2028🧑‍💻e\u0301';
const text = label + ' </title>' + script + ' <a href="' + targets[0] + '">bad</a> ' + targets[1] +
  ' <vx-payload>injected</vx-payload>';
const literal = text + bidi;

export function hostileText() {
  const doc = sequence(2);
  Object.assign(doc.meta, { title: label, summary: text, objectives: [text], caveats: [text] });
  doc.glossary = [{ id: 'term', term: literal, def: text, aka: [literal] }];
  doc.entities.n0 = { name: label, summary: text, details: [text] };
  const run = doc.flows.requests.scenarios[0];
  run.title = label;
  doc.flows.requests.title = label;
  doc.flows.requests.inputs = [{ id: 'amount', type: 'number', label, value: 1 }];
  Object.assign(run.steps[0], { label, text, data: { message: literal }, blocks: [text] });
  doc.views[0].title = label;
  doc.views.unshift({
    id: 'prose', type: 'notes', title: label, intro: text, blocks: [
      text, { t: 'h', text: label }, { t: 'list', items: [text] },
      { t: 'callout', tone: 'warn', title: label, text },
      { t: 'table', head: [label], rows: [[text]] },
      { t: 'code', title: label, lang: 'html', code: literal },
      { t: 'code', code: 'w'.repeat(20_000) },
      { t: 'json', title: label, value: { [image]: literal, word: 'w'.repeat(20_000) } },
      { t: 'formula', tex: literal, text },
      { t: 'log', basis: 'illustrative', title: label, lines: [literal] },
      { t: 'quiz', q: text, options: [text, label], answer: 0, why: text },
      ...targets.map(href => '`[bad](' + href + ')`')
    ]
  });
  doc.views.push({
    id: 'diff', type: 'changes', title: label, summary: text, files: [{
      path: 'src/' + image + attribute + bidi + '.js', status: 'modified',
      hunks: [{ header: '@@ -1 +1 @@', lines: [{ t: '-', old: 1, s: literal }, { t: '+', new: 1, s: script }] }]
    }]
  });
  return doc;
}

// These spellings are forbidden in active links and prose. Test refusal separately
// so it cannot prevent the valid literal, code and data cases reaching the browser.
export function rejectedText() {
  const notes = block => documentWith({ type: 'notes', id: 'test', title: 'Test', blocks: [block] });
  return [
    ...targets.flatMap(link => [
      [notes('[bad](' + link + ')'), 'E091'],
      [notes({ t: 'cards', items: [{ title: 'bad', link }] }), 'E091'],
      [{ ...notes({ t: 'code', ref: 'bad' }), sources: { bad: { cite: { title: 'bad', url: link } } } }, 'E091']
    ]),
    [notes(bidi), 'E021'], [notes('w'.repeat(20_000)), 'E007']
  ];
}
