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
  return redactDiff([file], options).value[0].hunks[0].lines.map(line => line.s).join('\n');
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

test('masking keeps keys, separators and spacing up to the value', () => {
  const cases = [
    ['dbPassword = ', '"' + fake + '"'], ['DB_PASSWORD='], ['password: '], ['Authorization: '],
    ['Server=db;Password=', fake + ';Database=app'], ['password = ', '"' + fake + '"'],
    ['api_key: ', '"' + fake + '"'], ['AccountKey=', fake + '=='], ['sig='], ['X-Amz-Signature='],
    ['Authorization\t:\t', '"' + fake + '"  '], ['"client_secret": ', "'" + fake + "'"],
    ['-H "Authorization: ', 'Bearer ' + fake + '"'], ['Proxy-Authorization: ', 'Bearer ' + fake]
  ];
  for (const [prefix, value = fake] of cases) {
    const result = redactText(prefix + value, identity);
    assert.equal(result.text, prefix + marker);
    assert.equal(JSON.stringify(result).includes(fake), false);
  }
});

test('strict mode masks short values except literals and references', () => {
  const values = [short, ['hun', 'ter'].join(''), short + '123', 'x'];
  const prefixes = ['password = ', 'PASSWORD=', 'token: ', 'api_key='];
  const unchanged = ['password: ${DB_PASSWORD}', 'debug = true', 'password = false', 'pwd=none',
    'token={{value}}', 'token=off', 'password='].join('\n');
  const text = prefixes.map((key, i) => key + values[i]).join('\n') + '\n' + unchanged;
  const expected = prefixes.map(key => key + marker).join('\n') + '\n' + unchanged;
  for (const options of [identity, { ...identity, path: 'config/app.ini' }, { ...code, strict: true }]) {
    const result = redactText(text, options);
    assert.deepEqual(result, { text: expected, hits: [{ kind: 'assignment', count: 4 }] });
  }
});

test('only whole literals and complete references are exempt from masking', () => {
  const kept = ['${NAME}', '$NAME', '%NAME%', '{{ name }}', '{{ vault.key_2 }}', 'true', 'OFF'];
  const masked = ['${NAME:-x}', '${NAME-x}', '${NAME:=x}', '${NAME}x', '$NAME/x',
    '$(lookup)', '$(lookup name)', '{{ name | filter }}', '{{ call() }}', '{{ name\t}}'];
  for (const value of [...kept, ...masked]) {
    const expected = kept.includes(value) ? value : marker;
    assert.equal(redactText('password=' + value, identity).text, 'password=' + expected);
    for (const options of [identity, code]) {
      const quoted = 'password="' + value + '"';
      assert.equal(redactText(quoted, options).text, kept.includes(value) ? quoted : 'password=' + marker);
      assert.equal(redactText('user=x&password=' + value, options).text, 'user=x&password=' + expected);
    }
  }
});

test('reference exemptions respect environment name case and quoting', () => {
  const masked = [
    ['password: ', ["'$", 'ecret', "Pass'"].join('')],
    ['token = ', '"$(' + 'not-a-command"'],
    ['token = ', '"$(lookup " + "' + fake + '" + ")"'],
    ['password = ', '"{{ start" + "' + fake + '" + "}}"'],
    ['secret: ', '$' + 'lowercase'],
    ['password: ', "'${DB_PASSWORD}'"]
  ];
  const kept = ['password: ${DB_PASSWORD}', 'password: "$DB_PASSWORD"', 'token: {{ vault.token }}',
    'password: ${DB_PASSWORD},  ', 'token = "$NAME" ;', 'secret = false;'];
  for (const options of [identity, code]) {
    for (const [prefix, value] of masked) {
      assert.equal(redactText(prefix + value, options).text, prefix + marker);
    }
    for (const line of kept) assert.equal(redactText(line, options).text, line);
  }
});

