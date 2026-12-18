import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isId, stepId, edgeKey, parseEdgeKey, formatSel, parseSel } from '../../engine/src/shared/ids.js';
import { parseRef, refLines } from '../../engine/src/shared/refs.js';
import { getPath } from '../../engine/src/shared/jsonpath.js';
import { diffJson, walkJson } from '../../engine/src/shared/jsondiff.js';
import { parseUnifiedDiff } from '../../engine/src/shared/unidiff.js';
import { coerceInput, defaultsOf, overlay } from '../../engine/src/shared/inputs.js';
import { LANG_BY_EXT, GRAMMAR_BY_LANG } from '../../engine/src/shared/langmap.js';

test('ids, numbered edge keys and typed selections', () => {
  for (const id of ['x', 'A.0_b-1', 'x'.repeat(64)]) assert.ok(isId(id));
  for (const id of ['', 'x'.repeat(65), '1x', '_x', 'a>b', 'toString', 'constructor']) assert.ok(!isId(id));
  assert.equal(stepId('login', 2), 'login.2');
  for (const n of [1, 2]) {
    const id = edgeKey('a', 'b', n);
    assert.equal(id, n === 1 ? 'a>b' : 'a>b#2');
    assert.deepEqual(parseEdgeKey(id), { from: 'a', to: 'b', n });
    const sel = { type: 'edge', id };
    assert.deepEqual(parseSel(formatSel(sel)), sel);
  }
  const entity = { type: 'entity', id: 'api' };
  assert.deepEqual(parseSel(formatSel(entity)), entity);
  assert.equal(parseSel('step:api'), null);
  assert.equal(parseSel('edge:a>b#1'), null);
});

test('source references normalize single lines and resolve omitted ranges', () => {
  assert.deepEqual(parseRef('main'), { src: 'main', lines: null });
  assert.deepEqual(parseRef('main:4'), { src: 'main', lines: [4, 4] });
  assert.deepEqual(parseRef('main:4-8'), { src: 'main', lines: [4, 8] });
  assert.deepEqual(parseRef({ src: 'main', lines: 4 }), parseRef('main:4'));
  assert.deepEqual(refLines('main', { path: 'x.js' }), [1, 60]);
  assert.deepEqual(refLines('main', { path: 'x.js', lines: [3, 4] }), [3, 4]);
  assert.deepEqual(refLines({ src: 'main', lines: [2, 3] }, { code: 'a\nb\nc' }), [2, 3]);
  assert.equal(refLines('paper', { cite: { title: 'Paper' } }), null);
  for (const bad of ['1bad', 'a:', 'a:0', 'a:3-2', 'a:1-2-3', { src: 'a', lines: [1] }, {}]) {
    assert.equal(parseRef(bad), null);
  }
});

test('paths distinguish own nulls from missing, inherited and reserved keys', () => {
  const value = Object.create({ inherited: 2 });
  value.rows = [{ headers: { 'X-Id': [null, 3] } }];
  value.constructor = 'hidden';
  assert.equal(getPath(value, ''), value);
  assert.equal(getPath(value, 'rows[0].headers["X-Id"][1]'), 3);
  assert.equal(getPath(value.rows, '[0].headers["X-Id"][0]'), null);
  for (const path of ['missing', 'inherited', 'constructor', '["constructor"]', 'rows.[0]', 'rows[0]headers']) {
    assert.equal(getPath(value, path), undefined);
  }
});

test('diffs and preorder traversal use nested paths that resolve in the original values', () => {
  const a = { rows: [{ 'X-Id': 1 }, 2], gone: null };
  const b = { rows: [{ 'X-Id': 3 }, 2], extra: true };
  assert.deepEqual({ ...diffJson(a, b) }, {
    'rows[0]["X-Id"]': 'modified', gone: 'removed', extra: 'added'
  });
  const paths = [];
  walkJson(b, (value, path) => {
    assert.equal(getPath(b, path), value);
    paths.push(path);
  });
  assert.deepEqual(paths, ['', 'rows', 'rows[0]', 'rows[0]["X-Id"]', 'rows[1]', 'extra']);
});

test('arrays match by id, key or name before falling back to position', () => {
  for (const field of ['id', 'key', 'name']) {
    const a = [{ [field]: 1, x: true }, { [field]: 2 }];
    const b = [{ [field]: 2 }, { [field]: 1, x: false }];
    assert.deepEqual({ ...diffJson(a, b) }, { '[1].x': 'modified' });
  }
  assert.deepEqual({ ...diffJson([1, 2], [2, 1]) }, { '[0]': 'modified', '[1]': 'modified' });
});

