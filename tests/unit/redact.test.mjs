import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redactDiff, redactJson, redactText, scanInvisible } from '../../scripts/lib/redact.mjs';

const identity = { homedir: '/fake/home', username: 'fake-user', hostname: 'fake-host' };
const code = { ...identity, path: 'src/db.py' };
const fake = 'NotReal'.repeat(6);
const short = ['a', 'bc'].join('');
const marker = '«redacted»';
const headerNames = ['Authorization', 'Proxy-Authorization', 'Cookie', 'Set-Cookie', 'X-Api-Key', 'X-Auth-Token'];

function addedDiffText(input, options) {
  const lines = input.split('\n').map(s => ({ t: '+', s }));
  const file = { path: options.path ?? 'config', status: 'added', hunks: [{ lines }] };
  return redactDiff([file], identity).value[0].hunks[0].lines.map(line => line.s).join('\n');
}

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
    ['ey', 'J', fake, '.', fake, '.', fake], ['-u ', 'demo:', fake],
    ['41', '11'.repeat(7)], ['GB', '82', 'WEST', '123456', '98765432']
  ];
  for (const [index, pieces] of samples.entries()) {
    const token = pieces.join('');
    const result = redactText(token, identity);
    assert.ok(result.text === marker, 'unmasked sample ' + index);
    assert.ok(result.hits.length > 0 && !JSON.stringify(result).includes(token), 'report ' + index);
  }
});

test('masking keeps keys, separators, spacing and quotes', () => {
  const cases = [
    ['dbPassword = "', '"'], ['DB_PASSWORD='], ['password: '], ['Authorization: '],
    ['Server=db;Password=', ';Database=app'], ['password = "', '"'], ['api_key: "', '"'],
    ['AccountKey=', '', fake + '=='], ['sig='], ['X-Amz-Signature='],
    ['Authorization\t:\t"', '"  '], ['"client_secret": \'', "'"],
    ['-H "Authorization: ', '"', 'Bearer ' + fake], ['Proxy-Authorization: ', '', 'Bearer ' + fake]
  ];
  for (const [prefix, suffix = '', secret = fake] of cases) {
    const result = redactText(prefix + secret + suffix, identity);
    assert.equal(result.text, prefix + marker + suffix);
    assert.equal(JSON.stringify(result).includes(fake), false);
  }
});

test('strict mode masks short values except literals and references', () => {
  const values = [short, ['hun', 'ter'].join(''), short + '123', 'x'];
  const prefixes = ['password = ', 'PASSWORD=', 'token: ', 'api_key='];
  const unchanged = ['password: ${DB_PASSWORD}', 'debug = true', 'password = false', 'pwd=none',
    'secret=$(lookup)', 'token={{value}}', 'token=off', 'password='].join('\n');
  const text = prefixes.map((key, i) => key + values[i]).join('\n') + '\n' + unchanged;
  const expected = prefixes.map(key => key + marker).join('\n') + '\n' + unchanged;
  for (const options of [identity, { ...identity, path: 'config/app.ini' }, { ...code, strict: true }]) {
    const result = redactText(text, options);
    assert.deepEqual(result, { text: expected, hits: [{ kind: 'assignment', count: 4 }] });
  }
});

test('only whole literals and complete references are exempt from masking', () => {
  const kept = ['${NAME}', '$NAME', '%NAME%', '$(lookup name)', '{{ name }}', 'true', 'OFF'];
  const masked = ['${NAME:-x}', '${NAME-x}', '${NAME:=x}', '${NAME}x', '$NAME/x'];
  for (const value of [...kept, ...masked]) {
    const expected = kept.includes(value) ? value : marker;
    assert.equal(redactText('password=' + value, identity).text, 'password=' + expected);
    for (const options of [identity, code]) {
      assert.equal(redactText('password="' + value + '"', options).text, 'password="' + expected + '"');
      assert.equal(redactText('user=x&password=' + value, options).text, 'user=x&password=' + expected);
    }
  }
});

test('reference exemptions respect environment name case and quoting', () => {
  const masked = [
    ["password: '", ['$', 'ecret', 'Pass'].join(''), "'"],
    ['token = "', '$(' + 'not-a-command', '"'],
    ['secret: ', '$' + 'lowercase', ''],
    ["password: '", '${DB_PASSWORD}', "'"]
  ];
  const kept = ['password: ${DB_PASSWORD}', 'password: "$DB_PASSWORD"', 'token: {{ vault.token }}'];
  for (const options of [identity, code]) {
    for (const [prefix, value, suffix] of masked) {
      assert.equal(redactText(prefix + value + suffix, options).text, prefix + marker + suffix);
    }
    for (const line of kept) assert.equal(redactText(line, options).text, line);
  }
});

