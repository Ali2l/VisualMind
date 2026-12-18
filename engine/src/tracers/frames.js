import {
  MAX_EXPR, MAX_FRAMES, MAX_LABEL, MAX_STRUCTURES, MAX_TEXT, MAX_WATCH
} from '../shared/caps.js';
import { isId } from '../shared/ids.js';
import { coerceInput, defaultsOf, overlay } from '../shared/inputs.js';
import { checkFrames, plain } from '../shared/protocol.js';
import { caption } from './strings.js';

const events = new Set([
  'compare', 'swap', 'write', 'read', 'visit', 'push', 'pop', 'call', 'return',
  'found', 'not-found', 'done', 'info'
]);
const roles = new Set([
  'active', 'compare', 'swap', 'write', 'read', 'visited', 'frontier',
  'sorted', 'found', 'pivot', 'min', 'dim', 'error'
]);
const fields = new Map([
  ['array', ['values', 'ptr', 'hl', 'range', 'sorted']],
  ['bars', ['values', 'ptr', 'hl', 'range', 'sorted']],
  ['matrix', ['rows', 'ptr', 'hl', 'rowLabels', 'colLabels']],
  ['list', ['nodes', 'head', 'ptr', 'hl']],
  ['tree', ['nodes', 'root', 'ptr', 'hl']],
  ['graph', ['nodes', 'edges', 'hl', 'ehl', 'labels']],
  ['stack', ['items', 'hl']],
  ['queue', ['items', 'hl']],
  ['map', ['entries', 'hl']],
  ['callstack', ['frames']]
]);

const string = value => typeof value === 'string';
const only = (value, keys) => plain(value) && Object.keys(value).every(k => keys.includes(k));
const optional = (obj, key, check) => !Object.hasOwn(obj, key) || check(obj[key]);
const list = (value, check) => Array.isArray(value) && value.every(check);
const record = (value, check) => plain(value) && Object.keys(value).every(k => check(value[k], k));
const watch = value => plain(value) && Object.keys(value).length <= MAX_WATCH;
const index = (n, length) => Number.isInteger(n) && n >= 0 && n < length;
const decimal = key => /^(0|[1-9]\d*)$/.test(key);
const pair = value => Array.isArray(value) && value.length === 2;

function text(value, max) {
  const short = s => string(s) && s.length <= max;
  return short(value) || (only(value, ['ar', 'en']) && Object.keys(value).length > 0 && record(value, short));
}

function calc(item) {
  if (!only(item, ['label', 'unit', 'expr', 'show', 'value']) ||
      !optional(item, 'label', v => text(v, MAX_LABEL)) || !optional(item, 'unit', string)) return false;
  if (Object.hasOwn(item, 'expr')) {
    return string(item.expr) && item.expr.length <= MAX_EXPR && !('show' in item) && !('value' in item);
  }
  return string(item.show) && Object.hasOwn(item, 'value');
}

function nodesValid(type, state, nodes, ids) {
  for (const node of nodes) {
    if (!plain(node) || !isId(node.id) || ids.has(node.id)) return false;
    ids.add(node.id);
  }
  const known = id => ids.has(id);
  const pointer = id => id === null || known(id);
  if (type === 'graph') {
    if (!nodes.every(node => only(node, ['id', 'label']) && optional(node, 'label', string)) ||
        !optional(state, 'labels', v => record(v, (label, id) => known(id) && string(label)))) return false;
    const keys = new Set();
    if (!optional(state, 'edges', edges => list(edges, edge => {
      if (!only(edge, ['from', 'to', 'w', 'directed']) || !known(edge.from) || !known(edge.to) ||
          !optional(edge, 'w', Number.isFinite) || !optional(edge, 'directed', v => typeof v === 'boolean')) return false;
      keys.add(edge.from + '>' + edge.to);
      if (!edge.directed) keys.add(edge.to + '>' + edge.from);
      return true;
    }))) return false;
    return optional(state, 'ehl', v => record(v, (role, k) => keys.has(k) && roles.has(role)));
  }
  if (!optional(state, 'ptr', v => record(v, pointer))) return false;
  if (type === 'list') {
    return optional(state, 'head', pointer) && nodes.every(node =>
      only(node, ['id', 'value', 'next']) && Object.hasOwn(node, 'value') && optional(node, 'next', pointer));
  }
  return optional(state, 'root', known) && nodes.every(node =>
    only(node, ['id', 'value', 'left', 'right', 'children']) && Object.hasOwn(node, 'value') &&
    optional(node, 'left', known) && optional(node, 'right', known) && optional(node, 'children', v => list(v, known)));
}

