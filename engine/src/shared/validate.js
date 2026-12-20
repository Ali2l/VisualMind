import * as C from './caps.js';
import { CODES } from './codes.js';
import { BLOCKS, SHAPES, describe, list, own, record, registered, typesOf } from './shapes.js';
import { detached, expandedPaths, expressions, ORIGIN, templateFields } from './normalize.js';
import { parseExpr, evalExpr, namesOf } from './expr.js';
import { defaultsOf, overlay, coerceInput } from './inputs.js';
import { effectiveBasis } from './evidence.js';
import { classifyLink, dirOf } from './text.js';
import { parseRef } from './refs.js';
import { getPath } from './jsonpath.js';
import { GRAMMAR_BY_LANG } from './langmap.js';

const MAX_FINDINGS = 100;
const reserved = new Set(['__proto__', 'constructor', 'prototype']);
const invalidIds = new Set([...reserved, 'toString', 'valueOf', 'hasOwnProperty']);
const variables = new Set('PI E x true false null len lower upper trim contains startsWith endsWith matches isEmail isNumber int float str min max abs floor ceil sqrt exp log round pow atan2 clamp sin cos tan'.split(' '));
const runtime = new Set(['runtime', 'recorded']);
const synthetic = new Set(['illustrative', 'conceptual', 'hypothetical']);
const idFields = new Set(['Id', 'StepId', 'ScenarioId', 'ViewId', 'Kind', 'Variable']);
const fields = value => record(value) ? Object.keys(value) : [];
const has = (value, key) => value != null && typeof key === 'string' && Object.hasOwn(value, key);
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;

function child(path, key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? (path ? path + '.' : '') + key : path + '[' + JSON.stringify(key) + ']';
}

function display(value) {
  if (typeof value === 'string') return JSON.stringify(value.length > C.MAX_LABEL ? value.slice(0, C.MAX_LABEL) + '…' : value);
  if (value === undefined) return 'a missing value';
  if (value === null) return 'null';
  if (Array.isArray(value)) return `an array of ${value.length} items`;
  return typeof value === 'object' ? 'an object' : String(value);
}

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return Infinity;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(a[i] !== b[j])));
    }
    row = next;
  }
  return row[b.length];
}

function unknown(ctx, path, key, valid) {
  let closest, best = 3;
  for (const candidate of valid) {
    const cost = distance(key, candidate);
    if (cost < best) { best = cost; closest = candidate; }
  }
  const hint = closest ? `Did you mean "${closest}"? ` : '';
  ctx.report('E002', path, key, hint + 'Allowed keys are ' + valid.join(', ') + '.');
}

function unique(ctx, seen, id, path) {
  if (typeof id !== 'string') return;
  if (seen.has(id)) ctx.report('E010', path, id);
  seen.add(id);
}

function enumError(ctx, path, value, allowed) {
  ctx.report('E003', path, value, 'Choose one of ' + (allowed.join(', ') || '(no types registered)') + '.');
}

function realContact(s) {
  if (/\+\d(?:[ -]?\d){7,14}\b/.test(s)) return true;
  if (!s.includes('@')) return false;
  for (const token of s.split(/\s+/)) {
    const at = token.indexOf('@');
    if (at <= 0) continue;
    const host = /^[a-z0-9.-]+/i.exec(token.slice(at + 1))?.[0]?.toLowerCase().replace(/\.$/, '');
    if (host?.includes('.') && !['example.com', 'example.org', 'example.net'].includes(host)) return true;
  }
  return false;
}

function checkJson(ctx, value, path, basis) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop();
    if (v && typeof v === 'object') {
      if (depth >= C.MAX_JSON_DEPTH) return ctx.report('E006', path, 'excessive JSON depth');
      for (const key of Object.keys(v)) stack.push([v[key], depth + 1]);
    } else if (typeof v === 'number' && !Number.isFinite(v)) ctx.report('E005', path, v);
    else if (synthetic.has(basis) && typeof v === 'string' && realContact(v)) ctx.report('W272', path, 'contact details');
  }
  if ((typeof value === 'string' && value.length > C.MAX_JSON_BYTES / 6 || value && typeof value === 'object') &&
      bytes(value) > C.MAX_JSON_BYTES) ctx.report('E006', path, 'oversized JSON');
}

function checkRef(ctx, raw, path, code = 'E050') {
  const ref = parseRef(raw);
  const source = ref && own(ctx.doc.sources, ref.src);
  if (!ref || !record(source)) return ctx.report(code, path, raw);
  ctx.sources.add(ref.src);
  if (!ref.lines) return;
  const [start, end] = ref.lines;
  const excerpt = own(ctx.doc.rendered?.sources, ref.src);
  const lines = ctx.lines.get(ref.src);
  if (source.cite !== undefined || (Array.isArray(source.lines) && source.lines.every(Number.isFinite) &&
      (start < source.lines[0] || end > source.lines[1])) ||
      (lines !== undefined && end > lines) ||
      (ctx.resolved && Number.isFinite(excerpt?.totalLines) && end > excerpt.totalLines)) {
    ctx.report(code, path, raw);
  }
}

function checkLink(ctx, href, path, external, label) {
  const link = classifyLink(href);
  if (link.kind === 'external') {
    if (label && /^[a-z0-9.-]+$/i.test(label) && label.includes('.') &&
        label.toLowerCase() !== new URL(href).hostname) ctx.report('W320', path, label);
    return;
  }
  if (external || typeof href !== 'string' || !href.startsWith('#')) return ctx.report('E091', path, href);
  const { id, kind } = link;
  if (kind === 'src') return checkRef(ctx, link.ref, path, 'E090');
  if (kind === 'entity' && has(ctx.doc.entities, id)) { ctx.entities.add(id); return; }
  if (kind === 'view' && ctx.views.has(id)) return;
  if (kind === 'term' && ctx.terms.has(id)) return;
  const expanded = ctx.flows.get(link.flow)?.get(link.scenario);
  if (expanded && (kind === 'scenario' || expanded.indices.has(link.step))) {
    if (kind === 'step') warnGenerated(ctx, expanded.steps[expanded.indices.get(link.step)], path);
    return;
  }
  ctx.report('E090', path, href);
}

