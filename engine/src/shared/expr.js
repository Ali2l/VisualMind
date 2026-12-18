import {
  MAX_EXPR, MAX_EXPR_DEPTH, MAX_MATCH_INPUT, MAX_PATTERN, MAX_VISITS,
  MAX_STRING_RESULT, MIN_DIGITS, MAX_DIGITS, MAX_JSON_DEPTH
} from './caps.js';

const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
const constants = new Map([
  ['true', true], ['false', false], ['null', null], ['PI', Math.PI], ['E', Math.E]
]);
const precedence = new Map([
  ['||', 1], ['&&', 2], ['==', 3], ['!=', 3],
  ['<', 4], ['<=', 4], ['>', 4], ['>=', 4],
  ['+', 5], ['-', 5], ['*', 6], ['/', 6], ['%', 6]
]);
const escapes = new Map([['n', '\n'], ['t', '\t'], ["'", "'"], ['"', '"'], ['\\', '\\']]);

// No backtracking over authored repetitions. Each step maps a set of
// possible start offsets to the set of all possible end offsets.
function repeat(step, min, max) {
  return (s, positions) => {
    // A longer run must have a zero-width step, which can be repeated.
    const required = Math.min(min, s.length + 1);
    // For counted groups, each start can recur in many rounds. Compute
    // its possible ends once, even when the alternatives overlap.
    const transitions = new Map();
    for (let n = 0; n < required && positions.size; n++) {
      const next = new Set();
      for (const i of positions) {
        if (!transitions.has(i)) transitions.set(i, step(s, new Set([i])));
        for (const end of transitions.get(i)) next.add(end);
      }
      if (next.size === positions.size && [...next].every(i => positions.has(i))) return next;
      positions = next;
    }
    const reached = new Set(positions);
    for (let n = min; n < max && positions.size; n++) {
      const next = step(s, positions);
      positions = new Set();
      for (const end of next) {
        if (!reached.has(end)) positions.add(end);
        reached.add(end);
      }
    }
    return reached;
  };
}

function atom(token) {
  const re = new RegExp(token);
  return (s, positions) => {
    const ends = new Set();
    for (const i of positions) {
      if (token === '^' || token === '$') {
        if (i === (token === '^' ? 0 : s.length)) ends.add(i);
      } else if (token === '\\b' || token === '\\B') {
        const boundary = /\w/.test(s[i - 1] ?? '') !== /\w/.test(s[i] ?? '');
        if (boundary === (token === '\\b')) ends.add(i);
      } else if (i < s.length && re.test(s[i])) ends.add(i + 1);
    }
    return ends;
  };
}

function compilePattern(pattern) {
  if (typeof pattern !== 'string' || pattern.length > MAX_PATTERN) return null;
  let at = 0;
  let quantifiers = 0;

  function group() {
    const choices = [[]];
    while (at < pattern.length && pattern[at] !== ')') {
      if (pattern[at] === '|') {
        choices.push([]);
        at++;
        continue;
      }
      const start = quantifiers;
      const rest = pattern.slice(at);
      let step;
      if (rest.startsWith('(')) {
        const opener = /^\((?:\?:|\?<[^=!>][^>]*>)?/.exec(rest)[0];
        if (rest[1] === '?' && opener.length === 1) return null;
        at += opener.length;
        step = group();
        if (!step || pattern[at++] !== ')') return null;
      } else {
        if (/^\\(?:[1-9]|k<)/.test(rest)) return null;
        const token = /^(?:\[(?:\\.|[^\]\\])*\]|\\(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|c[a-zA-Z]|0[0-7]{0,2}|.)|[^])/s.exec(rest)[0];
        at += token.length;
        step = atom(token);
      }
      const q = /^(?:([*+?])|\{(\d+)(?:,(\d*))?\})\??/.exec(pattern.slice(at));
      if (q) {
        if (start !== quantifiers) return null;
        quantifiers++;
        at += q[0].length;
        const min = q[1] ? Number(q[1] === '+') : Number(q[2]);
        let max = q[1] === '?' ? 1 : Infinity;
        if (!q[1]) max = q[3] === undefined ? min : Number(q[3] || Infinity);
        step = repeat(step, min, max);
      }
      choices.at(-1).push(step);
    }
    return (s, positions) => {
      const ends = new Set();
      for (const branch of choices) {
        let current = positions;
        for (const step of branch) {
          if (!current.size) break;
          current = step(s, current);
        }
        for (const i of current) ends.add(i);
      }
      return ends;
    };
  }

  try {
    new RegExp(pattern); // Syntax check only. Only single atoms run on the native engine.
    const match = group();
    if (!match || at !== pattern.length) return null;
    return s => match(s, new Set(Array.from({ length: s.length + 1 }, (_, i) => i))).size > 0;
  } catch {
    return null;
  }
}

