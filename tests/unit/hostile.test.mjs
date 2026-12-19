import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cited, malformed } from '../fixtures/stress/malformed.mjs';

const cli = fileURLToPath(new URL('../../scripts/vx.mjs', import.meta.url));

function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-hostile-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const spec = join(dir, 'input.vx.json');
  const root = join(dir, 'repo');
  const html = join(dir, 'output.html');
  const env = {
    HOME: dir, USERPROFILE: dir, XDG_CONFIG_HOME: dir, APPDATA: dir, VISUAL_EXPLAIN_HOME: join(dir, 'library'),
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1'
  };
  mkdirSync(root);

  function run(command, json, ...args) {
    writeFileSync(spec, json);
    if (command === 'render') args.push('--out', html);
    // A node:test timer cannot interrupt synchronous validation or JSON parsing.
    const start = performance.now();
    const result = spawnSync(process.execPath, [cli, command, spec, '--json', ...args], {
      cwd: dir, env, encoding: 'utf8', timeout: 5000, killSignal: 'SIGKILL'
    });
    const elapsed = performance.now() - start;
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr);
    assert.ok(elapsed <= 5000, command + ' took ' + elapsed + ' ms');
    assert.doesNotMatch(result.stderr, /E000|uncaught|unhandled|\n\s+at /i);
    return { status: result.status, data: JSON.parse(result.stdout) };
  }
  const render = path => run('render', JSON.stringify(cited(path)), '--root', root);
  return { dir, root, html, env, run, render };
}

for (const [name, generate, code] of malformed) {
  for (const command of ['validate', 'render']) {
    test(command + ' refuses ' + name + ' within five seconds', t => {
      const { run, html } = fixture(t);
      const { status, data } = run(command, generate());
      assert.equal(data.ok, false);
      assert.equal(status, data.error?.code === 'E_USAGE' ? 64 : 1);
      const findings = data.findings ?? [data.error];
      assert.ok(findings.every(f => f.code !== 'E000'), JSON.stringify(findings.slice(0, 3)));
      assert.ok(findings.some(f => code ? f.code === code : /^(E\d{3}|E_USAGE)$/.test(f.code)),
        JSON.stringify(findings.slice(0, 3)));
      assert.ok(!existsSync(html));
    });
  }
}

for (const [path, code] of [
  ['../outside.txt', 'E052'], ['escape.txt', 'E052'], ['.env', 'E052'], ['ignored.txt', 'E056']
]) {
  test('render refuses cited ' + path + ' with ' + code, t => {
    const { dir, root, env, render, html } = fixture(t);
    const file = path === 'escape.txt' ? '../outside.txt' : path;
    writeFileSync(join(root, file), 'first\nrestricted\n');
    if (path === 'escape.txt') symlinkSync(join(dir, 'outside.txt'), join(root, path));
    if (path === 'ignored.txt') {
      execFileSync('git', ['init', '-q', '--template='], { cwd: root, env });
      writeFileSync(join(root, '.gitignore'), 'ignored.txt\n');
    }
    const { status, data } = render(path);
    assert.equal(status, 1);
    assert.equal(data.error.code, code);
    assert.ok(!existsSync(html));
  });
}

test('render masks a token on the cited line in the complete HTML file', t => {
  const { root, render, html } = fixture(t);
  const secret = 'ghp_' + 'bR4zY9xN7uC2'.repeat(3);
  writeFileSync(join(root, 'example.js'), '// visible-neighbor\nconst value = "' + secret + '";\n');
  const { status, data } = render('example.js');
  assert.equal(status, 0);
  const bytes = readFileSync(html);
  assert.ok(bytes.includes('visible-neighbor'));
  assert.ok(data.redactions.some(r => r.rule === 'github'));
  assert.equal(bytes.includes(secret), false);
});
