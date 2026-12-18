import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { VERSION } from '../../engine/src/version.js';
import { build, computeInputsHash, isDistFresh } from '../../scripts/lib/build-lib.mjs';
import { verifyVendor } from '../../scripts/lib/vendor.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));

function temporaryRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'vx-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function fixture(t) {
  const root = temporaryRoot(t);
  function write(name, text) {
    const path = join(root, 'engine', name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  writeFileSync(join(root, 'package.json'), '{"version":"1.0.0"}');
  write('src/main.js', `import { VIEWS, SCHEMAS, TRACERS } from './generated/registry.js';
globalThis.registry = { VIEWS, SCHEMAS, TRACERS };`);
  write('styles/tokens.css', ':root { --size: 1px; }');
  write('template.html', '<!doctype html>');
  write('vendor/VENDOR.json', '[]');
  write('vendor/prism/prism-custom-17.min.js', '');
  write('vendor/dagre/dagre.min.js', '');
  write('vendor/temml/Temml-Local.css', `
@font-face { src: url(font); }
body { counter-reset: equation; }
math { direction: ltr; }
@supports (display: grid) {
  .tml-cancelto { mask-image: url("data:image/svg+xml,abc"); }
  .tml-keep { display: grid; }
}`);
  return { root, write };
}

test('vendor integrity detects a changed byte even at the original size', t => {
  assert.deepEqual(verifyVendor(repo), { ok: true, problems: [] });
  const root = temporaryRoot(t);
  cpSync(join(repo, 'engine/vendor'), join(root, 'engine/vendor'), { recursive: true });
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

test('the virtual registry wires complete view folders, optional strings and tracers', t => {
  const { root, write } = fixture(t);
  function registry() {
    build(root);
    const context = {};
    runInNewContext(readFileSync(join(root, 'engine/dist/vx.js'), 'utf8'), context);
    for (const table of Object.values(context.registry)) assert.equal(Object.getPrototypeOf(table), null);
    return JSON.parse(JSON.stringify(context.registry));
  }
  assert.deepEqual(registry(), { VIEWS: {}, SCHEMAS: {}, TRACERS: {} });
  for (const type of ['tree', 'bars']) {
    write(`src/views/${type}/view.js`, `export const view = '${type}';`);
    write(`src/views/${type}/schema.js`, `export const schema = '${type}-schema';`);
  }
  write('src/views/unfinished/view.js', 'export const view = 1;');
  write('src/views/tree/strings.js', 'export const strings = 123;');
  write('src/tracers/search.js', 'export const tracer = 42;');
  const { VIEWS, SCHEMAS, TRACERS } = registry();
  assert.deepEqual(Object.keys(VIEWS), ['bars', 'tree']);
  assert.deepEqual(VIEWS.bars, { view: 'bars', schema: 'bars-schema', strings: null });
  assert.equal(VIEWS.tree.strings, 123);
  assert.deepEqual(SCHEMAS, { bars: 'bars-schema', tree: 'tree-schema' });
  assert.deepEqual(TRACERS, { search: 42 });
});

test('Temml drops URL rules but a URL in engine styles fails the build', t => {
  const { root, write } = fixture(t);
  write('styles/shell.css', 'p { margin: 0; }');
  build(root);
  const css = readFileSync(join(root, 'engine/dist/vx.css'), 'utf8');
  assert.doesNotMatch(css, /@font-face|body\s*\{|\.tml-cancelto|url\(/i);
  assert.match(css, /tokens\.css[^]*shell\.css[^]*math \{[^]*\.tml-keep/);
  write('styles/shell.css', 'p { background: url(image); }');
  assert.throws(() => build(root), /shell\.css.*url\(/);
});

test('a change to source, nested styles or template invalidates the input hash', t => {
  const { root, write } = fixture(t);
  write('styles/views/tree.css', 'div {}');
  build(root);
  assert.equal(isDistFresh(root), true);
  for (const name of ['styles/views/tree.css', 'template.html', 'src/main.js']) {
    const hash = computeInputsHash(root);
    const source = readFileSync(join(root, 'engine', name), 'utf8');
    write(name, source + ' ');
    assert.notEqual(computeInputsHash(root), hash);
    assert.equal(isDistFresh(root), false);
    write(name, source);
  }
});

test('the engine and package versions agree', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version);
});
