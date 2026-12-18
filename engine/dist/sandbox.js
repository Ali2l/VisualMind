(function () {
'use strict';

// engine/src/shared/caps.js
const __vx_0 = (function () {
// Identifiers, prose and links
const MAX_ID = 64;
const MAX_SCENARIO_ID = 48;
const MAX_VIEW_ID = 48;
const FIRST_ORDINAL = 1;
const MAX_VARIABLE = 32;
const MIN_LANG = 1;
const MAX_LANG = 20;
const MAX_LABEL = 200;
const MAX_TEXT = 4000;
const MAX_LINK = 300;
const MAX_QUERY_FRAGMENT = 80;

// Evidence and inline content
const MAX_PATH = 400;
const MAX_SOURCE_BYTES = 2000000;
const BINARY_PROBE_BYTES = 8192;
const MAX_SOURCE_LINE = 1000;
const MAX_EXPECT = 500;
const FIRST_LINE = 1;
const DEFAULT_SOURCE_LINES = 60;
const SOURCE_CONTEXT = 3;
const MAX_EXCERPT_LINES = 400;
const MAX_EXCERPT_BYTES = 300000;
const MAX_DIFF_LINES = 2000;
const MAX_DIFF_BYTES = 600000;
const MAX_INLINE_LINES = 400;
const MAX_INLINE_CHARS = 20000;
const MAX_LOG_LINE = 1000;
const MAX_TEX = 2000;
const MAX_JSON_DEPTH = 32;
const MAX_JSON_BYTES = 200000;
const MAX_GIT_PATHS = 50;
const MAX_CODE_FILES = 12;
const CODE_BYTES_EXCLUSIVE = 200000;

// Expressions
const MAX_EXPR = 500;
const MAX_EXPR_DEPTH = 32;
const MAX_VISITS = 10000;
const MAX_STRING_RESULT = 10000;
const MAX_PATTERN = 200;
const MAX_MATCH_INPUT = 500;
const MIN_DIGITS = 0;
const MAX_DIGITS = 8;

// Controls
const MIN_STEP_EXCLUSIVE = 0;
const DEFAULT_NUMBER_STEP = 1;
const DEFAULT_RANGE_STEPS = 100;
const MIN_ITEMS = 1;
const MAX_ITEMS = 200;
const DEFAULT_ITEMS = 24;
const MIN_INPUT_LENGTH = 1;
const MAX_INPUT_LENGTH = 2000;
const DEFAULT_TEXT_LENGTH = 200;
const DEFAULT_ITEM_LENGTH = 40;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 50;
const MIN_QUIZ_OPTIONS = 2;
const MAX_QUIZ_OPTIONS = 6;

// Numeric fields
const MIN_LEVEL = 1;
const MAX_LEVEL = 5;
const MIN_DURATION = 0.1;
const MAX_DURATION = 100;
const DEFAULT_DURATION = 1;
const MIN_ATTEMPT = 1;
const MAX_ATTEMPT = 999;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 2000;
const DEFAULT_FIGURE_HEIGHT = 320;
const MIN_DT = 0.0001;
const MAX_DT = 1;
const DEFAULT_DT = 1 / 120;
const MIN_WORLD_SIZE = 1;
const MAX_WORLD_SIZE = 1000000;
const DEFAULT_READOUT_DIGITS = 2;
const MIN_PLOT_WINDOW = 10;
const MAX_PLOT_WINDOW = 5000;
const DEFAULT_PLOT_WINDOW = 300;
const MIN_MANUAL_COORD = -100000;
const MAX_MANUAL_COORD = 100000;
const MIN_GRID_COORD = 0;
const MAX_GRID_COORD = 99;
const MIN_YEAR = 1;
const MAX_YEAR = 9999;
const MIN_PR_NUMBER = 1;
const MIN_INDEX = 0;
const MIN_FRAME_NTH = 1;
const MIN_DIFF_COUNT = 0;

// Structural limits
const MAX_SPEC_BYTES = 5000000;
const MIN_VIEWS = 1;
const MAX_VIEWS = 60;
const MAX_ENTITIES = 500;
const MAX_SOURCES = 200;
const MAX_FLOWS = 40;
const MIN_SCENARIOS = 1;
const MAX_SCENARIOS = 24;
const MIN_STEPS = 1;
const MAX_STEPS = 500;
const MAX_INPUTS = 24;
const MAX_SELECT_RULES = 24;
const MAX_WATCH = 40;
const MAX_NODES = 200;
const MAX_GROUPS = 60;
const MAX_EDGES = 600;
const MAX_GROUP_DEPTH = 5;
const MAX_PARTICIPANTS = 24;
const MAX_LANES = 40;
const MAX_SPANS = 500;
const MAX_EVENTS = 200;
const MAX_STAGES = 100;
const MAX_LINEAGE = 300;
const MAX_FRAMES = 5000;
const MAX_STRUCTURES = 8;
const MAX_SERIES = 12;
const MAX_POINTS = 2000;
const MAX_HEATMAP_SIDE = 50;
const MIN_PANES = 2;
const MAX_PANES = 4;
const MAX_CRITERIA = 20;
const MIN_STOPS = 1;
const MAX_STOPS = 60;
const MAX_GENERATED_STOPS = 15;
const MAX_BLOCKS = 200;
const MAX_TABLE_ROWS = 200;
const MAX_TABLE_COLUMNS = 12;
const MAX_LOG_LINES = 500;
const MAX_TRACE_FRAMES = 100;
const MAX_GLOSSARY = 300;
const MAX_LEGEND = 24;

// Author-code requests, recording and rendering
const WORKER_START_MS = 3000;
const WORKER_REQUEST_MS = 500;
const MAX_OVERRUNS = 2;
const MAX_TICK_STEPS = 8;
const MAX_FRAME_DELTA_MS = 100;
const MAX_CANVAS_PIXELS = 4000000;
const MAX_COMMANDS = 5000;
const MAX_POLY_POINTS = 2000;
const MAX_DRAW_POINTS = 20000;
const MAX_DRAW_TEXT = 200;
const MAX_SAVE_DEPTH = 64;
const MIN_STROKE = 0.5;
const MAX_STROKE = 20;
const DEFAULT_STROKE = 1.5;
const MIN_FONT = 8;
const MAX_FONT = 72;
const DEFAULT_FONT = 12;
const MAX_TREE_ELEMENTS = 5000;
const MAX_TREE_DEPTH = 40;
const MAX_TREE_TEXT = 5000;
const MAX_ATTRIBUTE = 2000;
const MAX_PATH_ATTRIBUTE = 20000;
const MAX_STYLE = 100;
const MAX_HANDLER = 40;
const MAX_SPAN = 50;

return { MAX_ID, MAX_SCENARIO_ID, MAX_VIEW_ID, FIRST_ORDINAL, MAX_VARIABLE, MIN_LANG, MAX_LANG, MAX_LABEL, MAX_TEXT, MAX_LINK, MAX_QUERY_FRAGMENT, MAX_PATH, MAX_SOURCE_BYTES, BINARY_PROBE_BYTES, MAX_SOURCE_LINE, MAX_EXPECT, FIRST_LINE, DEFAULT_SOURCE_LINES, SOURCE_CONTEXT, MAX_EXCERPT_LINES, MAX_EXCERPT_BYTES, MAX_DIFF_LINES, MAX_DIFF_BYTES, MAX_INLINE_LINES, MAX_INLINE_CHARS, MAX_LOG_LINE, MAX_TEX, MAX_JSON_DEPTH, MAX_JSON_BYTES, MAX_GIT_PATHS, MAX_CODE_FILES, CODE_BYTES_EXCLUSIVE, MAX_EXPR, MAX_EXPR_DEPTH, MAX_VISITS, MAX_STRING_RESULT, MAX_PATTERN, MAX_MATCH_INPUT, MIN_DIGITS, MAX_DIGITS, MIN_STEP_EXCLUSIVE, DEFAULT_NUMBER_STEP, DEFAULT_RANGE_STEPS, MIN_ITEMS, MAX_ITEMS, DEFAULT_ITEMS, MIN_INPUT_LENGTH, MAX_INPUT_LENGTH, DEFAULT_TEXT_LENGTH, DEFAULT_ITEM_LENGTH, MIN_OPTIONS, MAX_OPTIONS, MIN_QUIZ_OPTIONS, MAX_QUIZ_OPTIONS, MIN_LEVEL, MAX_LEVEL, MIN_DURATION, MAX_DURATION, DEFAULT_DURATION, MIN_ATTEMPT, MAX_ATTEMPT, MIN_HEIGHT, MAX_HEIGHT, DEFAULT_FIGURE_HEIGHT, MIN_DT, MAX_DT, DEFAULT_DT, MIN_WORLD_SIZE, MAX_WORLD_SIZE, DEFAULT_READOUT_DIGITS, MIN_PLOT_WINDOW, MAX_PLOT_WINDOW, DEFAULT_PLOT_WINDOW, MIN_MANUAL_COORD, MAX_MANUAL_COORD, MIN_GRID_COORD, MAX_GRID_COORD, MIN_YEAR, MAX_YEAR, MIN_PR_NUMBER, MIN_INDEX, MIN_FRAME_NTH, MIN_DIFF_COUNT, MAX_SPEC_BYTES, MIN_VIEWS, MAX_VIEWS, MAX_ENTITIES, MAX_SOURCES, MAX_FLOWS, MIN_SCENARIOS, MAX_SCENARIOS, MIN_STEPS, MAX_STEPS, MAX_INPUTS, MAX_SELECT_RULES, MAX_WATCH, MAX_NODES, MAX_GROUPS, MAX_EDGES, MAX_GROUP_DEPTH, MAX_PARTICIPANTS, MAX_LANES, MAX_SPANS, MAX_EVENTS, MAX_STAGES, MAX_LINEAGE, MAX_FRAMES, MAX_STRUCTURES, MAX_SERIES, MAX_POINTS, MAX_HEATMAP_SIDE, MIN_PANES, MAX_PANES, MAX_CRITERIA, MIN_STOPS, MAX_STOPS, MAX_GENERATED_STOPS, MAX_BLOCKS, MAX_TABLE_ROWS, MAX_TABLE_COLUMNS, MAX_LOG_LINES, MAX_TRACE_FRAMES, MAX_GLOSSARY, MAX_LEGEND, WORKER_START_MS, WORKER_REQUEST_MS, MAX_OVERRUNS, MAX_TICK_STEPS, MAX_FRAME_DELTA_MS, MAX_CANVAS_PIXELS, MAX_COMMANDS, MAX_POLY_POINTS, MAX_DRAW_POINTS, MAX_DRAW_TEXT, MAX_SAVE_DEPTH, MIN_STROKE, MAX_STROKE, DEFAULT_STROKE, MIN_FONT, MAX_FONT, DEFAULT_FONT, MAX_TREE_ELEMENTS, MAX_TREE_DEPTH, MAX_TREE_TEXT, MAX_ATTRIBUTE, MAX_PATH_ATTRIBUTE, MAX_STYLE, MAX_HANDLER, MAX_SPAN };
})();

// engine/src/shared/protocol.js
const __vx_1 = (function () {
const caps = __vx_0;

const messages = Object.freeze({
  ready: 'ready', error: 'error', close: 'close', trace: 'trace', frames: 'frames',
  init: 'sim.init', tick: 'sim.tick', params: 'sim.params', pointer: 'sim.pointer',
  env: 'sim.env', frame: 'sim.frame', render: 'view.render', event: 'view.event',
  tree: 'view.tree', select: 'select'
});

function names(words) {
  return new Map(words.split(/\s+/).map(name => [name, true]));
}

const finite = Number.isFinite;
const nonnegative = n => finite(n) && n >= 0;
const bool = value => typeof value === 'boolean';
const optional = check => value => value === null || check(value);
const range = (min, max) => n => finite(n) && n >= min && n <= max;
const oneOf = (...values) => value => values.includes(value);
const reserved = new Set(['__proto__', 'constructor', 'prototype']);
const pass = Object.freeze({ ok: true, error: null });
const fail = error => ({ ok: false, error });

/** @param {unknown} value @returns {boolean} */
function plain(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function array(value, max) {
  if (!Array.isArray(value) || value.length > max || Object.keys(value).length !== value.length) return false;
  for (let i = 0; i < value.length; i++) if (!Object.hasOwn(value, i)) return false;
  return true;
}

// Charge the encoded size as we walk. A structured clone can contain cycles,
// aliases, sparse arrays and values that serialization would silently discard.
function jsonChecker() {
  // A message can alias one large object thousands of times. Charge its
  // encoded size on every occurrence but only inspect it once at each depth.
  const sizes = new WeakMap();
  let remaining;
  const encoder = new TextEncoder();
  function charge(item) {
    if (typeof item === 'string' && item.length > remaining) return false;
    remaining -= encoder.encode(JSON.stringify(item)).length;
    return remaining >= 0;
  }
  function visit(item, depth) {
    if (remaining < 0) return false;
    if (item === null || bool(item) || finite(item) || typeof item === 'string') return charge(item);
    if (depth >= caps.MAX_JSON_DEPTH) return false;
    const known = sizes.get(item);
    if (known?.depth === depth) {
      remaining -= known.bytes;
      return remaining >= 0;
    }
    const before = remaining;
    const list = Array.isArray(item);
    if (list ? !array(item, remaining) : !plain(item)) return false;
    const keys = Reflect.ownKeys(item);
    remaining -= 2;
    let first = true;
    for (const key of keys) {
      if (list && key === 'length') continue;
      if (typeof key !== 'string' || reserved.has(key)) return false;
      const prop = Object.getOwnPropertyDescriptor(item, key);
      if (!prop.enumerable || !Object.hasOwn(prop, 'value')) return false;
      if (!first) remaining--;
      first = false;
      if (!list) {
        if (!charge(key)) return false;
        remaining--;
      }
      if (!visit(prop.value, depth + 1)) return false;
    }
    if (remaining < 0) return false;
    sizes.set(item, { depth, bytes: before - remaining });
    return true;
  }
  return value => {
    remaining = caps.MAX_JSON_BYTES;
    return visit(value, 0);
  };
}

/**
 * @param {unknown} frames
 * @param {{overflow?: boolean, checkFrame?: (frame: object) => boolean}} [options]
 * @returns {{ok:boolean,error:string|null}}
 */
function checkFrames(frames, options = {}) {
  try {
    const { checkFrame = plain, overflow = false } = options;
    if (overflow !== false || !array(frames, caps.MAX_FRAMES)) return fail('Invalid frame count or overflow.');
    const json = jsonChecker();
    for (const frame of frames) {
      if (!plain(frame) || !json(frame) || checkFrame(frame) !== true) return fail('Invalid tracer frame.');
    }
    return pass;
  } catch {
    return fail('Invalid tracer frames.');
  }
}

const colorNames = names('blue purple orange green red cyan gray yellow pink teal text muted line surface accent');
const color = value => typeof value === 'string' && (colorNames.has(value) || /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value));
const fontOptions = new Map([['bold', bool], ['mono', bool]]);
const textOptions = new Map([['align', oneOf('start', 'center', 'end')], ['baseline', oneOf('top', 'middle', 'bottom')]]);
const options = table => value => plain(value) && Object.keys(value).every(k => table.get(k)?.(value[k]));
const points = value => array(value, caps.MAX_POLY_POINTS) &&
  value.every(pair => array(pair, 2) && pair.length === 2 && pair.every(finite));
const text = value => typeof value === 'string' && value.length <= caps.MAX_DRAW_TEXT;

const operations = new Map([
  ['fill', [optional(color)]],
  ['stroke', [optional(color), optional(range(caps.MIN_STROKE, caps.MAX_STROKE))]],
  ['alpha', [range(0, 1)]], ['dash', [nonnegative, nonnegative]],
  ['font', [range(caps.MIN_FONT, caps.MAX_FONT), optional(options(fontOptions))]],
  ['save', []], ['restore', []],
  ['translate', [finite, finite]], ['rotate', [finite]], ['scale', [finite, finite]],
  ['line', [finite, finite, finite, finite]], ['arrow', [finite, finite, finite, finite]],
  ['rect', [finite, finite, finite, finite, optional(nonnegative)]],
  ['circle', [finite, finite, nonnegative]], ['ellipse', [finite, finite, nonnegative, nonnegative]],
  ['arc', [finite, finite, nonnegative, finite, finite]],
  ['poly', [points, optional(bool)]], ['text', [text, finite, finite, optional(options(textOptions))]]
]);

/** @param {unknown} list @returns {{ok:boolean,error:string|null}} */
function checkDisplayList(list) {
  try {
    if (!array(list, caps.MAX_COMMANDS)) return fail('Invalid command count.');
    let depth = 0;
    let total = 0;
    for (const command of list) {
      if (!array(command, 6)) return fail('Invalid drawing command.');
      const [name, ...args] = command;
      const checks = operations.get(name);
      if (!checks || checks.length !== args.length || !checks.every((check, i) => check(args[i]))) {
        return fail('Invalid drawing command.');
      }
      if (name === 'save' && ++depth > caps.MAX_SAVE_DEPTH) return fail('Too many nested saves.');
      if (name === 'restore' && depth) depth--;
      if (name === 'poly' && (total += args[0].length) > caps.MAX_DRAW_POINTS) return fail('Too many points.');
    }
    return pass;
  } catch {
    return fail('Invalid display list.');
  }
}

const htmlTags = names('div span p ul ol li strong em code pre small h3 h4 br hr table thead tbody tr th td button');
const svgTags = names('svg g path rect circle ellipse line polyline polygon text tspan title');
const eventTypes = names('click pointerdown pointermove pointerup pointerenter pointerleave keydown');
const styleNames = names('color background border border-radius padding margin gap display flex-direction flex-wrap flex align-items justify-content grid-template-columns width height min-width max-width min-height max-height font-size font-weight text-align opacity');
const svgAttributes = names('viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry dx dy d points transform fill stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity text-anchor dominant-baseline font-size font-weight');
const handler = new RegExp(`^[A-Za-z][A-Za-z0-9_-]{0,${caps.MAX_HANDLER - 1}}$`);
const token = /^[a-z][a-z0-9-]{0,39}$/;
const unsafe = /url\s*\(|javascript\s*:/i;
const style = val => typeof val === 'string' && val.length <= caps.MAX_STYLE &&
  /^[A-Za-z0-9 #%.,()/+-]+$/.test(val) && !unsafe.test(val);
const scalar = val => typeof val === 'string' || bool(val) || finite(val);
const span = val => Number.isInteger(val) && val >= 1 && val <= caps.MAX_SPAN;

const attributes = new Map([
  ['key', scalar], ['title', scalar], ['aria-label', scalar],
  ['dir', oneOf('ltr', 'rtl')], ['lang', oneOf('ar', 'en')],
  ['role', oneOf('img', 'list', 'listitem', 'group', 'status', 'button', 'table', 'row', 'cell', 'presentation')],
  ['aria-hidden', oneOf(true, 'true')], ['aria-pressed', oneOf(true, false, 'true', 'false')],
  ['tabindex', oneOf(0, -1)], ['data', (val, json) => json(val)],
  ['class', val => typeof val === 'string' && val.split(/\s+/).every(c => token.test(c))],
  ['style', val => plain(val) && Object.keys(val).every(k => styleNames.has(k) && style(val[k]))],
  ['on', val => plain(val) && Object.keys(val).every(k =>
    eventTypes.has(k) && typeof val[k] === 'string' && handler.test(val[k]))]
]);
const htmlAttributes = new Map([
  ['colspan', span], ['rowspan', span], ['disabled', bool]
]);

function allowed(node, name, value, json) {
  const max = name === 'd' || name === 'points' ? caps.MAX_PATH_ATTRIBUTE : caps.MAX_ATTRIBUTE;
  if (typeof value === 'string' && (value.length > max || unsafe.test(value))) return false;
  if (attributes.has(name)) return attributes.get(name)(value, json);
  if (node.ns === 'svg') {
    if (!svgAttributes.has(name)) return false;
    return name === 'fill' || name === 'stroke' ? style(value) : scalar(value);
  }
  if (!htmlAttributes.has(name)) return false;
  const correctTag = name === 'disabled' ? node.tag === 'button' : node.tag === 'td' || node.tag === 'th';
  return correctTag && htmlAttributes.get(name)(value);
}

/**
 * @param {unknown} tree
 * @param {Map<string,Function>} [handlers] Registered handlers, available inside the Worker.
 * @returns {{ok:boolean,error:string|null}}
 */
function checkTree(tree, handlers) {
  let elements = 0;
  let texts = 0;
  const json = jsonChecker();
  function visit(node, depth) {
    if (typeof node === 'string') return depth > 1 && ++texts <= caps.MAX_TREE_ELEMENTS && node.length <= caps.MAX_TREE_TEXT;
    if (++elements > caps.MAX_TREE_ELEMENTS || depth > caps.MAX_TREE_DEPTH || !plain(node) ||
        Object.keys(node).length !== 4 || !plain(node.attrs) || !array(node.children, 2 * caps.MAX_TREE_ELEMENTS)) return false;
    const tags = node.ns === 'html' ? htmlTags : node.ns === 'svg' ? svgTags : null;
    if (!tags?.has(node.tag)) return false;
    for (const name of Object.keys(node.attrs)) {
      if (!allowed(node, name, node.attrs[name], json)) return false;
    }
    if (handlers && node.attrs.on && !Object.values(node.attrs.on).every(name => handlers.has(name))) return false;
    return node.children.every(child => visit(child, depth + 1));
  }
  try {
    return visit(tree, 1) ? pass : fail('Invalid custom element tree.');
  } catch {
    return fail('Invalid custom element tree.');
  }
}

/** @param {string} text @returns {string} */
function visibleText(text) {
  return text.replace(/[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060\u00ad\ufeff\u{e0000}-\u{e007f}]/gu,
    ch => '‹U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '›');
}

return { messages, plain, checkFrames, colorNames, operations, checkDisplayList, htmlTags, svgTags, eventTypes, styleNames, svgAttributes, attributes, htmlAttributes, checkTree, visibleText };
})();

// engine/src/sandbox/harden.js
const __vx_2 = (function () {
/** @returns {{send: Function, listen: Function, defer: Function}} */
function harden() {
  const send = globalThis.postMessage.bind(globalThis);
  const listen = globalThis.addEventListener.bind(globalThis);
  const defer = globalThis.queueMicrotask.bind(globalThis);
  for (const name of [
    'indexedDB', 'BroadcastChannel', 'WebSocket', 'WebTransport', 'fetch', 'XMLHttpRequest',
    'EventSource', 'importScripts', 'Worker', 'SharedWorker', 'caches', 'navigator',
    'postMessage', 'onmessage', 'close', 'OffscreenCanvas', 'addEventListener',
    'setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask'
  ]) {
    Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
  }
  return { send, listen, defer };
}

return { harden };
})();

// engine/src/sandbox/tracer.js
const __vx_3 = (function () {
const { MAX_FRAMES } = __vx_0;

/** @param {{run:Function}} tracer @param {object} inputs @returns {{frames:object[],overflow:boolean}} */
function runTracer(tracer, inputs) {
  const frames = [];
  let overflow = false;
  tracer.run(inputs, {
    frame(value) {
      if (frames.length === MAX_FRAMES) overflow = true;
      else frames.push(structuredClone(value));
    }
  });
  return { frames, overflow };
}

return { runTracer };
})();

// engine/src/sandbox/recorder.js
const __vx_4 = (function () {
const { DEFAULT_FONT, MAX_COMMANDS, MAX_DRAW_POINTS } = __vx_0;
const { operations } = __vx_1;

const optionalLast = new Set(['stroke', 'font', 'rect', 'poly', 'text']);

/** @returns {{g: Record<string, Function>, list: Array<unknown[]>}} */
function createRecorder() {
  const g = Object.create(null);
  const list = [];
  let points = 0;
  for (const [name, checks] of operations) {
    g[name] = (...args) => {
      if (list.length >= MAX_COMMANDS) throw new Error('Too many drawing commands.');
      if (optionalLast.has(name) && args.length >= checks.length - 1 && args[checks.length - 1] === undefined) {
        args[checks.length - 1] = null;
      }
      if (args.length !== checks.length || !checks.every((check, i) => check(args[i]))) {
        throw new Error('Invalid drawing arguments.');
      }
      if (name === 'poly') {
        const count = args[0].length;
        if (points + count > MAX_DRAW_POINTS) throw new Error('Too many points.');
        points += count;
      }
      // Snapshot points and options before the next author call can change them.
      list.push([name, ...args.map(arg => arg && typeof arg === 'object' ? structuredClone(arg) : arg)]);
    };
  }
  return { g: Object.freeze(g), list };
}

/** @param {string} text @param {number} [size] @returns {{width:number}} */
function measureText(text, size = DEFAULT_FONT) {
  return { width: 0.6 * size * text.length };
}

/** @param {Record<string,Function>} g @param {number} x @param {number} y @param {number} size */
function diamond(g, x, y, size) {
  g.poly([[x, y - size], [x + size, y], [x, y + size], [x - size, y]], true);
}

return { createRecorder, measureText, diamond };
})();

// engine/src/sandbox/model.js
const __vx_5 = (function () {
const { MAX_TICK_STEPS, MIN_DT, MAX_DT } = __vx_0;
const { createRecorder } = __vx_4;

/** @param {object} model @param {object} params @param {object} view */
function createModel(model, params, view) {
  let state = model.init(params);
  let time = 0;
  const pointers = [];

  function update(next) {
    if (next !== undefined) state = next;
  }

  function frame() {
    const readouts = model.readouts ? model.readouts(state, params) : Object.create(null);
    const { g, list } = createRecorder();
    model.draw(g, state, params, view);
    return { time, readouts, list };
  }

  return {
    frame,
    params(value) { params = value; },
    env(value) { view = value; },
    pointer(event) { pointers.push(event); },
    tick(steps, dt) {
      if (!Number.isInteger(steps) || steps < 0 || steps > MAX_TICK_STEPS ||
          !Number.isFinite(dt) || dt < MIN_DT || dt > MAX_DT) throw new Error('Invalid tick.');
      if (model.pointer) {
        for (const event of pointers) update(model.pointer(state, event, params));
      }
      pointers.length = 0;
      for (let i = 0; i < steps; i++) {
        update(model.step(state, params, dt, time));
        time += dt;
      }
      return frame();
    }
  };
}

return { createModel };
})();

// engine/src/shared/ids.js
const __vx_6 = (function () {
const { MAX_ID, MAX_SCENARIO_ID, FIRST_ORDINAL } = __vx_0;

const ID_RE = new RegExp(`^[A-Za-z][A-Za-z0-9_.-]{0,${MAX_ID - 1}}$`);
const reserved = new Set(['constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
const types = new Set(['entity', 'edge', 'group', 'span', 'stage', 'cell', 'file', 'point']);

/** @param {unknown} s @returns {boolean} */
function isId(s) {
  return typeof s === 'string' && ID_RE.test(s) && !reserved.has(s);
}

/** @param {string} s @returns {string|null} */
function slug(s) {
  if (typeof s !== 'string') return null;
  const part = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!part) return null;
  const id = part.slice(0, MAX_ID).replace(/-$/, '');
  return isId(id) ? id : ('id-' + id).slice(0, MAX_ID).replace(/-$/, '');
}

/** @param {string} scenarioId @param {number} n @returns {string|null} */
function stepId(scenarioId, n) {
  if (!isId(scenarioId) || scenarioId.length > MAX_SCENARIO_ID ||
      !Number.isSafeInteger(n) || n < FIRST_ORDINAL) return null;
  const id = `${scenarioId}.${n}`;
  return isId(id) ? id : null;
}

/** @param {string} from @param {string} to @param {number} [n] @returns {string|null} */
function edgeKey(from, to, n = FIRST_ORDINAL) {
  if (!isId(from) || !isId(to) || !Number.isSafeInteger(n) || n < FIRST_ORDINAL) return null;
  return `${from}>${to}` + (n === FIRST_ORDINAL ? '' : '#' + n);
}

/** @param {string} key @returns {{id:string}|{from:string,to:string,n:number}|null} */
function parseEdgeKey(key) {
  if (isId(key)) return { id: key };
  if (typeof key !== 'string') return null;
  const match = /^([^>]+)>([^#]+)(?:#(\d+))?$/.exec(key);
  if (!match) return null;
  const [, from, to, suffix] = match;
  const n = Number(suffix ?? FIRST_ORDINAL);
  return edgeKey(from, to, n) === key ? { from, to, n } : null;
}

/** @param {{type:string,id:string}} sel @returns {string|null} */
function formatSel(sel) {
  if (!sel || !Object.hasOwn(sel, 'type') || !Object.hasOwn(sel, 'id')) return null;
  const { type, id } = sel;
  if (!types.has(type) || typeof id !== 'string') return null;
  if (type === 'edge' ? !parseEdgeKey(id) : !isId(id)) return null;
  return `${type}:${id}`;
}

/** @param {string} str @returns {{type:string,id:string}|null} */
function parseSel(str) {
  if (typeof str !== 'string') return null;
  const split = str.indexOf(':');
  const type = split < 0 ? 'entity' : str.slice(0, split);
  const sel = { type, id: str.slice(split + 1) };
  return formatSel(sel) ? sel : null;
}

return { ID_RE, isId, slug, stepId, edgeKey, parseEdgeKey, formatSel, parseSel };
})();

// engine/src/shared/refs.js
const __vx_7 = (function () {
const { FIRST_LINE, DEFAULT_SOURCE_LINES } = __vx_0;
const { isId } = __vx_6;

function range(lines) {
  if (typeof lines === 'number') lines = [lines, lines];
  if (!Array.isArray(lines) || lines.length !== 2 ||
      !Object.hasOwn(lines, 0) || !Object.hasOwn(lines, 1)) return null;
  const [start, end] = lines;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
    start >= FIRST_LINE && end >= start ? [start, end] : null;
}

/** @param {unknown} ref @returns {{src:string,lines:[number,number]|null}|null} */
function parseRef(ref) {
  let src, lines;
  if (typeof ref === 'string') {
    const match = /^([^:]+)(?::(\d+)(?:-(\d+))?)?$/.exec(ref);
    if (!match) return null;
    src = match[1];
    if (match[2]) lines = [Number(match[2]), Number(match[3] ?? match[2])];
  } else {
    if (!ref || Array.isArray(ref) || !Object.hasOwn(ref, 'src') ||
        Object.keys(ref).some(k => k !== 'src' && k !== 'lines')) return null;
    src = ref.src;
    if (Object.hasOwn(ref, 'lines')) lines = ref.lines;
  }
  if (!isId(src)) return null;
  if (lines === undefined) return { src, lines: null };
  const pair = range(lines);
  return pair ? { src, lines: pair } : null;
}

/** Inclusive requested range, before context or clipping.
 * @param {unknown} ref @param {object} source @returns {[number,number]|null}
 */
function refLines(ref, source) {
  const parsed = parseRef(ref);
  if (!parsed || !source || Object.hasOwn(source, 'cite')) return null;
  if (parsed.lines) return parsed.lines;
  if (Object.hasOwn(source, 'lines')) return range(source.lines);
  if (Object.hasOwn(source, 'code')) {
    if (typeof source.code !== 'string') return null;
    return [FIRST_LINE, source.code.replace(/\n$/, '').split('\n').length];
  }
  return Object.hasOwn(source, 'path') ? [FIRST_LINE, DEFAULT_SOURCE_LINES] : null;
}

return { parseRef, refLines };
})();

// engine/src/shared/text.js
const __vx_8 = (function () {
const { MAX_LINK, MAX_QUERY_FRAGMENT, MAX_SCENARIO_ID, MAX_VIEW_ID } = __vx_0;
const { isId } = __vx_6;
const { parseRef } = __vx_7;

function own(value, key) {
  return value != null && Object.hasOwn(value, key) ? value[key] : undefined;
}

/** @param {string} str @returns {'rtl'|'ltr'} */
function dirOf(str) {
  return typeof str === 'string' && /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/.test(str)
    ? 'rtl' : 'ltr';
}

/** @param {string|{ar?:string,en?:string}} text @param {'ar'|'en'} lang
 * @returns {{s:string,lang:string,dir:string,fallback:boolean}}
 */
function pickText(text, lang) {
  if (lang !== 'en') lang = 'ar';
  if (typeof text === 'string') return { s: text, lang, dir: dirOf(text), fallback: false };
  let s = own(text, lang);
  const fallback = typeof s !== 'string' || !s;
  if (fallback) {
    lang = lang === 'ar' ? 'en' : 'ar';
    s = own(text, lang);
  }
  return { s: typeof s === 'string' ? s : '', lang, dir: lang === 'ar' ? 'rtl' : 'ltr', fallback };
}

/** @param {object} doc @returns {string[]} */
function langsOf(doc) {
  const meta = own(doc, 'meta');
  const explicit = own(meta, 'langs');
  if (Array.isArray(explicit)) return explicit.filter(lang => lang === 'ar' || lang === 'en');
  const first = own(meta, 'lang') === 'en' ? 'en' : 'ar';
  const other = first === 'ar' ? 'en' : 'ar';
  const pending = [doc];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    const keys = Object.keys(item);
    if (typeof own(item, other) === 'string' && keys.every(k => k === 'ar' || k === 'en')) {
      return [first, other];
    }
    for (const key of keys) pending.push(item[key]);
  }
  return [first];
}

function internal(kind, target) {
  if (kind === 'src') return parseRef(target) && { kind, ref: target };
  if (kind === 'scenario' || kind === 'step') {
    const parts = target.split('/');
    if (parts.length !== (kind === 'step' ? 3 : 2) || !parts.every(isId)) return null;
    const [flow, scenario, step] = parts;
    if (scenario.length > MAX_SCENARIO_ID || step === 'first' || step === 'none') return null;
    return step ? { kind, flow, scenario, step } : { kind, flow, scenario };
  }
  if (!isId(target) || (kind === 'view' && target.length > MAX_VIEW_ID)) return null;
  return { kind, id: target };
}

/** Syntax only. The caller resolves internal targets against its own ids.
 * @param {string} href @returns {{kind:string,id?:string,ref?:string,flow?:string,scenario?:string,step?:string,href?:string}}
 */
function classifyLink(href) {
  const invalid = { kind: 'invalid' };
  if (typeof href !== 'string') return invalid;
  const match = /^#(view|entity|src|scenario|step|term):([A-Za-z0-9_./:-]+)$/.exec(href);
  if (match) return internal(match[1], match[2]) ?? invalid;
  if (href.length > MAX_LINK || !/^https:\/\//i.test(href) || /[\s\\\x00-\x1f]/.test(href)) return invalid;
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/\.+$/, '');
    if (url.protocol !== 'https:' || url.username || url.password ||
        !host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) ||
        /\.(?:local|internal|lan|corp|ts\.net)$/.test(host) ||
        url.search.length + url.hash.length > MAX_QUERY_FRAGMENT) return invalid;
    return { kind: 'external', href };
  } catch {
    return invalid;
  }
}

// Only inline children can appear inside emphasis and link labels. A code
// span consumes its entire contents before looking for more delimiters.
function inline(line) {
  const tokens = [];
  const markup = /`([^`]+)`|\*\*((?:`[^`]*`|[^`*]|\*(?!\*))+)\*\*|\*((?:`[^`]*`|[^`*])+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let start = 0;
  for (const match of line.matchAll(markup)) {
    if (match.index > start) tokens.push({ type: 'text', text: line.slice(start, match.index) });
    const [, code, bold, italic, label, href] = match;
    if (code) tokens.push({ type: 'code', text: code });
    else if (href) tokens.push({ type: 'link', href, children: inline(label) });
    else tokens.push({ type: bold ? 'bold' : 'italic', children: inline(bold ?? italic) });
    start = match.index + match[0].length;
  }
  if (start < line.length) tokens.push({ type: 'text', text: line.slice(start) });
  return tokens;
}

/** @param {string} str
 * @returns {Array<{type:string,children?:object[],ordered?:boolean,items?:object[][]}>}
 */
function parseRich(str) {
  const blocks = [];
  if (typeof str !== 'string') return blocks;
  let block;
  for (const line of str.split(/\r?\n/)) {
    const list = /^(-|\d+\.) (.*)$/.exec(line);
    if (!line) {
      block = null;
    } else if (list) {
      const ordered = list[1] !== '-';
      if (block?.type !== 'list' || block.ordered !== ordered) {
        block = { type: 'list', ordered, items: [] };
        blocks.push(block);
      }
      block.items.push(inline(list[2]));
    } else {
      if (block?.type !== 'paragraph') {
        block = { type: 'paragraph', children: [] };
        blocks.push(block);
      } else block.children.push({ type: 'break' });
      for (const token of inline(line)) block.children.push(token);
    }
  }
  return blocks;
}

return { dirOf, pickText, langsOf, classifyLink, parseRich };
})();

// engine/src/sandbox/tree.js
const __vx_9 = (function () {
const { checkTree } = __vx_1;
const { pickText } = __vx_8;

function element(ns, tag, attrs, ...children) {
  return {
    ns, tag, attrs: attrs ?? Object.create(null),
    children: children.filter(child => child !== null)
      .map(child => typeof child === 'number' ? String(child) : child)
  };
}

/** @param {string} tag @param {object|null} [attrs] @param {...unknown} children */
function h(tag, attrs, ...children) {
  return element('html', tag, attrs, ...children);
}

/** @param {string} tag @param {object|null} [attrs] @param {...unknown} children */
function svg(tag, attrs, ...children) {
  return element('svg', tag, attrs, ...children);
}

/** @param {object} view @param {object} env @param {(id:string) => void} select */
function createView(view, env, select) {
  let state = view.init ? view.init(env.data, env.inputs) : null;
  const handlers = new Map(Object.entries(view.on ?? {}));
  for (const fn of handlers.values()) {
    if (typeof fn !== 'function') throw new Error('Invalid view handler.');
  }

  function render(next = env, event) {
    env = next;
    const { data, inputs, lang, dark, width, height } = env;
    const api = { h, svg, data, inputs, lang, dark, width, height, select, t: text => pickText(text, lang).s };
    if (event) {
      const handle = handlers.get(event.name);
      if (!handle) throw new Error('Unknown view handler.');
      const result = handle(state, event, api);
      if (result !== undefined) state = result;
    }
    const tree = view.render(state, api);
    const check = checkTree(tree, handlers);
    if (!check.ok) throw new Error(check.error);
    return tree;
  }

  return { render, event: event => render(env, event) };
}

return { h, svg, createView };
})();

// engine/src/sandbox/main.js
const __vx_10 = (function () {
const { MAX_STRUCTURES, MAX_TEXT } = __vx_0;
const { messages: msg } = __vx_1;
const { harden } = __vx_2;
const { runTracer } = __vx_3;
const { createModel } = __vx_5;
const { createView } = __vx_9;
const { diamond, measureText } = __vx_4;

function start() {
  const { send, listen, defer } = harden();
  const files = new Map();
  const sessions = new Map();
  let loading = true;

  function define(id, load) {
    if (!loading || files.has(id)) throw new Error('Unexpected file registration.');
    let calls = 0;
    let entry;
    function register(surface, code) {
      calls++;
      if (surface === 'tracer' && (!Array.isArray(code.structures) ||
          !code.structures.length || code.structures.length > MAX_STRUCTURES || typeof code.run !== 'function')) return;
      if (surface === 'model' && !['init', 'step', 'draw'].every(k => typeof code[k] === 'function')) return;
      if (surface === 'view' && typeof code.render !== 'function') return;
      entry = { surface, code };
    }
    try {
      load(Object.freeze({
        tracer: code => register('tracer', code),
        simulation: code => register('model', code),
        view: code => register('view', code),
        kit: Object.freeze({ diamond, measureText })
      }));
    } catch {
      entry = null;
    }
    files.set(id, calls === 1 && entry ? entry : { surface: null });
  }

  function receive({ data: request }) {
    const { t, s, n } = request;
    const file = request.file ?? sessions.get(s)?.file;
    try {
      const entry = files.get(file);
      let session = sessions.get(s)?.instance;
      switch (t) {
        case msg.close:
          sessions.delete(s);
          break;
        case msg.trace: {
          const { frames, overflow } = runTracer(entry.code, request.inputs);
          send({ t: msg.frames, s, n, frames, overflow });
          break;
        }
        case msg.init:
        case msg.tick: {
          if (t === msg.init) {
            session = createModel(entry.code, request.params, request.view);
            sessions.set(s, { file, instance: session });
          }
          const { time, readouts, list } = t === msg.init ? session.frame() : session.tick(request.steps, request.dt);
          send({ t: msg.frame, s, n, time, readouts, list });
          break;
        }
        case msg.pointer:
          session.pointer({ type: request.type, x: request.x, y: request.y });
          break;
        case msg.params:
          session.params(request.params);
          break;
        case msg.env:
          session.env(request.view);
          break;
        case msg.render:
        case msg.event: {
          if (!session) {
            session = createView(entry.code, request.env, id => send({ t: msg.select, s, id }));
            sessions.set(s, { file, instance: session });
          }
          const tree = t === msg.event ? session.event(request.event) : session.render(request.env);
          send({ t: msg.tree, s, n, tree });
          break;
        }
      }
    } catch (error) {
      const message = typeof error?.message === 'string' ? error.message.slice(0, MAX_TEXT) : 'Author code failed.';
      send({ t: msg.error, s, n, file, message });
    }
  }

  Object.defineProperty(globalThis, '__vx', { value: Object.freeze({ define }) });
  listen('message', receive);
  // All appended definitions run in the same classic script, before this microtask.
  defer(() => {
    loading = false;
    send({ t: msg.ready, files: Array.from(files, ([id, entry]) => ({ id, surface: entry.surface })) });
  });
}

start();

return {};
})();
})();