function validState(type, state, content) {
  if (!Array.isArray(content)) return false;
  const inBounds = i => index(i, content.length);
  let keyValid = k => decimal(k) && inBounds(Number(k));
  switch (type) {
    case 'array':
    case 'bars':
      if ((type === 'bars' && !content.every(Number.isFinite)) ||
          !optional(state, 'ptr', v => record(v, inBounds)) ||
          !optional(state, 'sorted', v => list(v, inBounds)) ||
          !optional(state, 'range', v => pair(v) && v.every(inBounds) && v[0] <= v[1])) return false;
      break;
    case 'matrix': {
      const cell = v => pair(v) && inBounds(v[0]) && index(v[1], content[v[0]].length);
      if (!content.every(Array.isArray) || !optional(state, 'ptr', v => record(v, cell)) ||
          !optional(state, 'rowLabels', v => list(v, string)) ||
          !optional(state, 'colLabels', v => list(v, string))) return false;
      keyValid = k => /^(0|[1-9]\d*),(0|[1-9]\d*)$/.test(k) && cell(k.split(',').map(Number));
      break;
    }
    case 'map': {
      if (!content.every(v => pair(v) && string(v[0]))) return false;
      const keys = new Set(content.map(v => v[0]));
      keyValid = k => keys.has(k);
      break;
    }
    case 'callstack':
      return content.every(f => only(f, ['fn', 'vars', 'ret', 'state']) && string(f.fn) &&
        optional(f, 'vars', watch) && optional(f, 'state', v => roles.has(v)));
    case 'list':
    case 'tree':
    case 'graph': {
      const ids = new Set();
      if (!nodesValid(type, state, content, ids)) return false;
      keyValid = k => ids.has(k);
      break;
    }
  }
  return optional(state, 'hl', v => record(v, (role, k) => roles.has(role) && keyValid(k)));
}

/**
 * Create the shape callback for shared/protocol.checkFrames, once per sequence.
 * Protocol checks plain JSON and size. Only persistent fields carry across frames.
 * @param {{id:string,type:string}[]} structures @param {number} [lastLine]
 * @returns {(frame:object) => boolean}
 */
export function createFrameValidator(structures, lastLine = Infinity) {
  if (!Array.isArray(structures) || !structures.length || structures.length > MAX_STRUCTURES ||
      !structures.every(s => plain(s) && isId(s.id) && fields.has(s.type))) return () => false;
  const types = new Map(structures.map(s => [s.id, s.type]));
  if (types.size !== structures.length) return () => false;
  const previous = new Map();
  const line = n => Number.isInteger(n) && n >= 1 && n <= lastLine;
  return frame => {
    if (!only(frame, ['line', 'text', 'event', 'vars', 's', 'counters', 'calc']) ||
        !optional(frame, 'line', v => line(v) || (list(v, line) && v.length > 0)) ||
        !optional(frame, 'text', v => text(v, MAX_TEXT)) ||
        !optional(frame, 'event', v => events.has(v)) || !optional(frame, 'vars', watch) ||
        !optional(frame, 'counters', v => record(v, Number.isFinite)) ||
        !optional(frame, 'calc', v => list(v, calc)) || !optional(frame, 's', plain)) return false;
    for (const [id, patch] of Object.entries(frame.s ?? {})) {
      const type = types.get(id);
      const keys = fields.get(type);
      if (!keys || !only(patch, keys)) return false;
      const state = Object.create(null);
      const old = previous.get(id);
      for (const key of keys) {
        if (Object.hasOwn(patch, key)) state[key] = patch[key];
        else if (key !== 'hl' && key !== 'ehl' && old && Object.hasOwn(old, key)) state[key] = old[key];
      }
      if (!validState(type, state, state[keys[0]])) return false;
      previous.set(id, state);
    }
    return true;
  };
}

/** @param {string} id @param {number} value @param {number} [min] @param {number} [max] */
export function numberInput(id, value, min = -999, max = 999) {
  return { id, label: caption({ key: 'input.' + id }), type: 'number', value, min, max, step: 1 };
}

/** @param {number[]} value @param {boolean} [search] */
export function numbers(value, search = false) {
  return {
    id: 'array', label: caption({ key: 'input.array' }), type: 'list', itemType: 'number',
    min: -999, max: 999, minItems: search ? 1 : 2, maxItems: search ? 24 : 16, value
  };
}

/** @param {string} id @param {string[]} choices */
export function select(id, choices) {
  return {
    id, label: caption({ key: 'input.' + id }), type: 'select', value: choices[0],
    options: choices.map(value => ({ value, label: value }))
  };
}

function fits(input, value) {
  if (input.type === 'graph' || input.type === 'tree') return true;
  if (input.type === 'number' && !Number.isInteger(value)) return false;
  if (input.type === 'list') {
    if (!Array.isArray(value) || value.length < input.minItems || value.length > input.maxItems) return false;
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i) || (input.itemType === 'number' && !Number.isInteger(value[i]))) return false;
    }
  }
  return coerceInput(input, value).ok;
}

