import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { select } from '../../engine/src/shared/flow.js';
import { buildCsp, cspHash } from '../../scripts/lib/inline.mjs';
import { readEmbeddedDoc } from '../../scripts/lib/output.mjs';
import { assemblePage } from '../../scripts/lib/page.mjs';
import { makeFixtureRepo } from '../fixtures/make-fixture-repo.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const hash = text => createHash('sha256').update(text).digest('hex');
const text = file => readFileSync(file, 'utf8');
const document = receipt => JSON.parse(readEmbeddedDoc(text(receipt.html)));
const notes = () => ({ vx: 1, meta: { title: 'Orders', lang: 'en' },
  views: [{ id: 'intro', type: 'notes', title: 'Start', blocks: ['Orders'] }] });
function source(path, ref = 'item') {
  const doc = notes();
  doc.sources = { item: { path } };
  doc.views[0].blocks = [{ t: 'code', ref }];
  return doc;
}
function changes(mode, head) {
  return { ...notes(), views: [{ id: 'updates', type: 'changes', title: 'Update', git: { mode, head } }] };
}

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-render-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo');
  const file = join(dir, 'orders.vx.json');
  const library = join(dir, 'library');
  const env = {
    HOME: dir, USERPROFILE: dir, XDG_CONFIG_HOME: dir, APPDATA: dir, VISUAL_EXPLAIN_HOME: library,
    TMPDIR: dir, TEMP: dir, TMP: dir, CODEX_SANDBOX: 'test', PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1'
  };
  function run(doc, status, ...args) {
    writeFileSync(file, JSON.stringify(doc));
    const result = spawnSync(process.execPath, [join(project, 'scripts/vx.mjs'), 'render', file, '--json', ...args],
      { cwd: dir, env, encoding: 'utf8' });
    assert.equal(result.status, status, result.stderr + result.stdout);
    return JSON.parse(result.stdout);
  }
  const render = (doc, ...args) => run(doc, 0, ...args);
  function fails(doc, code, ...args) {
    const result = run(doc, code === 'E_USAGE' ? 64 : 1, ...args);
    assert.equal(result.error.code, code, JSON.stringify(result));
    return result.error;
  }
  const git = (...args) => execFileSync('git', args, { cwd: root, env });
  return { dir, root, file, library, render, fails, git };
}

// Consume raw text elements up to their first HTML end tag. A breakout
// leaves an extra opening or closing tag for the outer tokenizer to see.
function elements(html) {
  const tags = /<(\/?)(script|title|h1)\b([^>]*)>/gi;
  const output = [];
  let start;
  while ((start = tags.exec(html))) {
    assert.equal(start[1], '');
    const end = new RegExp('</' + start[2] + '\\s*>', 'ig');
    end.lastIndex = tags.lastIndex;
    const close = end.exec(html);
    assert.ok(close);
    output.push({ tag: start[2], attrs: start[3], body: html.slice(tags.lastIndex, close.index) });
    tags.lastIndex = end.lastIndex;
  }
  return output;
}

