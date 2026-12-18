import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseArgs } from '../../scripts/lib/args.mjs';
import { scanCodeFile } from '../../scripts/lib/codescan.mjs';
import { UsageError } from '../../scripts/lib/errors.mjs';
import { texToMathTree } from '../../scripts/lib/math.mjs';
import { openInBrowser } from '../../scripts/lib/open.mjs';
import { formatRepoMap, repoMap } from '../../scripts/lib/repo-map.mjs';

test('arguments accept both value forms and reject unknown, missing and repeated options', () => {
  const schema = { flags: ['json'], values: ['out'], aliases: { o: 'out' } };
  assert.deepEqual(parseArgs(['--out=a', '--json', '--', '-x'], schema),
    { _: ['-x'], out: 'a', json: true });
  assert.deepEqual(parseArgs(['file', '-o', 'b'], schema), { _: ['file'], out: 'b' });
  for (const args of [['--missing'], ['--out'], ['--out', '--json'], ['-o', 'a', '--out=b']]) {
    assert.throws(() => parseArgs(args, schema), UsageError);
  }
});

test('Temml emits a fraction tree and only approved MathML survives conversion', () => {
  const fraction = texToMathTree('\\frac{1}{x}');
  assert.equal(fraction.ok, true);
  assert.equal(fraction.mml.children[0].tag, 'mfrac');
  assert.equal(texToMathTree('\\frac{').ok, false);
  const tags = new Set(('math mrow mi mn mo mtext mspace mfrac msqrt mroot msup msub msubsup ' +
    'munder mover munderover mtable mtr mtd mstyle mpadded mphantom menclose semantics annotation').split(' '));
  const attrs = new Set('mathvariant display displaystyle scriptlevel lspace rspace stretchy fence separator columnalign'.split(' '));
  function check(node) {
    if (typeof node.text === 'string') return assert.deepEqual(Object.keys(node), ['text']);
    assert.ok(tags.has(node.tag));
    for (const [key, value] of Object.entries(node.attrs)) {
      if (key === 'class') assert.match(value, /^tml-[\w-]+(?: tml-[\w-]+)*$/);
      else assert.ok(attrs.has(key));
    }
    node.children.forEach(check);
  }
  check(fraction.mml);
  for (const tex of ['\\sqrt{x}', '\\color{red}{x}', '\\href{https://example.org}{x}', '\\includegraphics{x}']) {
    const result = texToMathTree(tex);
    if (result.ok) check(result.mml);
    else assert.equal(typeof result.error, 'string');
  }
});

test('code scan distinguishes identifiers, comments, regular expressions and URL literals', () => {
  const text = [
    '// fetch("https://example.org")', 'const s = "fetch"; /* document */',
    'const re = /fetch/;', 'fetch("https://example.org")', 'const t = \x60window \x24{document}\x60;'
  ].join('\n');
  const hits = scanCodeFile(text);
  assert.deepEqual(hits.map(({ line, kind }) => [line, kind]), [[4, 'identifier'], [4, 'url'], [5, 'identifier']]);
  assert.equal(hits[0].token, 'fetch');
});

test('code scan reports escaped identifiers and worker globals outside literal text', () => {
  const code = [
    '// \\u0061', 'const re = /\\w+/; /* \\ */', 'const t = \x60\\n\x60;',
    '// comment\u2028f\\u0065tch(x)', 'self.fetch(x)'
  ].join('\n');
  assert.deepEqual(scanCodeFile(code), [
    { line: 5, kind: 'escape', token: 'escape' },
    { line: 6, kind: 'identifier', token: 'self' },
    { line: 6, kind: 'identifier', token: 'fetch' }
  ]);
});

test('code scan decodes escapes before testing URL and encoded string literals', () => {
  const code = [
    '"\\x68ttps://example.test/a"', '\x60\\u{68}tt\\u0070s\\://example.test/b\x60',
    '"' + '\\x61'.repeat(201) + '"', '"' + '\\u{7a}'.repeat(201) + '"'
  ].join(';\n');
  assert.deepEqual(scanCodeFile(code).map(hit => hit.kind), ['url', 'url', 'hex', 'base64']);
});

test('repository map respects Git ignores and counts denied files without exposing names', async t => {
  const root = mkdtempSync(join(tmpdir(), 'vx-map-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ['.git/refs', '.git/objects', 'src']) mkdirSync(join(root, name), { recursive: true });
  writeFileSync(join(root, '.git/HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(root, '.gitignore'), 'ignored\n');
  for (const name of ['src/file.js', 'ignored', '.env.local']) writeFileSync(join(root, name), 'dummy');
  const map = await repoMap(root, { homedir: join(root, 'fake-home') });
  assert.equal(map.totals.denied, 1);
  assert.doesNotMatch(JSON.stringify(map), /ignored|\.env\.local/);
  assert.match(formatRepoMap(map), /file\.js/);
  assert.deepEqual(map.tree.find(entry => entry.name === 'src').extensions, ['js']);
});

test('opening is skipped before inspecting the file in a sandbox', async () => {
  assert.deepEqual(await openInBrowser(null, { env: { CODEX_SANDBOX: 'seatbelt' } }),
    { opened: false, reason: 'sandbox' });
});
