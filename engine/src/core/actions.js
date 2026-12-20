import { beatOfStep, expandScenario, pickScenario as pick, select as choose, startCursor } from '../shared/flow.js';
import { defaultsOf, overlay } from '../shared/inputs.js';
import { generatedTour } from '../shared/tour.js';
import { dependencies, dependents, usageIndex } from '../shared/index.js';
import { langsOf } from '../shared/text.js';
import { activate, beatItems, boundFlow, cursorAt, firstView, inputCursors, playerFor, recompute, reflow } from './cursors.js';
import { checkedValues, selectionFor } from './hash.js';
import { speeds } from './playback.js';
import { resolvePrefs, themes } from './prefs.js';

function put(state, cursor) {
  return { ...state, cursors: new Map(state.cursors).set(cursor.key, cursor) };
}

function interrupt(state) {
  return state.playing ? { ...state, playing: null, paused: true } : state;
}

function current(state) {
  return state.doc.views.find(v => v.id === state.viewId);
}

// Outside a tour predictions belong to one transition. A guided question
// belongs to the stop, even if the reader explores another position first.
function stopPending(state) {
  return Boolean(state.tour && state.pending);
}

/** @param {object} state */
export function closeSplit(state) {
  if (!state.split) return state;
  const cursors = new Map(state.cursors);
  for (const key of state.paneKeys) cursors.delete(key);
  cursors.delete(state.cursorKey);
  return activate({ ...interrupt(state), split: null, cursors }, current(state));
}

/** @param {object} state @param {string} id */
export function go(state, id) {
  const view = state.doc.views.find(v => v.id === id);
  if (!view) return state;
  const next = activate(interrupt(closeSplit(state)), view);
  return { ...next, lastView: view.hidden ? state.lastView : overlay(state.lastView, { [view.level]: id }),
    moved: next.cursorKey === state.cursorKey && state.moved,
    selection: id === state.viewId || state.selection?.type === 'entity' ? state.selection : null,
    details: { ...state.details, open: false }, overlay: null, filter: null, focusCleared: false, focusStep: null, pending: stopPending(state), feedback: null };
}

/** @param {object} state @param {number} n */
export function level(state, n) {
  const views = state.doc.views.filter(v => v.level === n && !v.hidden);
  return go(state, (views.find(v => v.id === state.lastView[n]) ?? views[0])?.id);
}

/** @param {object} state @param {string} lang */
export function setLang(state, lang) {
  return langsOf(state.doc).includes(lang) ? { ...interrupt(state), lang } : state;
}

/** @param {object} state @param {string} theme */
export function setTheme(state, theme) {
  return themes.includes(theme) ? { ...interrupt(state), theme } : state;
}

function replaceFlow(state, cursor, changes) {
  const result = reflow(cursor, changes, cursor.pos);
  if (state.paneKeys.includes(cursor.key)) delete result.cursor.pos;
  let next = put(interrupt(state), result.cursor);
  if (result.changed && state.paneKeys.includes(cursor.key)) {
    const global = cursorAt(next);
    next = put(next, { ...global, pos: Math.min(global.pos, result.pos) });
  }
  return { ...next, moved: result.moved, paused: next.paused && !result.moved, focusCleared: false,
    focusStep: null, pending: stopPending(state), feedback: null };
}

// Reset all editable fields together. Applying defaults one at a time would
// land on intermediate paths and can move the cursor back unnecessarily.
function resetInputs(state, target) {
  let next = state;
  for (const c of inputCursors(state)) {
    const fields = c.list.filter(i => !Object.hasOwn(c.locked ?? {}, i.id) && (!target || i.target === target));
    if (!fields.length) continue;
    const defaults = checkedValues(c.list, defaultsOf(fields), c.inputs);
    if (Object.keys(defaults).length !== fields.length) return state;
    const inputs = overlay(c.inputs, defaults);
    const drafts = overlay(c.drafts);
    for (const field of fields) delete drafts[field.id];
    if (c.flow) {
      const scenarioId = c.mode === 'auto' ? choose(c.flow, inputs).scenarioId : c.scenarioId;
      next = replaceFlow(next, c, { inputs, drafts, scenarioId });
    } else if (c.kind === 'algorithm') next = put(interrupt(next), recompute(c, inputs));
    else next = put(next, { ...c, inputs, drafts,
      generation: (c.generation ?? 0) + Number(fields.some(i => i.apply === 'restart')) });
  }
  return next;
}

