(function () {
'use strict';

// engine/src/version.js
const __vx0 = (function () {
const VERSION = '0.1.0';

return { VERSION };
})();

// engine/src/core/dom.js
const __vx1 = (function () {
const attributes = new Set(['class', 'role', 'dir', 'lang', 'title', 'tabindex', 'type']);
const flags = new Set(['disabled', 'checked']);
const mathTags = new Set([
  'math', 'mrow', 'mi', 'mn', 'mo', 'mtext', 'mspace', 'mfrac', 'msqrt', 'mroot',
  'msup', 'msub', 'msubsup', 'munder', 'mover', 'munderover', 'mtable', 'mtr',
  'mtd', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'semantics', 'annotation'
]);
const mathAttributes = new Set([
  'mathvariant', 'display', 'displaystyle', 'scriptlevel', 'lspace', 'rspace',
  'stretchy', 'fence', 'separator', 'columnalign'
]);

let refused;

/** @param {((property: string) => void) | null} fn Development diagnostics, without property values. */
function setDomReporter(fn) {
  refused = fn;
}

/**
 * @param {EventTarget} el
 * @param {string} type
 * @param {EventListener} fn
 * @param {AddEventListenerOptions | boolean} [opts]
 * @returns {() => void}
 */
function on(el, type, fn, opts) {
  el.addEventListener(type, fn, opts);
  return () => el.removeEventListener(type, fn, opts);
}

function scalar(value) {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function setProp(el, name, value) {
  if (/^on/i.test(name)) {
    if (typeof value !== 'function' || !/^on[a-z]+$/i.test(name)) return false;
    on(el, name.slice(2).toLowerCase(), value);
  } else if (name === 'href') {
    // Internal links are action buttons. Only a classified external link goes on an anchor.
    if (el.localName !== 'a' || value?.kind !== 'external' ||
        typeof value.href !== 'string' || !/^https:\/\//i.test(value.href)) return false;
    el.setAttribute('href', value.href);
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  } else if (name === 'style' || name === 'dataset') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    for (const [key, item] of Object.entries(value)) {
      if (!scalar(item) || !/^[a-zA-Z_-][\w-]*$/.test(key)) continue;
      const property = key.startsWith('--') ? key : key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
      if (name === 'style') el.style.setProperty(property, String(item));
      else el.setAttribute('data-' + property, String(item));
    }
  } else if (!scalar(value)) {
    return false;
  } else if (attributes.has(name) || /^aria-[a-z-]+$/.test(name)) {
    el.setAttribute(name, String(value));
  } else if (name === 'hidden') {
    el.toggleAttribute('hidden', Boolean(value));
  } else if (flags.has(name)) {
    el[name] = Boolean(value);
  } else if (name === 'value') {
    el.value = String(value);
  } else {
    return false;
  }
  return true;
}

function build(el, props, children) {
  // Install options before applying a select's value.
  for (const child of children) {
    if (child instanceof Node) el.appendChild(child);
    else if (typeof child === 'string' || typeof child === 'number') {
      el.appendChild(document.createTextNode(String(child)));
    }
  }
  for (const [name, value] of Object.entries(props ?? {})) {
    try {
      if (setProp(el, name, value)) continue;
    } catch {
      // A native setter can reject an otherwise allowed value, e.g. a file input.
    }
    refused?.(name);
  }
  return el;
}

/** @param {string} tag @param {object | null} props @param {...unknown} children @returns {HTMLElement} */
function h(tag, props, ...children) {
  return build(document.createElement(tag), props, children);
}

/** @param {string} tag @param {object | null} props @param {...unknown} children @returns {SVGElement} */
function svg(tag, props, ...children) {
  return build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, children);
}

/** @param {Element} el */
function clear(el) {
  el.replaceChildren();
}

/** @typedef {{text: string} | {tag: string, attrs?: Record<string,string>, children?: MathTree[]}} MathTree */

/** @param {MathTree} tree @returns {MathMLElement | Text | null} */
function mml(tree) {
  if (typeof tree?.text === 'string') return document.createTextNode(tree.text);
  if (!mathTags.has(tree?.tag)) return null;
  const el = document.createElementNS('http://www.w3.org/1998/Math/MathML', tree.tag);
  for (const [name, value] of Object.entries(tree.attrs ?? {})) {
    if (mathAttributes.has(name) && scalar(value)) el.setAttribute(name, String(value));
    if (name === 'class' && typeof value === 'string') {
      const classes = value.split(/\s+/).filter(token => /^tml-[\w-]+$/.test(token));
      if (classes.length) el.setAttribute('class', classes.join(' '));
    }
  }
  if (Array.isArray(tree.children)) {
    for (const child of tree.children) {
      const node = mml(child);
      if (node) el.appendChild(node);
    }
  }
  return el;
}

const circle = 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z';
const check = 'M5 12l5 5L20 7';
const cross = 'M6 6l12 12M18 6L6 18';
const dot = 'M12 11v2';
const question = 'M7 8a5 5 0 1 1 8 4c-2 1-3 2-3 4M12 20v.1';
const triangle = 'M12 3L2 21h20Z';
const assumed = triangle + 'M10 12a2 2 0 1 1 3 2l-1 1M12 18v.1';
const pencil = 'M4 16L17 3l4 4L8 20l-5 1ZM14 6l4 4';
const bulb = 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4';
const branch = 'M5 21V3m-3 3 3-3 3 3M5 18C5 10 18 14 18 4m-3 3 3-3 3 3';
const opposed = 'M3 8h18l-4-4M21 16H3l4 4';
const diamond = 'M12 2l10 10-10 10L2 12Z';
const screen = 'M3 4h18v13H3ZM12 17v4m-4 0h8';
const database = 'M3 6a9 4 0 1 0 18 0a9 4 0 1 0-18 0v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0';
const search = 'M10 3a7 7 0 1 0 0 14a7 7 0 0 0 0-14ZM15 15l6 6';
const replay = 'M4 11a9 9 0 1 1 2 7M4 4v7h7';
const gear = 'M10 2h4l1 3 3-1 3 3-1 3 2 1v3l-3 1 1 3-3 3-3-1-1 2h-3l-1-3-3 1-3-3 1-3-2-1v-3l3-1-1-3 3-3 2 1ZM12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8';
const plus = 'M5 12h14M12 5v14';
const minus = 'M5 12h14';
const more = 'M5 12v.1M12 12v.1M19 12v.1';
const external = 'M14 3h7v7m0-7L11 13M9 5H4v15h15v-5';
const play = 'M6 3l14 9-14 9Z';
const corners = 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6';
const list = 'M4 6v.1M4 12v.1M4 18v.1M9 6h11M9 12h11M9 18h11';

const paths = new Map(Object.entries({
  // Playback, chrome and search result types.
  arrow: 'M3 12h18m-7-7 7 7-7 7', 'external-link': external,
  play, pause: 'M8 4v16M16 4v16', restart: replay, replay,
  next: 'M5 5l10 7-10 7ZM19 5v14', prev: 'M19 5 9 12l10 7ZM5 5v14',
  fit: corners + 'M9 9h6v6H9Z', zoomin: plus, zoomout: minus, fullscreen: corners,
  speed: 'M3 18a10 10 0 1 1 18 0ZM12 14l5-6', steps: list, options: more, legend: list,
  search, help: question, more, close: cross, tour: 'M6 22V3l12 2-2 5 2 5-12-2',
  entity: 'M4 4h16v16H4ZM8 9h8m-8 5h5', view: screen,
  term: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  theme: circle + 'M12 2v20', lang: circle + 'M2 12h20M12 2q-9 10 0 20q9-10 0-20',
  export: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', inspector: 'M3 4h18v16H3ZM15 4v16',

  // Status, basis, changes and outcomes.
  verified: circle + 'M7 12l4 4 6-7', inferred: circle, illustrative: pencil,
  conceptual: bulb, proposed: 'M3 3h18v18H3Z', hypothetical: branch,
  measured: 'M3 15 15 3l6 6L9 21ZM6 12l3 3m0-6 2 2m1-5 3 3',
  assumed, unknown: question, missing: circle, checked: check,
  'code-derived': 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18', runtime: play, recorded: circle + dot,
  added: plus, removed: minus, modified: 'M3 13q4-6 9-1t9-1',
  transformed: opposed, rejected: cross, masked: more, fork: branch,
  success: check, failure: cross, partial: circle, neutral: dot,
  'failure-pin': 'M12 22Q4 15 4 10a8 8 0 1 1 16 0q0 5-8 12ZM9 7l6 6m0-6-6 6',
  ok: check, warn: triangle, error: cross, wait: 'M6 3h12v3L6 18v3h12v-3L6 6Z',
  retry: replay, skip: minus, info: circle + 'M12 11v6m0-10v.1', debug: 'M5 5h14v14H5Z',

  // Callouts, steps and algorithm marks.
  tip: bulb, danger: 'M8 2h8l6 6v8l-6 6H8l-6-6V8ZM12 7v6m0 4v.1',
  analogy: 'M3 3h12v12H3ZM9 9h12v12H9Z', question, conflict: opposed,
  model: 'M2 7l10-5 10 5v10l-10 5-10-5ZM2 7l10 5 10-5M12 12v10',
  confirmed: check, suspected: assumed, 'ruled-out': circle + 'M5 19 19 5', untested: circle,
  request: circle + 'M6 12h12l-5-5m5 5-5 5', query: search,
  store: 'M3 14v6h18v-6M12 3v12m-5-5 5 5 5-5', schedule: circle + 'M12 6v6l4 3',
  event: 'M14 2 4 14h7l-1 8 10-13h-7Z', response: 'M9 5 3 11l6 6M3 11h12q6 0 6 8',
  render: screen, compute: gear, decision: diamond,
  compare: opposed, swap: 'M3 6h4l10 12h4l-3-3m3 3-3 3M3 18h4l3-4m4-4 3-4h4l-3-3m3 3-3 3',
  write: pencil, read: 'M2 12Q12-4 22 12 12 28 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  visited: check, sorted: check, found: circle + 'M6 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0',
  pivot: diamond, min: 'M6 9l6 6 6-6', ribbon: 'M6 3h12v18l-6-5-6 5Z',

  // Entity kinds.
  actor: 'M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0',
  ui: 'M3 4h18v16H3ZM3 9h18M8 9v11', client: screen, service: 'M3 4h18v6H3ZM3 14h18v6H3ZM7 7h1m-1 10h1',
  process: gear, function: 'M4 18q4 4 6-5l1-6q1-5 5-3M6 10h9m-1 4 6 6m0-6-6 6',
  worker: 'M3 14a9 9 0 0 1 18 0M2 15h20M10 11V4h4v7M6 19h12',
  agent: 'M4 7h16v13H4ZM12 7V3M9 12v1m6-1v1m-6 4h6', auth: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  tool: 'M21 8a6 6 0 0 1-8 6l-7 7-3-3 7-7a6 6 0 0 1 7-8l-4 4 4 4Z',
  database, data: database, cache: 'M4 5h16v14H4ZM8 9h8m-8 5h4', queue: 'M2 7h5v10H2ZM10 7h5v10h-5ZM18 7h4v10h-4Z',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5', external, network: 'M9 3h6v6H9ZM3 16h6v5H3ZM15 16h6v5h-6ZM12 9v4m-6 3v-3h12v3',
  note: 'M3 3h18v12l-6 6H3ZM15 21v-6h6', concept: bulb, state: 'M8 6h8a6 6 0 1 1 0 12H8A6 6 0 1 1 8 6Z',
  start: circle, end: circle + 'M6 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0',
  check, cross, dot, plus, minus
}));

/** @param {string} name @returns {SVGElement} */
function icon(name) {
  const el = svg('svg', { 'aria-hidden': true, class: name === 'arrow' ? 'vx-arrow' : 'vx-icon' });
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('width', '1em');
  el.setAttribute('height', '1em');
  el.setAttribute('stroke', 'currentColor');
  el.setAttribute('stroke-width', '2');
  el.setAttribute('stroke-linecap', 'round');
  el.setAttribute('stroke-linejoin', 'round');
  el.setAttribute('fill', 'none');

  function path(d) {
    const node = svg('path', null);
    node.setAttribute('d', d);
    el.appendChild(node);
    return node;
  }
  const main = path(paths.get(name) ?? question);
  if (name === 'inferred') main.setAttribute('stroke-dasharray', '0.1 4');
  if (name === 'missing' || name === 'skip' || name === 'proposed') main.setAttribute('stroke-dasharray', '4 4');
  if (name === 'proposed') path(plus);
  if (name === 'partial') path('M12 2a10 10 0 0 0 0 20Z').setAttribute('fill', 'currentColor');
  return el;
}

return { setDomReporter, on, h, svg, clear, mml, icon };
})();

// engine/src/shared/caps.js
const __vx2 = (function () {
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
const __vx3 = (function () {
const { MAX_ID, MAX_SCENARIO_ID, FIRST_ORDINAL } = __vx2;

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
const __vx4 = (function () {
const { FIRST_LINE, DEFAULT_SOURCE_LINES } = __vx2;
const { isId } = __vx3;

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
const __vx5 = (function () {
const { MAX_LINK, MAX_QUERY_FRAGMENT, MAX_SCENARIO_ID, MAX_VIEW_ID } = __vx2;
const { isId } = __vx3;
const { parseRef } = __vx4;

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

// engine/src/shared/expr.js
const __vx6 = (function () {
const { MAX_EXPR, MAX_EXPR_DEPTH, MAX_MATCH_INPUT, MAX_PATTERN, MAX_VISITS, MAX_STRING_RESULT, MIN_DIGITS, MAX_DIGITS, MAX_JSON_DEPTH } = __vx2;

const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
const constants = new Map([
  ['true', true], ['false', false], ['null', null], ['PI', Math.PI], ['E', Math.E]
]);
const precedence = new Map([
  ['||', 1], ['&&', 2], ['==', 3], ['!=', 3],
  ['<', 4], ['<=', 4], ['>', 4], ['>=', 4],
  ['+', 5], ['-', 5], ['*', 6], ['/', 6], ['%', 6]
]);
const escapes = new Map([['n', '\n'], ['t', '\t'], ["'", "'"], ['"', '"'], ['\\', '\\']]);

// No backtracking over authored repetitions. Each step maps a set of
// possible start offsets to the set of all possible end offsets.
function repeat(step, min, max) {
  return (s, positions) => {
    // A longer run must have a zero-width step, which can be repeated.
    const required = Math.min(min, s.length + 1);
    // For counted groups, each start can recur in many rounds. Compute
    // its possible ends once, even when the alternatives overlap.
    const transitions = new Map();
    for (let n = 0; n < required && positions.size; n++) {
      const next = new Set();
      for (const i of positions) {
        if (!transitions.has(i)) transitions.set(i, step(s, new Set([i])));
        for (const end of transitions.get(i)) next.add(end);
      }
      if (next.size === positions.size && [...next].every(i => positions.has(i))) return next;
      positions = next;
    }
    const reached = new Set(positions);
    for (let n = min; n < max && positions.size; n++) {
      const next = step(s, positions);
      positions = new Set();
      for (const end of next) {
        if (!reached.has(end)) positions.add(end);
        reached.add(end);
      }
    }
    return reached;
  };
}

function atom(token) {
  const re = new RegExp(token);
  return (s, positions) => {
    const ends = new Set();
    for (const i of positions) {
      if (token === '^' || token === '$') {
        if (i === (token === '^' ? 0 : s.length)) ends.add(i);
      } else if (token === '\\b' || token === '\\B') {
        const boundary = /\w/.test(s[i - 1] ?? '') !== /\w/.test(s[i] ?? '');
        if (boundary === (token === '\\b')) ends.add(i);
      } else if (i < s.length && re.test(s[i])) ends.add(i + 1);
    }
    return ends;
  };
}

function compilePattern(pattern) {
  if (typeof pattern !== 'string' || pattern.length > MAX_PATTERN) return null;
  let at = 0;
  let quantifiers = 0;

  function group() {
    const choices = [[]];
    while (at < pattern.length && pattern[at] !== ')') {
      if (pattern[at] === '|') {
        choices.push([]);
        at++;
        continue;
      }
      const start = quantifiers;
      const rest = pattern.slice(at);
      let step;
      if (rest.startsWith('(')) {
        const opener = /^\((?:\?:|\?<[^=!>][^>]*>)?/.exec(rest)[0];
        if (rest[1] === '?' && opener.length === 1) return null;
        at += opener.length;
        step = group();
        if (!step || pattern[at++] !== ')') return null;
      } else {
        if (/^\\(?:[1-9]|k<)/.test(rest)) return null;
        const token = /^(?:\[(?:\\.|[^\]\\])*\]|\\(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|c[a-zA-Z]|0[0-7]{0,2}|.)|[^])/s.exec(rest)[0];
        at += token.length;
        step = atom(token);
      }
      const q = /^(?:([*+?])|\{(\d+)(?:,(\d*))?\})\??/.exec(pattern.slice(at));
      if (q) {
        if (start !== quantifiers) return null;
        quantifiers++;
        at += q[0].length;
        const min = q[1] ? Number(q[1] === '+') : Number(q[2]);
        let max = q[1] === '?' ? 1 : Infinity;
        if (!q[1]) max = q[3] === undefined ? min : Number(q[3] || Infinity);
        step = repeat(step, min, max);
      }
      choices.at(-1).push(step);
    }
    return (s, positions) => {
      const ends = new Set();
      for (const branch of choices) {
        let current = positions;
        for (const step of branch) {
          if (!current.size) break;
          current = step(s, current);
        }
        for (const i of current) ends.add(i);
      }
      return ends;
    };
  }

  try {
    new RegExp(pattern); // Syntax check only. Only single atoms run on the native engine.
    const match = group();
    if (!match || at !== pattern.length) return null;
    return s => match(s, new Set(Array.from({ length: s.length + 1 }, (_, i) => i))).size > 0;
  } catch {
    return null;
  }
}

// Pratt parser. Keep token offsets in the original string for diagnostics.
/** @typedef {{type:string,name?:string,value?:unknown,args?:Ast[]}} Ast */
/** @typedef {{code:'E044'|'E066',message:string,at:number}} ParseError */
/** @param {string} src @returns {{ast:Ast|null,error:ParseError|null}} */
function parseExpr(src) {
  let pos = 0;
  let at = 0;
  let token, value;
  const heights = new Map();

  function fail(message, code = 'E044', offset = at) {
    throw { code, message, at: offset };
  }

  function next() {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
    at = pos;
    if (pos === src.length) {
      token = 'end';
      return;
    }
    const ch = src[pos];
    if (ch === '"' || ch === "'") {
      pos++;
      value = '';
      while (pos < src.length && src[pos] !== ch) {
        let c = src[pos++];
        if (c === '\n' || c === '\r') fail('Unexpected line break in string.');
        if (c === '\\') {
          c = escapes.get(src[pos++]);
          if (c === undefined) fail('Invalid escape.');
        }
        value += c;
      }
      if (pos >= src.length) fail('Unclosed string.');
      pos++;
      token = 'literal';
      return;
    }
    const part = /^(?:([a-zA-Z_]\w*)|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|&&|\|\||[!=<>]=|[!*/%+<>?:()[\].,-])/.exec(src.slice(pos));
    if (!part) fail('Unexpected character.');
    pos += part[0].length;
    if (part[1]) {
      if (forbidden.has(part[1])) fail('Reserved name.');
      token = 'name';
      value = part[1];
    } else if (part[2]) {
      token = 'literal';
      value = Number(part[2]);
    } else token = part[0];
  }

  function take(symbol) {
    if (token !== symbol) return false;
    next();
    return true;
  }

  function expect(symbol) {
    if (!take(symbol)) fail(`Expected ${symbol}.`);
  }

  function height(ast, depth) {
    if (depth > MAX_EXPR_DEPTH) fail('Expression nested too deeply.');
    heights.set(ast, depth);
    return ast;
  }

  function branch(type, name, args) {
    return height({ type, name, args }, 1 + Math.max(0, ...args.map(arg => heights.get(arg) ?? 0)));
  }

  function primary() {
    const name = value;
    const start = at;
    if (take('(')) {
      const ast = expression();
      expect(')');
      return height(ast, (heights.get(ast) ?? 0) + 1);
    }
    if (take('literal')) return { type: 'literal', value: name };
    if (!take('name')) fail('Expected a value.');
    if (!take('(')) {
      if (constants.has(name)) return { type: 'literal', value: constants.get(name) };
      return { type: 'name', name };
    }
    if (!functions.has(name) && !numeric.has(name)) fail('Unknown function.', 'E044', start);
    const args = [];
    if (!take(')')) {
      do {
        args.push(expression());
      } while (take(','));
      expect(')');
    }
    if (name === 'matches' && (args[1]?.type !== 'literal' || !compilePattern(args[1].value))) {
      fail('Invalid or unsafe matches pattern.', 'E066', start);
    }
    return branch('call', name, args);
  }

  function unary() {
    const op = token;
    if (take('!') || take('-')) return branch('op', op, [unary()]);
    let ast = primary();
    while (token === '.' || token === '[') {
      if (take('.')) {
        const key = value;
        if (!take('name')) fail('Expected a member name.');
        ast = branch('member', key, [ast]);
      } else {
        next();
        const key = value;
        if (token !== 'literal' || (typeof key !== 'string' && !Number.isSafeInteger(key)) ||
            forbidden.has(key)) fail('Invalid index.');
        next();
        expect(']');
        ast = branch('member', key, [ast]);
      }
    }
    return ast;
  }

  function expression(min = 0) {
    let left = unary();
    while (precedence.get(token) >= min) {
      const op = token;
      next();
      left = branch('op', op, [left, expression(precedence.get(op) + 1)]);
    }
    if (!min && take('?')) {
      const yes = expression();
      expect(':');
      return branch('op', '?', [left, yes, expression()]);
    }
    return left;
  }

  try {
    if (typeof src !== 'string' || src.length > MAX_EXPR) fail('Invalid expression or length.');
    next();
    const ast = expression();
    if (token !== 'end') fail('Unexpected token.');
    return { ast, error: null };
  } catch (error) {
    return { ast: null, error };
  }
}

/** Free names in first-use order. @param {Ast} ast @returns {Set<string>} */
function namesOf(ast) {
  const names = new Set();
  const pending = [ast];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    if (own(item, 'type') === 'name' && typeof own(item, 'name') === 'string') names.add(item.name);
    const args = own(item, 'args');
    if (Array.isArray(args)) {
      for (let i = args.length - 1; i >= 0; i--) pending.push(args[i]);
    }
  }
  return names;
}

function own(obj, key) {
  if (obj == null || forbidden.has(key) || !Object.hasOwn(obj, key)) return null;
  return obj[key] ?? null;
}

// Apply the same own-key policy to whole values, including str() and
// templates that return an object without any explicit member access.
function safeValue(value, depth = 0) {
  if (!value || typeof value !== 'object') return value;
  if (depth >= MAX_JSON_DEPTH) return null;
  const copy = Array.isArray(value) ? [] : Object.create(null);
  for (const key of Object.keys(value)) {
    if (!forbidden.has(key)) copy[key] = safeValue(value[key], depth + 1);
  }
  return copy;
}

function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}

function str(v) {
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function float(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())) return null;
  return Number(v);
}

function round(x, digits = MIN_DIGITS) {
  if (typeof x !== 'number' || !Number.isInteger(digits) || digits < MIN_DIGITS || digits > MAX_DIGITS) {
    return null;
  }
  // Shift the decimal exponent so a tie such as 1.005 stays a tie.
  const [base, exponent = '0'] = Math.abs(x).toString().split('e');
  const shifted = Number(base + 'e' + (Number(exponent) + digits));
  if (!Number.isFinite(shifted) || Number.isInteger(shifted)) return x;
  return Math.sign(x) * Math.round(shifted) / 10 ** digits;
}

function extrema(fn, args) {
  const values = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  if (!values.length || !values.every(Number.isFinite)) return null;
  return values.reduce((a, b) => fn(a, b));
}

function string(v) {
  return typeof v === 'string';
}

const functions = new Map([
  ['len', v => string(v) || Array.isArray(v) ? v.length :
    v && typeof v === 'object' ? Object.keys(v).length : null],
  ['lower', s => string(s) ? s.toLowerCase() : null],
  ['upper', s => string(s) ? s.toUpperCase() : null],
  ['trim', s => string(s) ? s.trim() : null],
  ['contains', (a, b) => Array.isArray(a) ? a.some(item => equal(item, b)) :
    string(a) && string(b) ? a.includes(b) : null],
  ['startsWith', (s, p) => string(s) && string(p) ? s.startsWith(p) : null],
  ['endsWith', (s, p) => string(s) && string(p) ? s.endsWith(p) : null],
  ['matches', (s, p) => string(s) ? compilePattern(p)?.(s.slice(0, MAX_MATCH_INPUT)) ?? null : null],
  ['isEmail', s => string(s) ? /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(s) : null],
  ['isNumber', v => Number.isFinite(float(v))],
  ['int', v => {
    const n = float(v);
    return n === null ? null : Math.trunc(n);
  }],
  ['float', float], ['str', str], ['round', round],
  ['min', Math.min], ['max', Math.max]
]);
const numeric = new Map([
  ['abs', Math.abs], ['floor', Math.floor], ['ceil', Math.ceil], ['sqrt', Math.sqrt],
  ['exp', Math.exp], ['log', Math.log], ['sin', Math.sin], ['cos', Math.cos], ['tan', Math.tan],
  ['pow', Math.pow], ['atan2', Math.atan2], ['clamp', (x, lo, hi) => Math.min(hi, Math.max(x, lo))]
]);

function call(name, args) {
  if (numeric.has(name)) {
    const fn = numeric.get(name);
    return args.length === fn.length && args.every(Number.isFinite) ? fn(...args) : null;
  }
  const fn = functions.get(name);
  if (name === 'min' || name === 'max') return extrema(fn, args);
  if (name === 'round' && args.length === 2) return round(...args);
  if (!fn || args.length !== fn.length) return null;
  return fn(...args);
}

function binary(op, a, b) {
  if (op === '==') return equal(a, b);
  if (op === '!=') return !equal(a, b);
  if (op === '+' && (string(a) || string(b))) return str(a) + str(b);
  const numbers = typeof a === 'number' && typeof b === 'number';
  if (!numbers && !(string(a) && string(b))) return null;
  switch (op) {
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
  }
  if (!numbers) return null;
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '%': return a % b;
    default: return null;
  }
}

/** @typedef {{kind:'budget'|'non-finite'|'too-long',message:string}} EvalError */
/** @param {Ast} ast @param {object} scope @returns {{value:unknown,error:EvalError|null}} */
function evalExpr(ast, scope) {
  let visits = 0;
  function visit(item) {
    if (++visits > MAX_VISITS) throw { kind: 'budget', message: 'Expression visit limit exceeded.' };
    const v = compute(item);
    if (typeof v === 'number' && !Number.isFinite(v)) {
      throw { kind: 'non-finite', message: 'The result is not a finite number.' };
    }
    if (string(v) && v.length > MAX_STRING_RESULT) {
      throw { kind: 'too-long', message: 'The result is too long.' };
    }
    return v;
  }

  function compute(item) {
    const type = own(item, 'type');
    const name = own(item, 'name');
    if (type === 'literal') return safeValue(own(item, 'value'));
    if (type === 'name') return safeValue(own(scope, name));
    const args = own(item, 'args');
    if (!Array.isArray(args)) return null;
    if (type === 'member') return own(visit(args[0]), name);
    if (type === 'call') return call(name, args.map(visit));
    if (type !== 'op') return null;
    const a = visit(args[0]);
    if (name === '?') return visit(a ? args[1] : args[2]);
    if (name === '&&') return a && visit(args[1]);
    if (name === '||') return a || visit(args[1]);
    if (name === '!') return !a;
    if (name === '-' && args.length === 1) return typeof a === 'number' ? -a : null;
    return binary(name, a, visit(args[1]));
  }

  try {
    return { value: visit(ast), error: null };
  } catch (error) {
    return { value: null, error: error.kind ? error : null };
  }
}

function closingBraces(s, start) {
  let quote;
  for (let i = start; i < s.length; i++) {
    if (quote) {
      if (s[i] === '\\') i++;
      else if (s[i] === quote) quote = null;
    } else if (s[i] === '"' || s[i] === "'") quote = s[i];
    else if (s.startsWith('}}', i)) return i;
  }
  return -1;
}

/** Render JSON values only. Callers decide which fields permit templates.
 * @param {unknown} value @param {object} scope
 * @returns {{value:unknown,errors:object[]}}
 */
function renderTemplates(value, scope) {
  const errors = [];
  function failed(error, path) {
    errors.push({ ...error, path });
    return `⟦${error.message}⟧`;
  }

  function render(s, path) {
    let out = '';
    let pos = 0;
    for (;;) {
      const start = s.indexOf('{{', pos);
      if (start < 0) return out + s.slice(pos);
      if (s[start - 1] === '\\') {
        out += s.slice(pos, start - 1) + '{{';
        pos = start + 2;
        continue;
      }
      out += s.slice(pos, start);
      const end = closingBraces(s, start + 2);
      if (end < 0) return out + failed({ code: 'E044', message: 'Unclosed template.', at: start }, path);
      const parsed = parseExpr(s.slice(start + 2, end));
      const result = parsed.error ? parsed : evalExpr(parsed.ast, scope);
      pos = end + 2;
      if (result.error) out += failed(result.error, path);
      else if (start === 0 && pos === s.length) return result.value;
      else out += str(result.value);
    }
  }

  function walk(item, path) {
    if (string(item)) return render(item, path);
    if (!item || typeof item !== 'object') return item;
    if (path.length >= MAX_JSON_DEPTH) return null;
    const out = Array.isArray(item) ? [] : Object.create(null);
    for (const key of Object.keys(item)) {
      if (!forbidden.has(key)) out[key] = walk(item[key], path.concat(key));
    }
    return out;
  }
  return { value: walk(value, []), errors };
}

return { parseExpr, namesOf, evalExpr, renderTemplates };
})();

// engine/src/core/rich.js
const __vx7 = (function () {
const { h, icon } = __vx1;
const { classifyLink, dirOf, parseRich, pickText } = __vx5;
const { parseRef, refLines } = __vx4;
const { renderTemplates } = __vx6;
const { stepId } = __vx3;
const { MAX_STEPS } = __vx2;

/** @typedef {import('../ui/blocks.js').ComponentContext} ComponentContext */

const controls = /[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060\u00ad\ufeff\u{e0000}-\u{e007f}]/gu;
const rejected = /[\u202a-\u202e\u2066-\u2069]/gu;
const codePoint = c => '‹U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '›';

/** For native controls and accessible names that cannot contain child elements.
 * @param {string} s @param {boolean} [data] @returns {string}
 */
function plainText(s, data = false) {
  return s.replace(data ? controls : rejected, codePoint);
}

function marker(c, ctx) {
  const n = c.codePointAt(0);
  const name = n === 0xe0001 ? 'language' : n === 0xe007f ? 'cancel' : n >= 0xe0000 ? 'tag' : n.toString(16);
  const tag = n >= 0xe0020 && n <= 0xe007e ? ' ' + String.fromCharCode(n - 0xe0000) : '';
  return h('bdi', { class: 'vx-invisible', dir: 'ltr', title: ctx.t('unicode.' + name) + tag }, codePoint(c));
}

// Split on controls before isolating runs, so a marker can never affect text direction.
function pieces(s, ctx, pattern, emit) {
  const result = [];
  let start = 0;
  for (const match of s.matchAll(pattern)) {
    if (match.index > start) emit(s.slice(start, match.index), result);
    result.push(marker(match[0], ctx));
    start = match.index + match[0].length;
  }
  if (start < s.length) emit(s.slice(start), result);
  return result;
}

/** A literal code, log or diff string, including visible Unicode markers.
 * @param {string} s @param {ComponentContext} ctx @returns {Array<string|Element>}
 */
function visibleText(s, ctx) {
  return pieces(s, ctx, controls, (text, out) => out.push(text));
}

const opening = '([{';
const closing = ')]}';
const prefix = './\\-+$@#*~_<^([{';
const suffix = '%+*/\\_>$=&|^~@#×°()[]{}';

// viewer.md §5.5.2. Work in code points so supplementary letters are anchors too.
function technicalRuns(s, out) {
  const chars = Array.from(s);
  const stack = [];
  const pairs = new Map();
  const cuts = new Set();
  for (const [i, c] of chars.entries()) {
    if (dirOf(c) === 'rtl') stack.length = 0;
    else if (opening.includes(c)) stack.push(i);
    else if (closing.includes(c)) {
      // An unmatched closing bracket cuts the stretch. No subsequent
      // extension may reach back across that boundary.
      if (chars[stack.at(-1)] !== opening[closing.indexOf(c)]) stack.length = 0;
      else {
        const partner = stack.pop();
        pairs.set(i, partner);
        pairs.set(partner, i);
      }
    }
  }
  for (const [i, c] of chars.entries()) {
    if (dirOf(c) === 'rtl' || ((opening + closing).includes(c) && !pairs.has(i))) cuts.add(i);
  }
  cuts.add(chars.length);
  let start = 0, emitted = 0;
  for (const end of cuts) {
    let a = start, b = end;
    start = end + 1;
    while (a < b && !/[\p{L}\p{N}]/u.test(chars[a])) a++;
    if (a === b) continue;
    while (!/[\p{L}\p{N}]/u.test(chars[b - 1])) b--;
    for (let i = a - 1; i >= 0 && !cuts.has(i) && prefix.includes(chars[i]); i--) {
      if (!i || /[\s"'(\[{\p{Pi}\p{Pf}]/u.test(chars[i - 1])) a = i;
    }
    while (b < end && suffix.includes(chars[b])) b++;
    for (let i = a; i < b; i++) {
      const partner = pairs.get(i);
      if (partner < a) a = partner;
      if (partner >= b) b = partner + 1;
    }
    if (emitted < a) out.push(chars.slice(emitted, a).join(''));
    out.push(h('bdi', { dir: 'ltr' }, chars.slice(a, b).join('')));
    emitted = b;
  }
  if (emitted < chars.length) out.push(chars.slice(emitted).join(''));
}

function mixed(s, out) {
  let start = 0;
  const letters = s.matchAll(/\p{L}/gu);
  let prev, next = letters.next().value;
  for (const arrow of s.matchAll(/→|->|=>/g)) {
    while (next && next.index < arrow.index) {
      prev = next;
      next = letters.next().value;
    }
    if (prev && next && dirOf(prev[0]) === 'ltr' && dirOf(next[0]) === 'ltr') continue;
    technicalRuns(s.slice(start, arrow.index), out);
    out.push(icon('arrow'));
    start = arrow.index + arrow[0].length;
  }
  technicalRuns(s.slice(start), out);
}

function textParts(s, dir, ctx, pattern = rejected) {
  return pieces(s, ctx, pattern, dir === 'rtl' ? mixed : (text, out) => out.push(text));
}

/** One literal JSON value, key, cell or chip. No markdown.
 * @param {string} s @param {ComponentContext} ctx @returns {HTMLElement}
 */
function dataText(s, ctx) {
  const dir = dirOf(s);
  if (dir === 'ltr' && s.search(controls) < 0) return h('bdi', { dir }, s);
  const el = h('bdi', { dir });
  for (const piece of textParts(s, dir, ctx, controls)) el.append(piece);
  return el;
}

/** Chrome sentence with isolated placeholders.
 * @param {string} key @param {object} params @param {ComponentContext} ctx @returns {HTMLElement}
 */
function sentence(key, params, ctx) {
  const parts = ctx.t(key).split(/(\{\w+\})/).map(part => {
    const name = part.slice(1, -1);
    if (!part.startsWith('{') || !Object.hasOwn(params, name)) return part;
    return dataText(String(params[name]), ctx);
  });
  return h('span', { dir: ctx.dir }, ...parts);
}

/** @param {unknown} text @param {ComponentContext} ctx @param {object} [scope] @returns {HTMLElement} */
function renderLabel(text, ctx, scope) {
  function label({ s, dir, lang }, hidden) {
    const el = h('bdi', { dir, lang });
    if (hidden) el.setAttribute('aria-hidden', 'true');
    const { source, parts } = templates(s, scope, ctx);
    source.split(/`([^`]+)`/).forEach((part, i) => {
      if (i % 2) el.append(h('bdi', { dir: 'ltr' }, ...parts(part, str => [plainText(str)])));
      else el.append(...parts(part, str => textParts(str, dir, ctx)));
    });
    return el;
  }
  const current = label(ctx.tx(text), false);
  if (!text?.ar || !text?.en) return current;
  return h('span', { class: 'vx-bilingual' }, current,
    label(pickText(text, ctx.lang === 'ar' ? 'en' : 'ar'), true));
}

function own(table, id) {
  return table && Object.hasOwn(table, id) ? table[id] : undefined;
}

// Only identities are needed to check a step link, including inherited and sliced steps.
function scenarioSteps(scenarios, id, memo = new Map()) {
  if (memo.has(id)) return memo.get(id);
  memo.set(id, []);
  const scenario = scenarios.find(s => s.id === id);
  if (!scenario) return [];
  const ids = [];
  function copy(source, from, upto) {
    const steps = scenarioSteps(scenarios, source, memo);
    const first = from ? steps.indexOf(from) : 0;
    const end = upto ? steps.indexOf(upto) + 1 : steps.length;
    if (first >= 0) ids.push(...steps.slice(first, end));
  }
  if (scenario.extends) copy(scenario.extends, null, scenario.upto);
  let n = 0;
  for (const step of scenario.steps) {
    if (step.use) copy(step.use, step.from, step.upto);
    else {
      n++;
      ids.push(step.id ?? stepId(id, n));
    }
    if (ids.length > MAX_STEPS) return [];
  }
  memo.set(id, ids);
  return ids;
}

function internal(link, { doc, actions }) {
  const { kind, id, flow, scenario, step, ref } = link;
  switch (kind) {
    case 'entity':
      if (own(doc.entities, id)) return () => actions.select({ type: 'entity', id });
      break;
    case 'view':
      if (doc.views?.some(v => v.id === id)) return () => actions.openView(id);
      break;
    case 'term':
      if (doc.glossary?.some(g => (g.id ?? g.term) === id)) return () => actions.showTerm(id);
      break;
    case 'src': {
      const { src, lines } = parseRef(ref);
      const source = own(doc.sources, src);
      if (!source) break;
      if (lines) {
        const range = source.path && !source.lines
          ? [1, own(doc.rendered?.sources, src)?.totalLines ?? Infinity] : refLines(src, source);
        if (!range || lines[0] < range[0] || lines[1] > range[1]) break;
      }
      return () => actions.openSource(ref);
    }
    case 'scenario':
    case 'step': {
      const scenarios = own(doc.flows, flow)?.scenarios;
      if (!scenarios?.some(s => s.id === scenario)) break;
      if (!step) return () => actions.pickScenario(flow, scenario);
      if (scenarioSteps(scenarios, scenario).includes(step)) return () => actions.seekStep(flow, scenario, step);
    }
  }
  return null;
}

/** @param {string} href @param {Node|string} content @param {ComponentContext} ctx
 * @param {boolean} [externalOnly] @returns {Node|string}
 */
function renderLink(href, content, ctx, externalOnly = false) {
  const link = classifyLink(href);
  if (link.kind === 'external' && ctx.externalLinks === true && ctx.doc.rendered?.externalLinks !== false) {
    return h('a', { href: link, class: 'vx-link', dataset: { vxAction: 'external' } },
      content, ' ', icon('external-link'), ' ', h('bdi', { dir: 'ltr' }, new URL(href).host));
  }
  const action = !externalOnly && internal(link, ctx);
  return action ? h('button', {
    class: 'vx-link', type: 'button', onclick: action, dataset: { vxAction: link.kind }
  }, content) : content;
}

// Optional scope is only supplied by callers rendering a template-enabled field.
// Protect expression syntax from markup, then insert results into parsed text nodes.
function templates(s, scope, ctx) {
  if (!scope || !s.includes('{{')) return { source: s, parts: (text, emit) => emit(text) };
  let point = 0xe000;
  while (s.includes(String.fromCodePoint(point))) point++;
  const sentinel = String.fromCodePoint(point);
  const slots = [];
  const source = s.replace(/\\\{\{|\{\{(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"'}]|\}(?!\}))*\}\}/g,
    match => {
      slots.push(match);
      return sentinel + (slots.length - 1) + sentinel;
    });
  function parts(text, emit) {
    return text.split(sentinel).flatMap((part, i) => {
      if (!(i % 2)) return emit(part);
      const expression = slots[Number(part)];
      if (expression === '\\{{') return ['{{'];
      const { value, errors } = renderTemplates(expression, scope);
      if (errors.length) return [h('mark', null, ctx.t('template.failed'))];
      const result = typeof value === 'string' ? value : JSON.stringify(value);
      return [h('bdi', { dir: dirOf(result) }, plainText(result))];
    });
  }
  return { source, parts };
}

/** @param {unknown} text @param {ComponentContext} ctx @param {object} [scope]
 * @returns {DocumentFragment}
 */
function renderRich(text, ctx, scope) {
  const { s, dir, lang } = ctx.tx(text);
  const { source, parts } = templates(s, scope, ctx);
  function inline(tokens, linked = false) {
    const nodes = document.createDocumentFragment();
    for (const token of tokens) {
      if (token.type === 'break') nodes.append(h('br'));
      else if (token.type === 'text') nodes.append(...parts(token.text, str => textParts(str, dir, ctx)));
      else if (token.type === 'code') {
        const code = h('code', { dir: 'ltr' }, ...parts(token.text, str => [plainText(str)]));
        const term = !linked && ctx.doc.glossary?.find(g => g.term === token.text || g.aka?.includes(token.text));
        nodes.append(term ? renderLink('#term:' + (term.id ?? term.term), code, ctx) : code);
      } else if (token.type === 'link') {
        const content = inline(token.children, true);
        nodes.append(linked ? content : renderLink(token.href, content, ctx));
      } else {
        nodes.append(h(token.type === 'bold' ? 'strong' : 'em', null, inline(token.children, linked)));
      }
    }
    return nodes;
  }
  const fragment = document.createDocumentFragment();
  for (const block of parseRich(source)) {
    if (block.type === 'list') {
      fragment.append(h(block.ordered ? 'ol' : 'ul', { dir, lang },
        ...block.items.map(item => h('li', { dir }, inline(item)))));
    } else fragment.append(h('p', { dir, lang }, inline(block.children)));
  }
  return fragment;
}

return { plainText, visibleText, dataText, sentence, renderLabel, renderLink, renderRich };
})();

// engine/src/shared/jsonpath.js
const __vx8 = (function () {
const reserved = new Set(['__proto__', 'constructor', 'prototype']);

/** Undefined distinguishes an unresolved path from a JSON null.
 * @param {unknown} value @param {string} path @returns {unknown}
 */
function getPath(value, path) {
  if (typeof path !== 'string') return undefined;
  const segment = /(\.?)([A-Za-z_$][\w$]*)|\[(?:(\d+)|("(?:[^"\\]|\\.)*"))\]/y;
  for (let at = 0; at < path.length; at = segment.lastIndex) {
    if (!value || typeof value !== 'object') return undefined;
    const part = segment.exec(path);
    if (!part || Array.isArray(value) !== (part[3] !== undefined)) return undefined;
    let key = part[2];
    if (key !== undefined) {
      if (part[1] !== (at ? '.' : '')) return undefined;
    } else if (part[3] !== undefined) {
      key = Number(part[3]);
    } else {
      try {
        key = JSON.parse(part[4]);
      } catch {
        return undefined;
      }
    }
    if (reserved.has(key) || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

return { getPath };
})();

// engine/src/shared/jsondiff.js
const __vx9 = (function () {
const { MAX_JSON_DEPTH } = __vx2;

function container(value) {
  return value !== null && typeof value === 'object';
}

function child(path, key, array) {
  if (array) return path + '[' + key + ']';
  return /^[A-Za-z_$][\w$]*$/.test(key)
    ? path + (path ? '.' : '') + key
    : path + '[' + JSON.stringify(key) + ']';
}

/** Preorder, including the root at the empty path.
 * @param {unknown} value @param {(value:unknown,path:string)=>void} visit @returns {void}
 */
function walkJson(value, visit) {
  function walk(item, path, depth) {
    visit(item, path);
    if (!container(item) || depth >= MAX_JSON_DEPTH) return;
    for (const key of Object.keys(item)) {
      walk(item[key], child(path, key, Array.isArray(item)), depth + 1);
    }
  }
  walk(value, '', 0);
}

// Match duplicate identities in occurrence order. New paths address the new
// array, but removed entries still need their original indices.
function matchArray(before, after, oldKeys, keys) {
  const key = ['id', 'key', 'name'].find(field => {
    const hasKey = item => container(item) && Object.hasOwn(item, field) &&
      (typeof item[field] === 'string' || typeof item[field] === 'number');
    return oldKeys.every(k => hasKey(before[k])) && keys.every(k => hasKey(after[k]));
  });
  if (!key) return null;
  const positions = new Map();
  for (let i = oldKeys.length - 1; i >= 0; i--) {
    const k = oldKeys[i];
    const id = before[k][key];
    if (!positions.has(id)) positions.set(id, []);
    positions.get(id).push(k);
  }
  const matches = new Map();
  for (const k of keys) matches.set(k, positions.get(after[k][key])?.pop());
  return matches;
}

/** @param {unknown} before @param {unknown} after @returns {Record<string,string>} */
function diffJson(before, after) {
  const marks = Object.create(null);
  function compare(a, b, oldPath, path, depth) {
    if (a === b) return;
    const array = Array.isArray(a);
    if (!container(a) || !container(b) || array !== Array.isArray(b) || depth >= MAX_JSON_DEPTH) {
      marks[path] = 'modified';
      return;
    }

    const oldKeys = Object.keys(a);
    const keys = Object.keys(b);
    const matches = array && matchArray(a, b, oldKeys, keys);
    const kept = matches && new Set(matches.values());
    for (const k of oldKeys) {
      if (kept ? !kept.has(k) : !Object.hasOwn(b, k)) {
        marks[child(oldPath, k, array)] = 'removed';
      }
    }
    for (const k of keys) {
      const next = child(path, k, array);
      const old = matches ? matches.get(k) : k;
      if (old === undefined || !Object.hasOwn(a, old)) marks[next] = 'added';
      else compare(a[old], b[k], child(oldPath, old, array), next, depth + 1);
    }
  }
  compare(before, after, '', '', 0);
  return marks;
}

return { walkJson, diffJson };
})();

// engine/src/ui/json-view.js
const __vx10 = (function () {
const { h, icon } = __vx1;
const { dataText, plainText, renderLabel, renderRich, sentence } = __vx7;
const { diffJson } = __vx9;
const { getPath } = __vx8;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const pageSize = 50;
const previewLength = 200;
const longString = 2000;
const initialDepth = 3;

function keyPath(path, key) {
  return /^[A-Za-z_$][\w$]*$/.test(key)
    ? path + (path ? '.' : '') + key : path + '[' + JSON.stringify(key) + ']';
}

// A quoted simple key and its dotted spelling identify the same field.
function canonical(path) {
  return path.replace(/\[("(?:[^"\\]|\\.)*"|\d+)\]/g, (segment, key, index) => {
    if (key[0] !== '"') return '[' + Number(key) + ']';
    const name = JSON.parse(key);
    return /^[A-Za-z_$][\w$]*$/.test(name) ? (index ? '.' : '') + name : '[' + JSON.stringify(name) + ']';
  });
}

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function chip(type, value, size) {
  if (type === 'array') return 'array[' + size + ']';
  if (type === 'object') return 'object{' + size + '}';
  if (type === 'number') return Number.isInteger(value) ? 'int' : 'float';
  return type === 'boolean' ? 'bool' : type;
}

// diffJson addresses changed fields by their new indices. Follow its identity
// rule to get the original type even if an array has been reordered.
function annotateTypes(old, value, path, marks) {
  const from = typeOf(old), to = typeOf(value);
  if (from !== to) {
    if (marks[path] === 'modified') marks[path] = { mark: 'transformed', from, to };
    return;
  }
  if (to === 'object') {
    for (const key of Object.keys(value)) {
      if (Object.hasOwn(old, key)) annotateTypes(old[key], value[key], keyPath(path, key), marks);
    }
  } else if (to === 'array') {
    const field = ['id', 'key', 'name'].find(key => {
      const has = item => item != null && Object.hasOwn(item, key) &&
        (typeof item[key] === 'string' || typeof item[key] === 'number');
      return old.every(has) && value.every(has);
    });
    const matching = new Map();
    if (field) {
      for (let i = old.length - 1; i >= 0; i--) {
        const id = old[i][field];
        if (!matching.has(id)) matching.set(id, []);
        matching.get(id).push(old[i]);
      }
    }
    value.forEach((item, i) => {
      const prev = field ? matching.get(item[field])?.pop() : old[i];
      if (prev !== undefined) annotateTypes(prev, item, path + '[' + i + ']', marks);
    });
  }
}

function markName(mark) {
  return typeof mark === 'string' ? mark : mark?.mark;
}

function changes(value, before, explicit, original) {
  // A deletion and an addition may share an index. Compute each side in
  // its own coordinates, keeping deletions on the original side only.
  const marks = before === undefined ? Object.create(null) : diffJson(before, value);
  for (const path of Object.keys(marks)) {
    if (marks[path] === 'removed') delete marks[path];
    else if (original && marks[path] === 'added') marks[path] = 'removed';
  }
  if (before !== undefined) {
    annotateTypes(before, value, '', marks);
    if (original) {
      for (const mark of Object.values(marks)) {
        if (mark.from) [mark.from, mark.to] = [mark.to, mark.from];
      }
    }
  }
  for (const [key, item] of Object.entries(explicit ?? {})) {
    const path = canonical(key);
    if (original && (!['removed', 'rejected'].includes(markName(item)) || getPath(before, path) !== undefined)) continue;
    marks[path] = item;
  }
  return marks;
}

/** Visible preorder only. State is supplied by the caller and is never mutated.
 * @param {unknown} value
 * @param {{marks?:object,before?:unknown,original?:boolean,expanded?:Map<string,boolean>,
 *   limits?:Map<string,number>}} [options]
 * @returns {{rows:object[]}}
 */
function jsonModel(value, { marks, before, original, expanded, limits } = {}) {
  const mapped = changes(value, before, marks, original);
  const rows = [];
  function visit(item, path, depth, key, comma) {
    const type = typeOf(item);
    const array = type === 'array';
    const keys = type === 'object' ? Object.keys(item) : null;
    const size = array ? item.length : keys?.length;
    const detail = mapped[path];
    const row = {
      kind: 'value', path, depth, key, comma, type, chip: chip(type, item, size),
      mark: markName(detail), note: detail?.note, declared: detail?.type,
      from: detail?.from, to: detail?.to, collapsed: false
    };
    rows.push(row);
    if (size === undefined) {
      row.value = item;
      if (type === 'string' && item.length > longString && !expanded?.get(path)) {
        const points = Array.from(item);
        if (points.length > longString) {
          row.value = points.slice(0, previewLength).join('');
          row.collapsed = true;
        }
      }
      return;
    }
    row.size = size;
    row.collapsed = size > 0 && !(expanded?.get(path) ?? depth <= initialDepth);
    if (row.collapsed || !size) return;
    row.comma = false;
    const count = array ? Math.min(size, limits?.get(path) ?? pageSize) : size;
    for (let i = 0; i < count; i++) {
      const name = array ? i : keys[i];
      const child = array ? path + '[' + i + ']' : keyPath(path, name);
      visit(item[name], child, depth + 1, array ? undefined : name, i + 1 < size);
    }
    if (count < size) rows.push({ kind: 'more', path, depth: depth + 1, count, size });
    rows.push({ kind: 'close', path, depth, type, comma });
  }
  visit(value, '', 0, undefined, false);
  return { rows };
}

function changeGlyph(mark, ctx) {
  return h('span', {
    class: 'vx-mark', role: 'img', 'aria-label': ctx.t('mark.' + mark),
    title: ctx.t('mark.' + mark), dataset: { vxChange: mark }
  }, icon(mark));
}

function details(el, row, ctx) {
  if (row.mark) el.prepend(changeGlyph(row.mark, ctx));
  if (row.declared) el.append(h('span', { class: 'vx-chip' }, dataText(row.declared, ctx)));
  if (row.from) el.append(sentence('data.transition', { from: row.from, to: row.to }, ctx));
  if (row.note) el.append(h('div', { class: 'vx-note' }, renderRich(row.note, ctx)));
}

function punct(char) {
  return h('span', null, char);
}

function quoted(el, s, ctx) {
  const escaped = JSON.stringify(s).slice(1, -1);
  el.append(punct('"'), dataText(escaped, ctx), punct('"'));
}

function treeRow(row, ctx, options) {
  const { path, key, kind, depth, type, collapsed } = row;
  const el = h('div', { class: 'vx-json-row', dataset: { vxDepth: depth } });
  if (depth) el.style.paddingInlineStart = depth * 2 + 'ch';
  const close = type === 'array' ? ']' : '}';
  if (kind === 'more' || (type === 'string' && collapsed)) {
    const more = h('button', {
      type: 'button', dataset: { vxAction: 'show-more' },
      onclick: () => options.toggle(row)
    }, ctx.t('data.showmore'));
    if (kind === 'more') {
      el.append(more);
      return el;
    }
    quoted(el, row.value, ctx);
    el.append(more);
  } else if (kind === 'close') el.append(punct(close));
  else if (row.size !== undefined) {
    el.append(punct(type === 'array' ? '[' : '{'));
    if (collapsed) el.append(punct('…'));
    if (collapsed || !row.size) el.append(punct(close));
  } else if (type === 'string') quoted(el, row.value, ctx);
  else el.append(h('span', null, String(row.value)));
  if (row.comma) el.append(punct(','));
  if (kind === 'close') return el;
  el.dataset.vxType = type;
  if (key !== undefined) {
    const label = h('span', { class: 'vx-json-key' });
    quoted(label, key, ctx);
    label.append(punct(':'), ' ');
    el.prepend(label);
  }
  if (row.size) {
    const action = ctx.t(collapsed ? 'data.expand' : 'data.collapse');
    el.prepend(h('button', {
      type: 'button', dataset: { vxAction: 'json-toggle' },
      'aria-expanded': !collapsed, 'aria-label': action + ' ' + plainText(key ?? row.chip, true), title: action,
      onclick: () => options.toggle(row)
    }, icon(collapsed ? 'plus' : 'minus')));
  }
  if (options.types) el.append(h('span', { class: 'vx-chip', dir: 'ltr' }, row.chip));
  if (options.changes) details(el, row, ctx);
  return el;
}

/** @param {{rows:object[]}} model @param {ComponentContext} ctx
 * @param {{types:boolean,changes:boolean,toggle:(row:object)=>void,focus?:object}} options
 * @returns {HTMLElement}
 */
function renderJsonModel(model, ctx, options) {
  const tree = h('div', { class: 'vx-tree', dir: 'ltr' });
  let chunk;
  for (const [i, row] of model.rows.entries()) {
    if (i % pageSize === 0) {
      chunk = h('div', { class: 'vx-json-chunk' });
      tree.append(chunk);
    }
    const el = treeRow(row, ctx, options);
    if (options.focus?.path === row.path && row.kind === 'value') {
      const target = el.querySelector('button') ?? el;
      if (target === el) el.tabIndex = -1;
      options.focus.target = target;
    }
    chunk.append(el);
  }
  return tree;
}

function formats(block, ctx, options) {
  const { value, format } = block;
  const marks = options.changes ? changes(value, block.before, block.marks) : Object.create(null);
  const view = h('div', { dir: 'ltr', class: 'vx-data-' + format });
  function decorate(el, path, item) {
    const mark = marks[path];
    if (mark) details(el, { mark: markName(mark), declared: mark.type, note: mark.note,
      from: mark.from, to: mark.to }, ctx);
    if (options.types) {
      const type = typeOf(item);
      const size = type === 'object' ? Object.keys(item).length : item?.length;
      el.append(h('span', { class: 'vx-chip', dir: 'ltr' }, chip(type, item, size)));
    }
    return el;
  }
  if (format === 'text') {
    view.append(dataText(value, ctx));
    return decorate(view, '', value);
  }
  const limit = options.limits.get('') ?? pageSize;
  const matrix = format === 'matrix';
  const named = matrix && !Array.isArray(value);
  const rows = named ? value.values : value;
  const shown = rows.slice(0, limit);
  if (format === 'tokens') {
    shown.forEach((token, i) => {
      const text = typeof token === 'string' ? token : token.t;
      view.append(decorate(h('div', { class: 'vx-token' }, dataText(text, ctx),
        h('bdi', { dir: 'ltr' }, i)), '[' + i + ']', text));
    });
  } else if (format === 'vector') {
    const max = value.reduce((high, n) => Math.max(high, Math.abs(n)), 0) || 1;
    const output = h('output', { dir: 'ltr' });
    const strip = h('div', { class: 'vx-bars' });
    shown.forEach((n, i) => {
      const label = '[' + i + '] ' + n;
      const show = () => { output.textContent = label; };
      const bar = h('button', {
        type: 'button', title: label, 'aria-label': label,
        dataset: { vxAction: 'vector-value', vxCell: i },
        onclick: show, onfocus: show, onpointerenter: show
      }, h('span', { style: { blockSize: Math.abs(n) / max * 100 + '%' } }));
      strip.append(decorate(h('div', null, bar), '[' + i + ']', n));
    });
    view.append(h('bdi', { dir: 'ltr' }, 'vector[' + value.length + ']'), output, strip);
  } else if (format === 'table' || matrix) {
    const cols = matrix ? (named ? value.cols : rows[0]?.map((_, i) => String(i)) ?? [])
      : Array.from(new Set(rows.flatMap(row => Object.keys(row))));
    const head = h('tr');
    if (matrix) head.append(h('th'));
    for (const name of cols) head.append(h('th', null, dataText(name, ctx)));
    const body = h('tbody');
    const table = h('table', { dir: matrix ? 'ltr' : ctx.dir }, h('thead', null, head), body);
    let scale = 0;
    if (matrix) for (const row of rows) for (const n of row) scale = Math.max(scale, Math.abs(n));
    shown.forEach((row, i) => {
      const tr = h('tr');
      if (matrix) tr.append(h('th', null, dataText(named ? value.rows[i] : String(i), ctx)));
      const base = (named ? 'values' : '') + '[' + i + ']';
      cols.forEach((name, j) => {
        const key = matrix ? j : name;
        const cell = h('td', { dataset: { vxCell: i + '.' + j } });
        if (Object.hasOwn(row, key)) {
          const item = row[key];
          if (matrix) {
            const weight = scale ? Math.abs(item) / scale * 30 : 0;
            cell.dataset.vxSign = item < 0 ? 'negative' : 'positive';
            cell.style.setProperty('--vx-heat', weight + '%');
          }
          cell.append(dataText(String(item), ctx));
          decorate(cell, matrix ? base + '[' + j + ']' : keyPath(base, name), item);
        }
        tr.append(cell);
      });
      if (!matrix && tr.firstChild && marks[base]) {
        const mark = marks[base];
        details(tr.firstChild, { mark: markName(mark), declared: mark.type, note: mark.note }, ctx);
      }
      body.append(tr);
    });
    view.append(table);
  }
  if (shown.length < rows.length) view.append(h('button', {
    type: 'button', dataset: { vxAction: 'show-more' },
    onclick: () => options.toggle({ kind: 'more', path: '', count: limit })
  }, ctx.t('data.showmore')));
  return view;
}

/** @param {object} block A data panel or JSON block, optionally with a comparison base
 * @param {ComponentContext} ctx @param {{original?:boolean}} [side] @returns {HTMLElement}
 */
function renderJson(block, ctx, { original = false } = {}) {
  const { value, format = 'json', before, marks } = block;
  const root = h('section', { class: 'vx-json', dir: 'ltr', dataset: { vxFormat: format } });
  const toolbar = h('div', { class: 'vx-toolbar', dir: ctx.dir });
  if (block.title) toolbar.append(h('h3', null, renderLabel(block.title, ctx)));
  const body = h('div', { class: 'vx-scroll', dir: 'ltr' });
  const expanded = new Map(), limits = new Map();
  const state = { changes: true, types: false, expanded, limits, toggle };
  function toggle(row) {
    if (row.kind === 'more') limits.set(row.path, row.count + pageSize);
    else expanded.set(row.path, row.collapsed);
    state.focus = { path: row.kind === 'more' ? row.path + '[' + row.count + ']' : row.path };
    draw();
    const focus = state.focus.target ?? body.querySelector('[data-vx-action="show-more"]') ?? body;
    if (focus === body) body.tabIndex = -1;
    focus.focus({ preventScroll: true });
    state.focus = null;
  }
  function control(key, field, active) {
    const button = h('button', {
      type: 'button', dataset: { vxAction: key },
      onclick() {
        state[field] = active ?? !state[field];
        draw();
      }
    }, ctx.t('data.' + key));
    toolbar.append(button);
    return button;
  }
  const changesButton = control('changes', 'changes', true);
  const plain = control('plain', 'changes', false);
  const types = control('types', 'types');
  function draw() {
    changesButton.setAttribute('aria-pressed', String(state.changes));
    plain.setAttribute('aria-pressed', String(!state.changes));
    types.setAttribute('aria-pressed', String(state.types));
    if (format === 'json') {
      const model = jsonModel(value, { before, marks, expanded, limits, original });
      body.replaceChildren(renderJsonModel(model, ctx, state));
    } else body.replaceChildren(formats(block, ctx, state));
  }
  root.append(toolbar, body);
  draw();
  return root;
}

return { jsonModel, renderJsonModel, renderJson };
})();

// engine/src/shared/langmap.js
const __vx11 = (function () {
// Keys include the leading dot. An absent extension defaults to "text".
// A null grammar means plain text, as does an unknown language.
const LANG_BY_EXT = new Map();
const GRAMMAR_BY_LANG = new Map();

function language(lang, extensions, aliases = [], grammar = lang) {
  for (const ext of extensions) LANG_BY_EXT.set('.' + ext, lang);
  GRAMMAR_BY_LANG.set(lang, grammar);
  for (const alias of aliases) GRAMMAR_BY_LANG.set(alias, grammar);
}

language('markup', ['html', 'htm', 'xml', 'svg'], ['html', 'xml', 'svg']);
language('css', ['css']);
language('javascript', ['js', 'mjs', 'cjs', 'jsx'], ['js', 'jsx', 'mjs', 'cjs']);
language('typescript', ['ts', 'tsx', 'mts', 'cts'], ['ts', 'tsx']);
language('python', ['py'], ['py']);
language('bash', ['sh', 'bash', 'zsh'], ['sh', 'shell', 'zsh']);
language('json', ['json']);
language('sql', ['sql']);
language('go', ['go']);
language('rust', ['rs'], ['rs']);
language('java', ['java']);
language('c', ['c', 'h']);
language('cpp', ['cpp', 'cc', 'cxx', 'hpp', 'hh'], ['c++']);
language('yaml', ['yaml', 'yml'], ['yml']);
language('markdown', ['md'], ['md']);
language('diff', ['diff', 'patch'], ['patch']);
language('dart', ['dart'], [], 'clike');
language('kotlin', ['kt', 'kts'], ['kt'], 'clike');
language('swift', ['swift'], [], 'clike');
language('csharp', ['cs'], ['cs', 'c#'], 'clike');
language('php', ['php'], [], 'clike');
language('ruby', ['rb'], ['rb'], 'clike');
language('clike', []);
language('pseudo', []);
language('text', ['txt'], ['plain', 'txt'], null);

return { LANG_BY_EXT, GRAMMAR_BY_LANG };
})();

// engine/src/ui/code-view.js
const __vx12 = (function () {
const { h, icon } = __vx1;
const { dataText, renderLabel, renderLink, sentence, visibleText } = __vx7;
const { GRAMMAR_BY_LANG, LANG_BY_EXT } = __vx11;
const { MAX_SOURCE_LINE } = __vx2;
const { parseRef, refLines } = __vx4;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const pseudo = {
  comment: /(?:\/\/|#).*/,
  string: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/,
  keyword: /\b(?:if|then|else|elif|end|for|each|in|to|downto|step|while|do|repeat|until|return|function|procedure|algorithm|input|output|let|set|swap|and|or|not|break|continue)\b/i,
  boolean: /\b(?:true|false|null|nil|none)\b/i,
  number: /\b\d+(?:\.\d+)?\b/,
  function: /\b[A-Za-z_]\w*(?=\s*\()/,
  operator: /<-|:=|==|!=|<=|>=|[-+*\/%=<>]/,
  punctuation: /[()[\]{},;:.]/
};

const classes = new Map();
for (const group of [
  'comment prolog doctype cdata shebang hashbang',
  'string char template-string triple-quoted-string raw-string attr-value url regex',
  'number', 'keyword atrule directive important', 'literal boolean null constant symbol',
  'function function-definition function-name macro decorator annotation',
  'type class-name builtin tag namespace type-definition',
  'property attr-name key variable parameter selector', 'punctuation operator'
]) {
  const [name, ...types] = group.split(' ');
  if (name !== 'literal' && name !== 'type') classes.set(name, name);
  for (const type of types) classes.set(type, name);
}

function grammarName(lang, path) {
  const language = lang ?? LANG_BY_EXT.get(path?.match(/\.[^./]+$/)?.[0].toLowerCase());
  return GRAMMAR_BY_LANG.get(language);
}

// Split after tokenization so multiline comments and nested tokens retain their scopes.
function tokenLines(stream, ctx) {
  const lines = [[]];
  for (const token of stream) {
    if (typeof token === 'string') {
      token.split('\n').forEach((s, i) => {
        if (i) lines.push([]);
        lines.at(-1).push(...visibleText(s, ctx));
      });
      continue;
    }
    const aliases = Array.isArray(token.alias) ? token.alias : [token.alias];
    const color = classes.get(token.type) ?? classes.get(aliases.find(name => classes.has(name)));
    const props = { dataset: { vxToken: color ?? token.type } };
    if (color) props.class = 'vx-tok-' + color;
    if (color === 'comment' || color === 'string') props.dir = 'ltr';
    const children = tokenLines(Array.isArray(token.content) ? token.content : [token.content], ctx);
    children.forEach((line, i) => {
      if (i) lines.push([]);
      lines.at(-1).push(h('span', props, ...line));
    });
  }
  return lines;
}

/** Tokenize contiguous lines from an excerpt or a diff hunk.
 * @param {string[]} lines @param {string} lang @param {string} path
 * @param {ComponentContext} ctx @returns {Array<Array<Node|string>>}
 */
function colorLines(lines, lang, path, ctx) {
  const prism = globalThis.Prism;
  const name = grammarName(lang, path);
  if (prism) prism.manual = true;
  const grammar = name === 'pseudo' ? pseudo : name && prism?.languages?.[name];
  if (grammar && prism?.tokenize && lines.length && lines.every(s => s.length <= MAX_SOURCE_LINE)) {
    try {
      const rows = tokenLines(prism.tokenize(lines.join('\n'), grammar), ctx);
      if (rows.length === lines.length) return rows;
    } catch {
      // A failed tokenizer must never take the underlying excerpt away.
    }
  }
  return lines.map(s => visibleText(s, ctx));
}

function excerpt(block, ctx) {
  const ref = parseRef(block.ref);
  const { sources, rendered } = ctx.doc;
  const source = ref && sources && Object.hasOwn(sources, ref.src) ? sources[ref.src] : block;
  const { path, cite } = source;
  const record = ref && path && Object.hasOwn(rendered.sources, ref.src) ? rendered.sources[ref.src] : null;
  let origin, lines = [];
  if (cite) origin = 'cite';
  else if (path || (ref && source === block)) {
    origin = record?.origin ?? 'missing';
    if (origin === 'disk' || origin === 'snapshot') lines = record.lines;
  } else {
    origin = 'inline';
    lines = source.code.replace(/\r?\n$/, '').split(/\r?\n/).map((s, i) => ({ n: i + 1, s }));
  }
  const range = ref && (ref.lines || source.lines) && refLines(block.ref, source);
  const highlights = new Set(block.highlight);
  return {
    lines, origin, path, cite, lang: source.lang, truncated: record?.truncated,
    highlight: n => highlights.has(n) || Boolean(range && n >= range[0] && n <= range[1])
  };
}

function header(data, ctx) {
  const { path, origin, cite, lang } = data;
  const el = h('header', { class: 'vx-toolbar', dir: ctx.dir });
  if (path) {
    const copy = h('button', {
      type: 'button', dataset: { vxAction: 'copy-path' },
      async onclick() {
        try {
          await copy.ownerDocument.defaultView.navigator.clipboard.writeText(path);
          copy.textContent = ctx.t('code.copied');
        } catch {
          const selection = copy.ownerDocument.getSelection();
          selection?.selectAllChildren(label);
        }
      }
    }, ctx.t('code.copy'));
    const label = h('bdi', { dir: 'ltr' }, ...visibleText(path, ctx));
    el.append(label, copy);
  }
  const sha = ctx.doc.rendered?.repo?.commit;
  el.append(origin === 'disk' && sha
    ? sentence('origin.disk.commit', { sha: sha.slice(0, 7) }, ctx)
    : h('span', null, ctx.t('origin.' + origin)));
  if (cite) {
    const title = dataText(cite.title, ctx);
    el.append(cite.url ? renderLink(cite.url, title, ctx, true) : title);
    for (const field of [cite.author, cite.year, cite.section]) {
      if (field != null) el.append(dataText(String(field), ctx));
    }
  } else if (grammarName(lang, path) === 'clike' && lang !== 'clike') {
    el.append(h('span', null, ctx.t('origin.approx')));
  }
  return el;
}

function gap() {
  return h('div', { class: 'vx-gap', dataset: { vxGap: '' } }, icon('more'));
}

/** @param {object} block Inline code or a source reference
 * @param {ComponentContext} ctx @param {{compact?:boolean,reference?:boolean}} [options]
 * @returns {HTMLElement}
 */
function renderCode(block, ctx, { compact = false, reference = false } = {}) {
  const data = excerpt(block, ctx);
  const { lines, path, highlight } = data;
  const root = h('section', { class: 'vx-code', dir: 'ltr', dataset: { vxCode: data.origin } });
  if (reference) root.append(h('h3', { dir: ctx.dir }, ctx.t('origin.reference')));
  else {
    if (block.title) root.append(h('h3', { dir: ctx.dir }, renderLabel(block.title, ctx)));
    root.append(header(data, ctx));
  }
  if (!lines.length) return root;
  const body = h('div', { class: 'vx-scroll', dir: 'ltr' });
  root.append(body);
  const lang = lines.some(line => line.s.length > MAX_SOURCE_LINE) ? 'text' : data.lang;
  const diff = grammarName(data.lang, path) === 'diff';
  function draw(rows) {
    const pre = h('pre', { dir: 'ltr' });
    let i = 0;
    while (i < rows.length) {
      const first = i++;
      while (i < rows.length && rows[i].n === rows[i - 1].n + 1) i++;
      if (first) pre.append(gap());
      const group = rows.slice(first, i);
      const texts = group.map(({ n, s }) => n === 1 ? s.replace(/^\ufeff/, '') : s);
      const colored = colorLines(texts, lang, path, ctx);
      group.forEach(({ n }, index) => {
        const change = diff && !/^(\+\+\+|---)(\s|$)/.test(texts[index]) ? texts[index][0] : '';
        const mark = change === '+' ? 'added' : change === '-' ? 'removed' : '';
        pre.append(h('div', {
          class: 'vx-code-line', dataset: { vxLine: n, vxActive: highlight(n), vxChange: mark }
        }, h('bdi', { dir: 'ltr', class: 'vx-gutter' }, n, mark && icon(mark)),
        h('bdi', { dir: 'ltr' }, ...colored[index])));
      });
    }
    if (data.truncated) pre.append(gap());
    body.replaceChildren(pre);
  }
  const short = compact ? lines.filter(({ n }) => [-2, -1, 0, 1, 2].some(d => highlight(n + d))) : [];
  if (short.length && short.length < lines.length) {
    const expand = h('button', {
      type: 'button', dataset: { vxAction: 'code-expand' },
      onclick() {
        draw(lines);
        expand.remove();
        body.tabIndex = -1;
        body.focus();
      }
    }, ctx.t('code.expand'));
    root.append(expand);
    draw(short);
  } else draw(lines);
  return root;
}

return { colorLines, renderCode };
})();

// engine/src/shared/shapes.js
const __vx13 = (function () {
const C = __vx2;
const { ID_RE } = __vx3;

// Field order is also the print order. Strings refer to other named shapes.
/** @param {object} fields @param {string} [required] @param {object} [aliases] @returns {object} */
function object(fields, required = '', aliases = {}) {
  return { kind: 'object', fields, required: required ? required.split(' ') : [], aliases };
}

/** @param {object|string} items @param {number} [max] @param {number} [min] @returns {object} */
function array(items, max, min) {
  return { kind: 'array', items, max, min };
}

/** @param {string} values @returns {object} */
function enumeration(values) {
  return { kind: 'enum', values: values.split(' ') };
}

const dict = (items, keys, max) => ({ kind: 'dict', items, keys, max });
const tuple = (...items) => ({ kind: 'tuple', items });
const union = (...items) => ({ kind: 'union', items });
const number = (min, max, integer = false) => ({ kind: 'number', min, max, integer });
const integer = (min, max) => number(min, max, true);
const string = (max, pattern, code = 'E007') => ({ kind: 'string', max, pattern, code });
const repeat = (pattern, n) => new RegExp('^' + pattern + '{1,' + n + '}$');
const outcome = enumeration('ok error warn wait retry skip info');
const lang = enumeration('ar en');
const stepKind = enumeration('request response event query store schedule render compute decision');
const format = enumeration('json text table tokens vector matrix');
const nameAliases = { label: 'name', title: 'name' };
const titleAliases = { name: 'title', label: 'title' };
const labelAliases = { name: 'label', title: 'label' };
const textAliases = { description: 'text', desc: 'text' };
const line = integer(C.FIRST_LINE);
const index = integer(C.MIN_INDEX);
const range = tuple(line, line);
const code = string(C.MAX_INLINE_CHARS, undefined, 'E006');
const options = array('Text', C.MAX_QUIZ_OPTIONS, C.MIN_QUIZ_OPTIONS);
const quiz = { q: 'Text', options, answer: index, why: 'Text' };
const blocks = array('Block', C.MAX_BLOCKS);
const height = integer(C.MIN_HEIGHT, C.MAX_HEIGHT);
const inputs = array('Input', C.MAX_INPUTS);
const values = dict('Json', 'Variable', C.MAX_INPUTS);
const vars = dict('Json', 'Variable', C.MAX_WATCH);
const key = string(C.MAX_VARIABLE, repeat('[A-Za-z0-9_.-]', C.MAX_VARIABLE));
const count = integer(C.MIN_DIFF_COUNT);
const shortText = string(C.MAX_LOG_LINE, undefined, 'E006');

const SHAPES = {
  Document: object({
    vx: { kind: 'const', value: 1 }, meta: 'Meta',
    entities: dict('Entity', 'Id', C.MAX_ENTITIES), sources: dict('Source', 'Id', C.MAX_SOURCES),
    flows: dict('Flow', 'Id', C.MAX_FLOWS), views: array('View', C.MAX_VIEWS, C.MIN_VIEWS),
    tour: 'Tour', glossary: array('Glossary', C.MAX_GLOSSARY), legend: array('Legend', C.MAX_LEGEND),
    rendered: 'Rendered'
  }, 'vx meta views'),
  Meta: object({
    title: 'Label', subtitle: 'Label', subject: 'FileName', project: 'FileName', lang, langs: array(lang),
    modes: array(enumeration('overview deep flow architecture interactive debug compare changes teach algorithm data what-if quick')),
    complexity: enumeration('low medium high'), basis: 'Basis', summary: 'Text',
    frame: object({ what: 'Text', does: 'Text', solves: 'Text', why: 'Text', fits: 'Text' }, 'what does'),
    objectives: array('Text'), analogy: object({ text: 'Text', limits: 'Text' }, 'text limits'),
    caveats: array('Text'), consulted: array('Path')
  }, 'title'),
  Glossary: object({ id: 'Id', term: 'String', def: 'Text', aka: array('String') }, 'term def',
    { definition: 'def', description: 'def', text: 'def' }),
  Legend: object({ key: 'Id', label: 'Label', hue: enumeration('blue purple orange green red cyan gray yellow pink teal'),
    icon: 'BuiltinKind' }, 'key label hue'),
  Id: string(C.MAX_ID, ID_RE),
  ScenarioId: string(C.MAX_SCENARIO_ID, ID_RE),
  ViewId: string(C.MAX_VIEW_ID, ID_RE),
  Variable: string(C.MAX_VARIABLE, /^[A-Za-z_]\w*$/),
  StepId: string(C.MAX_ID, ID_RE),
  FileName: string(undefined, /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u, 'E058'),
  Path: string(C.MAX_PATH, undefined, 'E052'),
  String: string(), Number: number(), Boolean: { kind: 'boolean' }, Null: { kind: 'null' },
  Json: { kind: 'json' }, Expr: string(C.MAX_EXPR, undefined, 'E044'),
  Label: { kind: 'text', max: C.MAX_LABEL }, Text: { kind: 'text', max: C.MAX_TEXT },
  Basis: enumeration('illustrative code-derived runtime recorded hypothetical conceptual proposed'),
  Status: enumeration('verified inferred illustrative conceptual proposed hypothetical measured assumed unknown missing'),
  BuiltinKind: enumeration('actor ui client service process function worker model agent tool auth decision store data cache queue file event external network note concept state start end success error'),
  Kind: string(C.MAX_ID, ID_RE),
  Lang: string(C.MAX_LANG, repeat('[a-z0-9+#-]', C.MAX_LANG)),
  Ref: union('String', object({ src: 'Id', lines: union(line, range) }, 'src')),
  Refs: union('Ref', array('Ref')),
  Origin: object({ text: 'Text', refs: 'Refs', command: 'String' }, 'text'),
  Entity: object({
    name: 'Label', kind: 'Kind', icon: 'BuiltinKind', sub: 'Label', summary: 'Text', does: 'Text', why: 'Text',
    receives: union('Text', array('Text')), produces: union('Text', array('Text')), dependsOn: array('Id'),
    tags: array('String'), files: array('Path'), refs: 'Refs', status: 'Status', note: 'Text',
    details: blocks, advanced: blocks, drill: 'Id'
  }, 'name', { ...nameAliases, description: 'summary', desc: 'summary', text: 'summary' }),
  Source: object({
    path: 'Path', code, cite: 'Cite', lines: range, expect: string(C.MAX_EXPECT, undefined, 'E006'),
    optional: 'Boolean', lang: 'Lang', symbol: 'String', note: 'Text'
  }),
  Cite: object({ title: 'String', author: 'String', year: integer(C.MIN_YEAR, C.MAX_YEAR),
    url: 'External', section: 'String' }, 'title'),
  External: string(), Link: string(),
  Flow: object({
    title: 'Label', basis: 'Basis', origin: 'Origin', inputs, select: array('Rule', C.MAX_SELECT_RULES),
    watch: array('Watch', C.MAX_WATCH), scenarios: array('Scenario', C.MAX_SCENARIOS, C.MIN_SCENARIOS)
  }, 'scenarios', { params: 'inputs' }),
  Rule: object({ when: 'Expr', use: 'Id', because: 'Text' }, 'use'),
  Watch: object({ id: 'Variable', label: 'Label', init: 'Json', unit: 'String', type: 'String', at: 'Id' }, 'id'),
  Scenario: object({
    id: 'ScenarioId', title: 'Label', outcome: enumeration('success failure partial neutral'), desc: 'Text',
    basis: 'Basis', origin: 'Origin', given: values, when: 'Expr', because: 'Text',
    extends: 'Id', upto: 'Id', init: object({ set: vars, badge: dict('Label', 'Id') }),
    failure: object({ step: 'Id', state: enumeration('confirmed suspected'), cause: 'Text', affected: array('Id') }, 'state'),
    steps: array('StepOrUse', C.MAX_STEPS)
  }, 'id title steps', { ...titleAliases, description: 'desc', text: 'desc', summary: 'desc' }),
  StepOrUse: union('Step', 'Use'),
  Use: object({ use: 'Id', from: 'Id', upto: 'Id' }, 'use'),
  Step: object({
    id: 'StepId', from: 'Id', to: 'Id', at: 'Id', via: 'Id', label: 'Label', text: 'Text',
    kind: stepKind, outcome, status: 'Status', attempt: union(integer(C.MIN_ATTEMPT, C.MAX_ATTEMPT), 'String'),
    when: 'Expr', data: 'Json', in: 'Json', out: 'Json', format, marks: 'Marks', channel: key,
    against: 'Id', set: vars, unset: array('Variable'), badge: dict(union('Label', 'Null'), 'Id'),
    calc: array('Calc'), decision: 'Decision', refs: 'Refs', par: key, async: 'Boolean',
    focus: array('Id'), dur: union(number(C.MIN_DURATION, C.MAX_DURATION), 'String'), blocks, predict: 'Predict'
  }, 'label', { ...labelAliases, ...textAliases }),
  Calc: object({ label: 'Label', expr: 'Expr', show: 'String', value: 'Json', unit: 'String' }),
  Decision: object({ q: 'Label', a: 'Label', options: array('DecisionOption') }, 'q a'),
  DecisionOption: union('Label', object({ label: 'Label', to: 'Id' }, 'label')),
  Predict: object(quiz, 'q options answer'),
  Input: object({
    id: 'Variable', label: 'Label', type: enumeration('number range text toggle select list'), value: 'Json',
    min: 'Number', max: 'Number', step: { ...number(), exclusiveMin: C.MIN_STEP_EXCLUSIVE }, unit: 'String',
    options: array(object({ value: union('String', 'Number', 'Boolean'), label: 'Label' }, 'value label'),
      C.MAX_OPTIONS, C.MIN_OPTIONS),
    itemType: enumeration('number string'), maxItems: integer(C.MIN_ITEMS, C.MAX_ITEMS),
    maxLength: integer(C.MIN_INPUT_LENGTH, C.MAX_INPUT_LENGTH), validate: 'Expr', error: 'Text',
    help: 'Text', target: 'Id', apply: enumeration('live restart')
  }, 'id label type value', labelAliases),
  ViewBase: object({
    id: 'ViewId', type: 'String', title: 'Label', level: integer(C.MIN_LEVEL, C.MAX_LEVEL), intro: 'Text',
    basis: 'Basis', notes: blocks, hidden: 'Boolean', parent: 'Id'
  }, 'id type title', titleAliases),
  Tour: object({ title: 'Label', autostart: 'Boolean', stops: array('Stop', C.MAX_STOPS, C.MIN_STOPS) }, 'stops'),
  Stop: object({
    view: 'Id', title: 'Label', text: 'Text', focus: array('Id'),
    at: object({ scenario: 'Id', step: 'String', frame: union(index,
      object({ event: 'String', nth: integer(C.MIN_FRAME_NTH) }, 'event')), values }),
    play: 'Boolean', example: 'Block', predict: 'Predict'
  }, 'view title text', { ...titleAliases, ...textAliases }),

  Marks: dict(union('Mark', object({ mark: 'Mark', note: 'Text', type: 'String' }, 'mark'))),
  Mark: enumeration('added removed modified transformed rejected masked'),
  Card: object({ title: 'Label', text: 'Text', kind: 'Kind', link: 'Link', status: 'Status' }, 'title',
    { ...titleAliases, ...textAliases }),
  Hypothesis: object({ claim: 'Text', state: enumeration('confirmed suspected ruled-out untested'),
    for: array('Text'), against: array('Text'), refs: 'Refs' }, 'claim state'),
  Mml: union(object({ text: 'String' }, 'text'), object({
    tag: enumeration('math mrow mi mn mo mtext mspace mfrac msqrt mroot msup msub msubsup munder mover munderover mtable mtr mtd mstyle mpadded mphantom menclose semantics annotation'),
    attrs: object({ mathvariant: 'String', display: 'String', displaystyle: 'String', scriptlevel: 'String',
      lspace: 'String', rspace: 'String', stretchy: 'String', fence: 'String', separator: 'String',
      columnalign: 'String', class: string(undefined, /^tml-[a-zA-Z0-9_-]+(?: tml-[a-zA-Z0-9_-]+)*$/) }),
    children: array('Mml')
  }, 'tag attrs children')),
  Rendered: object({
    docId: 'String', created: 'String', generator: 'String',
    repo: object({ branch: union('String', 'Null'), commit: union('String', 'Null'), dirty: 'Boolean' }, 'branch commit dirty'),
    sources: dict('RenderedSource', 'Id', C.MAX_SOURCES), diffs: dict('RenderedDiff', 'Id'),
    missingFiles: array('Path'), redactions: array(object({ rule: 'String', count }, 'rule count')),
    code: dict('String', 'Path', C.MAX_CODE_FILES), externalLinks: 'Boolean'
  }, 'docId created generator sources'),
  RenderedSource: union(object({ origin: enumeration('missing') }, 'origin'), object({
    origin: enumeration('disk snapshot'), lines: array(object({ n: line, s: string(C.MAX_SOURCE_LINE) }, 'n s'), C.MAX_EXCERPT_LINES),
    startLine: count, endLine: count, totalLines: count, truncated: 'Boolean',
    excerptSha256: 'String', checked: 'Boolean'
  }, 'origin lines startLine endLine totalLines truncated excerptSha256 checked')),
  RenderedDiff: object({ mode: enumeration('working staged range commit'), base: 'String', head: 'String',
    scope: object({ changed: count, shown: count }, 'changed shown'), files: array('FileDiff') }, 'mode scope files'),
  FileDiff: object({ path: 'Path', oldPath: 'Path', status: enumeration('added modified deleted renamed'),
    lang: 'Lang', binary: 'Boolean', truncated: 'Boolean', stats: object({ added: count, removed: count }, 'added removed'),
    hunks: array(object({ header: 'String', lines: array(object({ t: { kind: 'enum', values: [' ', '+', '-'] },
      old: count, new: count, s: 'String' }, 't s'), C.MAX_DIFF_LINES) }, 'header lines')),
    untracked: { kind: 'const', value: true }, withheld: { kind: 'const', value: true },
    skipped: enumeration('denied E052 E056')
  }, 'path status')
};

function block(t, fields, required, aliases) {
  return object({ t: { kind: 'const', value: t }, ...fields }, required ? 't ' + required : 't', aliases);
}

const BLOCKS = {
  h: block('h', { text: 'Label' }, 'text'),
  p: block('p', { text: 'Text' }, 'text'),
  list: block('list', { items: array('Text'), ordered: 'Boolean' }, 'items'),
  callout: block('callout', { tone: enumeration('info tip warn danger analogy model question conflict'),
    title: 'Label', text: 'Text', limits: 'Text', refs: 'Refs' }, 'tone text', textAliases),
  kv: block('kv', { rows: array(tuple('Label', 'Text'), C.MAX_TABLE_ROWS) }, 'rows'),
  table: block('table', { head: array('Label', C.MAX_TABLE_COLUMNS),
    rows: array(array('Text', C.MAX_TABLE_COLUMNS), C.MAX_TABLE_ROWS) }, 'head rows'),
  code: block('code', { ref: 'Ref', code, lang: 'Lang', highlight: array(line), title: 'Label' }, ''),
  json: block('json', { value: 'Json', title: 'Label', marks: 'Marks', format }, 'value'),
  diff: block('diff', { before: 'Json', after: 'Json', title: 'Label', marks: 'Marks', labels: tuple('Label', 'Label') }, 'before after'),
  log: block('log', { lines: array(union(shortText, object({ text: shortText, level: enumeration('info warn error debug'),
    highlight: 'Boolean' }, 'text')), C.MAX_LOG_LINES), title: 'Label', basis: 'Basis', origin: 'Origin' }, 'lines basis'),
  trace: block('trace', { error: 'String', frames: array(object({ fn: 'String', ref: 'Ref', at: 'String',
    ours: 'Boolean' }, 'fn'), C.MAX_TRACE_FRAMES), title: 'Label', basis: 'Basis', origin: 'Origin' }, 'error frames basis'),
  steps: block('steps', { title: 'Label', items: array('Text') }, 'items'),
  proscons: block('proscons', { pros: array('Text'), cons: array('Text'), title: 'Label' }, 'pros cons'),
  cards: block('cards', { items: array('Card') }, 'items'),
  hypotheses: block('hypotheses', { items: array('Hypothesis') }, 'items'),
  quiz: block('quiz', quiz, 'q options answer'),
  formula: block('formula', { tex: string(C.MAX_TEX, undefined, 'E006'), text: 'Text', mml: 'Mml' }, 'tex'),
  figure: block('figure', { view: 'Id', height }, 'view')
};

/** @param {unknown} item @param {string} key @returns {any} */
function own(item, key) {
  return item != null && typeof key === 'string' && Object.hasOwn(item, key) ? item[key] : undefined;
}

/** @param {unknown} value @returns {boolean} */
function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** @param {unknown} value @returns {Array} */
function list(value) {
  return Array.isArray(value) ? value : [];
}

/** @param {object|Map} schemas @param {string} type @returns {object|undefined} */
function registered(schemas, type) {
  return schemas instanceof Map ? schemas.get(type) : own(schemas, type);
}

/** @param {object|Map} schemas @returns {string[]} */
function typesOf(schemas) {
  return schemas instanceof Map ? [...schemas.keys()] : Object.keys(schemas ?? {});
}

/** Resolve tagged unions before traversing their fields. @param {object|string} spec
 * @param {any} value @param {object|Map} [schemas] @returns {object|string|undefined}
 */
function describe(spec, value, schemas) {
  if (spec === 'Block') return own(BLOCKS, own(value, 't'));
  if (spec === 'View') return registered(schemas, own(value, 'type'))?.shape;
  if (spec === 'StepOrUse') return own(value, 'use') === undefined ? SHAPES.Step : SHAPES.Use;
  const shape = typeof spec === 'string' ? own(SHAPES, spec) : spec;
  if (shape?.kind !== 'union') return shape;
  if (spec === 'RenderedSource') return shape.items[own(value, 'origin') === 'missing' ? 0 : 1];
  if (spec === 'Mml') return shape.items[own(value, 'text') !== undefined ? 0 : 1];
  if (spec === 'DecisionOption') return shape.items[own(value, 'label') !== undefined ? 1 : 0];
  for (const part of shape.items) {
    const option = describe(part, value, schemas);
    const kind = option?.kind;
    if ((kind === 'text' && (record(value) || typeof value === 'string')) ||
        (kind === 'enum' && typeof value === 'string') ||
        (Array.isArray(value) && (kind === 'tuple' || kind === 'array')) ||
        (value === null ? kind === 'null' : !Array.isArray(value) && kind === typeof value)) return part;
  }
  return shape.items[0];
}

return { object, array, enumeration, SHAPES, BLOCKS, own, record, list, registered, typesOf, describe };
})();

// engine/src/shared/inputs.js
const __vx14 = (function () {
const { MIN_ITEMS, MAX_ITEMS, DEFAULT_ITEMS, MIN_INPUT_LENGTH, MAX_INPUT_LENGTH, DEFAULT_TEXT_LENGTH, DEFAULT_ITEM_LENGTH, MIN_OPTIONS, MAX_OPTIONS, MIN_STEP_EXCLUSIVE } = __vx2;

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

// engine/src/shared/flow.js
const __vx15 = (function () {
const { MAX_SCENARIOS, MAX_STEPS, MIN_STEPS, MAX_SELECT_RULES, MIN_DURATION, MAX_DURATION, DEFAULT_DURATION, MIN_ATTEMPT, MAX_ATTEMPT, FIRST_ORDINAL } = __vx2;
const { isId, stepId, edgeKey } = __vx3;
const { defaultsOf, overlay } = __vx14;
const { parseExpr, evalExpr, renderTemplates } = __vx6;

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
function expandScenario(flow, scenarioId) {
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
function beatsOf(steps) {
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
function rulesOf(flow) {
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
function select(flow, inputs) {
  const errors = [];
  return withErrors(choose(flow, inputs, errors), errors);
}

/** @typedef {{mode:string,scenarioId:string,inputs:object,errors?:object[]}} Cursor */
/** @param {object} flow @param {{scenario?:string}} [options] @returns {Cursor} */
function startCursor(flow, options = {}) {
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
function pickScenario(flow, cursor, scenarioId) {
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
function resolve(flow, scenarioId, inputs) {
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
function landing(prev, next, oldPos) {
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
function positionOfStep(resolution, expanded, stepId) {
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



return { expandScenario, beatsOf, rulesOf, select, startCursor, pickScenario, resolve, landing, positionOfStep, ["beatOfStep"]: positionOfStep };
})();

// engine/src/shared/evidence.js
const __vx16 = (function () {
const { parseRef } = __vx4;

function own(obj, key) {
  return obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function list(obj, key) {
  const value = own(obj, key);
  return Array.isArray(value) ? value : [];
}

/** @param {object} doc @param {{scenario?:object,flow?:object,view?:object}} [context]
 * @returns {string|null}
 */
function effectiveBasis(doc, context = {}) {
  const view = own(context, 'view');
  const algorithm = own(view, 'type') === 'algorithm' && own(view, 'algo') != null;
  return own(own(context, 'scenario'), 'basis') ?? own(own(context, 'flow'), 'basis') ??
    own(view, 'basis') ?? (algorithm ? 'conceptual' : own(own(doc, 'meta'), 'basis')) ?? null;
}

/** @param {string|null} basis @param {boolean} hasDiskRef @returns {string|null} */
function defaultStatus(basis, hasDiskRef) {
  switch (basis) {
    case 'code-derived': return hasDiskRef ? 'verified' : 'inferred';
    case 'runtime': case 'recorded': return 'verified';
    case 'illustrative': case 'conceptual': case 'hypothetical': case 'proposed': return basis;
    default: return null;
  }
}

/** Count status-bearing elements once where written, excluding arbitrary payloads.
 * @param {object} doc @returns {Record<string,number>}
 */
function evidenceCounts(doc) {
  const counts = Object.create(null);
  const sources = own(own(doc, 'rendered'), 'sources');
  const entities = own(doc, 'entities');
  const basis = effectiveBasis(doc);

  function diskRef(ref) {
    const src = typeof ref === 'string' ? parseRef(ref)?.src : own(ref, 'src');
    return typeof src === 'string' && own(own(sources, src), 'origin') === 'disk';
  }

  function count(item, inherited) {
    if (!item || typeof item !== 'object') return;
    const refs = own(item, 'refs');
    const status = own(item, 'status') ?? defaultStatus(inherited,
      Array.isArray(refs) ? refs.some(diskRef) : diskRef(refs));
    if (typeof status === 'string') counts[status] = (counts[status] ?? 0) + 1;
  }

  function cards(blocks, inherited) {
    for (const block of blocks) {
      if (own(block, 't') !== 'cards') continue;
      for (const card of list(block, 'items')) count(card, inherited);
    }
  }

  for (const entity of Object.values(entities ?? {})) {
    count(entity, basis);
    cards(list(entity, 'details'), basis);
    cards(list(entity, 'advanced'), basis);
  }
  for (const flow of Object.values(own(doc, 'flows') ?? {})) {
    for (const scenario of list(flow, 'scenarios')) {
      const current = effectiveBasis(doc, { flow, scenario });
      for (const step of list(scenario, 'steps')) {
        if (own(step, 'use') !== undefined) continue;
        count(step, current);
        cards(list(step, 'blocks'), current);
      }
    }
  }
  for (const view of list(doc, 'views')) {
    const current = effectiveBasis(doc, { view });
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      for (const nodeItem of list(side, 'nodes')) {
        const id = typeof nodeItem === 'string' ? nodeItem : own(nodeItem, 'id');
        const entity = typeof id === 'string' && own(entities, id);
        count(typeof nodeItem === 'string' ? entity : nodeItem, current);
      }
      for (const edge of list(side, 'edges')) count(edge, current);
    }
    for (const field of ['spans', 'stages', 'criteria', 'behavior', 'impacts']) {
      for (const item of list(view, field)) count(item, current);
    }
    cards(list(view, 'notes'), current);
    cards(list(view, 'blocks'), current);
  }
  for (const stop of list(own(doc, 'tour'), 'stops')) cards([own(stop, 'example')], basis);
  return counts;
}

return { effectiveBasis, defaultStatus, evidenceCounts };
})();

// engine/src/shared/normalize.js
const __vx17 = (function () {
const C = __vx2;
const { own, record, list, registered, SHAPES, describe } = __vx13;
const { isId, stepId } = __vx3;
const { parseRef } = __vx4;
const { rulesOf, expandScenario } = __vx15;
const { defaultStatus, effectiveBasis } = __vx16;
const { LANG_BY_EXT, GRAMMAR_BY_LANG } = __vx11;

// Preserve paths and generated-id provenance without adding authored fields.
const ORIGIN = Symbol('authored fields');

function origin(item) {
  if (!Object.hasOwn(item, ORIGIN)) Object.defineProperty(item, ORIGIN, { value: Object.create(null) });
  return item[ORIGIN];
}

/** @param {any} value @returns {any} */
function detached(value) {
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
function expressions(s, bare, visit) {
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
function expandedPaths(flow, report = () => {}) {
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
function templateFields(spec, dynamic) {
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
function viewInfo(doc, view) {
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
function normalize(doc, schemas) {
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

return { ORIGIN, detached, expressions, expandedPaths, templateFields, viewInfo, normalize };
})();

// engine/src/views/sequence/model.js
const __vx18 = (function () {
const { expandedPaths } = __vx17;
const { list, own } = __vx13;
const { parseRich } = __vx5;

/** @param {object} view @param {object} flow @param {object} [entities] */
function participants(view, flow, entities) {
  let items = list(view.participants);
  if (view.participants === undefined) {
    const paths = expandedPaths(flow);
    const ids = new Set();
    // Expansion may visit a parent before its child. Keep document order here.
    for (const scenario of list(flow?.scenarios)) {
      for (const step of paths.get(scenario?.id)?.steps ?? []) {
        for (const id of [step.from, step.to, step.at]) if (typeof id === 'string') ids.add(id);
      }
    }
    items = Array.from(ids);
  }
  return items.map((item, index) => {
    const id = typeof item === 'string' ? item : item?.id;
    const entity = own(entities, id);
    return { id, index, name: item?.name ?? entity?.name ?? id, kind: item?.kind ?? entity?.kind ?? 'process', entity };
  });
}

/** @param {object} view @param {object} flow @param {object} resolution @param {object} [entities] */
function sequenceModel(view, flow, resolution, entities) {
  const lanes = participants(view, flow, entities);
  const columns = new Map(lanes.map(lane => [lane.id, lane.index]));
  const byId = new Map();
  const firstVisit = new Map();
  let outside = false;
  const rows = resolution.steps.map((step, index) => {
    byId.set(step.id, index);
    const beat = resolution.beatOf[index];
    const from = step.at ?? step.from, to = step.at ?? step.to;
    const start = columns.get(from) ?? lanes.length, end = columns.get(to) ?? lanes.length;
    const missing = [...new Set([from, to])].filter(id => !columns.has(id));
    if (missing.length) outside = true;
    if (step.outcome !== 'skip') {
      for (const id of [from, to]) if (!firstVisit.has(id)) firstVisit.set(id, beat);
    }
    return {
      index, beat, step, from, to, start, end, missing, local: from === to,
      open: step.async || step.kind === 'response' || step.kind === 'event',
      dashed: step.kind === 'response' || step.outcome === 'skip',
      parallel: resolution.beats[beat].length > 1
    };
  });
  const frames = [];
  for (const box of view.frames ?? []) {
    if (box.scenario && box.scenario !== resolution.scenarioId) continue;
    const first = byId.get(box.from), last = byId.get(box.to);
    if (first <= last) frames.push({ first, last, kind: box.kind, label: box.label });
  }
  return { lanes, rows, frames, outside, firstVisit, beats: resolution.beats, reveal: view.reveal };
}

/** Window by row, extending either end to avoid splitting a parallel beat.
 * @param {object} model @param {number} pos @param {boolean} [masked] @param {number} [center]
 */
function sequencePosition(model, pos, masked = false, center) {
  const { beats, rows, frames } = model;
  const current = beats[pos] ?? [];
  const count = masked || model.reveal !== 'all' ? (current.at(-1) ?? -1) + 1 : rows.length;
  const anchor = Math.max(0, Math.min(count - 1, center ?? current[0] ?? 0));
  let first = 0, end = count;
  if (rows.length > 200 && count) {
    first = beats[rows[Math.max(0, anchor - 40)].beat][0];
    end = beats[rows[Math.min(count - 1, anchor + 40)].beat].at(-1) + 1;
  }
  const visible = rows.slice(first, end).map(row => ({
    ...row, state: row.beat === pos ? 'active' : row.beat < pos ? 'visited' : 'upcoming'
  }));
  const boxes = frames.filter(f => f.first < end && f.last >= first && f.last < count);
  const active = new Set();
  for (const i of current) {
    if (rows[i].step.outcome === 'skip') continue;
    active.add(rows[i].from);
    active.add(rows[i].to);
  }
  const lanes = model.lanes.map(({ id }) =>
    active.has(id) ? 'active' : model.firstVisit.get(id) < pos ? 'visited' : 'upcoming');
  return { rows: visible, lanes, frames: boxes, first, end, count, current };
}

/** @param {object[]} steps */
function travelMs(steps) {
  let sync = 0, all = 0;
  for (const step of steps) {
    all = Math.max(all, step.dur ?? 1);
    if (!step.async) sync = Math.max(sync, step.dur ?? 1);
  }
  return 900 * Math.min(4, Math.max(0.5, sync || all || 1));
}

function length(item, tx) {
  const label = value => Array.from(tx(value).s.replace(/`([^`]+)`/g, '$1')).length;
  let n = label(item.label ?? item.title);
  if (item.op) n += label(item.op);
  for (const block of parseRich(tx(item.text).s)) {
    const lines = block.type === 'list' ? block.items : [block.children];
    for (const line of lines) for (const token of line) n += Array.from(token.text ?? '').length;
  }
  return n;
}

/** Shared beat semantics for flow, stage and moment players.
 * @param {object} cursor @param {object} host @param {object[]} items @param {number[][]} beats
 */
function beatPlayer(cursor, host, items, beats) {
  const flow = !!cursor.resolution;
  let seekTarget;
  const marks = beats.map(indices => {
    const group = indices.map(i => items[i]);
    const outcome = ['error', 'warn', 'retry', 'wait', 'info', 'ok', 'skip'].find(k => group.some(x => x.outcome === k));
    return { outcome: outcome ?? 'ok', label: group.map(x => host.tx(x.label ?? x.title).s).join(' · ') };
  });
  return {
    kind: 'beats', key: cursor.key, minPos: flow ? -1 : 0, count: beats.length, beats, marks,
    get pos() { return cursor.pos; },
    get fork() { return cursor.fork?.pos ?? null; },
    diverge: null,
    ms(b) {
      const group = beats[b].map(i => items[i]);
      const chars = group.reduce((sum, item) => sum + length(item, host.tx), 0);
      return (flow ? travelMs(group) : 900) + Math.max(1200, Math.min(12000, chars * 60));
    },
    // A one-beat seek (including a row click) is still instantaneous.
    moved(last, changed) {
      if (!changed.has('pos')) return false;
      const seek = seekTarget === cursor.pos;
      seekTarget = undefined;
      return !seek && last + 1 === cursor.pos;
    },
    seek(b) {
      seekTarget = b;
      host.actions.seek(b);
    }
  };
}

return { participants, sequenceModel, sequencePosition, travelMs, beatPlayer };
})();

// engine/src/core/keys.js
const __vx19 = (function () {
const shortcuts = new Map([
  ['Space', 'playPause'], ['ArrowRight', 'next'], ['ArrowLeft', 'prev'],
  ['KeyR', 'restart'], ['KeyF', 'fit'], ['Equal', 'zoomIn'], ['NumpadAdd', 'zoomIn'],
  ['Minus', 'zoomOut'], ['NumpadSubtract', 'zoomOut'],
  ['BracketLeft', 'prevView'], ['BracketRight', 'nextView'], ['Slash', 'search'],
  ['KeyG', 'tour'], ['KeyL', 'language'], ['KeyT', 'theme'],
  ['Enter', 'nextStop'], ['NumpadEnter', 'nextStop'], ['PageDown', 'nextStop'],
  ['PageUp', 'prevStop'], ['Escape', 'escape']
]);
const shifted = new Map([
  ['Equal', 'zoomIn'], ['NumpadAdd', 'zoomIn'], ['Slash', 'help'],
  ['Enter', 'prevStop'], ['NumpadEnter', 'prevStop']
]);
const always = new Set(['Space', 'ArrowRight', 'ArrowLeft', 'Escape']);
const controlKeys = new Set(['Space', 'Enter', 'NumpadEnter', 'ArrowRight', 'ArrowLeft']);
const controls = 'button, a[href], summary, [role="tab"], [role="slider"], [role="menuitem"], [role="option"], [role="switch"]';

function shortcut(event, single) {
  const { code, key, target, ctrlKey, metaKey, shiftKey } = event;
  if (event.defaultPrevented || event.isComposing || event.altKey) return;
  if (target?.isContentEditable || /^(input|textarea|select)$/i.test(target?.tagName)) return;
  if (ctrlKey || metaKey) {
    if (code === 'KeyK' && !shiftKey && !(ctrlKey && metaKey)) return 'search';
    return;
  }
  if (!single && !always.has(code)) return;
  if (controlKeys.has(code) && target?.closest?.(controls)) return;
  if (single && (key === '?' || key === '؟')) return 'help';
  if (shiftKey) return shifted.get(code);
  if (/^Digit[1-5]$/.test(code)) return 'level';
  return shortcuts.get(code);
}

/**
 * Handlers dispatch actions. Return false to leave the key to the browser.
 * Tab and native control activation always stay with the focused element.
 * @param {Record<string, Function>} actions
 * @param {{single?: boolean, guided?: () => boolean}} [options]
 */
function createKeys(actions, { single = true, guided = () => false } = {}) {
  function dispatch(event) {
    const action = shortcut(event, single);
    if (!action) return false;
    if ((action === 'nextStop' || action === 'prevStop') && !guided()) return false;
    if (action === 'escape') {
      // Each layer returns false when there is nothing to close.
      for (const name of ['closeOverlay', 'closeDrawer', 'closeSplit', 'clearSelection', 'tourExit']) {
        if (actions[name] && actions[name]() !== false) {
          event.preventDefault();
          return true;
        }
      }
    }
    const handler = actions[action];
    if (!handler) return false;
    const handled = action === 'level' ? handler(Number(event.code.at(-1))) : handler();
    if (handled === false) return false;
    event.preventDefault();
    return true;
  }

  return { dispatch, setSingle(value) { single = value; } };
}

return { createKeys };
})();

// engine/src/core/panzoom.js
const __vx20 = (function () {
const { on } = __vx1;
const { createKeys } = __vx19;

/** @typedef {{x: number, y: number}} Point */
/** @typedef {Point & {k: number}} Transform */
/** @typedef {{width: number, height: number}} Size */
/** @typedef {Size & {x?: number, y?: number}} Bounds */

function clamp(k) {
  return Math.max(0.25, Math.min(k, 2.5));
}

/** @param {Transform} transform @param {Point} point @param {number} factor @returns {Transform} */
function zoomAbout(transform, point, factor) {
  const k = clamp(transform.k * factor);
  if (k === transform.k) return transform;
  const ratio = k / transform.k;
  return {
    x: point.x - (point.x - transform.x) * ratio,
    y: point.y - (point.y - transform.y) * ratio,
    k
  };
}

/** @param {Bounds} bounds @param {Size} viewport @param {number} [padding] @returns {Transform} */
function fit(bounds, viewport, padding = 32) {
  const sx = bounds.width ? (viewport.width - 2 * padding) / bounds.width : 1;
  const sy = bounds.height ? (viewport.height - 2 * padding) / bounds.height : 1;
  const k = clamp(Math.min(1, sx, sy));
  return {
    x: viewport.width / 2 - ((bounds.x ?? 0) + bounds.width / 2) * k,
    y: viewport.height / 2 - ((bounds.y ?? 0) + bounds.height / 2) * k,
    k
  };
}

/** @param {Transform} transform @param {Size} viewport @param {number} steps */
function zoomStep(transform, viewport, steps) {
  return zoomAbout(transform, { x: viewport.width / 2, y: viewport.height / 2 }, 1.2 ** steps);
}

function pan({ x, y, k }, dx, dy) {
  return { x: x + dx, y: y + dy, k };
}

function gesture([a, b]) {
  if (!b) return { center: a, distance: 0 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(a.x - b.x, a.y - b.y)
  };
}

/**
 * Coordinates are physical CSS pixels from the top left, regardless of page direction.
 * The view applies the same transform to all its layers in onChange.
 * @param {HTMLElement} stage
 * @param {{onChange: (value: Transform) => void, single?: boolean}} options
 */
function createPanZoom(stage, { onChange, single = true }) {
  let transform = { x: 0, y: 0, k: 1 };
  let bounds;
  let padding;
  const pointers = new Map();
  const touchAction = stage.style.touchAction;
  stage.style.touchAction = 'none';

  function viewport() {
    return { width: stage.clientWidth, height: stage.clientHeight };
  }

  function point(event) {
    const rect = stage.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - stage.clientLeft,
      y: event.clientY - rect.top - stage.clientTop
    };
  }

  function change(next) {
    if (transform.x === next.x && transform.y === next.y && transform.k === next.k) return false;
    transform = next;
    onChange(transform);
    return true;
  }

  function fitContent(rect, inset = 32) {
    if (!rect) return false;
    bounds = rect;
    padding = inset;
    return change(fit(bounds, viewport(), padding));
  }

  function down(event) {
    if (event.button !== 0 || pointers.size >= 2 ||
        event.target.closest('button, a, input, textarea, select, [data-vx-node], [data-vx-action]')) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, point(event));
  }

  function move(event) {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture(pointers.values());
    pointers.set(event.pointerId, point(event));
    const after = gesture(pointers.values());
    const ratio = before.distance ? after.distance / before.distance : 1;
    const zoomed = zoomAbout(transform, before.center, ratio);
    change(pan(zoomed, after.center.x - before.center.x, after.center.y - before.center.y));
  }

  function up(event) {
    pointers.delete(event.pointerId);
  }

  function wheel(event) {
    if (event.defaultPrevented || event.target.closest('input, textarea, select, [data-vx-action]')) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    const next = event.ctrlKey || event.metaKey
      ? zoomAbout(transform, point(event), Math.exp(-dy / 500))
      : pan(transform, -dx, -dy);
    if (change(next)) event.preventDefault();
  }

  const keys = createKeys({
    zoomIn: () => change(zoomStep(transform, viewport(), 1)),
    zoomOut: () => change(zoomStep(transform, viewport(), -1)),
    fit: () => fitContent(bounds, padding)
  }, { single });
  const remove = [
    on(stage, 'pointerdown', down), on(stage, 'pointermove', move),
    on(stage, 'pointerup', up), on(stage, 'pointercancel', up),
    on(stage, 'lostpointercapture', up), on(stage, 'wheel', wheel, { passive: false }),
    on(stage, 'keydown', keys.dispatch)
  ];
  return {
    get transform() { return transform; },
    fit: fitContent,
    setSingle: keys.setSingle,
    destroy() {
      for (const off of remove) off();
      for (const id of pointers.keys()) {
        if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
      }
      pointers.clear();
      stage.style.touchAction = touchAction;
    }
  };
}

return { zoomAbout, fit, zoomStep, createPanZoom };
})();

// engine/src/core/a11y.js
const __vx21 = (function () {
const { on } = __vx1;

/**
 * Use a dedicated text node in the caption strip for announcements.
 * @param {HTMLElement} el
 */
function liveRegion(el) {
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  return function announce(text, { playing = false, manual = false } = {}) {
    if (!playing || manual) el.textContent = text;
  };
}

/** @param {HTMLElement} [fallback] @returns {() => void} */
function saveFocus(fallback) {
  const previous = document.activeElement;
  return () => {
    const target = previous?.isConnected && previous !== document.body ? previous : fallback;
    target?.focus({ preventScroll: true });
  };
}

/**
 * Supply the controls in reading order. Stage nodes use native Tab order.
 * @param {HTMLElement[]} items
 * @param {number} [initial]
 * @returns {() => void} Remove listeners and restore the original tab stops.
 */
function rovingTabindex(items, initial = 0) {
  const original = items.map(el => el.getAttribute('tabindex'));
  const enabled = el => !el.hidden && !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  function activate(item) {
    for (const el of items) el.tabIndex = el === item ? 0 : -1;
  }
  activate(items[initial] && enabled(items[initial]) ? items[initial] : items.find(enabled));

  function move(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey) return;
    const active = event.currentTarget;
    const choices = items.filter(enabled);
    if (!choices.length) return;
    let index = choices.indexOf(active);
    switch (event.code) {
      case 'Home': index = 0; break;
      case 'End': index = choices.length - 1; break;
      case 'ArrowUp': index--; break;
      case 'ArrowDown': index++; break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const rtl = getComputedStyle(active).direction === 'rtl';
        index += (event.code === 'ArrowLeft') === rtl ? 1 : -1;
        break;
      }
      default: return;
    }
    event.preventDefault();
    choices[(index + choices.length) % choices.length].focus();
  }

  const remove = items.flatMap(el => [
    on(el, 'focus', () => activate(el)),
    on(el, 'keydown', move)
  ]);
  return () => {
    for (const off of remove) off();
    items.forEach((el, i) => {
      if (original[i] === null) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', original[i]);
    });
  };
}

return { liveRegion, saveFocus, rovingTabindex };
})();

// engine/src/ui/status.js
const __vx22 = (function () {
const { h, icon } = __vx1;
const { parseRef } = __vx4;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const scenarios = new Set(['success', 'failure', 'partial', 'neutral']);

function badge(group, value, ctx) {
  if (!value) return null;
  return h('span', {
    class: 'vx-badge', dir: ctx.dir, dataset: { vxStatus: value }
  }, icon(value), h('bdi', { dir: ctx.dir }, ctx.t(group + '.' + value)));
}

/** @param {string} status @param {ComponentContext} ctx @param {unknown} [refs]
 * @returns {HTMLElement|null}
 */
function statusBadge(status, ctx, refs) {
  const el = badge('status', status, ctx);
  const list = Array.isArray(refs) ? refs : refs ? [refs] : [];
  if (status === 'verified' && list.length && list.every(ref => {
    const id = parseRef(ref)?.src;
    const records = ctx.doc.rendered?.sources;
    const source = id && records && Object.hasOwn(records, id) && records[id];
    return source?.origin === 'disk' && source.checked === true;
  })) el.append(badge('status', 'checked', ctx));
  return el;
}

/** @param {string} basis @param {ComponentContext} ctx @returns {HTMLElement|null} */
function basisBadge(basis, ctx) {
  return badge('basis', basis, ctx);
}

/** @param {string} outcome @param {ComponentContext} ctx @returns {HTMLElement|null} */
function outcomeBadge(outcome, ctx) {
  return badge(scenarios.has(outcome) ? 'scenario' : 'outcome', outcome, ctx);
}

return { statusBadge, basisBadge, outcomeBadge };
})();

// engine/src/views/sequence/schema.js
const __vx23 = (function () {
const { SHAPES, object, array, enumeration, list, record } = __vx13;
const { MAX_PARTICIPANTS } = __vx2;
const { expandedPaths, ORIGIN } = __vx17;
const { participants } = __vx18;

const base = SHAPES.ViewBase;
const participant = object({ id: 'Id', name: 'Label', kind: 'Kind' }, 'id', { label: 'name', title: 'name' });
const frame = object({
  kind: enumeration('loop alt opt par critical'), label: 'Label', from: 'Id', to: 'Id', scenario: 'Id'
}, 'kind label from to');

const schema = {
  type: 'sequence',
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'sequence' }, flow: 'Id', scenario: 'Id',
    participants: array({ kind: 'union', items: ['Id', participant] }, MAX_PARTICIPANTS),
    frames: array(frame), reveal: enumeration('progressive all')
  }, 'id type title flow', base.aliases),
  normalize(view, ctx) {
    if (view.level === undefined) view.level = 3;
    if (view.reveal === undefined) view.reveal = 'progressive';
    if (record(view.flow)) view.flow = ctx.addFlow(view.id + '.flow', view.flow);
  },
  validate(view, ctx) {
    const flow = ctx.flow(view.flow);
    const lanes = participants(view, flow);
    if (view.participants === undefined && lanes.length > MAX_PARTICIPANTS) ctx.report('E006', 'participants', lanes.length);
    const ids = new Set();
    for (const [i, lane] of lanes.entries()) {
      if (ids.has(lane.id)) ctx.report('E010', 'participants[' + i + ']', lane.id);
      ids.add(lane.id);
    }
    if (!flow) return;
    const paths = expandedPaths(flow);
    for (const [i, box] of list(view.frames).entries()) {
      if (!record(box)) continue;
      const field = 'frames[' + i + ']';
      const path = [...paths.values()].find(p => (!box.scenario || box.scenario === p.scenario.id) &&
        p.indices.has(box.from) && p.indices.has(box.to));
      if (!path) ctx.report('E075', field, box.from);
      else for (const end of ['from', 'to']) {
        if (path.steps[path.indices.get(box[end])][ORIGIN]?.generated) ctx.report('W235', field + '.' + end, box[end]);
      }
    }
  },
  refs(view) {
    const refs = [{ space: 'flow', path: 'flow', id: view.flow }];
    if (view.scenario) refs.push({ space: 'scenario', path: 'scenario', id: view.scenario });
    list(view.frames).forEach((box, i) => {
      if (box?.scenario) refs.push({ space: 'scenario', path: 'frames[' + i + '].scenario', id: box.scenario });
    });
    return refs;
  },
  addressables(view, ctx) {
    return participants(view, ctx.flow(view.flow), ctx.doc.entities).map(({ id, name }) =>
      ({ id, label: name, type: 'entity', entity: ctx.entity(id) ? id : undefined }));
  },
  cursors(view) {
    return [{ key: view.scenario ? view.flow + '@' + view.id : view.flow, flowId: view.flow, scenario: view.scenario }];
  },
  endpoint(view, id, ctx) {
    // Every inherited endpoint also occurs in a defining scenario. Checking
    // membership here does not require re-expanding all the paths per step.
    const found = view.participants === undefined
      ? list(ctx.flow(view.flow)?.scenarios).some(s => list(s?.steps).some(step => step && !step.use &&
        (step.from === id || step.to === id || step.at === id)))
      : list(view.participants).some(p => (typeof p === 'string' ? p : p?.id) === id);
    return found ? { how: 'node', id } : { how: 'off', id: null };
  }
};

return { schema };
})();

// engine/src/views/sequence/view.js
const __vx24 = (function () {
const { h, icon, on } = __vx1;
const { zoomAbout } = __vx20;
const { renderLabel, sentence } = __vx7;
const { rovingTabindex } = __vx21;
const { statusBadge } = __vx22;
const { effectiveBasis, defaultStatus } = __vx16;
const { own } = __vx13;
const { schema } = __vx23;
const { beatPlayer, sequenceModel, sequencePosition, travelMs } = __vx18;

/** Adapt the view host to the existing component renderers.
 * @param {object} host @param {object} cursor
 */
function context(host, cursor) {
  const { doc, viewDef: view, actions, t, tx, fmt } = host;
  const lang = tx({ ar: 'ع', en: 'E' }).lang;
  const flow = own(doc.flows, view.flow);
  const scenario = flow?.scenarios.find(item => item.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { view, flow, scenario });
  return { doc, actions, t, tx, fmt, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', basis };
}

/** @param {object} item @param {object} ctx */
function statusOf(item, ctx) {
  const disk = item?.refs?.some(r => own(ctx.doc.rendered?.sources, r.src)?.origin === 'disk');
  const base = defaultStatus(ctx.basis, disk);
  return { base, status: item?.status ?? base };
}

/** @param {object} item @param {object} ctx @param {boolean} [always] */
function evidence(item, ctx, always = false) {
  const { status, base } = statusOf(item, ctx);
  return always || status !== base ? statusBadge(status, ctx, item?.refs) : null;
}

// Keep native scroll offsets for sticky headers, focus and virtual windows.
// A one-finger drag pans the stage, a pinch magnifies around its midpoint.
function touchScroll(el, actions) {
  const touches = new Map();
  let scale = 1, dragging = false;
  function point() {
    const [a, b = a] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function down(e) {
    if (e.pointerType !== 'touch' || touches.size === 2 || el.ownerDocument.documentElement.clientWidth >= 700) return;
    if (!touches.size) dragging = false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function move(e) {
    if (!touches.has(e.pointerId)) return;
    const prev = point();
    if (!dragging && touches.size === 1 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 6) return;
    if (!dragging) actions.pause?.();
    dragging = true;
    el.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const next = point();
    const rect = el.getBoundingClientRect();
    const factor = prev.span ? Math.max(1 / scale, next.span / prev.span) : 1;
    const t = zoomAbout({ k: scale, x: -el.scrollLeft, y: -el.scrollTop },
      { x: prev.x - rect.left, y: prev.y - rect.top }, factor);
    scale = t.k;
    el.style.setProperty('--vx-magnification', scale);
    el.scrollTo(-t.x + prev.x - next.x, -t.y + prev.y - next.y);
  }
  function up(e) { touches.delete(e.pointerId); }
  const off = [on(el, 'pointerdown', down), on(el, 'pointermove', move), on(el, 'pointerup', up),
    on(el, 'pointercancel', up), on(el, 'click', e => {
      if (dragging && e.detail) { e.preventDefault(); e.stopPropagation(); }
      dragging = false;
    }, true)];
  return {
    get scale() { return scale; },
    fit() { scale = 1; el.style.removeProperty('--vx-magnification'); el.scrollTo(0, 0); },
    destroy() { for (const remove of off) remove(); touches.clear(); }
  };
}

/** Controls shared by the three scrolling stages. No state escapes this instance.
 * @param {object} host @param {object} cursor
 */
function createStage(host, cursor) {
  const { viewDef: def } = host;
  const scroll = h('div', { class: 'vx-flow-scroll', dir: 'ltr', tabindex: -1 });
  const tools = h('div', { class: 'vx-flow-tools' });
  const root = h('section', { class: 'vx-flow-view vx-' + def.type, dataset: { vxView: def.id },
    'aria-label': host.tx(def.title).s }, tools, scroll);
  const scope = {};
  const touch = touchScroll(scroll, host.actions);
  let stopRoving, preview, selection, focus = [], clearAt, remembered, owner, chip;
  let controlsChanged = false;
  let neighbors = () => [];
  const nodes = new Map();
  const controls = () => [...scroll.querySelectorAll('button[data-vx-key]'),
    ...scroll.querySelectorAll('button:not([data-vx-key])'), ...tools.querySelectorAll('button')];

  function clearPreview() {
    if (!preview) return;
    preview.button.removeAttribute('data-vx-preview');
    preview.el.remove();
    preview = null;
    controlsChanged = true;
  }
  function clearFocus() {
    host.actions.pause?.();
    if (owner === 'step') clearAt = cursor.pos;
    if (owner === 'tour') focus = [];
    if (owner === 'selection') { selection = null; host.actions.select(null, 'reader'); }
    emphasis();
  }
  function emphasis() {
    if (clearAt !== cursor.pos) clearAt = undefined;
    const selected = host.selection === undefined ? selection : host.selection;
    const id = !selected?.viewId || selected.viewId === def.id ? selected?.id : undefined;
    owner = focus.length ? 'tour' : nodes.has(id) ? 'selection' :
      cursor.resolution && cursor.pos >= 0 && clearAt !== cursor.pos ? 'step' : null;
    const keep = new Set(owner === 'tour' ? focus : owner === 'selection' ? [id, ...neighbors(id)] : []);
    if (owner === 'step') {
      const { steps, beats } = cursor.resolution;
      for (const step of steps) for (const key of [step.at, step.from, step.to, step.id]) keep.add(key);
      for (const i of beats[cursor.pos] ?? []) for (const key of steps[i].focus ?? []) keep.add(key);
    }
    for (const [key, el] of nodes) {
      el.dataset.vxSelected = String(key === id);
      el.dataset.vxDim = String(!!owner && !keep.has(key) && key !== id && el.dataset.vxActive !== 'true');
    }
    if (owner && host.mode !== 'figure') {
      const label = host.t('focus.chip', { owner: host.t('focus.' + owner, { n: cursor.pos + 1 }) });
      if (!chip) {
        chip = h('button', { type: 'button', dataset: { vxAction: 'focus-clear' }, onclick: clearFocus },
          h('span'), icon('close'));
        tools.prepend(chip);
        controlsChanged = true;
      }
      chip.firstChild.textContent = label;
      chip.setAttribute('aria-label', label + ' · ' + host.t('focus.clear'));
    } else if (chip) {
      chip.remove();
      chip = null;
      controlsChanged = true;
    }
    if (controlsChanged) rove();
  }
  function register(id, button, type, beforeSelect) {
    nodes.set(id, button);
    if (!type) {
      on(button, 'click', beforeSelect);
      return beforeSelect;
    }
    function select() {
      clearPreview();
      beforeSelect?.();
      selection = type === 'entity' ? { type, id } : { type, id, viewId: def.id };
      host.actions.select(selection, 'reader');
      emphasis();
      reveal(id);
    }
    function activate(event) {
      if (!event.detail || root.ownerDocument.documentElement.clientWidth >= 700 || preview?.button === button) {
        select();
        return;
      }
      clearPreview();
      const el = h('div', { class: 'vx-flow-preview' }, button.getAttribute('aria-label'),
        h('button', { type: 'button', dataset: { vxAction: 'details' }, onclick: select }, host.t('item.details')));
      preview = { el, button };
      button.dataset.vxPreview = 'true';
      tools.append(el);
      rove();
    }
    on(button, 'click', activate);
    return activate;
  }
  function begin() {
    host.motion.cancel(scope);
    clearPreview();
    const active = root.ownerDocument.activeElement;
    remembered = scroll.contains(active) ? active.dataset.vxKey : undefined;
    stopRoving?.();
    stopRoving = null;
    nodes.clear();
    if (clearAt !== cursor.pos) clearAt = undefined;
    root.setAttribute('aria-label', host.tx(def.title).s);
  }
  function rove() {
    controlsChanged = false;
    stopRoving?.();
    const items = controls();
    const index = remembered === undefined ? items.indexOf(root.ownerDocument.activeElement) :
      items.findIndex(el => el.dataset.vxKey === remembered);
    stopRoving = rovingTabindex(items, Math.max(0, index));
    if (remembered && index >= 0) items[index].focus({ preventScroll: true });
    remembered = undefined;
  }
  function finish(related) {
    neighbors = related ?? (() => []);
    controlsChanged = true;
    emphasis();
  }
  function reveal(id) {
    const el = nodes.get(id);
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    return el.getBoundingClientRect();
  }
  function selfCheck() {
    const findings = [...host.checkDom(root)];
    for (const node of scroll.querySelectorAll('bdi[dir], [data-vx-format], [data-vx-code]')) {
      if (getComputedStyle(node).direction !== (node.dir || 'ltr')) {
        findings.push({ type: 'direction', view: def.id, ids: [], note: 'Incorrect reading direction.' });
      }
    }
    const boxes = Array.from(scroll.querySelectorAll('[data-vx-box], [data-vx-plate]'), el =>
      ({ id: el.dataset.vxBox ?? el.dataset.vxPlate, plate: el.hasAttribute('data-vx-plate'),
        rect: el.getBoundingClientRect() })).sort((a, b) => a.rect.top - b.rect.top);
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].rect;
      for (let j = i + 1; j < boxes.length && boxes[j].rect.top < a.bottom - 2; j++) {
        const b = boxes[j].rect;
        if (boxes[i].plate === boxes[j].plate && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2) {
          const type = boxes[i].plate ? 'label-collision' : 'overlap';
          findings.push({ type, view: def.id, ids: [boxes[i].id, boxes[j].id], note: 'Stage boxes intersect.' });
        }
      }
    }
    return findings;
  }
  return {
    root, scroll, scope, register, begin, finish, emphasis, rove, touch,
    instance: {
      reveal, selfCheck,
      focus(ids) { focus = ids ?? []; emphasis(); },
      focusOrder() { return Array.from(nodes.keys()); },
      fit: touch.fit,
      unmount() {
        host.motion.cancel(scope);
        stopRoving?.();
        touch.destroy();
        clearPreview();
        nodes.clear();
        root.remove();
      }
    }
  };
}

function message(row, ctx, width, seek) {
  const { step, state, start, end, missing, local } = row;
  const left = (Math.min(start, end) + 0.5) * width;
  const span = Math.abs(end - start) * width;
  const plate = h('span', { class: 'vx-seq-plate', dir: ctx.dir, dataset: { vxPlate: step.id } },
    icon(step.kind), renderLabel(step.label, ctx),
    step.attempt ? sentence('caption.attempt', { n: step.attempt }, ctx) : null,
    evidence(step, ctx), local ? icon(step.outcome) : null);
  if (step.decision) plate.append(renderLabel(step.decision.a, ctx));
  if (missing.length) plate.append(h('span', { class: 'vx-chip' }, ctx.t('caption.outside'),
    h('bdi', { dir: 'ltr' }, missing.join(' · '))));
  const name = [ctx.t('sequence.' + state), row.from, row.to !== row.from ? row.to : '',
    ctx.t('sequence.' + step.kind), ctx.tx(step.label).s, ctx.t('outcome.' + step.outcome)];
  if (step.attempt) name.push(ctx.t('caption.attempt', { n: step.attempt }));
  if (row.parallel) name.push(ctx.t('sequence.parallel'));
  const rowEl = h('button', {
    type: 'button', class: 'vx-seq-message', dir: 'ltr', 'aria-label': name.filter(Boolean).join(' · '),
    dataset: { vxStep: step.id, vxAction: 'seek', vxKey: 'row.' + step.id, vxKind: step.kind,
      vxOutcome: step.outcome, vxState: state, vxActive: state === 'active', vxParallel: row.parallel,
      vxLocal: local, vxDashed: row.dashed, vxOpen: row.open },
    onclick: () => seek(row.beat)
  }, h('span', { class: 'vx-seq-number', dir: 'ltr' }, row.index + 1));
  const wrap = h('span', { class: 'vx-seq-path', style: {
    marginInlineStart: Math.max(4, left - (span ? 0 : width / 2 - 8)) + 'px',
    inlineSize: (span || width - 16) + 'px'
  } }, plate);
  if (!local) {
    wrap.append(h('span', { class: 'vx-seq-line', dataset: { vxEdge: step.id, vxReverse: end < start } },
      h('span', { class: 'vx-seq-head' }), h('span', { class: 'vx-seq-outcome' }, icon(step.outcome))));
  }
  rowEl.append(wrap);
  return rowEl;
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(schema.cursors(def)[0].key);
  const stage = createStage(host, cursor);
  const { root, scroll, scope } = stage;
  let model, resolution, player, last, current, header, offScroll, range;
  let rowHeight = 160;

  function update(changed = new Set(), center) {
    const ctx = context(host, cursor);
    const rebuild = resolution !== cursor.resolution;
    if (!rebuild && changed.size === 1 && changed.has('selection')) {
      stage.emphasis();
      return;
    }
    if (rebuild) {
      resolution = cursor.resolution;
      model = sequenceModel(def, own(host.doc.flows, def.flow), resolution, host.doc.entities);
    }
    if (rebuild || changed.has('lang')) player = beatPlayer(cursor, host, resolution.steps, model.beats);
    const animate = !rebuild && player.moved(last, changed);
    last = cursor.pos;
    stage.begin();
    range = sequencePosition(model, last, !!(cursor.pendingPrediction ?? host.pendingPrediction), center);
    const columns = Math.max(1, model.lanes.length + Number(model.outside));
    const width = Math.max(200, Math.floor((scroll.clientWidth - 64) / columns));
    const board = h('div', { class: 'vx-seq-board', style: { inlineSize: width * columns + 'px' } });
    header = h('div', { class: 'vx-seq-header', role: 'group', 'aria-label': ctx.t('sequence.lanes') });
    const lines = h('div', { class: 'vx-seq-lines', 'aria-hidden': true });
    const badges = (resolution.states[last] ?? resolution.initial).badges;
    for (const lane of model.lanes) {
      const state = range.lanes[lane.index];
      const button = h('button', { type: 'button', dir: 'ltr',
        class: 'vx-seq-lane', style: { inlineSize: width - 16 + 'px' },
        'aria-label': ctx.tx(lane.name).s + ' · ' + ctx.t('sequence.' + state),
        dataset: { vxNode: lane.id, vxKey: lane.id, vxBox: lane.id, vxState: state,
          vxActive: state === 'active', vxAction: 'select' }
      }, icon(lane.kind), h('span', { dir: ctx.dir }, renderLabel(lane.name, ctx)), evidence(lane.entity, ctx));
      if (own(badges, lane.id) != null) button.append(renderLabel(badges[lane.id], ctx));
      header.append(button);
      lines.append(h('span', { style: { insetInlineStart: (lane.index + 0.5) * width + 'px' } }));
      stage.register(lane.id, button, 'entity');
    }
    board.append(header, lines);
    const body = h('div', { class: 'vx-seq-body' });
    const spacer = n => h('div', { style: { blockSize: 'calc(' + n + ' * var(--row-height, 0px))' } });
    body.append(spacer(range.first));
    const starts = new Map(), ends = new Map();
    for (const frame of range.frames) {
      const at = Math.max(frame.first, range.first);
      if (!starts.has(at)) starts.set(at, []);
      starts.get(at).push(frame);
      const end = Math.min(frame.last, range.end - 1);
      ends.set(end, (ends.get(end) ?? 0) + 1);
    }
    let depth = 0;
    current = null;
    const dots = [];
    for (const row of range.rows) {
      const line = h('div', { class: 'vx-seq-row', dataset: { vxBeat: row.beat } });
      for (const box of starts.get(row.index) ?? []) {
        line.append(h('div', { class: 'vx-seq-frame', dataset: { vxFrame: box.kind } },
          h('bdi', { dir: 'ltr' }, box.kind), renderLabel(box.label, ctx)));
        depth++;
      }
      const button = message(row, ctx, width, player.seek);
      line.append(button);
      if (depth) line.classList.add('vx-seq-framed');
      if (ends.has(row.index)) {
        line.classList.add('vx-seq-end');
        depth -= ends.get(row.index);
      }
      if (row.parallel) {
        line.dataset.vxFirst = model.beats[row.beat][0] === row.index;
        line.dataset.vxLast = model.beats[row.beat].at(-1) === row.index;
      }
      if (row.state === 'active') {
        current ??= line;
        const path = button.querySelector('[data-vx-edge]');
        if (animate && path && row.step.outcome !== 'skip') {
          const dot = h('span', { class: 'vx-seq-dot' });
          path.append(dot);
          dots.push(dot);
        }
      }
      body.append(line);
    }
    body.append(spacer(range.count - range.end));
    board.append(body);
    const anchor = scroll.scrollTop / rowHeight;
    scroll.replaceChildren(board);
    if (model.rows.length > 200) {
      // Read natural heights together before fixing the stride of this window.
      const heights = Array.from(body.querySelectorAll('.vx-seq-row'), line => line.offsetHeight);
      rowHeight = Math.max(160, ...heights);
      body.style.setProperty('--row-height', rowHeight + 'px');
      scroll.scrollTop = anchor * rowHeight;
    }
    stage.finish(id => model.rows.filter(r => r.from === id || r.to === id).flatMap(r => [r.from, r.to]));
    if (center === undefined && (rebuild || changed.has('pos') || changed.has('size'))) {
      scroll.scrollTop = current ? Math.max(0, current.offsetTop - 16) * stage.touch.scale : 0;
      if (current) {
        const lanes = range.current.flatMap(i => [model.rows[i].start, model.rows[i].end]);
        const mid = (Math.min(...lanes) + Math.max(...lanes) + 1) / 2;
        scroll.scrollLeft = (32 + mid * width) * stage.touch.scale - scroll.clientWidth / 2;
      } else scroll.scrollLeft = 0;
    }
    if (dots.length) host.motion.tween({
      scope, ms: travelMs(range.current.map(i => resolution.steps[i])) / (host.speed ?? 1),
      ease: t => t * t * (3 - 2 * t),
      update(t) { for (const dot of dots) dot.style.insetInlineStart = t * 100 + '%'; },
      done() { for (const dot of dots) dot.remove(); }
    });
  }
  return {
    ...stage.instance,
    mount(el) {
      el.append(root);
      update();
      offScroll = on(scroll, 'scroll', () => {
        if (model.rows.length <= 200) return;
        const center = Math.floor(scroll.scrollTop / rowHeight / stage.touch.scale);
        if ((range.first && center < range.first + 10) ||
            (range.end < range.count && center > range.end - 10)) update(new Set(), center);
      });
    },
    player: () => player,
    update,
    unmount() { offScroll?.(); stage.instance.unmount(); }
  };
}

const view = { type: 'sequence', create };

return { context, statusOf, evidence, createStage, view };
})();

// engine/src/views/data/schema.js
const __vx25 = (function () {
const { SHAPES, array, object, list, record } = __vx13;
const { expandedPaths, expressions } = __vx17;
const { MAX_STAGES, MAX_LINEAGE } = __vx2;
const { getPath } = __vx8;

/** @param {string} end */
function lineageEnd(end) {
  const i = end.indexOf(':');
  return i < 0 ? { id: end, path: '' } : { id: end.slice(0, i), path: end.slice(i + 1) };
}

/** @param {object} step */
function payloadSlot(step) {
  return ['data', 'out', 'in'].find(key => Object.hasOwn(step, key));
}

const base = SHAPES.ViewBase;
const stage = object({
  id: 'Id', label: 'Label', at: 'Id', op: 'Label', text: 'Text', value: 'Json',
  format: SHAPES.Step.fields.format, marks: 'Marks', refs: 'Refs', status: 'Status'
}, 'id label value', SHAPES.Step.aliases);
const lineage = object({ from: 'String', to: 'String', op: 'Label' }, 'from to');

function fits(format, value) {
  if (format === 'json') return true;
  if (format === 'text') return typeof value === 'string';
  if (format === 'matrix') {
    const rows = record(value) ? value.values : value;
    if (!Array.isArray(rows)) return false;
    const names = v => Array.isArray(v) && v.every(s => typeof s === 'string');
    if (record(value) && (!names(value.rows) || !names(value.cols) || value.rows.length !== rows.length)) return false;
    const width = record(value) ? value.cols.length : rows[0]?.length;
    return rows.every(row => Array.isArray(row) && row.length === width && row.every(Number.isFinite));
  }
  if (!Array.isArray(value)) return false;
  if (format === 'vector') return value.every(Number.isFinite);
  if (format === 'tokens') return value.every(x => typeof x === 'string') ||
    value.every(x => record(x) && typeof x.t === 'string' && (x.id === undefined || Number.isFinite(x.id)));
  return format === 'table' && value.every(row => record(row) && Object.values(row).every(x =>
    x === null || ['string', 'number', 'boolean'].includes(typeof x)));
}

function marked(format, value, path) {
  if (format === 'text' && path) return false;
  if (['tokens', 'vector'].includes(format) && !/^\[\d+\]$/.test(path)) return false;
  if (format === 'table' && !/^\[\d+\](?:\.[A-Za-z_$][\w$]*)?$/.test(path)) return false;
  if (format === 'matrix') {
    if (!/^(?:values)?\[\d+\]\[\d+\]$/.test(path)) return false;
    if (record(value) && path.startsWith('[')) value = value.values;
  }
  return getPath(value, path) !== undefined;
}

// Only a whole expression can substitute a container. Check the spelling of
// every segment, deferring the value below that leaf to the resolved model.
function dynamicPath(value, path) {
  const segment = /\.?[A-Za-z_$][\w$]*|\[(?:\d+|"(?:[^"\\]|\\.)*")\]/y;
  let dynamic = false;
  while (segment.lastIndex < path.length) {
    const at = segment.lastIndex;
    const part = segment.exec(path)?.[0];
    if (!part || (part[0] !== '[' && (part[0] === '.') !== (at > 0))) return false;
    if (dynamic) continue;
    if (typeof value === 'string') {
      expressions(value, false, (_, closed, start, end) => {
        if (closed && start === 0 && end === value.length) dynamic = true;
      });
    }
    value = getPath(value, part[0] === '.' ? part.slice(1) : part);
  }
  return dynamic;
}

function stagesOf(view, ctx) {
  if (!view.flow) return list(view.stages).filter(record);
  const flow = ctx.flow(view.flow);
  const all = new Map();
  for (const { steps, scenario } of expandedPaths(flow).values()) {
    if (view.scenario && scenario.id !== view.scenario) continue;
    for (const item of steps) {
      const slot = payloadSlot(item);
      if (!slot || (view.channel && item.channel !== view.channel)) continue;
      all.set(item.id, { id: item.id, label: item.label, at: item.at ?? item.to, value: item[slot] });
    }
  }
  return Array.from(all.values());
}

function validate(view, ctx) {
  if ((view.stages !== undefined) === (view.flow !== undefined) ||
      (!view.flow && (view.channel !== undefined || !list(view.stages).length))) ctx.report('E076', '', view.type);
  const stages = stagesOf(view, ctx);
  const ids = new Map();
  for (const [i, item] of stages.entries()) {
    const path = 'stages[' + i + ']';
    if (ids.has(item.id)) ctx.report('E010', path + '.id', item.id);
    ids.set(item.id, item);
    if (view.flow) continue;
    if (!list(item.refs).length) {
      if (item.status === 'verified') ctx.report('W240', path + '.status', item.status);
      if (item.status === 'measured') ctx.report('W260', path + '.status', item.status);
    }
    if (!fits(item.format, item.value)) ctx.report('E074', path + '.value', item.format);
    for (const [key, detail] of Object.entries(item.marks ?? {})) {
      const removed = ['removed', 'rejected'].includes(detail?.mark ?? detail);
      if (!marked(item.format, item.value, key) && !(removed && marked(item.format, stages[i - 1]?.value, key))) {
        ctx.report('E073', path + '.marks[' + JSON.stringify(key) + ']', key);
      }
    }
  }
  for (const [i, link] of list(view.lineage).entries()) {
    for (const field of ['from', 'to']) {
      if (typeof link?.[field] !== 'string') continue;
      const end = lineageEnd(link[field]);
      const path = 'lineage[' + i + '].' + field;
      const stage = ids.get(end.id);
      if (!stage) ctx.report('E034', path, end.id);
      else if (getPath(stage.value, end.path) === undefined && !(view.flow && dynamicPath(stage.value, end.path))) {
        ctx.report('E073', path, end.path);
      }
    }
  }
}

const schema = {
  type: 'data', modes: ['data'],
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'data' },
    stages: array(stage, MAX_STAGES), flow: 'Id', scenario: 'Id', channel: SHAPES.Step.fields.channel,
    lineage: array(lineage, MAX_LINEAGE)
  }, 'id type title', base.aliases),
  normalize(view, ctx) {
    if (view.level === undefined) view.level = 3;
    if (record(view.flow)) view.flow = ctx.addFlow(view.id + '.flow', view.flow);
    for (const item of list(view.stages)) if (record(item) && item.format === undefined) item.format = 'json';
  },
  validate,
  refs(view) {
    const refs = [];
    if (view.flow) refs.push({ space: 'flow', id: view.flow, path: 'flow' });
    if (view.scenario) refs.push({ space: 'scenario', id: view.scenario, path: 'scenario' });
    list(view.stages).forEach((stage, i) => {
      if (stage?.at) refs.push({ space: 'entity', id: stage.at, path: 'stages[' + i + '].at' });
    });
    return refs;
  },
  addressables(view, ctx) {
    return stagesOf(view, ctx).map(item => ({
      type: 'stage', id: item.id, label: item.label, entity: ctx.entity(item.at) ? item.at : undefined
    }));
  },
  cursors(view) {
    return view.flow ? [{ key: view.scenario ? view.flow + '@' + view.id : view.flow, flowId: view.flow, scenario: view.scenario }]
      : [{ key: view.id }];
  }
};

return { lineageEnd, payloadSlot, schema };
})();

