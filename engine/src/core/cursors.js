import { landing, resolve, select, startCursor } from '../shared/flow.js';
import { defaultsOf, overlay } from '../shared/inputs.js';
import { effectiveBasis } from '../shared/evidence.js';
import { own } from '../shared/shapes.js';
import { viewInfo } from '../shared/normalize.js';
import { pickText } from '../shared/text.js';
import { beatDuration } from './playback.js';

const priority = ['error', 'retry', 'wait', 'warn', 'skip', 'info', 'ok'];

/** @param {object} doc @returns {object} */
export function firstView(doc) {
  return doc.views.filter(v => !v.hidden).reduce((a, b) => !a || a.level > b.level ? b : a, null)
    ?? doc.views[0];
}

/** @param {object} doc @param {object} view */
export function boundFlow(doc, view) {
  if (!view || view.type === 'timeline') return;
  // An interactive notes-only page can narrate its sole standalone flow in
  // the shell. The notes view itself has no player or flow fields.
  if (view.type === 'notes' && doc.meta.modes?.includes('interactive') &&
      doc.views.every(v => v.type === 'notes')) {
    const ids = Object.keys(doc.flows ?? {});
    if (ids.length === 1) return ids[0];
  }
  return viewInfo(doc, view).flows[0] ?? (typeof view.flow === 'string' ? view.flow : view.flow?.id);
}

function base(key, kind, list = []) {
  return { key, kind, scenarioId: null, mode: null, inputs: defaultsOf(list), list,
    drafts: Object.create(null), fork: null, resolution: null, minPos: 0, pos: 0 };
}

function flowCursor(doc, id, fixed, key, values, pane) {
  const flow = own(doc.flows, id);
  if (!flow) return;
  const start = startCursor(flow, { scenario: fixed });
  const inputs = overlay(start.inputs, values);
  const scenarioId = start.mode === 'auto' ? select(flow, inputs).scenarioId : start.scenarioId;
  const cursor = { ...base(key, 'flow', flow.inputs), flow, flowId: id, locked: values,
    scenarioId, mode: start.mode, inputs, minPos: -1, resolution: resolve(flow, scenarioId, inputs) };
  if (pane) delete cursor.pos;
  else cursor.pos = -1;
  return cursor;
}

/** Replace a flow resolution, comparing authored beats before projecting a position.
 * @param {object} cursor @param {object} changes @param {number} pos */
export function reflow(cursor, changes, pos) {
  const next = { ...cursor, ...changes };
  next.resolution = resolve(next.flow, next.scenarioId, next.inputs);
  const result = landing(cursor.resolution, next.resolution, pos);
  const changed = result.k !== cursor.resolution.beats.length || result.k !== next.resolution.beats.length;
  next.fork = changed ? { pos: result.k, prev: cursor.scenarioId } : null;
  if (cursor.pos !== undefined) next.pos = result.pos;
  return { cursor: next, ...result, changed };
}

/** @param {object} cursor @param {object} inputs */
export function recompute(cursor, inputs) {
  const { tracer, view } = cursor;
  const frames = view.frames ?? tracer?.run(inputs);
  const items = Array.isArray(frames) ? frames : [];
  return { ...cursor, inputs, items, beats: items.map((_, i) => [i]), pos: 0, drafts: Object.create(null) };
}

function standalone(view, tracers) {
  const tracer = own(tracers, view.algo);
  const controls = tracer?.inputsFor?.(view.values) ?? tracer?.inputs ?? [];
  const list = new Map(controls.map(input => [input.id, input]));
  for (const input of view.inputs ?? view.params ?? []) list.set(input.id, { ...list.get(input.id), ...input });
  const cursor = { ...base(view.id, view.type, [...list.values()]), view, tracer };
  if (view.type === 'algorithm') {
    const defaults = overlay(tracer?.defaults, cursor.inputs);
    return recompute(cursor, overlay(defaults, view.values));
  }
  if (view.type === 'timeline' && view.events) {
    cursor.items = view.events;
    cursor.beats = view.events.map((_, i) => [i]);
  } else if (view.type === 'timeline') {
    cursor.items = view.spans ?? view.events;
    const groups = new Map();
    cursor.items.forEach((item, i) => {
      const time = item.start ?? item.at;
      if (!groups.has(time)) groups.set(time, []);
      groups.get(time).push(i);
    });
    cursor.beats = [...groups.keys()].sort((a, b) => a < b ? -1 : a > b ? 1 : 0).map(t => groups.get(t));
  } else if (view.stages) {
    cursor.items = view.stages;
    cursor.beats = view.stages.map((_, i) => [i]);
  }
  return cursor;
}

/** Lazily allocate the active cursor and any private pane cursors.
 * @param {object} state @param {object} view */
