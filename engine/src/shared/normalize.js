import * as C from './caps.js';
import { own, record, list, registered, SHAPES, describe } from './shapes.js';
import { isId, stepId } from './ids.js';
import { parseRef } from './refs.js';
import { rulesOf, expandScenario } from './flow.js';
import { defaultStatus, effectiveBasis } from './evidence.js';
import { LANG_BY_EXT, GRAMMAR_BY_LANG } from './langmap.js';

// Preserve paths and generated-id provenance without adding authored fields.
export const ORIGIN = Symbol('authored fields');

function origin(item) {
  if (!Object.hasOwn(item, ORIGIN)) Object.defineProperty(item, ORIGIN, { value: Object.create(null) });
  return item[ORIGIN];
}

/** @param {any} value @returns {any} */
export function detached(value) {
  if (!value || typeof value !== 'object') return value;
  const result = Array.isArray(value) ? [] : Object.create(null);
  const stack = [[value, result, 0]];
  while (stack.length) {
    const [item, target, depth] = stack.pop();
    if (depth > C.MAX_JSON_DEPTH * 2) origin(result).tooDeep = true;
    if (Object.hasOwn(item, ORIGIN)) {
      for (const key of Object.keys(item[ORIGIN])) origin(target)[key] = item[ORIGIN][key];
    }
    for (const key of Object.keys(item)) {
      const v = item[key];
      if (!v || typeof v !== 'object') target[key] = v;
      else {
        target[key] = Array.isArray(v) ? [] : Object.create(null);
        stack.push([v, target[key], depth + 1]);
      }
    }
  }
  return result;
}

function move(item, from, to) {
  if (!Object.hasOwn(item, from) || Object.hasOwn(item, to)) return;
  origin(item).order ??= Object.freeze(Object.keys(item));
  item[to] = item[from];
  origin(item)['alias.' + to] = from;
  delete item[from];
}

function aliases(item, shape) {
  for (const [from, to] of Object.entries(shape.aliases)) move(item, from, to);
  if (Object.hasOwn(shape.fields, 'refs')) move(item, 'ref', 'refs');
  if (shape === SHAPES.Step) {
    if (SHAPES.Step.fields.outcome.values.includes(item.status)) move(item, 'status', 'outcome');
    if (['error', 'wait', 'retry'].includes(item.kind)) move(item, 'kind', 'outcome');
    if (item.kind === 'call') item.kind = 'request';
    if (item.kind === 'return' || item.kind === 'result') item.kind = 'response';
    if (item.kind === 'emit') item.kind = 'event';
  }
  if (shape === SHAPES.Stop && typeof item.seek === 'string') {
    const parts = item.seek.split('/');
    if ((parts.length !== 2 && parts.length !== 3) || !parts.every(isId)) return;
    if (item.at === undefined) item.at = Object.create(null);
    if (!record(item.at) || item.at.scenario !== undefined || item.at.step !== undefined) return;
    origin(item).seekFlow = parts[0];
    origin(item.at)['alias.scenario'] = 'seek';
    origin(item.at)['alias.step'] = 'seek';
    item.at.scenario = parts[1];
    if (parts.length === 3) item.at.step = parts[2];
    delete item.seek;
  }
}

