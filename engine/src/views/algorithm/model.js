import { TRACERS } from '../../tracers/index.js';
import { createFrameValidator } from '../../tracers/frames.js';
import { checkFrames } from '../../shared/protocol.js';
import { defaultsOf, overlay } from '../../shared/inputs.js';
import { evalExpr, parseExpr } from '../../shared/expr.js';
import { own, list } from '../../shared/shapes.js';
import { parseRef } from '../../shared/refs.js';

const persistent = ['values', 'items', 'nodes', 'rows', 'entries', 'frames', 'edges', 'ptr', 'range',
  'sorted', 'head', 'root', 'labels', 'rowLabels', 'colLabels'];

/** @param {object} view */
export function controls(view) {
  const tracer = own(TRACERS, view.algo);
  const inputs = new Map((tracer?.inputsFor(view.values) ?? []).map(i => [i.id, i]));
  for (const item of view.inputs ?? []) inputs.set(item.id, { ...inputs.get(item.id), ...item });
  return [...inputs.values()];
}

/** The current Worker sends frames without the registration metadata.
 * Infer only from data fields and then run the ordinary stateful validator.
 * @param {object[]} frames */
export function frameStructures(frames) {
  const types = new Map();
  for (const frame of frames) for (const [id, s] of Object.entries(frame?.s ?? {})) {
    if (!s || typeof s !== 'object') continue;
    let type = types.get(id);
    if (s.values) type = id === 'bars' ? 'bars' : 'array';
    if (s.rows) type = 'matrix';
    if (s.items) type = id === 'stack' ? 'stack' : 'queue';
    if (s.entries) type = 'map';
    if (s.frames) type = 'callstack';
    if (s.edges || s.labels || s.ehl) type = 'graph';
    if (s.head !== undefined) type = 'list';
    if (s.root !== undefined) type = 'tree';
    if (s.nodes && !type) {
      const nodes = list(s.nodes);
      type = nodes.some(n => n?.next !== undefined) || id === 'list' ? 'list' :
        nodes.some(n => n?.value !== undefined) || id === 'tree' ? 'tree' : 'graph';
    }
    types.set(id, type);
  }
  return Array.from(types, ([id, type]) => ({ id, type }));
}

/** @param {object} view @param {object} [doc] */
export function lastLine(view, doc) {
  const code = view.code;
  const src = parseRef(code?.ref ?? code)?.src;
  const text = src ? own(doc?.sources, src)?.code : code?.code;
  return typeof text === 'string' ? text.replace(/\n$/, '').split('\n').length :
    own(doc?.rendered?.sources, src)?.totalLines ?? Infinity;
}

/** @param {object} view @param {object} [inputs] @param {object} [reply] @param {object} [doc] */
export function algorithmModel(view, inputs, reply, doc) {
  const tracer = own(TRACERS, view.algo);
  const run = tracer?.trace(inputs ?? overlay(defaultsOf(controls(view)), view.values));
  if (run?.finding) return { error: run.finding, frames: [] };
  const frames = run?.frames ?? reply?.frames ?? view.frames;
  const structures = tracer?.structures ?? view.structures ?? reply?.structures ?? frameStructures(frames ?? []);
  // A variables-only Worker trace may never mention any of its registered
  // structures. Validate its frame fields without adding a visible structure.
  const declared = reply && !reply.structures && !structures.length ? [{ id: 'unused', type: 'array' }] : structures;
  if (!frames?.length || (!run && !checkFrames(frames, {
    overflow: reply?.overflow, checkFrame: createFrameValidator(declared, lastLine(view, doc))
  }).ok)) return { error: { code: 'E071', message: 'Invalid tracer frames.' }, frames: [] };

  // References to unchanged arrays are shared. Only persistent fields survive
  // an omitted structure. Highlight maps always belong to the current frame.
  const previous = new Map();
  // A sparse trace can introduce counters late. Keep only the changes,
  // instead of copying all the future keys into every earlier frame.
  const counters = new Map();
  const positions = frames.map((frame, index) => {
    const states = structures.map(({ id, type, label }) => {
      const patch = own(frame.s, id);
      const old = previous.get(id);
      if (!patch && !old) return null;
      const state = Object.create(null);
      for (const key of persistent) {
        const value = own(patch, key);
        if (value !== undefined) state[key] = value;
        else if (old && Object.hasOwn(old, key)) state[key] = old[key];
      }
      previous.set(id, state);
      return { id, type, label, state, hl: patch?.hl, ehl: patch?.ehl };
    });
    for (const [key, value] of Object.entries(frame.counters ?? {})) {
      if (!counters.has(key)) counters.set(key, []);
      const entries = counters.get(key);
      if (entries.at(-1)?.value !== value) entries.push({ index, value });
    }
    const line = tracer && view.code ? own(view.lineMap, tracer.anchors[frame.line - 1]) : frame.line;
    return { states, lines: line === undefined ? [] : [line].flat(), frame, index };
  });
  return { structures, frames: positions, counters, result: run?.result, pseudocode: tracer?.pseudocode };
}

