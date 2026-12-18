import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createI18n } from '../../engine/src/core/i18n.js';
import { diffJson } from '../../engine/src/shared/jsondiff.js';
import { parseUnifiedDiff } from '../../engine/src/shared/unidiff.js';
import { jsonModel } from '../../engine/src/ui/json-view.js';
import { diffModel } from '../../engine/src/ui/diff-view.js';
import { strings } from '../../engine/src/ui/strings.js';

test('JSON paths, automatic marks, explicit overrides and a reordered type change', () => {
  const before = { old: null, data: [{ id: 1, n: '2' }, { id: 2, n: 3 }], a: 0 };
  const value = { data: [{ id: 2, n: 4 }, { id: 1, n: 2 }], a: 1, 'new-key': true };
  const automatic = diffJson(before, value);
  const { rows } = jsonModel(value, { before, marks: { '["a"]': { mark: 'masked', type: 'secret' } } });
  const row = path => rows.find(item => item.path === path);
  assert.equal(row('data[0].n').depth, 3);
  assert.equal(row('data[0].n').mark, automatic['data[0].n']);
  assert.equal(row('["new-key"]').mark, 'added');
  assert.equal(row('a').mark, 'masked');
  assert.equal(row('a').declared, 'secret');
  const changed = row('data[1].n');
  assert.deepEqual([changed.mark, changed.from, changed.to, changed.chip], ['transformed', 'string', 'number', 'int']);
  const old = jsonModel(before, { before: value, original: true });
  assert.equal(old.rows.find(item => item.path === 'old').mark, 'removed');
});

test('JSON collapse is lazy, arrays advance by 50 and long strings preview 200 code points', t => {
  const value = { a: { b: { c: { d: { e: true } } } }, list: Array.from({ length: 5000 }, (_, i) => i),
    long: '😀'.repeat(2001), short: 's'.repeat(2000) };
  const { rows } = jsonModel(value);
  const row = path => rows.find(item => item.path === path);
  assert.ok(row('a.b.c.d').collapsed);
  assert.equal(row('a.b.c.d.e'), undefined);
  assert.equal(row('list[49]').value, 49);
  assert.equal(row('list[50]'), undefined);
  assert.equal(rows.find(item => item.kind === 'more').count, 50);
  assert.equal(row('long').value, '😀'.repeat(200));
  assert.ok(row('long').collapsed);
  assert.equal(row('short').value, value.short);
  const next = jsonModel(value, {
    expanded: new Map([['a.b.c.d', true], ['long', true]]), limits: new Map([['list', 100]])
  });
  assert.ok(next.rows.some(item => item.path === 'a.b.c.d.e'));
  assert.equal(next.rows.find(item => item.kind === 'more').count, 100);
  assert.equal(next.rows.find(item => item.path === 'long').value, value.long);
  const start = performance.now();
  const full = jsonModel(value.list, { limits: new Map([['', 5000]]) });
  t.diagnostic('5,000 expanded items, model only: ' + (performance.now() - start).toFixed(2) + ' ms');
  assert.equal(full.rows.at(-2).path, '[4999]');
  assert.equal(full.rows.at(-2).comma, false);
});

test('file diff retains hunk offsets, aligns edit runs and never exposes withheld lines', () => {
  const [file] = parseUnifiedDiff('--- a/f.js\n+++ b/f.js\n@@ -3,3 +8,4 @@\n a\n-b\n+c\n+d\n e');
  const unified = diffModel(file);
  assert.equal(unified.rows[0].header, '@@ -3,3 +8,4 @@');
  assert.deepEqual(unified.rows.slice(1).map(r => [r.old, r.new, r.mark, r.text]), [
    [3, 8, '', 'a'], [4, null, 'removed', 'b'], [null, 9, 'added', 'c'],
    [null, 10, 'added', 'd'], [5, 11, '', 'e']
  ]);
  const split = diffModel(file, 'side-by-side');
  assert.deepEqual(split.rows.slice(1).map(r => [r.left?.old, r.right?.new]), [
    [3, 8], [4, 9], [undefined, 10], [5, 11]
  ]);
  const withheld = diffModel({ ...file, withheld: true });
  assert.deepEqual(withheld.flags, ['withheld']);
  assert.deepEqual(withheld.rows, []);
});

test('translations use the live language, literal substitutions and Latin digits', () => {
  let lang = 'en';
  const { t, fmt } = createI18n({ strings, getLang: () => lang });
  assert.equal(t('counter.step', { i: 3, n: 12 }), 'Step 3 of 12');
  assert.equal(t('why.auto.plain', { title: '$& {title}' }), 'Scenario: $& {title}');
  assert.equal(t('missing.key'), 'missing.key');
  assert.equal(fmt(123.5), '123.5');
  lang = 'ar';
  assert.equal(t('counter.step', { i: 3, n: 12 }), 'الخطوة 3 من 12');
  assert.equal(fmt(123.5, { minimumFractionDigits: 2 }), '123.50');
});

test('the two languages cover every wording row in viewer section 7 verbatim', () => {
  assert.deepEqual(Object.keys(strings.ar).sort(), Object.keys(strings.en).sort());
  const viewer = readFileSync(new URL('../../docs/design/viewer.md', import.meta.url), 'utf8');
  const section = viewer.split('## 7. Interface wording')[1].split('## 8.')[0];
  const lines = section.split('\n').filter(line => line.startsWith('| `'));
  assert.ok(lines.length);
  for (const line of lines) {
    const [, key, ar, en] = line.split('|').map(s => s.trim());
    const name = key.slice(1, -1);
    assert.equal(strings.ar[name], ar, name);
    assert.equal(strings.en[name], en, name);
  }
});
