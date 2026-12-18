import {
  MAX_SCENARIOS, MAX_STEPS, MIN_STEPS, MAX_SELECT_RULES, MIN_DURATION, MAX_DURATION, DEFAULT_DURATION,
  MIN_ATTEMPT, MAX_ATTEMPT, FIRST_ORDINAL
} from './caps.js';
import { isId, stepId, edgeKey } from './ids.js';
import { defaultsOf, overlay } from './inputs.js';
import { parseExpr, evalExpr, renderTemplates } from './expr.js';

const table = () => Object.create(null);
const written = Symbol('written step');
const outbound = new Set(['request', 'query', 'store', 'schedule', 'event']);

function own(item, key) {
  return item != null && Object.hasOwn(item, key) ? item[key] : undefined;
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function record(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

// Detach untrusted JSON without copying prototypes or recursing on input depth.
function copy(value) {
  if (!value || typeof value !== 'object') return value;
  const result = Array.isArray(value) ? [] : table();
  const pending = [[value, result]];
  while (pending.length) {
    const [src, dest] = pending.pop();
    for (const key of Object.keys(src)) {
      const item = src[key];
      if (item && typeof item === 'object') {
        dest[key] = Array.isArray(item) ? [] : table();
        pending.push([item, dest[key]]);
      } else dest[key] = item;
    }
  }
  return result;
}

function finding(code, path, message) {
  return { code, severity: 'error', path, message, hint: '' };
}

function parallel(a, b) {
  const par = own(a, 'par');
  return typeof par === 'string' && par !== '' && par === own(b, 'par');
}

// Infer replies on the expanded path, before when can hide a request.
function applyDefaults(steps) {
  const balance = new Map();
  for (const step of steps) {
    step.outcome ??= 'ok';
    step.dur ??= DEFAULT_DURATION;
    step.async ??= false;
    const forward = edgeKey(step.from, step.to);
    const reverse = edgeKey(step.to, step.from);
    if (!step.kind) {
      if (step.decision) step.kind = 'decision';
      else if (step.at) step.kind = 'compute';
      else if (step.async) step.kind = 'event';
      else step.kind = balance.get(reverse) > 0 ? 'response' : 'request';
    }
    if (!forward) continue;
    if (outbound.has(step.kind) && !step.async) balance.set(forward, (balance.get(forward) ?? 0) + 1);
    if (step.kind === 'response') balance.set(reverse, (balance.get(reverse) ?? 0) - 1);
  }
}

/** Expand inclusive slices without filtering or inheriting init through use.
 * @param {object} flow @param {string} scenarioId
 * @returns {{steps:object[],init:object,errors:object[]}}
 */
export function expandScenario(flow, scenarioId) {
  const scenarios = new Map();
  const ids = new Set();
  const active = new Set();
  const done = new Map();
  const errors = [];

  function fail(code, message) {
    errors.push(finding(code, 'scenarios', message));
    return null;
  }

  function expand(id) {
    if (done.has(id)) return done.get(id);
    if (!scenarios.has(id)) return fail('E042', 'Unknown scenario.');
    if (active.has(id)) return fail('E042', 'Scenario expansion cycle.');
    active.add(id);
    const scenario = scenarios.get(id);
    const steps = [];
    const seen = new Set();
    let parent;

    function append(step) {
      if (seen.has(step.id)) return fail('E010', 'Repeated expanded step id.');
      if (steps.length >= MAX_STEPS) return fail('E006', 'Too many expanded steps.');
      seen.add(step.id);
      steps.push(step);
      return true;
    }

    function slice(source, from, upto) {
      const items = source.steps;
      const first = from === undefined ? 0 : items.findIndex(s => s.id === from);
      const last = upto === undefined ? items.length - 1 : items.findIndex(s => s.id === upto);
      if (first < 0 || last < first || parallel(items[first - 1], items[first]) ||
          parallel(items[last], items[last + 1])) {
        return fail('E042', 'Invalid step bounds or a split parallel run.');
      }
      for (let i = first; i <= last; i++) if (!append(items[i])) return false;
      return true;
    }

    if (scenario.extends !== undefined) {
      parent = expand(scenario.extends);
      if (!parent || !slice(parent, undefined, scenario.upto)) return null;
    } else if (scenario.upto !== undefined) return fail('E042', 'Missing parent for upto.');

    for (const item of scenario.steps) {
      if (item.use !== undefined) {
        const source = expand(item.use);
        if (!source || !slice(source, item.from, item.upto)) return null;
      } else if (!append(item)) return null;
    }
    if (steps.length < MIN_STEPS) return fail('E006', 'No expanded steps.');
    const init = {
      set: overlay(parent?.init.set, scenario.init?.set),
      badge: overlay(parent?.init.badge, scenario.init?.badge)
    };
    const result = { steps, init };
    active.delete(id);
    done.set(id, result);
    return result;
  }

  const source = list(own(flow, 'scenarios'));
  if (source.length > MAX_SCENARIOS) fail('E006', 'Too many scenarios.');
  for (const raw of source) {
    if (errors.length) break;
    const id = own(raw, 'id');
    if (!isId(id)) { fail('E007', 'Invalid scenario id.'); break; }
    if (scenarios.has(id)) { fail('E010', 'Repeated scenario id.'); break; }
    const scenario = copy(raw);
    scenarios.set(id, scenario);
    if (!Array.isArray(scenario.steps)) { fail('E042', 'Missing scenario steps.'); break; }
    let n = FIRST_ORDINAL;
    for (const item of scenario.steps) {
      if (!record(item)) { fail('E041', 'Invalid step.'); break; }
      if (item.use !== undefined) continue;
      if (item.id === undefined) item.id = stepId(id, n);
      n++;
      if (!isId(item.id)) { fail('E007', 'Invalid step id.'); break; }
      if (ids.has(item.id)) { fail('E010', 'Repeated written step id.'); break; }
      ids.add(item.id);
    }
  }

  const result = !errors.length && expand(scenarioId);
  if (!result) return { steps: [], init: { set: table(), badge: table() }, errors };
  applyDefaults(result.steps);
  return { steps: result.steps, init: result.init, errors };
}

/** @param {object[]} steps @returns {number[][]} */
export function beatsOf(steps) {
  const beats = [];
  for (const [i, step] of list(steps).entries()) {
    if (i && parallel(steps[i - 1], step)) beats.at(-1).push(i);
    else beats.push([i]);
  }
  return beats;
}

// Expressions in conditions are bare, whereas text and payloads use braces.
function expression(src, scope, errors, path) {
  const parsed = parseExpr(src);
  const result = parsed.error ? parsed : evalExpr(parsed.ast, scope);
  if (!result.error) return result.value;
  errors.push(finding(result.error.code ?? 'E044', path, result.error.message));
  return null;
}

function template(value, scope, errors, path) {
  const rendered = renderTemplates(value, scope);
  for (const error of rendered.errors) {
    errors.push(finding(error.code ?? 'E044', [path, ...error.path].join('.'), error.message));
  }
  return rendered.value;
}

// Only JSON slots preserve the type of a whole-string template.
function text(value, scope, errors, path) {
  if (record(value)) {
    const result = table();
    for (const lang of ['ar', 'en']) {
      const part = own(value, lang);
      if (typeof part === 'string') result[lang] = text(part, scope, errors, path + '.' + lang);
    }
    return result;
  }
  if (typeof value !== 'string' || !value.includes('{{')) return value;
  const rendered = template(value, scope, errors, path);
  return typeof rendered === 'string' ? rendered : JSON.stringify(rendered);
}

function scenarioOf(flow, id) {
  return typeof id === 'string' && list(own(flow, 'scenarios')).find(s => own(s, 'id') === id);
}

/** @param {object} flow @returns {Array<{use:string,when?:string,because?:unknown}>} */
export function rulesOf(flow) {
  const explicit = own(flow, 'select');
  const rules = [];
  function add(src, key) {
    const rule = { use: own(src, key) };
    if (own(src, 'when') !== undefined) rule.when = own(src, 'when');
    if (own(src, 'because') !== undefined) rule.because = copy(src.because);
    rules.push(rule);
  }
  if (explicit !== undefined) {
    for (const rule of list(explicit)) add(rule, 'use');
  } else {
    let fallback;
    for (const scenario of list(own(flow, 'scenarios'))) {
      if (own(scenario, 'when') !== undefined) add(scenario, 'id');
      else fallback ??= scenario;
    }
    if (rules.length && fallback) add(fallback, 'id');
  }
  return rules;
}

function choose(flow, inputs, errors) {
  const rules = rulesOf(flow);
  const explicit = own(flow, 'select') !== undefined;
  if (!rules.length && !explicit) return null;
  const mixed = explicit && list(own(flow, 'scenarios')).some(s => own(s, 'when') !== undefined);
  if (rules.length > MAX_SELECT_RULES) {
    errors.push(finding('E006', 'select', 'Too many selection rules.'));
    return null;
  }
  if (mixed || !list(own(flow, 'inputs')).length || !rules.length || rules.some((r, i) =>
    (r.when === undefined) !== (i === rules.length - 1) || !scenarioOf(flow, r.use))) {
    errors.push(finding('E043', 'select', 'Invalid scenario selection rules.'));
    return null;
  }
  for (const [rule, item] of rules.entries()) {
    const path = `select[${rule}]`;
    if (item.when !== undefined && !expression(item.when, inputs, errors, path + '.when')) continue;
    const because = text(item.because, inputs, errors, path + '.because');
    return { rule, scenarioId: item.use, because };
  }
  return null;
}

function withErrors(result, errors) {
  if (!errors.length) return result;
  return { ...result, errors };
}

/** @param {object} flow @param {object} inputs
 * @returns {{rule?:number,scenarioId?:string,because?:unknown,errors?:object[]}|null}
 */
export function select(flow, inputs) {
  const errors = [];
  return withErrors(choose(flow, inputs, errors), errors);
}

/** @typedef {{mode:string,scenarioId:string,inputs:object,errors?:object[]}} Cursor */
/** @param {object} flow @param {{scenario?:string}} [options] @returns {Cursor} */
export function startCursor(flow, options = {}) {
  const defaults = defaultsOf(own(flow, 'inputs'));
  const fixed = own(options, 'scenario');
  const errors = [];
  const pick = fixed === undefined ? choose(flow, defaults, errors) : null;
  const scenarioId = fixed ?? pick?.scenarioId ?? own(list(own(flow, 'scenarios'))[0], 'id');
  const scenario = scenarioOf(flow, scenarioId);
  if (!scenario) errors.push(finding('E043', 'scenario', 'Unknown starting scenario.'));
  const mode = fixed !== undefined ? 'fixed' : pick ? 'auto' : 'manual';
  const inputs = copy(pick ? defaults : overlay(defaults, own(scenario, 'given')));
  return withErrors({ mode, scenarioId, inputs }, errors);
}

/** @param {object} flow @param {Cursor} cursor @param {string} scenarioId @returns {Cursor} */
export function pickScenario(flow, cursor, scenarioId) {
  const current = {
    mode: own(cursor, 'mode'), scenarioId: own(cursor, 'scenarioId'), inputs: copy(own(cursor, 'inputs'))
  };
  if (current.mode === 'fixed' || current.scenarioId === scenarioId) return current;
  const target = scenarioOf(flow, scenarioId);
  if (!target) return withErrors(current, [finding('E043', 'scenario', 'Unknown scenario.')]);

  const given = copy(own(target, 'given'));
  let inputs = overlay(current.inputs, given);
  const errors = [];
  let pick = choose(flow, inputs, errors);
  if (pick && pick.scenarioId !== scenarioId) {
    inputs = overlay(copy(defaultsOf(own(flow, 'inputs'))), given);
    pick = choose(flow, inputs, errors);
  }
  const mode = pick?.scenarioId === scenarioId ? 'auto' : 'manual';
  return withErrors({ mode, scenarioId, inputs }, errors);
}

function assignments(values, scope, errors, path, render) {
  const shown = table();
  const applied = table();
  if (record(values)) {
    for (const [id, raw] of Object.entries(values)) {
      const before = errors.length;
      shown[id] = render(raw, scope, errors, path + '.' + id);
      if (before === errors.length) applied[id] = shown[id];
    }
  }
  return { shown, applied };
}

function initialState(flow, init, ctx) {
  const { scope, errors, variables } = ctx;
  const watch = table();
  for (const entry of list(own(flow, 'watch'))) {
    const id = own(entry, 'id');
    if (typeof id !== 'string') continue;
    variables.add(id);
    const before = errors.length;
    const value = template(own(entry, 'init') ?? null, scope, errors, `watch.${id}.init`);
    if (before === errors.length) watch[id] = scope[id] = value;
  }

  // Both init tables see the completed watch initializers, before overrides.
  const set = assignments(init.set, scope, errors, 'init.set', ctx.dynamic ? template : copy);
  const badges = assignments(init.badge, scope, errors, 'init.badge', text).applied;
  for (const [id, value] of Object.entries(set.applied)) {
    if (variables.has(id)) watch[id] = scope[id] = value;
    else errors.push(finding('E048', 'init.set.' + id, 'Unknown watch variable.'));
  }
  return { watch, changed: [], badges, visited: { nodes: table(), edges: table() }, snapshots: table() };
}

// Freeze only new data. Tables and nested values shared with prior beats
// have already been frozen, so revisiting them is constant time.
function finish(state) {
  const pending = [state];
  while (pending.length) {
    const item = pending.pop();
    if (Object.isFrozen(item)) continue;
    Object.freeze(item);
    for (const value of Object.values(item)) {
      if (value && typeof value === 'object') pending.push(value);
    }
  }
  return state;
}

// A beat owns only the tables it writes. Entries are replaced, never mutated.
function draft(previous, ctx) {
  const state = {
    watch: previous.watch, changed: [], badges: previous.badges,
    visited: { nodes: previous.visited.nodes, edges: previous.visited.edges },
    snapshots: previous.snapshots
  };
  const changed = new Set();
  const badges = new Set();

  function writable(key) {
    const visits = key === 'nodes' || key === 'edges';
    const target = visits ? state.visited : state;
    const base = visits ? previous.visited : previous;
    if (target[key] === base[key]) target[key] = overlay(base[key]);
    return target[key];
  }

  function update(id, value, path, badge = false) {
    if (typeof id !== 'string' || (!badge && !ctx.variables.has(id))) {
      ctx.errors.push(finding('E048', path, 'Unknown watch variable.'));
      return;
    }
    const touched = badge ? badges : changed;
    if (touched.has(id)) {
      ctx.errors.push(finding('E047', path, 'Repeated assignment in a beat.'));
      return;
    }
    touched.add(id);
    if (badge) {
      if (value === null) delete writable('badges')[id];
      else writable('badges')[id] = value;
    } else {
      state.changed.push(id);
      if (value === undefined) {
        delete writable('watch')[id];
        delete ctx.scope[id];
      } else writable('watch')[id] = ctx.scope[id] = value;
    }
  }

  function visit(key, id, outcome) {
    if (typeof id !== 'string') return;
    const items = writable(key);
    items[id] = { count: (items[id]?.count ?? 0) + 1, outcome };
  }

  return { state, update, visit, writable };
}

function slots(step) {
  return ['data', 'in', 'out'].filter(key => Object.hasOwn(step, key));
}

function comparable(a, b) {
  if (Array.isArray(a)) return Array.isArray(b) && a.length > 0 && b.length > 0;
  return record(a) && record(b) && Object.keys(a).some(key => Object.hasOwn(b, key));
}

function snapshots(step, beat, ctx) {
  const { id, against } = step;
  const channel = typeof step.channel === 'string' ? step.channel : null;
  step.base = {};
  for (const [i, slot] of slots(step).entries()) {
    const current = { stepId: id, slot };
    let base = null;
    if (against !== 'none') {
      if (i > 0) {
        if (comparable(step.in, step.out)) base = { stepId: id, slot: 'in' };
      } else if (against === 'first') base = ctx.first.get(channel);
      else if (against !== undefined) base = ctx.byStep.get(against);
      else if (channel) {
        const prior = beat.state.snapshots[channel];
        if (prior) base = { stepId: prior.stepId, slot: prior.slot };
      }
    }
    step.base[slot] = base ?? null;
    ctx.byStep.set(id, current);
    if (channel) {
      if (!ctx.first.has(channel)) ctx.first.set(channel, current);
      beat.writable('snapshots')[channel] = { stepId: id, slot, value: step[slot] };
    }
  }
}

function afterFields(step, ctx, path) {
  const { errors, scope } = ctx;
  const label = (v, key) => text(v, scope, errors, path + '.' + key);
  for (const key of ['label', 'text']) {
    if (Object.hasOwn(step, key)) step[key] = label(step[key], key);
  }
  for (const key of ['data', 'out']) {
    if (ctx.dynamic && Object.hasOwn(step, key)) step[key] = template(step[key], scope, errors, path + '.' + key);
  }
  if (typeof step.attempt === 'string') {
    const before = errors.length;
    step.attempt = template(step.attempt, scope, errors, path + '.attempt');
    if (errors.length === before && (!Number.isInteger(step.attempt) ||
        step.attempt < MIN_ATTEMPT || step.attempt > MAX_ATTEMPT)) {
      errors.push(finding('E005', path + '.attempt', 'Invalid attempt number.'));
    }
  }
  for (const key of ['decision', 'predict']) {
    if (!record(step[key])) continue;
    const panel = copy(step[key]);
    step[key] = panel;
    for (const field of ['q', 'a', 'why']) {
      if (Object.hasOwn(panel, field)) panel[field] = label(panel[field], key + '.' + field);
    }
    for (const [i, option] of list(panel.options).entries()) {
      const location = `${key}.options[${i}]`;
      if (record(option) && Object.hasOwn(option, 'label')) option.label = label(option.label, location);
      else panel.options[i] = label(option, location);
    }
  }
  if (Array.isArray(step.calc)) {
    step.calc = copy(step.calc);
    for (const [i, item] of step.calc.entries()) {
      if (!record(item) || item.expr === undefined) continue;
      const before = errors.length;
      item.value = expression(item.expr, scope, errors, `${path}.calc[${i}].expr`);
      if (errors.length > before) item.value = `⟦${errors.at(-1).message}⟧`;
    }
  }
}

function resolveStep(source, beat, ctx) {
  const { scope, inputs, errors } = ctx;
  const path = 'steps.' + source.id;
  const step = overlay(source);
  // Landing compares the authored expressions, even if their values changed.
  Object.defineProperty(step, written, { value: source });

  if (typeof step.dur === 'string') step.dur = template(step.dur, inputs, errors, path + '.dur');
  if (Number.isFinite(step.dur)) step.dur = Math.max(MIN_DURATION, Math.min(MAX_DURATION, step.dur));
  if (ctx.dynamic && Object.hasOwn(step, 'in')) step.in = template(step.in, scope, errors, path + '.in');

  const skip = step.outcome === 'skip';
  if (skip && (step.set || step.unset || step.badge)) {
    errors.push(finding('E041', path, 'A skipped step cannot change state.'));
  }
  if (!skip) {
    if (step.set) {
      const set = assignments(step.set, scope, errors, path + '.set', ctx.dynamic ? template : copy);
      step.set = set.shown;
      for (const [id, value] of Object.entries(set.applied)) beat.update(id, value, path + '.set');
    }
    for (const id of list(step.unset)) beat.update(id, undefined, path + '.unset');
    if (step.badge) {
      const badges = assignments(step.badge, scope, errors, path + '.badge', text);
      step.badge = badges.shown;
      for (const [id, value] of Object.entries(badges.applied)) beat.update(id, value, path + '.badge', true);
    }
    if (step.at) beat.visit('nodes', step.at, step.outcome);
    else {
      beat.visit('nodes', step.from, step.outcome);
      beat.visit('nodes', step.to, step.outcome);
      beat.visit('edges', step.via ?? edgeKey(step.from, step.to), step.outcome);
    }
  }
  afterFields(step, ctx, path);
  snapshots(step, beat, ctx);
  return step;
}

/** @typedef {{flowId:string|null,scenarioId:string,inputs:object,pick:object|null,
 * steps:object[],off:object[],beats:number[][],beatOf:number[],
 * initial:object,states:object[],errors:object[]}} Resolution */

/** @param {object} flow @param {string} scenarioId @param {object} inputs @returns {Resolution} */
export function resolve(flow, scenarioId, inputs) {
  const expanded = expandScenario(flow, scenarioId);
  const { errors } = expanded;
  const values = copy(overlay(defaultsOf(own(flow, 'inputs')), inputs));
  const pick = choose(flow, values, errors);
  const ctx = {
    errors, inputs: values, scope: overlay(values), variables: new Set(),
    dynamic: own(flow, 'inputs') !== undefined || own(flow, 'watch') !== undefined,
    first: new Map(), byStep: new Map()
  };
  const steps = [];
  const off = [];
  const payloads = new Set();
  for (const step of expanded.steps) {
    const path = 'steps.' + step.id;
    const local = isId(step.at) && step.from === undefined && step.to === undefined && step.data === undefined;
    const transfer = isId(step.from) && isId(step.to) && step.from !== step.to &&
      step.at === undefined && step.in === undefined && step.out === undefined;
    if (!local && !transfer) {
      errors.push(finding('E041', path, 'Invalid endpoints or payload slots.'));
      continue;
    }
    if (step.against === 'first' && !step.channel) {
      errors.push(finding('E041', path + '.against', 'Missing snapshot channel.'));
    } else if (step.against !== undefined && step.against !== 'first' &&
        step.against !== 'none' && !payloads.has(step.against)) {
      errors.push(finding('E034', path + '.against', 'Expected an earlier step with a payload.'));
    }
    if (slots(step).length) payloads.add(step.id);
    if (step.when !== undefined && !expression(step.when, values, errors, path + '.when')) {
      off.push({ id: step.id, after: steps.length - 1 });
    } else steps.push(step);
  }

  const beats = beatsOf(steps);
  const beatOf = [];
  const initial = finish(initialState(flow, expanded.init, ctx));
  const states = [];
  for (const [b, indices] of beats.entries()) {
    const beat = draft(states.at(-1) ?? initial, ctx);
    for (const index of indices) {
      beatOf[index] = b;
      steps[index] = resolveStep(steps[index], beat, ctx);
    }
    states.push(finish(beat.state));
  }
  const id = own(flow, 'id');
  return {
    flowId: typeof id === 'string' ? id : null, scenarioId: typeof scenarioId === 'string' ? scenarioId : null,
    inputs: values, pick, steps, off, beats, beatOf, initial, states, errors
  };
}

function sameWritten(a, b) {
  const pending = [[a, b]];
  while (pending.length) {
    const [left, right] = pending.pop();
    if (left === right) continue;
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
        Array.isArray(left) !== Array.isArray(right)) return false;
    const include = key => left !== a || key !== 'id';
    const keys = Object.keys(left).filter(include);
    if (keys.length !== Object.keys(right).filter(include).length) return false;
    for (const key of keys) {
      if (!Object.hasOwn(right, key)) return false;
      pending.push([left[key], right[key]]);
    }
  }
  return true;
}

/** @param {Resolution} prev @param {Resolution} next @param {number} oldPos
 * @returns {{pos:number,k:number,moved:boolean}}
 */
export function landing(prev, next, oldPos) {
  const before = list(own(prev, 'beats'));
  const after = list(own(next, 'beats'));
  const sameFlow = own(prev, 'flowId') === own(next, 'flowId');
  let k = 0;
  while (k < before.length && k < after.length) {
    const a = list(before[k]);
    const b = list(after[k]);
    if (!a.length || a.length !== b.length || !a.every((index, i) => {
      if (!Number.isInteger(index) || !Number.isInteger(b[i])) return false;
      const x = own(own(prev, 'steps'), index);
      const y = own(own(next, 'steps'), b[i]);
      if (!x || !y) return false;
      if (sameFlow && own(x, 'id') !== undefined && x.id === own(y, 'id')) return true;
      return sameWritten(own(x, written) ?? x, own(y, written) ?? y);
    })) break;
    k++;
  }
  const pos = Number.isInteger(oldPos) ? Math.min(oldPos, k - 1) : -1;
  return { pos, k, moved: Number.isInteger(oldPos) && pos < oldPos };
}

/** @param {Resolution} resolution @param {object[]|{steps:object[]}} expanded
 * @param {string} stepId @returns {number}
 */
export function positionOfStep(resolution, expanded, stepId) {
  if (typeof stepId !== 'string') return -1;
  const positions = new Map();
  for (const [i, step] of list(own(resolution, 'steps')).entries()) {
    const beat = own(own(resolution, 'beatOf'), i);
    if (Number.isInteger(beat)) positions.set(own(step, 'id'), beat);
  }
  if (positions.has(stepId)) return positions.get(stepId);
  const steps = Array.isArray(expanded) ? expanded : list(own(expanded, 'steps'));
  let prior = -1;
  for (const step of steps) {
    const id = own(step, 'id');
    if (id === stepId) return prior;
    if (positions.has(id)) prior = positions.get(id);
  }
  return -1;
}

export { positionOfStep as beatOfStep };