// Pratt parser. Keep token offsets in the original string for diagnostics.
/** @typedef {{type:string,name?:string,value?:unknown,args?:Ast[]}} Ast */
/** @typedef {{code:'E044'|'E066',message:string,at:number}} ParseError */
/** @param {string} src @returns {{ast:Ast|null,error:ParseError|null}} */
export function parseExpr(src) {
  let pos = 0;
  let at = 0;
  let token, value;
  const heights = new Map();

  function fail(message, code = 'E044', offset = at) {
    throw { code, message, at: offset };
  }

  function next() {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
    at = pos;
    if (pos === src.length) {
      token = 'end';
      return;
    }
    const ch = src[pos];
    if (ch === '"' || ch === "'") {
      pos++;
      value = '';
      while (pos < src.length && src[pos] !== ch) {
        let c = src[pos++];
        if (c === '\n' || c === '\r') fail('Unexpected line break in string.');
        if (c === '\\') {
          c = escapes.get(src[pos++]);
          if (c === undefined) fail('Invalid escape.');
        }
        value += c;
      }
      if (pos >= src.length) fail('Unclosed string.');
      pos++;
      token = 'literal';
      return;
    }
    const part = /^(?:([a-zA-Z_]\w*)|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|&&|\|\||[!=<>]=|[!*/%+<>?:()[\].,-])/.exec(src.slice(pos));
    if (!part) fail('Unexpected character.');
    pos += part[0].length;
    if (part[1]) {
      if (forbidden.has(part[1])) fail('Reserved name.');
      token = 'name';
      value = part[1];
    } else if (part[2]) {
      token = 'literal';
      value = Number(part[2]);
    } else token = part[0];
  }

  function take(symbol) {
    if (token !== symbol) return false;
    next();
    return true;
  }

  function expect(symbol) {
    if (!take(symbol)) fail(`Expected ${symbol}.`);
  }

  function height(ast, depth) {
    if (depth > MAX_EXPR_DEPTH) fail('Expression nested too deeply.');
    heights.set(ast, depth);
    return ast;
  }

  function branch(type, name, args) {
    return height({ type, name, args }, 1 + Math.max(0, ...args.map(arg => heights.get(arg) ?? 0)));
  }

  function primary() {
    const name = value;
    const start = at;
    if (take('(')) {
      const ast = expression();
      expect(')');
      return height(ast, (heights.get(ast) ?? 0) + 1);
    }
    if (take('literal')) return { type: 'literal', value: name };
    if (!take('name')) fail('Expected a value.');
    if (!take('(')) {
      if (constants.has(name)) return { type: 'literal', value: constants.get(name) };
      return { type: 'name', name };
    }
    if (!functions.has(name) && !numeric.has(name)) fail('Unknown function.', 'E044', start);
    const args = [];
    if (!take(')')) {
      do {
        args.push(expression());
      } while (take(','));
      expect(')');
    }
    if (name === 'matches' && (args[1]?.type !== 'literal' || !compilePattern(args[1].value))) {
      fail('Invalid or unsafe matches pattern.', 'E066', start);
    }
    return branch('call', name, args);
  }

  function unary() {
    const op = token;
    if (take('!') || take('-')) return branch('op', op, [unary()]);
    let ast = primary();
    while (token === '.' || token === '[') {
      if (take('.')) {
        const key = value;
        if (!take('name')) fail('Expected a member name.');
        ast = branch('member', key, [ast]);
      } else {
        next();
        const key = value;
        if (token !== 'literal' || (typeof key !== 'string' && !Number.isSafeInteger(key)) ||
            forbidden.has(key)) fail('Invalid index.');
        next();
        expect(']');
        ast = branch('member', key, [ast]);
      }
    }
    return ast;
  }

  function expression(min = 0) {
    let left = unary();
    while (precedence.get(token) >= min) {
      const op = token;
      next();
      left = branch('op', op, [left, expression(precedence.get(op) + 1)]);
    }
    if (!min && take('?')) {
      const yes = expression();
      expect(':');
      return branch('op', '?', [left, yes, expression()]);
    }
    return left;
  }

  try {
    if (typeof src !== 'string' || src.length > MAX_EXPR) fail('Invalid expression or length.');
    next();
    const ast = expression();
    if (token !== 'end') fail('Unexpected token.');
    return { ast, error: null };
  } catch (error) {
    return { ast: null, error };
  }
}