test('unified diff resets hunk offsets, skips the newline marker and handles a rename', () => {
  const [edit, rename] = parseUnifiedDiff(`diff --git a/x b/x
--- a/x
+++ b/x
@@ -1,2 +1,3 @@ title
 same
-old
+new
+more
@@ -10 +11 @@
-end
\\ No newline at end of file
+last
diff --git a/old b/new
similarity index 100%
rename from old
rename to new`);
  assert.deepEqual(edit.stats, { added: 3, removed: 2 });
  assert.deepEqual(edit.hunks, [
    { header: '@@ -1,2 +1,3 @@ title', lines: [
      { t: ' ', s: 'same', old: 1, new: 1 }, { t: '-', s: 'old', old: 2 },
      { t: '+', s: 'new', new: 2 }, { t: '+', s: 'more', new: 3 }
    ] },
    { header: '@@ -10 +11 @@', lines: [
      { t: '-', s: 'end', old: 10 }, { t: '+', s: 'last', new: 11 }
    ] }
  ]);
  assert.equal(rename.status, 'renamed');
  assert.equal(rename.oldPath, 'old');
  assert.equal(rename.path, 'new');
});

test('new, deleted and binary files retain their paths and statuses', () => {
  const files = parseUnifiedDiff(`diff --git a/a b/a
new file mode 100644
--- /dev/null
+++ b/a
@@ -0,0 +1 @@
+a
diff --git a/b b/b
deleted file mode 100644
--- a/b
+++ /dev/null
@@ -1 +0,0 @@
-b
diff --git a/icon.png b/icon.png
Binary files a/icon.png and b/icon.png differ`);
  assert.deepEqual(files.map(f => [f.path, f.status]), [
    ['a', 'added'], ['b', 'deleted'], ['icon.png', 'modified']
  ]);
  assert.deepEqual(files[0].hunks[0].lines, [{ t: '+', s: 'a', new: 1 }]);
  assert.deepEqual(files[1].hunks[0].lines, [{ t: '-', s: 'b', old: 1 }]);
  assert.equal(files[2].binary, true);
});

test('control drafts respect types, limits and exact option values', () => {
  for (const [input, raw, value, bad] of [
    [{ type: 'number', min: -1 }, '-1', -1, ''],
    [{ type: 'range', min: 0, max: 2 }, '1.5', 1.5, 3],
    [{ type: 'text', maxLength: 2 }, 'ok', 'ok', 'bad'],
    [{ type: 'toggle' }, false, false, 'false'],
    [{ type: 'select', options: [{ value: 1 }, { value: true }] }, 1, 1, '1'],
    [{ type: 'list', min: 1 }, '1, 2', [1, 2], [0]],
    [{ type: 'list', itemType: 'string', maxItems: 1 }, ['a'], ['a'], ['a', 'b']]
  ]) {
    assert.deepEqual(coerceInput(input, raw), { ok: true, value, error: null });
    const refused = coerceInput(input, bad);
    assert.equal(refused.ok, false);
    assert.ok(refused.error);
  }
});

test('defaults and overlays use fresh own-key tables', () => {
  const base = defaultsOf([{ id: 'x', value: 1 }, { id: 'y', value: false }]);
  const changes = Object.create({ y: true });
  changes.x = 3;
  const applied = overlay(base, changes);
  assert.equal(Object.getPrototypeOf(applied), null);
  assert.deepEqual({ ...applied }, { x: 3, y: false });
  assert.deepEqual({ ...base }, { x: 1, y: false });
});

test('every language and alias selects a bundled grammar, pseudo or plain text', () => {
  const grammars = 'markup css clike javascript typescript python bash json sql go rust java c cpp yaml markdown diff'.split(' ');
  for (const lang of [...grammars, 'pseudo']) assert.equal(GRAMMAR_BY_LANG.get(lang), lang);
  for (const lang of ['dart', 'kotlin', 'swift', 'csharp', 'php', 'ruby']) {
    assert.equal(GRAMMAR_BY_LANG.get(lang), 'clike');
  }
  assert.equal(GRAMMAR_BY_LANG.get('text'), null);
  for (const name of GRAMMAR_BY_LANG.values()) assert.ok(name === null || name === 'pseudo' || grammars.includes(name));
  for (const lang of LANG_BY_EXT.values()) assert.ok(GRAMMAR_BY_LANG.has(lang));
  assert.equal(LANG_BY_EXT.get('.tsx'), 'typescript');
  assert.equal(GRAMMAR_BY_LANG.get('c#'), 'clike');
});