test('inline and citation sources round-trip with exactly two hashed executable scripts', t => {
  const { render } = fixture(t);
  const receipt = render(JSON.parse(text(join(project, 'examples/flow-notes.vx.json'))));
  const html = text(receipt.html);
  const doc = document(receipt);
  assert.ok(doc.sources.reserve.code);
  assert.ok(doc.sources.http.cite);
  const scripts = elements(html).filter(item => item.tag === 'script');
  assert.equal(scripts.length, 4);
  const hashes = scripts.filter(item => !item.attrs).map(item => cspHash(item.body));
  assert.equal(hashes.length, 2);
  assert.equal(html.match(/Content-Security-Policy" content="([^"]+)"/)[1], buildCsp({ scriptHashes: hashes }));
  assert.equal(hash(scripts[0].body), html.match(/name="vx-doc-hash" content="([^"]+)"/)[1]);
  assert.equal(assemblePage({ doc, rootDir: project }).html, html);
  assert.equal(receipt.sha256, hash(html));
  assert.doesNotMatch(html, /<!--vx:/);
});

test('path sources require an explicit root and obey ranges, expect, ignore and confinement rules', t => {
  const { root, dir, render, fails, git } = fixture(t);
  mkdirSync(root);
  const doc = source('items.js', 'item:10-11');
  writeFileSync(join(root, 'items.js'), Array.from({ length: 30 }, (_, i) => 'line ' + (i + 1)).join('\n'));
  assert.match(fails(doc, 'E_USAGE').message, /--root/);
  doc.sources.item.expect = 'line 20';
  const entry = document(render(doc, '--root', root)).rendered.sources.item;
  assert.deepEqual(entry.lines.map(item => item.n), [7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(entry.checked, true);
  doc.sources.item.expect = 'stale';
  fails(doc, 'E053', '--root', root);
  writeFileSync(join(dir, 'outside'), 'outside');
  symlinkSync(join(dir, 'outside'), join(root, 'link'));
  for (const path of ['link', '../outside', '.env']) fails(source(path), 'E052', '--root', root);
  git('init', '-q', '--template=');
  writeFileSync(join(root, '.gitignore'), 'items.js\n');
  fails(source('items.js'), 'E056', '--root', root);
});

test('whole files are masked before a source slice and before both sides of a mid-key hunk', async t => {
  const { root, render, git } = fixture(t);
  await makeFixtureRepo(root, { withUncommitted: false });
  const file = join(root, 'example.txt');
  const key = ['-----BEGIN PRIVATE KEY-----', ...Array.from({ length: 16 }, (_, i) => 'hidden fragment ' + i),
    '-----END PRIVATE KEY-----', 'visible'].join('\n');
  writeFileSync(file, key);
  git('add', 'example.txt');
  git('-c', 'user.name=Fixture', '-c', 'user.email=demo@example.invalid', 'commit', '-qm', 'Key fixture');
  writeFileSync(file, key.replace('hidden fragment 8', 'hidden replacement'));
  const doc = source('example.txt', 'item:10');
  doc.views.push(changes('working').views[0]);
  const receipt = render(doc, '--root', root);
  const { sources, diffs } = document(receipt).rendered;
  assert.equal(sources.item.lines[0].n, 7);
  assert.ok(sources.item.lines.every(line => line.s === '«redacted»'));
  const [hunk] = diffs.updates.files[0].hunks;
  assert.ok(hunk.lines[0].old > 1);
  assert.ok(hunk.lines.every(line => line.s === '«redacted»'));
  assert.doesNotMatch(text(receipt.html) + JSON.stringify(receipt), /hidden fragment|hidden replacement/);
  assert.ok(receipt.redactions.some(item => item.rule === 'private-key'));
});

function login(error) {
  const doc = notes();
  doc.meta.basis = 'code-derived';
  doc.entities = { api: { name: 'API' }, client: { name: 'Client' } };
  const steps = [{ at: 'api', label: 'Check' }];
  doc.flows = { login: {
    inputs: [{ id: 'token', type: 'text', label: 'Token', value: 'current' }],
    select: [{ when: 'token == "current"', use: 'ok' }, { use: 'renew' }],
    scenarios: [{ id: 'ok', title: 'Accepted', steps },
      { id: 'renew', title: 'Renew', given: { token: 'expired' }, steps }]
  } };
  if (error) doc.flows.login.scenarios[1].steps = [
    { from: 'api', to: 'client', label: 'Refused', data: { error } },
    { at: 'client', label: 'Refresh', when: "token == 'expired'" }
  ];
  return doc;
}

test('a variable named token retains its scenario semantics but a real token fails closed', t => {
  const { render, fails } = fixture(t);
  const doc = login();
  const flow = document(render(doc)).flows.login;
  assert.equal(flow.scenarios[1].given.token, 'expired');
  assert.equal(select(flow, flow.scenarios[1].given).scenarioId, 'renew');
  const secret = 'ghp_' + 'test'.repeat(10);
  doc.flows.login.scenarios[1].given.token = secret;
  const error = fails(doc, 'E068');
  assert.match(error.message, /given\.token/);
  assert.ok(!JSON.stringify(error).includes(secret));
});

const tokenTemplate = "{{ token == 'expired' ? 'token_expired' : 'token_missing' }}";

test('a template comparing token survives verbatim without changing scenario selection', t => {
  const { render } = fixture(t);
  const flow = document(render(login(tokenTemplate))).flows.login;
  const { given, steps } = flow.scenarios[1];
  assert.equal(steps[0].data.error, tokenTemplate);
  assert.equal(steps[1].when, "token == 'expired'");
  assert.equal(select(flow, given).scenarioId, 'renew');
  assert.equal(select(flow, { token: 'current' }).scenarioId, 'ok');
});

test('a secret in a template literal fails even on the unused branch', t => {
  const { fails } = fixture(t);
  const secret = 'ghp_' + 'test'.repeat(10);
  const error = fails(login("{{ token == 'expired' ? 'expired }}' : '" + secret + "' }}"), 'E068');
  assert.match(error.message, /data\.error/);
  assert.ok(!JSON.stringify(error).includes(secret));
});

test('a secret outside a template is masked without rewriting the expression', t => {
  const { render } = fixture(t);
  const secret = 'ghp_' + 'test'.repeat(10);
  const receipt = render(login(secret + ' ' + tokenTemplate));
  const step = document(receipt).flows.login.scenarios[1].steps[0];
  assert.equal(step.data.error, '«redacted» ' + tokenTemplate);
  assert.equal(step.marks.error, 'masked');
  assert.ok(!text(receipt.html).includes(secret));
});

test('hostile prose stays in the title, heading and inert JSON element', t => {
  const { render } = fixture(t);
  const hostile = '</title></script><script>bad()</script><!--\u2028';
  const doc = notes();
  doc.meta.title = hostile;
  doc.views[0].blocks = [hostile];
  const receipt = render(doc);
  const tags = elements(text(receipt.html));
  assert.deepEqual(tags.map(item => item.tag), ['title', 'h1', 'script', 'script', 'script', 'script']);
  for (const { body } of tags.slice(0, 2)) assert.doesNotMatch(body, /</);
  assert.doesNotMatch(tags[2].body, /[<\u2028]/);
  assert.equal(JSON.parse(tags[2].body).views[0].blocks[0].text, hostile);
});

test('renderer facts are reserved and snapshots rerender with the source removed', t => {
  const { render, fails, root } = fixture(t);
  mkdirSync(root);
  const file = join(root, 'api.js');
  writeFileSync(file, 'example\n');
  const doc = document(render(source('api.js'), '--root', root));
  fails(doc, 'E057');
  rmSync(root, { recursive: true });
  const next = document(render(doc, '--from-resolved'));
  assert.equal(next.rendered.docId, doc.rendered.docId);
  assert.equal(next.rendered.sources.item.origin, 'snapshot');
  assert.deepEqual(next.rendered.sources.item.lines, doc.rendered.sources.item.lines);
});

test('output is atomic, respects document identity and distinguishes library, temp and custom', t => {
  const { dir, library, render, fails } = fixture(t);
  const doc = notes();
  Object.assign(doc.meta, { project: 'Demo', subject: 'Orders' });
  fails({ ...doc, rendered: {} }, 'E057');
  assert.equal(existsSync(library), false);
  const first = render(doc);
  assert.equal(first.saved, 'library');
  assert.equal(first.html, join(library, 'Demo', document(first).rendered.created.slice(0, 10) + '-Orders.html'));
  assert.ok(text(join(library, 'index.html')).includes('Orders'));
  doc.meta.title = 'Updated';
  assert.equal(render(doc).html, first.html);
  assert.equal(document(first).meta.title, 'Updated');
  const foreign = text(first.html).replaceAll(first.docId, 'aaaaaaaaaaaaaaaa');
  writeFileSync(first.html, foreign);
  assert.equal(render(doc).html, first.html.replace('.html', '-2.html'));
  assert.equal(text(first.html), foreign);
  const temp = render(doc, '--temp');
  assert.equal(temp.saved, 'temp');
  assert.ok(temp.html.startsWith(join(dir, 'visual-explain', 'Demo')));
  const out = join(dir, 'custom.html');
  const custom = render(doc, '--out', out);
  assert.equal(custom.saved, 'custom');
  assert.equal(custom.html, out);
});

test('working and commit views embed Git changes, withhold denied files and require config trust', async t => {
  const { root, render, fails } = fixture(t);
  const { commits } = await makeFixtureRepo(root);
  const working = changes('working');
  const result = document(render(working, '--root', root)).rendered;
  assert.equal(result.repo.commit, commits[2].id);
  assert.deepEqual(result.diffs.updates.files.map(f => f.path), ['src/auth.js', 'src/server.js', 'test/auth.test.js']);
  assert.ok(result.diffs.updates.files.every(f => f.hunks.length));
  const initial = document(render(changes('commit', commits[0].id), '--root', root)).rendered.diffs.updates;
  assert.equal(initial.head, commits[0].id);
  const denied = initial.files.find(f => f.path === '.env.example');
  assert.equal(denied.withheld, true);
  assert.equal(denied.hunks, undefined);
  assert.ok(initial.files.find(f => f.path === 'src/db.js').hunks.length);
  appendFileSync(join(root, '.git/config'), '\n[core]\n\tfsmonitor = false\n');
  fails(working, 'E062', '--root', root);
  assert.equal(render(working, '--root', root, '--trust-repo-config').repo.dirty, true);
});
