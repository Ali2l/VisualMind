import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  diffFiles, listChanges, localConfigRisks, repoFacts, validatePathspec, validateRev
} from '../../scripts/lib/git.mjs';

function digest(bytes) {
  return createHash('sha1').update(bytes).digest();
}

// Write a small loose-object store and v2 index directly. No state-changing Git
// commands, user identity, system templates or hooks are involved in setup.
function repository(t, rootSignature = '') {
  const root = mkdtempSync(join(tmpdir(), 'vx-git-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = join(root, '.git');
  mkdirSync(join(git, 'refs/heads'), { recursive: true });
  writeFileSync(join(git, 'HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(git, 'config'), '[core]\n\trepositoryformatversion = 0\n');

  function object(type, data) {
    const bytes = Buffer.concat([Buffer.from(type + ' ' + data.length + '\0'), data]);
    const hash = digest(bytes);
    const name = hash.toString('hex');
    const dir = join(git, 'objects', name.slice(0, 2));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name.slice(2)), deflateSync(bytes));
    return hash;
  }
  function commit(files, parent) {
    const tree = object('tree', Buffer.concat(Object.entries(files).flatMap(([name, text]) =>
      [Buffer.from('100644 ' + name + '\0'), object('blob', Buffer.from(text))])));
    const who = 'Test <fixture@example.org> 1234567890 +0000\n';
    return object('commit', Buffer.from('tree ' + tree.toString('hex') + '\n' +
      (parent ? 'parent ' + parent + '\n' : '') + 'author ' + who + 'committer ' + who +
      (parent ? '' : rootSignature) + '\nfixture\n'))
      .toString('hex');
  }

  const base = commit({ 'old name': 'rename me\n', work: 'first\n' });
  const head = commit({ 'new name': 'rename me\n', work: 'first\n' }, base);
  writeFileSync(join(git, 'refs/heads/main'), head + '\n');
  const staged = { 'new name': 'rename me\n', staged: 'cached\n', work: 'first\n' };
  const header = Buffer.from('DIRC\0\0\0\x02\0\0\0\x03');
  const entries = Object.entries(staged).map(([name, text]) => {
    writeFileSync(join(root, name), text);
    const entry = Buffer.alloc(Math.ceil((63 + name.length) / 8) * 8);
    entry.writeUInt32BE(0o100644, 24);
    entry.writeUInt32BE(text.length, 36);
    object('blob', Buffer.from(text)).copy(entry, 40);
    entry.writeUInt16BE(name.length, 60);
    entry.write(name, 62);
    return entry;
  });
  const index = Buffer.concat([header, ...entries]);
  writeFileSync(join(git, 'index'), Buffer.concat([index, digest(index)]));
  writeFileSync(join(root, 'work'), 'first\nsecond\nthird\n');
  writeFileSync(join(root, 'extra'), 'added\n');
  mkdirSync(join(git, 'info'));
  writeFileSync(join(git, 'info/exclude'), 'ignored\n');
  writeFileSync(join(root, 'ignored'), 'hidden\n');
  return { root, base, head, homedir: join(root, 'fake-home') };
}

function snapshot(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => {
      const file = join(entry.parentPath, entry.name);
      return [file, readFileSync(file)];
    }).sort(([a], [b]) => a.localeCompare(b));
}

test('Git rejects option injection, revision syntax and unsafe pathspecs', () => {
  for (const rev of ['--output=x', 'a..b', 'x:y', '-x']) {
    assert.throws(() => validateRev(rev), { code: 'E064' });
  }
  for (const path of ['-x', ':glob', '/tmp', 'a/../b']) {
    assert.throws(() => validatePathspec(path), { code: 'E064' });
  }
});

test('five read-only modes, literal rename paths, untracked additions and hunk caps', async t => {
  const { root, base, head, homedir } = repository(t);
  const before = snapshot(root);
  const facts = await repoFacts(root);
  assert.equal(facts.branch, 'main');
  assert.equal(facts.commit, head);
  assert.equal(facts.dirty, true);
  for (const options of [{ mode: 'range', base, head }, { mode: 'commit', head }]) {
    const changed = await listChanges(root, { ...options, homedir });
    assert.deepEqual(changed, [{
      path: 'new name', oldPath: 'old name', status: 'renamed', added: 0, removed: 0, binary: false
    }]);
  }
  const staged = await listChanges(root, { mode: 'staged', homedir });
  assert.deepEqual(staged.map(file => file.path), ['staged']);
  const unstaged = await listChanges(root, { mode: 'unstaged', homedir });
  assert.deepEqual(unstaged.map(file => file.path), ['work']);
  await assert.rejects(listChanges(root, { mode: 'range', base, mergeBase: true, homedir }), { code: 'E064' });
  const options = { mode: 'working', homedir };
  const files = await listChanges(root, options);
  assert.deepEqual(files.map(file => [file.path, file.added]), [['staged', 1], ['work', 2], ['extra', 1]]);
  assert.deepEqual(files.filter(file => file.untracked).map(file => file.path), ['extra']);
  const [cached, work, extra] = await diffFiles(root, options, { maxLinesPerFile: 2 });
  assert.equal(cached.hunks[0].lines[0].s, 'cached');
  assert.equal(work.truncated, true);
  assert.deepEqual(work.hunks[0].lines, [
    { t: ' ', old: 1, new: 1, s: 'first' }, { t: '+', new: 2, s: 'second' }
  ]);
  assert.equal(extra.untracked, true);
  assert.deepEqual(extra.hunks[0].lines, [{ t: '+', new: 1, s: 'added' }]);
  assert.deepEqual(snapshot(root), before);
});

test('risky local config needs an explicit override and leaves all bytes intact', async t => {
  const { root, homedir } = repository(t);
  writeFileSync(join(root, '.git/config'), '[core]\n\tfsmonitor = false\n');
  const before = snapshot(root);
  assert.deepEqual(await localConfigRisks(root), ['core.fsmonitor']);
  await assert.rejects(listChanges(root, { homedir }), { code: 'E062' });
  await assert.rejects(diffFiles(root, { homedir }), { code: 'E062' });
  assert.equal((await diffFiles(root, { homedir, trustRepoConfig: true })).length, 3);
  assert.deepEqual(snapshot(root), before);
});

test('worktree configuration and its fsmonitor are both detected before reading changes', async t => {
  const { root, homedir } = repository(t);
  appendFileSync(join(root, '.git/config'), '[extensions]\nworktreeConfig = true\n');
  writeFileSync(join(root, '.git/config.worktree'), '[core]\nfsmonitor = false\n');
  assert.deepEqual(await localConfigRisks(root), ['extensions.worktreeconfig', 'core.fsmonitor']);
  await assert.rejects(listChanges(root, { homedir }), { code: 'E062' });
});

test('commit mode refuses signature helpers and never runs one even with trusted config', async t => {
  const signature = ['gpgsig -----BEGIN ', 'PGP SIGNATURE-----\n \n Fake\n -----END ', 'PGP SIGNATURE-----\n'].join('');
  const { root, base, homedir } = repository(t, signature);
  const helper = join(root, '.git', 'fake-gpg.cjs');
  writeFileSync(helper, "#!/usr/bin/env node\nrequire('node:fs').writeFileSync(__filename + '.ran', 'called');\n",
    { mode: 0o700 });
  appendFileSync(join(root, '.git/config'),
    '[log]\nshowSignature = true\n[gpg]\nprogram = ' + JSON.stringify(helper) + '\n');
  assert.deepEqual(await localConfigRisks(root), ['log.showsignature', 'gpg.program']);
  const options = { mode: 'commit', head: base, homedir };
  await assert.rejects(diffFiles(root, options), { code: 'E062' });
  const trusted = { ...options, trustRepoConfig: true };
  assert.deepEqual((await listChanges(root, trusted)).map(file => file.path), ['old name', 'work']);
  const files = await diffFiles(root, trusted);
  assert.deepEqual(files[0].hunks[0].lines, [{ t: '+', new: 1, s: 'rename me' }]);
  assert.equal(existsSync(helper + '.ran'), false);
});