test('headers mask the entire value, including all cookie pairs', () => {
  const pairs = 'lang=en;sid=' + fake;
  const cases = [
    ['Cookie: ', pairs, ''],
    ['Set-Cookie: ', 'a=1; sid=' + fake + '; Path=/', ''],
    ['Cookie: ', '"lang=en", sid=' + fake, ''],
    ['+  cOoKiE: ', pairs, ''],
    ['-H "Cookie: ', pairs, '"'],
    ['"Cookie: ', 'lang="en";sid=' + fake, '"'],
    ['"Cookie": "', pairs, '",'],
    ['headers["Authorization"] = "', 'Bearer ' + fake, '";']
  ];
  for (const [prefix, value, suffix] of cases) {
    const result = redactText(prefix + value + suffix, code);
    assert.equal(result.text, prefix + marker + suffix);
    assert.deepEqual(result.hits, [{ kind: 'header', count: 1 }]);
  }
});

test('template literals mask through the closing backtick in code and added diff lines', () => {
  const options = { ...identity, path: 'src/a.js' };
  const input = ['password = `' + fake, fake + '\\`' + fake, fake + '`;', 'keep()'].join('\n');
  const expected = ['password = `' + marker, marker, marker + '`;', 'keep()'].join('\n');
  assert.equal(redactText(input, options).text, expected);
  assert.equal(addedDiffText(input, options), expected);
});

test('generated assignment matrix masks every secret fragment in text and added diff lines', t => {
  const keys = ['password', 'DB_PASSWORD', 'dbPassword', 'client_secret', 'api_key', 'apiToken'];
  const separators = ['=', ' = ', ': '];
  const modes = [identity, { ...identity, path: 'src/a.py' }];
  const skipped = { multiline: 0, codeToken: 0, codeBlock: 0 };
  let tested = 0;

  function check(input, options, secret, key, label) {
    const diff = addedDiffText(input, options);
    for (const [carrier, output] of [['text', redactText(input, options).text], ['diff', diff]]) {
      const description = label + ' ' + carrier;
      assert.ok(output.includes(key), description);
      // Every longer fragment contains a four-character window.
      for (let i = 0; i <= secret.length - 4; i++) {
        assert.ok(!output.includes(secret.slice(i, i + 4)), description);
      }
      tested++;
    }
  }

  for (const joiner of ['', '&', ',', '#', '?', '"', ' ', '\n']) {
    const secret = ['Fake17', 'Bogus42'].join(joiner);
    const double = secret.replaceAll('"', '\\"');
    const threeLines = joiner === '\n' ? '\n' + secret : '\n' + secret + '\n';
    const styles = {
      plain: secret,
      double: '"' + double + '"',
      single: "'" + secret + "'",
      header: '"Cookie: lang=en;sid=' + double + ';Path=/"',
      open: '"' + double,
      triple: '"""' + secret + '"""',
      multiline: '"""' + threeLines + '"""',
      template: '`' + threeLines + '`',
      openTemplate: '`' + threeLines,
      yaml: '|\n  ' + secret.replaceAll('\n', '\n  ')
    };
    for (const options of modes) {
      if (joiner !== '\n') {
        const pairs = 'lang=en;sid=' + double + ';Path=/';
        for (const key of headerNames) {
          const inputs = [
            key + ': ' + pairs,
            '"' + key + '": "' + pairs + '"',
            'headers["' + key + '"] = "' + pairs + '"'
          ];
          for (const input of inputs) {
            check(input, options, secret, key, JSON.stringify([input, options.path ?? 'strict']));
          }
        }
      }
      for (const [style, value] of Object.entries(styles)) {
        for (const key of keys) {
          for (const separator of separators) {
            // Each skip accounts for both carriers. A literal newline only
            // fits a multiline style. In code the bare | is a one-byte token.
            if (joiner === '\n' && !['multiline', 'template', 'openTemplate', 'yaml'].includes(style)) skipped.multiline += 2;
            else if (options.path && style === 'plain' && /[ ,]/.test(secret)) skipped.codeToken += 2;
            else if (options.path && style === 'yaml') skipped.codeBlock += 2;
            else {
              const label = JSON.stringify([joiner, key, separator, style, options.path ?? 'strict']);
              check(key + separator + value, options, secret, key, label);
            }
          }
        }
      }
    }
  }
  t.diagnostic(tested + ' tested, skipped ' + JSON.stringify(skipped));
});

test('code assignments recognize embedded names, auth parts and single-token plain values', () => {
  const names = ['dbPassword', 'DB_PASSWORD', 'client_secret', 'apiToken', 'X-Api-Key',
    'awsSecretAccessKey', 'basicAuth', 'auTh', 'auth_token', 'serviceCredential', 'accessKey', 'private_key'];
  for (const name of names) {
    assert.equal(redactText(name + ' = "' + short + '"', code).text, name + ' = "' + marker + '"', name);
  }
  const digit = ['fake', '0000'].join('');
  const long = 'fake'.repeat(5);
  const masked = ['DB_PASSWORD=' + digit, 'client_secret: ' + long, 'auth=' + digit];
  assert.equal(redactText(masked.join('\n'), code).text,
    ['DB_PASSWORD=' + marker, 'client_secret: ' + marker, 'auth=' + marker].join('\n'));
  const text = ['connect(host=h, password=pwd)', 'password: string', 'token = getToken()', 'const password = userInput;',
    'author = "Jane"', 'authorize = "fake"', 'password=undefined', 'pwd=' + digit.slice(1),
    'token=' + long.slice(1), 'token=' + digit + ' words', 'password=' + digit + ';'].join('\n');
  assert.deepEqual(redactText(text, code), { text, hits: [] });
  assert.deepEqual(redactText(text, { ...identity, strict: false }), { text, hits: [] });
  assert.equal(redactText('password = "' + short + '"', code).text, 'password = "' + marker + '"');
});