// engine/src/views/data/model.js
const __vx26 = (function () {
const { diffJson, walkJson } = __vx9;
const { getPath } = __vx8;
const { jsonModel } = __vx10;
const { lineageEnd, payloadSlot } = __vx25;

// The JSON component already handles identity-matched arrays and type changes.
// Keep deletion paths in the old coordinates and marks on both sides separately.
function changes(value, before, explicit) {
  const marks = before === undefined ? Object.create(null) : diffJson(before, value);
  if (before === undefined && !explicit) return marks;
  const expanded = new Map(), limits = new Map();
  walkJson(value, (v, path) => {
    if (v && typeof v === 'object') expanded.set(path, true);
    if (Array.isArray(v)) limits.set(path, v.length);
  });
  const { rows } = jsonModel(value, { before, marks: explicit, expanded, limits });
  for (const row of rows) if (row.mark) marks[row.path] = row.mark;
  for (const [path, detail] of Object.entries(explicit ?? {})) {
    if (getPath(value, path) !== undefined || getPath(before, path) !== undefined) {
      marks[path] = typeof detail === 'string' ? detail : detail.mark;
    }
  }
  return marks;
}

/** @param {object} view @param {object} [resolution] */
function dataModel(view, resolution) {
  const stages = [];
  const byId = new Map(), byBeat = new Map();
  const steps = new Map(resolution?.steps.map(step => [step.id, step]));
  const source = resolution?.steps ?? view.stages;
  source.forEach((item, i) => {
    const slot = resolution ? payloadSlot(item) : 'value';
    if (!slot || (view.channel && item.channel !== view.channel)) return;
    const value = item[slot], beat = resolution ? resolution.beatOf[i] : i;
    const paired = slot === 'out' && Object.hasOwn(item, 'in');
    let before = stages.at(-1)?.value;
    if (paired) before = item.in;
    else if (item.against !== undefined) {
      const base = item.base[slot];
      before = base ? steps.get(base.stepId)?.[base.slot] : undefined;
    }
    const compare = before !== undefined && (!paired || !!item.base.out);
    const stage = {
      id: item.id, label: item.label, at: item.at ?? item.to, op: item.op, text: item.text,
      format: item.format ?? 'json', status: item.status, refs: item.refs, outcome: item.outcome,
      value, before, compare, paired, beat, index: stages.length, explicit: item.marks,
      marks: changes(value, compare ? before : undefined, item.marks)
    };
    stages.push(stage);
    byId.set(stage.id, stage);
    if (!byBeat.has(beat)) byBeat.set(beat, []);
    byBeat.get(beat).push(stage);
  });
  const lineage = (view.lineage ?? []).map(link => ({
    from: lineageEnd(link.from), to: lineageEnd(link.to), op: link.op
  })).filter(link => [link.from, link.to].every(end => getPath(byId.get(end.id)?.value, end.path) !== undefined));
  return { stages, byBeat, byId, lineage, positions: Array.from(byBeat.keys()) };
}

/** @param {object} model @param {number} pos */
function dataPosition(model, pos) {
  const active = model.byBeat.get(pos) ?? [];
  const states = model.stages.map(stage => stage.beat === pos ? 'active' : stage.beat < pos ? 'visited' : 'upcoming');
  const next = model.positions.find(n => n > pos);
  const previous = model.positions.filter(n => n < pos).at(-1);
  return { active, states, next: next ?? pos, previous: previous ?? -1 };
}

return { dataModel, dataPosition };
})();