/** Free names in first-use order. @param {Ast} ast @returns {Set<string>} */
export function namesOf(ast) {
  const names = new Set();
  const pending = [ast];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    if (own(item, 'type') === 'name' && typeof own(item, 'name') === 'string') names.add(item.name);
    const args = own(item, 'args');
    if (Array.isArray(args)) {
      for (let i = args.length - 1; i >= 0; i--) pending.push(args[i]);
    }
  }
  return names;
}

function own(obj, key) {
  if (obj == null || forbidden.has(key) || !Object.hasOwn(obj, key)) return null;
  return obj[key] ?? null;
}

// Apply the same own-key policy to whole values, including str() and
// templates that return an object without any explicit member access.
function safeValue(value, depth = 0) {
  if (!value || typeof value !== 'object') return value;
  if (depth >= MAX_JSON_DEPTH) return null;
  const copy = Array.isArray(value) ? [] : Object.create(null);
  for (const key of Object.keys(value)) {
    if (!forbidden.has(key)) copy[key] = safeValue(value[key], depth + 1);
  }
  return copy;
}

function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}

function str(v) {
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function float(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())) return null;
  return Number(v);
}

function round(x, digits = MIN_DIGITS) {
  if (typeof x !== 'number' || !Number.isInteger(digits) || digits < MIN_DIGITS || digits > MAX_DIGITS) {
    return null;
  }
  // Shift the decimal exponent so a tie such as 1.005 stays a tie.
  const [base, exponent = '0'] = Math.abs(x).toString().split('e');
  const shifted = Number(base + 'e' + (Number(exponent) + digits));
  if (!Number.isFinite(shifted) || Number.isInteger(shifted)) return x;
  return Math.sign(x) * Math.round(shifted) / 10 ** digits;
}

function extrema(fn, args) {
  const values = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  if (!values.length || !values.every(Number.isFinite)) return null;
  return values.reduce((a, b) => fn(a, b));
}

function string(v) {
  return typeof v === 'string';
}

const functions = new Map([
  ['len', v => string(v) || Array.isArray(v) ? v.length :
    v && typeof v === 'object' ? Object.keys(v).length : null],
  ['lower', s => string(s) ? s.toLowerCase() : null],
  ['upper', s => string(s) ? s.toUpperCase() : null],
  ['trim', s => string(s) ? s.trim() : null],
  ['contains', (a, b) => Array.isArray(a) ? a.some(item => equal(item, b)) :
    string(a) && string(b) ? a.includes(b) : null],
  ['startsWith', (s, p) => string(s) && string(p) ? s.startsWith(p) : null],
  ['endsWith', (s, p) => string(s) && string(p) ? s.endsWith(p) : null],
  ['matches', (s, p) => string(s) ? compilePattern(p)?.(s.slice(0, MAX_MATCH_INPUT)) ?? null : null],
  ['isEmail', s => string(s) ? /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(s) : null],
  ['isNumber', v => Number.isFinite(float(v))],
  ['int', v => {
    const n = float(v);
    return n === null ? null : Math.trunc(n);
  }],
  ['float', float], ['str', str], ['round', round],
  ['min', Math.min], ['max', Math.max]
]);
const numeric = new Map([
  ['abs', Math.abs], ['floor', Math.floor], ['ceil', Math.ceil], ['sqrt', Math.sqrt],
  ['exp', Math.exp], ['log', Math.log], ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan],
  ['pow', Math.pow], ['atan2', Math.atan2], ['clamp', (x, lo, hi) => Math.min(hi, Math.max(x, lo))]
]);

function call(name, args) {
  if (numeric.has(name)) {
    const fn = numeric.get(name);
    return args.length === fn.length && args.every(Number.isFinite) ? fn(...args) : null;
  }
  const fn = functions.get(name);
  if (name === 'min' || name === 'max') return extrema(fn, args);
  if (name === 'round' && args.length === 2) return round(...args);
  if (!fn || args.length !== fn.length) return null;
  return fn(...args);
}