// Extract links in one forward scan. Code spans and malformed delimiters
// cannot restart a search over the remainder of a long string.
function prose(ctx, s, path, rich, ar) {
  let open = -1;
  let visible = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '`') {
      const end = s.indexOf('`', i + 1);
      if (end !== -1) { i = end; visible += ' '; continue; }
    }
    if (rich && s[i] === '[') open = i;
    if (rich && open >= 0 && s.startsWith('](', i)) {
      const end = s.indexOf(')', i + 2);
      if (end < 0) break;
      checkLink(ctx, s.slice(i + 2, end), path, false, s.slice(open + 1, i));
      open = -1;
      i = end;
    } else visible += s[i];
  }
  if (!ar) return;
  if (!rich && /[A-Za-z][0-9_./:()[\]-]|[0-9_./:()[\]-][A-Za-z]/.test(visible)) ctx.report('W215', path, visible);
  if (/[\u2190-\u21ff]|->|=>|<-/.test(visible)) ctx.report('W216', path, visible);
  if (/[A-Za-z0-9_][[(]|[\w.]\/[\w.]|--[a-zA-Z]|\d\s*[a-zA-Z]/.test(visible)) ctx.report('W217', path, visible);
}

function checkText(ctx, spec, value, path, max, basis) {
  const bare = typeof value === 'string';
  if (!bare && !record(value)) return ctx.report('E005', path, value, 'Write a string or an object with ar or en.');
  let nonempty = false;
  const keys = bare ? [''] : Object.keys(value);
  if (!bare && (!value.ar || !value.en)) ctx.single++;
  for (const key of keys) {
    const p = bare ? path : child(path, key);
    const s = bare ? value : value[key];
    if (!bare && key !== 'ar' && key !== 'en') {
      if (reserved.has(key)) ctx.report('E011', p, key);
      else unknown(ctx, p, key, ['ar', 'en']);
      continue;
    }
    if (typeof s !== 'string') { ctx.report('E005', p, s); continue; }
    if (s.length) nonempty = true;
    if (!bare && synthetic.has(basis) && realContact(s)) ctx.report('W272', p, 'contact details');
    if (s.length > max) { ctx.report('E007', p, s.length, `Use at most ${max} characters.`); continue; }
    if (/[\u202a-\u202e\u2066-\u2069]/.test(s)) ctx.report('E021', p, 'a direction control');
    const arabic = dirOf(s) === 'rtl';
    if (arabic) ctx.arabic = true;
    prose(ctx, s, p, spec === 'Text', key === 'ar' || (bare && arabic && spec === 'Label'));
  }
  if (!nonempty) ctx.report('E020', path, value);
}

function scalar(ctx, spec, shape, value, path) {
  const { kind, min, max, pattern } = shape;
  if (kind === 'enum') {
    if (!shape.values.includes(value)) enumError(ctx, path, value, shape.values);
  } else if (kind === 'const') {
    if (value !== shape.value) ctx.report(path === 'vx' ? 'E001' : 'E003', path, value, 'Write ' + display(shape.value) + '.');
  } else if (kind === 'number') {
    if (!Number.isFinite(value) || (shape.integer && !Number.isInteger(value)) ||
        value < min || value > max || value <= shape.exclusiveMin) {
      ctx.report('E005', path, value, 'Write a finite ' + (shape.integer ? 'integer' : 'number') +
        (min !== undefined ? ' at least ' + min : '') + (max !== undefined ? ' at most ' + max : '') + '.');
    }
  } else if (kind === 'string') {
    if (typeof value !== 'string') return ctx.report('E005', path, value, 'Write a string.');
    if (idFields.has(spec) && (invalidIds.has(value) || (spec === 'Variable' && variables.has(value)) ||
        (spec === 'StepId' && ['first', 'none'].includes(value)))) ctx.report('E011', path, value);
    else if (value.length > max || (pattern && !pattern.test(value))) {
      ctx.report(shape.code, path, value, pattern ? 'Match ' + pattern.source + '.' : `Use at most ${max} characters.`);
    }
    if (spec === 'Kind' && !ctx.kinds.has(value)) ctx.report('E012', path, value);
    if (spec === 'Lang' && !GRAMMAR_BY_LANG.has(value) && !ctx.unknownLang) {
      ctx.unknownLang = true;
      ctx.report('W277', path, value);
    }
    if (spec === 'Link' || spec === 'External') checkLink(ctx, value, path, spec === 'External');
  } else if (kind === 'null' ? value !== null : typeof value !== kind) {
    ctx.report('E005', path, value, 'Write a ' + kind + ' value.');
  }
}

function fits(format, value) {
  if (!format || format === 'json') return true;
  if (format === 'text') return typeof value === 'string';
  if (format === 'matrix') {
    const matrix = record(value) ? value.values : value;
    if (!Array.isArray(matrix)) return false;
    if (record(value) && (!Array.isArray(value.rows) || !Array.isArray(value.cols) ||
        value.rows.length !== matrix.length || !value.rows.every(x => typeof x === 'string') ||
        !value.cols.every(x => typeof x === 'string'))) return false;
    const width = record(value) ? value.cols.length : matrix[0]?.length;
    return matrix.every(row => Array.isArray(row) && row.length === width && row.every(Number.isFinite));
  }
  if (!Array.isArray(value)) return false;
  if (format === 'table') return value.every(row => record(row) &&
    Object.values(row).every(v => v === null || ['number', 'string', 'boolean'].includes(typeof v)));
  if (format === 'tokens') return value.every(x => typeof x === 'string') ||
    value.every(x => record(x) && typeof x.t === 'string' && (x.id === undefined || Number.isFinite(x.id)));
  return format === 'vector' && value.every(Number.isFinite);
}

function whole(s) {
  if (typeof s !== 'string' || !s.startsWith('{{') || !s.endsWith('}}')) return false;
  let one = false;
  expressions(s, false, (_, closed, start, end) => { one = closed && start === 0 && end === s.length; });
  return one;
}

// Follow one segment at a time to stop at a dynamic leaf. A substituted
// value is available for runtime diagnostics only.
function belowTemplate(value, path) {
  const segment = /\.?[A-Za-z_$][\w$]*|\[(?:\d+|"(?:[^"\\]|\\.)*")\]/y;
  let dynamic = false;
  while (segment.lastIndex < path.length) {
    const start = segment.lastIndex;
    const part = segment.exec(path)?.[0];
    if (!part || (part[0] !== '[' && (part[0] === '.') !== (start > 0))) return false;
    if (whole(value)) dynamic = true;
    if (!dynamic) value = getPath(value, part[0] === '.' ? part.slice(1) : part);
  }
  return dynamic;
}

function marks(ctx, item, value, base, path, raw, rawBase) {
  const format = item.format;
  for (const key of fields(item.marks)) {
    const m = item.marks[key];
    const removed = ['removed', 'rejected'].includes(record(m) ? m.mark : m);
    let allowed = true;
    if (format === 'text') allowed = !key;
    if (format === 'tokens' || format === 'vector') allowed = /^\[\d+\]$/.test(key);
    if (format === 'table') allowed = /^\[\d+\](?:\.[A-Za-z_$][\w$]*)?$/.test(key);
    if (format === 'matrix') allowed = /^(?:values)?\[\d+\]\[\d+\]$/.test(key);
    const lookup = v => format === 'matrix' && record(v) && key.startsWith('[') ? v.values : v;
    if (allowed && (getPath(lookup(value), key) !== undefined || (removed && getPath(lookup(base), key) !== undefined))) continue;
    if (allowed && (belowTemplate(raw, key) || (removed && belowTemplate(rawBase, key)))) {
      if (ctx.viewer && removed) ctx.report('W302', child(path + '.marks', key), key);
      continue;
    }
    ctx.report('E073', child(path + '.marks', key), key);
  }
}

function need(ctx, item, path, key) {
  if (!has(item, key)) ctx.report('E004', child(path, key), undefined, 'Supply the ' + key + ' field.');
}

function checkBlock(ctx, block, path, basis) {
  switch (block.t) {
    case 'code':
      if (has(block, 'ref') === has(block, 'code')) ctx.report('E004', path, block, 'Write exactly one of ref or code.');
      if (has(block, 'ref')) {
        for (const k of ['lang', 'highlight', 'title']) if (has(block, k)) unknown(ctx, path + '.' + k, k, ['t', 'ref']);
      }
      break;
    case 'callout':
      if (block.limits !== undefined && block.tone !== 'analogy') ctx.report('E002', path + '.limits', block.limits);
      if (block.tone === 'conflict' && list(block.refs).length < 2) ctx.report('E004', path + '.refs', block.refs);
      break;
    case 'table':
      for (const [i, row] of list(block.rows).entries()) {
        if (list(row).length !== list(block.head).length) ctx.report('E005', `${path}.rows[${i}]`, row, 'Match the header width.');
      }
      break;
    case 'json':
      if (!fits(block.format, block.value)) ctx.report('E074', path + '.value', block.value);
      marks(ctx, block, block.value, undefined, path);
      break;
    case 'diff': marks(ctx, block, block.after, block.before, path); break;
    case 'trace': case 'log':
      if (runtime.has(basis) && !block.origin) ctx.report('E059', path + '.origin');
      if (block.t === 'log' && basis === 'illustrative' && list(block.lines).some(line => {
        const s = record(line) ? line.text : line;
        return typeof s === 'string' && /\d\s*(?:ms|sec|s\b|MB|KB|%)/i.test(s);
      })) ctx.report('W310', path + '.lines', 'measurement-like numbers');
      break;
    case 'hypotheses': ctx.hypotheses = true; break;
    case 'figure': {
      const view = ctx.views.get(block.view);
      if (!view || registered(ctx.schemas, view.type)?.figure === false) ctx.report('E063', path + '.view', block.view);
      break;
    }
  }
}

function semantic(ctx, spec, item, path, basis) {
  if (spec === 'Source') {
    if (['path', 'code', 'cite'].filter(k => has(item, k)).length !== 1 ||
        (!has(item, 'path') && ['lines', 'expect', 'optional'].some(k => has(item, k))) ||
        (has(item, 'cite') && has(item, 'lang'))) ctx.report('E051', path, item);
    if (Array.isArray(item.lines) && item.lines.every(Number.isFinite) && item.lines[0] > item.lines[1]) {
      ctx.report('E005', path + '.lines', item.lines, 'Write an ascending inclusive range.');
    }
  }
  if (spec === 'Block' || spec === 'Source') {
    if (typeof item.code === 'string' && item.code.split('\n', C.MAX_INLINE_LINES + 2).length -
        Number(item.code.endsWith('\n')) > C.MAX_INLINE_LINES) ctx.report('E006', path + '.code', 'too many lines');
  }
  if (spec === 'Meta') {
    const langs = list(item.langs);
    if (!langs.includes(item.lang) || langs.length !== new Set(langs).size || langs.length > 2) {
      ctx.report('E022', path + '.langs', item.langs);
    }
  }
  if (spec === 'Block') checkBlock(ctx, item, path, basis);
  if ((spec === 'Block' && item.t === 'quiz') || spec === 'Predict') {
    if (Number.isInteger(item.answer) && item.answer >= list(item.options).length) {
      ctx.report('E005', path + '.answer', item.answer, 'Choose a zero-based index in options.');
    }
  }
  if (spec === 'Input') {
    if (item.type === 'range') for (const k of ['min', 'max']) need(ctx, item, path, k);
    if (item.type === 'select') need(ctx, item, path, 'options');
    if (Number.isFinite(item.min) && Number.isFinite(item.max) && item.min > item.max) {
      ctx.report('E005', path + '.min', item.min, 'Use a minimum no greater than max.');
    }
  }
  if (spec === 'Calc') {
    if (item.expr === undefined) {
      need(ctx, item, path, 'show');
      need(ctx, item, path, 'value');
    } else if (item.show !== undefined || item.value !== undefined) ctx.report('E002', path, item, 'Use expr or show and value.');
  }
  if (spec === 'Entity') {
    if (item.drill !== undefined && !ctx.views.has(item.drill)) ctx.report('E034', path + '.drill', item.drill);
    for (const [i, id] of list(item.dependsOn).entries()) {
      if (!has(ctx.doc.entities, id)) ctx.report('E034', `${path}.dependsOn[${i}]`, id);
      else ctx.entities.add(id);
    }
  }
  if (spec === 'Hypothesis' && item.state === 'confirmed' && !list(item.refs).length) {
    ctx.report('W245', path + '.refs');
  }
  if (['Entity', 'Card', 'Step'].includes(spec) && !list(item.refs).length) {
    if (item.status === 'verified') ctx.report('W240', path + '.status', item.status);
    if (item.status === 'measured') ctx.report('W260', path + '.status', item.status);
    if (spec === 'Step' && basis === 'code-derived') ctx.report('W241', path + '.refs');
  }
}

function inspect(ctx, spec, value, path, basis, depth = 0) {
  if (ctx.full()) return;
  if (depth > C.MAX_JSON_DEPTH) return ctx.report('E006', path, 'excessive nesting');
  if (spec === 'StepOrUse') spec = own(value, 'use') === undefined ? 'Step' : 'Use';
  if (spec === 'Ref') checkRef(ctx, value, path);
  if (spec === 'Mark' && value === 'masked' && !ctx.resolved) ctx.report('E057', path, value);
  if (spec === 'Json') return checkJson(ctx, value, path, basis);
  if (spec === 'Block' || spec === 'View') {
    if (!record(value)) return ctx.report('E005', path, value, 'Write an object.');
    const key = spec === 'View' ? 'type' : 't';
    if (!has(value, key)) return need(ctx, value, path, key);
    if (!describe(spec, value, ctx.schemas)) {
      return enumError(ctx, path + '.' + key, value[key], spec === 'View' ? typesOf(ctx.schemas) : Object.keys(BLOCKS));
    }
  }
  const shape = describe(spec, value, ctx.schemas);
  if (typeof shape === 'string') return inspect(ctx, shape, value, path, basis, depth);
  if (!shape) return ctx.report('E005', path, value);
  if (shape.kind === 'text') checkText(ctx, spec, value, path, shape.max, basis);
  if (typeof value === 'string' && synthetic.has(basis) && realContact(value)) ctx.report('W272', path, 'contact details');
  if (shape.kind === 'text') return;
  if (shape.kind === 'array' || shape.kind === 'tuple') {
    if (!Array.isArray(value)) return ctx.report('E005', path, value, 'Write an array.');
    if (shape.kind === 'tuple' && value.length !== shape.items.length) return ctx.report('E005', path, value);
    if (value.length > shape.max || value.length < shape.min) ctx.report('E006', path, value);
    for (let i = 0; i < value.length && i < (shape.max ?? Infinity) && !ctx.full(); i++) {
      const childSpec = shape.kind === 'tuple' ? shape.items[i] : shape.items;
      inspect(ctx, childSpec, value[i], path + '[' + i + ']', basis, depth + 1);
    }
    return;
  }
  if (shape.kind !== 'object' && shape.kind !== 'dict') return scalar(ctx, spec, shape, value, path);
  if (!record(value)) return ctx.report('E005', path, value, 'Write an object.');
  if (['View', 'Flow', 'Scenario', 'Block'].includes(spec)) basis = value.basis ?? basis;
  const keys = Object.keys(value);
  if (keys.length > shape.max) ctx.report('E006', path, keys.length);
  if (shape.required) {
    for (const key of shape.required) need(ctx, value, path, key);
    if (spec === 'Document' && ctx.resolved) need(ctx, value, path, 'rendered');
    if (spec === 'Step') {
      const conflict = SHAPES.Step.fields.outcome.values.includes(value.status) ? 'status' :
        ['error', 'wait', 'retry'].includes(value.kind) ? 'kind' : null;
      if (conflict && has(value, 'outcome')) ctx.report('E002', path + '.' + conflict, value[conflict], 'Keep only outcome.');
    }
  }
  for (const key of keys) {
    if (ctx.full()) break;
    const next = child(path, key);
    if (reserved.has(key)) { ctx.report('E011', next, key); continue; }
    if (shape.kind === 'dict') {
      if (shape.keys) scalar(ctx, shape.keys, SHAPES[shape.keys], key, next);
      inspect(ctx, shape.items, value[key], next, basis, depth + 1);
    } else if (!has(shape.fields, key)) {
      unknown(ctx, next, key, Object.keys(shape.fields));
    } else if (!ctx.resolved && ((spec === 'Document' && key === 'rendered') || (spec === 'Block' && key === 'mml'))) {
      ctx.report('E057', next, key);
    } else inspect(ctx, shape.fields[key], value[key], next, basis, depth + 1);
  }
  semantic(ctx, spec, value, path, basis);
}

function warnGenerated(ctx, step, path) {
  if (step?.[ORIGIN]?.generated) ctx.report('W235', path, step.id);
}

function same(a, b, depth = 0) {
  if (depth > C.MAX_JSON_DEPTH) return false;
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => has(b, k) && same(a[k], b[k], depth + 1));
}