test('headers mask the entire value, including all cookie pairs', () => {
  const pairs = 'lang=en;sid=' + fake;
  const cases = [
    ['Cookie: ', pairs],
    ['Set-Cookie: ', 'a=1; sid=' + fake + '; Path=/'],
    ['Cookie: ', '"lang=en", sid=' + fake],
    ['+  cOoKiE: ', pairs],
    ['-H "Cookie: ', pairs + '"'],
    ['"Cookie: ', 'lang="en";sid=' + fake + '"'],
    ['"Cookie": ', '"' + pairs + '",'],
    ['headers["Authorization"] = ', '"Bearer ' + fake + '";']
  ];
  for (const [prefix, value] of cases) {
    const result = redactText(prefix + value, code);
    assert.equal(result.text, prefix + marker);
    assert.deepEqual(result.hits, [{ kind: 'header', count: 1 }]);
  }
});

test('template literals mask through the closing backtick in code and added diff lines', () => {
  const options = { ...identity, path: 'src/a.js' };
  const input = ['password = `' + fake, fake + '\\`' + fake, fake + '`;', 'keep()'].join('\n');
  const expected = ['password = ' + marker, marker, marker, 'keep()'].join('\n');
  assert.equal(redactText(input, options).text, expected);
  assert.equal(addedDiffText(input, options), expected);
});

test('embedded headers, nested templates, Go raw strings and subscript assignments fail closed', () => {
  const cases = [
    ['a.py', 'request("Cookie: lang=en", password="""first\n' + fake + '\n""")',
      ['request("Cookie: ' + marker, marker, marker]],
    ['a.js', 'password = `a ${ `b` } c\n' + fake + '`', ['password = ' + marker, marker]],
    ['a.go', 'password := `' + short + '\\`\ntoken := `' + fake + '`', ['password := ' + marker, 'token := ' + marker]],
    ['a.py', 'config["password"] = "' + fake + '"', ['config["password"] = ' + marker]],
    ['a.py', "os.environ['DB_PASSWORD'] = '" + fake + "'", ["os.environ['DB_PASSWORD'] = " + marker]],
    ['a.js', '{ a: 1, "Cookie": "lang=en;sid=' + fake + '", b: 2 }', ['{ a: 1, "Cookie": ' + marker]],
    ['a.js', '"Authorization": "Bearer " + "' + fake + '"', ['"Authorization": ' + marker]]
  ];
  for (const [path, statement, masked] of cases) {
    const input = statement + '\nkeep()';
    const expected = [...masked, 'keep()'].join('\n');
    for (const options of [identity, { ...identity, path }]) {
      assert.equal(redactText(input, options).text, expected);
      assert.equal(addedDiffText(input, options), expected);
    }
  }
});

function checkStatements(cases) {
  for (const [statement, strictText, codeText = strictText] of cases) {
    const input = statement + '\nkeep()';
    for (const [options, masked] of [[identity, strictText], [code, codeText]]) {
      const expected = masked + '\nkeep()';
      assert.equal(redactText(input, options).text, expected);
      assert.equal(addedDiffText(input, options), expected);
    }
  }
}

test('only complete benign name parts excuse sensitive substrings', () => {
  const benign = ['passed', 'passes', 'passing', 'passage', 'passages', 'passenger', 'passengers', 'passive',
    'passion', 'passport', 'bypass', 'compass', 'secretary', 'secretaries', 'tokenizer', 'tokenize', 'tokenized',
    'tokenization', 'isPassing', 'PASSED_COUNT', 'my-compass', 'v2Tokenizer', 'bypassPassed'];
  const keys = ['pass', 'passwords', 'passwd', 'passphrase', 'db_pass', 'userPassword', 'PASSWORD2',
    'dbpassword', 'dbpass', 'session', 'sessionid', 'signature', 'cookies', 'tokens', 'refreshToken',
    'client-secret', 'apiKey', 'credentials', 'private_key', 'dsn', 'auth', 'sessionToken', 'apitoken',
    'storepass', 'keypass', 'requirepass', 'authpass', 'LDAPPASS', 'MONGOPASS', 'passwort', 'passwrd',
    'tokenstring', 'secretstring', 'TOKENPROD', 'passed_token', 'bypassSecret', 'passedPassword',
    'tokenPassed', 'passedAuth', 'passed2secret', 'client_secretary', 'bypassWord', 'bypassEcret',
    'unpassed', 'passengersx', 'tokenizers', 'secretaryship'];
  checkStatements([
    ...benign.map(key => [key + ' = "allowed"', key + ' = "allowed"']),
    ...keys.flatMap(key => [
      [key + ' = ' + fake, key + ' = ' + marker],
      [key + ': "' + short + '"', key + ': ' + marker],
      ['"' + key + '": "' + short + '"', '"' + key + '": ' + marker]
    ]),
    ['3 days passed: allowed', '3 days passed: allowed'],
    ['3 days passed: allowed, db_pass = "' + short + '"', '3 days passed: allowed, db_pass = ' + marker],
    ['passed: allowed, password = ' + short, 'passed: allowed, password = ' + marker]
  ]);
});