/** Array snapshot description. Pointers and sorted indices reset explicitly on each step.
 * @param {unknown[]} values @param {object} [ptr] @param {object} [hl]
 * @param {number[]} [sorted] @param {number[]} [range]
 */
export function cells(values, ptr = {}, hl = {}, sorted = [], range = [0, values.length - 1]) {
  const state = { values, ptr, hl, sorted };
  if (values.length) state.range = range;
  return state;
}

/** @param {number} start @param {number} end Inclusive. */
export function indices(start, end) {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function finding(code, path, message, hint) {
  return { code, path, severity: 'error', message, hint };
}

// Preserve null prototypes on node and edge tables when copying a snapshot.
function snapshot(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(snapshot);
  const copy = Object.getPrototypeOf(value) === null ? Object.create(null) : {};
  for (const key of Object.keys(value)) copy[key] = snapshot(value[key]);
  return copy;
}

/**
 * Each pseudocode line names one anchor. Its wording key and parameters are
 * recoverable from the wire-format line and vars, with no extra Frame fields.
 * @param {object} spec
 * @param {Function} execute
 * @returns {object} trace(values) returns {ok, frames, result, finding, truncated, overflow}.
 * run(values) returns the frame array on success or the failed trace including its finding.
 */
export function defineTracer(spec, execute) {
  const { id, inputs, lines, counters, structures, hint } = spec;
  const defaults = defaultsOf(inputs);
  const kinds = Object.create(null);
  for (const input of inputs) kinds[input.id] = input.type;
  const anchors = Object.keys(lines);
  const pseudocode = Object.values(lines).join('\n');
  const schema = Object.entries(structures).map(([id, type]) => ({ id, type }));
  const row = hint + ' | ' + schema.map(s => s.id + ': ' + s.type).join(', ') + ' | ' + counters.join(', ');
  const controls = inputs.filter(i => i.type !== 'graph' && i.type !== 'tree')
    .map(({ minItems, ...control }) => control);

  function inputsFor(values = defaults) {
    if (!defaults.graph) return controls;
    const nodes = (values.graph ?? defaults.graph).nodes;
    return nodes.length === 1 ? [] : [select('start', nodes)];
  }

  function explain(frame) {
    return { key: id + '.' + anchors[frame.line - 1], params: frame.vars };
  }

  function trace(values = {}) {
    const frames = [];
    function fail(finding, truncated = false) {
      return { ok: false, frames, result: null, finding, truncated, overflow: truncated };
    }
    function invalid(key) {
      return fail(finding('E070', key ? 'values.' + key : 'values', 'Invalid input for ' + id + '.', row));
    }
    let data;
    try {
      // The protocol's default check accepts plain, bounded JSON records only.
      if (!checkFrames([values]).ok || Object.keys(values).some(k => !Object.hasOwn(defaults, k))) return invalid();
      data = snapshot(overlay(defaults, values));
      for (const input of inputs) {
        const key = input.id;
        if (key === 'start') {
          if (!Object.hasOwn(values, key)) data.start = data.graph.nodes[0];
          if (!data.graph.nodes.includes(data.start)) return invalid(key);
        } else if (!fits(input, data[key])) return invalid(key);
        if (spec.checks?.[key] && !spec.checks[key](data[key])) return invalid(key);
      }
    } catch {
      return invalid();
    }
    const totals = Object.fromEntries(counters.map(key => [key, 0]));
    const stop = Symbol();
    function emit(anchor, event, vars, s) {
      if (frames.length === MAX_FRAMES) throw stop;
      const line = anchors.indexOf(anchor) + 1;
      const text = caption(explain({ line, vars }));
      frames.push(snapshot({ line, text, event, vars, s, counters: totals }));
    }
    let result;
    let overflow = false;
    try {
      result = execute(data, emit, totals);
    } catch (error) {
      if (error !== stop) throw error;
      overflow = true;
    }
    const checked = checkFrames(frames, { checkFrame: createFrameValidator(schema, anchors.length) });
    if (!checked.ok) {
      frames.length = 0;
      return fail(finding('E071', 'frames', checked.error, 'Check the declared structures.'));
    }
    if (overflow) return fail(finding('E006', 'frames', 'error.budget', 'Use at most ' + MAX_FRAMES + ' frames.'), true);
    return { ok: true, frames, result, finding: null, truncated: false, overflow: false };
  }

  function run(values) {
    const output = trace(values);
    return output.ok ? output.frames : output;
  }

  return {
    id, name: id, kinds, inputs: controls, inputsFor, defaults, structures: schema,
    counters, pseudocode, anchors, explain, trace, run
  };
}