function accepts(input, value) {
  if (!record(input)) return false;
  if (input.type === 'list' && !Array.isArray(value)) return false;
  if (['number', 'range'].includes(input.type) && typeof value !== 'number') return false;
  return coerceInput(input, value).ok;
}

// Parse each occurrence once. The bound functions below are reused for
// defaults and all given combinations, including an unselected scenario.
function compile(ctx, source, names, path) {
  let parsed = ctx.parsed.get(source);
  if (!parsed) {
    parsed = parseExpr(source);
    parsed.names = parsed.ast ? namesOf(parsed.ast) : [];
    ctx.parsed.set(source, parsed);
  }
  const { ast, error } = parsed;
  if (error) {
    ctx.report(error.code, path, error.message);
    return () => null;
  }
  for (const name of parsed.names) {
    ctx.reads?.add(name);
    if (!names.has(name)) ctx.report('E044', path, name, 'Declare this name in scope or use a declared input or variable.');
  }
  return scope => {
    const result = evalExpr(ast, scope);
    if (result.error) ctx.report('E044', path, result.error.message);
    return result.value;
  };
}

function compileValue(ctx, value, names, path, literal, depth = 0) {
  if (depth > C.MAX_JSON_DEPTH) return null;
  if (value && typeof value === 'object') {
    const children = [];
    for (const k of Object.keys(value)) {
      const p = Array.isArray(value) ? path + '[' + k + ']' : child(path, k);
      const run = compileValue(ctx, value[k], names, p, literal, depth + 1);
      if (run) children.push([k, run]);
    }
    if (!children.length) return null;
    return scope => {
      const out = Array.isArray(value) ? value.slice() : overlay(value);
      // A watch can embed its previous value more than once. Bound the
      // expansion during construction, before a later step can double it.
      let size = 0;
      for (const [key, run] of children) {
        const part = run(scope);
        if (part && typeof part === 'object') size += bytes(part);
        else if (typeof part === 'string') size += part.length;
        if (size > C.MAX_JSON_BYTES) {
          ctx.report('E006', path, 'oversized template output');
          return null;
        }
        out[key] = part;
      }
      return out;
    };
  }
  if (typeof value !== 'string' || !value.includes('{{')) return null;
  const parts = [];
  let pos = 0;
  expressions(value, false, (src, closed, open, end) => {
    if (!closed || !names) ctx.report('E044', path, closed ? 'a disallowed template' : 'an unclosed template');
    if (literal) ctx.report('E049', path, 'a template');
    if (closed && !names) {
      const { error } = parseExpr(src);
      if (error) ctx.report(error.code, path, error.message);
    } else if (closed) {
      parts.push({ prefix: value.slice(pos, open), run: compile(ctx, src, names, path) });
      pos = end;
    }
  });
  if (!parts.length) return null;
  if (parts.length === 1 && !parts[0].prefix && pos === value.length) return parts[0].run;
  return scope => {
    let out = '';
    for (const part of parts) {
      const v = part.run(scope);
      out += part.prefix + (typeof v === 'string' ? v : JSON.stringify(v));
      if (out.length > C.MAX_JSON_BYTES) {
        ctx.report('E006', path, 'oversized template output');
        return null;
      }
    }
    return out + value.slice(pos);
  };
}