test('digits on either side of auth mark a name boundary in text and diffs', () => {
  const masked = ['DB_AUTH1', 'auth2', 'auth1Key', '2auth_key', 'app1authKey'];
  const readable = ['author', 'authority', 'oauthor'];
  for (const path of ['config/app.yaml', 'src/db.py', 'src/db.js']) {
    const options = { ...identity, path };
    for (const name of [...masked, ...readable]) {
      const prefix = path.endsWith('.yaml') ? name + ': ' : 'config["' + name + '"] = ';
      const input = prefix + '"' + short + '"';
      const expected = masked.includes(name) ? prefix + marker : input;
      assert.equal(redactText(input, options).text, expected, path + ' ' + name);
      assert.equal(addedDiffText(input, options), expected, path + ' ' + name);
    }
  }
});

test('prose and function signatures use the usual strict and code value rules', () => {
  checkStatements([
    ['cookies policy: enabled', 'cookies policy: enabled'],
    ['tokens used: 7702', 'tokens used: 7702'],
    ['In this session: we review changes', 'In this session: ' + marker, 'In this session: we review changes'],
    ['Function signature: add(x, y) -> int', 'Function signature: ' + marker, 'Function signature: add(x, y) -> int'],
    ['signature: (a, b) => number', 'signature: ' + marker, 'signature: (a, b) => number'],
    ['In this session: ' + fake, 'In this session: ' + marker],
    ['signature: ' + fake, 'signature: ' + marker],
    ['signature: f()\n    "' + short + '"', 'signature: ' + marker + '\n    ' + marker, 'signature: f()\n    ' + marker]
  ]);
});

test('complete Python headers leave ordinary statements readable but keep masking literals and secrets', () => {
  const header = 'async with x.session() as session:';
  const headers = ['with db() as session:', 'async with self.store._db.session() as session:',
    'for token in tokens:', 'async for x in session:', 'if token:', 'while self.token:',
    'def read(user: User) -> Token:', 'class Session:', 'except Error as token:', 'match session:', 'case token:'];
  const body = '\n    use(session)';
  const ordinary = header + '\n    result = await session.execute(query)\n    return result';
  const hidden = '\n    ' + marker;
  checkStatements([
    ...headers.map(header => [header + body, header + body]),
    [ordinary, ordinary],
    ['elif token:  # retry' + body, 'elif token:  ' + marker + body, 'elif token:  # retry' + body],
    [header + ' "' + short + '"' + body, header + ' ' + marker + hidden],
    [header + ' ' + fake + body, header + ' ' + marker + hidden],
    [header + ' # "' + short + '"' + body, header + ' ' + marker + hidden],
    ...['password = "' + short + '"', 'storepass = ' + short, 'log("' + short + '")', "'" + short + "'", fake, 'x = ' + fake]
      .map(line => [header + body + '\n    ' + line + body, header + body + hidden + body]),
    [header + body + '\n\n    return "' + short + '"', header + body + '\n' + hidden],
    [header + '\n    note = """' + body + '\n    """' + body, header + hidden.repeat(4)],
    [header + '\n    note = f"""{f("""' + body + '\n    """)}"""', header + hidden.repeat(3)],
    [header + body + '\n    # """\n    note = """' + body + '\n    """  # """', header + body + hidden.repeat(4)],
    ...['lambda token:', 'fn = lambda token:', 'if check(token:', 'if check("x") and token:']
      .map(line => [line + body, line + hidden]),
    ['if check({"token":\n    "' + short + '"}):' + body,
      'if check({"token":\n    ' + marker + '\n    ' + marker],
    ...['session:', 'token:', '  - session:', '  "token":'].map(key => [key + '\n    ' + fake, key + '\n    ' + marker])
  ]);
});

