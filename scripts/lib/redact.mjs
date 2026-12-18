// Redaction is a second line of defence behind the file deny-list.
// Keep the first sensitive key and separator, then mask the rest of the line.
// Strict mode covers plain values too. Always mask nonempty header values.
// Hide continuation lines through the last close, on either side of a diff.
// When uncertain, keep hiding. This masks more than strictly needed by design.
import os from 'node:os';
import { extname } from 'node:path';
import { isDenied } from './paths.mjs';

const replacement = '«redacted»';
const sensitive = /pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|authorization|cookie|session|credential|dsn|signature/i;
const illustrative = new Set(['illustrative', 'conceptual', 'hypothetical']);
const beginKey = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;
const endKey = /-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;

const codeExtensions = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'java', 'kt', 'kts', 'swift', 'dart', 'rb',
  'php', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'rs', 'scala', 'lua', 'pl', 'r', 'm', 'mm', 'sql', 'vue', 'svelte'
]);
const plainType = /^(?:string|number|boolean|str|int|any|object|bytes)$/i;
const plainLiteral = /^(?:true|false|null|none|undefined|yes|no|on|off)$/i;
const reference = /^(?:\$\{[A-Z_][A-Z0-9_]*\}|\$[A-Z_][A-Z0-9_]*|%[A-Z_][A-Z0-9_]*%|\{\{[^}]*\}\})$/;
const awsKey = /^aws_(?:secret_access_key|session_token)$/i;
const headerName = /\b(?:Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Api-Key|X-Auth-Token)$/i;
const assignment = /(?<![\w-])([\w-]+)["']?(?:[ \t]*\])?[ \t]*(?::=|=|:)[ \t]*/g;
const continuation = /(?:[\\+,.(\[{:=]|&&|\|\|)$/;
const closer = { '(': ')', '[': ']', '{': '}' };
const heredoc = /^<<[-~]?[ \t]*(?:(["'`])([^"'`]+)\1|([\w.-]+))/;
const scalar = /^[|>](?:[+-]?\d?|\d[+-])[ \t]*(?:#.*)?$/;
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

function exempt(value) {
  if (value.startsWith("'")) return value.endsWith("'") && plainLiteral.test(value.slice(1, -1));
  if (value.startsWith('"')) {
    // A concatenation of strings cannot be a single quoted reference.
    if (!/^"(?:[^"\\]|\\.)*"$/.test(value)) return false;
    value = value.slice(1, -1);
  }
  return plainLiteral.test(value) || reference.test(value) || commandReference(value);
}

function assignmentKind(name) {
  if (headerName.test(name)) return 'header';
  if (/\bAccountKey$/i.test(name)) return 'account-key';
  if (/\b(?:sig|X-Amz-Signature)$/i.test(name)) return 'signature';
  if (sensitive.test(name) || hasAuthPart(name)) return 'assignment';
}

function* assignments(line) {
  for (const { 0: prefix, 1: name, index } of line.matchAll(assignment)) {
    let kind = assignmentKind(name);
    if (!kind) continue;
    const start = index + prefix.length;
    if (kind === 'assignment' && prefix === name + '=' && (!index || /[\s;&?"'`]/.test(line[index - 1]))) {
      const earlier = line.search(pairStart);
      if (nextPair.test(line.slice(start)) || (earlier >= 0 && earlier < index && /[;&]/.test(line[index - 1]))) {
        kind = 'connection-password';
      }
    }
    yield { name, kind, start };
  }
}

function lineState(path) {
  return { stack: [], go: extname(path ?? '').toLowerCase() === '.go' };
}

// The stack holds expected closers. A template interpolation pushes a brace
// above its backtick so strings inside the expression get their own frames.
function scanConstructs(line, start, indent, state) {
  const { stack, go } = state;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const top = stack.at(-1);
    if (top === 'raw') {
      if (ch === '`') stack.pop();
    } else if (top && /["'`]/.test(top)) {
      if (ch === '\\') i++;
      else if (line.startsWith(top, i)) {
        stack.pop();
        i += top.length - 1;
      } else if (top === '`' && line.startsWith('${', i)) {
        stack.push('}');
        i++;
      }
    } else if (ch === '`') {
      // A Go short declaration also identifies raw strings in untyped input.
      const raw = go || (i === start && line.slice(0, start).trimEnd().endsWith(':='));
      stack.push(raw ? 'raw' : ch);
    } else if (ch === '"' || ch === "'") {
      const quote = line.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch;
      stack.push(quote);
      i += quote.length - 1;
    } else if (i < start && !stack.length) {
      // Notice an enclosing string (e.g. request("Cookie: ...")), but ignore
      // brackets opened before the sensitive value.
      continue;
    } else if (closer[ch]) {
      stack.push(closer[ch]);
    } else if (ch === top) {
      stack.pop();
    } else if (line.startsWith('<<', i)) {
      const match = line.slice(i).match(heredoc);
      if (match) {
        (state.tags ??= []).push(match[2] ?? match[3]);
        i += match[0].length - 1;
      }
    } else if ((ch === '|' || ch === '>') && (i === start || /[\s:=]/.test(line[i - 1])) &&
        scalar.test(line.slice(i))) {
      state.indent = indent;
      break;
    }
  }
  state.more = stack.length > 0 || (state.indent === undefined && continuation.test(line.trimEnd()));
}

function maskAssignments(line, strict, state, hit) {
  const spaces = line.match(/^[ \t]*/)[0];
  if (spaces.length === line.length) return line;
  if (state.tags?.length) {
    if (line.trim() === state.tags[0]) state.tags.shift();
    return spaces + replacement;
  }
  if (state.indent !== undefined) {
    if (spaces.length > state.indent) return spaces + replacement;
    delete state.indent;
  }
  if (state.more) {
    scanConstructs(line, 0, spaces.length, state);
    return spaces + replacement;
  }

  const keys = assignments(line);
  const first = keys.next().value;
  if (!first) return line;
  const { name, kind, start } = first;
  const tail = line.slice(start);
  const value = tail.trimEnd().replace(/[,;]$/, '').trimEnd();
  if (!value || (kind !== 'header' && exempt(value))) return line;

  scanConstructs(line, start, spaces.length, state);
  // Only a single ordinary code assignment can use the readability exception.
  // With multiple keys, never try to separate their individual values.
  if (!strict && kind === 'assignment' && !awsKey.test(name) && !state.more &&
      !state.tags?.length && state.indent === undefined && !/["'`]/.test(tail) &&
      !codeValue(value) && keys.next().done) return line;
  hit(kind);
  return line.slice(0, start) + replacement;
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
  function clean(text, mode = strict, state = lineState(options.path), record = hit) {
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
function scanHunk(lines, path, mode, scan, diffLines, insideKey) {
  const rows = lines.map(line => ({ ...line }));
  for (const side of ['-', '+']) {
    const source = rows.filter(line => line.t === side || line.t === ' ');
    const state = lineState(path);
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
      diffLines.set(row, previous !== undefined && previous !== s ? s.match(/^[ \t]*/)[0] + replacement : text);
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
      ...hunk, lines: scanHunk(hunk.lines, path, mode, scan, diffLines, insideKey)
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