function checkStep(ctx, step, path, vars, scenarios, ids, dynamic, recorded, inputNames, names, literals) {
  const local = has(step, 'at') && !has(step, 'from') && !has(step, 'to') && !has(step, 'data');
  const transfer = !has(step, 'at') && has(step, 'from') && has(step, 'to') && step.from !== step.to &&
    !has(step, 'in') && !has(step, 'out');
  if ((!local && !transfer) || (step.outcome === 'skip' && (step.set || step.unset || step.badge)) ||
      (step.against === 'first' && !step.channel)) ctx.report('E041', path, step);
  for (const key of ['at', 'from', 'to']) if (typeof step[key] === 'string') ctx.entities.add(step[key]);
  for (const id of [...fields(step.badge), ...list(step.focus)]) ctx.entities.add(id);
  const options = list(step.decision?.options);
  for (const key of fields(step.marks)) {
    compileValue(ctx, step.marks[key]?.note, null, child(path + '.marks', key) + '.note');
  }
  if (step.decision?.options !== undefined) {
    const matches = options.filter(o => same(o?.label, step.decision.a));
    if (matches.length !== 1 || matches[0]?.to !== undefined) ctx.report('E041', path + '.decision.options', options);
    for (const [i, opt] of options.entries()) {
      if (opt?.to !== undefined && !scenarios.has(opt.to)) ctx.report('E043', `${path}.decision.options[${i}].to`, opt.to);
    }
  }
  for (const key of fields(step.set)) if (!vars.has(key)) ctx.report('E048', child(path + '.set', key), key);
  for (const [i, key] of list(step.unset).entries()) {
    if (!vars.has(key)) ctx.report('E048', `${path}.unset[${i}]`, key);
  }
  if (!step.text && (local || step.decision || ['error', 'retry', 'wait'].includes(step.outcome))) ctx.report('W230', path + '.text');
  const labels = typeof step.label === 'string' ? [step.label] : Object.values(step.label ?? {});
  if (labels.some(s => typeof s === 'string' && s.length > C.MAX_ID)) ctx.report('W210', path + '.label', step.label);
  if (step.against !== undefined) warnGenerated(ctx, ids.get(step.against), path + '.against');
  if (recorded && step.when !== undefined) ctx.report('E049', path + '.when', step.when);
  const when = step.when === undefined ? null : compile(ctx, step.when, inputNames, path + '.when');
  const fieldsToRun = [];
  const set = [];
  for (const key of templateFields('Step', dynamic)) {
    if (!has(step, key)) continue;
    const p = path + '.' + key;
    if (key === 'set') {
      for (const id of fields(step.set)) {
        set.push({ id, run: compileValue(ctx, step.set[id], names, child(p, id), recorded), value: step.set[id] });
      }
      continue;
    }
    const run = compileValue(ctx, step[key], key === 'dur' ? inputNames : names, p, recorded);
    if (run) fieldsToRun.push({ key, run, path: p });
    if (['attempt', 'dur'].includes(key) && typeof step[key] === 'string' && !whole(step[key])) {
      ctx.report('E044', p, step[key], 'Write a number or a single template.');
    }
  }
  for (const [i, calc] of list(step.calc).entries()) {
    if (!record(calc)) continue;
    const p = `${path}.calc[${i}]`;
    compileValue(ctx, calc.label, null, p + '.label');
    if (calc.expr !== undefined) fieldsToRun.push({ key: 'expr', run: compile(ctx, calc.expr, names, p + '.expr') });
  }
  for (const slot of ['data', 'in', 'out']) {
    if (!has(step, slot)) continue;
    if (!fieldsToRun.some(field => field.key === slot) && !fits(step.format, step[slot])) {
      ctx.report('E074', path + '.' + slot, step[slot]);
    }
    if (literals.length) {
      const stack = [step[slot]];
      while (stack.length) {
        const current = stack.pop();
        if (literals.some(v => same(v, current))) { ctx.report('W236', path + '.' + slot, 'a literal input value'); break; }
        if (current && typeof current === 'object') for (const child of Object.values(current)) stack.push(child);
      }
    }
  }
  const unset = list(step.unset).filter(k => typeof k === 'string');
  const changes = [...new Set([...fields(step.set), ...unset]), ...fields(step.badge).map(k => '#' + k)];
  const slots = ['data', 'in', 'out'].filter(k => has(step, k));
  const templated = set.some(item => item.run) || fieldsToRun.some(field => field.key !== 'expr');
  return { path, when, set, unset, changes, slots, fieldsToRun, dynamic, recorded, templated };
}

