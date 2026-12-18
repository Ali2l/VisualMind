import assert from 'node:assert/strict';
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { escapeJsonForHtml } from '../../scripts/lib/inline.mjs';
import {
  libraryRoot, newWorkdir, readEmbeddedDoc, saveHtml, slugify, targetPath, validateName
} from '../../scripts/lib/output.mjs';

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-output-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { tmpdir: dir, root: join(dir, 'library'), project: 'demo',
    subject: 'path', date: '2026-01-10', docId: 'one' };
}

function document(docId, title) {
  const json = escapeJsonForHtml(JSON.stringify({ rendered: { docId }, title }));
  return '<head><meta name="generator" content="visual-explain"></head>' +
    '<script type="application/json" id="vx-doc">' + json + '</script>';
}

test('validates path components and derives names and the library root in priority order', t => {
  const options = fixture(t);
  for (const name of ['', '.', 'a/b', 'a\\b', '-flag', 'x'.repeat(81)]) {
    assert.throws(() => validateName(name), { code: 'E058' });
  }
  assert.equal(validateName('شرح 2.1'), 'شرح 2.1');
  assert.equal(slugify('A Simple Demo!'), 'a-simple-demo');
  assert.match(slugify('شرح'), /^explain-[a-f0-9]{6}$/);
  const homedir = options.tmpdir;
  const config = { home: join(homedir, 'configured') };
  const env = { VISUAL_EXPLAIN_HOME: join(homedir, 'env') };
  assert.equal(libraryRoot({ homedir, env: {} }), join(homedir, 'VisualExplain'));
  assert.equal(libraryRoot({ homedir, env: {}, config }), config.home);
  assert.equal(libraryRoot({ homedir, env, config }), env.VISUAL_EXPLAIN_HOME);
  assert.equal(libraryRoot({ homedir, env, config, out: options.root }), options.root);
  assert.equal(targetPath(options), join(options.root, 'demo/2026-01-10-path.html'));
});

test('only a generator marker and matching docId permit replacement, including at a suffix', t => {
  const options = fixture(t);
  const base = targetPath(options);
  mkdirSync(join(options.root, options.project), { recursive: true });
  const other = document('one', 'keep').replace('visual-explain', 'other');
  writeFileSync(base, other);
  const first = saveHtml({ ...options, html: document('one', 'before') });
  assert.equal(first.path, base.replace('.html', '-2.html'));
  const edited = document('one', '</script> and more');
  const second = saveHtml({ ...options, html: edited });
  assert.equal(second.path, first.path);
  assert.equal(second.saved, 'library');
  const third = saveHtml({ ...options, docId: 'two', html: document('two', 'next') });
  assert.equal(third.path, base.replace('.html', '-3.html'));
  assert.equal(readFileSync(base, 'utf8'), other);
  assert.deepEqual(JSON.parse(readEmbeddedDoc(readFileSync(first.path, 'utf8'))),
    { rendered: { docId: 'one' }, title: '</script> and more' });
  assert.equal(readEmbeddedDoc('<script>other()</script>'), null);
});

test('interleaved renders publish different documents without overwriting the winner', t => {
  const options = fixture(t);
  const base = targetPath(options);
  const firstHtml = document('one', 'started first');
  const secondHtml = document('two', 'published first');
  let second;
  const first = saveHtml({
    ...options, html: firstHtml,
    beforePublish(path) {
      if (second) return;
      assert.equal(path, base);
      second = saveHtml({ ...options, docId: 'two', html: secondHtml });
    }
  });
  assert.equal(second.path, base);
  assert.equal(first.path, base.replace('.html', '-2.html'));
  assert.equal(readFileSync(first.path, 'utf8'), firstHtml);
  assert.equal(readFileSync(second.path, 'utf8'), secondHtml);
});

test('unwritable library falls back to temp, while work trees and linked projects fail closed', t => {
  const options = fixture(t);
  const html = document('one', 'test');
  // An ordinary file blocks directory creation even under a privileged test user.
  writeFileSync(options.root, 'keep');
  const saved = saveHtml({ ...options, html });
  assert.equal(saved.saved, 'temp');
  assert.equal(saved.path, join(options.tmpdir, 'visual-explain/demo/2026-01-10-path.html'));
  assert.equal(readFileSync(saved.path, 'utf8'), html);
  const repo = join(options.tmpdir, 'repo');
  mkdirSync(join(repo, '.git'), { recursive: true });
  assert.throws(() => saveHtml({ ...options, html, root: join(repo, 'out') }), { code: 'E058' });
  assert.throws(() => newWorkdir('test', { tmpdir: repo }), { code: 'E058' });
  const custom = saveHtml({ ...options, html, out: join(repo, 'specific.html') });
  assert.equal(custom.saved, 'custom');
  const root = join(options.tmpdir, 'second');
  mkdirSync(root);
  symlinkSync(options.tmpdir, join(root, 'demo'));
  assert.throws(() => saveHtml({ ...options, html, root }), { code: 'E058' });
});

function assertPrivate(tmpdir, path) {
  const [name] = relative(tmpdir, path).split(sep);
  assert.match(name, /^visual-explain-.+/);
  const entry = lstatSync(join(tmpdir, name));
  assert.ok(entry.isDirectory());
  if (typeof process.getuid === 'function') {
    assert.equal(entry.uid, process.getuid());
    assert.equal(entry.mode & 0o077, 0);
  }
}

test('a link or world-writable temporary root is bypassed for both HTML and work files', t => {
  for (const link of [true, false]) {
    const options = fixture(t);
    writeFileSync(options.root, 'blocked');
    const shared = join(options.tmpdir, 'visual-explain');
    const target = link ? join(options.tmpdir, 'target') : shared;
    mkdirSync(target);
    if (link) symlinkSync(target, shared, 'junction');
    else chmodSync(shared, 0o777);
    const saved = saveHtml({ ...options, html: 'demo' });
    assert.equal(saved.saved, 'temp');
    assert.match(saved.note, /private/);
    assertPrivate(options.tmpdir, saved.path);
    assert.equal(readFileSync(saved.path, 'utf8'), 'demo');
    assertPrivate(options.tmpdir, newWorkdir('demo', options));
    assert.deepEqual(readdirSync(target), []);
  }
});

test('an unsafe work subdirectory also triggers a private temporary folder', t => {
  const options = fixture(t);
  const work = join(options.tmpdir, 'visual-explain', 'work');
  mkdirSync(work, { recursive: true, mode: 0o700 });
  chmodSync(work, 0o777);
  assertPrivate(options.tmpdir, newWorkdir('demo', options));
  assert.deepEqual(readdirSync(work), []);
});
