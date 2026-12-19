import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync,
  realpathSync, rmSync, statSync, symlinkSync, writeFileSync
} from 'node:fs';
import { isBuiltin } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, posix, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { scan } from '../../scripts/lib/bundle.mjs';
import { checkInstall, install, payloadFiles, uninstall } from '../../scripts/lib/install-lib.mjs';
import { createTarGz } from '../../scripts/lib/tar.mjs';

const nested = 'references/' + 'nested'.repeat(12) + '/details/example.txt';
const script = 'scripts/run.mjs';
const expected = ['SKILL.md', 'package.json', nested, script];

function put(root, rel, text) {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function fixture(t) {
  const homedir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-install-')));
  t.after(() => rmSync(homedir, { recursive: true, force: true }));
  const sourceRoot = join(homedir, 'source');
  const agentsRoot = join(homedir, '.agents/skills');
  const claudeRoot = join(homedir, '.claude/skills');
  put(sourceRoot, 'SKILL.md', '---\nname: visual-explain\n---\nExample\n');
  put(sourceRoot, 'package.json', '{"version":"2.1.0"}');
  put(sourceRoot, script, '#!/usr/bin/env node\n');
  chmodSync(join(sourceRoot, script), 0o751);
  put(sourceRoot, nested, 'example\n');
  put(sourceRoot, 'scripts/.private/token', 'ignored');
  put(sourceRoot, 'scripts/node_modules/pkg/index.js', 'ignored');
  put(sourceRoot, 'tests/.out/result', 'ignored');
  return { homedir, sourceRoot, agentsRoot, claudeRoot, now: new Date('2026-01-02T00:00:00Z') };
}

function paths(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(item => !item.isDirectory())
    .map(item => relative(root, join(item.parentPath ?? item.path, item.name)).replaceAll('\\', '/')).sort();
}

test('fresh install preserves modes, records hashes and creates a relative Claude link', async t => {
  const options = fixture(t);
  symlinkSync('run.mjs', join(options.sourceRoot, 'scripts/link'));
  const result = await install(options);
  const { canonical, claudeEntry } = result;
  assert.equal(result.replaced, false);
  assert.equal(result.fileCount, expected.length);
  assert.match(result.warnings.join('\n'), /scripts\/link/);
  assert.deepEqual(paths(canonical), ['.vx-install.json', ...expected]);
  assert.equal(statSync(join(canonical, script)).mode & 0o777, 0o751);
  assert.equal(isAbsolute(readlinkSync(claudeEntry)), false);
  assert.equal(realpathSync(claudeEntry), canonical);
  const raw = readFileSync(join(canonical, '.vx-install.json'), 'utf8');
  assert.ok(!raw.includes(options.homedir));
  const marker = JSON.parse(raw);
  assert.equal(marker.name, 'visual-explain');
  assert.equal(marker.version, '2.1.0');
  assert.equal(marker.installedAt, options.now.toISOString());
  assert.deepEqual(Object.keys(marker.files), expected);
  for (const rel of expected) {
    const data = readFileSync(join(options.sourceRoot, rel));
    assert.deepEqual(readFileSync(join(canonical, rel)), data);
    assert.equal(marker.files[rel], createHash('sha256').update(data).digest('hex'));
  }
});

test('every script import and its dependencies ship in the installation', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const installed = new Set(payloadFiles(root).files.map(file => file.rel));
  const modules = new Set(paths(join(root, 'scripts')).map(path => 'scripts/' + path));
  function imports(file, tokens) {
    for (const [i, token] of tokens.entries()) {
      for (const expression of token.substitutions ?? []) imports(file, expression);
      const next = tokens[i + 1];
      // "from" covers both imports and re-exports. Also check side effects
      // and the CLI's dynamic import, ignoring strings and comments.
      const dynamic = token.text === 'import' && next?.text === '(';
      if (!dynamic && !((token.text === 'from' || token.text === 'import') && next?.string)) continue;
      const specifier = dynamic ? tokens[i + 2] : next;
      assert.ok(specifier?.string, file + ' needs a literal import target');
      const target = specifier.text.slice(1, -1);
      if (isBuiltin(target)) continue;
      const path = posix.join(posix.dirname(file), target);
      assert.ok(target.startsWith('.') && installed.has(path), file + ' imports missing ' + target);
      modules.add(path);
    }
  }
  for (const file of modules) {
    assert.ok(installed.has(file), file);
    if (/\.[cm]?js$/.test(file)) imports(file, scan(readFileSync(join(root, file), 'utf8'),
      (offset, message) => assert.fail(file + ' at ' + offset + ' ' + message)));
  }
});

