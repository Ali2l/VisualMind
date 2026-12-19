import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { escapeJsonForHtml } from '../../scripts/lib/inline.mjs';

const entry = fileURLToPath(new URL('../../scripts/vx.mjs', import.meta.url));

function fixture(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'vx-cli-')));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const home = join(cwd, 'home');
  const temp = join(cwd, 'temp');
  const library = join(cwd, 'library');
  const config = join(home, 'config');
  for (const dir of [home, temp]) mkdirSync(dir);
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home,
    TMPDIR: temp, TMP: temp, TEMP: temp, XDG_CONFIG_HOME: config, APPDATA: config,
    LOCALAPPDATA: home, VISUAL_EXPLAIN_HOME: library, CODEX_SANDBOX: 'test', GIT_CONFIG_NOSYSTEM: '1'
  };
  function run(command, args, status) {
    const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', shell: false });
    if (result.error) throw result.error;
    assert.equal(result.status, status, args.join(' ') + '\n' + result.stderr + result.stdout);
    return result;
  }
  const cli = (status, ...args) => run(process.execPath, [entry, ...args], status);
  function json(status, ...args) {
    const { stdout } = cli(status, ...args, '--json');
    const data = JSON.parse(stdout);
    assert.equal(data.ok, status === 0 || status === 2);
    return data;
  }
  return { cwd, temp, library, cli, json, run };
}

function put(path, text) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, text);
  return path;
}

function page(id, title = 'Example') {
  const doc = { meta: { project: 'Demo', subject: 'One' }, rendered: { docId: id, created: '2026-01-02T12:00:00Z' } };
  return '<!doctype html><html lang="en"><head><meta name="generator" content="visual-explain 0.1.0">' +
    '<meta name="vx-doc-id" content="' + id + '"><title>' + title + '</title></head><body>' +
    '<script type="application/json" id="vx-doc">' + escapeJsonForHtml(JSON.stringify(doc)) + '</script></body></html>';
}

test('usage errors include usage on stderr and one error object on stdout', t => {
  const { cli } = fixture(t);
  for (const args of [
    ['unknown'], ['new', '--unknown'], ['new', 'x', '--project=a', '--project', 'b'],
    ['new', '--json'], ['new', '--project']
  ]) {
    const { stdout, stderr } = cli(64, ...args, '--json');
    const result = JSON.parse(stdout);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'E_USAGE');
    assert.match(stderr, args[0] === 'new' ? /Usage: vx new <slug>/ : /Usage: vx <command>/);
  }
});

test('help lists document and browser commands with their options', t => {
  const { cli, json } = fixture(t);
  const names = json(0, 'help').commands.map(command => command.name);
  for (const name of ['validate', 'fmt', 'i18n', 'render', 'outline', 'examples', 'evidence', 'check', 'shot']) {
    assert.ok(names.includes(name));
  }
  assert.match(cli(0, 'help', 'check').stdout, /check <html>.*--shots DIR.*--mobile.*--timeout/);
  assert.match(cli(0, 'help', 'shot').stdout, /shot <html> --out PNG.*--view ID.*--size WxH/);
});

test('check reports a sandbox skip without launching a browser or creating screenshots', t => {
  const { cwd, json } = fixture(t);
  const shots = join(cwd, 'shots');
  const result = json(2, 'check', put(join(cwd, 'page.html'), page('one')), '--shots', shots);
  assert.equal(result.status, 'skipped');
  assert.equal(result.reason, 'sandboxed');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.screenshots, []);
  assert.equal(existsSync(shots), false);
});

test('shot accepts --size 1440x900 before the sandbox check', t => {
  const { cwd, json } = fixture(t);
  const html = put(join(cwd, 'page.html'), page('one'));
  const out = join(cwd, 'a.png');
  const result = json(2, 'shot', html, '--out', out, '--size', '1440x900');
  assert.equal(result.status, 'skipped');
  assert.equal(result.reason, 'sandboxed');
  assert.equal(existsSync(out), false);
});