// engine/src/views/data/view.js
const __vx27 = (function () {
const { h, icon, clear, on } = __vx1;
const { dataText, renderLabel, renderRich } = __vx7;
const { getPath } = __vx8;
const { renderJson } = __vx10;
const { renderCode } = __vx12;
const { beatPlayer } = __vx18;
const { context, createStage, evidence, statusOf } = __vx24;
const { schema } = __vx25;
const { dataModel, dataPosition } = __vx26;

// A collapsed field still has a visible anchor for lineage. The JSON viewer
// below the anchor owns the full value and all expansion controls.
function preview(value) {
  if (Array.isArray(value)) return '[' + value.length + ']';
  if (value && typeof value === 'object') return '{…}';
  if (typeof value === 'string' && value.length > 200) return JSON.stringify(Array.from(value).slice(0, 200).join('') + '…');
  return JSON.stringify(value);
}

function values(item, ctx, showBase) {
  const el = h('div', { class: 'vx-stage-values' });
  if (showBase && item.before !== undefined) {
    el.append(renderJson({
      title: ctx.t(item.paired ? 'data.input' : 'data.before'), value: item.before,
      before: item.compare ? item.value : undefined, marks: item.explicit
    }, ctx, { original: true }));
  }
  el.append(renderJson({
    title: showBase && item.before !== undefined ? ctx.t(item.paired ? 'data.output' : 'data.after') : undefined,
    value: item.value, before: item.compare ? item.before : undefined, marks: item.explicit, format: item.format
  }, ctx));
  return el;
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(schema.cursors(def)[0].key);
  const stage = createStage(host, cursor);
  const { root, scroll } = stage;
  const cards = new Map(), fields = new Map();
  let ctx, model, resolution, player, state, track, offClick, offScroll;
  let first, end, stride;
  function highlight(link) {
    for (const map of fields.values()) for (const el of map.values()) el.removeAttribute('data-vx-linked');
    if (!link) return;
    for (const { id, path } of [link.from, link.to]) {
      const field = fields.get(id)?.get(path);
      if (field) field.dataset.vxLinked = 'true';
    }
  }
  function lineage(links) {
    const list = h('div', { class: 'vx-lineage', dir: ctx.dir });
    function endpoint(end) {
      return h('span', null, renderLabel(model.byId.get(end.id).label, ctx),
        end.path ? h('bdi', { dir: 'ltr' }, dataText(end.path, ctx)) : null);
    }
    for (const link of links) {
      list.append(h('button', { type: 'button', dataset: { vxAction: 'lineage' },
        onpointerenter: () => highlight(link), onpointerleave: () => highlight(null),
        onfocus: () => highlight(link), onblur: () => highlight(null), onclick: () => highlight(link)
      }, endpoint(link.from), icon('arrow'), endpoint(link.to), link.op ? renderLabel(link.op, ctx) : null));
    }
    return list;
  }

  function card(item) {
    const action = resolution ? 'seek' : 'select';
    const button = h('button', {
      type: 'button', class: 'vx-stage-title', dir: 'ltr',
      dataset: { vxKey: item.id, vxStage: item.id, vxNode: item.id, vxAction: action, vxStep: resolution ? item.id : undefined },
      'aria-label': ctx.tx(item.label).s
    }, h('bdi', { dir: 'ltr' }, item.index + 1),
    h('span', { dir: ctx.dir }, renderLabel(item.label, ctx)), evidence(item, ctx),
    item.outcome ? icon(item.outcome) : null);
    const activate = stage.register(item.id, button, resolution ? null : 'stage', () => player.seek(item.beat));
    const body = h('article', { class: 'vx-stage-card', dataset: { vxBox: item.id },
      onclick(event) { if (!event.target.closest('button,a') && !root.ownerDocument.getSelection()?.toString()) activate(event); }
    }, button);
    cards.set(item.id, { body, button });
    const related = model.lineage.filter(link => link.from.id === item.id || link.to.id === item.id);
    const paths = new Map();
    for (const link of related) {
      for (const { id, path } of [link.from, link.to]) {
        if (id !== item.id || paths.has(path)) continue;
        const value = getPath(item.value, path);
        const field = path ? h('div', { class: 'vx-stage-field', dir: 'ltr', dataset: { vxField: path, vxCell: path } },
          dataText(path, ctx), h('span', null, dataText(preview(value), ctx))) : body;
        if (path) body.append(field);
        paths.set(path, field);
      }
    }
    fields.set(item.id, paths);
    if (resolution && related.length) body.append(lineage(related.filter(link => link.to.id === item.id)));
    const removed = Object.values(item.marks).some(mark => mark === 'removed' || mark === 'rejected');
    body.append(values(item, ctx, item.paired || removed));
    return body;
  }

  function draw(center) {
    stage.begin();
    cards.clear();
    fields.clear();
    const width = Math.min(336, Math.max(240, scroll.clientWidth - 48));
    stride = width + 112;
    const count = model.stages.length;
    first = count > 200 ? Math.max(0, center - 40) : 0;
    end = count > 200 ? Math.min(count, center + 41) : count;
    while (first > 0 && model.stages[first - 1].beat === model.stages[first].beat) first--;
    while (end < count && model.stages[end - 1].beat === model.stages[end].beat) end++;
    const padding = Math.max(16, (scroll.clientWidth - width) / 2);
    track = h('div', { class: 'vx-stage-track', style: {
      '--card': width + 'px', paddingInlineStart: padding + first * stride - (first ? 112 : 0) + 'px',
      paddingInlineEnd: padding + (count - end) * stride + 'px'
    } });
    for (const item of model.stages.slice(first, end)) {
      if (item.index) track.append(h('div', { class: 'vx-stage-op' },
        item.op ? renderLabel(item.op, ctx) : null, icon('arrow')));
      track.append(card(item));
    }
    scroll.replaceChildren(count ? track : h('p', { dir: ctx.dir }, ctx.t('empty.view')));
    stage.finish(id => {
      const index = model.byId.get(id)?.index;
      return [model.stages[index - 1]?.id, model.stages[index + 1]?.id];
    });
  }

  function mark() {
    for (const [id, { body, button }] of cards) {
      const item = model.byId.get(id);
      const phase = state.states[item.index];
      body.dataset.vxState = phase;
      button.dataset.vxState = phase;
      button.dataset.vxActive = String(phase === 'active');
      button.setAttribute('aria-label', ctx.tx(item.label).s + ' · ' + ctx.t('sequence.' + phase));
    }
    stage.emphasis();
  }

  function update(changed = new Set()) {
    const rebuild = !model || resolution !== cursor.resolution || changed.has('lang');
    if (rebuild) {
      ctx = context(host, cursor);
      resolution = cursor.resolution;
      model = dataModel(def, resolution);
      player = beatPlayer(cursor, host, resolution?.steps ?? model.stages,
        resolution?.beats ?? model.stages.map(stage => [stage.index]));
      if (resolution) {
        player.next = () => player.seek(state.next);
        player.prev = () => player.seek(state.previous);
      }
    }
    state = dataPosition(model, cursor.pos);
    const current = state.active[0] ?? model.byBeat.get(state.previous)?.at(-1);
    const index = current?.index ?? 0;
    if (rebuild || changed.has('size') || index < first || index >= end) draw(index);
    mark();
    if (rebuild || changed.has('size') || changed.has('pos')) {
      scroll.scrollLeft = (index + Math.max(0, state.active.length - 1) / 2) * stride * stage.touch.scale;
    }
  }

  function panels() {
    if (resolution) return [];
    const item = state.active[0];
    const list = [{
      id: 'stage', tab: 'step', order: 10, title: ctx.t('data.stage'),
      render(el) {
        clear(el);
        el.append(h('h3', { dir: ctx.dir }, renderLabel(item.label, ctx)), values(item, ctx, true));
        if (item.text) el.append(renderRich(item.text, ctx));
        for (const ref of item.refs ?? []) el.append(renderCode({ ref }, ctx));
      }
    }];
    if (model.lineage.length) list.push({
      id: 'lineage', tab: 'step', order: 20, title: ctx.t('data.lineage'),
      render(el) { el.replaceChildren(lineage(model.lineage)); }
    });
    return list;
  }

  function reveal(id) {
    const item = model.byId.get(id);
    if (!item) return null;
    if (!cards.has(id)) { draw(item.index); mark(); }
    return stage.instance.reveal(id);
  }

  function describe(selection) {
    const item = selection?.type === 'stage' && model.byId.get(selection.id);
    if (!item) return null;
    return {
      title: item.label, kindLabel: item.op, refs: item.refs, status: statusOf(item, ctx).status,
      sections: item.text ? [{ title: item.label, blocks: [{ t: 'p', text: item.text }] }] : [],
      data: [{ title: item.label, value: item.value, before: item.compare ? item.before : undefined,
        format: item.format, marks: item.explicit }]
    };
  }
  return {
    ...stage.instance, update, panels, describe, reveal, player: () => player,
    focusOrder: () => model.stages.map(item => item.id),
    mount(el) {
      el.append(root);
      update();
      offClick = on(scroll, 'click', e => {
        if (e.target.closest('.vx-json')) stage.rove();
      });
      offScroll = on(scroll, 'scroll', () => {
        if (model.stages.length <= 200) return;
        const center = Math.min(model.stages.length - 1, Math.max(0, Math.round(scroll.scrollLeft / stride / stage.touch.scale)));
        if ((first > 0 && center < first + 10) || (end < model.stages.length && center > end - 10)) {
          draw(center);
          mark();
        }
      });
    },
    unmount() { offClick?.(); offScroll?.(); stage.instance.unmount(); }
  };
}

const view = { type: 'data', create };

return { view };
})();

