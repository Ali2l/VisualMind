import { parseSel, formatSel } from '../shared/ids.js';
import { coerceInput, defaultsOf, overlay } from '../shared/inputs.js';
import { parseExpr, evalExpr } from '../shared/expr.js';
import { viewInfo } from '../shared/normalize.js';
import { own, record } from '../shared/shapes.js';
import { generatedTour } from '../shared/tour.js';
import { preferences } from './prefs.js';
import { activate, cursorAt, firstView, inputCursors, playerFor } from './cursors.js';

const maxInputs = 2000;

/** @param {object} doc @param {object} view @param {string|object} ref */
export function selectionFor(doc, view, ref) {
  const sel = parseSel(typeof ref === 'string' ? ref : formatSel(ref));
  if (!sel) return null;
  if (sel.type === 'entity') {
    if (own(doc.entities, sel.id)) return sel;
    return viewInfo(doc, view).elements.some(e => e.type === 'entity' && e.id === sel.id) ? sel : null;
  }
  if (viewInfo(doc, view).elements.some(e => e.type === sel.type && e.id === sel.id)) {
    return { ...sel, viewId: view.id };
  }
  return null;
}

/** Check all supplied values together, including cross-field predicates.
 * @param {object[]} list @param {object} raw @param {object} base */
export function checkedValues(list, raw, base) {
  const values = Object.create(null);
  for (const input of list) {
    if (!Object.hasOwn(raw, input.id)) continue;
    const result = coerceInput(input, raw[input.id]);
    if (result.ok) values[input.id] = result.value;
  }
  let dropped;
  do {
    dropped = false;
    const scope = overlay(base, values);
    for (const input of list) {
      if (!input.validate || !Object.hasOwn(values, input.id)) continue;
      const rule = parseExpr(input.validate);
      if (rule.error || !evalExpr(rule.ast, scope).value) {
        delete values[input.id];
        dropped = true;
      }
    }
  } while (dropped);
  return values;
}

function parse(hash) {
  const fields = new Map();
  for (const pair of hash.replace(/^#/, '').split('&')) {
    const at = pair.indexOf('=');
    if (at < 0) continue;
    const key = pair.slice(0, at);
    if (fields.has(key)) continue;
    fields.set(key, undefined);
    try { fields.set(key, decodeURIComponent(pair.slice(at + 1))); }
    catch { /* A bad escape invalidates only its own field. */ }
  }
  return fields;
}

/** Validate against the target view, before dispatching a single transition.
 * @param {string} hash @param {object} doc @param {object} [state] */
export function decodeHash(hash, doc, state = {}) {
  const fields = parse(hash);
  const out = preferences(doc, { lang: fields.get('lang'), theme: fields.get('theme'), motion: fields.get('motion') });
  const views = new Map(doc.views.map(view => [view.id, view]));
  const match = views.get(fields.get('v'));
  if (match) out.v = match.id;
  const view = match ?? views.get(state.viewId) ?? firstView(doc);
  const target = ['in', 'sc', 'pk', 'i'].some(key => fields.has(key)) &&
    activate({ doc, tracers: state.tracers, cursors: new Map() }, view);
  const cursor = target && cursorAt(target);
  const input = fields.get('in');
  if (input && input.length <= maxInputs) {
    try {
      const raw = JSON.parse(input);
      if (record(raw)) {
        out.in = Object.create(null);
        for (const pane of inputCursors(target)) {
          const list = pane.list.filter(i => !Object.hasOwn(pane.locked ?? {}, i.id));
          const values = checkedValues(list, raw, defaultsOf(list));
          for (const [id, value] of Object.entries(values)) out.in[id] = value;
        }
      }
    } catch { /* Invalid JSON. */ }
  }
  if (cursor?.flow && cursor.mode !== 'fixed') {
    const scenario = new Map(cursor.flow.scenarios.map(s => [s.id, s])).get(fields.get('sc'));
    if (scenario) out.sc = scenario.id;
    if (fields.get('pk') === 'm') out.pk = 'm';
  }
  const i = fields.get('i');
  if (/^(?:-1|\d+)$/.test(i) && target && (playerFor(target) || cursor?.view?.tracer)) out.i = Math.min(Number(i), Number.MAX_SAFE_INTEGER);
  const sel = selectionFor(doc, view, fields.get('sel'));
  if (sel) out.sel = sel;
  const g = fields.get('g');
  if (/^\d+$/.test(g) && Number(g) > 0) {
    const count = state.stops?.length ?? (doc.tour ?? generatedTour(doc)).stops.length;
    if (count) out.g = Math.min(count, Number(g));
  }
  return out;
}

/** @param {object} state */
export function encodeHash(state) {
  if (state.split) {
    const view = state.doc.views.find(v => v.id === state.viewId);
    // A transient split cannot displace the underlying view's linkable cursor.
    state = activate({ ...state, split: null }, view);
  }
  const pairs = [];
  const put = (key, value) => pairs.push(key + '=' + encodeURIComponent(value));
  put('v', state.viewId);
  const cursor = cursorAt(state);
  if (cursor?.flow && cursor.mode !== 'fixed' && cursor.flow.scenarios.length > 1) put('sc', cursor.scenarioId);
  if (cursor?.mode === 'manual') put('pk', 'm');
  const player = playerFor(state);
  if (player) put('i', player.pos);
  const values = Object.create(null);
  for (const pane of inputCursors(state)) {
    for (const input of pane.list) {
      if (!Object.hasOwn(pane.locked ?? {}, input.id) &&
          JSON.stringify(pane.inputs[input.id]) !== JSON.stringify(input.value)) values[input.id] = pane.inputs[input.id];
    }
  }
  const json = JSON.stringify(values);
  if (json.length > 2 && json.length <= maxInputs) put('in', json);
  if (state.selection) put('sel', formatSel(state.selection));
  if (state.tour) put('g', state.tour.stop);
  if (state.lang !== state.doc.meta.lang) put('lang', state.lang);
  if (state.theme !== 'auto') put('theme', state.theme);
  return '#' + pairs.join('&');
}

/** @param {object} store @param {Function} apply */
export function createHistory(store, apply) {
  let timer;
  function write(method, hash) {
    try { history[method](null, '', hash); }
    catch { /* Some file origins refuse history edits. */ }
  }
  globalThis.addEventListener('hashchange', () => {
    clearTimeout(timer);
    const state = store.get();
    apply(decodeHash(location.hash, state.doc, state));
  });
  return (state, old, name) => {
    if (name === 'applyHash' || name === 'visit' || name === 'restore') return;
    if (state.viewId !== old.viewId) {
      clearTimeout(timer);
      write('replaceState', encodeHash(old));
      write('pushState', encodeHash(state));
      return;
    }
    if (state.playing && (name === 'advance' || name === 'play')) return;
    if (state.playing === old.playing && state.selection === old.selection && state.tour === old.tour &&
        state.lang === old.lang && state.theme === old.theme && state.cursors === old.cursors) return;
    clearTimeout(timer);
    const hash = encodeHash(state);
    timer = setTimeout(() => write('replaceState', hash), 400);
  };
}