function binary(op, a, b) {
  if (op === '==') return equal(a, b);
  if (op === '!=') return !equal(a, b);
  if (op === '+' && (string(a) || string(b))) return str(a) + str(b);
  const numbers = typeof a === 'number' && typeof b === 'number';
  if (!numbers && !(string(a) && string(b))) return null;
  switch (op) {
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
  }
  if (!numbers) return null;
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '%': return a % b;
    default: return null;
  }
}

/** @typedef {{kind:'budget'|'non-finite'|'too-long',message:string}} EvalError */
/** @param {Ast} ast @param {object} scope @returns {{value:unknown,error:EvalError|null}} */
export function evalExpr(ast, scope) {
  let visits = 0;
  function visit(item) {
    if (++visits > MAX_VISITS) throw { kind: 'budget', message: 'Expression visit limit exceeded.' };
    const v = compute(item);
    if (typeof v === 'number' && !Number.isFinite(v)) {
      throw { kind: 'non-finite', message: 'The result is not a finite number.' };
    }
    if (string(v) && v.length > MAX_STRING_RESULT) {
      throw { kind: 'too-long', message: 'The result is too long.' };
    }
    return v;
  }

  function compute(item) {
    const type = own(item, 'type');
    const name = own(item, 'name');
    if (type === 'literal') return safeValue(own(item, 'value'));
    if (type === 'name') return safeValue(own(scope, name));
    const args = own(item, 'args');
    if (!Array.isArray(args)) return null;
    if (type === 'member') return own(visit(args[0]), name);
    if (type === 'call') return call(name, args.map(visit));
    if (type !== 'op') return null;
    const a = visit(args[0]);
    if (name === '?') return visit(a ? args[1] : args[2]);
    if (name === '&&') return a && visit(args[1]);
    if (name === '||') return a || visit(args[1]);
    if (name === '!') return !a;
    if (name === '-' && args.length === 1) return typeof a === 'number' ? -a : null;
    return binary(name, a, visit(args[1]));
  }

  try {
    return { value: visit(ast), error: null };
  } catch (error) {
    return { value: null, error: error.kind ? error : null };
  }
}

function closingBraces(s, start) {
  let quote;
  for (let i = start; i < s.length; i++) {
    if (quote) {
      if (s[i] === '\\') i++;
      else if (s[i] === quote) quote = null;
    } else if (s[i] === '"' || s[i] === "'") quote = s[i];
    else if (s.startsWith('}}', i)) return i;
  }
  return -1;
}

/** Render JSON values only. Callers decide which fields permit templates.
 * @param {unknown} value @param {object} scope
 * @returns {{value:unknown,errors:object[]}}
 */
export function renderTemplates(value, scope) {
  const errors = [];
  function failed(error, path) {
    errors.push({ ...error, path });
    return `⟦${error.message}⟧`;
  }

  function render(s, path) {
    let out = '';
    let pos = 0;
    for (;;) {
      const start = s.indexOf('{{', pos);
      if (start < 0) return out + s.slice(pos);
      if (s[start - 1] === '\\') {
        out += s.slice(pos, start - 1) + '{{';
        pos = start + 2;
        continue;
      }
      out += s.slice(pos, start);
      const end = closingBraces(s, start + 2);
      if (end < 0) return out + failed({ code: 'E044', message: 'Unclosed template.', at: start }, path);
      const parsed = parseExpr(s.slice(start + 2, end));
      const result = parsed.error ? parsed : evalExpr(parsed.ast, scope);
      pos = end + 2;
      if (result.error) out += failed(result.error, path);
      else if (start === 0 && pos === s.length) return result.value;
      else out += str(result.value);
    }
  }

  function walk(item, path) {
    if (string(item)) return render(item, path);
    if (!item || typeof item !== 'object') return item;
    if (path.length >= MAX_JSON_DEPTH) return null;
    const out = Array.isArray(item) ? [] : Object.create(null);
    for (const key of Object.keys(item)) {
      if (!forbidden.has(key)) out[key] = walk(item[key], path.concat(key));
    }
    return out;
  }
  return { value: walk(value, []), errors };
}