/** @param {object} state @param {{key?:string,scenario:string}} payload */
export function pickScenario(state, { key, scenario }) {
  const cursor = cursorAt(state, key);
  if (!cursor?.flow || cursor.mode === 'fixed' || !cursor.flow.scenarios.some(s => s.id === scenario)) return state;
  if (cursor.scenarioId === scenario) return interrupt(state);
  return replaceFlow(state, cursor, { ...pick(cursor.flow, cursor, scenario), drafts: Object.create(null) });
}

/** @param {object} state @param {string} [key] */
export function followInputs(state, key) {
  const cursor = cursorAt(state, key);
  if (cursor?.mode !== 'manual') return state;
  const match = choose(cursor.flow, cursor.inputs);
  return match ? replaceFlow(state, cursor, { mode: 'auto', scenarioId: match.scenarioId }) : state;
}

function editable(state, key, id) {
  const panes = state.paneKeys.length || !key ? inputCursors(state) : [cursorAt(state, key)];
  return panes.filter(c => c?.list.some(i => i.id === id) && !Object.hasOwn(c.locked ?? {}, id));
}

function saveDraft(state, cursor, id, raw, error) {
  const stored = state.cursors.get(cursor.key);
  return put(state, { ...stored, drafts: overlay(cursor.drafts, { [id]: { raw, error } }) });
}

/** A typed edit first records the draft. Only a validated value may change the resolution.
 * @param {object} state @param {{id:string,raw:unknown,key?:string,draft?:boolean,immediate?:boolean}} payload */
export function input(state, { key, id, raw, draft, immediate }) {
  const panes = editable(state, key, id);
  if (!panes.length) return state;
  const changes = panes.map(c => checkedValues(c.list, { [id]: raw }, c.inputs));
  const error = changes.some(values => !Object.hasOwn(values, id)) ? 'input.invalid' : null;
  let next = state;
  for (const [i, cursor] of panes.entries()) {
    if (error || draft || (cursor.kind === 'algorithm' && !immediate)) {
      next = saveDraft(next, cursor, id, raw, error);
      continue;
    }
    const inputs = overlay(cursor.inputs, changes[i]);
    const drafts = overlay(cursor.drafts);
    delete drafts[id];
    if (cursor.flow) {
      const scenarioId = cursor.mode === 'auto' ? choose(cursor.flow, inputs).scenarioId : cursor.scenarioId;
      next = replaceFlow(next, cursor, { scenarioId, inputs, drafts });
    } else if (cursor.kind === 'algorithm') {
      next = put(interrupt(next), recompute(cursor, inputs));
    } else {
      const reset = cursor.list.find(item => item.id === id).apply === 'restart';
      next = put(next, { ...cursor, inputs, drafts, generation: (cursor.generation ?? 0) + Number(reset) });
    }
  }
  return next;
}

/** @param {object} state @param {string} [key] */
export function applyInputs(state, key) {
  const cursor = cursorAt(state, key);
  if (cursor?.kind !== 'algorithm') return state;
  const raw = Object.create(null);
  for (const [id, draft] of Object.entries(cursor.drafts)) raw[id] = draft.raw;
  return setAlgorithmValues(state, { key, raw });
}

function setAlgorithmValues(state, { key, raw }) {
  const cursor = cursorAt(state, key);
  if (cursor?.kind !== 'algorithm') return state;
  const values = checkedValues(cursor.list, raw, cursor.inputs);
  if (Object.keys(values).length !== Object.keys(raw).length) return state;
  return put(interrupt(state), recompute(cursor, overlay(cursor.inputs, values)));
}

/** @param {object} state @param {{key?:string,n:number}} payload */
export function applyPreset(state, { key, n }) {
  const cursor = cursorAt(state, key);
  const preset = cursor?.view?.presets?.[n];
  if (cursor?.kind !== 'simulation' || !Number.isInteger(n) || !preset) return state;
  return put(state, { ...cursor, inputs: overlay(defaultsOf(cursor.list), preset.values),
    drafts: Object.create(null), generation: (cursor.generation ?? 0) + 1 });
}

