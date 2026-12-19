import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const example = name => join(root, 'examples', name + '.vx.json');
const read = file => JSON.parse(readFileSync(file, 'utf8'));

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-author-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home,
    XDG_CONFIG_HOME: dir, APPDATA: dir, TMPDIR: dir, TMP: dir, TEMP: dir, CODEX_SANDBOX: 'test',
    VISUAL_EXPLAIN_HOME: join(dir, 'library') };
  function cli(status, ...args) {
    const result = spawnSync(process.execPath, [join(root, 'scripts/vx.mjs'), ...args, '--json'],
      { cwd: dir, env, encoding: 'utf8' });
    assert.equal(result.status, status, result.stderr + result.stdout);
    return JSON.parse(result.stdout);
  }
  function put(name, value) {
    const file = join(dir, name);
    writeFileSync(file, JSON.stringify(value));
    return file;
  }
  return { dir, cli, put };
}

test('fmt uses shape order, preserves authored syntax and is stable after the first write', t => {
  const { cli, put } = fixture(t);
  const doc = read(example('minimal'));
  const file = put('unordered.json', { views: doc.views, meta: doc.meta, vx: 1 });
  const before = readFileSync(file, 'utf8');
  assert.equal(cli(1, 'fmt', file, '--check').changed, true);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.equal(cli(0, 'fmt', file).changed, true);
  assert.equal(readFileSync(file, 'utf8'), JSON.stringify(doc, null, 2) + '\n');
  assert.equal(cli(0, 'fmt', file).changed, false);
  assert.equal(cli(0, 'fmt', file, '--check').changed, false);
});

test('i18n numbers prose in document order and merges translations without changing data', t => {
  const { cli, put } = fixture(t);
  const doc = read(example('minimal'));
  doc.views[0].blocks.push({ t: 'json', value: { title: 'data' } });
  const file = put('bilingual.json', doc);
  const run = (action, ...args) => cli(0, 'i18n', action, file, ...args, '--to', 'en');
  assert.deepEqual(run('extract').strings, { 1: doc.meta.title, 2: doc.views[0].title, 3: doc.views[0].blocks[0] });
  const translations = put('translations.json', { 1: 'Round trip', 2: 'A request', 3: 'The browser waits.' });
  assert.equal(run('merge', translations).merged, 3);
  assert.deepEqual(run('extract').strings, {});
  const merged = read(file);
  assert.deepEqual(merged.meta.langs, ['ar', 'en']);
  assert.deepEqual(merged.meta.title, { ar: doc.meta.title, en: 'Round trip' });
  assert.equal(merged.views[0].blocks[1].value.title, 'data');
});

test('outline prints an example in the requested language with flows and evidence', t => {
  const { cli } = fixture(t);
  const { lines } = cli(0, 'outline', example('flow-notes'), '--lang=en');
  assert.equal(lines[0], 'Reserving seats');
  assert.ok(lines.some(line => line.startsWith('flow booking / scenario ok')));
  assert.match(lines.at(-1), /^evidence: sources 2,/);
});

test('evidence compares the redacted embedded excerpt and detects later drift', t => {
  const { dir, cli, put } = fixture(t);
  const doc = read(example('minimal'));
  doc.sources = { main: { path: 'sample.js' } };
  doc.views[0].blocks.push({ t: 'code', ref: 'main:2' });
  const file = put('evidence.json', doc);
  const project = join(dir, 'project');
  mkdirSync(project);
  const source = join(project, 'sample.js');
  writeFileSync(source, 'password = "one"\nreturn 1\n');
  const { html } = cli(0, 'render', file, '--root', project, '--temp');
  const check = status => cli(status, 'evidence', html, '--root', project).sources[0].drift;
  assert.equal(check(0), false);
  writeFileSync(source, 'password = "two"\nreturn 2\n');
  assert.equal(check(1), true);
});

test('examples lists shipped documents and prints a selected example', t => {
  const { cli } = fixture(t);
  assert.ok(cli(0, 'examples').examples.includes('flow-notes'));
  assert.deepEqual(cli(0, 'examples', 'flow-notes').doc, read(example('flow-notes')));
});

test('shipped examples validate and skill commands exist in the CLI', t => {
  const { cli } = fixture(t);
  const dir = join(root, 'examples');
  for (const name of readdirSync(dir).filter(name => name.endsWith('.vx.json'))) {
    const { findings } = cli(0, 'validate', join(dir, name));
    assert.deepEqual(findings.filter(f => f.code.startsWith('E')), [], name);
  }
  const commands = new Set(cli(0, 'help').commands.map(command => command.name));
  const skill = readFileSync(join(root, 'SKILL.md'), 'utf8');
  const calls = [...skill.matchAll(/\bvx\.mjs["']?\s+([\w-]+)/g)];
  assert.ok(calls.length, 'Expected vx.mjs commands in SKILL.md');
  for (const [, name] of calls) assert.ok(commands.has(name), 'Unknown skill command: ' + name);
});

test('every showcase document validates without errors', t => {
  const { cli } = fixture(t);
  const dir = join(root, 'examples', 'demos');
  const names = readdirSync(dir).filter(name => name.endsWith('.vx.json'));
  assert.ok(names.length, 'Expected demo documents');
  for (const name of names) {
    const { findings } = cli(0, 'validate', join(dir, name), '--all');
    assert.deepEqual(findings.filter(f => f.code.startsWith('E')), [], name);
  }
});
