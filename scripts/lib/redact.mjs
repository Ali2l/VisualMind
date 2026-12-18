import os from 'node:os';
import { isDenied } from './paths.mjs';

const replacement = '«redacted»';
const sensitive = /pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|authorization|cookie|session|credential|dsn|signature/i;
const illustrative = new Set(['illustrative', 'conceptual', 'hypothetical']);
const beginKey = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;
const endKey = /-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;

const assignmentWord = /pass|pwd|secret|token|(?:api|access|private)[_-]?key|credential/i;
const plainType = /^(?:true|false|null|none|undefined|string|number|boolean|str|int)$/i;
// Check the name before consuming the value, which can itself contain assignments.
const assignment = new RegExp(
  '(?<![\\w-])(?=[\\w-]*(?:' + assignmentWord.source + '|auth))' +
  /([\w-]+)["']?[ \t]*(?:=|:(?!\/\/))[ \t]*/.source +
  /(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\x60[^\x60]*\x60|([^\s(){}<>;,]{8,})[ \t]*$)/.source,
  'gim');

// Check only the edges of "auth" so its own spelling is case-insensitive.
function hasAuthPart(name) {
  function boundary(i) {
    if (i === 0 || i === name.length || /[_-]/.test(name[i - 1] + name[i])) return true;
    return /[A-Z]/.test(name[i]) && (/[a-z0-9]/.test(name[i - 1]) || /[a-z]/.test(name[i + 1] ?? ''));
  }
  for (const { index } of name.matchAll(/auth/gi)) {
    if (boundary(index) && boundary(index + 4)) return true;
  }
  return false;
}

function maskAssignment(value, name, plain) {
  if (!assignmentWord.test(name) && !hasAuthPart(name)) return false;
  return plain === undefined || (!plainType.test(plain) && (/\d/.test(plain) || plain.length >= 20));
}

// Only semicolon-delimited connection strings bypass the plain-value checks.
function connectionPassword(value, offset, text) {
  if (/^;[ \t]*[\w -]+=/.test(text.slice(offset + value.length))) return true;
  while (offset && /[ \t]/.test(text[offset - 1])) offset--;
  return text[offset - 1] === ';';
}

function luhn(number) {
  const digits = number.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2) digit *= 2;
    sum += digit > 9 ? digit - 9 : digit;
  }
  return sum % 10 === 0;
}