// Copied steps are identical objects. Share their evaluation only while
// both the inherited initializers and every preceding step also match.
function executionPaths(paths) {
  const roots = new Map();
  for (const [id, entry] of paths) {
    const ancestors = new Set();
    let current = id;
    while (paths.has(current) && !ancestors.has(current)) {
      ancestors.add(current);
      current = paths.get(current).scenario.extends;
    }
    const chain = [...ancestors].reverse().filter(key => paths.get(key).scenario.init !== undefined);
    const key = JSON.stringify(chain);
    if (!roots.has(key)) roots.set(key, { chain, next: new Map() });
    let { next } = roots.get(key);
    for (const step of entry.steps) {
      if (!next.has(step)) next.set(step, new Map());
      next = next.get(step);
    }
  }
  return roots.values();
}

function runPaths(ctx, root, plans, inputs, initial) {
  const pending = [];
  const stack = [];
  function branch(next, scope, previous, changes, channels, first, byId) {
    for (const [step, children] of next) {
      stack.push({ step, children, previous, scope: overlay(scope), changes: new Set(changes),
        channels: new Map(channels), first: new Map(first), byId: new Map(byId) });
    }
  }
  branch(root, initial);
  while (stack.length && !ctx.full()) {
    const state = stack.pop();
    const { scope, changes, channels, first, byId } = state;
    let { step, children, previous } = state;
    while (true) {
      const visible = runStep(step, previous, scope, changes, channels, first, byId);
      if (visible) previous = step.par;
      if (children.size !== 1) {
        if (children.size) branch(children, scope, previous, changes, channels, first, byId);
        break;
      }
      [step, children] = children.entries().next().value;
    }
  }
  function runStep(step, previous, scope, changes, channels, first, byId) {
    const plan = plans.get(step);
    if (!plan) return false;
    const visible = !plan.when || !!plan.when(inputs);
    if (visible && (!step.par || step.par !== previous)) changes.clear();
    const keys = plan.slots;
    const slots = keys.length ? Object.create(null) : null;
    for (const key of keys) slots[key] = step[key];
    for (let i = 0; i < plan.set.length; i++) {
      const entry = plan.set[i];
      pending[i] = entry.run ? entry.run(scope) : entry.value;
    }
    for (const field of plan.fieldsToRun) {
      if (field.key === 'in') {
        slots.in = field.run(scope);
        if (!fits(step.format, slots.in)) ctx.report('E074', field.path, slots.in);
      }
    }
    if (visible && step.outcome !== 'skip') {
      if (step.par) {
        for (const key of plan.changes) {
          if (changes.has(key)) ctx.report('E047', plan.path, key);
          changes.add(key);
        }
      }
      for (let i = 0; i < plan.set.length; i++) scope[plan.set[i].id] = pending[i];
      for (const key of plan.unset) delete scope[key];
    }
    for (const field of plan.fieldsToRun) {
      if (field.key === 'in') continue;
      const result = field.run(field.key === 'dur' ? inputs : scope);
      if (has(slots, field.key)) {
        slots[field.key] = result;
        if (!fits(step.format, result)) ctx.report('E074', field.path, result);
      }
      if (field.key === 'attempt' && (!Number.isInteger(result) || result < C.MIN_ATTEMPT || result > C.MAX_ATTEMPT)) {
        ctx.report('E005', field.path, result);
      }
      if (field.key === 'dur' && !Number.isFinite(result)) ctx.report('E005', field.path, result);
    }
    if (!keys.length) {
      if (step.marks) marks(ctx, step, undefined, undefined, plan.path);
      return visible;
    }
    let base = step.against === 'first' ? first.get(step.channel) :
      step.against === 'none' ? undefined : step.against === undefined ? channels.get(step.channel) : byId.get(step.against);
    const snapshot = key => ({ value: slots[key], raw: plan.dynamic ? step[key] : undefined });
    if (keys.length === 2 && step.against !== 'none') base = snapshot('in');
    const value = snapshot(keys.at(-1));
    if (has(step, 'marks')) marks(ctx, step, value.value, base?.value, plan.path, value.raw, base?.raw);
    if (visible) {
      byId.set(step.id, value);
      if (step.channel) {
        if (!first.has(step.channel)) first.set(step.channel, snapshot(keys[0]));
        channels.set(step.channel, value);
      }
    }
    return visible;
  }
}