/** @param {number} ordinal @param {number} i */
export function cellId(ordinal, i) { return 'c' + ordinal + '.' + i; }

function cells({ id, type, label, state, hl, ehl }, ordinal) {
  const pointers = new Map();
  const sorted = new Set(state.sorted);
  for (const [name, key] of Object.entries(state.ptr ?? {})) {
    if (key === null) continue;
    const k = String(key);
    if (!pointers.has(k)) pointers.set(k, []);
    pointers.get(k).push(name);
  }
  const items = [], edges = [];
  function add(k, value, extra = {}) {
    const key = String(k);
    const outside = state.range && (k < state.range[0] || k > state.range[1]);
    const mark = own(hl, key) ?? (sorted.has(k) ? 'sorted' : outside ? 'dim' : undefined);
    items.push({ id: cellId(ordinal, items.length), key, value, mark, pointers: pointers.get(key) ?? [], ...extra });
  }
  if (state.rows) state.rows.forEach((row, r) => row.forEach((v, c) => add([r, c], v, { r, c })));
  if (state.entries) for (const [key, v] of state.entries) add(key, v);
  if (state.frames) state.frames.forEach((f, i) => add(i, f.fn, { call: f, mark: f.state }));
  if (state.nodes) {
    for (const n of state.nodes) {
      add(n.id, type === 'graph' ? n.label ?? n.id : n.value, { distance: own(state.labels, n.id) });
      for (const to of n.children ?? [n.left, n.right, n.next]) if (to) edges.push({ from: n.id, to, directed: true });
    }
    for (const { from, to, w, directed } of state.edges ?? []) {
      edges.push({ from, to, w, directed, mark: own(ehl, from + '>' + to) ?? (!directed ? own(ehl, to + '>' + from) : undefined) });
    }
  }
  (state.values ?? state.items)?.forEach((v, i) => add(i, v));
  return { id, type, label, items, edges, state };
}

function calculation(calc, vars) {
  if (calc.expr === undefined) return { show: calc.show, value: calc.value, unit: calc.unit, label: calc.label };
  const { ast } = parseExpr(calc.expr);
  const result = ast && evalExpr(ast, vars);
  const show = calc.expr.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\.?[A-Za-z_]\w*/g, name =>
    Object.hasOwn(vars, name) ? JSON.stringify(vars[name]) : name);
  return { expr: calc.expr, show, value: result?.value, failed: !result || !!result.error, unit: calc.unit, label: calc.label };
}

/** @param {object} model @param {number} index */
export function frameAt(model, index) {
  const { states, lines, frame } = model.frames[index];
  const counters = Object.create(null);
  for (const [key, entries] of model.counters) {
    let lo = 0, hi = entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (entries[mid].index <= index) lo = mid + 1;
      else hi = mid;
    }
    counters[key] = entries[lo - 1]?.value ?? 0;
  }
  const prior = model.frames[index - 1]?.frame.vars;
  const vars = frame.vars ?? Object.create(null);
  const variables = Object.entries(vars).map(([key, value]) => {
    const before = own(prior, key);
    return { key, value, before, changed: before !== undefined && JSON.stringify(before) !== JSON.stringify(value) };
  });
  return {
    index, event: frame.event, text: frame.text, counters, lines, variables,
    calc: (frame.calc ?? []).map(c => calculation(c, vars)),
    structures: states.map((s, i) => s && cells(s, i)).filter(Boolean)
  };
}
