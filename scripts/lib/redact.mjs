// Redaction is a second line of defence behind the file deny-list.
// Each sensitive value can hide the rest of its line and subsequent lines.
// Strict mode covers plain values too. Always mask nonempty header values.
// Hide continuation lines through the last close, on either side of a diff.
// When uncertain, keep hiding. This masks more than strictly needed by design.
import os from 'node:os';
import { extname } from 'node:path';
import { parseExpr } from '../../engine/src/shared/expr.js';
import { expressions } from '../../engine/src/shared/normalize.js';
import { isDenied } from './paths.mjs';

const replacement = '«redacted»';
const sensitive = /pass(word|wd|phrase)?|pwd|secret|token|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|authorization|cookie|session|credential|dsn|signature/i;
// Look ahead so overlapping matches count too (e.g. bypassEcret).
const assignmentWord = new RegExp('(?=(' + sensitive.source + '))', 'gi');
const namePart = /[A-Z]?[a-z]+|[A-Z]+(?![a-z])/g;
const benignParts = new Set([
  'passed', 'passes', 'passing', 'passage', 'passages', 'passenger', 'passengers', 'passive', 'passion',
  'passport', 'bypass', 'compass', 'secretary', 'secretaries', 'tokenizer', 'tokenize', 'tokenized', 'tokenization'
]);
const illustrative = new Set(['illustrative', 'conceptual', 'hypothetical']);
const beginKey = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;
const endKey = /-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/;