export function activate(state, view) {
  const { doc, split } = state;
  const cursors = new Map(state.cursors);
  const paneKeys = [];
  let key = view.id;
  if (split || view.type === 'compare' || view.type === 'changes') {
    function add(name, target, scenario, values) {
      const paneKey = key + '#' + name;
      const id = boundFlow(doc, target);
      const independent = view.type === 'compare' && (target?.type === 'timeline' || target?.stages);
      if (!id && !independent) return;
      if (!cursors.has(paneKey)) {
        if (id) cursors.set(paneKey, flowCursor(doc, id, scenario ?? target.scenario, paneKey, values, true));
        else {
          const pane = standalone(target, state.tracers);
          delete pane.pos;
          cursors.set(paneKey, { ...pane, key: paneKey });
        }
      }
      paneKeys.push(paneKey);
    }
    if (split) split.scenarios.forEach((id, i) => add(i, view, id));
    else if (view.panes) view.panes.forEach((p, i) =>
      add(i, doc.views.find(v => v.id === p.view), p.scenario, p.values));
    else for (const side of ['before', 'after']) add(side, view[side]);
    if (!cursors.has(key)) cursors.set(key, { ...base(key, 'compare'), minPos: -1, pos: -1 });
  } else {
    const id = boundFlow(doc, view);
    if (id) {
      key = view.scenario ? id + '@' + view.id : id;
      if (!cursors.has(key)) cursors.set(key, flowCursor(doc, id, view.scenario, key));
    } else if (['algorithm', 'simulation', 'timeline', 'chart', 'custom'].includes(view.type) || view.stages) {
      if (!cursors.has(key)) cursors.set(key, standalone(view, state.tracers));
    } else key = null;
  }
  return { ...state, viewId: view.id, cursorKey: key, cursors, paneKeys };
}

/** @param {object} state @param {string} [key] */
export function cursorAt(state, key = state.cursorKey) {
  const cursor = state.cursors.get(key);
  if (!cursor || cursor.pos !== undefined && !state.paneKeys?.includes(key)) return cursor;
  const g = state.cursors.get(key.split('#')[0])?.pos ?? -1;
  const count = (cursor.resolution ?? cursor).beats.length;
  return { ...cursor, pos: Math.max(cursor.minPos, Math.min(g, count - 1)) };
}

/** @param {object} state @returns {object[]} */
export function inputCursors(state) {
  return state.paneKeys.length ? state.paneKeys.map(key => cursorAt(state, key)) : [cursorAt(state)].filter(Boolean);
}

/** Story cards and the steps list can describe a different view in each pane.
 * @param {object} state @param {object} cursor
 */
export function cursorBasis(state, cursor) {
  const { doc, viewId } = state;
  const current = doc.views.find(v => v.id === viewId);
  const pane = current?.panes?.[cursor?.key.split('#')[1]];
  const view = pane ? doc.views.find(v => v.id === pane.view) : current;
  const flow = cursor?.flow;
  const scenario = flow?.scenarios.find(s => s.id === cursor.scenarioId);
  return effectiveBasis(doc, { view, flow, scenario });
}

/** @param {object} cursor @param {number} [pos] */
export function beatItems(cursor, pos = cursor.pos) {
  const source = cursor.resolution ?? cursor;
  return (source.beats?.[pos] ?? []).map(i => (source.steps ?? cursor.items)[i]);
}

/** @param {object[]} items */
export function severity(items) {
  return priority.find(value => items.some(item => item.outcome === value)) ?? 'ok';
}

/** @param {object} state @param {Function} [seek] */
export function playerFor(state, seek) {
  const cursor = cursorAt(state);
  if (!cursor || cursor.paneMode === 'overlay' || cursor.paneMode === 'files') return null;
  const panes = inputCursors(state);
  const beats = panes.reduce((longest, c) => {
    const list = c.resolution?.beats ?? c.beats ?? [];
    return list.length > longest.length ? list : longest;
  }, []);
  if (!beats.length) return null;
  const { key, minPos, pos } = cursor;
  return {
    kind: 'beats', key, minPos, pos, beats, count: beats.length, fork: cursor.fork?.pos ?? null,
    get diverge() {
      if (panes.length !== 2 || !panes[0].flowId || panes[0].flowId !== panes[1].flowId) return null;
      const { k } = landing(panes[0].resolution, panes[1].resolution, pos);
      return k < beats.length ? k : null;
    },
    get marks() {
      return beats.map((_, b) => {
        const items = panes.flatMap(p => beatItems(p, b));
        return { outcome: severity(items), label: items.map(item =>
          pickText(item.label ?? item.title ?? (cursor.kind === 'algorithm' ? item.text : null) ?? item.event ?? '', state.lang).s).join(' · ') };
      });
    },
    ms(b) {
      return Math.max(...panes.map(p => beatDuration(beatItems(p, b), state.lang, 1, p.kind)));
    },
    seek
  };
}

/** Live, read-only view of the cursor. @param {object} store @param {string} key */
export function cursorHandle(store, key) {
  const read = () => cursorAt(store.get(), key);
  return {
    key, get scenarioId() { return read().scenarioId; }, get mode() { return read().mode; },
    get paneMode() { return read().paneMode; },
    get resolution() { return read().resolution; }, get pos() { return read().pos; },
    get inputs() { return read().inputs; }, get drafts() { return read().drafts; },
    get fork() { return read().fork; },
    subscribe(fn) { return store.subscribe(state => cursorAt(state, key), fn); }
  };
}