function checkFlow(ctx, id, flow) {
  ctx.reads = new Set();
  const root = child('flows', id);
  const inputs = list(flow.inputs);
  const watch = list(flow.watch);
  const scenarios = list(flow.scenarios);
  if (inputs.length > C.MAX_INPUTS || watch.length > C.MAX_WATCH || scenarios.length > C.MAX_SCENARIOS ||
      list(flow.select).length > C.MAX_SELECT_RULES || scenarios.some(s => list(s?.steps).length > C.MAX_STEPS)) return;
  const paths = ctx.flows.get(id);
  const defaults = defaultsOf(inputs);
  const inputNames = new Set();
  const inputMap = new Map();
  const names = new Set();
  const vars = new Set();
  const initializers = [];
  const validations = [];
  const literals = [];
  const dynamic = flow.inputs !== undefined || flow.watch !== undefined;
  const basis = effectiveBasis(ctx.doc, { flow });
  if (!basis) ctx.report('W250', root + '.basis');
  if (runtime.has(basis) && !flow.origin) ctx.report('E059', root + '.origin');
  compileValue(ctx, flow.title, null, root + '.title');
  compileValue(ctx, flow.origin?.text, null, root + '.origin.text');
  for (const [i, input] of inputs.entries()) {
    if (!record(input)) continue;
    const p = `${root}.inputs[${i}]`;
    unique(ctx, inputNames, input.id, p + '.id');
    if (typeof input.id === 'string') {
      inputMap.set(input.id, input);
      names.add(input.id);
    }
    if (input.target) ctx.entities.add(input.target);
    if ((input.type === 'text' || input.type === 'list') && input.value?.length) literals.push(input.value);
    for (const key of ['label', 'help']) compileValue(ctx, input[key], null, p + '.' + key);
    for (const [j, option] of list(input.options).entries()) {
      compileValue(ctx, option?.label, null, `${p}.options[${j}].label`);
    }
  }
  for (const [i, input] of inputs.entries()) {
    if (!record(input)) continue;
    const p = `${root}.inputs[${i}]`;
    const run = input.validate === undefined ? null : compile(ctx, input.validate, inputNames, p + '.validate');
    const error = compileValue(ctx, input.error, inputNames, p + '.error');
    validations.push({ input, run, error, path: p + '.value' });
  }
  for (const [i, entry] of watch.entries()) {
    if (!record(entry) || typeof entry.id !== 'string') continue;
    const p = `${root}.watch[${i}]`;
    if (entry.at) ctx.entities.add(entry.at);
    compileValue(ctx, entry.label, null, p + '.label');
    const run = compileValue(ctx, entry.init, names, p + '.init', runtime.has(basis));
    initializers.push({ id: entry.id, run, value: entry.init });
    unique(ctx, names, entry.id, p + '.id');
    vars.add(entry.id);
  }

  const rules = list(flow.select);
  const used = new Set();
  const tests = [];
  const reasons = [];
  const mixed = scenarios.some(s => s?.when !== undefined);
  if (mixed || (flow.select !== undefined && (!rules.length || !inputs.length))) ctx.report('E043', root + '.select', flow.select);
  for (const [i, rule] of rules.entries()) {
    if (!record(rule)) continue;
    const path = `${root}.select[${i}]`;
    if (!paths.has(rule.use)) ctx.report('E043', path + '.use', rule.use);
    if ((rule.when === undefined) !== (i === rules.length - 1)) ctx.report('E043', path + '.when', rule.when);
    used.add(rule.use);
    tests.push({ id: rule.use, run: rule.when === undefined ? null : compile(ctx, rule.when, inputNames, path + '.when') });
    const source = scenarios[rule[ORIGIN]?.scenarioIndex];
    reasons.push(compileValue(ctx, rule.because, inputNames, path + '.because',
      source && runtime.has(source.basis ?? basis)));
  }
  const ids = new Map(), plans = new Map(), setups = new Map();
  const cases = [{ values: defaults }];
  const seen = new Set();
  for (const [i, s] of scenarios.entries()) {
    if (!record(s)) continue;
    const path = `${root}.scenarios[${i}]`;
    unique(ctx, seen, s.id, path + '.id');
    for (const [n, step] of list(s.steps).entries()) {
      if (!record(step) || step.use !== undefined || typeof step.id !== 'string') continue;
      if (ids.has(step.id)) ctx.report('E010', `${path}.steps[${n}].id`, step.id);
      ids.set(step.id, step);
    }
  }
  for (const [i, s] of scenarios.entries()) {
    if (!record(s) || ctx.full()) continue;
    const path = `${root}.scenarios[${i}]`;
    const recorded = runtime.has(s.basis ?? basis);
    if (recorded && s[ORIGIN]?.hadWhen) ctx.report('E049', path + '.when', 'a rule');
    if (recorded && !s.origin && !flow.origin) ctx.report('E059', path + '.origin');
    if (rules.length && !used.has(s.id)) ctx.report('W231', path + '.id', s.id);
    if (s.outcome === 'failure') ctx.failure = true;
    if (record(s.given)) {
      for (const key of fields(s.given)) {
        if (!accepts(inputMap.get(key), s.given[key])) ctx.report('E046', child(path + '.given', key), s.given[key]);
      }
      cases.push({ values: overlay(defaults, s.given), path: path + '.given', id: s.id });
    }
    compileValue(ctx, s.title, null, path + '.title');
    compileValue(ctx, s.origin?.text, null, path + '.origin.text');
    compileValue(ctx, s.failure?.cause, null, path + '.failure.cause');
    reasons.push(compileValue(ctx, s.desc, inputNames, path + '.desc', recorded));
    reasons.push(compileValue(ctx, s.because, inputNames, path + '.because', recorded));
    if (s.when !== undefined) {
      if (recorded) ctx.report('E049', path + '.when', s.when);
      reasons.push(compile(ctx, s.when, inputNames, path + '.when'));
    }
    for (const key of fields(s.init?.set)) if (!vars.has(key)) ctx.report('E048', child(path + '.init.set', key), key);
    for (const key of [...fields(s.init?.badge), ...list(s.failure?.affected)]) ctx.entities.add(key);
    const setup = fields(s.init?.set).map(name => ({
      name, run: compileValue(ctx, s.init.set[name], names, child(path + '.init.set', name), recorded)
    }));
    const badges = compileValue(ctx, s.init?.badge, names, path + '.init.badge', recorded);
    setups.set(s.id, (initial, scope) => {
      badges?.(initial);
      for (const { name, run } of setup) scope[name] = run ? run(initial) : s.init.set[name];
    });
    warnGenerated(ctx, ids.get(s.upto), path + '.upto');
    if (record(s.failure)) {
      if (!paths.get(s.id)?.indices.has(s.failure.step)) ctx.report('E034', path + '.failure.step', s.failure.step);
      warnGenerated(ctx, ids.get(s.failure.step), path + '.failure.step');
    }
    for (const [j, step] of list(s.steps).entries()) {
      if (!record(step) || ctx.full()) continue;
      const field = `${path}.steps[${j}]`;
      if (step.use !== undefined) {
        for (const key of ['from', 'upto']) warnGenerated(ctx, ids.get(step[key]), field + '.' + key);
      } else {
        plans.set(step, checkStep(ctx, step, field, vars, paths, ids, dynamic, recorded, inputNames, names, literals));
      }
    }
  }
  for (const entry of paths.values()) {
    const payloads = new Set();
    const recorded = runtime.has(entry.scenario.basis ?? basis);
    let explained = 0;
    for (const step of entry.steps) {
      const plan = plans.get(step);
      if (recorded && plan && !plan.recorded && (plan.when || plan.templated)) {
        ctx.report('E049', root + '.' + entry.path + '.steps', step.id, 'Copy only unconditional, literal steps into this scenario.');
      }
      if (step.text) explained++;
      if (step.against !== undefined && !['first', 'none'].includes(step.against) && !payloads.has(step.against)) {
        ctx.report('E034', plan?.path + '.against', step.against);
      }
      if (['data', 'in', 'out'].some(key => has(step, key))) payloads.add(step.id);
    }
    if (explained * 2 < entry.steps.length) ctx.report('W230', root + '.' + entry.path + '.steps', 'too few explanations');
  }
  const relevant = [...inputNames].filter(name => ctx.reads.has(name));
  const runs = [...executionPaths(paths)];
  const evaluated = new Set();
  for (const sample of cases) {
    if (ctx.full()) return;
    const values = sample.values;
    for (const { input, run, error, path } of validations) {
      error?.(values);
      const value = own(values, input.id);
      if (!accepts(input, value) || (run && !run(values))) {
        ctx.report('E046', sample.path && typeof input.id === 'string' ? child(sample.path, input.id) : path, value);
      }
    }
    for (const reason of reasons) reason?.(values);
    let pick;
    for (const test of tests) {
      const matches = !test.run || test.run(values);
      if (matches && pick === undefined) pick = test.id;
    }
    if (sample.path && used.has(sample.id) && pick !== sample.id) ctx.report('E045', sample.path, pick);
    if (!sample.path && !list(ctx.doc.meta?.modes).includes('debug')) {
      const start = paths.get(pick ?? scenarios[0]?.id);
      if (start?.scenario.outcome === 'failure') ctx.report('W232', root + '.' + start.path + '.outcome', 'failure');
    }
    // Equivalent scopes produce identical evaluations. Still check each
    // rule and input above, as their diagnostics belong to a given path.
    const signature = JSON.stringify(relevant.map(name => values[name]));
    if (evaluated.has(signature)) continue;
    evaluated.add(signature);
    const initialized = overlay(values);
    for (const init of initializers) initialized[init.id] = init.run ? init.run(initialized) : init.value;
    for (const { chain, next } of runs) {
      if (ctx.full()) return;
      const scope = overlay(initialized);
      for (const parent of chain) setups.get(parent)?.(initialized, scope);
      runPaths(ctx, next, plans, values, scope);
    }
  }
}

function viewContext(ctx, view, path) {
  const { doc } = ctx;
  return {
    doc, entity: id => own(doc.entities, id), flow: id => own(doc.flows, id), source: id => own(doc.sources, id),
    view: id => ctx.views.get(id),
    report(code, field, message, hint) {
      ctx.report(code, field ? path + '.' + field : path, message, hint);
    }
  };
}

