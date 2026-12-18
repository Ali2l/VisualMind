import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redactDiff, redactJson, redactText, scanInvisible } from '../../scripts/lib/redact.mjs';

const identity = { homedir: '/fake/home', username: 'fake-user', hostname: 'fake-host' };
const fake = 'NotReal'.repeat(6);
const marker = '«redacted»';

test('fake credentials, payment numbers and key blocks are removed without disclosing matches', () => {
  const samples = [
    ['-----BEGIN ', 'PRIVATE KEY-----\n', fake, '\n-----END ', 'PRIVATE KEY-----'],
    ['AK', 'IA', 'FAKE'.repeat(4)], ['AS', 'IA', 'FAKE'.repeat(4)],
    ['github_', 'pat_', fake], ...[...'opusr'].map(c => ['gh', c, '_', fake]),
    ['gl', 'pat-', fake], ['np', 'm_', fake], ['py', 'pi-', fake],
    ...[...'abps'].map(c => ['xox', c, '-', fake]), ['x', 'app-', fake],
    ['https://hooks.', 'slack.com/services/', 'TFAKE/BFAKE/', fake],
    ['sk_', 'live_', fake], ['rk_', 'live_', fake], ['wh', 'sec_', fake],
    ['sk', '-', fake], ['sk-', 'proj-', fake], ['sk-', 'ant-', fake],
    ['AI', 'za', fake], ['ya', '29.', fake], ['GO', 'CSPX-', fake],
    ['S', 'G.', fake, '.', fake], ['h', 'f_', fake], ['dop_', 'v1_', fake],
    ['ts', 'key-', fake], ['AGE-SECRET-', 'KEY-1', fake.toUpperCase()],
    ['ey', 'J', fake, '.', fake, '.', fake], ['Account', 'Key=', fake, '=='],
    ['si', 'g=', fake], ['X-Amz-', 'Signature=', fake], ['-u ', 'demo:', fake],
    ['pass', 'word = "', fake, '"'],
    ['api_', 'key: "', fake, '"'], ['41', '11'.repeat(7)], ['GB', '82', 'WEST', '123456', '98765432']
  ];
  for (const [index, pieces] of samples.entries()) {
    const token = pieces.join('');
    const result = redactText(token, identity);
    assert.ok(result.text === marker, 'unmasked sample ' + index);
    assert.ok(result.hits.length > 0 && !JSON.stringify(result).includes(token), 'report ' + index);
  }
});

test('assignments recognize embedded names, auth parts and single-token plain values', () => {
  const names = ['dbPassword', 'DB_PASSWORD', 'client_secret', 'apiToken', 'X-Api-Key',
    'awsSecretAccessKey', 'basicAuth', 'auTh', 'auth_token', 'serviceCredential', 'accessKey', 'private_key'];
  for (const name of names) {
    assert.equal(redactText(name + ' = "fake"', identity).text, marker, name);
  }
  const digit = ['fake', '0000'].join('');
  const long = 'fake'.repeat(5);
  const masked = ['DB_PASSWORD=' + digit, 'client_secret: ' + long, 'auth=' + digit];
  assert.equal(redactText(masked.join('\n'), identity).text, masked.map(() => marker).join('\n'));
  const text = ['password: string', 'token = getToken()', 'const password = userInput;',
    'author = "Jane"', 'authorize = "fake"', 'password=undefined', 'pwd=' + digit.slice(1),
    'token=' + long.slice(1), 'token=' + digit + ' words', 'password=' + digit + ';'].join('\n');
  assert.deepEqual(redactText(text, identity), { text, hits: [] });
});

test('URL redaction keeps the scheme and host, and leaves short SSH usernames alone', () => {
  const prefix = 'custom+sql://';
  const suffix = '@db.example.test/path';
  for (const info of ['test:' + fake, 'token:' + fake, 'Cookie:' + fake, ':' + fake, 'fake'.repeat(4)]) {
    assert.equal(redactText(prefix + info + suffix, identity).text, prefix + marker + suffix);
  }
  const text = 'ssh://git@github.com/x/y';
  assert.deepEqual(redactText(text, identity), { text, hits: [] });
});

test('basis controls structural masking, with sanitized paths for keys and leaves', () => {
  const token = ['gh', 'p_', fake].join('');
  const input = { events: [{ clientSecret: 'sample', api_key: token }], [token]: 'note' };
  const derived = redactJson(input, { ...identity, basis: 'code-derived' });
  const example = redactJson(input, { ...identity, basis: 'illustrative' });
  assert.equal(derived.value.events[0].clientSecret, marker);
  assert.ok(derived.masked.includes('$.events[0].clientSecret'));
  assert.equal(example.value.events[0].clientSecret, 'sample');
  assert.equal(example.value.events[0].api_key, marker);
  assert.equal(JSON.stringify([derived, example]).includes(token), false);
  const text = 'ordinary prose and code: const token = parse(input); demo@example.org';
  assert.deepEqual(redactText(text, identity), { text, hits: [] });
  const log = redactText('/fake/home/log fake-user fake-host demo' + '@invalid.test', identity);
  assert.equal(log.text, '~/log «user» «host» ' + marker);
});

test('headers and all diff line types are scanned, denied files have no hunks', () => {
  const names = ['Authorization', 'Cookie', 'Set-Cookie', 'X-Api-Key'];
  const headers = names.map(name => name + ': ' + fake).join('\n');
  const report = redactText(headers, identity);
  assert.equal(report.text, names.map(name => name + ': ' + marker).join('\n'));
  assert.deepEqual(report.hits, [{ kind: 'header', count: 4 }]);
  const lines = ['-', '+', ' '].map(t => ({ t, s: ['gl', 'pat-', fake].join('') }));
  const file = { path: 'lib.js', status: 'modified', stats: { added: 1, removed: 1 }, hunks: [{ lines }] };
  const result = redactDiff([file, { ...file, path: '.env' }], identity);
  assert.equal(JSON.stringify([result, report]).includes(fake), false);
  assert.deepEqual(result.value[0].hunks[0].lines.map(line => line.s), Array(3).fill(marker));
  assert.equal(result.value[1].withheld, true);
  assert.equal('hunks' in result.value[1], false);
});

test('invisible characters report UTF-16 offsets and lines except a leading BOM', () => {
  assert.deepEqual(scanInvisible('\uFEFFa\u202E\n\u{E0001}\uFEFF'), [
    { index: 2, line: 1, codePoint: 'U+202E' }, { index: 4, line: 2, codePoint: 'U+E0001' },
    { index: 6, line: 2, codePoint: 'U+FEFF' }
  ]);
  assert.equal(scanInvisible('\u2066\u200D\u2060\u00AD').length, 4);
});