// Validation checks the frame shape only. Keep the entire trace literal,
// without adding fields to the validated Worker frames.
function traceReady(state, { key, inputs, items }) {
  const cursor = cursorAt(state);
  if (cursor?.key !== key || cursor.inputs !== inputs || !cursor.view?.tracer) return state;
  const pos = Math.min(cursor.requested ?? cursor.pos, items.length - 1);
  return put(state, { ...cursor, requested: undefined, untrusted: true,
    items, beats: items.map((_, i) => [i]), pos: Math.max(0, pos) });
}

function position(state, b) {
  const player = playerFor(state);
  if (!player || !Number.isFinite(b)) return state;
  const pos = Math.min(player.count - 1, Math.max(player.minPos, Math.trunc(b)));
  if (pos === player.pos) return state;
  return put({ ...state, moved: false, paused: false, focusCleared: false, focusStep: null, pending: stopPending(state),
    feedback: null }, { ...cursorAt(state), pos });
}

/** @param {object} state @param {number} b */
export function seek(state, b) {
  if (!Number.isFinite(b)) return state;
  const cursor = cursorAt(state);
  if (!playerFor(state)) {
    if (!cursor?.view?.tracer) return state;
    return put(state, { ...cursor, requested: Math.trunc(b) });
  }
  // Seeking the current position must still bring its card back into view.
  const result = position(interrupt(state), b);
  return result === state ? { ...state } : result;
}

/** @param {object} state */
export function pause(state) {
  return { ...state, playing: null, paused: false };
}

// A static projection must also stop keyboard and API playback. Keep the
// shared position intact for the return to the side-by-side panes.
function setPaneMode(state, paneMode) {
  const cursor = cursorAt(state);
  if (cursor?.kind !== 'compare' || state.split) return state;
  return put(pause(state), { ...cursor, paneMode });
}

/** @param {object} state */
export function next(state) {
  if (!playerFor(state) || state.pending) return state;
  const paused = pause(state);
  return prediction(paused) ?? position(paused, cursorAt(state).pos + 1);
}

// Only Play and Next ask. An explicit seek always restores its exact target.
function prediction(state) {
  if (!state.predict || state.tour || state.paneKeys.length) return;
  const cursor = cursorAt(state);
  if (!cursor?.flow) return;
  const items = beatItems(cursor, cursor.pos + 1);
  const item = items.find(s => s.predict) ?? items.find(s => s.decision?.options?.length);
  if (!item) return;
  const pending = { step: item.id, resume: Boolean(state.playing) };
  return { ...interrupt(state), pending, feedback: null };
}

function answerPrediction(state, option) {
  if (!state.pending || state.tour) return state;
  const { step, resume } = state.pending;
  const result = position(state, cursorAt(state).pos + 1);
  const feedback = { step, option };
  return { ...result, pending: false, feedback, playing: resume && result.cursors.get(result.cursorKey).pos <
    playerFor(result).count - 1 ? result.cursorKey : null };
}

/** @param {object} state */
export function prev(state) {
  return playerFor(state) ? position(pause(state), cursorAt(state).pos - 1) : state;
}

/** @param {object} state */
export function restart(state) {
  return playerFor(state) ? position({ ...pause(state), pending: stopPending(state), feedback: null }, cursorAt(state).minPos) : state;
}

/** @param {object} state */
export function play(state) {
  const player = playerFor(state);
  if (!player || state.pending || player.count - 1 === player.minPos) return state;
  const start = player.pos === player.count - 1 ? restart(state) : state;
  return { ...start, playing: player.key, paused: false };
}

/** @param {object} state @param {string} key */
export function advance(state, key) {
  if (!state.playing || state.playing !== key) return state;
  const player = playerFor(state);
  const question = prediction(state);
  if (question) return question;
  const advanced = position(state, player.pos + 1);
  if (state.tour?.playInto) return { ...pause(advanced), focusStep: state.stops[state.tour.stop - 1].at.step,
    tour: { ...state.tour, playInto: false } };
  return player.pos + 1 >= player.count - 1 ? pause(advanced) : advanced;
}

/** @param {object} state @param {number} speed */
export function setSpeed(state, speed) {
  return speeds.includes(speed) ? { ...state, speed } : state;
}