function checkViews(ctx) {
  const levels = new Set();
  const modes = new Set();
  let prior = 0, visible = 0;
  let opening;
  const bindings = new Map();
  for (const [i, view] of list(ctx.doc.views).entries()) {
    if (i >= C.MAX_VIEWS || ctx.full()) break;
    if (!record(view)) continue;
    const schema = registered(ctx.schemas, view.type);
    if (!schema) continue;
    const path = `views[${i}]`;
    if (!view.hidden) visible++;
    if (Number.isFinite(view.level)) {
      // The viewer opens the first visible view at the lowest level.
      if (!view.hidden && (!opening || view.level < opening.view.level)) opening = { view, path };
      levels.add(view.level);
      if (view.level < prior) ctx.report('W290', path + '.level', view.level);
      prior = view.level;
    }
    const chain = new Set([view.id]);
    let parent = view.parent;
    while (parent !== undefined) {
      if (chain.has(parent) || !ctx.views.has(parent)) {
        ctx.report('E034', path + '.parent', view.parent);
        break;
      }
      chain.add(parent);
      parent = ctx.views.get(parent).parent;
    }
    const context = viewContext(ctx, view, path);
    schema.validate?.(view, context);
    const addressables = list(schema.addressables?.(view, context));
    for (const target of addressables) if (target.entity) ctx.entities.add(target.entity);
    const locals = new Set(addressables.map(t => t.id));
    const cursors = list(schema.cursors?.(view, context));
    ctx.targets.set(view.id, { locals, cursors, view });
    for (const cursor of cursors) {
      if (!cursor.flowId) continue;
      ctx.bound.add(cursor.flowId);
      if (schema.endpoint) {
        if (!bindings.has(cursor.flowId)) bindings.set(cursor.flowId, []);
        bindings.get(cursor.flowId).push({ view, schema, context });
      }
    }
    for (const ref of list(schema.refs?.(view))) {
      const field = path + '.' + ref.path;
      const id = ref.id;
      const flow = ctx.flows.get(ref.flowId ?? cursors[0]?.flowId);
      switch (ref.space) {
        case 'entity':
          ctx.entities.add(id);
          if (!has(ctx.doc.entities, id)) ctx.report('E034', field, id);
          break;
        case 'source': checkRef(ctx, id, field); break;
        case 'view': if (!ctx.views.has(id)) ctx.report('E034', field, id); break;
        case 'flow':
          if (!ctx.flows.has(id)) ctx.report('E040', field, id);
          break;
        case 'scenario': if (!flow?.has(id)) ctx.report('E043', field, id); break;
        case 'step':
          if (!flow || ![...flow.values()].some(p => p.indices.has(id))) ctx.report('E034', field, id);
          break;
        case 'local': if (!locals.has(id)) ctx.report('E034', field, id); break;
      }
    }
    for (const mode of list(schema.modes)) modes.add(mode);
    if (list(view.inputs).length || list(view.params).length) modes.add('interactive');
  }
  if (ctx.flows.size && opening?.view.type === 'graph' && opening.view.flow === undefined) {
    ctx.report('W291', opening.path + '.id', opening.view.id);
  }
  for (const [id, owners] of bindings) {
    const flow = own(ctx.doc.flows, id);
    if (!record(flow)) continue;
    const root = child('flows', id);
    function endpoint(value, path) {
      if (typeof value === 'string' && !owners.some(o => {
        const target = o.schema.endpoint(o.view, value, o.context);
        return target && target.how !== 'off';
      })) ctx.report('E040', root + '.' + path, value);
    }
    for (const [i, input] of list(flow.inputs).entries()) endpoint(input?.target, `inputs[${i}].target`);
    for (const [i, watch] of list(flow.watch).entries()) endpoint(watch?.at, `watch[${i}].at`);
    for (const [i, s] of list(flow.scenarios).entries()) {
      const path = `scenarios[${i}]`;
      for (const key of fields(s?.init?.badge)) endpoint(key, child(path + '.init.badge', key));
      list(s?.failure?.affected).forEach((v, j) => endpoint(v, `${path}.failure.affected[${j}]`));
      for (const [j, step] of list(s?.steps).entries()) {
        if (!record(step) || step.use !== undefined) continue;
        const p = `${path}.steps[${j}]`;
        for (const k of ['at', 'from', 'to']) endpoint(step[k], p + '.' + k);
        for (const key of fields(step.badge)) endpoint(key, child(p + '.badge', key));
        list(step.focus).forEach((v, n) => endpoint(v, `${p}.focus[${n}]`));
        if (step.via && !owners.some(o => ctx.targets.get(o.view.id).locals.has(step.via))) {
          ctx.report('E034', p + '.via', step.via);
        }
      }
    }
  }
  if (ctx.doc.meta?.complexity === 'high' && levels.size === 1) ctx.report('W290', 'views', 'one level');
  if (levels.has(C.MIN_LEVEL)) modes.add('overview');
  if (levels.size >= 3) modes.add('deep');
  if (ctx.bound.size) modes.add('flow');
  if (ctx.failure && ctx.hypotheses) modes.add('debug');
  if (ctx.doc.tour) modes.add('teach');
  if (Object.values(ctx.doc.flows ?? {}).some(flow => list(flow?.inputs).length)) modes.add('interactive');
  if (modes.has('interactive')) modes.add('what-if');
  const declared = list(ctx.doc.meta?.modes);
  if (visible === 1 && !ctx.doc.tour && !declared.includes('deep')) modes.add('quick');
  for (const [i, mode] of declared.entries()) if (!modes.has(mode)) ctx.report('W400', `meta.modes[${i}]`, mode);
}

function checkTour(ctx) {
  for (const [i, stop] of list(ctx.doc.tour?.stops).entries()) {
    if (i >= C.MAX_STOPS || ctx.full()) break;
    if (!record(stop)) continue;
    const path = `tour.stops[${i}]`;
    const target = ctx.targets.get(stop.view);
    if (!target) {
      if (!ctx.views.has(stop.view)) ctx.report('E080', path + '.view', stop.view);
      continue;
    }
    for (const [n, key] of list(stop.focus).entries()) {
      if (!target.locals.has(key)) ctx.report('E080', `${path}.focus[${n}]`, key);
    }
    const { at } = stop;
    if (!record(at)) continue;
    const cursor = target.cursors[0];
    const paths = ctx.flows.get(cursor?.flowId);
    if (stop[ORIGIN]?.seekFlow && stop[ORIGIN].seekFlow !== cursor?.flowId) ctx.report('E080', path + '.seek', stop[ORIGIN].seekFlow);
    if (at.scenario !== undefined && !paths?.has(at.scenario)) ctx.report('E080', path + '.at.scenario', at.scenario);
    if (at.step !== undefined) {
      const found = at.scenario ? paths?.get(at.scenario) : paths && [...paths.values()].find(p => p.indices.has(at.step));
      if (!found?.indices.has(at.step)) ctx.report('E080', path + '.at.step', at.step);
      else warnGenerated(ctx, found.steps[found.indices.get(at.step)], path + '.at.step');
    }
    if (at.frame !== undefined) {
      const frames = list(target.view.frames);
      if (record(at.frame) ? !Number.isInteger(at.frame.nth) || frames.filter(f => f?.event === at.frame.event).length < at.frame.nth :
        !Number.isInteger(at.frame) || at.frame >= frames.length) ctx.report('E080', path + '.at.frame', at.frame);
    }
    const inputs = list(own(ctx.doc.flows, cursor?.flowId)?.inputs ?? target.view.inputs ?? target.view.params);
    for (const key of fields(at.values)) {
      if (!accepts(inputs.find(v => v?.id === key), at.values[key])) ctx.report('E080', child(path + '.at.values', key), at.values[key]);
    }
  }
}