// engine/src/views/data/strings.js
const __vx28 = (function () {
const strings = {
  ar: { stage: 'المرحلة', lineage: 'مسار الحقول', before: 'قبل', after: 'بعد', input: 'المدخل', output: 'المخرج' },
  en: { stage: 'Stage', lineage: 'Field lineage', before: 'Before', after: 'After', input: 'Input', output: 'Output' }
};

return { strings };
})();

// engine/src/core/measure.js
const __vx29 = (function () {
const { h, on } = __vx1;

/**
 * Both labels participate in sizing, including when the shorter one is visible.
 * Each bdi can contain technical runs prepared by the text renderer.
 * @param {HTMLElement} ar
 * @param {HTMLElement} en
 * @param {'ar' | 'en'} lang
 */
function bilingualLabel(ar, en, lang) {
  function setLang(active) {
    ar.setAttribute('aria-hidden', String(active !== 'ar'));
    en.setAttribute('aria-hidden', String(active !== 'en'));
  }
  ar.lang = 'ar';
  ar.dir = 'rtl';
  en.lang = 'en';
  en.dir = 'ltr';
  setLang(lang);
  return { el: h('span', { class: 'vx-bilingual' }, ar, en), setLang };
}

/**
 * Await ready once at boot. Mount all labels before read(), and invalidate
 * after changing content or constraints. A visibility toggle needs no read.
 * @param {() => void} relayout
 */
function createMeasure(relayout) {
  let cache = new WeakMap();
  let disposed = false;
  let off;
  const fonts = document.fonts;

  function invalidate() {
    cache = new WeakMap();
  }

  const ready = new Promise(resolve => {
    const timer = setTimeout(resolve, 2000);
    fonts.ready.then(() => {
      clearTimeout(timer);
      resolve();
    });
  }).then(() => {
    if (disposed) return;
    off = on(fonts, 'loadingdone', () => {
      invalidate();
      relayout();
    }, { once: true });
  });

  /** @param {Map<string, HTMLElement>} elements */
  function sizes(elements) {
    const result = new Map();
    for (const [id, el] of elements) {
      let size = cache.get(el);
      if (!size) {
        // Layout dimensions exclude the current pan/zoom transform.
        size = { width: el.offsetWidth, height: el.offsetHeight };
        cache.set(el, size);
      }
      result.set(id, size);
    }
    return result;
  }

  return {
    ready,
    read(nodes, edgeLabels) {
      return { nodes: sizes(nodes), edgeLabels: sizes(edgeLabels) };
    },
    invalidate,
    destroy() {
      disposed = true;
      off?.();
      invalidate();
    }
  };
}

return { bilingualLabel, createMeasure };
})();