/** @param {object} state @param {{sel:string|object,origin?:string}} payload */
export function select(state, { sel, origin = 'reader' }) {
  if (sel === null) return clearSelection(state);
  const selection = selectionFor(state.doc, current(state), sel);
  if (!selection) return state;
  if (selection.type === 'file' && current(state).type === 'changes') state = setPaneMode(state, 'files');
  return { ...(origin === 'auto' ? state : interrupt(state)), selection, focusCleared: false, reach: null,
    details: { tab: 'item', open: true } };
}

/** @param {object} state */
export function clearSelection(state) {
  return { ...interrupt(state), selection: null, reach: null, focusCleared: false,
    details: { ...state.details, open: false } };
}

function showEntity(state, { id, origin }) {
  if (!Object.hasOwn(state.doc.entities ?? {}, id)) return state;
  const views = state.usage.get(id)?.views ?? [];
  const target = views.includes(state.viewId) ? state : go(state, views[0]);
  return select(target, { sel: { type: 'entity', id }, origin });
}

function showReach(state, reverse) {
  if (state.selection?.type !== 'entity') return state;
  const reach = (reverse ? dependents : dependencies)(state.doc, state.selection.id);
  return { ...interrupt(state), reach };
}

function startPlayback(state, { view, scenario }) {
  let target = go(state, view);
  if (scenario) target = pickScenario(target, { scenario });
  return play(restart(target));
}

/** @param {object} state @param {{flow:string,scenario:string,step?:string}} payload */
export function seekStep(state, { flow, scenario, step }) {
  let target = state;
  if (cursorAt(state)?.flowId !== flow || (cursorAt(state).mode === 'fixed' && cursorAt(state).scenarioId !== scenario)) {
    const view = state.doc.views.find(v => boundFlow(state.doc, v) === flow && (!v.scenario || v.scenario === scenario));
    if (!view) return state;
    target = go(state, view.id);
  }
  const cursor = cursorAt(target);
  if (!cursor?.flow?.scenarios.some(s => s.id === scenario)) return state;
  const picked = pickScenario(target, { scenario });
  if (!step) return picked;
  const pos = beatOfStep(cursorAt(picked).resolution, expandScenario(cursor.flow, scenario), step);
  return { ...seek(picked, pos), focusStep: step };
}

/** @param {object} state @param {{viewId:string,scenario:string}} payload */
export function compareWith(state, { viewId, scenario }) {
  const cursor = cursorAt(state);
  if (state.viewId !== viewId || !cursor?.flow || cursor.scenarioId === scenario ||
      !cursor.flow.scenarios.some(s => s.id === scenario)) return state;
  const split = { viewId, scenarios: [cursor.scenarioId, scenario] };
  const next = activate({ ...interrupt(state), split, pending: stopPending(state), feedback: null }, current(state));
  for (const key of next.paneKeys) {
    const pane = next.cursors.get(key);
    next.cursors.set(key, { ...pane, inputs: cursor.inputs,
      resolution: reflow(pane, { inputs: cursor.inputs }, cursor.pos).cursor.resolution });
  }
  return put(next, { ...cursorAt(next), pos: cursor.pos });
}

/** @param {object} state */
export function focusOwner(state) {
  if (state.tour && !state.tour.cleared && state.stops[state.tour.stop - 1]?.focus?.length) return 'tour';
  if (state.selection) return 'selection';
  if (!state.focusCleared && playerFor(state)?.pos >= 0) return 'step';
  return state.filter?.length ? 'filter' : null;
}

function clearFocus(state) {
  const next = interrupt(state);
  switch (focusOwner(state)) {
    case 'tour': return { ...next, tour: { ...state.tour, cleared: true } };
    case 'selection': return clearSelection(state);
    case 'step': return { ...next, focusCleared: true };
    default: return { ...next, filter: null };
  }
}

function toggleGroup(state, id) {
  const group = new Set(state.collapsed[state.viewId]);
  if (!group.delete(id)) group.add(id);
  return { ...interrupt(state), collapsed: overlay(state.collapsed, { [state.viewId]: [...group].sort() }) };
}

function setViewport(state, { transform, origin }) {
  return { ...(origin === 'auto' ? state : interrupt(state)),
    viewport: overlay(state.viewport, { [state.viewId]: transform }) };
}

function setFocusPane(state, n) {
  return { ...interrupt(state), focusPane: overlay(state.focusPane, { [state.viewId]: n }) };
}

function openDetails(state, tab) {
  if (!['step', 'item', 'doc'].includes(tab) || (tab === 'step' && !playerFor(state)) ||
      (tab === 'item' && !state.selection)) return state;
  return { ...interrupt(state), details: { tab, open: true } };
}