test('new creates a private directory, prints the proposed spec and rejects unsafe names', t => {
  const { temp, cli, json } = fixture(t);
  const [dir, spec] = cli(0, 'new', 'sample', '--project=Demo').stdout.trim().split('\n');
  assert.equal(dirname(dir), join(temp, 'visual-explain', 'work'));
  assert.ok(statSync(dir).isDirectory());
  if (process.platform !== 'win32') assert.equal(statSync(dir).mode & 0o077, 0);
  assert.equal(spec, join(dir, 'sample.vx.json'));
  assert.equal(existsSync(spec), false);
  assert.equal(json(1, 'new', '../outside').error.code, 'E058');
});

test('config persists typed settings and reports allowed keys and values', t => {
  const { cli, json } = fixture(t);
  cli(0, 'config', 'set', 'lang', 'en');
  assert.equal(cli(0, 'config', 'get', 'lang').stdout.trim(), 'en');
  json(0, 'config', 'set', 'open', 'false');
  assert.deepEqual(json(0, 'config').config, { lang: 'en', open: false });
  assert.match(json(1, 'config', 'get', 'unknown').error.hint, /home.*lang.*open.*embedFont/);
  assert.match(json(1, 'config', 'set', 'lang', 'bad').error.hint, /ar.*en/);
  assert.equal(json(0, 'config', 'get', 'lang').value, 'en');
});

test('font.arabic accepts local families and refuses paths, URLs and CSS', t => {
  const { json } = fixture(t);
  const names = 'خط خاص, "My Font 2", Noto-Sans';
  assert.equal(json(0, 'config', 'set', 'font.arabic', names).value, names);
  for (const value of ['A,,B', 'https://example.org/f', 'url(foo)', '../font', 'C:\\fonts', 'a.woff2', 'A; color:red', '</style>']) {
    assert.equal(json(1, 'config', 'set', 'font.arabic', value).error.code, 'E_CONFIG');
  }
  assert.equal(json(0, 'config', 'get', 'font.arabic').value, names);
});

test('extract prints indented JSON and refuses a page without a document', t => {
  const { cwd, cli } = fixture(t);
  const file = put(join(cwd, 'doc.html'), page('one'));
  const { stdout } = cli(0, 'extract', file);
  const doc = JSON.parse(stdout);
  assert.equal(doc.rendered.docId, 'one');
  assert.equal(stdout, JSON.stringify(doc, null, 2) + '\n');
  put(file, '<title>Nothing embedded</title>');
  assert.match(cli(1, 'extract', file).stderr, /embedded document/);
});

test('keep accepts only generated temporary pages and protects a different document', t => {
  const { cwd, temp, library, cli } = fixture(t);
  const path = put(join(temp, 'visual-explain', 'example.html'), page('one'));
  const target = join(library, 'Demo', '2026-01-02-One.html');
  assert.equal(cli(0, 'keep', path).stdout.trim(), target);
  put(path, page('two'));
  const second = target.replace('.html', '-2.html');
  assert.equal(cli(0, 'keep', path).stdout.trim(), second);
  assert.equal(readFileSync(target, 'utf8'), page('one'));
  assert.equal(readFileSync(second, 'utf8'), page('two'));
  cli(1, 'keep', put(join(cwd, 'outside.html'), page('three')));
  cli(1, 'keep', put(path, page('three').replace('name="generator"', 'name="other"')));
});

test('index groups and escapes generated pages, replaces its own index and protects a foreign one', t => {
  const { library, cli } = fixture(t);
  put(join(library, 'A', '2026-01-01-first.html'), page('one', 'Oldest'));
  put(join(library, 'Z', '2026-01-03-new page.html'), page('three', '<script>alert(1)</script>'));
  put(join(library, 'Z', '2026-01-02-second.html'), page('two', 'Middle'));
  put(join(library, 'A', 'foreign.html'), '<title>Unrelated</title>');
  const file = join(library, 'index.html');
  assert.equal(cli(0, 'index').stdout.trim(), file);
  const html = readFileSync(file, 'utf8');
  assert.match(html, /lang="ar" dir="rtl"/);
  assert.match(html, /default-src 'none'; style-src 'unsafe-inline'/);
  assert.match(html, /<meta name="vx-index" content="1">/);
  assert.match(html, /Z\/2026-01-03-new%20page.html.*&lt;script&gt;.*&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|Unrelated/);
  assert.match(html, />Z<.*&lt;script&gt;.*Middle.*>A<.*Oldest/s);
  cli(0, 'config', 'set', 'lang', 'en');
  cli(0, 'index');
  assert.match(readFileSync(file, 'utf8'), /lang="en" dir="ltr"/);
  const foreign = '<title>Mine</title><!-- <meta name="vx-index" content="1"> -->';
  put(file, foreign);
  assert.match(cli(1, 'index').stderr, /index\.html/);
  assert.equal(readFileSync(file, 'utf8'), foreign);
});