// engine/src/views/graph/model.js
const __vx30 = (function () {
const { edgeKey, isId } = __vx3;
const { list, own, record } = __vx13;

/** Build the containment and coverage indexes once per view.
 * @param {object} view @returns {object}
 */
function topology(view) {
  const nodes = new Map(), groups = new Map(), parent = new Map(), covers = new Map();
  const declared = new Set();
  for (const n of list(own(view, 'nodes'))) {
    const id = typeof n === 'string' ? n : own(n, 'id');
    if (!isId(id)) continue;
    nodes.set(id, typeof n === 'string' ? { id } : n);
    if (isId(own(n, 'group'))) parent.set(id, n.group);
    for (const key of list(own(n, 'covers'))) if (!covers.has(key)) covers.set(key, id);
  }
  for (const g of list(own(view, 'groups'))) {
    if (!isId(own(g, 'id'))) continue;
    groups.set(g.id, g);
    if (own(g, 'collapsed')) declared.add(g.id);
    if (isId(own(g, 'parent'))) parent.set(g.id, g.parent);
    for (const key of list(own(g, 'nodes'))) if (nodes.has(key)) parent.set(key, g.id);
  }
  const ancestors = new Map(), members = new Map();
  for (const key of [...nodes.keys(), ...groups.keys()]) {
    const chain = [];
    for (let p = parent.get(key); groups.has(p) && !chain.includes(p); p = parent.get(p)) {
      chain.unshift(p);
      if (nodes.has(key)) members.set(p, (members.get(p) ?? 0) + 1);
    }
    ancestors.set(key, chain);
  }
  return { nodes, groups, parent, covers, ancestors, declared, members };
}

/** @param {object} index @param {string} key @param {Set<string>} [collapsed]
 * @returns {{how:string,id:string|null}}
 */
function resolveEndpoint(index, key, collapsed = index.declared) {
  const direct = index.nodes.has(key);
  const id = direct ? key : index.covers.get(key);
  if (!id) return { how: 'off', id: null };
  const group = index.ancestors.get(id).find(g => collapsed.has(g));
  return group ? { how: 'group', id: group } : { how: direct ? 'node' : 'covers', id };
}

/** @param {object} view @returns {object[]} */
function keyedEdges(view) {
  const counts = new Map();
  const edges = [];
  for (const edge of list(own(view, 'edges'))) {
    if (!record(edge)) continue;
    const pair = edgeKey(own(edge, 'from'), own(edge, 'to'));
    if (!pair) continue;
    const n = (counts.get(pair) ?? 0) + 1;
    counts.set(pair, n);
    edges.push({ ...edge, key: own(edge, 'id') ?? edgeKey(edge.from, edge.to, n) });
  }
  return edges;
}

/** @param {number} scale @returns {string} */
function zoomBand(scale) {
  return scale < 0.5 ? 'blocks' : scale < 0.85 ? 'compact' : 'full';
}

/** @param {object} node @param {object} entities @returns {string[]} */
function filtersOf(node, entities) {
  const tags = list(own(own(entities, node.id), 'tags')).filter(tag => typeof tag === 'string');
  const kind = own(node, 'kind'), status = own(node, 'status');
  return [...(typeof kind === 'string' ? ['kind:' + kind] : []), ...(typeof status === 'string' ? ['status:' + status] : []),
    ...tags.map(tag => 'tag:' + tag)];
}

/** Filters are an emphasis layer. They never remove a playback endpoint.
 * @param {object} view
 * @param {{collapsed?:Set<string>,filters?:Set<string>,level?:number,zoom?:number,band?:string,entities?:object}} [options]
 * @returns {object}
 */
function visibleModel(view, options = {}) {
  const index = topology(view);
  const band = options.band ?? zoomBand(options.zoom ?? 1);
  const collapsed = new Set(options.collapsed ?? index.declared);
  if (band === 'blocks') {
    for (const id of index.groups.keys()) if (!index.parent.has(id)) collapsed.add(id);
  }
  const representative = new Map(), matches = new Set();
  for (const [id, chain] of index.ancestors) {
    representative.set(id, chain.find(g => collapsed.has(g)) ?? id);
  }
  const nodes = [], groups = [], edges = [];
  for (const [id, node] of index.nodes) {
    const visible = representative.get(id);
    if (!options.filters?.size || filtersOf(node, options.entities).some(f => options.filters.has(f))) {
      matches.add(visible);
    }
    if (visible === id) nodes.push({ ...node, group: index.parent.get(id), dimmed: !matches.has(id) });
  }
  for (const [id, group] of index.groups) {
    if (representative.get(id) !== id) continue;
    groups.push({ ...group, collapsed: collapsed.has(id), count: index.members.get(id) ?? 0,
      depth: index.ancestors.get(id).length, dimmed: collapsed.has(id) && !matches.has(id) });
  }
  const bundles = new Map(), byKey = new Map(), pairs = new Map();
  for (const edge of keyedEdges(view)) {
    const from = representative.get(edge.from), to = representative.get(edge.to);
    if (!from || !to || (from === to && (edge.from !== from || edge.to !== to))) continue;
    const pair = edgeKey(from, to);
    const bundle = collapsed.has(from) || collapsed.has(to);
    const bucket = pair + (edge.bidir ? ':both' : '');
    let item = bundle && bundles.get(bucket);
    if (!item) {
      item = { ...edge, from, to, count: 0, keys: [] };
      edges.push(item);
      if (!pairs.has(pair)) pairs.set(pair, item);
      if (bundle) bundles.set(bucket, item);
    }
    item.keys.push(edge.key);
    item.count++;
    byKey.set(edge.key, item);
  }
  return { id: view.id, layout: view.layout ?? {}, level: options.level ?? view.level, band,
    nodes, groups, edges, index, representative, matches, collapsed, byKey, pairs };
}

/** @param {object} model @param {object} step @returns {object} */
function connection(model, step) {
  const resolve = key => resolveEndpoint(model.index, key, model.collapsed).id;
  if (step.at) return { to: resolve(step.at), local: true, outside: !resolve(step.at) };
  const from = resolve(step.from), to = resolve(step.to);
  if (!from || !to) return { from, to, outside: true };
  if (from === to) return { to, local: true };
  const via = isId(step.via) && model.byKey.get(step.via);
  const edge = via && ((via.from === from && via.to === to) || (via.to === from && via.from === to))
    ? via : model.pairs.get(edgeKey(from, to)) ?? model.pairs.get(edgeKey(to, from));
  return { from, to, edge: edge?.key, reverse: edge?.to === from, temporary: !edge };
}

return { topology, resolveEndpoint, keyedEdges, zoomBand, filtersOf, visibleModel, connection };
})();

