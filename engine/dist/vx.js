(function () {
'use strict';

// engine/src/version.js
const __vx0 = (function () {
const VERSION = '0.1.0';

return { VERSION };
})();

// engine/src/shared/caps.js
const __vx1 = (function () {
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

// engine/src/shared/ids.js
const __vx2 = (function () {
const { MAX_ID, MAX_SCENARIO_ID, FIRST_ORDINAL } = __vx1;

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

// engine/src/shared/protocol.js
const __vx3 = (function () {
const caps = __vx1;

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

// engine/src/shared/inputs.js
const __vx4 = (function () {
const { MIN_ITEMS, MAX_ITEMS, DEFAULT_ITEMS, MIN_INPUT_LENGTH, MAX_INPUT_LENGTH, DEFAULT_TEXT_LENGTH, DEFAULT_ITEM_LENGTH, MIN_OPTIONS, MAX_OPTIONS, MIN_STEP_EXCLUSIVE } = __vx1;

function own(obj, key, fallback) {
  return obj != null && Object.hasOwn(obj, key) ? obj[key] : fallback;
}

function decimal(raw) {
  if (typeof raw !== 'string') return raw;
  const s = raw.trim();
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) ? Number(s) : null;
}

function validNumber(input, value) {
  const min = own(input, 'min', -Infinity);
  const max = own(input, 'max', Infinity);
  return Number.isFinite(value) && typeof min === 'number' && typeof max === 'number' &&
    value >= min && value <= max;
}

function validString(input, value, fallback) {
  const max = own(input, 'maxLength', fallback);
  return typeof value === 'string' && Number.isInteger(max) &&
    max >= MIN_INPUT_LENGTH && max <= MAX_INPUT_LENGTH && value.length <= max;
}

function list(input, raw) {
  const type = own(input, 'itemType', 'number');
  const max = own(input, 'maxItems', DEFAULT_ITEMS);
  if (!Number.isInteger(max) || max < MIN_ITEMS || max > MAX_ITEMS) return null;
  if (typeof raw === 'string') {
    raw = raw.trim() ? raw.split(',').map(s => s.trim()) : [];
    if (type === 'number') raw = raw.map(decimal);
  }
  if (!Array.isArray(raw) || raw.length > max) return null;
  if (type === 'number' && raw.every(v => validNumber(input, v))) return raw;
  if (type === 'string' && raw.every(v => validString(input, v, DEFAULT_ITEM_LENGTH))) return raw;
  return null;
}

/** Coerce a control's draft. The caller checks validate with all inputs in scope.
 * @param {object} input @param {unknown} raw
 * @returns {{ok:boolean,value:unknown,error:string|null}}
 */
function coerceInput(input, raw) {
  const type = own(input, 'type');
  let value = raw;
  let ok = false;
  switch (type) {
    case 'range':
    case 'number': {
      const step = own(input, 'step');
      value = decimal(raw);
      ok = validNumber(input, value) &&
        (step === undefined || (Number.isFinite(step) && step > MIN_STEP_EXCLUSIVE)) &&
        (type !== 'range' || (Number.isFinite(own(input, 'min')) && Number.isFinite(own(input, 'max'))));
      break;
    }
    case 'text':
      ok = validString(input, value, DEFAULT_TEXT_LENGTH);
      break;
    case 'toggle':
      ok = typeof value === 'boolean';
      break;
    case 'select': {
      const options = own(input, 'options');
      ok = (typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) &&
        Array.isArray(options) && options.length >= MIN_OPTIONS && options.length <= MAX_OPTIONS &&
        options.some(option => own(option, 'value') === value);
      break;
    }
    case 'list':
      value = list(input, raw);
      ok = value !== null;
      break;
  }
  return ok ? { ok, value, error: null } : { ok, value: null, error: 'input.invalid' };
}

/** @param {object[]} inputs @returns {Record<string,unknown>} */
function defaultsOf(inputs) {
  const values = Object.create(null);
  if (Array.isArray(inputs)) {
    for (const input of inputs) {
      const id = own(input, 'id');
      if (typeof id === 'string' && Object.hasOwn(input, 'value')) values[id] = input.value;
    }
  }
  return values;
}

/** @param {object} base @param {object} values @returns {Record<string,unknown>} */
function overlay(base, values) {
  const result = Object.create(null);
  for (const source of [base, values]) {
    if (source && typeof source === 'object') {
      for (const key of Object.keys(source)) result[key] = source[key];
    }
  }
  return result;
}

return { coerceInput, defaultsOf, overlay };
})();

// engine/src/tracers/strings.js
const __vx5 = (function () {
const strings = { ar: Object.create(null), en: Object.create(null) };

function wording(key, ar, en) {
  strings.ar[key] = ar;
  strings.en[key] = en;
}

wording('input.array', 'المصفوفة', 'Array');
wording('input.target', 'القيمة المطلوبة', 'Target');
wording('input.pivot', 'اختيار Pivot', 'Pivot');
wording('input.start', 'عقدة البداية', 'Start node');
wording('input.order', 'ترتيب الزيارة', 'Traversal order');
wording('input.ops', 'العمليات', 'Operations');
wording('input.n', 'قيمة n', 'n');
wording('input.method', 'طريقة الحساب', 'Method');
wording('counter.comparisons', 'المقارنات', 'Comparisons');
wording('counter.swaps', 'التبديلات', 'Swaps');
wording('counter.writes', 'عمليات الكتابة', 'Writes');
wording('counter.visits', 'الزيارات', 'Visits');
wording('counter.edgeChecks', 'مرات فحص الروابط', 'Edge checks');
wording('counter.pushes', 'الإضافات', 'Pushes');
wording('counter.pops', 'عمليات السحب', 'Pops');
wording('counter.calls', 'الاستدعاءات', 'Calls');
wording('counter.additions', 'عمليات الجمع', 'Additions');

wording('linear-search.loop', 'نقرأ القيمة عند الفهرس {i}.', 'Read the value at index {i}.');
wording('linear-search.found', 'وجدنا {target} عند الفهرس {i}.', 'Found {target} at index {i}.');
wording('binary-search.init', 'نبدأ بالبحث في المصفوفة كاملة.', 'Start with the entire array.');
wording('binary-search.loop', 'نبحث من الفهرس {lo} إلى {hi}.', 'Search from index {lo} through {hi}.');
wording('binary-search.mid', 'فهرس المنتصف هو {mid}.', 'The middle index is {mid}.');
wording('binary-search.go-left', 'القيمة أكبر من المطلوب، فنستبعد النصف الأيمن مع المنتصف.', 'The value is too large. Discard the midpoint and everything to its right.');
wording('binary-search.go-right', 'القيمة أصغر من المطلوب، فنستبعد النصف الأيسر مع المنتصف.', 'The value is too small. Discard the midpoint and everything to its left.');
wording('binary-search.found', 'وجدنا {target} عند الفهرس {mid}.', 'Found {target} at index {mid}.');
for (const id of ['linear-search', 'binary-search']) {
  wording(id + '.compare', 'نقارن {value} بالقيمة المطلوبة {target}.', 'Compare {value} with the target {target}.');
  wording(id + '.not-found', 'انتهى البحث ولم نجد {target}.', 'The search ended without finding {target}.');
}

wording('bubble-sort.outer', 'ننقل أكبر قيمة متبقية إلى الفهرس {end}.', 'Move the largest remaining value to index {end}.');
wording('bubble-sort.inner', 'نقرأ العنصرين المتجاورين عند {i} و{j}.', 'Read the adjacent items at {i} and {j}.');
wording('bubble-sort.compare', 'هل {left} أكبر من {right}؟', 'Is {left} greater than {right}?');
wording('bubble-sort.swap', 'نبدّل موضعي {left} و{right}.', 'Swap {left} and {right}.');
wording('insertion-sort.outer', 'نوسّع الجزء المرتّب ليشمل الفهرس {i}.', 'Extend the sorted prefix through index {i}.');
wording('insertion-sort.pick', 'نحتفظ بالقيمة {key} لإدراجها.', 'Hold {key} for insertion.');
wording('insertion-sort.compare', 'هل نحتاج إلى إزاحة {value} لإدراج {key}؟', 'Does {value} need to move to make room for {key}?');
wording('insertion-sort.shift', 'نزيح {value} خانة إلى اليمين.', 'Shift {value} one place to the right.');
wording('insertion-sort.insert', 'نكتب {key} عند الفهرس {j}.', 'Write {key} at index {j}.');
wording('merge-sort.split', 'نفحص الجزء من {lo} إلى {hi} ونحدّد منتصفه عند {mid}.', 'Examine indices {lo} through {hi}, with midpoint {mid}.');
wording('merge-sort.merge', 'ننسخ النصفين المرتّبين إلى المصفوفة المساعدة.', 'Copy both sorted halves to the auxiliary array.');
wording('merge-sort.compare', 'نقارن {left} و{right} لاختيار القيمة التالية.', 'Compare {left} and {right} to choose the next value.');
wording('merge-sort.write', 'نكتب {value} عند الفهرس {k}.', 'Write {value} at index {k}.');
wording('quick-sort.partition', 'نفحص الجزء من الفهرس {lo} إلى {hi}.', 'Examine the partition from index {lo} through {hi}.');
wording('quick-sort.pivot', 'نضع Pivot بقيمة {pivot} في نهاية الجزء.', 'Put pivot {pivot} at the end of the partition.');
wording('quick-sort.compare', 'هل {value} أصغر من Pivot بقيمة {pivot}؟', 'Is {value} smaller than pivot {pivot}?');
wording('quick-sort.swap', 'ننقل {value} إلى الجزء الأصغر بتبديل الفهرسين {i} و{j}.', 'Swap indices {i} and {j} to move {value} into the smaller partition.');
wording('quick-sort.place-pivot', 'استقرّ Pivot بقيمة {pivot} عند الفهرس {i}.', 'Pivot {pivot} is in its final position at index {i}.');
for (const id of ['merge-sort', 'quick-sort']) {
  wording(id + '.recurse-left', 'نرتّب الجزء الأيسر أولًا.', 'Sort the left part first.');
  wording(id + '.recurse-right', 'نرتّب الجزء الأيمن.', 'Sort the right part.');
}
for (const id of ['bubble-sort', 'insertion-sort', 'merge-sort', 'quick-sort']) {
  wording(id + '.done', 'اكتمل ترتيب المصفوفة تصاعديًا.', 'The array is sorted in ascending order.');
}

for (const id of ['bfs', 'dfs']) {
  wording(id + '.init', 'نبدأ من العقدة {start}.', 'Start at node {start}.');
  wording(id + '.visit', 'نضيف {node} إلى ترتيب الزيارة.', 'Append {node} to the visit order.');
  wording(id + '.neighbor', 'نفحص الرابط من {node} إلى {next}.', 'Check the edge from {node} to {next}.');
  wording(id + '.done', 'زرنا كل العقد التي يمكن الوصول إليها من {start} وعددها {visits}.', 'Visited all {visits} nodes reachable from {start}.');
}
wording('bfs.loop', 'العقدة {node} في مقدمة Queue.', 'Node {node} is at the front of the queue.');
wording('bfs.dequeue', 'نسحب {node} من مقدمة Queue.', 'Dequeue {node} from the front.');
wording('bfs.enqueue', 'نضيف {next} إلى نهاية Queue ونسجّل المسافة.', 'Enqueue {next} and record its distance.');
wording('dfs.loop', 'العقدة {node} أعلى Stack.', 'Node {node} is on top of the stack.');
wording('dfs.pop', 'انتهى فحص جيران {node}، فنزيلها من Stack.', 'All neighbors of {node} have been checked. Pop it from the stack.');
wording('dfs.push', 'نضع {next} أعلى Stack لزيارتها الآن.', 'Push {next} onto the stack to visit it next.');
wording('tree-traversal.visit', 'نضيف قيمة العقدة {node} إلى الناتج.', 'Append the value of node {node} to the output.');
wording('tree-traversal.go-left', 'ننتقل من {node} إلى الفرع الأيسر {child}.', 'Descend from {node} to the left child {child}.');
wording('tree-traversal.go-right', 'ننتقل من {node} إلى الفرع الأيمن {child}.', 'Descend from {node} to the right child {child}.');
wording('tree-traversal.return', 'اكتملت زيارة الفرع الذي يبدأ عند {node}.', 'Return from the subtree rooted at {node}.');
wording('tree-traversal.enqueue', 'نضيف {node} إلى نهاية Queue.', 'Enqueue {node} at the back.');
wording('tree-traversal.dequeue', 'نسحب {node} من مقدمة Queue.', 'Dequeue {node} from the front.');
wording('tree-traversal.done', 'اكتملت زيارة الشجرة بترتيب {order}.', 'Finished the {order} traversal.');

wording('stack-queue.push', 'نضيف {value} أعلى Stack.', 'Push {value} onto the stack.');
wording('stack-queue.pop', 'نسحب {value} من أعلى Stack.', 'Pop {value} from the stack.');
wording('stack-queue.enqueue', 'نضيف {value} إلى نهاية Queue.', 'Enqueue {value} at the back.');
wording('stack-queue.dequeue', 'نسحب {value} من مقدمة Queue.', 'Dequeue {value} from the front.');
wording('stack-queue.underflow', 'تعذّر تنفيذ {op} لأن البنية فارغة.', 'Cannot perform {op} on an empty structure.');
wording('stack-queue.done', 'انتهينا من معالجة {operations} من العمليات.', 'Processed all {operations} operations.');
wording('fibonacci.base', 'عند {k} نستخدم القيمة الأساسية {value}.', 'Use the base value {value} at index {k}.');
wording('fibonacci.recurse', 'لحساب الحد {k} نحتاج إلى الحدّين السابقين.', 'Find the two preceding terms to compute term {k}.');
wording('fibonacci.memo-hit', 'نستخدم القيمة المحفوظة {value} للحد {k}.', 'Reuse the cached value {value} for term {k}.');
wording('fibonacci.memo-store', 'نحفظ {value} للحد {k} لاستخدامها لاحقًا.', 'Cache {value} for term {k}.');
wording('fibonacci.add', 'نجمع {previous} و{beforePrevious} فنحصل على {value}.', 'Add {previous} and {beforePrevious} to get {value}.');
wording('fibonacci.return', 'نعيد القيمة {value} للحد {k}.', 'Return {value} for term {k}.');
wording('fibonacci.done', 'قيمة الحد {n} هي {value}.', 'Term {n} is {value}.');

/** @param {{key:string,params?:object}} wording @returns {{ar:string,en:string}} */
function caption({ key, params = {} }) {
  const fill = template => template.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));
  return { ar: fill(strings.ar[key]), en: fill(strings.en[key]) };
}

return { strings, caption };
})();

// engine/src/tracers/frames.js
const __vx6 = (function () {
const { MAX_EXPR, MAX_FRAMES, MAX_LABEL, MAX_STRUCTURES, MAX_TEXT, MAX_WATCH } = __vx1;
const { isId } = __vx2;
const { coerceInput, defaultsOf, overlay } = __vx4;
const { checkFrames, plain } = __vx3;
const { caption } = __vx5;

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
function createFrameValidator(structures, lastLine = Infinity) {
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
function numberInput(id, value, min = -999, max = 999) {
  return { id, label: caption({ key: 'input.' + id }), type: 'number', value, min, max, step: 1 };
}

/** @param {number[]} value @param {boolean} [search] */
function numbers(value, search = false) {
  return {
    id: 'array', label: caption({ key: 'input.array' }), type: 'list', itemType: 'number',
    min: -999, max: 999, minItems: search ? 1 : 2, maxItems: search ? 24 : 16, value
  };
}

/** @param {string} id @param {string[]} choices */
function select(id, choices) {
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
function cells(values, ptr = {}, hl = {}, sorted = [], range = [0, values.length - 1]) {
  const state = { values, ptr, hl, sorted };
  if (values.length) state.range = range;
  return state;
}

/** @param {number} start @param {number} end Inclusive. */
function indices(start, end) {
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
function defineTracer(spec, execute) {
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

return { createFrameValidator, numberInput, numbers, select, cells, indices, defineTracer };
})();

// engine/src/tracers/bfs.js
const __vx7 = (function () {
const { isId } = __vx2;
const { plain } = __vx3;
const { cells, defineTracer, select } = __vx6;

const graph = {
  nodes: ['A', 'B', 'C', 'D', 'E', 'F'],
  edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['D', 'E'], ['E', 'F']]
};

function validGraph(g) {
  if (!plain(g) || Object.keys(g).some(k => !['nodes', 'edges', 'directed'].includes(k)) ||
      (Object.hasOwn(g, 'directed') && typeof g.directed !== 'boolean') ||
      !Array.isArray(g.nodes) || !g.nodes.length || g.nodes.length > 16 ||
      !Array.isArray(g.edges) || g.edges.length > 40) return false;
  const ids = new Set(g.nodes);
  if (ids.size !== g.nodes.length || !Array.from(ids).every(isId)) return false;
  for (const edge of g.edges) {
    if (!Array.isArray(edge) || edge.length !== 2 || !ids.has(edge[0]) || !ids.has(edge[1])) return false;
  }
  return true;
}

/** Shared adjacency, edge accounting and stage snapshots for the two traversals.
 * @param {string} id @param {object} lines @param {Function} walk
 */
function graphTracer(id, lines, walk) {
  const container = id === 'bfs' ? 'queue' : 'stack';
  return defineTracer({
    id, lines,
    inputs: [{ id: 'graph', type: 'graph', value: graph }, select('start', graph.nodes)],
    checks: { graph: validGraph },
    hint: id + ' | graph: 1–16 distinct node ids, up to 40 edges, optional directed boolean, ' +
      JSON.stringify(graph) + ' | start: node id, first by default',
    structures: { graph: 'graph', [container]: container, order: 'array' },
    counters: ['visits', 'edgeChecks']
  }, ({ graph, start }, emit, count) => {
    const nodes = graph.nodes.map(id => ({ id }));
    const neighbors = new Map(graph.nodes.map(id => [id, []]));
    const directed = graph.directed ?? false;
    const edges = graph.edges.map(([from, to]) => {
      neighbors.get(from).push(to);
      if (!directed && from !== to) neighbors.get(to).push(from);
      return { from, to, directed };
    });
    const order = [];
    const frontier = [start];
    const labels = Object.create(null);
    function step(anchor, event, node, next) {
      if (event === 'visit') {
        order.push(node);
        count.visits++;
      }
      const hl = Object.create(null);
      const ehl = Object.create(null);
      const vars = { start, node };
      for (const id of frontier) hl[id] = 'frontier';
      for (const id of order) hl[id] = 'visited';
      hl[node] = 'active';
      if (next !== undefined) {
        vars.next = next;
        ehl[node + '>' + next] = event === 'push' ? 'frontier' : 'read';
        if (anchor === 'neighbor') count.edgeChecks++;
      }
      const active = frontier.indexOf(next ?? node);
      emit(anchor, event, vars, {
        graph: { nodes, edges, hl, ehl, labels },
        [container]: { items: frontier, hl: active < 0 ? {} : { [active]: 'active' } },
        order: cells(order, {}, event === 'visit' ? { [order.length - 1]: 'write' } : {})
      });
    }
    walk(frontier, neighbors, step, labels);
    const hl = Object.create(null);
    for (const id of order) hl[id] = 'visited';
    emit('done', 'done', { start, visits: order.length }, {
      graph: { nodes, edges, hl, ehl: {}, labels },
      [container]: { items: frontier, hl: {} }, order: cells(order)
    });
    return order;
  });
}

const tracer = graphTracer('bfs', {
  init: 'queue = [start], distance[start] = 0',
  loop: 'while queue is not empty',
  dequeue: '  node = dequeue()',
  visit: '  visit(node)',
  neighbor: '  for each next in neighbors[node]',
  enqueue: '    if unseen then distance[next] = distance[node] + 1, enqueue(next)',
  done: 'return order'
}, (queue, neighbors, step, labels) => {
  labels[queue[0]] = '0';
  step('init', 'push', queue[0]);
  while (queue.length) {
    step('loop', 'info', queue[0]);
    const node = queue.shift();
    step('dequeue', 'pop', node);
    step('visit', 'visit', node);
    for (const next of neighbors.get(node)) {
      step('neighbor', 'read', node, next);
      if (Object.hasOwn(labels, next)) continue;
      labels[next] = String(Number(labels[node]) + 1);
      queue.push(next);
      step('enqueue', 'push', node, next);
    }
  }
});

return { graphTracer, tracer };
})();

// engine/src/tracers/binary-search.js
const __vx8 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx6;

const tracer = defineTracer({
  id: 'binary-search',
  inputs: [numbers([2, 5, 8, 12, 16, 23, 38, 56], true), numberInput('target', 23)],
  checks: { array: a => a.every((v, i) => !i || a[i - 1] <= v) },
  hint: 'binary-search | array: 1–24 ascending integers [-999,999], [2,5,8,12,16,23,38,56] | target: integer [-999,999], 23',
  structures: { array: 'array' },
  counters: ['comparisons'],
  lines: {
    init: 'lo = 0, hi = length(array) - 1',
    loop: 'while lo <= hi',
    mid: '  mid = floor((lo + hi) / 2)',
    compare: '  compare array[mid] with target',
    'go-left': '  if greater then hi = mid - 1',
    'go-right': '  if smaller then lo = mid + 1',
    found: '  if equal then return mid',
    'not-found': 'return -1'
  }
}, ({ array, target }, emit, count) => {
  let lo = 0;
  let hi = array.length - 1;
  function step(anchor, event = 'info', mid) {
    const vars = { lo, hi, target };
    const ptr = lo <= hi ? { lo, hi } : {};
    const hl = {};
    if (mid !== undefined) {
      vars.mid = mid;
      vars.value = array[mid];
      ptr.mid = mid;
      hl[mid] = event;
    }
    if (lo > hi) array.forEach((_, i) => { hl[i] = 'dim'; });
    emit(anchor, event, vars, { array: cells(array, ptr, hl, [], lo <= hi ? [lo, hi] : undefined) });
  }

  step('init');
  while (lo <= hi) {
    step('loop');
    const mid = Math.floor((lo + hi) / 2);
    step('mid', 'read', mid);
    count.comparisons++;
    step('compare', 'compare', mid);
    if (array[mid] === target) {
      step('found', 'found', mid);
      return mid;
    }
    if (array[mid] > target) {
      hi = mid - 1;
      step('go-left');
    } else {
      lo = mid + 1;
      step('go-right');
    }
  }
  step('not-found', 'not-found');
  return -1;
});

return { tracer };
})();

// engine/src/tracers/bubble-sort.js
const __vx9 = (function () {
const { cells, defineTracer, indices, numbers } = __vx6;

const tracer = defineTracer({
  id: 'bubble-sort',
  inputs: [numbers([5, 2, 9, 1, 6])],
  hint: 'bubble-sort | array: 2–16 integers [-999,999], [5,2,9,1,6]',
  structures: { array: 'bars' },
  counters: ['comparisons', 'swaps'],
  lines: {
    outer: 'for end = length(array) - 1 downto 1',
    inner: '  for i = 0 to end - 1',
    compare: '    if array[i] > array[i + 1]',
    swap: '      swap array[i], array[i + 1]',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  const last = array.length - 1;
  for (let end = last; end > 0; end--) {
    const sorted = indices(end + 1, last);
    emit('outer', 'info', { end }, { array: cells(array, { end }, {}, sorted) });
    for (let i = 0; i < end; i++) {
      const j = i + 1;
      const vars = { end, i, j, left: array[i], right: array[j] };
      function step(anchor, event) {
        emit(anchor, event, vars, { array: cells(array, { i, j }, { [i]: event, [j]: event }, sorted) });
      }
      step('inner', 'read');
      count.comparisons++;
      step('compare', 'compare');
      if (array[i] > array[j]) {
        [array[i], array[j]] = [array[j], array[i]];
        count.swaps++;
        step('swap', 'swap');
      }
    }
  }
  emit('done', 'done', {}, { array: cells(array, {}, {}, indices(0, last)) });
  return array;
});

return { tracer };
})();

// engine/src/tracers/dfs.js
const __vx10 = (function () {
const { graphTracer } = __vx7;

const tracer = graphTracer('dfs', {
  init: 'stack = [start]',
  loop: 'while stack is not empty, node = top(stack)',
  visit: '  on first arrival visit(node)',
  pop: '  if all neighbors checked then pop() and continue',
  neighbor: '  next = next unchecked neighbor of node',
  push: '  if next is unvisited then push(next)',
  done: 'return order'
}, (stack, neighbors, step) => {
  const cursor = new Map();
  step('init', 'push', stack[0]);
  while (stack.length) {
    const node = stack.at(-1);
    step('loop', 'info', node);
    if (!cursor.has(node)) {
      cursor.set(node, 0);
      step('visit', 'visit', node);
    }
    const i = cursor.get(node);
    if (i === neighbors.get(node).length) {
      stack.pop();
      step('pop', 'pop', node);
      continue;
    }
    const next = neighbors.get(node)[i];
    cursor.set(node, i + 1);
    step('neighbor', 'read', node, next);
    if (!cursor.has(next)) {
      stack.push(next);
      step('push', 'push', node, next);
    }
  }
});

return { tracer };
})();

// engine/src/tracers/fibonacci.js
const __vx11 = (function () {
const { cells, defineTracer, numberInput, select } = __vx6;

const tracer = defineTracer({
  id: 'fibonacci',
  inputs: [numberInput('n', 6, 0, 12), select('method', ['recursive', 'memo', 'iterative'])],
  hint: 'fibonacci | n: integer 0–12, 6 | method: recursive (default), memo or iterative',
  structures: { calls: 'callstack', memo: 'map', values: 'array' },
  counters: ['calls', 'additions'],
  lines: {
    'memo-hit': 'if memo contains k then return memo[k]',
    base: 'if k < 2 then value = k',
    recurse: 'else if recursive or memo then find fib(k - 1) and fib(k - 2)',
    add: 'if k >= 2 then value = values[k - 1] + values[k - 2]',
    'memo-store': 'if memoizing then memo[k] = value',
    return: 'return value',
    done: 'return fib(n), or values[n] after iterating k = 0 to n'
  }
}, ({ n, method }, emit, count) => {
  const calls = [];
  const memo = new Map();
  const values = Array(n + 1).fill(null);
  function step(anchor, event, k, extra = {}) {
    const role = event === 'done' ? 'found' : event === 'call' ? 'active' : event === 'return' ? 'read' : event;
    emit(anchor, event, { n, method, k, ...extra }, {
      calls: { frames: calls },
      memo: { entries: Array.from(memo), hl: anchor.startsWith('memo-') ? { [k]: role } : {} },
      values: cells(values, { k }, { [k]: role })
    });
  }
  function base(k) {
    values[k] = k;
    step('base', 'write', k, { value: k });
  }
  function add(k, previous, beforePrevious) {
    values[k] = previous + beforePrevious;
    count.additions++;
    step('add', 'write', k, { previous, beforePrevious, value: values[k] });
  }
  function fib(k) {
    count.calls++;
    const frame = { fn: 'fib', vars: { k } };
    calls.push(frame);
    const key = String(k);
    if (memo.has(key)) {
      values[k] = memo.get(key);
      step('memo-hit', 'read', k, { value: values[k] });
    } else {
      if (k < 2) base(k);
      else {
        step('recurse', 'call', k);
        add(k, fib(k - 1), fib(k - 2));
      }
      if (method === 'memo') {
        memo.set(key, values[k]);
        step('memo-store', 'write', k, { value: values[k] });
      }
    }
    frame.ret = values[k];
    step('return', 'return', k, { value: frame.ret });
    calls.pop();
    return frame.ret;
  }
  if (method === 'iterative') {
    for (let k = 0; k <= n; k++) {
      if (k < 2) base(k);
      else add(k, values[k - 1], values[k - 2]);
    }
  } else fib(n);
  step('done', 'done', n, { value: values[n] });
  return values[n];
});

return { tracer };
})();

// engine/src/tracers/linear-search.js
const __vx12 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx6;

const tracer = defineTracer({
  id: 'linear-search',
  inputs: [numbers([7, 3, 9, 4, 12, 5], true), numberInput('target', 4)],
  hint: 'linear-search | array: 1–24 integers [-999,999], [7,3,9,4,12,5] | target: integer [-999,999], 4',
  structures: { array: 'array' },
  counters: ['comparisons'],
  lines: {
    loop: 'for i = 0 to length(array) - 1',
    compare: '  if array[i] == target',
    found: '    return i',
    'not-found': 'return -1'
  }
}, ({ array, target }, emit, count) => {
  for (let i = 0; i < array.length; i++) {
    const vars = { i, target, value: array[i] };
    function step(anchor, event, role) {
      emit(anchor, event, vars, { array: cells(array, { i }, { [i]: role }) });
    }
    step('loop', 'read', 'read');
    count.comparisons++;
    step('compare', 'compare', 'compare');
    if (array[i] === target) {
      step('found', 'found', 'found');
      return i;
    }
  }
  emit('not-found', 'not-found', { target }, { array: cells(array) });
  return -1;
});

return { tracer };
})();

// engine/src/tracers/insertion-sort.js
const __vx13 = (function () {
const { cells, defineTracer, indices, numbers } = __vx6;

const tracer = defineTracer({
  id: 'insertion-sort',
  inputs: [numbers([5, 2, 9, 1, 6])],
  hint: 'insertion-sort | array: 2–16 integers [-999,999], [5,2,9,1,6]',
  structures: { array: 'bars' },
  counters: ['comparisons', 'writes'],
  lines: {
    outer: 'for i = 1 to length(array) - 1',
    pick: '  key = array[i], j = i',
    compare: '  while j > 0 and array[j - 1] > key',
    shift: '    array[j] = array[j - 1], j = j - 1',
    insert: '  array[j] = key',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  for (let i = 1; i < array.length; i++) {
    const prefix = indices(0, i - 1);
    emit('outer', 'info', { i }, { array: cells(array, { i }, { [i]: 'active' }, prefix) });
    const key = array[i];
    let j = i;
    emit('pick', 'read', { i, key, j }, { array: cells(array, { i }, { [i]: 'read' }, prefix) });
    while (j > 0) {
      const value = array[j - 1];
      count.comparisons++;
      emit('compare', 'compare', { i, j, key, value }, {
        array: cells(array, { j }, { [j - 1]: 'compare', [j]: 'active' })
      });
      if (value <= key) break;
      array[j] = value;
      count.writes++;
      j--;
      emit('shift', 'write', { i, j, key, value }, {
        array: cells(array, { j }, { [j]: 'active', [j + 1]: 'write' })
      });
    }
    array[j] = key;
    count.writes++;
    emit('insert', 'write', { i, j, key }, {
      array: cells(array, { j }, { [j]: 'write' }, indices(0, i))
    });
  }
  emit('done', 'done', {}, { array: cells(array, {}, {}, indices(0, array.length - 1)) });
  return array;
});

return { tracer };
})();

// engine/src/tracers/merge-sort.js
const __vx14 = (function () {
const { cells, defineTracer, indices, numbers } = __vx6;

const tracer = defineTracer({
  id: 'merge-sort',
  inputs: [numbers([6, 3, 8, 1, 7, 2])],
  hint: 'merge-sort | array: 2–16 integers [-999,999], [6,3,8,1,7,2]',
  structures: { array: 'bars', aux: 'array', calls: 'callstack' },
  counters: ['comparisons', 'writes'],
  lines: {
    split: 'mergeSort(lo, hi): if lo >= hi return, else mid = floor((lo + hi) / 2)',
    'recurse-left': '  mergeSort(lo, mid)',
    'recurse-right': '  mergeSort(mid + 1, hi)',
    merge: '  copy array[lo..hi] into aux, i = lo, j = mid + 1',
    compare: '  for k = lo to hi choose the smaller remaining head (left on ties)',
    write: '    array[k] = aux[head], advance head',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  const calls = [];
  const aux = array.map(() => null);
  function sort(lo, hi) {
    const mid = Math.floor((lo + hi) / 2);
    const vars = { lo, mid, hi };
    calls.push({ fn: 'mergeSort', vars: { lo, hi } });
    function step(anchor, event, extra = {}, hl = {}, auxHl = {}) {
      emit(anchor, event, { ...vars, ...extra }, {
        array: cells(array, {}, hl, [], [lo, hi]),
        aux: cells(aux, {}, auxHl, [], [lo, hi]),
        calls: { frames: calls }
      });
    }
    step('split', 'call', {}, { [mid]: 'active' });
    if (lo < hi) {
      step('recurse-left', 'call', {}, { [lo]: 'active' });
      sort(lo, mid);
      step('recurse-right', 'call', {}, { [mid + 1]: 'active' });
      sort(mid + 1, hi);
      for (let k = lo; k <= hi; k++) aux[k] = array[k];
      let i = lo;
      let j = mid + 1;
      step('merge', 'read', { i, j }, {}, { [i]: 'read', [j]: 'read' });
      for (let k = lo; k <= hi; k++) {
        if (i <= mid && j <= hi) {
          count.comparisons++;
          step('compare', 'compare', { i, j, k, left: aux[i], right: aux[j] },
            { [k]: 'active' }, { [i]: 'compare', [j]: 'compare' });
        }
        const head = j > hi || (i <= mid && aux[i] <= aux[j]) ? i++ : j++;
        array[k] = aux[head];
        count.writes++;
        step('write', 'write', { i, j, k, value: array[k] }, { [k]: 'write' }, { [head]: 'read' });
      }
    }
    calls.pop();
  }
  sort(0, array.length - 1);
  emit('done', 'done', {}, {
    array: cells(array, {}, {}, indices(0, array.length - 1)),
    aux: cells(aux), calls: { frames: calls }
  });
  return array;
});

return { tracer };
})();

// engine/src/tracers/quick-sort.js
const __vx15 = (function () {
const { cells, defineTracer, indices, numbers, select } = __vx6;

const tracer = defineTracer({
  id: 'quick-sort',
  inputs: [numbers([6, 3, 8, 1, 7, 2]), select('pivot', ['last', 'first', 'middle'])],
  hint: 'quick-sort | array: 2–16 integers [-999,999], [6,3,8,1,7,2] | pivot: last (default), first or middle',
  structures: { array: 'bars', calls: 'callstack' },
  counters: ['comparisons', 'swaps'],
  lines: {
    partition: 'quickSort(lo, hi): if lo >= hi return',
    pivot: '  move chosen pivot to hi, i = lo',
    compare: '  for j = lo to hi - 1 if array[j] < pivot',
    swap: '    swap array[i], array[j] and advance i',
    'place-pivot': '  swap array[i], array[hi]',
    'recurse-left': '  quickSort(lo, i - 1)',
    'recurse-right': '  quickSort(i + 1, hi)',
    done: 'return array'
  }
}, ({ array, pivot }, emit, count) => {
  const calls = [];
  const sorted = [];
  function swap(i, j) {
    if (i === j) return;
    [array[i], array[j]] = [array[j], array[i]];
    count.swaps++;
  }
  function sort(lo, hi) {
    const vars = { lo, hi };
    calls.push({ fn: 'quickSort', vars: { lo, hi } });
    function step(anchor, event, hl, ptr = {}) {
      emit(anchor, event, vars, {
        array: cells(array, ptr, hl, sorted, [lo, hi]), calls: { frames: calls }
      });
    }
    if (lo === hi) sorted.push(lo);
    step('partition', 'call', { [lo]: 'active' });
    if (lo < hi) {
      const p = pivot === 'last' ? hi : pivot === 'first' ? lo : Math.floor((lo + hi) / 2);
      vars.pivot = array[p];
      swap(p, hi);
      let i = lo;
      vars.i = i;
      step('pivot', p === hi ? 'read' : 'swap', { [p]: 'swap', [hi]: 'pivot' }, { i });
      for (let j = lo; j < hi; j++) {
        vars.i = i;
        vars.j = j;
        vars.value = array[j];
        count.comparisons++;
        step('compare', 'compare', { [hi]: 'pivot', [j]: 'compare' }, { i, j });
        if (array[j] < vars.pivot) {
          if (i !== j) {
            swap(i, j);
            step('swap', 'swap', { [i]: 'swap', [j]: 'swap', [hi]: 'pivot' }, { i, j });
          }
          i++;
        }
      }
      delete vars.j;
      delete vars.value;
      vars.i = i;
      swap(i, hi);
      sorted.push(i);
      step('place-pivot', i === hi ? 'info' : 'swap', { [hi]: 'swap', [i]: 'pivot' }, { i });
      if (lo < i) {
        step('recurse-left', 'call', { [i]: 'sorted', [lo]: 'active' });
        sort(lo, i - 1);
      }
      if (i < hi) {
        step('recurse-right', 'call', { [i]: 'sorted', [hi]: 'active' });
        sort(i + 1, hi);
      }
    }
    calls.pop();
  }
  sort(0, array.length - 1);
  emit('done', 'done', {}, {
    array: cells(array, {}, {}, indices(0, array.length - 1)), calls: { frames: calls }
  });
  return array;
});

return { tracer };
})();

// engine/src/tracers/tree-traversal.js
const __vx16 = (function () {
const { isId } = __vx2;
const { plain } = __vx3;
const { cells, defineTracer, select } = __vx6;

const tree = {
  root: 'n8',
  nodes: [
    { id: 'n8', value: 8, left: 'n3', right: 'n10' },
    { id: 'n3', value: 3, left: 'n1', right: 'n6' },
    { id: 'n10', value: 10, right: 'n14' },
    { id: 'n1', value: 1 }, { id: 'n6', value: 6 }, { id: 'n14', value: 14 }
  ]
};

function validTree(tree) {
  if (!plain(tree) || Object.keys(tree).some(k => k !== 'root' && k !== 'nodes') ||
      !isId(tree.root) || !Array.isArray(tree.nodes) || !tree.nodes.length || tree.nodes.length > 15) return false;
  const nodes = new Map();
  for (const node of tree.nodes) {
    if (!plain(node) || Object.keys(node).some(k => !['id', 'value', 'left', 'right'].includes(k)) ||
        !isId(node.id) || nodes.has(node.id)) return false;
    const v = node.value;
    if (typeof v !== 'string' && (!Number.isInteger(v) || Math.abs(v) > 999)) return false;
    nodes.set(node.id, node);
  }
  const pending = [tree.root];
  while (pending.length) {
    const id = pending.pop();
    const node = nodes.get(id);
    if (!node) return false; // Missing, repeated or cyclic child.
    nodes.delete(id);
    for (const key of ['left', 'right']) {
      if (Object.hasOwn(node, key)) pending.push(node[key]);
    }
  }
  return nodes.size === 0;
}

const tracer = defineTracer({
  id: 'tree-traversal',
  inputs: [
    { id: 'tree', type: 'tree', value: tree },
    select('order', ['inorder', 'preorder', 'postorder', 'level'])
  ],
  checks: { tree: validTree },
  hint: 'tree-traversal | tree: binary tree of 1–15 nodes with distinct ids and string or integer [-999,999] values, ' +
    JSON.stringify(tree) + ' | order: inorder (default), preorder, postorder or level',
  structures: { tree: 'tree', calls: 'callstack', queue: 'queue', output: 'array' },
  counters: ['visits'],
  lines: {
    visit: 'visit(node): append value before, between or after the two recursive calls',
    'go-left': '  if left then traverse(left)',
    'go-right': '  if right then traverse(right)',
    return: '  return',
    enqueue: 'level: enqueue root, then enqueue each visited node’s children left to right',
    dequeue: '  while queue is not empty, visit(dequeue())',
    done: 'return output'
  }
}, ({ tree, order }, emit, count) => {
  const { root, nodes } = tree;
  const byId = new Map(nodes.map(node => [node.id, node]));
  const visited = new Set();
  const output = [];
  const calls = [];
  const queue = [];

  function step(anchor, event, node, child) {
    const hl = Object.create(null);
    for (const id of visited) hl[id] = 'visited';
    for (const id of queue) hl[id] = 'frontier';
    const vars = { order };
    const ptr = {};
    if (node !== undefined) {
      vars.node = node;
      ptr.node = node;
      hl[node] = 'active';
    }
    if (child !== undefined) {
      vars.child = child;
      hl[child] = 'frontier';
    }
    emit(anchor, event, vars, {
      tree: { nodes, root, ptr, hl },
      calls: { frames: calls },
      queue: { items: queue, hl: event === 'push' ? { [queue.length - 1]: 'frontier' } : {} },
      output: cells(output, {}, event === 'visit' ? { [output.length - 1]: 'write' } : {})
    });
  }

  function visit(id) {
    visited.add(id);
    output.push(byId.get(id).value);
    count.visits++;
    step('visit', 'visit', id);
  }
  function traverse(id) {
    const { left, right } = byId.get(id);
    calls.push({ fn: 'traverse', vars: { node: id } });
    if (order === 'preorder') visit(id);
    if (left) {
      step('go-left', 'call', id, left);
      traverse(left);
    }
    if (order === 'inorder') visit(id);
    if (right) {
      step('go-right', 'call', id, right);
      traverse(right);
    }
    if (order === 'postorder') visit(id);
    step('return', 'return', id);
    calls.pop();
  }

  if (order === 'level') {
    queue.push(root);
    step('enqueue', 'push', root);
    while (queue.length) {
      const id = queue.shift();
      step('dequeue', 'pop', id);
      visit(id);
      const { left, right } = byId.get(id);
      for (const child of [left, right]) {
        if (!child) continue;
        queue.push(child);
        step('enqueue', 'push', child);
      }
    }
  } else traverse(root);
  step('done', 'done');
  return output;
});

return { tracer };
})();

// engine/src/tracers/stack-queue.js
const __vx17 = (function () {
const { defineTracer } = __vx6;
const { caption } = __vx5;

const ops = ['push 3', 'push 7', 'pop', 'enqueue 4', 'enqueue 9', 'dequeue'];

function validOp(op) {
  return op === 'pop' || op === 'dequeue' ||
    (/^(push|enqueue) -?\d+$/.test(op) && Math.abs(Number(op.split(' ')[1])) <= 999);
}

const tracer = defineTracer({
  id: 'stack-queue',
  inputs: [{ id: 'ops', type: 'list', itemType: 'string', minItems: 1, maxItems: 20, value: ops, label: caption({ key: 'input.ops' }) }],
  checks: { ops: list => list.every(validOp) },
  hint: 'stack-queue | ops: 1–20 of push N, pop, enqueue N, dequeue, integer N in [-999,999], ' + JSON.stringify(ops),
  structures: { stack: 'stack', queue: 'queue' },
  counters: ['pushes', 'pops'],
  lines: {
    push: 'push N: append N to stack',
    pop: 'pop: remove last item of stack if present',
    enqueue: 'enqueue N: append N to queue',
    dequeue: 'dequeue: remove first item of queue if present',
    underflow: 'if removal failed then report underflow and continue',
    done: 'return stack, queue'
  }
}, ({ ops }, emit, count) => {
  const stack = [];
  const queue = [];
  for (const [i, op] of ops.entries()) {
    const [name, arg] = op.split(' ');
    const items = name === 'push' || name === 'pop' ? stack : queue;
    const vars = { i, op };
    const state = { stack: { items: stack, hl: {} }, queue: { items: queue, hl: {} } };
    const hl = items === stack ? state.stack.hl : state.queue.hl;
    if (arg !== undefined) {
      vars.value = Number(arg);
      items.push(vars.value);
      count.pushes++;
      hl[items.length - 1] = 'write';
      emit(name, 'push', vars, state);
    } else if (items.length) {
      vars.value = items === stack ? items.pop() : items.shift();
      count.pops++;
      if (items.length) hl[items === stack ? items.length - 1 : 0] = 'active';
      emit(name, 'pop', vars, state);
    } else {
      emit('underflow', 'info', vars, state);
    }
  }
  emit('done', 'done', { operations: ops.length }, {
    stack: { items: stack, hl: {} }, queue: { items: queue, hl: {} }
  });
  return { stack, queue };
});

return { tracer };
})();

// engine/src/tracers/index.js
const __vx18 = (function () {
const { tracer: linearSearch } = __vx12;
const { tracer: binarySearch } = __vx8;
const { tracer: bubbleSort } = __vx9;
const { tracer: insertionSort } = __vx13;
const { tracer: mergeSort } = __vx14;
const { tracer: quickSort } = __vx15;
const { tracer: bfs } = __vx7;
const { tracer: dfs } = __vx10;
const { tracer: treeTraversal } = __vx16;
const { tracer: stackQueue } = __vx17;
const { tracer: fibonacci } = __vx11;

const TRACERS = Object.create(null);
for (const tracer of [
  linearSearch, binarySearch, bubbleSort, insertionSort, mergeSort, quickSort,
  bfs, dfs, treeTraversal, stackQueue, fibonacci
]) TRACERS[tracer.id] = tracer;

return { TRACERS };
})();

// engine/src/generated/registry.js
const __vx19 = (function () {
const { tracer: binding0 } = __vx7;
const { tracer: binding1 } = __vx8;
const { tracer: binding2 } = __vx9;
const { tracer: binding3 } = __vx10;
const { tracer: binding4 } = __vx11;
const { tracer: binding5 } = __vx6;
const { tracer: binding6 } = __vx18;
const { tracer: binding7 } = __vx13;
const { tracer: binding8 } = __vx12;
const { tracer: binding9 } = __vx14;
const { tracer: binding10 } = __vx15;
const { tracer: binding11 } = __vx17;
const { tracer: binding12 } = __vx5;
const { tracer: binding13 } = __vx16;
const VIEWS = Object.create(null);
const SCHEMAS = Object.create(null);
const TRACERS = Object.create(null);
TRACERS["bfs"] = binding0;
TRACERS["binary-search"] = binding1;
TRACERS["bubble-sort"] = binding2;
TRACERS["dfs"] = binding3;
TRACERS["fibonacci"] = binding4;
TRACERS["frames"] = binding5;
TRACERS["index"] = binding6;
TRACERS["insertion-sort"] = binding7;
TRACERS["linear-search"] = binding8;
TRACERS["merge-sort"] = binding9;
TRACERS["quick-sort"] = binding10;
TRACERS["stack-queue"] = binding11;
TRACERS["strings"] = binding12;
TRACERS["tree-traversal"] = binding13;
return { VIEWS, SCHEMAS, TRACERS };
})();

// engine/src/main.js
const __vx20 = (function () {
const { VERSION } = __vx0;
const { VIEWS, TRACERS } = __vx19;

function boot() {
  globalThis.document?.querySelector('#vx-root > p')?.remove();
  globalThis.VX = { version: VERSION };
}

boot();

return {};
})();
})();