test('installed runtime passes doctor, validates and renders an example, and runs help and demos via the Claude link', async t => {
  const { homedir } = fixture(t);
  const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
  const { canonical, claudeEntry } = await install({ sourceRoot, homedir });
  assert.equal(realpathSync(claudeEntry), canonical);
  const files = paths(canonical);
  assert.ok(!files.some(path => /^(tests|docs\/design|\.dev|engine\/styles)\//.test(path)));
  const demo = JSON.parse(readFileSync(join(canonical, 'examples/demos/7-skill-architecture.vx.json'), 'utf8'));
  const evidence = Object.values(demo.sources).map(s => s.path);
  assert.ok(files.filter(path => /^engine\/src\/(ui|core|sandbox)\//.test(path)).every(path => evidence.includes(path)));
  // Doctor only checks executable discovery. Keep this independent of local browsers.
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, VX_CHROME: process.execPath,
    HOME: homedir, USERPROFILE: homedir, XDG_CONFIG_HOME: homedir, APPDATA: homedir,
    TMPDIR: homedir, TMP: homedir, TEMP: homedir };
  async function vx(...args) {
    const { stdout } = await promisify(execFile)(process.execPath,
      [join(canonical, 'scripts/vx.mjs'), ...args, '--json'], { cwd: homedir, env });
    return JSON.parse(stdout);
  }
  const { items } = await vx('doctor');
  assert.deepEqual(items.filter(item => item.status !== 'ok'), []);
  const spec = join(canonical, 'examples/simulation-pendulum.vx.json');
  assert.equal((await vx('validate', spec)).ok, true);
  const { html, embedded } = await vx('render', spec, '--temp', '--embed-font');
  assert.equal(embedded.codeFiles, 1);
  assert.match(readFileSync(html, 'utf8'), /id="vx-worker"/);
  const { stdout: help } = await promisify(execFile)(process.execPath,
    [join(claudeEntry, 'scripts/vx.mjs'), 'help'], { cwd: homedir, env });
  assert.match(help, /^Usage: vx <command>/);
  assert.match(help, /^  render\s/m);
  const out = join(homedir, 'demos');
  const { stdout } = await promisify(execFile)(process.execPath,
    [join(claudeEntry, 'scripts/demos.mjs'), '--out', out], { cwd: homedir, env });
  const pages = readdirSync(out).filter(name => name.endsWith('.html')).sort();
  assert.equal(pages.length, 7);
  for (const page of pages) {
    assert.ok(stdout.includes(page), page);
    assert.match(readFileSync(join(out, page), 'utf8'), /id="vx-doc"/, page);
  }
  const proof = await vx('evidence', join(out, '7-skill-architecture.html'), '--root', canonical);
  assert.equal(proof.sources.length, evidence.length);
  assert.ok(proof.sources.every(s => !s.drift));
});

test('reinstall replaces the complete payload and leaves no staging directories', async t => {
  const options = fixture(t);
  await install(options);
  rmSync(join(options.sourceRoot, nested));
  put(options.sourceRoot, script, 'changed\n');
  const { canonical, claudeEntry, replaced } = await install(options);
  assert.equal(replaced, true);
  assert.deepEqual(paths(canonical), ['.vx-install.json', 'SKILL.md', 'package.json', script]);
  assert.equal(readFileSync(join(claudeEntry, script), 'utf8'), 'changed\n');
  assert.deepEqual(readdirSync(options.agentsRoot), ['visual-explain']);
});

test('failed cleanup leaves both new copies installed and warns about each backup',
  { skip: process.platform === 'win32' }, async t => {
    const options = { ...fixture(t), probeHosts: false };
    const { canonical, claudeEntry } = await install(options);
    rmSync(claudeEntry);
    cpSync(canonical, claudeEntry, { recursive: true });
    const copies = [canonical, claudeEntry];
    const backups = copies.map(path => join(dirname(path), '.visual-explain.old-' + process.pid));
    put(options.sourceRoot, script, 'updated\n');
    try {
      for (const path of copies) chmodSync(join(path, 'scripts'), 0o555);
      const result = await install(options);
      assert.equal(result.claudeMode, 'copy');
      for (const path of copies) {
        assert.equal(readFileSync(join(path, script), 'utf8'), 'updated\n');
        assert.deepEqual(paths(path), ['.vx-install.json', ...expected]);
      }
      assert.equal((await checkInstall(options)).ok, true);
      for (const old of backups) {
        assert.ok(existsSync(join(old, script)));
        assert.ok(result.warnings.some(warning => warning.includes(old)));
      }
    } finally {
      for (const path of [...copies, ...backups]) {
        const dir = join(path, 'scripts');
        if (existsSync(dir)) chmodSync(dir, 0o755);
      }
    }
  });

test('either foreign directory blocks all writes before replacement', async t => {
  const options = fixture(t);
  const canonical = join(options.agentsRoot, 'visual-explain');
  const claude = join(options.claudeRoot, 'visual-explain');
  put(canonical, 'mine', 'unchanged');
  await assert.rejects(install(options), { code: 'E111' });
  assert.deepEqual(paths(canonical), ['mine']);
  assert.equal(readFileSync(join(canonical, 'mine'), 'utf8'), 'unchanged');
  assert.equal(existsSync(options.claudeRoot), false);
  rmSync(options.agentsRoot, { recursive: true });
  put(claude, 'mine', 'unchanged');
  await assert.rejects(install(options), { code: 'E112' });
  assert.equal(existsSync(options.agentsRoot), false);
  assert.deepEqual(paths(claude), ['mine']);
  assert.equal(readFileSync(join(claude, 'mine'), 'utf8'), 'unchanged');
});

test('checkInstall recognizes a Codex skill listing with a shortened root',
  { skip: process.platform === 'win32' }, async t => {
    const options = fixture(t);
    await install(options);
    put(options.homedir, 'codex', "#!/bin/sh\necho '- visual-explain: (file: r0/visual-explain/SKILL.md)'\n");
    chmodSync(join(options.homedir, 'codex'), 0o755);
    const check = await checkInstall({ ...options, env: { PATH: options.homedir } });
    assert.equal(check.hosts.codex.status, 'ok', check.hosts.codex.detail);
  });

test('checkInstall identifies an edited installed file without probing hosts', async t => {
  const options = { ...fixture(t), probeHosts: false };
  const { canonical } = await install(options);
  assert.equal((await checkInstall(options)).ok, true);
  put(canonical, script, 'edited');
  const check = await checkInstall(options);
  assert.equal(check.ok, false);
  assert.match(check.problems.join('\n'), /run\.mjs/);
});

test('uninstall removes both entries and keeps unrelated directories', async t => {
  const options = fixture(t);
  const { canonical, claudeEntry } = await install(options);
  for (const root of [options.agentsRoot, options.claudeRoot]) put(root, 'other/file', 'keep');
  assert.deepEqual(uninstall(options).removed.sort(), [canonical, claudeEntry].sort());
  for (const root of [options.agentsRoot, options.claudeRoot]) {
    assert.deepEqual(readdirSync(root), ['other']);
    assert.equal(readFileSync(join(root, 'other/file'), 'utf8'), 'keep');
  }
});

test('dry runs leave both absent and installed targets untouched', async t => {
  const options = fixture(t);
  const dry = { ...options, dryRun: true };
  const planned = await install(dry);
  assert.equal(planned.dryRun, true);
  assert.equal(planned.fileCount, expected.length);
  assert.deepEqual(readdirSync(options.homedir), ['source']);
  const { canonical, claudeEntry } = await install(options);
  const marker = readFileSync(join(canonical, '.vx-install.json'));
  put(options.sourceRoot, script, 'changed');
  await install(dry);
  uninstall(dry);
  assert.deepEqual(readFileSync(join(canonical, '.vx-install.json')), marker);
  assert.equal(readFileSync(join(claudeEntry, script), 'utf8'), '#!/usr/bin/env node\n');
});

test('deterministic ustar backup extracts the complete payload with executable bits', async t => {
  const { sourceRoot, homedir } = fixture(t);
  const { files } = payloadFiles(sourceRoot);
  const options = { rootName: 'visual-explain', mtime: 123456789 };
  const archive = createTarGz(files, options);
  assert.deepEqual(createTarGz([...files].reverse(), options), archive);
  put(homedir, 'backup.tar.gz', archive);
  try {
    await promisify(execFile)('tar', ['-xzf', 'backup.tar.gz'], { cwd: homedir });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    t.diagnostic('tar unavailable. Skipped extraction comparison.');
    return;
  }
  const extracted = join(homedir, 'visual-explain');
  assert.deepEqual(paths(extracted), expected);
  for (const rel of expected) {
    const path = join(extracted, rel);
    assert.deepEqual(readFileSync(path), readFileSync(join(sourceRoot, rel)));
    assert.equal(!!(statSync(path).mode & 0o111), rel === script);
  }
});