// engine/src/views/graph/schema.js
const __vx31 = (function () {
const { SHAPES, array, enumeration, object, own, list, record } = __vx13;
const { MAX_NODES, MAX_GROUPS, MAX_EDGES, MAX_GROUP_DEPTH, MIN_GRID_COORD, MAX_GRID_COORD, MIN_MANUAL_COORD, MAX_MANUAL_COORD } = __vx2;
const { expandedPaths, detached } = __vx17;
const { isId, stepId } = __vx3;
const { defaultStatus } = __vx16;
const { parseRef } = __vx4;
const { topology, resolveEndpoint, keyedEdges, visibleModel, connection } = __vx30;

const variants = new Map([
  ['architecture', ['layered', 'TB', 'flow', 'process']],
  ['flowchart', ['layered', 'TB', 'flow', 'process']],
  ['state', ['layered', 'LR', 'transition', 'state']],
  ['dependency', ['layered', 'LR', 'dependency', 'process']],
  ['concept', ['radial', 'TB', 'relation', 'concept']],
  ['erd', ['layered', 'LR', 'relation', 'data']],
  ['class', ['layered', 'TB', 'relation', 'data']],
  ['tree', ['layered', 'TB', 'contains', 'process']],
  ['network', ['layered', 'LR', 'flow', 'network']]
]);
const row = object({ name: 'String', type: 'String', key: enumeration('pk fk uk'), note: 'Label' }, 'name');
const nodeShape = object({
  id: 'Id', name: 'Label', kind: 'Kind', icon: 'BuiltinKind', sub: 'Label', summary: 'Text',
  covers: array('Id'), group: 'Id', rows: array(row), status: 'Status', emphasis: enumeration('primary muted'),
  x: 'Number', y: 'Number', drill: 'Id'
}, 'id', SHAPES.Entity.aliases);
const groupShape = object({
  id: 'Id', label: 'Label', kind: enumeration('boundary layer lane zone'), parent: 'Id',
  nodes: array('Id'), collapsed: 'Boolean', summary: 'Text'
}, 'id label', { name: 'label', title: 'label', description: 'summary', desc: 'summary', text: 'summary' });
const edgeShape = object({
  id: 'Id', from: 'Id', to: 'Id', label: 'Label',
  kind: enumeration('flow async return data event dependency contains inherits implements relation transition sync'),
  card: { kind: 'tuple', items: ['String', 'String'] }, bidir: 'Boolean', status: 'Status', text: 'Text', refs: 'Refs'
}, 'from to', SHAPES.Step.aliases);
const shape = object({
  ...SHAPES.ViewBase.fields, type: { kind: 'const', value: 'graph' },
  variant: enumeration([...variants.keys()].join(' ')),
  layout: object({ mode: enumeration('layered lanes radial grid manual'), dir: enumeration('TB LR'),
    spacing: enumeration('compact normal roomy'), sameAs: 'Id' }),
  nodes: array({ kind: 'union', items: ['Id', nodeShape] }, MAX_NODES),
  groups: array(groupShape, MAX_GROUPS), edges: array(edgeShape, MAX_EDGES),
  flow: { kind: 'union', items: ['Id', 'Flow'] }, scenario: 'Id'
}, 'id type title', SHAPES.ViewBase.aliases);

function fill(item, key, value) {
  if (own(item, key) === undefined && value != null) item[key] = value;
}

function status(ctx, owner, basis) {
  const refs = own(owner, 'refs') ?? own(owner, 'ref');
  const disk = (Array.isArray(refs) ? refs : [refs]).some(ref =>
    own(ctx.doc.rendered?.sources, parseRef(ref)?.src)?.origin === 'disk');
  return defaultStatus(basis, disk);
}

// View normalization runs before the shared flow pass assigns step ids.
function stepsOf(flow) {
  const scenarios = list(own(flow, 'scenarios')).filter(record).map(s => {
    let ordinal = 0;
    return { id: s.id, extends: s.extends, upto: s.upto, steps: list(s.steps).map(step => {
      if (!record(step) || step.use !== undefined) return step;
      ordinal++;
      return { ...step, id: step.id ?? stepId(s.id, ordinal) };
    }) };
  });
  const paths = expandedPaths({ scenarios });
  return scenarios.flatMap(s => paths.get(s.id)?.steps ?? []);
}

function deriveEdges(view, steps, kind) {
  const index = topology(view);
  const open = new Set();
  const pairs = new Map();
  for (const step of steps) {
    if (!step.from || !step.to) continue;
    const from = resolveEndpoint(index, step.from, open).id;
    const to = resolveEndpoint(index, step.to, open).id;
    if (!from || !to || from === to) continue;
    const pair = [from, to].sort().join('>');
    if (!pairs.has(pair)) pairs.set(pair, Object.assign(Object.create(null), { from, to, kind: 'async' }));
    if (!step.async && !['event', 'emit'].includes(step.kind)) pairs.get(pair).kind = kind;
  }
  return [...pairs.values()];
}

function normalize(view, ctx) {
  fill(view, 'level', 2);
  fill(view, 'variant', 'architecture');
  const [mode, dir, edgeKind, nodeKind] = variants.get(view.variant) ?? variants.get('architecture');
  fill(view, 'layout', Object.create(null));
  if (record(view.layout)) {
    fill(view.layout, 'mode', mode);
    fill(view.layout, 'dir', dir);
    fill(view.layout, 'spacing', 'normal');
  }
  if (record(view.flow) && isId(view.id)) view.flow = ctx.addFlow(view.id + '.flow', view.flow);
  const flow = ctx.flowById(view.flow);
  const steps = flow && (view.nodes === undefined || view.edges === undefined) ? stepsOf(flow) : [];
  if (view.nodes === undefined) {
    const ids = new Set();
    for (const g of list(view.groups)) for (const id of list(g?.nodes)) if (isId(id)) ids.add(id);
    for (const s of steps) for (const id of [s.from, s.to, s.at]) if (isId(id)) ids.add(id);
    view.nodes = [...ids];
  }
  for (const [i, raw] of list(view.nodes).entries()) {
    const n = typeof raw === 'string' ? detached({ id: raw }) : raw;
    if (!record(n)) continue;
    view.nodes[i] = n;
    const entity = ctx.entity(n.id);
    for (const key of ['name', 'kind', 'icon', 'sub', 'summary', 'status', 'drill']) {
      const aliases = Object.keys(nodeShape.aliases).filter(k => nodeShape.aliases[k] === key);
      if (aliases.some(k => own(n, k) !== undefined)) continue;
      const alias = aliases.find(k => own(entity, k) !== undefined);
      fill(n, key, detached(own(entity, key) ?? own(entity, alias)));
    }
    fill(n, 'kind', nodeKind);
    fill(n, 'status', entity && status(ctx, entity, ctx.doc.meta?.basis) || defaultStatus(view.basis, false));
  }
  for (const g of list(view.groups)) {
    if (!record(g)) continue;
    fill(g, 'kind', 'boundary');
    fill(g, 'collapsed', false);
  }
  if (view.edges === undefined && flow) view.edges = deriveEdges(view, steps, edgeKind);
  for (const e of list(view.edges)) {
    if (!record(e)) continue;
    if (e.kind === 'sync') e.kind = 'flow';
    fill(e, 'kind', edgeKind);
    fill(e, 'bidir', false);
    fill(e, 'status', status(ctx, e, view.basis));
  }
}

function refs(view) {
  const refs = [];
  if (view.flow !== undefined) refs.push({ path: 'flow', space: 'flow', id: view.flow });
  if (view.scenario !== undefined) refs.push({ path: 'scenario', space: 'scenario', id: view.scenario });
  for (const [i, n] of list(view.nodes).entries()) {
    if (n?.drill !== undefined) refs.push({ path: `nodes[${i}].drill`, space: 'view', id: n.drill });
  }
  return refs;
}

function cursors(view) {
  const flowId = own(view, 'flow');
  if (!isId(flowId)) return [];
  return view.scenario === undefined ? [{ key: flowId, flowId }] :
    [{ key: flowId + '@' + view.id, flowId, scenario: view.scenario }];
}

function addressables(view, ctx) {
  const { nodes, groups } = topology(view);
  const targets = [];
  for (const [id, n] of nodes) {
    targets.push({ id, type: 'entity', entity: ctx.entity(id) ? id : undefined, label: n.name });
  }
  for (const [id, g] of groups) targets.push({ id, type: 'group', label: g.label });
  for (const e of keyedEdges(view)) targets.push({ id: e.key, type: 'edge', label: e.label ?? e.key });
  return targets;
}

/** @param {object} view @param {string} id @param {object} ctx
 * @param {Set<string>} [collapsed] @returns {{how:string,id:string|null}}
 */
function endpoint(view, id, ctx, collapsed) {
  return resolveEndpoint(topology(view), id, collapsed);
}

function validate(view, ctx) {
  const { report } = ctx;
  const nodes = list(view.nodes), groups = list(view.groups), edges = list(view.edges);
  if (!nodes.length) report('E030', 'nodes', 'No nodes');
  if (nodes.length > MAX_NODES || groups.length > MAX_GROUPS || edges.length > MAX_EDGES) return;
  const model = visibleModel(view);
  const ids = new Set(), members = new Map(), occupied = new Set(), covered = new Set();
  const index = model.index;
  function register(id, field) {
    if (!isId(id)) return;
    if (ids.has(id)) report('E010', field + '.id', id);
    ids.add(id);
  }
  function assign(id, group, path) {
    if (!index.nodes.has(id) || !index.groups.has(group) || (members.has(id) && members.get(id) !== group)) {
      report('E032', path, id);
    } else {
      members.set(id, group);
      occupied.add(group);
    }
  }
  const mode = view.layout?.mode;
  for (const [i, n] of nodes.entries()) {
    if (!record(n)) continue;
    const p = `nodes[${i}]`;
    register(n.id, p);
    if (!ctx.entity(n.id) && n.name === undefined) report('E030', p, n.id);
    if (n.group !== undefined) assign(n.id, n.group, p + '.group');
    for (const [j, key] of list(n.covers).entries()) {
      if (covered.has(key) || index.nodes.has(key)) report('E030', `${p}.covers[${j}]`, key);
      covered.add(key);
    }
    if (mode === 'manual' || mode === 'grid') {
      for (const k of ['x', 'y']) {
        const v = n[k];
        if (v === undefined) report('E004', p + '.' + k, k);
        else if (!Number.isFinite(v) || (mode === 'grid'
          ? !Number.isInteger(v) || v < MIN_GRID_COORD || v > MAX_GRID_COORD
          : v < MIN_MANUAL_COORD || v > MAX_MANUAL_COORD)) report('E005', p + '.' + k, v);
      }
    }
    const names = typeof n.name === 'string' ? [n.name] : Object.values(n.name ?? {});
    if (names.some(s => typeof s === 'string' && s.length > 48)) report('W210', p + '.name', n.name);
    if (['verified', 'measured'].includes(n.status) && !ctx.entity(n.id)?.refs && !ctx.entity(n.id)?.ref) {
      report(n.status === 'verified' ? 'W240' : 'W260', p + '.status', n.status);
    }
  }
  for (const [i, g] of groups.entries()) {
    if (!record(g)) continue;
    const p = `groups[${i}]`;
    register(g.id, p);
    for (const [j, id] of list(g.nodes).entries()) assign(id, g.id, `${p}.nodes[${j}]`);
    if (g.parent !== undefined) {
      if (!index.groups.has(g.parent) || index.ancestors.get(g.id)?.includes(g.id)) report('E032', p + '.parent', g.parent);
      else if (index.ancestors.get(g.id)?.length >= MAX_GROUP_DEPTH) report('E006', p + '.parent', g.parent);
      occupied.add(g.parent);
    }
  }
  groups.forEach((g, i) => {
    if (record(g) && !occupied.has(g.id)) report('E033', `groups[${i}]`, g.id);
  });
  for (const [i, e] of edges.entries()) {
    if (!record(e)) continue;
    const p = `edges[${i}]`;
    register(e.id, p);
    for (const k of ['from', 'to']) {
      if (!index.nodes.has(e[k]) && !index.groups.has(e[k])) report('E031', p + '.' + k, e[k]);
    }
    if (!list(e.refs).length && ['verified', 'measured'].includes(e.status)) {
      report(e.status === 'verified' ? 'W240' : 'W260', p + '.status', e.status);
    }
  }
  const seen = new Set([view.id]);
  for (let id = view.layout?.sameAs; id !== undefined;) {
    const target = ctx.view(id);
    if (target?.type !== 'graph' || seen.has(id)) {
      report('E034', 'layout.sameAs', id);
      break;
    }
    seen.add(id);
    id = target.layout?.sameAs;
  }
  if (nodes.length > 60 || (nodes.length > 25 && !groups.length)) report('W220', 'nodes', nodes.length);
  if ((view.level === 1 && nodes.length > 9) || (view.level === 2 && nodes.length > 15 && !groups.length)) {
    report('W221', 'nodes', nodes.length);
  }
  const flow = ctx.flow(view.flow);
  // The shared target index also includes nodes and groups. A via which
  // matches one of those must still name an explicit edge on a bound graph.
  const edgeIds = new Set();
  for (const other of list(ctx.doc.views)) {
    if (other?.type !== 'graph' || other.flow !== view.flow) continue;
    for (const edge of list(other.edges)) if (isId(edge?.id)) edgeIds.add(edge.id);
  }
  for (const [id, path] of expandedPaths(flow)) {
    let outside = false;
    for (const [i, s] of path.steps.entries()) {
      if (isId(s.via) && !edgeIds.has(s.via) && (index.nodes.has(s.via) || index.groups.has(s.via))) {
        report('E034', `flow.${path.path}.steps[${i}].via`, s.via, 'Use the id of an edge in a graph bound to this flow.');
      }
      const result = connection(model, s);
      if (result.outside) outside = true;
      if (result.temporary && index.nodes.has(result.from) && index.nodes.has(result.to)) {
        report('W300', 'edges', s.id);
      }
    }
    if (outside) report('W301', 'flow.' + path.path, id);
  }
}

const schema = { type: 'graph', shape, modes: ['architecture'], normalize, validate,
  refs, cursors, addressables, endpoint };

return { endpoint, schema };
})();

// engine/src/views/graph/strings.js
const __vx32 = (function () {
const ar = Object.create(null);
const en = Object.create(null);
const names = [
  ['actor', 'شخص', 'Actor'], ['ui', 'واجهة', 'Interface'], ['client', 'عميل', 'Client'],
  ['service', 'خدمة', 'Service'], ['process', 'عملية', 'Process'], ['function', 'دالة', 'Function'],
  ['worker', 'عامل', 'Worker'], ['model', 'نموذج', 'Model'], ['agent', 'وكيل', 'Agent'],
  ['tool', 'أداة', 'Tool'], ['auth', 'مصادقة', 'Authentication'], ['decision', 'قرار', 'Decision'],
  ['store', 'مخزن', 'Store'], ['data', 'بيانات', 'Data'], ['cache', 'ذاكرة مؤقتة', 'Cache'],
  ['queue', 'طابور', 'Queue'], ['file', 'ملف', 'File'], ['event', 'حدث', 'Event'],
  ['external', 'خارجي', 'External'], ['network', 'شبكة', 'Network'], ['note', 'ملاحظة', 'Note'],
  ['concept', 'مفهوم', 'Concept'], ['state', 'حالة', 'State'], ['start', 'بداية', 'Start'],
  ['end', 'نهاية', 'End'], ['success', 'نجاح', 'Success'], ['error', 'خطأ', 'Error'],
  ['expand', 'وسّع المجموعة', 'Expand group'], ['collapse', 'اطوِ المجموعة', 'Collapse group'],
  ['boundary', 'حدود', 'Boundary'], ['layer', 'طبقة', 'Layer'], ['lane', 'مسار', 'Lane'],
  ['zone', 'منطقة', 'Zone'], ['flow', 'تدفّق', 'Flow'], ['async', 'غير متزامن', 'Asynchronous'],
  ['return', 'عودة', 'Return'], ['dependency', 'اعتماد', 'Dependency'], ['contains', 'يحتوي', 'Contains'],
  ['inherits', 'يرث', 'Inherits'], ['implements', 'يُطبّق', 'Implements'],
  ['relation', 'علاقة', 'Relation'], ['transition', 'انتقال', 'Transition'],
  ['compute', 'معالجة', 'Compute'],
  ['connection', 'من {from} إلى {to}', 'From {from} to {to}'],
  ['fallback', 'تعذّر ترتيب الطبقات. استُخدمت شبكة.', 'Layered layout failed. Using a grid.']
];
for (const [key, arabic, english] of names) {
  ar[key] = arabic;
  en[key] = english;
}

const strings = { ar, en };

return { strings };
})();

// engine/src/views/graph/route.js
const __vx33 = (function () {
/** @param {object} box @returns {{x:number,y:number}} */
function center(box) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** @param {object} a @param {object} b @param {number} [gap] @returns {boolean} */
function intersects(a, b, gap = 0) {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

function inside(p, box) {
  return p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;
}

function clip(box, p) {
  const c = center(box);
  const dx = p.x - c.x, dy = p.y - c.y;
  const k = 0.5 / (Math.max(Math.abs(dx) / box.width, Math.abs(dy) / box.height) || 1);
  return { x: c.x + dx * k, y: c.y + dy * k };
}

// Intersect the parameter intervals in which the segment lies inside each slab.
function crosses(a, b, box, gap) {
  let lo = 0, hi = 1;
  for (const axis of ['x', 'y']) {
    const min = box[axis] - gap;
    const max = box[axis] + box[axis === 'x' ? 'width' : 'height'] + gap;
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (a[axis] <= min || a[axis] >= max) return false;
    } else {
      const p = (min - a[axis]) / delta, q = (max - a[axis]) / delta;
      lo = Math.max(lo, Math.min(p, q));
      hi = Math.min(hi, Math.max(p, q));
      if (hi <= lo) return false;
    }
  }
  return true;
}

/** @param {object[]} points @param {object} box @param {number} [gap] @returns {boolean} */
function crossesBox(points, box, gap = 0) {
  for (let i = 1; i < points.length; i++) if (crosses(points[i - 1], points[i], box, gap)) return true;
  return false;
}

const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const xy = p => p.x + ' ' + p.y;

function smooth(points) {
  let d = 'M' + xy(points[0]);
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1];
    const r = Math.min(10, distance(p, a) / 2, distance(p, b) / 2);
    if (r) d += ' L' + xy(mix(p, a, r / distance(p, a))) + ' Q' + xy(p) + ' ' + xy(mix(p, b, r / distance(p, b)));
  }
  return d + ' L' + xy(points.at(-1));
}

function endpoints(a, b, bends) {
  const outer = bends.filter(p => !inside(p, a) && !inside(p, b));
  return [clip(a, outer[0] ?? center(b)), ...outer, clip(b, outer.at(-1) ?? center(a))];
}

function detour(a, b, boxes, initial) {
  const blocked = points => boxes.some(box => box !== a && box !== b && crossesBox(points, box, 4));
  if (!blocked(initial)) return initial;
  const p = center(a), q = center(b);
  const candidates = [];
  const xs = new Set(), ys = new Set();
  for (const box of boxes) {
    xs.add(box.x - 14);
    xs.add(box.x + box.width + 14);
    ys.add(box.y - 14);
    ys.add(box.y + box.height + 14);
  }
  for (const x of xs) candidates.push([{ x, y: p.y }, { x, y: q.y }]);
  for (const y of ys) candidates.push([{ x: p.x, y }, { x: q.x, y }]);
  const cost = v => distance(p, v[0]) + distance(v[0], v[1]) + distance(v[1], q);
  candidates.sort((u, v) => cost(u) - cost(v));
  for (const bends of candidates) {
    if (inside(bends[0], a) || inside(bends[1], b)) continue;
    const path = endpoints(a, b, bends);
    if (path.length === 4 && !blocked(path)) return path;
  }
  return initial;
}

/** Geometry for one edge, also used for temporary playback connectors.
 * @param {object} a @param {object} b @param {object[]} boxes
 * @param {object[]} [bends] @param {number} [offset] @returns {object}
 */
function route(a, b, boxes, bends = [], offset = 0) {
  const p = center(a), q = center(b);
  let points;
  if (a === b) {
    const x = a.x + a.width, y = p.y, r = 32 + Math.abs(offset);
    points = [{ x, y: y - 10 }, { x: x + r, y: y - 24 }, { x: x + r, y: y + 24 }, { x, y: y + 10 }];
  } else {
    if (!bends.length && offset) {
      const m = mix(p, q, 0.5), k = offset / (distance(p, q) || 1);
      bends = [{ x: m.x - (q.y - p.y) * k, y: m.y + (q.x - p.x) * k }];
    }
    points = detour(a, b, boxes, endpoints(a, b, bends));
  }
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  return { points, d: smooth(points), lengths };
}

/** @param {object} path @param {number} t @returns {object} */
function pointAt(path, t) {
  const { lengths, points } = path;
  const s = lengths.at(-1) * t;
  let i = 1;
  while (i < lengths.length - 1 && s > lengths[i]) i++;
  return mix(points[i - 1], points[i], (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
}

function plate(path, size, obstacles) {
  const { width, height } = size;
  function at(p) {
    return { x: p.x - width / 2, y: p.y - height / 2, width, height };
  }
  const free = b => !obstacles.some(other => intersects(b, other, 4));
  for (const k of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const box = at(pointAt(path, k));
    if (free(box)) return box;
  }
  const p = pointAt(path, 0.5);
  // Once past the rightmost obstacle a free plate is guaranteed.
  let right = p.x;
  for (const b of obstacles) right = Math.max(right, b.x + b.width);
  for (let radius = 16; radius < right - p.x + width; radius += 16) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const box = at({ x: p.x + dx * radius, y: p.y + dy * radius });
      if (free(box)) return box;
    }
  }
  return at({ x: right + width / 2 + 4, y: p.y });
}

/** @param {object} model @param {Map} boxes @param {Map} labels @param {Map} [hints] @param {boolean} [fallback]
 * @returns {Map}
 */
function routes(model, boxes, labels, hints = new Map(), fallback = false) {
  const paths = new Map(), counts = new Map(), used = new Map();
  const obstacles = [...boxes.values()].filter(b => !b.expanded);
  const plates = obstacles.concat([...boxes.values()].filter(b => b.expanded).map(b => ({ ...b, height: b.title })));
  const pair = e => [e.from, e.to].sort().join('>');
  for (const e of model.edges) counts.set(pair(e), (counts.get(pair(e)) ?? 0) + 1);
  for (const edge of model.edges) {
    const a = boxes.get(edge.from), b = boxes.get(edge.to);
    if (!a || !b) continue;
    const key = pair(edge), i = used.get(key) ?? 0;
    used.set(key, i + 1);
    const offset = a === b ? i * 16 : (i - (counts.get(key) - 1) / 2) * (edge.from < edge.to ? 36 : -36);
    const path = fallback ? route(a, b, []) : route(a, b, obstacles, hints.get(edge.key), offset);
    const label = edge.count > 1 ? { width: 48, height: 28 } : labels.get(edge.key);
    if (label?.width && label?.height) {
      path.label = plate(path, label, plates);
      plates.push(path.label);
    }
    paths.set(edge.key, path);
  }
  return paths;
}

return { center, intersects, crossesBox, route, pointAt, routes };
})();

// engine/src/views/graph/layout.js
const __vx34 = (function () {
const { intersects, routes } = __vx33;

const pad = 16;
const gap = 40;

function bounds(items) {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    x = Math.min(x, item.x);
    y = Math.min(y, item.y);
    right = Math.max(right, item.x + (item.width ?? 0));
    bottom = Math.max(bottom, item.y + (item.height ?? 0));
  }
  if (!items.length) return { x: 0, y: 0, width: 0, height: 0 };
  return { x, y, width: right - x, height: bottom - y };
}

function geometry(model, sizes) {
  const children = new Map(), boxes = new Map();
  children.set(null, []);
  for (const g of model.groups) if (!g.collapsed) children.set(g.id, []);
  for (const item of [...model.nodes, ...model.groups]) {
    const { id } = item;
    if (boxes.has(id)) continue;
    const size = sizes.nodes.get(id);
    const width = Math.min(240, Math.max(120, Math.ceil(size?.width || 0)));
    const height = Math.max(44, Math.ceil(size?.height || 0));
    boxes.set(id, { x: 0, y: 0, width, height, title: height, expanded: children.has(id), rank: 0 });
    const parent = model.index.parent.get(id);
    (children.get(parent) ?? children.get(null)).push(id);
  }
  const leaves = [...boxes.keys()].filter(id => !children.has(id));
  return { model, sizes, boxes, children, leaves, hints: new Map(), horizontal: model.layout.dir === 'LR' };
}

function layered(state, dagre) {
  const { model, boxes, children, hints, sizes, horizontal } = state;
  const graph = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  graph.setGraph({ rankdir: horizontal ? 'LR' : 'TB', nodesep: 40, ranksep: 64, edgesep: 16,
    marginx: 24, marginy: 24 });
  graph.setDefaultEdgeLabel(() => ({}));
  const ids = new Map();
  const extra = model.layout.spacing === 'roomy' ? 24 : model.layout.spacing === 'compact' ? -12 : 0;
  for (const [id, b] of boxes) {
    const key = 'n' + ids.size;
    ids.set(id, key);
    graph.setNode(key, { width: b.width + extra, height: b.height + extra });
  }
  for (const [parent, members] of children) {
    if (parent) for (const id of members) graph.setParent(ids.get(id), ids.get(parent));
  }
  function leaf(id) {
    const seen = new Set();
    while (children.has(id)) {
      if (seen.has(id)) throw new Error('Cyclic group');
      seen.add(id);
      id = children.get(id)[0];
    }
    return ids.get(id);
  }
  const refs = [];
  for (const [i, e] of model.edges.entries()) {
    const v = leaf(e.from), w = leaf(e.to), name = 'e' + i;
    if (!v || !w || v === w) continue;
    const label = sizes.edgeLabels?.get(e.key);
    graph.setEdge(v, w, label ? { width: label.width, height: label.height, labelpos: 'c' } : {}, name);
    refs.push({ v, w, name, key: e.key });
  }
  dagre.layout(graph);
  for (const [id, b] of boxes) {
    const { x, y, rank } = graph.node(ids.get(id));
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid coordinate');
    b.x = x - b.width / 2;
    b.y = y - b.height / 2;
    b.rank = rank ?? (horizontal ? x : y);
  }
  for (const ref of refs) {
    const points = graph.edge(ref.v, ref.w, ref.name).points;
    if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid route');
    hints.set(ref.key, points.slice(1, -1).map(({ x, y }) => ({ x, y })));
  }
}

function shift(state, id, dx, dy) {
  const box = state.boxes.get(id);
  box.x += dx;
  box.y += dy;
  for (const child of state.children.get(id) ?? []) shift(state, child, dx, dy);
}

function enclose(state, id, children) {
  const group = state.boxes.get(id);
  if (!group || !children.length) return;
  const rect = bounds(children.map(key => state.boxes.get(key)));
  group.width = Math.max(group.width, rect.width + 2 * pad);
  group.height = rect.height + group.title + 2 * pad;
  group.x = rect.x - (group.width - rect.width) / 2;
  group.y = rect.y - group.title - pad;
  group.rank = Math.min(...children.map(key => state.boxes.get(key).rank));
}

// Reserve real title space bottom-up. A move translates the entire subtree.
function pack(state, grid = false) {
  const { children, boxes, horizontal } = state;
  let moved = false;
  function arrange(id) {
    const members = children.get(id);
    if (!members) return;
    for (const child of members) arrange(child);
    const placed = [];
    let x = 0, y = 0, row = 0;
    const cols = Math.ceil(Math.sqrt(members.length));
    for (const [i, child] of members.entries()) {
      const box = boxes.get(child);
      if (grid) {
        if (i && i % cols === 0) { x = 0; y += row + gap; row = 0; }
        shift(state, child, x - box.x, y - box.y);
        x += box.width + gap;
        row = Math.max(row, box.height);
        box.rank = y;
      } else {
        // Separate siblings only. A parent intentionally contains its children.
        let collision;
        while ((collision = placed.find(other => intersects(box, other, 8)))) {
          const dx = collision.x + collision.width + gap - box.x;
          const dy = collision.y + collision.height + gap - box.y;
          const across = horizontal ? dy > dx : dx <= dy;
          shift(state, child, across ? dx : 0, across ? 0 : dy);
          moved = true;
        }
      }
      placed.push(box);
    }
    enclose(state, id, members);
  }
  arrange(null);
  if (moved || grid) state.hints.clear();
}

function flowRanks(model, leaves) {
  const incoming = new Map(leaves.map(id => [id, 0])), out = new Map(), rank = new Map();
  for (const { from, to } of model.edges) {
    if (from === to || !incoming.has(from) || !incoming.has(to)) continue;
    if (!out.has(from)) out.set(from, []);
    out.get(from).push(to);
    incoming.set(to, incoming.get(to) + 1);
  }
  const queue = leaves.filter(id => !incoming.get(id));
  for (const id of queue) {
    for (const to of out.get(id) ?? []) {
      rank.set(to, Math.max(rank.get(to) ?? 0, (rank.get(id) ?? 0) + 1));
      incoming.set(to, incoming.get(to) - 1);
      if (!incoming.get(to)) queue.push(to);
    }
  }
  return rank;
}

// Members with the same flow rank occupy adjacent tracks in their lane.
// Reserve the widest rank before starting the next lane.
function tracks(model, lanes, leaves, rank) {
  const bands = new Map([...lanes, null].map(id => [id, new Map()]));
  for (const id of leaves) {
    const lane = [id, ...model.index.ancestors.get(id)].find(k => bands.has(k));
    const band = bands.get(lane ?? null), r = rank.get(id) ?? 0;
    if (!band.has(r)) band.set(r, []);
    band.get(r).push(id);
  }
  const result = new Map();
  let start = 0;
  for (const band of bands.values()) {
    let width = 0;
    for (const members of band.values()) {
      members.forEach((id, i) => result.set(id, start + i));
      width = Math.max(width, members.length);
    }
    start += width;
  }
  return result;
}

function place(state, mode) {
  const { model, boxes, leaves, horizontal } = state;
  const step = model.layout.spacing === 'roomy' ? 96 : model.layout.spacing === 'compact' ? 40 : 64;
  const width = Math.max(120, ...leaves.map(id => boxes.get(id).width)) + step;
  const height = Math.max(44, ...leaves.map(id => boxes.get(id).height)) + step;
  const rank = flowRanks(model, leaves);
  const lanes = model.groups.filter(g => g.kind === 'lane').map(g => g.id);
  const band = mode === 'lanes' ? tracks(model, lanes, leaves, rank) : null;
  let ring = 0, start = 0;
  for (const [i, id] of leaves.entries()) {
    const b = boxes.get(id), n = model.index.nodes.get(id);
    if (mode === 'radial') {
      if (i >= start + (ring || 1 / 6) * 6) { start = i; ring++; }
      const angle = 2 * Math.PI * (i - start) / (6 * ring || 1);
      b.x = Math.cos(angle) * width * ring - b.width / 2;
      b.y = Math.sin(angle) * height * ring - b.height / 2;
      b.rank = ring;
    } else if (mode === 'lanes') {
      const cross = band.get(id);
      b.rank = rank.get(id) ?? 0;
      b.x = (horizontal ? b.rank : cross) * width;
      b.y = (horizontal ? cross : b.rank) * height;
    } else {
      const grid = mode === 'grid';
      b.x = (n?.x ?? i) * (grid ? width : 1);
      b.y = (n?.y ?? 0) * (grid ? height : 1);
      b.rank = n?.y ?? 0;
    }
  }
  pack(state);
  if (mode === 'lanes') {
    const all = bounds([...boxes.values()]);
    for (const id of lanes) {
      const b = boxes.get(id);
      if (!b.expanded || model.index.parent.has(id)) continue;
      if (horizontal) { b.x = all.x; b.width = all.width; }
      else { b.y = all.y; b.height = all.height; }
    }
  }
}

/** Reproject a cached layout onto a semantic tier or a sameAs subset.
 * @param {object} model @param {Map} source @param {object} sizes
 * @param {Map} [hints] @param {boolean} [fallback] @returns {object}
 */
function project(model, source, sizes, hints = new Map(), fallback = false) {
  const boxes = new Map();
  for (const item of [...model.nodes, ...model.groups]) {
    const box = source.get(item.id);
    if (box) boxes.set(item.id, item.collapsed && box.expanded ? { ...box, expanded: false } : box);
  }
  const paths = routes(model, boxes, sizes.edgeLabels ?? new Map(), hints, fallback);
  const items = [...boxes.values()];
  for (const path of paths.values()) {
    items.push(...path.points);
    if (path.label) items.push(path.label);
  }
  return { boxes, paths, bounds: bounds(items), fallback };
}

/** @param {object} model @param {{nodes:Map,edgeLabels?:Map}} sizes
 * @param {object} [dagre] @returns {object}
 */
function layout(model, sizes, dagre = globalThis.dagre) {
  const state = geometry(model, sizes);
  let fallback = false;
  if (!model.layout.mode || model.layout.mode === 'layered') {
    try {
      layered(state, dagre);
      pack(state);
    } catch {
      fallback = true;
      pack(state, true);
    }
  } else place(state, model.layout.mode);
  return project(model, state.boxes, sizes, state.hints, fallback);
}

return { project, layout };
})();

// engine/src/views/graph/packets.js
const __vx35 = (function () {
const { h, icon } = __vx1;
const { renderLabel } = __vx7;
const { parseRich } = __vx5;
const { connection, resolveEndpoint } = __vx30;
const { pointAt, route } = __vx33;

function count(text) {
  let n = 0;
  const tokens = parseRich(text);
  while (tokens.length) {
    const token = tokens.pop();
    if (token.items) for (const row of token.items) tokens.push(...row);
    if (token.children) tokens.push(...token.children);
    if (token.text) n += [...token.text].length;
  }
  return n;
}

/** @param {object} cursor @param {object} host @returns {object|null} */
function beatPlayer(cursor, host) {
  const r = cursor?.resolution;
  if (!r) return null;
  const marks = r.beats.map(indices => {
    const steps = indices.map(i => r.steps[i]);
    const outcome = ['error', 'warn', 'wait', 'retry', 'skip', 'info'].find(k => steps.some(s => s.outcome === k));
    return { outcome: outcome ?? 'ok', label: steps.map(s => host.tx(s.label).s).join(' · ') };
  });
  return {
    kind: 'beats', key: cursor.key, minPos: -1, count: r.beats.length, pos: cursor.pos,
    beats: r.beats, marks, fork: cursor.fork?.pos ?? null, diverge: null,
    ms(b) {
      let chars = 0;
      for (const i of r.beats[b] ?? []) {
        const s = r.steps[i];
        chars += count(host.tx(s.label).s) + count(host.tx(s.text).s);
      }
      return moveMs(r, b) + Math.max(1200, Math.min(12000, 60 * chars));
    },
    seek: b => host.actions.seek(b)
  };
}

function moveMs(resolution, b) {
  const steps = (resolution.beats[b] ?? []).map(i => resolution.steps[i]);
  const blocking = steps.filter(s => !s.async);
  const d = Math.max(0.5, ...(blocking.length ? blocking : steps).map(s => s.dur ?? 1));
  return 900 * Math.min(4, d);
}

/** At a given position, previous passes and current effects are separate.
 * @param {object} model @param {object} cursor @param {object} flow @returns {object}
 */
function marksAt(model, cursor, flow) {
  const marks = new Map(), participants = new Set(), current = [], outside = [];
  const resolve = id => resolveEndpoint(model.index, id, model.collapsed).id;
  function mark(id) {
    if (!marks.has(id)) marks.set(id, { count: 0, outcomes: [], badges: [] });
    return marks.get(id);
  }
  const r = cursor?.resolution, pos = cursor?.pos ?? -1;
  if (!r) return { marks, participants, current, outside };
  const scenario = flow?.scenarios.find(s => s.id === r.scenarioId);
  const failure = scenario?.failure;
  for (const id of failure?.affected ?? []) {
    const target = resolve(id) ?? model.byKey.get(id)?.key;
    if (target) mark(target).affected = true;
  }
  const state = pos < 0 ? r.initial : r.states[pos];
  for (const [id, text] of Object.entries(state?.badges ?? {})) {
    const target = resolve(id);
    if (target) mark(target).badges.push(text);
  }
  for (const input of flow?.inputs ?? []) {
    const target = resolve(input.target);
    if (!target || !Object.hasOwn(r.inputs, input.id)) continue;
    const value = r.inputs[input.id];
    if (input.type === 'toggle') {
      if (value) mark(target).up = true;
      else mark(target).down = true;
    } else {
      const option = input.options?.find(o => o.value === value);
      mark(target).badges.push(option?.label ?? String(value));
    }
  }
  for (const [beat, indices] of r.beats.entries()) {
    for (const index of indices) {
      const step = r.steps[index], link = connection(model, step);
      const ids = [link.from, link.to, link.edge].filter(Boolean);
      for (const id of ids) participants.add(id);
      if (step.id === failure?.step && link.to) mark(link.to).failure = failure.state;
      if (beat < pos && step.outcome !== 'skip') {
        for (const id of ids) {
          const value = mark(id);
          value.count++;
          value.last = step.outcome;
        }
      }
      if (beat !== pos) continue;
      for (const id of step.focus ?? []) participants.add(resolve(id));
      if (link.outside && (link.from || link.to)) outside.push(step.id);
      if (link.from) {
        if (link.to) mark(link.from).sender = true;
        else mark(link.from).active = true;
      }
      if (link.to) {
        const target = mark(link.to);
        target.active = true;
        if (link.local) (target.work ??= []).push(step.id);
        if (step.outcome !== 'ok') target.outcomes.push(step);
      }
      if (link.edge) {
        mark(link.edge).active = true;
        mark(link.edge).outcomes.push(step);
      }
      if (link.from && link.to) current.push({ ...link, step });
    }
  }
  return { marks, participants, current, outside };
}

/** @param {object} link @param {object} geometry @returns {object} */
function travelPath(link, geometry) {
  if (link.edge) return geometry.paths.get(link.edge);
  const boxes = geometry.boxes;
  return route(boxes.get(link.from), boxes.get(link.to), [...boxes.values()].filter(b => !b.expanded));
}

function short(text) {
  const chars = [...text];
  return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : text;
}

/** Dock the final mark first. Only a one-beat advance adds a transient pill.
 * @param {HTMLElement} layer @param {object} link @param {object} path @param {SVGPathElement} stroke
 * @param {object} ctx @param {object} cursor @param {boolean} animate @param {object} scope
 */
function packet(layer, link, path, stroke, ctx, cursor, animate, scope) {
  const { step, reverse } = link;
  const picked = ctx.tx(step.label);
  const label = typeof step.label === 'string' ? short(picked.s) : { [picked.lang]: short(picked.s) };
  const pill = h('span', { class: 'vg-packet', dir: ctx.dir, title: picked.s,
    dataset: { vxStep: step.id, outcome: step.outcome } }, icon(step.kind), renderLabel(label, ctx));
  const end = pointAt(path, reverse ? 0 : 1);
  function place(p) {
    pill.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
  }
  function dock() {
    delete pill.dataset.vxPacket;
    pill.dataset.vxDocked = step.id;
    place(end);
  }
  layer.append(pill);
  dock();
  if (!animate) return;
  delete pill.dataset.vxDocked;
  pill.dataset.vxPacket = step.id;
  const length = stroke.getTotalLength();
  function update(t) { place(stroke.getPointAtLength(length * (reverse ? 1 - t : t))); }
  update(0);
  ctx.motion.tween({ scope, ms: moveMs(cursor.resolution, cursor.pos) / (ctx.speed || 1),
    ease: t => t * t * (3 - 2 * t), update, done: dock });
}

return { beatPlayer, marksAt, travelPath, packet };
})();

