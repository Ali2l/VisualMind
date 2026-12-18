import os from 'node:os';
import { extname } from 'node:path';
import { isDenied } from './paths.mjs';

const replacement = '«redacted»';
const sensitive = /pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|authorization|cookie|session|credential|dsn|signature/i;
const illustrative = new Set(['illustrative', 'conceptual', 'hypothetical']);
const beginKey = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;
const endKey = /-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;

const assignmentWord = /pass|pwd|secret|token|(?:api|access|private)[_-]?key|credential/i;
const codeExtensions = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'java', 'kt', 'kts', 'swift', 'dart', 'rb',
  'php', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'rs', 'scala', 'lua', 'pl', 'r', 'm', 'mm', 'sql', 'vue', 'svelte'
]);
const plainType = /^(?:string|number|boolean|str|int|any|object|bytes)$/i;
const plainLiteral = /^(?:true|false|null|none|undefined|yes|no|on|off)$/i;
const reference = /^(?:\$\{[A-Z_][A-Z0-9_]*\}|\$[A-Z_][A-Z0-9_]*|%[A-Z_][A-Z0-9_]*%|\{\{[^}]*\}\})$/;
const awsKey = /^aws_(?:secret_access_key|session_token)$/i;
const headerName = /\b(?:Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Api-Key|X-Auth-Token)$/i;
const assignment = /(?<![\w-])([\w-]+)((?:["'](?:[ \t]*\])?)?[ \t]*(?:=|:(?!\/\/))[ \t]*)/g;
const nextPair = /[;&][\w.-]+=/;
const pairStart = /(?<![^\s;&?"'`])[\w.-]+=/;

function strictMode(path, strict) {
  return strict ?? !codeExtensions.has(extname(path ?? '').slice(1).toLowerCase());
}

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

function closingQuote(line, start, quote, limit = line.length) {
  for (let i = start; i < limit; i++) {
    if (line[i] === '\\') i++;
    else if (line.startsWith(quote, i)) return i;
  }
  return limit;
}

function commandReference(value) {
  if (!value.startsWith('$(') || !value.endsWith(')')) return false;
  let depth = 1;
  for (let i = 2; i < value.length; i++) {
    if (value[i] === '\\') i++;
    else if (value[i] === '(') depth++;
    else if (value[i] === ')' && --depth === 0) return i === value.length - 1;
  }
  return false;
}

function codeValue(value) {
  // Reference-like values must pass the whole-value check even in code.
  if (/^(?:[$%]|\{\{)/.test(value)) return true;
  return /^[^\s(){}<>;,]{8,}$/.test(value) && !plainType.test(value) &&
    (/\d/.test(value) || value.length >= 20);
}

function assignmentKind(name, separator, quoted) {
  if (headerName.test(name) && (separator.includes(':') || quoted)) return 'header';
  if (separator.includes(']')) return;
  if (separator === '=') {
    if (/\bAccountKey$/i.test(name)) return 'account-key';
    if (/\b(?:sig|X-Amz-Signature)$/i.test(name)) return 'signature';
  }
  if (assignmentWord.test(name) || hasAuthPart(name)) return 'assignment';
}

// Carry only multiline delimiters between lines. Keep the original line breaks
// so the same scanner can process each side of a patch.
function maskAssignments(line, strict, state, hit) {
  if (state.indent !== undefined) {
    const spaces = line.match(/^[ \t]*/)[0];
    if (spaces.length === line.length) return line;
    if (spaces.length > state.indent) return spaces + replacement;
    delete state.indent;
  }
  let result = '';
  let end = 0;
  let cursor = 0;
  if (state.quote) {
    end = closingQuote(line, 0, state.quote);
    if (end === line.length) return replacement;
    result = replacement;
    cursor = end + state.quote.length;
    delete state.quote;
  }

  // Track enclosing string literals for connection strings.
  let enclosing = '';
  const firstPair = line.search(pairStart);
  let boundary = -1;
  for (const { 0: prefix, 1: name, 2: separator, index } of line.matchAll(assignment)) {
    if (index < end) continue;
    let start = index + prefix.length;
    const tail = line.slice(start);
    if (!tail) continue;
    const quoted = /^["'`]/.test(tail);
    let kind = assignmentKind(name, separator, quoted);
    if (!kind) continue;
    if (strict && /^[|>](?:[+-]?\d?|\d[+-])[ \t]*$/.test(tail)) {
      state.indent = line.match(/^[ \t]*/)[0].length;
      hit(kind);
      break;
    }

    const triple = tail.startsWith('"""') || tail.startsWith("'''");
    const multiline = triple || tail.startsWith('`');
    let quote = quoted ? tail.slice(0, triple ? 3 : 1) : '';
    const headerLine = kind === 'header' && separator.trimStart().startsWith(':');
    const outer = headerLine && line[index - 1];
    let stop = line.length;
    if (outer && /["'`]/.test(outer) && !multiline) {
      // Preserve a quote wrapping the header, never one inside a field.
      const trimmed = line.trimEnd();
      if (trimmed.endsWith(outer)) stop = trimmed.length - 1;
    } else if (quote) {
      start += quote.length;
      stop = closingQuote(line, start, quote);
      if (multiline && stop === line.length) state.quote = quote;
      // A quote around the first field doesn't delimit the rest of a header.
      // Keep the suffix of an inline object property like { Cookie: "...", ... }.
      if (headerLine && line.slice(stop + quote.length).trim() && !/[{,]$/.test(line.slice(0, index).trimEnd())) {
        start -= quote.length;
        stop = line.length;
      }
    } else if (kind !== 'header') {
      if (boundary < start) {
        const offset = tail.search(nextPair);
        boundary = offset < 0 ? line.length : start + offset;
      }
      // A final pair can follow a value containing spaces or bare & and ;.
      const followsPair = firstPair >= 0 && firstPair < index && /[;&]/.test(line[index - 1]);
      const pair = separator === '=' && (!index || /[\s;&?"'`]/.test(line[index - 1])) &&
        (boundary < line.length || followsPair);
      if (pair && kind === 'assignment') kind = 'connection-password';
      stop = boundary;
      if (pair) {
        for (; cursor < index; cursor++) {
          const char = line[cursor];
          if (char === '\\') cursor++;
          else if (char === enclosing) enclosing = '';
          else if (!enclosing && /["'`]/.test(char) &&
              (cursor <= firstPair || !/\w/.test(line[cursor - 1] ?? ''))) enclosing = char;
        }
        quote = enclosing;
        if (quote) stop = closingQuote(line, start, quote, stop);
      }
      const value = line.slice(start, stop).trimEnd();
      if (!strict && kind === 'assignment' && !awsKey.test(name) && !codeValue(tail.trimEnd())) continue;
      stop = start + value.length;
    }
    if (stop === start && !state.quote) continue;
    const value = line.slice(start, stop);
    if (kind !== 'header' && !multiline) {
      if (plainLiteral.test(value)) continue;
      if ((!quote || quote === '"') && (reference.test(value) || commandReference(value))) continue;
    }
    hit(kind);
    result += line.slice(end, start) + replacement;
    end = stop;
  }
  return result + line.slice(end);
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
const containers = [
  ['private-key', new RegExp(beginKey.source + '[\\s\\S]*?(?:' + endKey.source + '|$)', 'g')],
  ['url-credentials', /(?<=\b[a-z][a-z0-9+.-]*:\/\/)(?:[^\s/:?#]*:[^\s/]*|[^\s/:?#]+)(?=@)/gi,
    value => value !== 'git']
];
const rules = [
  ['basic-auth', /(?<!\S)-u[ \t]+(?:"[^"\r\n]+:[^"\r\n]+"|'[^'\r\n]+:[^'\r\n]+'|[^\s:]+:\S+)/g],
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

function scanner(options, diffLines) {
  const { basis = 'code-derived', homedir = os.homedir(), env = process.env,
    username = env.USER || env.USERNAME, hostname = os.hostname() } = options;
  const strict = strictMode(options.path, options.strict);
  const counts = new Map();
  const masked = new Set();
  const synthetic = illustrative.has(basis);
  const patterns = [...rules];
  if (!synthetic) {
    patterns.push(['email', /[\w.+%-]{1,64}@[\w.-]+\.[a-z]{2,}/gi,
      value => !value.startsWith('git@') && !/@example\.(?:com|org|net)$/i.test(value)]);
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
  function applyRules(text, rules, record) {
    for (const [kind, regex, test, marker = replacement] of rules) {
      text = text.replace(regex, (value, ...args) => {
        if (test && !test(value, ...args)) return value;
        record(kind);
        return marker;
      });
    }
    return text;
  }
  function clean(text, mode = strict, state = {}, record = hit) {
    text = applyRules(text, containers, record);
    text = text.replace(/[^\r\n]+/g, line => maskAssignments(line, mode, state, record));
    return applyRules(text, patterns, record);
  }
  function walk(value, path, mode = strict, key = '', prepared) {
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
      const text = prepared ?? clean(value, mode);
      if (text === value) return value;
      masked.add(path);
      return sensitiveKey && text.includes(replacement) ? replacement : text;
    }
    if (Array.isArray(value)) return value.map((item, index) => walk(item, path + '[' + index + ']', mode));
    if (value === null || typeof value !== 'object') return value;
    const entries = [];
    for (const [name, child] of Object.entries(value)) {
      const safe = clean(name, mode);
      const segment = /^[a-zA-Z_$][\w$]*$/.test(safe) ? '.' + safe : '[' + JSON.stringify(safe) + ']';
      const childPath = path + segment;
      if (safe !== name) masked.add(childPath);
      // Look up pre-scanned text by line identity. Sanitizing a field name
      // can change its reported path, including the name of the s field.
      const text = name === 's' ? diffLines?.get(value) : undefined;
      entries.push([safe, walk(child, childPath, mode, name, text)]);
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

// Read each side in source order, retaining the original indices for writeback.
// Context is shared. If the sides mask different spans, withhold the whole line.
function scanHunk(lines, mode, scan, diffLines, insideKey) {
  const rows = lines.map(line => ({ ...line }));
  for (const side of ['-', '+']) {
    const source = rows.filter(line => line.t === side || line.t === ' ');
    const state = {};
    for (const row of source) {
      const { s } = row;
      const hits = [];
      let text;
      if (beginKey.test(s)) {
        insideKey.add(side);
        hits.push('private-key');
      }
      if (insideKey.has(side)) {
        text = replacement;
        if (endKey.test(s)) insideKey.delete(side);
      } else {
        text = scan.clean(s, mode, state, kind => hits.push(kind));
      }
      const previous = diffLines.get(row);
      if (previous === text || (previous !== undefined && text === s)) continue;
      for (const kind of hits) scan.hit(kind);
      diffLines.set(row, previous !== undefined && previous !== s ? replacement : text);
    }
  }
  return rows;
}

export function redactDiff(fileDiffs, options = {}) {
  const diffLines = new WeakMap();
  const scan = scanner(options, diffLines);
  const value = fileDiffs.map(({ path, oldPath, status, stats, ...rest }, i) => {
    const root = '$[' + i + ']';
    const mode = strictMode(path, options.strict);
    if (isDenied(path) || (oldPath && isDenied(oldPath))) {
      scan.hit('denied-file');
      scan.masked.add(root);
      return scan.walk({ path, status, stats, withheld: true }, root, mode);
    }
    const file = { path, status, ...rest };
    if (oldPath !== undefined) file.oldPath = oldPath;
    if (stats !== undefined) file.stats = stats;
    // Private keys can continue across hunk boundaries.
    const insideKey = new Set();
    if (file.hunks) file.hunks = file.hunks.map(hunk => ({
      ...hunk, lines: scanHunk(hunk.lines, mode, scan, diffLines, insideKey)
    }));
    return scan.walk(file, root, mode);
  });
  return { value, hits: scan.hits(), masked: [...scan.masked] };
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