test('git-summary separates all five modes, unborn HEAD, two branch comparisons and denied paths', t => {
  const { cwd, cli, json, run } = fixture(t);
  const root = join(cwd, 'repo');
  mkdirSync(root);
  const git = (...args) => run('git', ['-C', root, '-c', 'user.name=Test', '-c', 'user.email=test@example.org', ...args], 0);
  const summary = (...args) => json(0, 'git-summary', '--root', root, ...args);
  const paths = result => result.files.map(file => file.path);
  git('init', '-q', '-b', 'main');
  put(join(root, 'work'), 'first\n');
  git('add', 'work');
  put(join(root, 'work'), 'first\nsecond\n');
  const unborn = summary();
  assert.equal(unborn.repo.commit, null);
  assert.equal(unborn.files[0].added, 2);
  assert.equal(summary('--mode=staged').files[0].added, 1);
  git('commit', '-qm', 'root');
  assert.deepEqual(paths(summary('--mode=commit')), ['work']);
  git('branch', 'other');
  put(join(root, 'main-only'), 'main\n');
  git('add', 'main-only');
  git('commit', '-qm', 'main');
  git('checkout', '-q', 'other');
  put(join(root, 'other-only'), 'other\n');
  git('add', 'other-only');
  git('commit', '-qm', 'other');
  const range = ['--mode', 'range', '--base', 'main', '--head', 'other'];
  assert.deepEqual(paths(summary(...range)), ['main-only', 'other-only']);
  assert.deepEqual(paths(summary(...range, '--merge-base')), ['other-only']);
  assert.deepEqual(paths(summary('--mode=commit')), ['other-only']);
  put(join(root, 'staged'), 'private-content\n');
  put(join(root, '.env.local'), 'private-content\n');
  git('add', 'staged', '.env.local');
  put(join(root, 'extra'), 'private-content\n');
  put(join(root, '.git/info/exclude'), 'ignored\n');
  put(join(root, 'ignored'), 'hidden\n');
  const working = summary('--mode=working');
  assert.equal(working.repo.branch, 'other');
  assert.equal(working.repo.dirty, true);
  assert.deepEqual(paths(working), ['staged', 'work']);
  assert.deepEqual(working.untracked.map(file => file.path), ['extra']);
  assert.equal(working.denied, 1);
  const plain = cli(0, 'git-summary', '--root', root);
  assert.match(plain.stdout, /^branch other\ncommit \w+\ndirty true\nadded staged \+1 -0\nmodified work \+1 -0\nuntracked\nadded extra \+1 -0\ndenied 1/);
  assert.doesNotMatch(JSON.stringify(working) + plain.stdout + plain.stderr, /private-content|\.env\.local|ignored/);
  assert.deepEqual(paths(summary('--mode=staged')), ['staged']);
  const unstaged = summary('--mode=unstaged');
  assert.deepEqual(paths(unstaged), ['work']);
  assert.deepEqual(unstaged.untracked, []);
  assert.deepEqual(paths(summary('--mode=range', '--base=HEAD')), ['staged', 'work']);
  assert.deepEqual(paths(summary('--paths=work,extra')), ['work']);
  git('config', '--local', 'core.fsmonitor', 'false');
  assert.equal(json(1, 'git-summary', '--root', root).error.code, 'E062');
  assert.deepEqual(summary('--trust-repo-config'), working);
});

test('doctor reports all checks, removes its probe and warns about missing entries', t => {
  const { library, json } = fixture(t);
  const { items } = json(2, 'doctor');
  assert.deepEqual(items.map(item => item.name), [
    'node', 'dist', 'vendor', 'browser', 'library', 'sandbox', 'agents', 'claude'
  ]);
  assert.equal(items.find(item => item.name === 'library').status, 'ok');
  assert.ok(items.slice(-3).every(item => item.status === 'warn'));
  assert.deepEqual(readdirSync(library), []);
});