// Walk quoted literals once. Operators outside a template are plain prose.
/** @param {string} s @param {boolean} bare @param {Function} visit @returns {string} */
export function expressions(s, bare, visit) {
  let pos = 0;
  let out = '';
  while (pos < s.length || bare) {
    const open = bare ? pos : s.indexOf('{{', pos);
    if (open < 0) break;
    if (!bare && s[open - 1] === '\\') {
      out += s.slice(pos, open + 2);
      pos = open + 2;
      continue;
    }
    let i = bare ? pos : open + 2;
    out += s.slice(pos, i);
    let quote, expr = '';
    while (i < s.length) {
      const ch = s[i];
      if (!bare && !quote && s.startsWith('}}', i)) break;
      if (quote) {
        if (ch === '\\' && i + 1 < s.length) expr += s[i++];
        else if (ch === quote) quote = undefined;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (s.startsWith('===', i) || s.startsWith('!==', i)) {
        expr += s.slice(i, i + 2);
        i += 3;
        continue;
      }
      expr += s[i++];
    }
    const closed = bare || i < s.length;
    visit(expr, closed, open, i + 2);
    out += expr;
    if (bare || !closed) return out;
    out += '}}';
    pos = i + 2;
  }
  return out + s.slice(pos);
}

function rewrite(value, bare = false) {
  if (typeof value === 'string') {
    if (!value.includes('===') && !value.includes('!==')) return value;
    return expressions(value, bare, () => {});
  }
  if (!value || typeof value !== 'object') return value;
  const pending = [value];
  while (pending.length) {
    const item = pending.pop();
    for (const k of Object.keys(item)) {
      if (typeof item[k] === 'string') item[k] = rewrite(item[k]);
      else if (item[k] && typeof item[k] === 'object') pending.push(item[k]);
    }
  }
  return value;
}

const aliasLanguages = new Map([
  ['kt', 'kotlin'], ['cs', 'csharp'], ['c#', 'csharp'], ['rb', 'ruby']
]);

function language(value) {
  const grammar = GRAMMAR_BY_LANG.get(value);
  if (grammar === 'clike') return aliasLanguages.get(value) ?? value;
  return grammar === null ? 'text' : grammar ?? value;
}

function fill(item, key, value) {
  if (item[key] === undefined && value !== undefined && value !== null) item[key] = value;
}

function defaults(item, type, ctx) {
  const { doc, flow, scenario, view, schemas } = ctx;
  switch (type) {
    case 'Meta': fill(item, 'lang', 'ar'); break;
    case 'Glossary': if (isId(item.term)) fill(item, 'id', item.term); break;
    case 'Entity': fill(item, 'kind', 'process'); break;
    case 'Source':
      if (typeof item.path === 'string') {
        fill(item, 'optional', false);
        fill(item, 'lang', LANG_BY_EXT.get(item.path.slice(item.path.lastIndexOf('.')).toLowerCase()) ?? 'text');
      } else if (item.code !== undefined) fill(item, 'lang', 'text');
      break;
    case 'View': {
      if (item.parent !== undefined) fill(item, 'level', C.MAX_LEVEL - 1);
      fill(item, 'hidden', false);
      fill(item, 'basis', effectiveBasis(doc, { view }));
      const schema = registered(schemas, item.type);
      if (schema) {
        origin(item).schema = schema;
        schema.normalize?.(item, ctx);
      } else if (item[ORIGIN]) delete item[ORIGIN].schema;
      break;
    }
    case 'Scenario': fill(item, 'outcome', 'neutral'); break;
    case 'Step':
      fill(item, 'outcome', 'ok');
      fill(item, 'dur', C.DEFAULT_DURATION);
      fill(item, 'async', false);
      if (['in', 'out', 'data'].some(k => Object.hasOwn(item, k))) fill(item, 'format', 'json');
      break;
    case 'Input':
      fill(item, 'apply', 'live');
      if (item.type === 'list') {
        fill(item, 'itemType', 'number');
        fill(item, 'maxItems', C.DEFAULT_ITEMS);
        if (item.itemType === 'string') fill(item, 'maxLength', C.DEFAULT_ITEM_LENGTH);
      }
      if (item.type === 'text') fill(item, 'maxLength', C.DEFAULT_TEXT_LENGTH);
      if (item.type === 'number') fill(item, 'step', C.DEFAULT_NUMBER_STEP);
      if (item.type === 'range' && Number.isFinite(item.min) && Number.isFinite(item.max)) {
        fill(item, 'step', (item.max - item.min) / C.DEFAULT_RANGE_STEPS);
      }
      break;
    case 'Watch': if (!Object.hasOwn(item, 'init')) item.init = null; break;
    case 'Tour': fill(item, 'autostart', false); break;
    case 'Stop':
      fill(item, 'play', false);
      if (record(item.at?.frame)) fill(item.at.frame, 'nth', C.MIN_FRAME_NTH);
      break;
    case 'Block':
      if (item.t === 'json') fill(item, 'format', 'json');
      if (item.t === 'figure') fill(item, 'height', C.DEFAULT_FIGURE_HEIGHT);
      if (item.t === 'code' && item.code !== undefined) fill(item, 'lang', 'text');
      break;
  }
  if (type === 'Entity' || type === 'Step' || type === 'Card') {
    const disk = list(item.refs).some(r => own(doc.rendered?.sources, own(r, 'src'))?.origin === 'disk');
    fill(item, 'status', defaultStatus(effectiveBasis(doc, { flow, scenario, view }), disk));
  }
}

// Keep the authored steps for diagnostics and for resolve(). Expanded lists
// are views onto them, so copying a step never creates a second declaration.
/** @param {object} flow @param {Function} [report] @returns {Map} */
export function expandedPaths(flow, report = () => {}) {
  const result = new Map();
  const pending = new Set();
  const byId = new Map();
  const scenarios = list(own(flow, 'scenarios'));
  if (scenarios.length > C.MAX_SCENARIOS) return result;
  for (const [i, s] of scenarios.entries()) {
    if (record(s) && isId(s.id)) byId.set(s.id, [s, 'scenarios[' + i + ']']);
  }
  function expand(id) {
    if (result.has(id)) return result.get(id);
    pending.add(id);
    const [s, path] = byId.get(id);
    const steps = [];
    const indices = new Map();
    function append(step, field) {
      if (indices.has(step.id)) {
        report('E010', field, step.id);
        return false;
      }
      indices.set(step.id, steps.length);
      steps.push(step);
      return true;
    }
    function include(target, ref, field, name) {
      if (!byId.has(target) || pending.has(target)) return report('E042', field + '.' + name, target);
      const parent = expand(target);
      const from = name === 'use' ? ref.from : undefined;
      const first = from === undefined ? 0 : parent.indices.get(from);
      const last = ref.upto === undefined ? parent.steps.length - 1 : parent.indices.get(ref.upto);
      const split = i => parent.steps[i]?.par && parent.steps[i].par === parent.steps[i - 1]?.par;
      if (first === undefined || split(first)) return report('E042', field + '.from', from);
      if (last === undefined || first > last || split(last + 1)) return report('E042', field + '.upto', ref.upto);
      for (let i = first; i <= last && steps.length <= C.MAX_STEPS; i++) {
        if (!append(parent.steps[i], field + '.' + name)) break;
      }
    }
    if (s.extends !== undefined) include(s.extends, s, path, 'extends');
    else if (s.upto !== undefined) report('E042', path + '.upto', s.upto);
    for (const [i, item] of list(s.steps).entries()) {
      if (i >= C.MAX_STEPS || steps.length > C.MAX_STEPS) break;
      if (!record(item)) continue;
      const field = path + '.steps[' + i + ']';
      if (item.use !== undefined) include(item.use, item, field, 'use');
      else if (typeof item.id === 'string') append(item, field + '.id');
    }
    if (steps.length < C.MIN_STEPS || steps.length > C.MAX_STEPS) report('E006', path + '.steps', steps.length);
    pending.delete(id);
    const entry = { steps, indices, scenario: s, path };
    result.set(id, entry);
    return entry;
  }
  for (const id of byId.keys()) expand(id);
  return result;
}

function completeFlow(flow) {
  const scenarios = list(flow.scenarios);
  if (flow.select === undefined && scenarios.some(s => record(s) && s.when !== undefined) &&
      scenarios.some(s => record(s) && s.when === undefined)) {
    flow.select = detached(rulesOf(flow));
    const indices = [];
    let fallback;
    for (const [i, s] of scenarios.entries()) {
      if (s?.when !== undefined) indices.push(i);
      else fallback ??= i;
    }
    indices.push(fallback);
    for (const [i, rule] of flow.select.entries()) origin(rule).scenarioIndex = indices[i];
    for (const s of scenarios) {
      if (!record(s)) continue;
      if (s.when !== undefined) origin(s).hadWhen = true;
      delete s.when;
      delete s.because;
    }
  }
  for (const { steps, scenario } of expandedPaths(flow).values()) {
    if (record(scenario.failure)) fill(scenario.failure, 'step', steps.find(s => s.outcome === 'error')?.id);
    if (!steps.some(s => s.kind === undefined)) continue;
    const projected = steps.map(s => ({
      id: s.id, at: s.at, from: s.from, to: s.to, kind: s.kind, async: s.async, decision: !!s.decision
    }));
    const expanded = expandScenario({ scenarios: [{ id: scenario.id, steps: projected }] }, scenario.id);
    for (const [i, step] of expanded.steps.entries()) fill(steps[i], 'kind', step.kind);
  }
}

function normalizeField(value, spec, ctx, depth) {
  if (depth > C.MAX_JSON_DEPTH) return value;
  if (spec === 'StepOrUse') spec = own(value, 'use') === undefined ? 'Step' : 'Use';
  if (spec === 'Block' && (typeof value === 'string' || (record(value) && !Object.hasOwn(value, 't')))) {
    value = Object.assign(Object.create(null), { t: 'p', text: value });
    origin(value).bare = 'text';
  }
  if (spec === 'DecisionOption' && (typeof value === 'string' || (record(value) && !Object.hasOwn(value, 'label')))) {
    value = Object.assign(Object.create(null), { label: value });
    origin(value).bare = 'label';
  }
  if (spec === 'Refs' && !Array.isArray(value)) {
    value = [value];
    origin(value).single = true;
  }
  if (spec === 'Ref') {
    const ref = parseRef(value);
    if (ref) return detached(ref.lines ? ref : { src: ref.src });
    return value;
  }
  if (spec === 'Lang') return language(value);
  if (spec === 'Expr') return rewrite(value, true);
  if (spec === 'Text' || spec === 'Label') {
    for (const lang of ['ar', 'en']) if (typeof own(value, lang) === 'string') ctx.langs.add(lang);
  }

  let shape = describe(spec, value, ctx.schemas);
  if (typeof shape === 'string') return normalizeField(value, shape, ctx, depth);
  if (!shape) return value;
  if (shape.kind === 'array' || shape.kind === 'tuple') {
    for (const [i, v] of list(value).entries()) {
      const child = shape.kind === 'tuple' ? shape.items[i] : shape.items;
      if (child) value[i] = normalizeField(v, child, ctx, depth + 1);
    }
  } else if (shape.kind === 'dict' && record(value)) {
    for (const k of Object.keys(value)) value[k] = normalizeField(value[k], shape.items, ctx, depth + 1);
  } else if (shape.kind === 'object' && record(value)) {
    aliases(value, shape);
    if (spec === 'View') ctx = { ...ctx, view: value };
    if (spec === 'Flow') ctx = { ...ctx, flow: value };
    if (spec === 'Scenario') ctx = { ...ctx, scenario: value };
    if (spec === 'View') defaults(value, spec, ctx);
    if (spec === 'Scenario') {
      let n = C.FIRST_ORDINAL;
      for (const step of list(value.steps)) {
        if (!record(step) || step.use !== undefined) continue;
        if (step.id === undefined) {
          const id = stepId(value.id, n);
          if (id) { step.id = id; origin(step).generated = true; }
        }
        n++;
      }
    }
    const fields = spec === 'Document' ? ['views', ...Object.keys(shape.fields).filter(k => k !== 'views')] :
      Object.keys(shape.fields);
    for (const key of fields) {
      if (!Object.hasOwn(value, key)) continue;
      value[key] = normalizeField(value[key], shape.fields[key], ctx, depth + 1);
    }
    if (spec !== 'View') defaults(value, spec, ctx);
    const dynamic = ctx.flow && (ctx.flow.inputs !== undefined || ctx.flow.watch !== undefined);
    const keys = templateFields(spec, dynamic);
    for (const key of keys) if (Object.hasOwn(value, key)) value[key] = rewrite(value[key]);
    if (spec === 'Scenario' && record(value.init)) rewrite(value.init);
    if (spec === 'Flow') completeFlow(value);
  }
  return value;
}

/** @param {string} spec @param {boolean} dynamic @returns {string[]} */
export function templateFields(spec, dynamic) {
  switch (spec) {
    case 'Input': return ['error'];
    case 'Rule': return ['because'];
    case 'Scenario': return ['desc', 'because'];
    case 'Watch': return ['init'];
    case 'Step': return ['label', 'text', 'badge', 'attempt', 'decision', 'predict', 'dur',
      ...(dynamic ? ['in', 'data', 'out', 'set'] : [])];
    default: return [];
  }
}

// Digests take a normalized value without a registry parameter. Retain
// access to the view interface outside the serialized fields.
/** @param {object} doc @param {object} view @returns {object} */
export function viewInfo(doc, view) {
  const schema = view?.[ORIGIN]?.schema;
  const ctx = {
    doc, entity: id => own(doc.entities, id), flow: id => own(doc.flows, id), source: id => own(doc.sources, id)
  };
  const cursors = list(schema?.cursors?.(view, ctx));
  return {
    elements: list(schema?.addressables?.(view, ctx)),
    flows: cursors.map(c => c.flowId).filter(Boolean)
  };
}

/** @param {object} doc @param {object|Map} schemas @returns {object} */
export function normalize(doc, schemas) {
  const result = detached(doc);
  if (!record(result)) return result;
  if (!result[ORIGIN]?.tooDeep && !result[ORIGIN]?.size) {
    origin(result).size = new TextEncoder().encode(JSON.stringify(result)).length;
  }
  const langs = new Set();
  const ctx = {
    doc: result, schemas, langs,
    entity: id => own(result.entities, id), flowById: id => own(result.flows, id),
    source: id => own(result.sources, id),
    addFlow(id, flow) {
      if (result.flows === undefined) result.flows = Object.create(null);
      if (record(result.flows) && typeof id === 'string') {
        if (Object.hasOwn(result.flows, id)) origin(result.flows).collision = id;
        else result.flows[id] = flow;
      }
      return id;
    }
  };
  normalizeField(result, 'Document', ctx, 0);
  if (record(result.meta) && result.meta.langs === undefined) {
    result.meta.langs = [...new Set([result.meta.lang, ...langs])];
  }
  return result;
}