function closeDetails(state) {
  return state.details.open ? { ...state, details: { ...state.details, open: false } } : state;
}

function setInputsOpen(state, open) {
  return { ...interrupt(state), disclosures: overlay(state.disclosures, { [state.viewId]: open }) };
}

function setOverlay(state, value) {
  // Dismissing the sheet must leave the inline disclosure closed.
  if (value === 'inputs') state = setInputsOpen(state, false);
  return { ...(value ? interrupt(state) : state), overlay: value };
}

function setFilter(state, filter) {
  return { ...interrupt(state), filter };
}

function setPending(state, pending) {
  return { ...(pending ? interrupt(state) : state), pending };
}

function configure(state, motion) {
  return ['instant', 'full'].includes(motion) ? { ...state, motion } : state;
}

/** @param {object} state @param {number} n */
export function tourGo(state, n) {
  const stop = state.stops[n - 1];
  if (!Number.isInteger(n) || !stop) return state;
  let result = go(state, stop.view);
  const at = stop.at ?? {};
  let scenario = at.scenario;
  const start = cursorAt(result);
  if (!scenario && at.step && start?.flow) {
    const contains = id => expandScenario(start.flow, id).steps.some(s => s.id === at.step);
    if (!contains(start.scenarioId)) scenario = start.flow.scenarios.find(s => contains(s.id))?.id;
  }
  if (scenario) result = pickScenario(result, { scenario });
  for (const [id, raw] of Object.entries(at.values ?? {})) result = input(result, { id, raw, immediate: true });
  const cursor = cursorAt(result);
  const answers = state.tour?.answers ?? Object.create(null);
  const pending = Boolean(stop.predict && !Object.hasOwn(answers, n));
  let playInto = false;
  if (at.step && cursor?.flow) {
    const pos = beatOfStep(cursor.resolution, expandScenario(cursor.flow, cursor.scenarioId), at.step);
    playInto = Boolean((stop.play || pending) && cursor.resolution.steps.some(s => s.id === at.step));
    result = seek(result, playInto ? pos - 1 : pos);
    if (!playInto) result = { ...result, focusStep: at.step };
  } else if (at.frame !== undefined && cursor?.items) {
    let nth = at.frame.nth ?? 1;
    const b = typeof at.frame === 'number' ? at.frame :
      cursor.items.findIndex(frame => frame.event === at.frame.event && --nth === 0);
    if (b >= 0) result = seek(result, b);
  }
  result = { ...result, tour: { stop: n, answers, playInto }, pending };
  return playInto && !pending ? play(result) : result;
}

function tourStart(state, resume = false) {
  if (!state.stops.length) return state;
  const tour = resume ? state.lastTour : null;
  return tourGo({ ...state, tour }, tour?.stop ?? 1);
}

function tourAnswer(state, { n, option }) {
  if (state.tour?.stop !== n || !state.pending) return state;
  const question = state.stops[n - 1].predict;
  if (!question || (option !== null && (!Number.isInteger(option) || !question.options[option]))) return state;
  const stop = state.stops[n - 1];
  const cursor = cursorAt(state);
  if (stop.at?.step && (state.viewId !== stop.view ||
      !cursor?.resolution || !beatItems(cursor, cursor.pos + 1).some(item => item.id === stop.at.step))) {
    state = tourGo(state, n);
  }
  const answers = overlay(state.tour.answers, { [n]: option });
  const result = { ...interrupt(state), tour: { ...state.tour, answers }, pending: false };
  return state.tour.playInto ? play(result) : result;
}

function tourNext(state) {
  if (!state.tour) return state;
  const n = state.tour.stop;
  if (state.pending) return tourAnswer(state, { n, option: null });
  return n === state.stops.length ? tourExit(state) : tourGo(state, n + 1);
}

function tourExit(state) {
  if (!state.tour) return state;
  return { ...interrupt(state), lastTour: state.tour, tour: null, pending: false };
}