// Match containers before individual token shapes, so nested tokens cannot
// break the delimiters of a larger credential.
const rules = [
  ['private-key', new RegExp(beginKey.source + '[\\s\\S]*?(?:' + endKey.source + '|$)', 'g')],
  ['url-credentials', /(?<=\b[a-z][a-z0-9+.-]*:\/\/)(?:[^\s/:@]*:[^\s/@]+|[^\s/:@?#]{16,})(?=@)/gi],
  ['header', /(?<=\b(?:Authorization|Cookie|Set-Cookie|X-Api-Key)[ \t]*:)(?!\/\/)[^\r\n]+/gi, null, ' ' + replacement],
  ['assignment', assignment, maskAssignment],
  ['connection-password', /\b(?:password|pwd|aws_secret_access_key)=[^;\s"']+/gi, connectionPassword],
  ['basic-auth', /(?<!\S)-u[ \t]+(?:"[^"\r\n]+:[^"\r\n]+"|'[^'\r\n]+:[^'\r\n]+'|[^\s:]+:\S+)/g],
  ['account-key', /\bAccountKey=[^;\s"']+/gi],
  ['signature', /\b(?:sig|X-Amz-Signature)=[^&\s#"'<>]+/gi],
  ['slack-webhook', /(?:https?:\/\/)?hooks\.slack\.com\/services\/[a-z0-9_/-]+/gi],
  ['aws', /(?:AKIA|ASIA|AIDA|AROA|AIPA|ANPA|ANVA|ASCA)[A-Z0-9]{16,}/g],
  ['github', /(?:github_pat_|gh[opusr]_)[A-Za-z0-9_]+/g],
  ['gitlab', /glpat-[\w-]+/g],
  ['npm', /npm_[a-zA-Z0-9]{12,}/g],
  ['pypi', /pypi-[\w-]+/g],
  ['slack', /(?:xox[abprs]-|xapp-)[\w-]+/g],
  ['stripe', /(?:(?:sk|rk)_(?:live|test)_|whsec_)[\w-]+/g],
  ['anthropic', /sk-ant-[\w-]+/g],
  ['openai', /sk-(?:proj-|svcacct-)?[\w-]{12,}/g],
  ['google', /(?:AIza[\w-]{20,}|ya29\.[\w.-]+|GOCSPX-[\w-]+)/g],
  ['sendgrid', /SG\.[\w-]+\.[\w-]+/g],
  ['huggingface', /hf_[a-zA-Z0-9]{10,}/g],
  ['digitalocean', /dop_v1_[\w-]+/g],
  ['tailscale', /tskey-[\w-]+/g],
  ['age', /AGE-SECRET-KEY-1[a-z0-9]+/gi],
  ['jwt', /eyJ[\w-]*\.[\w-]+\.[\w-]+/g],
  ['card', /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, luhn],
  ['iban', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/gi]
];

function literal(value) {
  return value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
}

function scanner({ basis = 'code-derived', homedir = os.homedir(), env = process.env,
  username = env.USER || env.USERNAME, hostname = os.hostname() }) {
  const counts = new Map();
  const masked = new Set();
  const synthetic = illustrative.has(basis);
  const patterns = [...rules];
  if (!synthetic) {
    patterns.push(['email', /(?<!:\/\/[^\s/@]{0,15})[\w.+%-]{1,64}@[\w.-]+\.[a-z]{2,}/gi,
      value => !/@example\.(?:com|org|net)$/i.test(value)]);
  }
  if (homedir) patterns.push(['home', new RegExp(literal(homedir), 'g'), null, '~']);
  for (const [kind, value] of [['user', username], ['host', hostname]]) {
    if (!value) continue;
    const pattern = '(?<![\\w-])' + literal(value) + '(?![\\w-])';
    patterns.push([kind, new RegExp(pattern, 'gi'), null, '«' + kind + '»']);
  }
  function hit(kind) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  function clean(text) {
    for (const [kind, regex, test, marker = replacement] of patterns) {
      text = text.replace(regex, (value, ...args) => {
        if (test && !test(value, ...args)) return value;
        hit(kind);
        return marker;
      });
    }
    return text;
  }
  function walk(value, path, key = '') {
    const sensitiveKey = sensitive.test(key);
    if (sensitiveKey && !synthetic) {
      hit('sensitive-key');
      masked.add(path);
      return replacement;
    }
    if (typeof value === 'number' && /^\d{13,19}$/.test(String(value)) && luhn(String(value))) {
      hit('card');
      masked.add(path);
      return replacement;
    }
    if (typeof value === 'string') {
      const text = clean(value);
      if (text === value) return value;
      masked.add(path);
      return sensitiveKey && text.includes(replacement) ? replacement : text;
    }
    if (Array.isArray(value)) return value.map((item, index) => walk(item, path + '[' + index + ']'));
    if (value === null || typeof value !== 'object') return value;
    const entries = [];
    for (const [name, child] of Object.entries(value)) {
      const safe = clean(name);
      const segment = /^[a-zA-Z_$][\w$]*$/.test(safe) ? '.' + safe : '[' + JSON.stringify(safe) + ']';
      const childPath = path + segment;
      if (safe !== name) masked.add(childPath);
      entries.push([safe, walk(child, childPath, name)]);
    }
    return Object.fromEntries(entries);
  }
  function hits() {
    return Array.from(counts, ([kind, count]) => ({ kind, count }));
  }
  return { clean, walk, hit, hits, masked };
}

export function redactText(str, options = {}) {
  const scan = scanner(options);
  return { text: scan.clean(str), hits: scan.hits() };
}

export function redactJson(value, options = {}) {
  const scan = scanner(options);
  return { value: scan.walk(value, '$'), hits: scan.hits(), masked: [...scan.masked] };
}

export function redactDiff(fileDiffs, options = {}) {
  const scan = scanner(options);
  const files = fileDiffs.map(({ path, oldPath, status, stats, ...rest }, i) => {
    if (isDenied(path) || (oldPath && isDenied(oldPath))) {
      scan.hit('denied-file');
      scan.masked.add('$[' + i + ']');
      return { path, status, stats, withheld: true };
    }
    const file = { path, status, ...rest };
    if (oldPath !== undefined) file.oldPath = oldPath;
    if (stats !== undefined) file.stats = stats;
    // Private keys can span lines and the two sides of a patch can interleave.
    const inside = new Set();
    if (file.hunks) file.hunks = file.hunks.map((hunk, j) => ({
      ...hunk,
      lines: hunk.lines.map((line, k) => {
        const sides = line.t === ' ' ? ['+', '-'] : [line.t];
        const start = beginKey.test(line.s);
        if (start) for (const side of sides) inside.add(side);
        if (!sides.some(side => inside.has(side))) return line;
        if (endKey.test(line.s)) for (const side of sides) inside.delete(side);
        if (start) scan.hit('private-key');
        scan.masked.add('$[' + i + '].hunks[' + j + '].lines[' + k + '].s');
        return { ...line, s: replacement };
      })
    }));
    return file;
  });
  return { value: scan.walk(files, '$'), hits: scan.hits(), masked: [...scan.masked] };
}

/** UTF-16 offsets and one-based lines, with a leading Unicode BOM allowed. */
export function scanInvisible(str) {
  const found = [];
  let line = 1;
  const chars = /\r\n|[\r\n\u202A-\u202E\u2066-\u2069\u200B-\u200F\u2060\u00AD\uFEFF\u{E0000}-\u{E007F}]/gu;
  for (const { 0: ch, index } of str.matchAll(chars)) {
    if (ch[0] === '\r' || ch === '\n') line++;
    else if (index || ch !== '\uFEFF') {
      const codePoint = 'U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      found.push({ index, line, codePoint });
    }
  }
  return found;
}