test('commands and overlapping key and header regions are scanned independently', () => {
  checkStatements([
    ['token=$(curl -H "Authorization: Bearer ' + fake + '" https://example.org)', 'token=' + marker],
    ['x=$(cmd --password=' + fake + ')', 'x=$(cmd --password=' + marker],
    ['curl -u ' + fake + '-token=$(lookup:demo)', 'curl ' + marker],
    [`password = "demo"  # don't log\nother()\napi_key = '''\n${fake}\n'''`,
      ['password = ' + marker, marker, marker, marker, marker].join('\n')],
    ['token=$NAME; Cookie: """\n' + fake + '\n"""', ['token=' + marker, marker, marker].join('\n')],
    ['-H "Authorization: """\n' + fake + '\n"""', ['-H "Authorization: ' + marker, marker, marker].join('\n')],
    ['password=<<END\nAuthorization: """\nEND\n' + fake + '\n"""',
      ['password=' + marker, marker, marker, marker, marker].join('\n')]
  ]);
});

test('empty values and layout continue masking across lines of text and diffs', () => {
  const cases = [
    ['password =\n"' + fake + '"', 'password =\n' + marker],
    ['password :=\n\n  build(\n' + fake + '\n)', 'password :=\n\n  ' + marker + '\n' + marker + '\n' + marker],
    ['  secret:\r\n    item: ' + fake + '\r\n    next: ' + fake, '  secret:\r\n    ' + marker + '\r\n    ' + marker],
    ['token = "demo"\n  part(' + fake + ')\n  more(' + fake + ')', 'token = ' + marker + '\n  ' + marker + '\n  ' + marker],
    ['token = "demo"\n\n  visible()', 'token = ' + marker + '\n\n  visible()'],
    ['token = """\n\n' + fake + '\n"""', 'token = ' + marker + '\n\n' + marker + '\n' + marker]
  ];
  for (const op of ['+', '-', '.', '?', ':', ',', '|', '&', ')', ']', '}', '||', '&&', '??', '"', "'", '`']) {
    const value = /["'`]/.test(op) ? op + fake + op : op + ' "' + fake + '"';
    cases.push(['  password = "demo"\n  ' + value, '  password = ' + marker + '\n  ' + marker]);
  }
  checkStatements(cases);
});

test('empty keys and block markers wait for content but leave sibling assignments readable', () => {
  const comments = ['# note', ' // note', '-- note', '; note', '/* note', ' * note */'].join('\n');
  checkStatements([
    ['password:\n\n  ' + fake, 'password:\n\n  ' + marker],
    ['password:\n# note\n  ' + fake, 'password:\n# note\n  ' + marker],
    ['password:\n' + comments + '\n\nbuild(\n' + fake + '\n)',
      'password:\n' + comments + '\n\n' + [marker, marker, marker].join('\n')],
    ['"password":\n"' + fake + '"', '"password":\n' + marker],
    ['secret: |\n' + fake, 'secret: ' + marker + '\n' + marker],
    ['secret: |\nkey: value', 'secret: ' + marker + '\n' + marker],
    ['secret: >-2\n# note\nkey: value', 'secret: ' + marker + '\n# note\n' + marker],
    ['token:\nenabled: true', 'token:\nenabled: true'],
    ['password:\nhost = "x"', 'password:\nhost = "x"'],
    ['  token:\n\nconst enabled = true', '  token:\n\nconst enabled = true']
  ]);
});

test('pending values distinguish base64 padding and credentials from sibling keys', () => {
  const encoded = Buffer.from(['some', 'fake', 'secret', 'value'].join('_')).toString('base64');
  const cases = [['password', encoded.slice(0, -1)], ['password', encoded], ['credentials', 'admin:' + fake]];
  for (const gap of ['', '\n', '# note\n']) {
    for (const [key, value] of cases) {
      const prefix = key + ':\n' + gap;
      assert.equal(redactText(prefix + value, identity).text, prefix + marker);
      assert.equal(addedDiffText(prefix + value, identity), prefix + marker);
    }
  }
});

test('standalone encoded lines are masked in text, diff context and JSON strings', () => {
  const encoded = Buffer.from('secret'.repeat(8)).toString('base64');
  const hits = [{ kind: 'encoded-line', count: 1 }];
  assert.deepEqual(redactText(encoded, identity), { text: marker, hits });
  const lines = [{ t: ' ', s: encoded }];
  const diff = redactDiff([{ path: 'config', status: 'modified', hunks: [{ lines }] }], identity);
  assert.deepEqual(diff.value[0].hunks[0].lines, [{ t: ' ', s: marker }]);
  assert.deepEqual(diff.hits, hits);
  const json = redactJson({ text: '\t' + encoded.slice(0, 40) + '  ' }, identity);
  assert.deepEqual(json, { value: { text: '\t' + marker }, hits, masked: ['$.text'] });
  const kept = [encoded.slice(0, 39), fake.slice(0, 40)].join('\n');
  assert.deepEqual(redactText(kept, identity), { text: kept, hits: [] });
  assert.deepEqual(redactText(encoded, { ...identity, basis: 'illustrative' }), { text: encoded, hits: [] });
});

test('generated assignment matrix masks every secret fragment in text and added diff lines', t => {
  const keys = ['password', 'DB_PASSWORD', 'dbPassword', 'client_secret', 'api_key', 'apiToken',
    'config["password"]', "os.environ['DB_PASSWORD']", '"Cookie"'];
  const separators = ['=', ' = ', ': '];
  const modes = [identity, code];
  const skipped = { multiline: 0, codeToken: 0 };
  const after = 'keep()';
  let tested = 0;

  function check(statement, options, secret, key, label) {
    const input = statement + '\n' + after;
    const diff = addedDiffText(input, options);
    for (const [carrier, output] of [['text', redactText(input, options).text], ['diff', diff]]) {
      const description = label + ' ' + carrier;
      assert.ok(output.includes(key), description);
      // Every longer fragment contains a four-character window.
      for (let i = 0; i <= secret.length - 4; i++) {
        assert.ok(!output.includes(secret.slice(i, i + 4)), description);
      }
      assert.ok(output.endsWith('\n' + after), description);
      tested++;
    }
  }

  for (const joiner of ['', '&', ',', '#', '?', '"', ' ', '\n']) {
    const secret = ['Fake17', 'Bogus42'].join(joiner);
    const double = secret.replaceAll('"', '\\"');
    const threeLines = joiner === '\n' ? '\n' + secret : '\n' + secret + '\n';
    const pending = /[\n"]/.test(secret) ? '"' + double + '"' : secret;
    const styles = {
      plain: secret + (joiner === '"' ? '\n"' : ''),
      double: '"' + double + '"',
      single: "'" + secret + "'",
      header: '"Cookie: lang=en;sid=' + double + ';Path=/"',
      open: '"' + double + '\n"',
      triple: '"""' + secret + '"""',
      multiline: '"""' + threeLines + '"""',
      template: '`' + threeLines + '`',
      openTemplate: '`' + threeLines + '\n`',
      nested: '`a ${ fn({key: `b ${x}\n' + secret + '`}) } c\n' + secret + '`',
      continued: '"first\n  ' + double + '"',
      heredoc: '<<TAG\n' + secret + '\nTAG',
      quotedHeredoc: "<<-'END'\n  " + secret + '\n  END',
      call: 'build(\n  "' + double + '")',
      go: '`' + short + '\\`\ntoken := `' + secret + '`',
      yaml: '|\n  ' + secret.replaceAll('\n', '\n  '),
      commandHeader: '$(curl -H "Authorization: Bearer ' + double + '" https://example.org)',
      commandFlag: '$(cmd --password=' + pending + ')',
      overlap: `"demo"  # don't log\nother()\napi_key = '''\n${secret}\n'''`,
      nextLine: '\n"' + double + '"',
      blankLine: '\n\n  ' + pending,
      commentLine: '\n# note\n  ' + pending,
      sameIndent: '\n' + pending,
      flatScalar: '|\n' + pending,
      indentedBlock: '\n  item: "' + double.replaceAll('\n', '\n  ') + '"\n  other: value',
      deeper: '"demo"\n  part("' + double + '")',
      operator: '"demo"\n+ "' + double + '"',
      literal: '"demo"\n"' + double + '"'
    };
    for (const options of modes) {
      check('x=' + styles.commandFlag, options, secret, '--password', 'command flag ' + joiner);
      if (joiner !== '\n') {
        const pairs = 'lang=en;sid=' + double + ';Path=/';
        for (const key of headerNames) {
          const inputs = [
            key + ': ' + pairs + (joiner === '"' ? '\n"' : ''),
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
            // Each skip accounts for both carriers. Plain values cannot span
            // lines or contain multiple code tokens outside a header.
            if (joiner === '\n' && style === 'plain') skipped.multiline += 2;
            else if (options.path && key !== '"Cookie"' && style === 'plain' && /[ ,]/.test(secret)) skipped.codeToken += 2;
            else {
              const label = JSON.stringify([joiner, key, separator, style, options.path ?? 'strict']);
              const mode = style === 'go' ? { ...options, path: 'src/a.go', strict: !options.path } : options;
              check(key + separator + value, mode, secret, key, label);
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
    assert.equal(redactText(name + ' = "' + short + '"', code).text, name + ' = ' + marker, name);
  }
  const digit = ['fake', '0000'].join('');
  const long = 'fake'.repeat(5);
  const masked = ['DB_PASSWORD=' + digit, 'client_secret: ' + long, 'auth=' + digit, 'password=' + digit + ';'];
  assert.equal(redactText(masked.join('\n'), code).text,
    ['DB_PASSWORD=' + marker, 'client_secret: ' + marker, 'auth=' + marker, 'password=' + marker].join('\n'));
  const text = ['connect(host=h, password=pwd)', 'password: string', 'token = getToken()', 'const password = userInput;',
    'author = "Jane"', 'authorize = "fake"', 'password=undefined', 'pwd=' + digit.slice(1),
    'token=' + long.slice(1), 'token=' + digit + ' words'].join('\n');
  assert.deepEqual(redactText(text, code), { text, hits: [] });
  assert.equal(addedDiffText(text, code), text);
  assert.deepEqual(redactText(text, { ...identity, strict: false }), { text, hits: [] });
  assert.equal(redactText('password = "' + short + '"', code).text, 'password = ' + marker);
});

test('joined pairs and exact AWS keys bypass code heuristics', () => {
  const connection = 'Server=db;Password=' + [short, 'sample, with space'].join('&') + ';Database=app;opt.id=7';
  const input = [
    '?apiToken=' + short + '&user=x', 'dsn = "Server=db;Password=' + short + ';Database=app"',
    'https://example.test/login?user=a&password=' + short,
    'client_secret=' + short + ';user=x',
    'aws_secret_access_key = ' + 'fake'.repeat(10), 'aws_session_token=' + short
  ].join('\n');
  for (const options of [identity, code]) {
    assert.equal(redactText(connection, options).text, 'Server=db;Password=' + marker);
    const result = redactText(input, options);
    assert.equal(result.text, ['?apiToken=', 'dsn = ', 'https://example.test/login?user=a&password=',
      'client_secret=', 'aws_secret_access_key = ', 'aws_session_token='].map(key => key + marker).join('\n'));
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

test('international phone numbers are masked in text and diffs outside illustrative material', () => {
  const compact = ['+966', '50', '123', '4567'].join('');
  const phones = [
    ['+966', '50', '123', '4567'].join(' '),
    ['+1', '(415)', '555-0100'].join(' '),
    ['+44', '7911', '123456'].join(''),
    compact + '20261219', compact + '1797638400000', compact + '9876543210'
  ];
  const number = ['+', '1234', '5678'].join('');
  const kept = ['x + ' + number.slice(1), 'a' + number, number.slice(0, -1)].join(', ');
  const input = [...phones, kept].join(', ');
  const text = [...phones.map(() => marker), kept].join(', ');
  assert.deepEqual(redactText(input, identity), { text, hits: [{ kind: 'phone', count: phones.length }] });
  assert.equal(addedDiffText(input, identity), text);
  for (const basis of ['illustrative', 'conceptual', 'hypothetical']) {
    assert.deepEqual(redactText(input, { ...identity, basis }), { text: input, hits: [] });
  }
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