const codeExtensions = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'go', 'java', 'kt', 'kts', 'swift', 'dart', 'rb',
  'php', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'rs', 'scala', 'lua', 'pl', 'r', 'm', 'mm', 'sql', 'vue', 'svelte'
]);
const plainType = /^(?:string|number|boolean|str|int|any|object|bytes)$/i;
const plainLiteral = /^(?:true|false|null|none|undefined|yes|no|on|off)$/i;
const reference = /^(?:\$\{[A-Z_][A-Z0-9_]*\}|\$[A-Z_][A-Z0-9_]*|%[A-Z_][A-Z0-9_]*%|\{\{[A-Za-z0-9_. ]+\}\})$/;
const awsKey = /^aws_(?:secret_access_key|session_token)$/i;
const headerName = /\b(?:Authorization|Proxy-Authorization|Cookie|Set-Cookie|X-Api-Key|X-Auth-Token)$/i;
const assignment = /(?<![\w-])([\w-]+)["']?(?:[ \t]*\])?[ \t]*(:=|=|:)[ \t]*/g;
// Recognize only complete, simple Python headers. Complex expressions,
// default arguments and literals keep the usual assignment scan.
const identifier = '[A-Za-z_]\\w*';
const dotted = identifier + '(?:\\.' + identifier + ')*';
const suiteHeader = new RegExp('^(?:' + [
  `(?:async\\s+)?with\\s+${dotted}(?:\\(\\))?(?:\\s+as\\s+${identifier})?`,
  `(?:async\\s+)?for\\s+${identifier}\\s+in\\s+${dotted}`,
  `(?:if|elif|while|match|case)\\s+${dotted}`,
  `class\\s+${identifier}`,
  `except\\s+${dotted}(?:\\s+as\\s+${identifier})?`,
  `(?:async\\s+)?def\\s+${identifier}\\((?:${identifier}(?:\\s*:\\s*${dotted})?)?\\)\\s*->\\s*${dotted}`
].join('|') + ')\\s*:[ \\t]*$');
// Keep dotted names masked as before. A colon needs a boundary and an
// equals sign needs a value, otherwise this could be user:pass or padding.
const siblingKey = /^(["']?)[\w-]{1,64}\1:(?:\s|$)/;
const siblingAssignment = /^(?:(?:-|export|const|let|var)[ \t]+)?(["']?)[\w-]{1,64}\1[ \t]*(?::=|=(?![=>]))[ \t]*\S/;
const commentOnly = /^(?:#|\/\/|--|;|\/\*|\*)/;
const encodedLine = /^[A-Za-z0-9+/=_-]{40,}$/;
const continuation = /(?:[\\+,.(\[{:=]|&&|\|\|)$/;
const leadingContinuation = /^[-+.?:,|&)\]}"'`]/;
const closer = { '(': ')', '[': ']', '{': '}' };
const heredoc = /^<<[-~]?[ \t]*(?:(["'`])([^"'`]+)\1|([\w.-]+))/;
const scalar = /^[|>](?:[+-]?\d?|\d[+-])[ \t]*(?:#.*)?$/;
const nextPair = /[;&][\w.-]+=/;
const pairStart = /(?<![^\s;&?"'`])[\w.-]+=/;
const basicAuth = /(?<!\S)-u[ \t]+(?:"[^"\r\n]+:[^"\r\n]+"|'[^'\r\n]+:[^'\r\n]+'|[^\s:]+:\S+)/g;
const phone = /(?<![\p{L}\p{Nd}_)\]])\+\d(?:[ .-]?(?:\d|\(\d+\)))*/gu;

function strictMode(path, strict) {
  return strict ?? !codeExtensions.has(extname(path ?? '').slice(1).toLowerCase());
}

// Check only the edges of "auth" so its own spelling is case-insensitive.
function hasAuthPart(name) {
  function boundary(i) {
    if (i === 0 || i === name.length || /[_\d-]/.test(name[i - 1] + name[i])) return true;
    return /[A-Z]/.test(name[i]) && (/[a-z]/.test(name[i - 1]) || /[a-z]/.test(name[i + 1] ?? ''));
  }
  for (const { index } of name.matchAll(/auth/gi)) {
    if (boundary(index) && boundary(index + 4)) return true;
  }
  return false;
}

// Match on the original name so a match spanning parts (api_key,
// bypassWord, client_secretary) can never be excused by a single part.
function onlyBenignParts(name) {
  const parts = name.matchAll(namePart);
  let part;
  for (const { 1: word, index } of name.matchAll(assignmentWord)) {
    while (!part || part.index + part[0].length <= index) {
      part = parts.next().value;
      if (!part) return false;
    }
    if (index < part.index || index + word.length > part.index + part[0].length ||
        !benignParts.has(part[0].toLowerCase())) return false;
  }
  return true;
}

function codeValue(value) {
  // Reference-like values must pass the whole-value check even in code.
  if (/^(?:[$%]|\{\{)/.test(value)) return true;
  return /^[^\s(){}<>;,]{8,}$/.test(value) && !plainType.test(value) &&
    (/\d/.test(value) || value.length >= 20);
}

function simpleStatement(body) {
  if (/^(?:pass|return|break|continue)$/.test(body)) return true;
  const match = body.match(/^(?:(?:return|yield|await)[ \t]|[A-Za-z_]\w*(?:\.\w+)*[ \t]*[=(])([\w.,()[\] \t]+)$/);
  return match && !codeValue(match[1].trim());
}

function exempt(value) {
  if (value.startsWith("'")) return value.endsWith("'") && plainLiteral.test(value.slice(1, -1));
  if (value.startsWith('"')) {
    // A concatenation of strings cannot be a single quoted reference.
    if (!/^"(?:[^"\\]|\\.)*"$/.test(value)) return false;
    value = value.slice(1, -1);
  }
  return plainLiteral.test(value) || reference.test(value);
}

function assignmentKind(name) {
  if (headerName.test(name)) return 'header';
  if (/\bAccountKey$/i.test(name)) return 'account-key';
  if (/\b(?:sig|X-Amz-Signature)$/i.test(name)) return 'signature';
  if (hasAuthPart(name)) return 'assignment';
  if (sensitive.test(name)) return onlyBenignParts(name) ? 'benign' : 'assignment';
}

function* assignments(line) {
  for (const { 0: prefix, 1: name, 2: separator, index } of line.matchAll(assignment)) {
    let kind = assignmentKind(name);
    if (!kind) continue;
    const start = index + prefix.length;
    if (kind === 'assignment' && prefix === name + '=' && (!index || /[\s;&?"'`]/.test(line[index - 1]))) {
      const earlier = line.search(pairStart);
      if (nextPair.test(line.slice(start)) || (earlier >= 0 && earlier < index && /[;&]/.test(line[index - 1]))) {
        kind = 'connection-password';
      }
    }
    yield { name, kind, start, separator, index };
  }
}

function lineState(path) {
  return { regions: [], waiting: [], go: extname(path ?? '').toLowerCase() === '.go' };
}

// The stack holds expected closers. A template interpolation pushes a brace
// above its backtick so strings inside the expression get their own frames.
function scanConstructs(line, start, indent, state, from = start) {
  const { stack, go } = state;
  for (let i = from; i < line.length; i++) {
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
      state.awaitingValue = true;
      break;
    }
  }
  state.more = stack.length > 0 || (state.indent === undefined && continuation.test(line.trimEnd()));
}

function unfinished(region) {
  return region.more || region.tags?.length || region.indent !== undefined;
}

function scanValue(line, key, region, regions) {
  const { index, name, start } = key;
  scanConstructs(line, start, region.base, region);
  if (!/["'`]/.test(line.slice(0, start))) return unfinished(region);

  // Keep the enclosing-string interpretation as an additional region. It
  // must not consume an opening construct in the value (e.g. a triple quote).
  const outer = { stack: [], go: region.go, base: region.base };
  scanConstructs(line, start, region.base, outer, 0);
  if (unfinished(outer)) {
    regions.push(outer);
    return true;
  }

  // In '"Cookie: ..."' and '"Server=db;Password=..."' a lone matching
  // quote after the value closes the wrapper rather than opening a string.
  const wrapper = line.slice(0, index).match(/(["'`])(?:[\w.-]+=[^"'`]*[;&])?$/)?.[1];
  if (wrapper && !/["']/.test(line[index + name.length]) && line[start] !== wrapper &&
      region.stack.length === 1 && region.stack[0] === wrapper) {
    region.stack.pop();
    region.more = false;
  }
  return unfinished(region);
}

function advance(region, line, indent, force) {
  if (region.tags?.length) {
    if (line.trim() === region.tags[0]) region.tags.shift();
    return true;
  }
  if (region.indent !== undefined) {
    if (indent > region.indent) return true;
    delete region.indent;
  }
  if (!region.more && indent <= region.base && !force) return false;
  scanConstructs(line, 0, indent, region);
  return true;
}

function resumeValues(state, indent, assignmentLine) {
  const active = new Set(state.regions);
  const scalarIndent = block => indent > block ? block : undefined;
  for (const { region, block } of state.waiting) {
    if (block === undefined && assignmentLine && indent <= region.base) continue;
    // Reuse an active scan unless the comment opened a different construct.
    // In particular, a gap inside a scalar must not duplicate that scalar.
    if (active.has(region) && !region.stack.length && !region.tags?.length &&
        scalarIndent(region.indent) === scalarIndent(block)) {
      // A dedented comment can end the block before its first content.
      region.indent ??= block;
      region.awaitingValue = true;
    } else {
      state.regions.push({ stack: [], go: state.go, base: region.base, indent: block,
        awaitingValue: true, pending: region.pending });
    }
  }
  state.waiting.length = 0;
}

// A mask can span a template, e.g. inside a private key or a URL. Keep
// the slot so restoring the expression cannot expose either side of it.
function keepSlots(marker, value, slot) {
  return slot && value.includes(slot) ? marker + slot.repeat(value.split(slot).length - 1) : marker;
}

function maskAssignments(line, strict, state, hit) {
  const indent = line.match(/^[ \t]*/)[0].length;
  const body = line.trimStart();
  const gap = !body || commentOnly.test(body);
  const leading = leadingContinuation.test(line.slice(indent));
  const assignmentLine = siblingKey.test(body) || siblingAssignment.test(body);
  if (!gap && state.waiting.length) resumeValues(state, indent, assignmentLine);

  // A validated expression can compare a variable named token. Its equality
  // operator is not an assignment. String literals still pass every token scan.
  const keys = [...assignments(line)].filter(key =>
    !(state.expression && key.separator === '=' && line[key.start] === '='));
  let hideLine = false;
  // Advance every region on the original line, even when another region
  // already hides it. All masks run to end of line, so the earliest wins.
  state.regions = state.regions.filter(region => {
    if (region.suite) {
      if (indent === line.length) return true;
      // The generic scanner cannot disambiguate quotes in comments or
      // nested Python strings. Stop releasing lines at a possible multiline literal.
      if (indent <= region.base || /"""|'''|#.*["'`]|\\$/.test(line)) region.suite = false;
    }
    let hide = leading;
    if (region.awaitingValue) {
      region.awaitingValue = false;
      if (gap) {
        // Layout or an open construct may independently cover the comment.
        // Preserve that scan and resume the pending value after the gap.
        state.waiting.push({ region, block: region.indent });
      } else if (region.indent !== undefined || !assignmentLine || indent > region.base) {
        hide = true;
      }
    }
    if (indent === line.length) return unfinished(region);
    // Only release a self-contained statement in an indented Python body.
    // Keep scanning quotes, continuations and overlapping masks as usual.
    const readable = region.suite && !keys.length && !unfinished(region) && simpleStatement(body.trimEnd());
    if (!advance(region, line, indent, hide)) return false;
    if (readable && !unfinished(region)) return true;
    hideLine = true;
    if (region.pending) {
      hit(region.pending);
      delete region.pending;
    }
    return true;
  });
  if (indent === line.length) return line;
  let cut = hideLine ? indent : line.length;
  for (const key of keys) {
    const { name, kind, start, separator } = key;
    // Keep benign matches in the count so a second key cannot gain the
    // single-expression exemption in code mode.
    if (kind === 'benign') continue;
    const region = { stack: [], go: state.go, base: indent };
    state.regions.push(region);
    const tail = line.slice(start);
    if (kind === 'assignment' && keys.length === 1 && separator === ':' &&
        (!tail || (tail.startsWith('#') && !/["'`]/.test(tail))) && suiteHeader.test(line.slice(indent, start))) {
      region.suite = true;
    }
    const value = tail.trimEnd().replace(/[,;]$/, '').trimEnd();
    if (!value || (kind !== 'header' && exempt(value))) {
      region.more = !tail && separator !== ':';
      region.awaitingValue = !tail.trim();
      region.pending = kind;
      continue;
    }

    const open = scanValue(line, key, region, state.regions);
    // Keep simple code expressions readable. A command substitution can
    // contain a flag whose value ends at the closing parenthesis.
    if (!strict && kind === 'assignment' && !awsKey.test(name) && keys.length === 1 &&
        !open && !/["'`]/.test(tail) && !codeValue(value) && !line.includes('$(')) {
      region.pending = kind;
      continue;
    }
    hit(kind, tail.length);
    cut = Math.min(cut, start);
  }
  if (cut === line.length) return line;
  // A cut inside a -u credential can remove the colon or closing quote
  // needed by the token rule below. Include the entire overlapping match.
  if (cut > indent) {
    for (const match of line.matchAll(basicAuth)) {
      if (match.index >= cut) break;
      if (match.index + match[0].length > cut) {
        hit('basic-auth');
        cut = match.index;
        break;
      }
    }
  }
  return line.slice(0, cut) + keepSlots(replacement, line.slice(cut), state.slot);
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
  ['basic-auth', basicAuth],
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

// Find whole numbers before a card or email rule can mask just part of one.
// Apply the phone masks last so they cannot split any existing match.
function phoneBounds(text) {
  const bounds = [];
  if (!text.includes('+')) return bounds;
  for (const { 0: value, index } of text.matchAll(phone)) {
    const digits = value.replace(/\D/g, '').length;
    if (digits >= 8) bounds.push(index, index + value.length);
  }
  return bounds;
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
  let location = '$';
  function hit(kind, length) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    options.onHit?.(kind, location, length);
  }
  function applyRules(text, rules, record, phones = [], slot) {
    for (const [kind, regex, test, mask = replacement] of rules) {
      let next = 0;
      let shift = 0;
      text = text.replace(regex, (value, ...args) => {
        if (test && !test(value, ...args)) return value;
        record(kind, value.length);
        const marker = keepSlots(mask, value, slot);
        if (next < phones.length) {
          // Translate the ordered start/end offsets through this replacement.
          // A boundary inside the match expands out to include its marker.
          const start = args.at(-2);
          while (next < phones.length && phones[next] < start + value.length) {
            if (phones[next] > start) phones[next] = start + (next % 2 ? marker.length : 0);
            phones[next] += shift;
            next++;
          }
          shift += marker.length - value.length;
        }
        if (kind === 'private-key' && options.preserveLines) {
          return value.replace(/[^\r\n]+/g, line => keepSlots(mask, line, slot));
        }
        return marker;
      });
      if (shift) {
        for (; next < phones.length; next++) phones[next] += shift;
      }
    }
    if (!phones.length) return text;
    let result = '';
    let from = 0;
    for (let i = 0; i < phones.length; i += 2) {
      record('phone', phones[i + 1] - phones[i]);
      if (phones[i] >= from) result += text.slice(from, phones[i]) + replacement;
      from = phones[i + 1];
    }
    return result + text.slice(from);
  }
  function clean(text, mode = strict, state = lineState(options.path), record = hit) {
    text = applyRules(text, containers, record, [], state.slot);
    text = text.replace(/([^\r\n]*)(\r\n|[\r\n]|$)/g, (part, line, ending, offset) => {
      // An empty diff row is a blank line. The zero-width match at the end
      // of a nonempty row (including one ending in CR) is not another row.
      if (!part && offset) return '';
      const masked = state.literal ? line : maskAssignments(line, mode, state, record);
      const body = line.trim();
      if (!synthetic && !state.commit && encodedLine.test(body) && /[A-Za-z]/.test(body) && /\d/.test(body)) {
        record('encoded-line');
        return line.match(/^[ \t]*/)[0] + replacement + ending;
      }
      return masked + ending;
    });
    return applyRules(text, patterns, record, synthetic ? [] : phoneBounds(text), state.slot);
  }
  let literalScanner;
  function splitTemplates(value, mode) {
    // Check decoded literals on every branch, including bracketed member keys.
    // No expression is evaluated, and only the original source slices are emitted.
    function check(node) {
      const text = node.type === 'member' ? node.name : node.value;
      if (typeof text === 'string') {
        literalScanner ??= synthetic ? scanner({ ...options, basis: 'code-derived' }).clean : clean;
        literalScanner(text, mode, { literal: true }, () => options.onTemplateHit(location));
      }
      for (const arg of node.args ?? []) check(arg);
    }
    const outside = [], templates = [];
    let pos = 0;
    expressions(value, false, (src, closed, open, end) => {
      if (!closed) return;
      const { ast } = parseExpr(src);
      if (!ast) return;
      check(ast);
      outside.push(value.slice(pos, open));
      templates.push(value.slice(open, end));
      pos = end;
    });
    if (!templates.length) return;
    outside.push(value.slice(pos));
    // Use an opaque reference absent from the input. Scan the surrounding
    // text together so a template cannot interrupt a multi-line credential.
    const used = new Set(value.match(/\.\d+\./g));
    let n = 0;
    while (used.has('.' + n + '.')) n++;
    const slot = '{{.' + n + '.}}';
    return { slot, text: outside.join(slot), templates };
  }
  function walk(value, path, mode = strict, key = '', prepared, table = false, privateName = false) {
    location = path;
    const basisHere = options.bases?.get(path);
    if (basisHere && basisHere !== basis) {
      const nested = scanner({ ...options, basis: basisHere }, diffLines);
      const result = nested.walk(value, path, mode, key, prepared, table, privateName);
      for (const item of nested.masked) masked.add(item);
      for (const { kind, count } of nested.hits()) counts.set(kind, (counts.get(kind) ?? 0) + count);
      return result;
    }
    table ||= options.exemptPaths?.has(path);
    const parts = options.onTemplateHit && typeof value === 'string' && value.includes('{{')
      ? splitTemplates(value, mode) : undefined;
    const sensitiveKey = sensitive.test(key);
    privateName ||= sensitiveKey || sensitive.test(options.exemptPaths?.get?.(path) ?? '');
    if ((sensitiveKey && !synthetic && !table) ||
        (table && privateName && typeof value === 'string' && value.length > 64)) {
      hit('sensitive-key', typeof value === 'string' ? value.length : undefined);
      masked.add(path);
      return replacement;
    }
    if (typeof value === 'number' && /^\d{13,19}$/.test(String(value)) && luhn(String(value))) {
      hit('card');
      masked.add(path);
      return replacement;
    }
    if (typeof value === 'string') {
      const state = lineState(options.path);
      state.expression = options.expressions?.has(path);
      state.commit = options.revisions?.has(path) && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(value);
      state.slot = parts?.slot;
      let text = prepared ?? clean(parts?.text ?? value, mode, state);
      if (parts) {
        let i = 0;
        text = text.replaceAll(parts.slot, () => parts.templates[i++]);
        if (i !== parts.templates.length) options.onTemplateHit(path);
      }
      if (text === value) return value;
      masked.add(path);
      return sensitiveKey && text.includes(replacement) ? replacement : text;
    }
    if (Array.isArray(value)) return value.map((item, index) =>
      walk(item, path + '[' + index + ']', mode, '', undefined, table, privateName));
    if (value === null || typeof value !== 'object') return value;
    const entries = [];
    for (const [name, child] of Object.entries(value)) {
      location = path;
      const safe = clean(name, mode);
      const segment = /^[a-zA-Z_$][\w$]*$/.test(safe) ? '.' + safe : '[' + JSON.stringify(safe) + ']';
      const childPath = path + segment;
      if (safe !== name) masked.add(childPath);
      // Look up pre-scanned text by line identity. Sanitizing a field name
      // can change its reported path, including the name of the s field.
      const text = name === 's' ? diffLines?.get(value) : undefined;
      entries.push([safe, walk(child, childPath, mode, name, text, table, privateName)]);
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
function scanHunk(lines, path, mode, scan, diffLines, insideKey, full) {
  const rows = lines.map(line => ({ ...line }));
  for (const side of ['-', '+']) {
    const source = rows.filter(line => line.t === side || line.t === ' ');
    const state = lineState(path);
    for (const row of source) {
      const { s } = row;
      const hits = [];
      let text;
      const complete = full.get(side);
      const index = (side === '-' ? row.old : row.new) - 1;
      if (complete && Number.isInteger(index)) {
        // A working file can change between diff and read. Never substitute
        // the contents of a different line in the patch.
        text = complete.raw[index] === s ? complete.clean[index] : replacement;
        if (text === undefined) text = replacement;
      } else if (beginKey.test(s)) {
        insideKey.add(side);
        hits.push('private-key');
      }
      if (text === undefined && insideKey.has(side)) {
        text = replacement;
        if (endKey.test(s)) insideKey.delete(side);
      } else if (text === undefined) {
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

/** @param {object[]} fileDiffs @param {object} [options]
 * @param {Map<string,{old?:string,new?:string}>} [fullTexts] */
export function redactDiff(fileDiffs, options = {}, fullTexts) {
  const diffLines = new WeakMap();
  const scan = scanner(fullTexts ? { ...options, preserveLines: true } : options, diffLines);
  const value = fileDiffs.map(({ path, oldPath, status, stats, ...rest }, i) => {
    const root = '$[' + i + ']';
    const mode = strictMode(path, options.strict);
    if (isDenied(path) || (oldPath && isDenied(oldPath))) {
      scan.hit('denied-file');
      scan.masked.add(root);
      return scan.walk({ path, status, ...(stats ? { stats } : {}), withheld: true }, root, mode);
    }
    const file = { path, status, ...rest };
    if (oldPath !== undefined) file.oldPath = oldPath;
    if (stats !== undefined) file.stats = stats;
    const full = new Map();
    const texts = fullTexts?.get(path);
    for (const [side, text, name] of [['-', texts?.old, oldPath ?? path], ['+', texts?.new, path]]) {
      if (typeof text !== 'string') continue;
      const clean = scan.clean(text, strictMode(name, options.strict), lineState(name));
      full.set(side, { raw: text.split(/\r?\n/), clean: clean.split(/\r?\n/) });
    }
    // Private keys can continue across hunk boundaries.
    const insideKey = new Set();
    if (file.hunks) file.hunks = file.hunks.map(hunk => ({
      ...hunk,
      // Git's optional function context can itself be a line inside a secret.
      ...(full.size && hunk.header ? { header: hunk.header.replace(/(@@ .+? @@).*/, '$1') } : {}),
      lines: scanHunk(hunk.lines, path, mode, scan, diffLines, insideKey, full)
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