function checkResolved(ctx) {
  const data = ctx.doc.rendered;
  if (!ctx.resolved || !record(data)) return;
  let total = 0;
  for (const key of fields(data.sources)) {
    const path = child('rendered.sources', key);
    const source = own(ctx.doc.sources, key);
    const entry = data.sources[key];
    if (!record(entry)) continue;
    if (!source?.path || (entry.origin === 'missing' && !source.optional)) ctx.report('E050', path, key);
    if (entry.origin === 'missing') continue;
    let prior = 0;
    for (const [i, line] of list(entry.lines).entries()) {
      if (!record(line) || !Number.isInteger(line.n)) continue;
      if (line.n <= prior || (Number.isInteger(entry.totalLines) && line.n > entry.totalLines)) {
        ctx.report('E005', `${path}.lines[${i}].n`, line.n);
      }
      prior = line.n;
      if (typeof line.s === 'string') total += new TextEncoder().encode(line.s).length;
    }
  }
  if (total > C.MAX_EXCERPT_BYTES) ctx.report('E006', 'rendered.sources', total);
  for (const key of ctx.sources) {
    if (own(ctx.doc.sources, key)?.path && !has(data.sources, key)) ctx.report('E004', child('rendered.sources', key));
  }
}

// Rank only reported paths. Indexing every leaf would retain hundreds of
// thousands of strings for a large, valid input.
function location(doc, path) {
  const tokens = /(?:^|\.)([A-Za-z_$][\w$]*)|\[(\d+|"(?:[^"\\]|\\.)*")\]/gy;
  const rank = [];
  let value = doc;
  let printed = '';
  while (tokens.lastIndex < path.length) {
    const part = tokens.exec(path);
    if (!part) return { rank, path };
    const key = part[1] ?? (part[2][0] === '"' ? JSON.parse(part[2]) : part[2]);
    const meta = value?.[ORIGIN];
    const original = meta?.['alias.' + key] ?? key;
    const item = own(value, key);
    if (Array.isArray(value)) {
      rank.push(Number(key));
      if (!meta?.single) printed += '[' + key + ']';
      const index = item?.[ORIGIN]?.scenarioIndex;
      if (index !== undefined) {
        printed = printed.slice(0, printed.lastIndexOf('.select')) + '.scenarios[' + index + ']';
        rank[rank.length - 1] = index;
      }
    } else if (meta?.bare !== key) {
      const keys = meta?.order ?? fields(value);
      const n = keys.indexOf(original);
      rank.push(n === -1 ? keys.length : n);
      if (original === 'seek' && printed.endsWith('.at')) printed = printed.slice(0, -3);
      printed = child(printed, original);
    }
    value = item;
  }
  return { rank, path: printed };
}

function compareFindings(a, b) {
  for (let i = 0; i < Math.min(a.rank.length, b.rank.length); i++) {
    if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
  }
  return a.rank.length - b.rank.length || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
}

function findings(ctx) {
  const seen = new Set();
  const errors = [], warnings = [];
  ctx.full = () => errors.length >= MAX_FINDINGS;
  ctx.report = (code, field, found, hint) => {
    const def = CODES.get(code);
    if (!def || def.phase === 'render' || (def.phase === 'run' && !ctx.viewer)) return;
    const bucket = def.severity === 'error' ? errors : warnings;
    if (bucket.length >= MAX_FINDINGS) return;
    const { rank, path } = location(ctx.doc, field);
    if (seen.has(code + path)) return;
    seen.add(code + path);
    const message = def.message.replace(/\{path\}|\{found\}/g, k => k === '{path}' ? path || '$' : display(found));
    bucket.push({ code, path, severity: def.severity, message, hint: hint || def.hint, rank });
  };
  // Warning floods must never turn a failing check into a successful one.
  return () => errors.concat(warnings).slice(0, MAX_FINDINGS).sort(compareFindings)
    .map(({ rank, ...finding }) => finding);
}

function prepare(ctx) {
  const { doc } = ctx;
  for (const [i, view] of list(doc.views).entries()) {
    if (i >= C.MAX_VIEWS) break;
    if (typeof view?.id !== 'string') continue;
    if (ctx.views.has(view.id)) ctx.report('E010', `views[${i}].id`, view.id);
    ctx.views.set(view.id, view);
  }
  for (const [i, item] of list(doc.glossary).entries()) unique(ctx, ctx.terms, item?.id, `glossary[${i}].id`);
  for (const [i, item] of list(doc.legend).entries()) unique(ctx, ctx.kinds, item?.key, `legend[${i}].key`);
  for (const id of fields(doc.sources)) {
    const code = doc.sources[id]?.code;
    if (typeof code === 'string') ctx.lines.set(id, code.replace(/\n$/, '').split('\n').length);
  }
  const collision = doc.flows?.[ORIGIN]?.collision;
  if (collision) ctx.report('E010', child('flows', collision), collision);
  for (const id of fields(doc.flows).slice(0, C.MAX_FLOWS)) {
    const path = child('flows', id);
    ctx.flows.set(id, expandedPaths(doc.flows[id], (code, field, value) =>
      ctx.report(code, path + '.' + field, value)));
  }
}

/** Check a normalized value without loading files or executing any view.
 * @param {object} doc @param {object|Map} schemas
 * @param {{schema?:string,phase?:string}} [options] @returns {Array<{code:string,severity:string,path:string,message:string,hint:string}>}
 */
export function validate(doc, schemas, options = {}) {
  const phase = own(options, 'phase') ?? own(options, 'schema') ?? 'authoring';
  const viewer = phase === 'viewer';
  const ctx = {
    doc: detached(doc), schemas, viewer, resolved: phase === 'resolved' || viewer,
    views: new Map(), flows: new Map(), terms: new Set(), kinds: new Set(SHAPES.BuiltinKind.values),
    sources: new Set(), entities: new Set(), bound: new Set(),
    targets: new Map(), lines: new Map(), parsed: new Map(), single: 0
  };
  const result = findings(ctx);
  doc = ctx.doc;
  if (!record(doc)) {
    ctx.report('E005', '', doc, 'Write an object containing vx, meta and views.');
    return result();
  }
  if (doc[ORIGIN]?.tooDeep) {
    ctx.report('E006', '', 'excessive nesting');
    return result();
  }
  if (!ctx.resolved) {
    const size = doc[ORIGIN]?.size;
    if (size > C.MAX_SPEC_BYTES) {
      ctx.report('E006', '', size, `Use at most ${C.MAX_SPEC_BYTES} bytes.`);
      return result();
    }
  }
  prepare(ctx);
  inspect(ctx, 'Document', doc, '', doc.meta?.basis);
  for (const id of ctx.flows.keys()) {
    if (record(doc.flows[id]) && !ctx.full()) checkFlow(ctx, id, doc.flows[id]);
  }
  if (!ctx.full()) {
    checkViews(ctx);
    checkTour(ctx);
    checkResolved(ctx);
    if (ctx.single && list(doc.meta?.langs).length === 2) ctx.report('W200', 'meta.langs', ctx.single);
    if (!ctx.arabic && doc.meta?.lang === 'ar') ctx.report('W201', 'meta.lang', 'no Arabic text');
    for (const [key, seen] of [['entities', ctx.entities], ['sources', ctx.sources], ['flows', ctx.bound]]) {
      for (const id of fields(doc[key])) if (!seen.has(id)) ctx.report('W280', child(key, id), id);
    }
  }
  return result();
}