function restoreCursor(state, cursor, hash) {
  const defaults = defaultsOf(cursor.list);
  const values = checkedValues(cursor.list, hash.in ?? {}, defaults);
  if (cursor.flow) {
    const fixed = cursor.mode === 'fixed';
    const first = startCursor(cursor.flow, fixed ? { scenario: cursor.scenarioId } : {});
    const base = fixed || !hash.sc ? first.inputs : defaults;
    const inputs = overlay(overlay(base, values), cursor.locked);
    const match = choose(cursor.flow, inputs);
    const scenarioId = fixed ? cursor.scenarioId : hash.sc ?? match?.scenarioId ?? first.scenarioId;
    const mode = fixed ? 'fixed' :
      hash.pk === 'm' || match?.scenarioId !== scenarioId ? 'manual' : 'auto';
    return replaceFlow(state, cursor, { inputs, scenarioId, mode, drafts: Object.create(null) });
  }
  const inputs = overlay(overlay(cursor.tracer?.defaults, defaults), values);
  return put(state, cursor.kind === 'algorithm' ? recompute(cursor, inputs) : { ...cursor, inputs });
}

/** Apply already decoded fields in link order. Motion is applied only by initialState.
 * @param {object} state @param {object} hash */
export function applyHash(state, hash) {
  let result = interrupt(state);
  if (hash.lang) result = setLang(result, hash.lang);
  if (hash.theme) result = setTheme(result, hash.theme);
  result = go(result, hash.v ?? state.viewId);
  if (hash.in || hash.pk || hash.sc || (state.cursorKey !== undefined && (hash.v || hash.i !== undefined))) {
    for (const c of inputCursors(result)) result = restoreCursor(result, c, hash);
  }
  if (hash.i !== undefined) result = seek(result, hash.i);
  result = hash.sel ? select(result, { sel: hash.sel, origin: 'auto' }) : { ...result, selection: null };
  if (hash.g) result = tourGo(result, hash.g);
  else if (result.tour) result = tourExit(result);
  return result;
}

/** @param {object} doc @param {object} [prefs] @param {object} [hash] @param {object} [options] */
export function initialState(doc, prefs = {}, hash = {}, options = {}) {
  const viewId = firstView(doc).id;
  const state = {
    doc, findings: options.findings ?? [], tracers: options.tracers,
    ...resolvePrefs(doc, prefs, hash, options.reduced), viewId, selection: null, cursors: new Map(),
    playing: null, speed: 1, focusPane: Object.create(null), split: null, details: { tab: 'doc', open: false },
    viewport: Object.create(null), collapsed: Object.create(null), lastView: Object.create(null),
    disclosures: Object.create(null), reach: null, usage: usageIndex(doc), lastTour: null,
    tour: null, stops: (doc.tour ?? generatedTour(doc)).stops, overlay: null, pending: false, paused: false,
    feedback: null, moved: false, focusStep: null
  };
  const initial = applyHash(state, hash);
  return !hash.v && !hash.g && doc.tour?.autostart ? tourStart(initial) : initial;
}

/** Pure action table shared by the dispatcher and Node.
 * @type {Record<string, Function>} */
export const transitions = {
  go, level, setLang, setTheme, pickScenario, followInputs, input, applyInputs, applyPreset, setAlgorithmValues,
  traceReady, seek, read: seek, next, prev, play, advance, pause, restart, setSpeed, select, clearSelection, seekStep,
  compareWith, closeSplit, clearFocus, toggleGroup, setViewport, setFocusPane, setPaneMode, openDetails,
  closeDetails, setOverlay, setFilter, setPending, answerPrediction, configure, tourStart, tourGo, tourAnswer,
  tourExit, tourNext, applyHash, interrupt, setInputsOpen, showEntity, showReach, startPlayback, resetInputs,
  setPredict: (state, predict) => ({ ...state, predict, pending: predict || state.tour ? state.pending : false }),
  setKeys: (state, keys) => ({ ...state, keys }),
  setStep: (state, focusStep) => ({ ...interrupt(state), focusStep }),
  visit: go, restore: (state, snapshot) => snapshot
};

/** Only the dispatcher writes to the store. Commit the render before returning
 * from a seek, even though ordinary store subscriptions are batched.
 * @param {object} store @param {Function} commit */
export function createActions(store, commit) {
  const actions = Object.create(null);
  for (const [name, transition] of Object.entries(transitions)) {
    actions[name] = payload => {
      const old = store.get();
      const result = transition(old, payload);
      if (result === old) return false;
      store.set(result);
      commit(store.get(), old, name);
      return true;
    };
  }
  return actions;
}
