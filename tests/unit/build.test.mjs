import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { VERSION } from '../../engine/src/version.js';
import { build, isDistFresh } from '../../scripts/lib/build-lib.mjs';
import { verifyVendor } from '../../scripts/lib/vendor.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));

function copyProject(t) {
  const root = mkdtempSync(join(tmpdir(), 'vx-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['engine/src', 'engine/vendor', 'package.json']) {
    cpSync(join(repo, path), join(root, path), { recursive: true });
  }
  return root;
}

test('vendor integrity detects a changed byte even at the original size', t => {
  assert.deepEqual(verifyVendor(repo), { ok: true, problems: [] });
  const root = copyProject(t);
  const file = 'dagre/dagre.min.js';
  const path = join(root, 'engine/vendor', file);
  const data = readFileSync(path);
  data[0] ^= 1;
  writeFileSync(path, data);
  const { ok, problems } = verifyVendor(root);
  assert.equal(ok, false);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].file, file);
  assert.equal(problems[0].reason, 'hash-mismatch');
  assert.notEqual(problems[0].actual, problems[0].expected);
});

test('the virtual registry wires sorted view types, optional strings and tracers', t => {
  const root = copyProject(t);
  function source(name, text) {
    const path = join(root, 'engine/src', name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  for (const type of ['tree', 'bars']) {
    source(`views/${type}/view.js`, `export const view = '${type}';`);
    source(`views/${type}/schema.js`, `export const schema = '${type}-schema';`);
  }
  source('views/tree/strings.js', 'export const strings = 123;');
  source('tracers/search.js', 'export const tracer = 42;');
  source('main.js', `import { VIEWS, TRACERS } from './generated/registry.js';
globalThis.registry = JSON.stringify({ VIEWS, TRACERS });`);
  build(root);
  const context = {};
  runInNewContext(readFileSync(join(root, 'engine/dist/vx.js'), 'utf8'), context);
  const { VIEWS, TRACERS } = JSON.parse(context.registry);
  assert.deepEqual(Object.keys(VIEWS), ['bars', 'tree']);
  assert.deepEqual(VIEWS.bars, { view: 'bars', schema: 'bars-schema', strings: null });
  assert.equal(VIEWS.tree.strings, 123);
  assert.deepEqual(TRACERS, { search: 42 });
});

test('a one-byte source change makes a fresh build stale', t => {
  const root = copyProject(t);
  build(root);
  assert.equal(isDistFresh(root), true);
  const path = join(root, 'engine/src/main.js');
  writeFileSync(path, readFileSync(path, 'utf8') + ' ');
  assert.equal(isDistFresh(root), false);
});

test('the engine and package versions agree', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version);
});
