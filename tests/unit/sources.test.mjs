import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { test } from 'node:test';
import { load, loadCode } from '../../scripts/lib/load.mjs';
import { isDenied, resolveInside, validateCodeFile, validateRoot } from '../../scripts/lib/paths.mjs';
import { checkExpect, readExcerpt } from '../../scripts/lib/sources.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vx-sources-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo');
  const homedir = join(dir, 'home');
  const spec = join(dir, 'spec');
  for (const path of [root, homedir, spec]) mkdirSync(path);
  return { root, homedir, spec };
}

function workTree(dir) {
  for (const sub of ['refs', 'objects']) mkdirSync(join(dir, '.git', sub), { recursive: true });
  writeFileSync(join(dir, '.git/HEAD'), 'ref: refs/heads/main\n');
}

test('root and source confinement checks both spellings of a linked file', t => {
  const { root, homedir, spec } = fixture(t);
  const nested = join(homedir, '.ssh', 'project');
  mkdirSync(nested, { recursive: true });
  const alias = join(root, 'linked-project');
  symlinkSync(nested, alias, 'dir');
  for (const path of [parse(root).root, homedir, join(homedir, '..'), nested, alias]) {
    assert.throws(() => validateRoot(path, { homedir }), { code: 'E054' });
  }
  const outside = join(spec, 'source.js');
  writeFileSync(outside, 'text');
  symlinkSync(outside, join(root, 'out'));
  mkdirSync(join(root, '.AWS'));
  writeFileSync(join(root, '.AWS/file'), 'dummy');
  symlinkSync('.AWS/file', join(root, 'alias'));
  for (const path of ['../spec/source.js', outside, 'out', 'alias', '.AWS/file', 'C:\\file', '~', 'a\0b']) {
    assert.throws(() => resolveInside(root, path), { code: 'E052' });
  }
  for (const name of ['.Env.dev', 'SeCrets', 'my.PEM', 'GCloud', 'id_ED25519.pub', 'a.tfSTATE.bak',
    'my-AdminSDK-x.JSON', 'hosts.YML', 'x_History', 'x.mobileProvision', 'key.properties']) {
    assert.equal(isDenied('a/' + name + '/source.js'), true);
  }
});

test('binary, invalid UTF-8, oversized and Git-ignored files are refused', async t => {
  const { root, homedir } = fixture(t);
  for (const bytes of [Buffer.from('x\0x'), Buffer.from([0xff]), Buffer.alloc(2100000, 65)]) {
    writeFileSync(join(root, 'file'), bytes);
    await assert.rejects(readExcerpt(root, 'file', { homedir }), { code: 'E055' });
  }
  workTree(root);
  writeFileSync(join(root, '.gitignore'), '*.log\n');
  writeFileSync(join(root, 'local.log'), 'example');
  await assert.rejects(readExcerpt(root, 'local.log', { homedir }), { code: 'E056' });
  const read = await readExcerpt(root, 'local.log', { homedir, allowIgnored: ['*.log'] });
  assert.deepEqual(read.lines, [{ n: 1, s: 'example' }]);
});

test('ranges widen, merge, clip and check drift only within the requested lines', async t => {
  const { root, homedir } = fixture(t);
  const source = Array.from({ length: 80 }, (_, i) => 'line ' + (i + 1)).join('\n');
  writeFileSync(join(root, 'text'), source + '\n');
  const read = await readExcerpt(root, 'text', { homedir, ranges: [[6, 7], [1, 2], [80, 80]] });
  assert.equal(read.totalLines, 80);
  assert.deepEqual(read.lines.map(({ n }) => n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 77, 78, 79, 80]);
  assert.deepEqual(read.gaps, [[11, 76]]);
  assert.equal(checkExpect(read, [6, 7], 'line 6\nline 7'), true);
  assert.equal(checkExpect(read, [6, 7], 'line 5'), false);
  assert.equal(checkExpect(read, [1, 80], 'line 10\nline 77'), false);
  const first = await readExcerpt(root, 'text', { homedir });
  assert.equal(first.endLine, 60);
  assert.equal(first.truncated, true);
  assert.equal(first.fileSha256, read.fileSha256);
  assert.notEqual(first.excerptSha256, read.excerptSha256);
});

test('code must be a local regular .js file outside source roots and work trees', t => {
  const { spec, root } = fixture(t);
  const options = { roots: [root] };
  writeFileSync(join(spec, 'model.js'), 'const n = 1;');
  writeFileSync(join(root, 'model.js'), 'const n = 2;');
  writeFileSync(join(spec, 'model.txt'), 'text');
  symlinkSync('model.js', join(spec, 'link.js'));
  assert.equal(validateCodeFile(spec, 'model.js', options), realpathSync(join(spec, 'model.js')));
  for (const path of ['link.js', 'model.txt', '../repo/model.js']) {
    assert.throws(() => validateCodeFile(spec, path, options), { code: 'E100' });
  }
  assert.throws(() => validateCodeFile(root, 'model.js', options), { code: 'E100' });
  workTree(spec);
  assert.throws(() => validateCodeFile(spec, 'model.js', options), { code: 'E100' });
});

test('the shipped pendulum example loads its adjacent model in the tool checkout', () => {
  const { doc, real } = load(new URL('../../examples/simulation-pendulum.vx.json', import.meta.url));
  const code = loadCode(doc, real, [], false);
  assert.equal(code['pendulum.js'].trimEnd(), doc.views[0].notes[0].code);
});

test('an examples directory in another checkout cannot supply code', t => {
  const { root } = fixture(t);
  workTree(root);
  const dir = join(root, 'examples');
  mkdirSync(dir);
  writeFileSync(join(dir, 'pendulum.js'), 'const n = 1;');
  assert.throws(() => validateCodeFile(dir, 'pendulum.js'), { code: 'E100' });
});