// engine/src/views/graph/view.js
const __vx36 = (function () {
const { h, svg, icon, on, clear } = __vx1;
const { createMeasure } = __vx29;
const { createPanZoom, fit, zoomStep } = __vx20;
const { renderLabel, sentence } = __vx7;
const { statusBadge } = __vx22;
const { defaultStatus, effectiveBasis } = __vx16;
const { own } = __vx13;
const { dirOf } = __vx5;
const { schema } = __vx31;
const { strings } = __vx32;
const { visibleModel, keyedEdges, filtersOf, zoomBand } = __vx30;
const { layout, project } = __vx34;
const { center, pointAt, intersects, crossesBox } = __vx33;
const { marksAt, beatPlayer, packet, travelPath } = __vx35;

function hue(kind) {
  switch (kind) {
    case 'actor': case 'ui': case 'client': return 'blue';
    case 'decision': return 'orange';
    case 'store': case 'data': case 'cache': case 'queue': case 'file': case 'event': return 'cyan';
    case 'external': case 'network': case 'note': return 'gray';
    case 'concept': case 'state': return 'teal';
    case 'success': case 'start': return 'green';
    case 'end': case 'error': return 'red';
    default: return 'purple';
  }
}

function button(action, props, ...children) {
  return h('button', { type: 'button', ...props, dataset: { vxAction: action, ...props.dataset } }, ...children);
}

function position(el, rect) {
  el.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
  if (rect.width) el.style.inlineSize = rect.width + 'px';
  if (rect.height) el.style.blockSize = rect.height + 'px';
}

function line(d, name) {
  const path = svg('path', { class: name });
  path.setAttribute('d', d);
  return path;
}

// The two-line clamp reserves the height during measurement. For Arabic, make
// the visible end of an overflowing name a word boundary, even for a long token.
function shortenArabic(text, width, font, pen, words) {
  pen.font = font;
  const fits = s => pen.measureText(s).width <= width + 0.5;
  if (fits(text)) return text;
  let line = '', start = 0, row = 1, end = 0;
  for (const part of words.segment(text)) {
    if (!fits(line + part.segment)) {
      if (row === 2 || !fits(part.segment)) return text.slice(0, end).trimEnd() + '…';
      row++;
      start = part.index;
      line = '';
    }
    line += part.segment;
    if (fits(line + '…')) end = start + line.length;
  }
  return text;
}

// Arrowheads use local coordinates so instances need no shared SVG ids.
function head(layer, points, end, style) {
  const p = end ? points.at(-1) : points[0], q = end ? points.at(-2) : points[1];
  const angle = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
  const shape = style === 'diamond' ? 'M0 0 -7 -5 -14 0 -7 5 Z' :
    style === 'open' ? 'M-9 -5 0 0 -9 5' : 'M-10 -5 0 0 -10 5 Z';
  const arrow = line(shape, 'vg-head vg-' + style);
  arrow.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle})`);
  layer.append(arrow);
}

function strokeFor(path, edge, step, reverse) {
  const { d, points } = path;
  const kind = step ? step.kind : edge.kind;
  const group = svg('g', { class: 'vg-line', dataset: { kind, vxAction: 'graph-select', vxEdgeLine: edge?.key ?? '',
    outcome: step?.outcome ?? '', temporary: !edge } });
  const stroke = line(d, 'vg-stroke');
  group.append(stroke);
  if (edge && !step) group.append(line(d, 'vg-hit'));
  if (kind !== 'relation' && kind !== 'contains') {
    const style = ['implements', 'inherits'].includes(kind) ? 'hollow' :
      step?.async || ['event', 'response', 'return', 'async', 'dependency'].includes(kind) ? 'open' : 'solid';
    head(group, points, !reverse, style);
    if (edge?.bidir && !step) head(group, points, false, style);
  } else if (kind === 'contains') head(group, points, false, 'diamond');
  return { group, stroke };
}

// Order sameAs components by the referenced root, then by authored order.
function family(doc, view) {
  function base(v) {
    const visited = new Set();
    while (v.layout?.sameAs && !visited.has(v.id)) {
      visited.add(v.id);
      const next = doc.views.find(x => x.id === v.layout.sameAs);
      if (!next) break;
      v = next;
    }
    return v;
  }
  const first = base(view);
  return [first, ...doc.views.filter(v => v.type === 'graph' && v.id !== first.id && base(v).id === first.id)];
}

function union(views) {
  if (views.length === 1) return views[0];
  const nodes = new Map(), groups = new Map(), edges = new Map();
  for (const v of views) {
    for (const n of v.nodes) if (!nodes.has(n.id)) nodes.set(n.id, n);
    for (const g of v.groups ?? []) if (!groups.has(g.id)) groups.set(g.id, g);
    for (const e of keyedEdges(v)) if (!edges.has(e.key)) edges.set(e.key, e);
  }
  return { ...views[0], nodes: [...nodes.values()], groups: [...groups.values()], edges: [...edges.values()] };
}

/** @param {object} host @returns {object} */
function create(host) {
  const { doc, viewDef: view, actions, motion, tx, t } = host;
  const key = schema.cursors(view)[0]?.key;
  const flow = own(doc.flows, view.flow);
  const familyViews = family(doc, view), combined = union(familyViews);
  const cache = host.layoutCache ?? new Map();
  const declarations = new Map((doc.legend ?? []).map(item => [item.key, item]));
  const initial = visibleModel(view);
  const collapsed = new Set(initial.collapsed), expandedRows = new Set(), filters = new Set();
  const controls = new Map(), marks = new Map(), lines = new Map(), wrappers = new Map();
  const names = new Map();
  const travel = {}, movement = {}, fading = {};
  const cleanups = [];
  let stage, world, layer, overlay, decoration, toolbar, navigation, tooltip, pan, measure, outgoing;
  let sizes, model, graph, base, cursor, context, lastPos, lastResolution, band = 'full';
  let order = [], focused, selection = host.selection, spotlight = [], hovered, timer, tapped;
  let legendOpen = false, suppressStep = false, fitting = false, fitted = false, reported = false;
  let transform = { x: 0, y: 0, k: 1 }, adjustment = { x: 0, y: 0, k: 1 };
  let firstScale = 1;
  const viewport = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const paused = () => actions.pause?.();
  const getCursor = () => key ? host.cursor(key) : null;
  const local = (name, params) => {
    const value = t('graph.' + name, params);
    if (value && value !== 'graph.' + name) return value;
    return (strings[context.lang][name] ?? name).replace(/\{(\w+)\}/g, (_, k) => params?.[k] ?? '');
  };
  const nameOf = id => model.index.nodes.get(id)?.name ?? model.index.groups.get(id)?.label ?? id;
  const edgeName = e => local('connection', { from: tx(nameOf(e.from)).s, to: tx(nameOf(e.to)).s });
  const kindName = kind => tx(declarations.get(kind)?.label).s || local(kind);
  const idFor = key => model.representative.get(key) ?? model.representative.get(model.index.covers.get(key)) ??
    model.byKey.get(key)?.key;
  const viewModel = () => visibleModel(view, { collapsed, band, filters, entities: doc.entities });
  const fallback = () => {
    if (reported) return;
    reported = true;
    const error = { source: 'layout', message: local('fallback'), path: view.id };
    if (host.reportError) host.reportError(error);
    else host.errors?.push(error);
  };

  function refresh() {
    const lang = tx('').lang;
    const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
    const basis = effectiveBasis(doc, { view, flow, scenario });
    context = { doc, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', tx, t, actions, motion,
      speed: host.speed, basis, status: defaultStatus(basis, false) };
  }

  function badge(item, refs) {
    return context.basis && item.status !== context.status ? statusBadge(item.status, context, refs) : null;
  }

  function label(value, className) {
    return h('span', { class: className, dir: context.dir }, renderLabel(value, context));
  }

  function nodeCard(n) {
    const custom = declarations.get(n.kind);
    const name = tx(n.name).s;
    const kind = n.icon ?? custom?.icon ?? n.kind;
    const kindIcon = icon(kind === 'store' ? 'database' : kind);
    const copy = h('span', { class: 'vg-copy' }, label(names.get(n.id) ?? n.name, 'vg-name'),
      n.sub && label(n.sub, 'vg-sub'), badge(n, own(doc.entities, n.id)?.refs));
    const el = button('graph-select', { class: 'vg-node', dir: context.dir, tabindex: -1, title: name,
      'aria-label': name + ' · ' + kindName(n.kind), dataset: { vxNode: n.id, kind: n.kind,
        hue: custom?.hue ?? hue(n.kind), emphasis: n.emphasis ?? '', vxStatus: n.status ?? '' }
    }, h('span', { class: 'vg-icon' }, kindIcon), copy);
    if (n.rows?.length) {
      const rows = h('span', { class: 'vg-rows', dir: 'ltr' });
      for (const row of n.rows.slice(0, expandedRows.has(n.id) ? undefined : 12)) {
        rows.append(h('span', { class: 'vg-row' }, row.key && h('bdi', { dir: 'ltr' }, row.key.toUpperCase()),
          renderLabel(row.name, context), row.type && renderLabel(row.type, context),
          row.note && renderLabel(row.note, context)));
      }
      if (!expandedRows.has(n.id) && n.rows.length > 12) rows.append(h('span', { class: 'vg-row-spacer' }));
      el.append(rows);
    }
    return el;
  }

  function groupTab(g) {
    const title = tx(g.label).s;
    const members = g.collapsed ? ' · ' + t('item.members', { n: g.count }) : '';
    return button('graph-toggle', { class: 'vg-tab', dir: context.dir, tabindex: -1,
      'aria-label': local(g.collapsed ? 'expand' : 'collapse') + ' · ' + title + members, 'aria-expanded': !g.collapsed,
      dataset: { vxGroup: g.id }, title
    }, icon(g.collapsed ? 'plus' : 'minus'), label(g.label, 'vg-name'),
    g.collapsed && sentence('item.members', { n: g.count }, context));
  }

  function edgePlate(e) {
    const count = e.count > 1;
    const glyph = ['data', 'event'].includes(e.kind) && icon(e.kind);
    const status = badge(e, e.refs);
    const visible = count || e.label || status || glyph;
    return button('graph-select', { class: 'vg-plate', dir: context.dir, tabindex: -1,
      'aria-label': [edgeName(e), tx(e.label).s, count ? e.count : null].filter(Boolean).join(' · '),
      dataset: { vxEdge: e.key, vxStatus: e.status ?? '', blank: !visible, merged: count }
    }, count ? h('bdi', { dir: 'ltr' }, '×' + e.count) : h('span', { class: 'vg-edge-copy' },
      glyph, e.label && label(e.label, 'vg-edge-label'), status));
  }

  function readSizes() {
    const bin = h('div', { class: 'vg-sizing', 'aria-hidden': true });
    names.clear();
    const cards = new Map();
    const nodes = new Map(), labels = new Map(), entries = [];
    function add(table, key, el) {
      const serial = entries.length;
      table.set(serial, el);
      entries.push(key);
      bin.append(el);
    }
    for (const v of familyViews) {
      const index = visibleModel(v).index;
      for (const n of v.nodes) {
        const card = nodeCard(n);
        if (v === view) cards.set(n, card);
        add(nodes, n.id, card);
      }
      for (const g of v.groups ?? []) add(nodes, g.id, groupTab({ ...g, collapsed: true, count: index.members.get(g.id) }));
      for (const e of keyedEdges(v)) {
        const plate = edgePlate(e);
        if (plate.dataset.blank !== 'true') add(labels, e.key, plate);
      }
    }
    stage.append(bin);
    const measured = measure.read(nodes, labels);
    const pen = h('canvas', null).getContext('2d');
    const words = new Intl.Segmenter('ar', { granularity: 'word' });
    for (const [n, card] of cards) {
      const text = typeof n.name === 'string' ? n.name : n.name.ar;
      if (dirOf(text) !== 'rtl') continue;
      const el = card.querySelector('.vg-name bdi[dir="rtl"]');
      if (!el) continue;
      const short = shortenArabic(text, el.clientWidth, getComputedStyle(el).font, pen, words);
      if (short !== text) names.set(n.id, typeof n.name === 'string' ? short : { ...n.name, ar: short });
    }
    bin.remove();
    function maxima(values) {
      const result = new Map();
      for (const [serial, size] of values) {
        const id = entries[serial], old = result.get(id);
        // offsetWidth rounds fractional advances, so reserve the pixel that
        // can otherwise push the last word or flex item onto another line.
        result.set(id, { width: Math.max(old?.width ?? 0, size.width + 1), height: Math.max(old?.height ?? 0, size.height) });
      }
      return result;
    }
    sizes = { nodes: maxima(measured.nodes), edgeLabels: maxima(measured.edgeLabels) };
  }

  function geometry(set) {
    const cacheKey = JSON.stringify(['graph', combined.id, [...set].sort(), [...expandedRows].sort(),
      ...[...sizes.nodes, ...sizes.edgeLabels].map(([id, v]) => [id, v.width, v.height])]);
    if (!cache.has(cacheKey)) {
      const result = layout(visibleModel(combined, { collapsed: set }), sizes);
      cache.set(cacheKey, result);
    }
    const result = cache.get(cacheKey);
    if (result.fallback) fallback();
    return combined === view ? result : project(visibleModel(view, { collapsed: set }), result.boxes, sizes);
  }

  function addObject(item, group) {
    const { id } = item, box = graph.boxes.get(id);
    const wrap = h('div', { class: 'vg-object', dataset: { element: id, expanded: box.expanded, depth: item.depth ?? 0 } });
    position(wrap, box);
    const control = group ? groupTab(item) : nodeCard(item);
    const badges = h('span', { class: 'vg-marks', dir: context.dir });
    wrap.append(control, badges);
    if (group) {
      wrap.append(button('graph-group-info', { class: 'vg-extra', tabindex: -1,
        'aria-label': t('item.details'), title: t('item.details') }, icon('info')));
    }
    if (item.drill) {
      wrap.append(button('graph-drill', { class: 'vg-extra', tabindex: -1,
        'aria-label': t('item.open'), title: t('item.open') }, icon('external-link')));
    }
    if (item.rows?.length > 12 && !expandedRows.has(id)) {
      wrap.append(button('graph-rows', { class: 'vg-more', tabindex: -1 },
        sentence('item.more', { n: item.rows.length - 12 }, context)));
    }
    wrappers.set(id, wrap);
    controls.set(id, control);
    marks.set(id, badges);
    world.append(wrap);
  }

  function addEdge(edge) {
    const path = graph.paths.get(edge.key);
    if (!path) return;
    const { group } = strokeFor(path, edge);
    layer.append(group);
    lines.set(edge.key, group);
    const control = edgePlate(edge);
    const middle = pointAt(path, 0.5);
    const box = path.label ?? { x: middle.x - 16, y: middle.y - 16, width: 32, height: 32 };
    const wrap = h('div', { class: 'vg-edge', dataset: { element: edge.key } });
    const badges = h('span', { class: 'vg-marks', dir: context.dir });
    position(wrap, box);
    wrap.append(control, badges);
    controls.set(edge.key, control);
    wrappers.set(edge.key, wrap);
    marks.set(edge.key, badges);
    world.append(wrap);
    if (edge.kind === 'relation') {
      edge.card?.forEach((value, i) => {
        const p = pointAt(path, i ? 0.85 : 0.15);
        const el = label(value, 'vg-cardinality');
        position(el, p);
        world.append(el);
      });
    }
  }

  function rank(id) {
    const box = graph.boxes.get(id);
    if (box) return { rank: box.rank, x: box.x };
    const point = pointAt(graph.paths.get(id), 0.5);
    return { rank: graph.boxes.get(model.byKey.get(id).from).rank + 0.5, x: point.x };
  }

  function rove(id, move = false) {
    focused = controls.has(id) ? id : order[0];
    for (const [key, el] of controls) el.tabIndex = key === focused ? 0 : -1;
    if (move) controls.get(focused)?.focus({ preventScroll: true });
  }

  function endFade() {
    motion.cancel(fading);
    outgoing?.remove();
    outgoing = null;
    world.style.opacity = '1';
  }

  function render(restore = false) {
    motion.cancel(travel);
    motion.cancel(movement);
    endFade();
    hideTip();
    controls.clear();
    lines.clear();
    marks.clear();
    wrappers.clear();
    clear(world);
    tooltip.dir = context.dir;
    model = viewModel();
    graph = band === 'blocks' ? project(model, base.boxes, sizes) : base;
    world.dataset.band = band;
    for (const g of model.groups) addObject(g, true);
    layer = svg('svg', { class: 'vg-lines', 'aria-hidden': true });
    overlay = svg('g', { class: 'vg-active' });
    world.append(layer);
    for (const e of model.edges) addEdge(e);
    layer.append(overlay);
    for (const n of model.nodes) addObject(n, false);
    decoration = h('div', { class: 'vg-decorations' });
    world.append(decoration);
    order = [...controls.keys()].sort((a, b) => rank(a).rank - rank(b).rank || rank(a).x - rank(b).x);
    rove(idFor(focused), restore);
    draw(false);
  }

  function neighbourhood(id) {
    const set = new Set([id]);
    for (const edge of model.edges) {
      if (edge.key === id || edge.from === id || edge.to === id) {
        set.add(edge.from).add(edge.to).add(edge.key);
      }
    }
    return set;
  }

  function emphasis(state) {
    const selected = !selection?.viewId || selection.viewId === view.id ? idFor(selection?.id) : null;
    let owner, focus;
    if (spotlight.length) {
      owner = 'tour';
      focus = new Set(spotlight.map(idFor));
    } else if (selected) {
      owner = 'selection';
      focus = neighbourhood(selected);
    } else if (cursor?.pos >= 0 && !suppressStep) {
      owner = 'step';
      focus = state.participants;
    } else if (filters.size) {
      owner = 'filter';
      focus = model.matches;
    }
    for (const [id, el] of controls) {
      const mark = state.marks.get(id);
      const dim = !!focus && !focus.has(id) && selected !== id && !mark?.active && !mark?.sender;
      for (const target of [wrappers.get(id), lines.get(id)]) {
        if (!target) continue;
        target.dataset.dim = String(dim && !graph.boxes.get(id)?.expanded);
        target.dataset.selected = String(id === selected);
      }
      el.setAttribute('aria-pressed', String(id === selected));
    }
    showTools(owner);
  }

  function passMarks(value) {
    const parts = [];
    if (value.failure) parts.push(h('span', { class: 'vg-failure' }, icon('failure-pin'),
      t(value.failure === 'confirmed' ? 'failure.point' : 'failure.suspected')));
    if (value.count) {
      const last = value.last === 'error' ? 'error' : ['retry', 'wait'].includes(value.last) ? 'wait' : 'ok';
      parts.push(h('span', { class: 'vg-pass', dataset: { last: value.last } },
        icon(last), value.count > 1 && h('bdi', { dir: 'ltr' }, '×' + value.count)));
    }
    for (const id of value.work ?? []) {
      parts.push(h('span', { dataset: { vxStep: id }, title: local('compute') }, icon('compute')));
    }
    if (value.up) parts.push(icon('ok'));
    for (const s of value.outcomes) {
      if (s.outcome !== 'ok') parts.push(h('span', { dataset: { outcome: s.outcome } },
        icon(s.outcome), s.outcome === 'retry' && s.attempt && h('bdi', { dir: 'ltr' }, s.attempt)));
    }
    for (const text of value.badges) parts.push(label(text, 'vg-badge'));
    if (value.down) parts.push(h('span', { class: 'vg-down' }, t('input.down')));
    return parts;
  }

  function draw(animate) {
    if (outgoing) endFade();
    motion.cancel(travel);
    clear(overlay);
    clear(decoration);
    const state = marksAt(model, cursor, flow);
    for (const [id, el] of controls) {
      const value = state.marks.get(id);
      const active = String(!!value?.active);
      el.dataset.vxActive = active;
      el.dataset.visited = String(value?.count ?? 0);
      el.dataset.sender = String(!!value?.sender);
      el.dataset.down = String(!!value?.down);
      wrappers.get(id).dataset.affected = String(!!value?.affected);
      marks.get(id).replaceChildren(...(value ? passMarks(value) : []));
      const line = lines.get(id);
      if (line) {
        line.dataset.vxActive = active;
        line.dataset.visited = el.dataset.visited;
        line.dataset.affected = wrappers.get(id).dataset.affected;
      }
    }
    for (const link of state.current) {
      const path = travelPath(link, graph);
      const { group, stroke } = strokeFor(path, model.byKey.get(link.edge), link.step, link.reverse);
      group.dataset.vxStep = link.step.id;
      overlay.append(group);
      if (link.temporary) {
        const question = h('span', { class: 'vg-unknown', title: t('status.unknown') }, icon('unknown'));
        position(question, pointAt(path, 0.5));
        decoration.append(question);
      }
      packet(decoration, link, path, stroke, context, cursor, animate, travel);
    }
    const outside = stage.querySelector('[data-vx-outside]');
    outside.hidden = !state.outside.length;
    outside.textContent = state.outside.length ? t('caption.outside') : '';
    outside.dataset.vxOutside = state.outside.join(' ');
    emphasis(state);
  }

  function showTools(owner) {
    const before = stage.ownerDocument.activeElement;
    const restore = toolbar.contains(before) && before.dataset.vxAction;
    clear(toolbar);
    toolbar.dir = context.dir;
    navigation.dir = context.dir;
    if (host.mode === 'figure') return;
    if (navigation.lang !== context.lang) {
      navigation.lang = context.lang;
      clear(navigation);
      for (const name of ['zoomout', 'zoomin', 'fit']) {
        const text = t('tool.' + name);
        navigation.append(button('graph-' + name, { 'aria-label': text, title: text }, icon(name)));
      }
    }
    if (owner) {
      const word = t('focus.' + owner, { n: (cursor?.pos ?? 0) + 1 });
      toolbar.append(button('graph-clear', { 'aria-label': t('focus.clear'), title: t('focus.clear'),
        dataset: { owner } }, sentence('focus.chip', { owner: word }, context), icon('close')));
    }
    toolbar.append(button('graph-legend', { 'aria-expanded': legendOpen, 'aria-label': t('legend'),
      title: t('legend') }, icon('legend')));
    if (legendOpen) {
      const menu = h('div', { class: 'vg-legend' });
      const entries = new Set(view.nodes.flatMap(n => filtersOf(n, doc.entities)));
      for (const value of entries) {
        const k = value.slice(value.indexOf(':') + 1);
        const kind = value.startsWith('kind:'), status = value.startsWith('status:');
        menu.append(button('graph-filter', { dataset: { filter: value }, 'aria-pressed': filters.has(value) },
          (kind || status) && icon(k), renderLabel(kind ? kindName(k) : status ? t('status.' + k) : k, context)));
      }
      toolbar.append(menu);
    }
    if (restore) {
      const buttons = [...toolbar.querySelectorAll('button')];
      const next = buttons.find(el => el.dataset.vxAction === restore && el.dataset.filter === before.dataset.filter);
      (next ?? buttons[0])?.focus({ preventScroll: true });
    }
  }

  function applyTransform(next) {
    transform = next;
    const { x, y, k } = next;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    stage.style.backgroundPosition = `${x}px ${y}px`;
    stage.style.backgroundSize = `${24 * k}px ${24 * k}px`;
    stage.style.setProperty('--vg-min', 11 / k + 'px');
    stage.style.setProperty('--vg-ar-min', 13 / k + 'px');
    const tier = host.mode !== 'full' && k >= 0.85 ? 'compact' : zoomBand(k);
    if (tier !== band) {
      const restore = world.contains(stage.ownerDocument.activeElement);
      const prior = world;
      if (!fitting) {
        prior.inert = true;
        world = h('div', { class: 'vg-world' });
        world.style.transform = prior.style.transform;
        prior.after(world);
      }
      band = tier;
      render(restore);
      if (prior !== world) {
        outgoing = prior;
        world.style.opacity = '0';
        motion.tween({ scope: fading, ms: 120, update(t) {
          prior.style.opacity = String(1 - t);
          world.style.opacity = String(t);
        }, done: endFade });
      }
    }
    if (outgoing) outgoing.style.transform = world.style.transform;
  }

  // PanZoom owns pointer-space deltas. Apply a world-space correction after
  // a reveal or toggle, keeping pointer-centred zoom invariant.
  function placeViewport(next) {
    const raw = pan.transform;
    if (next.k !== transform.k && next.k <= 1) {
      const prior = fitting;
      fitting = true;
      adjustment = { x: 0, y: 0, k: 1 };
      const { x, y, k } = next;
      const { width, height } = viewport();
      if (!pan.fit({ x: -x / k, y: -y / k, width: width / k, height: height / k }, 0)) change(raw);
      fitting = prior;
      return;
    }
    adjustment = { x: (next.x - raw.x) / raw.k, y: (next.y - raw.y) / raw.k, k: next.k / raw.k };
    applyTransform(next);
  }

  function change(raw) {
    if (!fitting) {
      paused();
      fitted = false;
    }
    applyTransform({ x: raw.x + raw.k * adjustment.x, y: raw.y + raw.k * adjustment.y,
      k: Math.min(2.5, Math.max(0.25, raw.k * adjustment.k)) });
  }

  function fitGraph(first = false) {
    fitting = true;
    adjustment = { x: 0, y: 0, k: 1 };
    const size = viewport();
    if (first && fit(base.bounds, size).k < 0.5) {
      for (const g of view.groups ?? []) if (!g.parent) collapsed.add(g.id);
      base = geometry(collapsed);
      render();
    }
    if (!pan.fit(base.bounds)) change(pan.transform);
    const centered = first && transform.k < 0.5;
    if (centered) {
      const id = model.representative.get(view.nodes[0]?.id);
      const p = center(base.boxes.get(id) ?? base.bounds);
      placeViewport({ k: 0.5, x: size.width / 2 - p.x / 2, y: size.height / 2 - p.y / 2 });
    }
    if (first) firstScale = transform.k;
    fitted = !centered;
    fitting = false;
  }

  function relayout(id, restore) {
    const old = graph, anchor = old.boxes.get(id);
    base = geometry(collapsed);
    const target = base.boxes.get(id);
    render(restore);
    fitted = false;
    if (!anchor || !target) return;
    const dx = anchor.x - target.x, dy = anchor.y - target.y;
    placeViewport({ x: transform.x + dx * transform.k, y: transform.y + dy * transform.k, k: transform.k });
    const tween = t => {
      layer.style.opacity = String(Math.abs(2 * t - 1));
      for (const [key, box] of graph.boxes) {
        const prior = old.boxes.get(key);
        if (!prior) continue;
        position(wrappers.get(key), { x: box.x + (prior.x - dx - box.x) * (1 - t),
          y: box.y + (prior.y - dy - box.y) * (1 - t) });
      }
    };
    tween(0);
    motion.tween({ ms: 400, scope: movement, update: tween });
  }

  function toggle(id) {
    paused();
    focused = id;
    if (band === 'blocks') {
      fitted = false;
      collapsed.delete(id);
      base = geometry(collapsed);
      const rect = base.boxes.get(id);
      const k = Math.max(0.5, fit(rect, viewport()).k);
      const p = center(rect);
      placeViewport({ k, x: stage.clientWidth / 2 - k * p.x, y: stage.clientHeight / 2 - k * p.y });
      rove(id, true);
      return;
    }
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    relayout(id, true);
  }

  function bringIntoView(id) {
    const el = controls.get(id);
    if (!el) return null;
    const rect = el.getBoundingClientRect(), area = stage.getBoundingClientRect();
    const dx = Math.max(0, area.left + 16 - rect.left) - Math.max(0, rect.right - area.right + 16);
    const dy = Math.max(0, area.top + 16 - rect.top) - Math.max(0, rect.bottom - area.bottom + 16);
    if (dx || dy) {
      fitted = false;
      placeViewport({ ...transform, x: transform.x + dx, y: transform.y + dy });
    }
    return el.getBoundingClientRect();
  }

  function reveal(id) {
    const source = initial.index.covers.get(id) ?? id;
    const edge = keyedEdges(view).find(e => e.key === source);
    let changed = false;
    for (const end of edge ? [edge.from, edge.to] : [source]) {
      for (const group of initial.index.ancestors.get(end) ?? []) if (collapsed.delete(group)) changed = true;
    }
    if (changed) base = geometry(collapsed);
    if (band === 'blocks') placeViewport({ ...transform, k: 0.85 });
    else if (changed) render();
    return bringIntoView(idFor(source));
  }

  function select(id) {
    paused();
    const type = model.byKey.has(id) ? 'edge' : model.index.groups.has(id) ? 'group' : 'entity';
    selection = id ? { type, id } : null;
    if (selection && type !== 'entity') selection.viewId = view.id;
    if (id) actions.select(selection, 'reader');
    else actions.select(null, 'reader');
    draw(false);
    if (id) bringIntoView(id);
  }

  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.code === 'KeyF' && !event.shiftKey) {
      event.preventDefault();
      paused();
      fitGraph();
      return;
    }
    if (event.code === 'Escape') {
      if (!hovered && !legendOpen) return;
      hideTip();
      legendOpen = false;
      draw(false);
      event.preventDefault();
      return;
    }
    const id = targetId(event.target);
    if (!id) return;
    const node = model.index.nodes.get(id);
    if (event.shiftKey && event.code === 'Enter') {
      if (node?.drill) actions.go(node.drill);
      else if (node?.rows?.length > 12) showRows(id);
      else select(id);
      event.preventDefault();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    const start = center(controls.get(id).getBoundingClientRect());
    let best = Infinity, next;
    for (const [key, el] of controls) {
      const c = center(el.getBoundingClientRect());
      const dx = c.x - start.x, dy = c.y - start.y;
      const forward = { ArrowUp: -dy, ArrowDown: dy, ArrowRight: dx, ArrowLeft: -dx }[event.code];
      if (!(forward > 1)) continue;
      const score = (dx * dx + dy * dy) / forward;
      if (score < best) { next = key; best = score; }
    }
    if (event.code === 'Home') next = order[0];
    if (event.code === 'End') next = order.at(-1);
    if (next) {
      rove(next, true);
      bringIntoView(next);
    }
  }

  function targetId(el) {
    if (!el?.closest) return;
    return el.closest('[data-element]')?.dataset.element ?? el.closest('[data-vx-edge-line]')?.dataset.vxEdgeLine;
  }

  function hideTip() {
    clearTimeout(timer);
    hovered = tapped = null;
    tooltip.hidden = true;
    for (const el of [...wrappers.values(), ...lines.values()]) delete el.dataset.neighbour;
  }

  function showTip(id, touch) {
    hideTip();
    const target = controls.get(id);
    if (!target) return;
    hovered = id;
    if (touch) tapped = id;
    for (const key of neighbourhood(id)) {
      for (const el of [wrappers.get(key), lines.get(key)]) if (el) el.dataset.neighbour = 'true';
    }
    const item = model.index.nodes.get(id) ?? model.index.groups.get(id) ?? model.byKey.get(id);
    tooltip.replaceChildren(label(item.name ?? item.label ?? edgeName(item), 'vg-name'));
    const summary = item.summary ?? item.text;
    if (summary) tooltip.append(host.renderRich(summary));
    if (touch) tooltip.append(button('graph-details', {}, t('item.details')));
    tooltip.hidden = false;
    const box = target.getBoundingClientRect(), area = stage.getBoundingClientRect();
    position(tooltip, {
      x: Math.max(0, Math.min(box.left - area.left, area.width - tooltip.offsetWidth)),
      y: Math.max(0, Math.min(box.bottom - area.top + 8, area.height - tooltip.offsetHeight))
    });
  }

  function showRows(id) {
    paused();
    expandedRows.add(id);
    readSizes();
    relayout(id, true);
  }

  function click(event) {
    const action = event.target.closest('[data-vx-action]');
    const id = targetId(event.target);
    if (id) rove(id, true);
    switch (action?.dataset.vxAction) {
      case 'graph-fit': paused(); fitGraph(); return;
      case 'graph-zoomin':
      case 'graph-zoomout':
        paused();
        fitted = false;
        placeViewport(zoomStep(transform, viewport(), action.dataset.vxAction === 'graph-zoomin' ? 1 : -1));
        return;
      case 'graph-toggle': if (event.detail < 2) toggle(id); return;
      case 'graph-drill': actions.go(model.index.nodes.get(id).drill); return;
      case 'graph-rows': showRows(id); return;
      case 'graph-legend': paused(); legendOpen = !legendOpen; draw(false); return;
      case 'graph-filter': {
        paused();
        const value = action.dataset.filter;
        if (filters.has(value)) filters.delete(value);
        else filters.add(value);
        model = viewModel();
        draw(false);
        return;
      }
      case 'graph-clear':
        paused();
        if (action.dataset.owner === 'selection') { select(null); return; }
        if (action.dataset.owner === 'tour') spotlight = [];
        if (action.dataset.owner === 'step') suppressStep = true;
        if (action.dataset.owner === 'filter') { filters.clear(); model = viewModel(); }
        draw(false);
        return;
      case 'graph-details': {
        const key = tapped;
        hideTip();
        select(key);
        return;
      }
      case 'graph-group-info': select(id); return;
    }
    if (!id && (toolbar.contains(event.target) || tooltip.contains(event.target))) return;
    if (id && event.pointerType === 'touch' && tapped !== id) {
      hideTip();
      tapped = id;
      timer = setTimeout(() => showTip(id, true), 300);
      return;
    }
    hideTip();
    select(id);
  }

  function describe(sel) {
    if (!sel || (sel.viewId && sel.viewId !== view.id)) return null;
    const { id, type } = sel;
    const edge = type === 'edge' && keyedEdges(view).find(e => e.key === id);
    const group = type === 'group' && model.index.groups.get(id);
    if (!edge && !group) return null;
    const ids = edge ? [edge.from, edge.to] : [...model.index.nodes.keys()]
      .filter(key => model.index.ancestors.get(key).includes(id));
    const chips = ids.map(key => ({ label: nameOf(key), action() { reveal(key); select(key); } }));
    return {
      title: group ? group.label : edge.label ?? edgeName(edge),
      kind: (group || edge).kind, kindLabel: local((group || edge).kind),
      status: edge?.status, refs: edge?.refs, note: group ? group.summary : edge.text,
      sections: [{ title: t('item.details'), chips }]
    };
  }

  function selfCheck() {
    const findings = [...host.checkDom(stage)];
    const add = (type, ids, note) => findings.push({ type, view: view.id, ids, note });
    const nodes = [], plates = [];
    if (!stage.clientWidth || !stage.clientHeight || !controls.size) add('empty', [], 'Empty graph stage');
    for (const [id, box] of graph.boxes) {
      const rect = box.expanded ? { ...box, height: box.title } : box;
      for (const [other, b] of nodes) {
        if (intersects(rect, b, -2)) add('overlap', [id, other], 'Cards or group titles overlap');
      }
      nodes.push([id, rect]);
    }
    for (const [id, path] of graph.paths) {
      const edge = model.byKey.get(id);
      for (const [key, box] of nodes) {
        if (key !== edge.from && key !== edge.to && !box.expanded && crossesBox(path.points, box)) {
          add('edge-through-node', [id, key], 'Edge crosses a card');
        }
      }
      if (!path.label) continue;
      for (const [key, box] of plates) {
        if (intersects(path.label, box)) add('label-collision', [id, key], 'Edge plates intersect');
      }
      plates.push([id, path.label]);
    }
    const area = stage.getBoundingClientRect();
    if (fitted) {
      const { x, y, width, height } = graph.bounds;
      const left = transform.x + x * transform.k, top = transform.y + y * transform.k;
      if (left < -1 || top < -1 || left + width * transform.k > area.width + 1 ||
          top + height * transform.k > area.height + 1) add('offstage', [], 'Graph extends beyond fitted stage');
    }
    for (const [id, el] of controls) {
      const box = el.getBoundingClientRect();
      if (fitted && (box.left < area.left - 1 || box.top < area.top - 1 ||
          box.right > area.right + 1 || box.bottom > area.bottom + 1)) {
        add('offstage', [id], 'Outside fitted bounds');
      }
      for (const label of el.querySelectorAll('bdi[lang]')) {
        const style = getComputedStyle(label);
        if (!label.getClientRects().length || style.visibility === 'hidden') continue;
        if (style.direction !== label.dir) add('direction', [id], 'Label direction changed');
        const font = parseFloat(style.fontSize), arabic = dirOf(label.textContent) === 'rtl';
        if (font < (arabic ? 13 : 11) || font * firstScale < (arabic ? 11 : 10) - 0.01) {
          add('tiny', [id], 'Label below minimum readable size');
        }
        if (label.clientWidth && (label.scrollWidth > label.clientWidth + 1 ||
            label.scrollHeight > label.clientHeight + 1) && style.textOverflow !== 'ellipsis' &&
            !(parseInt(style.webkitLineClamp, 10) > 0)) add('clipped', [id], 'Label exceeds its box');
      }
    }
    const all = collapsed.size ? geometry(new Set()) : base;
    if (fit(all.bounds, { width: 1440, height: 900 }).k < 0.5) {
      add('fit-scale', [], 'Expanded graph fits below half scale');
    }
    return findings;
  }

  function resizeLabels() {
    readSizes();
    base = geometry(collapsed);
    render(world.contains(stage.ownerDocument.activeElement));
    fitGraph();
  }

  function mount(el) {
    cursor = getCursor();
    refresh();
    model = viewModel();
    world = h('div', { class: 'vg-world' });
    toolbar = h('div', { class: 'vg-tools' });
    navigation = h('div', { class: 'vg-navigation' });
    tooltip = h('div', { class: 'vg-tooltip', role: 'tooltip', hidden: true });
    const outside = h('span', { class: 'vg-outside', dataset: { vxOutside: '' }, hidden: true });
    stage = h('div', { class: 'vg-stage', dir: 'ltr', role: 'group', 'aria-label': tx(view.title).s,
      dataset: { vxView: view.id } }, world, toolbar, navigation, tooltip, outside);
    el.append(stage);
    let dragged = false;
    cleanups.push(
      on(stage, 'pointerdown', () => { dragged = false; }),
      on(stage, 'pointermove', e => { if (stage.hasPointerCapture(e.pointerId)) dragged = true; }),
      on(stage, 'click', e => { if (!dragged || !e.detail) click(e); }),
      on(stage, 'keydown', keydown),
      on(stage, 'focusin', e => {
        const id = targetId(e.target);
        if (id && id !== focused) rove(id);
      }),
      on(stage, 'pointerover', e => {
        const id = targetId(e.target);
        if (e.pointerType === 'touch' || !id || id === targetId(e.relatedTarget)) return;
        clearTimeout(timer);
        timer = setTimeout(() => showTip(id, false), 300);
      }),
      on(stage, 'pointerout', e => {
        if (e.pointerType !== 'touch' && targetId(e.target) !== targetId(e.relatedTarget)) hideTip();
      }),
      on(stage, 'dblclick', e => {
        const node = model.index.nodes.get(targetId(e.target));
        if (node?.drill) actions.go(node.drill);
      })
    );
    pan = createPanZoom(stage, { onChange: change });
    measure = createMeasure(resizeLabels);
    readSizes();
    base = geometry(collapsed);
    render();
    fitGraph(true);
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function update(changed) {
    cursor = getCursor();
    const prior = context.status;
    refresh();
    if (changed.has('selection') && 'selection' in host) selection = host.selection;
    if (changed.has('cursor') || changed.has('pos')) suppressStep = false;
    const advance = changed.has('pos') && cursor?.resolution === lastResolution && cursor?.pos === lastPos + 1;
    if (prior !== context.status) resizeLabels();
    else if (changed.has('lang') || changed.has('theme')) {
      stage.setAttribute('aria-label', tx(view.title).s);
      render(world.contains(stage.ownerDocument.activeElement));
    } else draw(advance);
    if (changed.has('size')) fitGraph();
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function unmount() {
    for (const off of cleanups) off();
    for (const scope of [travel, movement, fading]) motion.cancel(scope);
    clearTimeout(timer);
    measure.destroy();
    pan.destroy();
    stage.remove();
  }

  return {
    mount, update, reveal, selfCheck, describe, unmount,
    focus(ids) { spotlight = ids ?? []; draw(false); },
    focusOrder: () => [...order],
    player: () => beatPlayer(cursor, host),
    fit() { paused(); fitGraph(); }
  };
}

const view = { type: 'graph', create };

return { view };
})();

// engine/src/views/sequence/strings.js
const __vx37 = (function () {
const strings = {
  ar: {
    lanes: 'المشاركون', parallel: 'بالتوازي', active: 'حالي', visited: 'سابق', upcoming: 'قادم',
    request: 'طلب', response: 'رد', query: 'استعلام', store: 'تخزين', schedule: 'جدولة',
    event: 'حدث', render: 'عرض', compute: 'حساب', decision: 'قرار'
  },
  en: {
    lanes: 'Participants', parallel: 'In parallel', active: 'Current', visited: 'Previous', upcoming: 'Upcoming',
    request: 'Request', response: 'Response', query: 'Query', store: 'Store', schedule: 'Schedule',
    event: 'Event', render: 'Render', compute: 'Compute', decision: 'Decision'
  }
};

return { strings };
})();

// engine/src/views/timeline/model.js
const __vx38 = (function () {
const { list, own, record } = __vx13;

/** Unnamed spans and chronology cards need stable handles, never authored dependency ids.
 * @param {object} view
 */
function timelineItems(view) {
  const events = Array.isArray(view.events);
  const source = list(events ? view.events : view.spans);
  const ids = new Set([...source.map(item => item?.id), ...source.map(item => item?.lane)]);
  for (const lane of list(view.lanes)) ids.add(typeof lane === 'string' ? lane : lane?.id);
  let next = 1;
  return source.filter(record).map((item, index) => {
    let id = item.id;
    if (!id) {
      do { id = (events ? 'event.' : 'span.') + next++; } while (ids.has(id));
    }
    return {
      id, index, item, label: events ? item.title : item.label, text: item.text,
      entity: item.entity, lane: events ? null : item.lane, outcome: item.outcome ?? 'ok',
      start: events ? item.at : item.start, end: events ? item.at : item.end
    };
  });
}

/** @param {object} view @param {object} [entities] */
function timelineModel(view, entities) {
  const items = timelineItems(view);
  const events = Array.isArray(view.events);
  const byId = new Map(items.map(item => [item.id, item]));
  const lanes = events ? [{ id: null }] : (view.lanes ?? Array.from(new Set(items.map(item => item.lane))))
    .map(lane => typeof lane === 'string' ? { id: lane, label: own(entities, lane)?.name ?? lane } : lane);
  const groups = new Map();
  const dependencies = [];
  for (const item of items) {
    if (!groups.has(item.start)) groups.set(item.start, []);
    groups.get(item.start).push(item.index);
    for (const id of item.item.after ?? []) dependencies.push({ from: byId.get(id).index, to: item.index });
  }
  const moments = events ? items.map(item => item.start) : Array.from(groups.keys()).sort((a, b) => a - b);
  const beats = moments.map((time, i) => events ? [i] : groups.get(time));
  return { items, lanes, events, byId, dependencies, moments, beats };
}

/** @param {object} model @param {number} pos */
function timelinePosition(model, pos) {
  const time = model.moments[pos];
  const active = [];
  const states = model.items.map(item => {
    if (model.events ? item.index === pos : item.start <= time && time <= item.end) {
      active.push(item);
      return 'active';
    }
    return (model.events ? item.index < pos : item.end < time) ? 'visited' : 'upcoming';
  });
  return { time, states, active };
}

return { timelineItems, timelineModel, timelinePosition };
})();

// engine/src/views/timeline/layout.js
const __vx39 = (function () {
/** Place true-duration bars and give short bars their own label space.
 * @param {object} model @param {number} viewport
 */
function timelineLayout(model, viewport) {
  const { events, items, lanes, moments } = model;
  const ordinal = events && !items.every(item => typeof item.start === 'number');
  const min = ordinal ? 0 : Math.min(...items.map(item => item.start));
  const max = ordinal ? Math.max(0, items.length - 1) : Math.max(...items.map(item => item.end));
  const gutter = events ? 16 : 160;
  const label = 212;
  const width = Math.max(560, viewport - gutter - label - 32, events ? (items.length - 1) * 240 : 0);
  const scale = Math.max(1, Math.abs(min), Math.abs(max));
  const x = t => min === max ? 0 : width * ((t / scale - min / scale) / (max / scale - min / scale));
  const positions = moments.map((time, index) => x(ordinal ? index : time));
  const boxes = items.map(item => {
    const left = x(ordinal ? item.index : item.start);
    const bar = Math.max(8, x(ordinal ? item.index : item.end) - left);
    return { left, bar, width: Math.max(bar, label), index: item.index };
  });
  const tracks = [];
  for (const lane of lanes) {
    const sorted = boxes.filter(box => items[box.index].lane === lane.id).sort((a, b) => a.left - b.left);
    const ends = [];
    const first = tracks.length;
    for (const box of sorted) {
      let row = ends.findIndex(right => right + 16 <= box.left);
      if (row < 0) row = ends.length;
      ends[row] = box.left + box.width;
      box.row = first + row;
      if (!tracks[box.row]) tracks.push({ lane, boxes: [] });
      tracks[box.row].boxes.push(box);
    }
    if (!sorted.length) tracks.push({ lane, boxes: [] });
    tracks[first].span = Math.max(1, ends.length);
  }
  const ticks = [];
  if (!ordinal) {
    const count = min === max ? 0 : Math.floor(width / 120);
    for (let i = 0; i <= count; i++) {
      const t = count ? i / count : 0;
      const value = min * (1 - t) + max * t;
      ticks.push({ left: width * t, label: String(Number(value.toPrecision(6))) });
    }
  }
  return { tracks, boxes, ticks, positions, width, gutter, total: gutter + width + label + 16 };
}

/** @param {number[]} positions @param {number} x */
function nearestMoment(positions, x) {
  return positions.reduce((best, value, i) =>
    Math.abs(value - x) < Math.abs(positions[best] - x) ? i : best, 0);
}

/** Route in the gaps above the rows and inside the lane gutter.
 * @param {object} model @param {object} layout @param {number[]} top
 */
function dependencyRoutes(model, layout, top) {
  return model.dependencies.map(({ from, to }) => {
    const a = layout.boxes[from], b = layout.boxes[to];
    const x1 = a.left + a.bar, x2 = b.left + 4;
    const y1 = top[from], y2 = top[to];
    const points = [[x1, y1], [x1, y1 - 10]];
    if (y1 !== y2) points.push([-8, y1 - 10], [-8, y2 - 10]);
    points.push([x2, y2 - 10], [x2, y2]);
    return { from, to, points };
  });
}

return { timelineLayout, nearestMoment, dependencyRoutes };
})();

// engine/src/views/timeline/view.js
const __vx40 = (function () {
const { h, svg, icon, clear } = __vx1;
const { renderLabel, renderRich } = __vx7;
const { renderCode } = __vx12;
const { outcomeBadge } = __vx22;
const { beatPlayer } = __vx18;
const { context, createStage, evidence, statusOf } = __vx24;
const { timelineModel, timelinePosition } = __vx38;
const { timelineLayout, nearestMoment, dependencyRoutes } = __vx39;

function dependencies(board, model, layout, buttons) {
  if (!model.dependencies.length) return;
  // Read every anchor once before writing paths.
  const top = buttons.map(button => button.offsetParent.offsetTop + button.offsetTop);
  const routes = dependencyRoutes(model, layout, top);
  const layer = svg('svg', { class: 'vx-time-links', 'aria-hidden': true });
  for (const { from, to, points } of routes) {
    const path = svg('path', { dataset: { vxEdge: model.items[from].id + '>' + model.items[to].id } });
    path.setAttribute('d', 'M' + points.join(' L') + ' m-4 -5 l4 5 4 -5');
    layer.append(path);
  }
  board.append(layer);
  return { layer, routes };
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(def.id);
  const stage = createStage(host, cursor);
  const { root, scroll, scope } = stage;
  const model = timelineModel(def, host.doc.entities);
  let player, layout, head, ctx, last, state, links;
  const buttons = [];

  function build() {
    ctx = context(host, cursor);
    player = beatPlayer(cursor, host, model.items, model.beats);
    layout = timelineLayout(model, scroll.clientWidth);
    stage.begin();
    const board = h('div', { class: 'vx-time-board', style: {
      inlineSize: layout.total + 'px', '--lane': layout.gutter + 'px'
    } });
    const axis = h('button', {
      type: 'button', class: 'vx-time-axis', dataset: { vxKey: 'axis', vxAction: 'seek' },
      'aria-label': ctx.t('timeline.axis'),
      onclick(event) {
        const x = (event.clientX - axis.getBoundingClientRect().left) / stage.touch.scale;
        player.seek(event.detail ? nearestMoment(layout.positions, x) : cursor.pos);
      }
    }, ...layout.ticks.map(tick => h('bdi', { dir: 'ltr', style: { insetInlineStart: tick.left + 'px' } }, tick.label)));
    const heading = h('div', { class: 'vx-time-heading', dir: 'ltr' },
      def.unit ? h('bdi', { dir: 'ltr' }, def.unit) : null,
      def.measured ? icon('measured') : h('bdi', { dir: ctx.dir }, ctx.t('timeline.illustrative')));
    board.append(h('div', { class: 'vx-time-top' }, heading, axis));
    const grid = h('div', { class: 'vx-time-grid' });
    for (const [row, track] of layout.tracks.entries()) {
      const line = h('div', { class: 'vx-time-track', style: { gridRow: row + 1 } });
      if (track.span && track.lane.label) {
        grid.append(h('div', { class: 'vx-time-lane', dir: 'ltr',
          style: { gridRow: row + 1 + ' / span ' + track.span } },
        h('div', { dir: ctx.dir }, renderLabel(track.lane.label, ctx))));
      }
      for (const box of track.boxes) {
        const item = model.items[box.index], span = item.item;
        const label = h('span', { class: 'vx-time-label', dir: ctx.dir },
          span.kind ? icon(span.kind) : null, renderLabel(item.label, ctx),
          model.events ? null : icon(item.outcome), evidence(span, ctx));
        const button = h('button', {
          type: 'button', class: 'vx-time-span', dir: 'ltr',
          dataset: { vxAction: 'select', vxKey: 'span.' + item.id, vxSpan: item.id, vxBox: item.id, vxNode: item.id,
            vxKind: span.kind, vxOutcome: item.outcome },
          style: { marginInlineStart: box.left + 'px', inlineSize: box.width + 'px' }
        }, model.events ? h('bdi', { dir: 'ltr' }, item.start) :
          h('span', { class: 'vx-time-bar', style: { inlineSize: box.bar + 'px' } }), label);
        line.append(button);
        buttons[item.index] = button;
        stage.register(item.id, button, 'span');
      }
      grid.append(line);
    }
    head = h('div', { class: 'vx-time-head', 'aria-hidden': true });
    grid.append(head);
    board.append(grid);
    scroll.replaceChildren(board);
    links = dependencies(grid, model, layout, buttons);
    stage.finish(id => {
      const index = model.byId.get(id)?.index;
      return model.dependencies.filter(dep => dep.from === index || dep.to === index)
        .map(dep => model.items[dep.from === index ? dep.to : dep.from].id);
    });
  }

  function selfCheck() {
    const findings = stage.instance.selfCheck();
    if (!links) return findings;
    const origin = links.layer.getBoundingClientRect();
    const boxes = buttons.map(button => button.getBoundingClientRect());
    const scale = stage.touch.scale;
    for (const { from, to, points } of links.routes) {
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1], [u, v] = points[i];
        const left = origin.left + Math.min(x, u) * scale, right = origin.left + Math.max(x, u) * scale;
        const top = origin.top + Math.min(y, v) * scale, bottom = origin.top + Math.max(y, v) * scale;
        const hit = boxes.findIndex((box, j) => j !== from && j !== to &&
          right > box.left && left < box.right && bottom > box.top && top < box.bottom);
        if (hit >= 0) {
          findings.push({ type: 'edge-through-node', view: def.id,
            ids: [from, to, hit].map(j => model.items[j].id), note: 'Dependency crosses a span.' });
          break;
        }
      }
    }
    return findings;
  }

  function update(changed = new Set()) {
    const rebuild = !layout || changed.has('lang') || changed.has('size');
    if (rebuild) build();
    host.motion.cancel(scope);
    const pos = cursor.pos;
    state = timelinePosition(model, pos);
    for (const item of model.items) {
      const button = buttons[item.index];
      const phase = state.states[item.index];
      button.dataset.vxActive = String(phase === 'active');
      button.dataset.vxState = phase;
      button.setAttribute('aria-label', [ctx.t('sequence.' + phase), ctx.tx(item.label).s,
        item.start, model.events ? '' : item.end, def.unit, model.events ? '' : ctx.t('outcome.' + item.outcome)]
        .filter(v => v !== undefined && v !== '').join(' · '));
    }
    stage.emphasis();
    const x = layout.positions[pos];
    head.style.insetInlineStart = layout.gutter + x + 'px';
    head.style.transform = '';
    if (!rebuild && player.moved(last, changed)) {
      const delta = layout.positions[last] - x;
      host.motion.tween({
        scope, ms: 900 / (host.speed ?? 1), ease: t => t * t * (3 - 2 * t),
        update(t) { head.style.transform = t === 1 ? '' : 'translateX(' + delta * (1 - t) + 'px)'; }
      });
    }
    if (rebuild || changed.has('pos')) scroll.scrollLeft = (layout.gutter + x) * stage.touch.scale - scroll.clientWidth / 2;
    last = pos;
  }

  function panels() {
    return [{ id: 'spans', tab: 'step', order: 10, title: ctx.t(model.events ? 'timeline.events' : 'timeline.spans'),
      render(el) {
        clear(el);
        for (const active of state.active) {
          const { item, lane, start, end, label, outcome } = active;
          const name = model.lanes.find(l => l.id === lane)?.label;
          const time = model.events ? String(start) : start + ' – ' + end;
          const card = h('article', { class: 'vx-time-detail', dir: ctx.dir },
            h('h3', null, renderLabel(label, ctx)), name ? renderLabel(name, ctx) : null,
            h('bdi', { dir: 'ltr' }, time + (def.unit ? ' ' + def.unit : '')),
            model.events ? null : outcomeBadge(outcome, ctx), evidence(item, ctx, true));
          if (item.after?.length) card.append(h('div', null, ctx.t('timeline.after'), ' ',
            ...item.after.map(id => renderLabel(model.byId.get(id).label, ctx))));
          if (item.text) card.append(renderRich(item.text, ctx));
          for (const ref of item.refs ?? []) card.append(renderCode({ ref }, ctx));
          el.append(card);
        }
      }
    }];
  }

  function describe(selection) {
    const active = selection?.type === 'span' && model.byId.get(selection.id);
    if (!active) return null;
    const { item, label, lane, start, end, outcome } = active;
    const name = model.lanes.find(l => l.id === lane)?.label;
    const unit = def.unit ? ' ' + def.unit : '';
    const rows = [];
    if (name) rows.push([ctx.t('timeline.lane'), name]);
    rows.push([ctx.t('timeline.start'), start + unit]);
    if (!model.events) {
      rows.push([ctx.t('timeline.end'), end + unit], [ctx.t('timeline.outcome'), ctx.t('outcome.' + outcome)]);
    }
    const blocks = [{ t: 'kv', rows }];
    if (item.text) blocks.push({ t: 'p', text: item.text });
    return {
      title: label, kind: item.kind, status: statusOf(item, ctx).status, refs: item.refs,
      sections: [{ title: ctx.t(model.events ? 'timeline.events' : 'timeline.spans'), blocks }],
      data: Object.hasOwn(item, 'data') ? [{ title: label, value: item.data }] : []
    };
  }
  return {
    ...stage.instance,
    mount(el) { el.append(root); update(); },
    update, panels, describe, selfCheck, player: () => player
  };
}

const view = { type: 'timeline', create };

return { view };
})();

// engine/src/views/timeline/schema.js
const __vx41 = (function () {
const { SHAPES, object, array, enumeration, list, record } = __vx13;
const { MAX_LANES, MAX_SPANS, MAX_EVENTS } = __vx2;
const { effectiveBasis } = __vx16;
const { timelineItems } = __vx38;

const base = SHAPES.ViewBase;
const step = SHAPES.Step.fields;
const span = object({
  id: 'Id', lane: 'Id', start: 'Number', end: 'Number', label: 'Label',
  kind: step.kind, outcome: step.outcome, status: 'Status', text: 'Text',
  after: array('Id'), data: 'Json', refs: 'Refs'
}, 'lane start end label', SHAPES.Step.aliases);
const lane = object({ id: 'Id', label: 'Label' }, 'id label', { name: 'label', title: 'label' });
const event = object({
  at: { kind: 'union', items: ['Number', 'String'] }, title: 'Label', text: 'Text', kind: 'Kind', entity: 'Id'
}, 'at title');

function normalizeSpan(item) {
  for (const field of ['status', 'kind']) {
    const aliases = field === 'status' ? step.outcome.values : ['error', 'wait', 'retry'];
    if (aliases.includes(item[field]) && item.outcome === undefined) {
      item.outcome = item[field];
      delete item[field];
    }
  }
  if (item.kind === 'call') item.kind = 'request';
  if (item.kind === 'return' || item.kind === 'result') item.kind = 'response';
  if (item.kind === 'emit') item.kind = 'event';
  if (item.kind === undefined) item.kind = 'compute';
  if (item.outcome === undefined) item.outcome = 'ok';
}

function validate(view, ctx) {
  const spans = list(view.spans), events = list(view.events);
  if ((view.spans !== undefined) === (view.events !== undefined) || (!spans.length && !events.length) ||
      (spans.length && view.variant === 'chronology')) ctx.report('E076', '', view.type);
  if (view.measured && (!['runtime', 'recorded'].includes(effectiveBasis(ctx.doc, { view })) ||
      typeof view.unit !== 'string' || !view.unit.trim() || !view.origin)) ctx.report('E067', 'measured', true);
  if (!view.measured && typeof view.unit === 'string' &&
      /^(?:ns|µs|us|ms|s|sec|seconds?|minutes?|hours?)$/i.test(view.unit) && spans.length) {
    ctx.report('W310', 'unit', view.unit);
  }
  const lanes = new Set();
  list(view.lanes).forEach((lane, i) => {
    const id = typeof lane === 'string' ? lane : lane?.id;
    if (lanes.has(id)) ctx.report('E010', 'lanes[' + i + ']', id);
    lanes.add(id);
  });
  if (view.lanes === undefined) {
    for (const item of spans) lanes.add(item?.lane);
    if (lanes.size > MAX_LANES) ctx.report('E006', 'lanes', lanes.size);
  }
  const ids = new Map();
  for (const [i, item] of spans.entries()) {
    if (!record(item)) continue;
    const path = 'spans[' + i + ']';
    if (!lanes.has(item.lane)) ctx.report('E034', path + '.lane', item.lane);
    if (Number.isFinite(item.start) && Number.isFinite(item.end) && item.end < item.start) {
      ctx.report('E005', path + '.end', item.end);
    }
    if (!list(item.refs).length) {
      if (item.status === 'verified') ctx.report('W240', path + '.status', item.status);
      if (item.status === 'measured') ctx.report('W260', path + '.status', item.status);
    }
    if (item.id) {
      if (lanes.has(item.id) || ids.has(item.id)) ctx.report('E010', path + '.id', item.id);
      ids.set(item.id, i);
    }
    if (step.outcome.values.includes(item.status) || ['error', 'wait', 'retry'].includes(item.kind)) {
      ctx.report('E002', path, 'outcome', 'Keep only one outcome.');
    }
  }
  const active = new Set(), done = new Set();
  function visit(i) {
    if (done.has(i)) return;
    active.add(i);
    for (const [j, id] of list(spans[i]?.after).entries()) {
      const target = ids.get(id);
      if (target === undefined || active.has(target)) ctx.report('E034', 'spans[' + i + '].after[' + j + ']', id);
      else visit(target);
    }
    active.delete(i);
    done.add(i);
  }
  if (spans.length <= MAX_SPANS) spans.forEach((_, i) => visit(i));
}

const schema = {
  type: 'timeline',
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'timeline' },
    variant: enumeration('execution waterfall chronology'),
    lanes: array({ kind: 'union', items: ['Id', lane] }, MAX_LANES),
    spans: array(span, MAX_SPANS), events: array(event, MAX_EVENTS),
    unit: 'String', measured: 'Boolean', origin: 'Origin'
  }, 'id type title', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    if (view.variant === undefined) view.variant = 'execution';
    if (view.measured === undefined) view.measured = false;
    for (const item of list(view.spans)) if (record(item)) normalizeSpan(item);
  },
  validate,
  refs(view) {
    const refs = [];
    list(view.lanes).forEach((lane, i) => {
      if (typeof lane === 'string') refs.push({ space: 'entity', id: lane, path: 'lanes[' + i + ']' });
    });
    list(view.events).forEach((item, i) => {
      if (item?.entity) refs.push({ space: 'entity', id: item.entity, path: 'events[' + i + '].entity' });
    });
    return refs;
  },
  addressables(view) {
    return timelineItems(view).map(item => ({
      id: item.id, type: 'span', label: item.label, entity: item.entity
    }));
  },
  cursors(view) { return [{ key: view.id }]; }
};

return { schema };
})();

// engine/src/views/timeline/strings.js
const __vx42 = (function () {
const strings = {
  ar: {
    axis: 'اختر الوقت', spans: 'عند مؤشر الوقت', events: 'الأحداث', after: 'بعد',
    lane: 'المسار', start: 'البداية', end: 'النهاية', outcome: 'النتيجة'
  },
  en: {
    axis: 'Seek on timeline', spans: 'At the playhead', events: 'Events', after: 'After',
    lane: 'Lane', start: 'Start', end: 'End', outcome: 'Outcome'
  }
};

return { strings };
})();

// engine/src/shared/protocol.js
const __vx43 = (function () {
const caps = __vx2;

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

// engine/src/tracers/strings.js
const __vx44 = (function () {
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
const __vx45 = (function () {
const { MAX_EXPR, MAX_FRAMES, MAX_LABEL, MAX_STRUCTURES, MAX_TEXT, MAX_WATCH } = __vx2;
const { isId } = __vx3;
const { coerceInput, defaultsOf, overlay } = __vx14;
const { checkFrames, plain } = __vx43;
const { caption } = __vx44;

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
const __vx46 = (function () {
const { isId } = __vx3;
const { plain } = __vx43;
const { cells, defineTracer, select } = __vx45;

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
const __vx47 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx45;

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
const __vx48 = (function () {
const { cells, defineTracer, indices, numbers } = __vx45;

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
const __vx49 = (function () {
const { graphTracer } = __vx46;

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
const __vx50 = (function () {
const { cells, defineTracer, numberInput, select } = __vx45;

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
const __vx51 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx45;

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
const __vx52 = (function () {
const { cells, defineTracer, indices, numbers } = __vx45;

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
const __vx53 = (function () {
const { cells, defineTracer, indices, numbers } = __vx45;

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
const __vx54 = (function () {
const { cells, defineTracer, indices, numbers, select } = __vx45;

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
const __vx55 = (function () {
const { isId } = __vx3;
const { plain } = __vx43;
const { cells, defineTracer, select } = __vx45;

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
const __vx56 = (function () {
const { defineTracer } = __vx45;
const { caption } = __vx44;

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
const __vx57 = (function () {
const { tracer: linearSearch } = __vx51;
const { tracer: binarySearch } = __vx47;
const { tracer: bubbleSort } = __vx48;
const { tracer: insertionSort } = __vx52;
const { tracer: mergeSort } = __vx53;
const { tracer: quickSort } = __vx54;
const { tracer: bfs } = __vx46;
const { tracer: dfs } = __vx49;
const { tracer: treeTraversal } = __vx55;
const { tracer: stackQueue } = __vx56;
const { tracer: fibonacci } = __vx50;

const TRACERS = Object.create(null);
for (const tracer of [
  linearSearch, binarySearch, bubbleSort, insertionSort, mergeSort, quickSort,
  bfs, dfs, treeTraversal, stackQueue, fibonacci
]) TRACERS[tracer.id] = tracer;

return { TRACERS };
})();

// engine/src/generated/registry.js
const __vx58 = (function () {
const { view: binding0 } = __vx27;
const { schema: binding1 } = __vx25;
const { strings: binding2 } = __vx28;
const { view: binding3 } = __vx36;
const { schema: binding4 } = __vx31;
const { strings: binding5 } = __vx32;
const { view: binding6 } = __vx24;
const { schema: binding7 } = __vx23;
const { strings: binding8 } = __vx37;
const { view: binding9 } = __vx40;
const { schema: binding10 } = __vx41;
const { strings: binding11 } = __vx42;
const { tracer: binding12 } = __vx46;
const { tracer: binding13 } = __vx47;
const { tracer: binding14 } = __vx48;
const { tracer: binding15 } = __vx49;
const { tracer: binding16 } = __vx50;
const { tracer: binding17 } = __vx45;
const { tracer: binding18 } = __vx57;
const { tracer: binding19 } = __vx52;
const { tracer: binding20 } = __vx51;
const { tracer: binding21 } = __vx53;
const { tracer: binding22 } = __vx54;
const { tracer: binding23 } = __vx56;
const { tracer: binding24 } = __vx44;
const { tracer: binding25 } = __vx55;
const VIEWS = Object.create(null);
const SCHEMAS = Object.create(null);
const TRACERS = Object.create(null);
VIEWS["data"] = { view: binding0, schema: binding1, strings: binding2 };
SCHEMAS["data"] = binding1;
VIEWS["graph"] = { view: binding3, schema: binding4, strings: binding5 };
SCHEMAS["graph"] = binding4;
VIEWS["sequence"] = { view: binding6, schema: binding7, strings: binding8 };
SCHEMAS["sequence"] = binding7;
VIEWS["timeline"] = { view: binding9, schema: binding10, strings: binding11 };
SCHEMAS["timeline"] = binding10;
TRACERS["bfs"] = binding12;
TRACERS["binary-search"] = binding13;
TRACERS["bubble-sort"] = binding14;
TRACERS["dfs"] = binding15;
TRACERS["fibonacci"] = binding16;
TRACERS["frames"] = binding17;
TRACERS["index"] = binding18;
TRACERS["insertion-sort"] = binding19;
TRACERS["linear-search"] = binding20;
TRACERS["merge-sort"] = binding21;
TRACERS["quick-sort"] = binding22;
TRACERS["stack-queue"] = binding23;
TRACERS["strings"] = binding24;
TRACERS["tree-traversal"] = binding25;
return { VIEWS, SCHEMAS, TRACERS };
})();

// engine/src/main.js
const __vx59 = (function () {
const { VERSION } = __vx0;
const { VIEWS, TRACERS } = __vx58;

function boot() {
  globalThis.document?.querySelector('#vx-root > p')?.remove();
  globalThis.VX = { version: VERSION };
}

boot();

return {};
})();
})();