test('joined pairs and exact AWS keys bypass code heuristics', () => {
  const connection = 'Server=db;Password=' + [short, 'sample, with space'].join('&') + ';Database=app;opt.id=7';
  const input = [
    'dsn = "Server=db;Password=' + short + ';Database=app"',
    'https://example.test/login?user=a&password=' + short,
    '?apiToken=' + short + '&user=x', 'client_secret=' + short + ';user=x',
    'aws_secret_access_key = ' + 'fake'.repeat(10), 'aws_session_token=' + short
  ].join('\n');
  for (const options of [identity, code]) {
    assert.equal(redactText(connection, options).text, 'Server=db;Password=' + marker + ';Database=app;opt.id=7');
    const result = redactText(input, options);
    assert.equal(result.text, input.replaceAll(short, marker).replace('fake'.repeat(10), marker));
    assert.equal(JSON.stringify(result).includes(short), false);
    assert.equal(JSON.stringify(result).includes('fake'), false);
  }
  const text = 'password=' + short + ';\n;password=' + short + '\nuser=a&password = ' + short;
  assert.deepEqual(redactText(text, code), { text, hits: [] });
});

test('URL redaction keeps scheme and host, exempts git and masks query e-mail addresses', () => {
  assert.equal(redactText('postgres://admin:pa#ss?word@db.test/app', identity).text,
    'postgres://' + marker + '@db.test/app');
  const prefix = 'custom+sql://';
  const suffix = '@db.example.test/path';
  for (const info of ['test:' + fake, 'token:' + fake, 'Cookie:' + fake, ':' + fake, 'fake'.repeat(4), short.repeat(2)]) {
    const result = redactText(prefix + info + suffix, identity);
    assert.deepEqual(result, { text: prefix + marker + suffix, hits: [{ kind: 'url-credentials', count: 1 }] });
    assert.equal(JSON.stringify(result).includes(info), false);
  }
  const text = 'ssh://git@github.com/x/y git+ssh://git@host/x git@github.com:org/repo.git';
  assert.deepEqual(redactText(text, identity), { text, hits: [] });
  const query = 'https://example.test/a?to=';
  const result = redactText(query + 'jane.roe' + '@example.test', identity);
  assert.deepEqual(result, { text: query + marker, hits: [{ kind: 'email', count: 1 }] });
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
  assert.deepEqual(redactText(text, code), { text, hits: [] });
  const log = redactText('/fake/home/log fake-user fake-host demo' + '@invalid.test', identity);
  assert.equal(log.text, '~/log «user» «host» ' + marker);
});

test('headers and all diff line types are scanned, denied files have no hunks', () => {
  const headers = headerNames.map(name => name + ': ' + fake).join('\n');
  const report = redactText(headers, identity);
  assert.equal(report.text, headerNames.map(name => name + ': ' + marker).join('\n'));
  assert.deepEqual(report.hits, [{ kind: 'header', count: headerNames.length }]);
  const lines = ['-', '+', ' '].map(t => ({ t, s: ['gl', 'pat-', fake].join('') }));
  const file = { path: 'lib.js', status: 'modified', stats: { added: 1, removed: 1 }, hunks: [{ lines }] };
  const result = redactDiff([file, { ...file, path: '.env' }], identity);
  assert.equal(JSON.stringify([result, report]).includes(fake), false);
  assert.deepEqual(result.value[0].hunks[0].lines.map(line => line.s), Array(3).fill(marker));
  assert.equal(result.value[1].withheld, true);
  assert.equal('hunks' in result.value[1], false);
});

test('diff mode follows each file path while reporting paths in the original array', () => {
  const line = { t: '+', s: 'password = ' + short };
  const files = ['src/db.py', 'config/app.ini'].map(path => ({ path, status: 'modified', hunks: [{ lines: [line] }] }));
  const result = redactDiff(files, identity);
  assert.deepEqual(result.value[0].hunks[0].lines[0], line);
  assert.equal(result.value[1].hunks[0].lines[0].s, 'password = ' + marker);
  assert.deepEqual(result.masked, ['$[1].hunks[0].lines[0].s']);
  assert.deepEqual(result.hits, [{ kind: 'assignment', count: 1 }]);
});

test('invisible characters report UTF-16 offsets and lines except a leading BOM', () => {
  assert.deepEqual(scanInvisible('\uFEFFa\u202E\n\u{E0001}\uFEFF'), [
    { index: 2, line: 1, codePoint: 'U+202E' }, { index: 4, line: 2, codePoint: 'U+E0001' },
    { index: 6, line: 2, codePoint: 'U+FEFF' }
  ]);
  assert.equal(scanInvisible('\u2066\u200D\u2060\u00AD').length, 4);
});
