(function () {
'use strict';

// engine/src/core/dom.js
const __vx_0 = (function () {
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
  down: 'M6 9l6 6 6-6',
  moon: 'M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  arrow: 'M3 12h18m-7-7 7 7-7 7', 'external-link': external,
  play, pause: 'M8 4v16M16 4v16', restart: replay, replay,
  next: 'M6 5l8 7-8 7M18 5v14', prev: 'M18 5l-8 7 8 7M6 5v14',
  fit: corners + 'M9 9h6v6H9Z', zoomin: plus, zoomout: minus, fullscreen: corners,
  speed: 'M3 18a10 10 0 1 1 18 0ZM12 14l5-6', steps: list, options: more, legend: list,
  search, help: question, more, close: cross, tour: 'M6 22V3l12 2-2 5 2 5-12-2',
  entity: 'M4 4h16v16H4ZM8 9h8m-8 5h5', view: screen,
  term: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  theme: circle + 'M12 2v20', lang: circle + 'M2 12h20M12 2q-9 10 0 20q9-10 0-20',
  export: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',

  // Status, basis, changes and outcomes.
  verified: circle + 'M7 12l4 4 6-7', inferred: circle, illustrative: pencil,
  conceptual: bulb, proposed: 'M3 3h18v18H3Z', hypothetical: branch,
  measured: 'M3 15 15 3l6 6L9 21ZM6 12l3 3m0-6 2 2m1-5 3 3',
  assumed, unknown: question, missing: circle, checked: check,
  'code-derived': 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18', runtime: play, recorded: circle + dot,
  added: plus, removed: minus, modified: 'M3 13q4-6 9-1t9-1',
  transformed: opposed, rejected: cross, masked: more, fork: branch,
  success: circle + 'M7 12l4 4 6-7', failure: circle + 'M9 9l6 6m-6 0 6-6', partial: circle, neutral: dot,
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

// engine/src/core/a11y.js
const __vx_1 = (function () {
const { on } = __vx_0;

/**
 * Announce manual position changes independently of the scrolling story.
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

// engine/src/shared/caps.js
const __vx_2 = (function () {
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
const __vx_3 = (function () {
const { MAX_ID, MAX_SCENARIO_ID, FIRST_ORDINAL } = __vx_2;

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
const __vx_4 = (function () {
const { FIRST_LINE, DEFAULT_SOURCE_LINES } = __vx_2;
const { isId } = __vx_3;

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
const __vx_5 = (function () {
const { MAX_LINK, MAX_QUERY_FRAGMENT, MAX_SCENARIO_ID, MAX_VIEW_ID } = __vx_2;
const { isId } = __vx_3;
const { parseRef } = __vx_4;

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
const __vx_6 = (function () {
const { MAX_EXPR, MAX_EXPR_DEPTH, MAX_MATCH_INPUT, MAX_PATTERN, MAX_VISITS, MAX_STRING_RESULT, MIN_DIGITS, MAX_DIGITS, MAX_JSON_DEPTH } = __vx_2;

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
const __vx_7 = (function () {
const { h, icon } = __vx_0;
const { classifyLink, dirOf, parseRich, pickText } = __vx_5;
const { parseRef, refLines } = __vx_4;
const { renderTemplates } = __vx_6;
const { stepId } = __vx_3;
const { MAX_STEPS } = __vx_2;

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

// engine/src/shared/langmap.js
const __vx_8 = (function () {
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
const __vx_9 = (function () {
const { h, icon } = __vx_0;
const { dataText, renderLabel, renderLink, sentence, visibleText } = __vx_7;
const { GRAMMAR_BY_LANG, LANG_BY_EXT } = __vx_8;
const { MAX_SOURCE_LINE } = __vx_2;
const { parseRef, refLines } = __vx_4;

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
      type: 'button', dataset: { vxAction: 'copy-path' }, 'aria-live': 'polite',
      async onclick() {
        // Selection also works when the browser leaves a permission prompt pending.
        copy.ownerDocument.getSelection()?.selectAllChildren(label);
        copy.textContent = ctx.t('code.copyManually');
        try {
          await copy.ownerDocument.defaultView.navigator.clipboard.writeText(path);
          copy.textContent = ctx.t('code.copied');
        } catch {
          // Keep the selected path and the manual copy instruction.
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

// engine/src/tracers/strings.js
const __vx_10 = (function () {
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

// engine/src/ui/strings.js
const __vx_11 = (function () {
// viewer.md §7. Keep each pair together so changes to either language are visible.
const ar = Object.create(null);
const en = Object.create(null);

function word(key, arabic, english) {
  ar[key] = arabic;
  en[key] = english;
}

// Levels and detail scopes
word('level.1', 'الصورة الكبيرة', 'Big picture');
word('level.2', 'المكوّنات', 'Components');
word('level.3', 'المسار', 'Flow');
word('level.4', 'الداخل', 'Internals');
word('level.5', 'متقدّم', 'Advanced');
word('tab.item', 'العنصر', 'Item');
word('tab.doc', 'نظرة عامة', 'Overview');

// Header and figure tools
word('top.search', 'بحث', 'Search');
word('top.tour', 'جولة مع شرح', 'Guided tour');
word('top.lang', 'English', 'العربية');
word('top.more', 'خيارات أكثر', 'More options');
word('top.theme', 'المظهر', 'Theme');
word('theme.auto', 'تلقائي', 'Auto');
word('theme.light', 'فاتح', 'Light');
word('theme.dark', 'داكن', 'Dark');
word('top.fullscreen', 'ملء الشاشة', 'Full screen');
word('top.help', 'مساعدة', 'Help');
word('top.export', 'تصدير', 'Export');
word('story.chapters', 'الفصول', 'Chapters');
word('story.contents', 'في هذه الصفحة', 'In this page');
word('story.complete', 'مكتمل', 'Complete');
word('story.chapter', '{i} من {n}', '{i} of {n}');
word('story.scenario', 'السيناريو', 'Scenario');
word('story.analogy', 'تشبيه من الحياة اليومية', 'A real-world analogy');
word('story.tools', 'خيارات العرض ومفتاح الرموز', 'View options and legend');
word('story.step', 'تفاصيل الخطوة', 'Step details');
word('tool.fit', 'ملاءمة', 'Fit');
word('tool.zoomin', 'تكبير', 'Zoom in');
word('tool.zoomout', 'تصغير', 'Zoom out');
word('legend', 'مفتاح الرموز', 'Legend');
word('focus.chip', 'التركيز: {owner}', 'Focus: {owner}');
word('focus.tour', 'الجولة', 'the tour');
word('focus.selection', 'العنصر المحدَّد', 'the selection');
word('focus.step', 'الخطوة {n}', 'step {n}');
word('focus.filter', 'الفلتر', 'the filter');
word('focus.clear', 'إلغاء التركيز', 'Clear focus');

// Status words
word('status.verified', 'مؤكَّد', 'Verified');
word('status.inferred', 'استنتاج', 'Inferred');
word('status.illustrative', 'مثال توضيحي', 'Illustrative');
word('status.conceptual', 'فكرة عامة', 'Conceptual');
word('status.proposed', 'مقترح', 'Proposed');
word('status.hypothetical', 'ماذا لو', 'What-if');
word('status.measured', 'قياس فعلي', 'Measured');
word('status.assumed', 'افتراض ما تحققنا منه', 'Assumed, not checked');
word('status.unknown', 'غير معروف', 'Unknown');
word('status.missing', 'ناقص', 'Missing');
word('status.checked', 'فحصه المولِّد', 'Renderer-checked');

// Basis words
word('basis.illustrative', 'مثال توضيحي', 'Illustrative');
word('basis.code-derived', 'من الكود', 'From the code');
word('basis.runtime', 'تشغيل فعلي', 'Live run');
word('basis.recorded', 'تشغيل مسجَّل', 'Recorded run');
word('basis.hypothetical', 'ماذا لو', 'What-if');
word('basis.conceptual', 'فكرة عامة', 'Conceptual');
word('basis.proposed', 'مقترح', 'Proposed');

// Outcomes
word('outcome.ok', 'تم', 'OK');
word('outcome.error', 'خطأ', 'Error');
word('outcome.warn', 'تنبيه', 'Warning');
word('outcome.wait', 'انتظار', 'Waiting');
word('outcome.retry', 'إعادة محاولة', 'Retry');
word('outcome.skip', 'تخطّي', 'Skipped');
word('outcome.info', 'معلومة', 'Info');
word('scenario.success', 'نجاح', 'Success');
word('scenario.failure', 'فشل', 'Failure');
word('scenario.partial', 'نجاح جزئي', 'Partial');
word('scenario.neutral', 'محايد', 'Neutral');

// Figure controls
word('play.restart', 'إعادة من البداية', 'Restart');
word('play.prev', 'السابق', 'Previous');
word('play.play', 'تشغيل', 'Play');
word('play.pause', 'إيقاف مؤقت', 'Pause');
word('play.next', 'التالي', 'Next');
word('play.replay', 'إعادة التشغيل', 'Replay');
word('play.speed', 'السرعة', 'Speed');
word('play.predict', 'خمّن قبل', 'Predict first');
word('play.steps', 'قائمة الخطوات', 'Steps list');
word('play.options', 'خيارات التشغيل', 'Playback options');
word('sim.step', 'خطوة واحدة', 'Single step');
word('sim.reset', 'إعادة ضبط', 'Reset');
word('sim.slow', 'أبطأ من الوقت الحقيقي', 'Slower than real time');
word('sim.diverged', 'توقّف النموذج: قيمة غير منتهية', 'Model stopped: a value is not finite');
word('sim.assumptions', 'الافتراضات', 'Assumptions');

// Story cards
word('counter.step', 'الخطوة {i} من {n}', 'Step {i} of {n}');
word('counter.stage', 'المرحلة {i} من {n}', 'Stage {i} of {n}');
word('counter.moment', 'اللحظة {i} من {n}', 'Moment {i} of {n}');
word('caption.invite', 'اضغط تشغيل وتابع: {title}', 'Press play and follow: {title}');
word('caption.paused', 'متوقف · Space يكمل', 'Paused · Space resumes');
word('caption.fork', 'المسار يتغيّر بعد الخطوة {k}', 'The path changes after step {k}');
word('caption.fork.start', 'المسار يختلف من أول خطوة', 'The path differs from the first step');
word('caption.outside', 'خارج هذا العرض', 'Outside this view');
word('caption.attempt', 'المحاولة {n}', 'Attempt {n}');
word('stepslist.off', 'ما تنفّذ مع هذي المدخلات', 'Not run with these inputs');
word('caption.end', 'انتهى المسار: {outcome}', 'Path finished: {outcome}');
word('recap.failure', 'جرّب مسار الفشل', 'Try the failure path');
word('recap.inputs', 'غيّر المدخلات', 'Change the inputs');
word('recap.again', 'أعد', 'Replay');
word('template.failed', 'تعذّر حساب القيمة', 'Value could not be computed');

// Scenarios and inputs
word('why.auto', 'السيناريو: {title}، لأن {because}', 'Scenario: {title}, because {because}');
word('why.auto.plain', 'السيناريو: {title}', 'Scenario: {title}');
word('why.manual', 'اختيارك أنت. بهذي المدخلات القواعد تختار: {title}', 'Picked by hand. With these inputs the rules choose: {title}');
word('why.follow', 'اتبع المدخلات', 'Follow inputs');
word('why.fixed', 'سيناريو ثابت في هذا العرض', 'Fixed scenario in this view');
word('strip.failure', 'انتقل لنقطة الفشل', 'Jump to failure');
word('strip.compare', 'قارن مع…', 'Compare with…');
word('strip.diverge', 'هنا يفترق المساران', 'Paths diverge here');
word('strip.close', 'إغلاق المقارنة', 'Close comparison');
word('inputs.label', 'المدخلات', 'Inputs');
word('inputs.open', 'غيّر المدخلات ({n})', 'Change inputs ({n})');
word('inputs.apply', 'طبّق', 'Apply');
word('inputs.random', 'عشوائي', 'Random');
word('inputs.reset', 'إعادة ضبط', 'Reset');
word('inputs.resetone', 'رجّع الافتراضي', 'Back to default');
word('input.invalid', 'قيمة غير صالحة', 'Invalid value');
word('input.on', 'نعم', 'Yes');
word('input.off', 'لا', 'No');
word('failure.point', 'نقطة الفشل', 'Failure point');
word('failure.suspected', 'نقطة فشل محتملة', 'Suspected failure point');

// Item details
word('item.empty', 'اختر أي مكوّن', 'Pick any component');
word('item.details', 'تفاصيل', 'Details');
word('item.open', 'افتح من الداخل', 'Open inside');
word('item.what', 'وش هو', 'What it is');
word('item.does', 'وش يسوّي', 'What it does');
word('item.why', 'ليش موجود', 'Why it exists');
word('item.receives', 'يستقبل', 'Receives');
word('item.produces', 'ينتج', 'Produces');
word('item.depends', 'يعتمد على', 'Depends on');
word('item.usedby', 'يستخدمه', 'Used by');
word('item.alldeps', 'كل اللي يعتمد عليه', 'Everything this depends on');
word('item.allusers', 'كل اللي يعتمد على هذا', 'Everything that depends on this');
word('item.reach', 'وصول بنيوي، استنتاج', 'Structural reachability, inferred');
word('item.state', 'حالته الآن', 'State now');
word('item.controls', 'مفاتيح التجربة', 'What-if controls');
word('item.elsewhere', 'يظهر أيضاً في', 'Also appears in');
word('item.absent', 'مو ظاهر هنا · موجود في: {views}', 'Not shown here · found in: {views}');
word('item.internals', 'الداخل', 'Internals');
word('item.advanced', 'متقدّم', 'Advanced');
word('item.code', 'وين في الكود', 'Where in the code');
word('item.more', '+{n} أخرى', '+{n} more');
word('item.members', '{n} عناصر', '{n} items');
word('data.base', 'مقارنة مع الخطوة {n}: {label}', 'Compared with step {n}: {label}');
word('data.changes', 'إظهار التغييرات', 'Show changes');
word('data.plain', 'بدون تعليم', 'Plain');
word('data.types', 'الأنواع', 'Types');
word('data.showmore', 'عرض المزيد', 'Show more');
word('mark.added', 'مضاف', 'Added');
word('mark.removed', 'محذوف', 'Removed');
word('mark.modified', 'معدَّل', 'Modified');
word('mark.transformed', 'محوَّل', 'Transformed');
word('mark.rejected', 'مرفوض', 'Rejected');
word('mark.masked', 'محجوب', 'Masked');
word('code.copy', 'نسخ المسار', 'Copy path');
word('code.copyManually', 'اضغط Ctrl+C', 'Press Ctrl+C');
word('code.copied', 'تم النسخ', 'Copied');
word('code.expand', 'عرض كل الأسطر', 'Show all lines');
word('origin.disk.commit', 'مقروء من الملف عند commit {sha}', 'Read from disk at commit {sha}');
word('origin.disk', 'مقروء من الملف', 'Read from disk');
word('origin.inline', 'مقطع كتبه المؤلف', 'Inline snippet written by the author');
word('origin.snapshot', 'نسخة مضمَّنة، ما أُعيدت قراءتها', 'Embedded snapshot, not re-read');
word('origin.cite', 'مرجع خارجي', 'Citation');
word('origin.reference', 'تطبيق مرجعي', 'Reference implementation');
word('origin.missing', 'الملف غير موجود', 'File not found');
word('origin.approx', 'تلوين تقريبي', 'Approximate colouring');

// Overview and introduction
word('start.title', 'المقدمة', 'Introduction');
word('frame.what', 'وش هو', 'What it is');
word('frame.does', 'وش يسوّي', 'What it does');
word('frame.solves', 'وش يحل', 'What it solves');
word('frame.why', 'ليش يهم', 'Why it matters');
word('frame.fits', 'وين مكانه', 'Where it fits');
word('analogy.limits', 'وين يوقف التشبيه', 'Where the analogy stops');
word('start.play', 'شغّل: {title}', 'Play: {title}');
word('start.pick', 'اختر أي مكوّن', 'Pick any component');
word('doc.objectives', 'الأهداف', 'Objectives');
word('doc.caveats', 'تنبيهات', 'Caveats');
word('doc.evidence', 'ملخّص الأدلة', 'Evidence summary');
word('doc.glossary', 'المصطلحات', 'Glossary');
word('doc.embedded', 'المحتوى المضمَّن', 'Embedded content');
word('doc.facts', 'عن المستند', 'About this document');
word('compare.criteria', 'المعايير', 'Criteria');
word('compare.verdict', 'الخلاصة', 'Verdict');
word('compare.when', 'اختر هذا إذا', 'Choose this when');
word('compare.best', 'الأفضل', 'Best');
word('compare.only', 'هنا فقط', 'Only here');
word('changes.summary', 'الملخّص', 'Summary');
word('changes.impact', 'الأثر', 'Impact');
word('changes.verify', 'التحقق', 'Verify');

// Guided mode, predictions and blocks
word('tour.next', 'التالي', 'Next');
word('tour.prev', 'السابق', 'Previous');
word('tour.exit', 'خروج', 'Exit');
word('tour.reveal', 'اكشف الجواب', 'Reveal the answer');
word('tour.resume', 'كمّل من الوقفة {n}', 'Continue from stop {n}');
word('tour.start', 'من البداية', 'From the start');
word('tour.recap', 'وش تعلّمنا', 'What we covered');
word('tour.can', 'أقدر أشرح {objective}', 'I can explain {objective}');
word('tour.deeper', 'تعمّق أكثر', 'Go deeper');
word('quiz.right', 'صح', 'Correct');
word('quiz.wrong', 'مو صحيح', 'Not correct');
word('steps.clear', 'مسح العلامات', 'Clear ticks');
word('hyp.confirmed', 'مؤكَّدة', 'Confirmed');
word('hyp.suspected', 'محتملة', 'Suspected');
word('hyp.ruled-out', 'مستبعدة', 'Ruled out');
word('hyp.untested', 'ما اختُبرت', 'Untested');
word('hyp.for', 'يدعمها', 'For');
word('hyp.against', 'ينفيها', 'Against');
word('log.illustrative', 'مثال توضيحي، مو سجل حقيقي', 'Illustrative example, not a real log');
word('trace.ours', 'كودنا', 'Our code');
word('figure.open', 'افتح', 'Open');
word('diff.before', 'قبل', 'Before');
word('diff.after', 'بعد', 'After');
word('formula.failed', 'تعذّر عرض المعادلة', 'The formula could not be drawn');
word('tone.info', 'معلومة', 'Note');
word('tone.tip', 'نصيحة', 'Tip');
word('tone.warn', 'تنبيه', 'Warning');
word('tone.danger', 'خطر', 'Danger');
word('tone.analogy', 'تشبيه', 'Analogy');
word('tone.model', 'الصورة الذهنية', 'Mental model');
word('tone.question', 'سؤال', 'Question');
word('tone.conflict', 'تعارض', 'Conflict');

// Views
word('timeline.illustrative', 'توضيحي', 'Illustrative');
word('event.compare', 'مقارنة', 'Compare');
word('event.swap', 'تبديل', 'Swap');
word('event.write', 'كتابة', 'Write');
word('event.read', 'قراءة', 'Read');
word('event.visit', 'زيارة', 'Visit');
word('event.push', 'إضافة', 'Push');
word('event.pop', 'سحب', 'Pop');
word('event.call', 'استدعاء', 'Call');
word('event.return', 'رجوع', 'Return');
word('event.found', 'وُجد', 'Found');
word('event.not-found', 'ما وُجد', 'Not found');
word('event.done', 'انتهى', 'Done');
word('event.info', 'ملاحظة', 'Note');
word('changes.side', 'جنباً إلى جنب', 'Side by side');
word('changes.overlay', 'فوق بعض', 'Overlay');
word('changes.files', 'الملفات', 'Files');
word('changes.both', 'الاثنين', 'Both');
word('changes.scope', '{m} من {n} ملفات متغيّرة معروضة', '{m} of {n} changed files shown');
word('changes.withheld', 'محجوب: ملف حسّاس', 'Withheld: sensitive file');
word('changes.untracked', 'غير متتبَّع', 'Untracked');
word('changes.binary', 'ملف ثنائي', 'Binary file');
word('changes.truncated', 'مقتطع', 'Truncated');

// Search, help and export
word('search.placeholder', 'ابحث عن مكوّن، عرض أو مصطلح', 'Search components, views or terms');
word('empty.search', 'ما فيه نتائج', 'No results');
word('help.title', 'اختصارات لوحة المفاتيح', 'Keyboard shortcuts');
word('help.keys', 'اختصارات بمفتاح واحد', 'Single-key shortcuts');
word('help.close', 'إغلاق', 'Close');
word('help.prevView', 'العرض السابق', 'Previous view');
word('help.nextView', 'العرض التالي', 'Next view');
word('help.status', 'حالة الدليل', 'Evidence status');
word('help.basis', 'أساس الشرح', 'Basis');
word('help.edges', 'أنواع الروابط', 'Edge styles');
word('help.temporary', 'رابط مؤقت', 'Temporary connector');
word('help.playback', 'شغّل المسار أو تنقّل خطوة بخطوة. الخطوات المتوازية تتحرك معاً. اختيار عنصر أو تغيير المدخلات يوقف التشغيل مؤقتاً.',
  'Play the path or move one position at a time. Parallel steps advance together. Selecting an item or changing a flow input pauses playback.');
word('doc.bytes', '{n} بايت', '{n} bytes');
word('doc.files', 'ملفات الكود: {n}', 'Code files: {n}');
word('export.png', 'تنزيل PNG', 'Download PNG');
word('export.svg', 'تنزيل SVG', 'Download SVG');
word('export.link', 'نسخ الرابط', 'Copy link');
word('export.doc', 'تنزيل المستند (.vx.json)', 'Download document (.vx.json)');

// Empty and error states
word('empty.view', 'ما فيه شي يُعرض هنا', 'Nothing to show here');
word('error.document', 'المستند فيه أخطاء وما يمكن عرضه', 'The document has errors and cannot be shown');
word('error.view', 'تعذّر عرض هذا العرض', 'This view could not be shown');
word('error.worker', 'تعذّر تشغيل الكود المخصّص لهذا العرض', 'The custom code of this view could not start');
word('error.budget', 'الكود المخصّص تجاوز الحد المسموح وتوقّف', 'The custom code exceeded its limit and was stopped');

// Type changes, accessible names and Unicode tooltips without a §7 wording entry.
word('data.transition', 'من {from} إلى {to}', '{from} to {to}');
word('data.expand', 'توسيع', 'Expand');
word('data.collapse', 'طيّ', 'Collapse');
word('unicode.ad', 'واصلة اختيارية', 'Soft hyphen');
word('unicode.200b', 'مسافة بعرض صفري', 'Zero width space');
word('unicode.200c', 'مانع وصل بعرض صفري', 'Zero width non-joiner');
word('unicode.200d', 'واصل بعرض صفري', 'Zero width joiner');
word('unicode.200e', 'علامة من اليسار إلى اليمين', 'Left-to-right mark');
word('unicode.200f', 'علامة من اليمين إلى اليسار', 'Right-to-left mark');
word('unicode.202a', 'تضمين من اليسار إلى اليمين', 'Left-to-right embedding');
word('unicode.202b', 'تضمين من اليمين إلى اليسار', 'Right-to-left embedding');
word('unicode.202c', 'إنهاء تنسيق الاتجاه', 'Pop directional formatting');
word('unicode.202d', 'فرض الاتجاه من اليسار إلى اليمين', 'Left-to-right override');
word('unicode.202e', 'فرض الاتجاه من اليمين إلى اليسار', 'Right-to-left override');
word('unicode.2060', 'واصل كلمات', 'Word joiner');
word('unicode.2066', 'عزل من اليسار إلى اليمين', 'Left-to-right isolate');
word('unicode.2067', 'عزل من اليمين إلى اليسار', 'Right-to-left isolate');
word('unicode.2068', 'عزل باتجاه أول حرف قوي', 'First strong isolate');
word('unicode.2069', 'إنهاء عزل الاتجاه', 'Pop directional isolate');
word('unicode.feff', 'مسافة غير فاصلة بعرض صفري', 'Zero width no-break space');
word('unicode.tag', 'محرف وسم يونيكود', 'Unicode tag character');
word('unicode.language', 'وسم اللغة', 'Language tag');
word('unicode.cancel', 'إلغاء الوسم', 'Cancel tag');

const strings = { ar, en };

return { strings };
})();

// engine/src/ui/errors.js
const __vx_12 = (function () {
const { h } = __vx_0;
const { plainText } = __vx_7;
const { strings } = __vx_11;

/** @param {HTMLElement} root @param {object[]} findings */
function documentError(root, findings) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
  const list = h('ol');
  for (const finding of findings) {
    list.append(h('li', null, h('code', { dir: 'ltr' }, finding.code + ' ' + plainText(finding.path || '$')),
      h('p', { dir: 'auto' }, plainText(finding.message))));
  }
  root.replaceChildren(h('main', { class: 'vx-error', role: 'alert', dataset: { vxError: 'document' } },
    h('h1', null, strings[lang]['error.document']), list));
}

/** @param {string} id @param {Error} error @param {Function} t */
function viewError(id, error, t) {
  return h('section', { class: 'vx-error', role: 'alert', dataset: { vxError: 'view' } },
    h('h2', null, t('error.view')), h('code', { dir: 'ltr' }, id),
    h('p', { dir: 'auto' }, plainText(String(error.message ?? error))));
}

return { documentError, viewError };
})();

// engine/src/views/custom/stage.js
const __vx_13 = (function () {
const { viewError } = __vx_12;

/** The full shell supplies a component context. A pane can supply just
 * the view contract, with language selected by the live translator.
 * @param {object} host */
function componentContext(host) {
  const { doc, actions, t, tx, fmt } = host;
  return host.ctx ?? {
    doc, actions, t, tx, fmt,
    get lang() { return tx({ ar: 'ع', en: 'E' }).lang; },
    get dir() { return this.lang === 'ar' ? 'rtl' : 'ltr'; }
  };
}

/** @param {HTMLElement} el @param {object} ctx @param {object} [world] */
function environment(el, ctx, world) {
  return {
    width: world?.width ?? Math.max(1, el.clientWidth),
    height: world?.height ?? Math.max(1, el.clientHeight),
    lang: ctx.lang, dark: getComputedStyle(el).colorScheme === 'dark'
  };
}

/** @param {object} host @param {object} error */
function errorCard(host, error) {
  const message = String(error?.message ?? error);
  const key = /time budget/.test(message) ? 'error.budget' :
    /Worker.*(start|support)|Missing Worker|create the author-code Worker/.test(message) ? 'error.worker' :
    message === 'Model diverged.' ? 'sim.diverged' : null;
  return viewError(host.viewDef.id, key ? host.t(key) : message, host.t);
}

/** @param {object} host @param {HTMLElement} root @param {Function} update */
function observeStage(host, root, update) {
  const observer = new ResizeObserver(update);
  observer.observe(root);
  const media = matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', update);
  return () => {
    media.removeEventListener('change', update);
    observer.disconnect();
    host.motion.cancel(host);
  };
}

return { componentContext, environment, errorCard, observeStage };
})();

// engine/src/shared/inputs.js
const __vx_14 = (function () {
const { MIN_ITEMS, MAX_ITEMS, DEFAULT_ITEMS, MIN_INPUT_LENGTH, MAX_INPUT_LENGTH, DEFAULT_TEXT_LENGTH, DEFAULT_ITEM_LENGTH, MIN_OPTIONS, MAX_OPTIONS, MIN_STEP_EXCLUSIVE } = __vx_2;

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

// engine/src/shared/protocol.js
const __vx_15 = (function () {
const caps = __vx_2;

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

// engine/src/tracers/frames.js
const __vx_16 = (function () {
const { MAX_EXPR, MAX_FRAMES, MAX_LABEL, MAX_STRUCTURES, MAX_TEXT, MAX_WATCH } = __vx_2;
const { isId } = __vx_3;
const { coerceInput, defaultsOf, overlay } = __vx_14;
const { checkFrames, plain } = __vx_15;
const { caption } = __vx_10;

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

// engine/src/tracers/linear-search.js
const __vx_17 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx_16;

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

// engine/src/tracers/binary-search.js
const __vx_18 = (function () {
const { cells, defineTracer, numberInput, numbers } = __vx_16;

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
const __vx_19 = (function () {
const { cells, defineTracer, indices, numbers } = __vx_16;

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

// engine/src/tracers/insertion-sort.js
const __vx_20 = (function () {
const { cells, defineTracer, indices, numbers } = __vx_16;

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
const __vx_21 = (function () {
const { cells, defineTracer, indices, numbers } = __vx_16;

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
const __vx_22 = (function () {
const { cells, defineTracer, indices, numbers, select } = __vx_16;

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

// engine/src/tracers/bfs.js
const __vx_23 = (function () {
const { isId } = __vx_3;
const { plain } = __vx_15;
const { cells, defineTracer, select } = __vx_16;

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

// engine/src/tracers/dfs.js
const __vx_24 = (function () {
const { graphTracer } = __vx_23;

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

// engine/src/tracers/tree-traversal.js
const __vx_25 = (function () {
const { isId } = __vx_3;
const { plain } = __vx_15;
const { cells, defineTracer, select } = __vx_16;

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
const __vx_26 = (function () {
const { defineTracer } = __vx_16;
const { caption } = __vx_10;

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

// engine/src/tracers/fibonacci.js
const __vx_27 = (function () {
const { cells, defineTracer, numberInput, select } = __vx_16;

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

// engine/src/tracers/index.js
const __vx_28 = (function () {
const { tracer: linearSearch } = __vx_17;
const { tracer: binarySearch } = __vx_18;
const { tracer: bubbleSort } = __vx_19;
const { tracer: insertionSort } = __vx_20;
const { tracer: mergeSort } = __vx_21;
const { tracer: quickSort } = __vx_22;
const { tracer: bfs } = __vx_23;
const { tracer: dfs } = __vx_24;
const { tracer: treeTraversal } = __vx_25;
const { tracer: stackQueue } = __vx_26;
const { tracer: fibonacci } = __vx_27;

const TRACERS = Object.create(null);
for (const tracer of [
  linearSearch, binarySearch, bubbleSort, insertionSort, mergeSort, quickSort,
  bfs, dfs, treeTraversal, stackQueue, fibonacci
]) TRACERS[tracer.id] = tracer;

return { TRACERS };
})();

// engine/src/shared/shapes.js
const __vx_29 = (function () {
const C = __vx_2;
const { ID_RE } = __vx_3;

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
  RenderedDiff: object({ mode: enumeration('working unstaged staged range commit'), base: 'String', head: 'String',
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

// engine/src/views/algorithm/model.js
const __vx_30 = (function () {
const { TRACERS } = __vx_28;
const { createFrameValidator } = __vx_16;
const { checkFrames } = __vx_15;
const { defaultsOf, overlay } = __vx_14;
const { evalExpr, parseExpr } = __vx_6;
const { own, list } = __vx_29;
const { parseRef } = __vx_4;

const persistent = ['values', 'items', 'nodes', 'rows', 'entries', 'frames', 'edges', 'ptr', 'range',
  'sorted', 'head', 'root', 'labels', 'rowLabels', 'colLabels'];

/** @param {object} view */
function controls(view) {
  const tracer = own(TRACERS, view.algo);
  const inputs = new Map((tracer?.inputsFor(view.values) ?? []).map(i => [i.id, i]));
  for (const item of view.inputs ?? []) inputs.set(item.id, { ...inputs.get(item.id), ...item });
  return [...inputs.values()];
}

/** The current Worker sends frames without the registration metadata.
 * Infer only from data fields and then run the ordinary stateful validator.
 * @param {object[]} frames */
function frameStructures(frames) {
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
function lastLine(view, doc) {
  const code = view.code;
  const src = parseRef(code?.ref ?? code)?.src;
  const text = src ? own(doc?.sources, src)?.code : code?.code;
  return typeof text === 'string' ? text.replace(/\n$/, '').split('\n').length :
    own(doc?.rendered?.sources, src)?.totalLines ?? Infinity;
}

/** @param {object} view @param {object} [inputs] @param {object} [reply] @param {object} [doc] */
function algorithmModel(view, inputs, reply, doc) {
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
function cellId(ordinal, i) { return 'c' + ordinal + '.' + i; }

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
function frameAt(model, index) {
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

return { controls, frameStructures, lastLine, algorithmModel, cellId, frameAt };
})();

// engine/src/views/algorithm/layout.js
const __vx_31 = (function () {
/** Grid slots for linked structures. Visit a node at most once even with
 * shared children or cycles. Reserve two tracks per leaf in a tree.
 * @param {object} structure */
function slots({ type, state, items, edges }) {
  const places = new Map();
  if (type === 'graph') {
    // No highlights, distances or weights enter the layout.
    const radius = Math.ceil(items.length / 3);
    items.forEach(({ key }, i) => {
      const angle = i * Math.PI * 2 / items.length;
      const x = Math.round(radius * Math.sin(angle));
      const y = Math.round(radius * Math.cos(angle));
      places.set(key, { x: 2 * (radius + x), y: radius - y });
    });
    return places;
  }
  const children = new Map(items.map(item => [item.key, []]));
  for (const { from, to } of edges) if (children.has(to)) children.get(from).push(to);
  let x = 0;
  for (const root of [state.root ?? state.head, ...children.keys()]) {
    if (!children.has(root) || places.has(root)) continue;
    const stack = [{ key: root, y: 0 }];
    while (stack.length) {
      const { key, y, finish } = stack.pop();
      if (finish) {
        const kids = children.get(key).map(id => places.get(id)).filter(p => p.y === y + 1);
        const center = kids.length && (kids[0].x + kids.at(-1).x) / 2;
        places.get(key).x = kids.length ? Math.round(center) : x;
        if (!kids.length) x += 2;
        continue;
      }
      if (places.has(key)) continue;
      places.set(key, { x, y });
      if (type === 'list') x += 2;
      else stack.push({ key, y, finish: true });
      for (const id of children.get(key).slice().reverse()) stack.push({ key: id, y: type === 'tree' ? y + 1 : 0 });
    }
  }
  return places;
}

return { slots };
})();

// engine/src/views/algorithm/structures.js
const __vx_32 = (function () {
const { h, svg } = __vx_0;
const { plainText, dataText, renderLabel } = __vx_7;
const { slots } = __vx_31;

const glyph = { compare: '⇄', swap: '⤨', write: '✎', read: '◉', visited: '✓', sorted: '✓',
  pivot: '◆', min: '⌄', error: '×' };

/** @param {unknown} value */
function display(value) {
  return typeof value === 'string' ? value : JSON.stringify(value) ?? '–';
}

function cell(item, i, structure, ctx, scale, activate) {
  const { type, items } = structure;
  const { mark, key, distance, call } = item;
  const names = [...item.pointers];
  if (type === 'stack' && i === items.length - 1) names.push(ctx.t('algorithm.top'));
  if (type === 'queue' && i === 0) names.push(ctx.t('algorithm.front'));
  if (type === 'queue' && i === items.length - 1) names.push(ctx.t('algorithm.back'));
  const label = mark ? ctx.t('algorithm.' + mark) : '';
  let value = display(item.value);
  if (call) value += '(' + Object.entries(call.vars ?? {}).map(([k, v]) => k + '=' + display(v)).join(', ') +
    ')' + (call.ret !== undefined ? ' → ' + display(call.ret) : '');
  if (distance !== undefined) value += ' · ' + distance;
  const name = [structure.id, key, ...names, value, label].map(s => plainText(s, true)).join(' ');
  const data = { vxCell: item.id, vxKey: key, vxState: mark ?? '', vxActive: !!mark && mark !== 'dim' };
  const face = h('span', { class: 'vx-algo-face' },
    glyph[mark] && h('span', { 'aria-hidden': true }, glyph[mark], ' '), dataText(value, ctx));
  const button = h('button', {
    type: 'button', class: 'vx-algo-cell', dataset: data, 'aria-label': name, title: name, dir: 'ltr',
    onclick: event => activate(event, item.id, name)
  });
  if (names.length) button.append(h('span', { class: 'vx-algo-pointer' }, dataText(names.join(' · '), ctx), ' ▾'));
  if (type === 'bars') {
    button.append(h('span', { class: 'vx-algo-bar', style: {
      '--bar': Math.abs(item.value) / scale * 50 + '%', '--start': item.value < 0 ? '50%' : 'calc(50% - var(--bar))'
    } }));
  }
  if (type === 'map') button.append(dataText(key, ctx), ' → ');
  button.append(face);
  if (['array', 'bars'].includes(type)) button.append(h('span', { class: 'vx-algo-index' }, key));
  return button;
}

function connections(grid, edges, byKey) {
  const layer = svg('svg', { class: 'vx-algo-links', 'aria-hidden': true });
  const box = grid.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const points = new Map();
  for (const [key, button] of byKey) {
    const rect = button.querySelector('.vx-algo-face').getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    points.set(key, { x: rect.x - box.x + rect.width / 2, y: rect.y - box.y + rect.height / 2,
      w: rect.width / 2, h: rect.height / 2 });
  }
  for (const { from, to, w, directed, mark } of edges) {
    const a = points.get(from), b = points.get(to);
    if (!a || !b) continue;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const radius = Math.min(b.w / Math.abs(dx), b.h / Math.abs(dy));
    const x = b.x - dx * radius, y = b.y - dy * radius;
    const path = svg('path', { dataset: { vxEdge: from + '>' + to, vxActive: !!mark, vxState: mark ?? '' } });
    let d = 'M' + a.x + ',' + a.y + 'L' + x + ',' + y;
    if (a === b) d = 'M' + x + ',' + y + 'q-32,-40 16,-40t12,32';
    else if (directed) d += 'm' + (-9 * dx - 5 * dy) + ',' + (-9 * dy + 5 * dx) +
      'L' + x + ',' + y + 'l' + (-9 * dx + 5 * dy) + ',' + (-9 * dy - 5 * dx);
    path.setAttribute('d', d);
    layer.append(path);
    if (w !== undefined) {
      const label = svg('text', null, w);
      label.setAttribute('x', (a.x + b.x) / 2);
      label.setAttribute('y', (a.y + b.y) / 2 - 4);
      layer.append(label);
    }
  }
  grid.querySelector('svg')?.remove();
  grid.prepend(layer);
}

/** @param {object} structure @param {object} ctx @param {Map} cells @param {Function[]} draws
 * @param {Function} activate */
function structureBlock(structure, ctx, cells, draws, activate) {
  const { type, state, items, edges, label, id } = structure;
  const grid = h('div', { class: 'vx-algo-grid', dir: 'ltr', dataset: { vxStructure: type } });
  const section = h('section', { class: 'vx-algo-structure' },
    h('h3', null, label ? renderLabel(label, ctx) : dataText(id, ctx)), grid);
  if (!items.length) grid.append('∅');
  const linked = ['list', 'tree', 'graph'].includes(type);
  const positions = linked && slots(structure);
  const byKey = new Map();
  const scale = type === 'bars' ? items.reduce((max, n) => Math.max(max, Math.abs(n.value)), 1) : 1;
  const axis = (r, c, text) => grid.append(h('span', { style: { gridRow: r, gridColumn: c } },
    dataText(String(text), ctx)));
  items.forEach((item, i) => {
    const button = cell(item, i, structure, ctx, scale, activate);
    cells.set(item.id, { item, button, structure: label ?? id });
    byKey.set(item.key, button);
    if (linked) {
      const { x, y } = positions.get(item.key);
      button.style.gridArea = (y + 1) + ' / ' + (x + 1) + ' / span 1 / span 2';
    }
    if (type === 'matrix') {
      const { r, c } = item;
      if (!r) axis(1, c + 2, state.colLabels?.[c] ?? c);
      if (!c) axis(r + 2, 1, state.rowLabels?.[r] ?? r);
      button.style.gridArea = (r + 2) + ' / ' + (c + 2);
    }
    grid.append(button);
  });
  if (linked) draws.push(() => connections(grid, edges, byKey));
  return section;
}

return { display, structureBlock };
})();

// engine/src/views/algorithm/view.js
const __vx_33 = (function () {
const { h } = __vx_0;
const { rovingTabindex } = __vx_1;
const { dataText, plainText } = __vx_7;
const { renderCode } = __vx_9;
const { strings } = __vx_10;
const { componentContext, errorCard } = __vx_13;
const { algorithmModel, controls, frameAt } = __vx_30;
const { structureBlock, display } = __vx_32;

function frameDetails(el, host, model, current) {
  const { t, viewDef: def } = host;
  const ctx = componentContext(host);
  const literal = value => dataText(display(value), ctx);
  const section = (key, items) => {
    if (items.length) el.append(h('section', null, h('h3', null, t('algorithm.' + key)),
      h('div', { class: 'vx-algo-values' }, ...items)));
  };
  el.replaceChildren();
  section('variables', current.variables.map(({ key, value, changed, before }) =>
    h('span', { dir: 'ltr', dataset: { vxVariable: key, vxChanged: changed } }, literal(key), ' = ',
      changed && h('s', null, literal(before), ' '), literal(value))));
  section('counters', Object.entries(current.counters).map(([key, value]) =>
    h('span', { dataset: { vxCounter: key } }, literal(strings[ctx.lang]['counter.' + key] ?? key), ' ', literal(value))));
  section('calc', current.calc.map(c => h('span', { dir: 'ltr' },
    c.label && h('strong', null, literal(host.tx(c.label).s), h('br')),
    c.expr && literal(c.expr), c.expr && h('br'), literal(c.show), h('br'),
    c.failed ? t('template.failed') : literal(c.value), c.unit && ' ', c.unit && literal(c.unit))));
  const block = def.code ?? (model.pseudocode && { code: model.pseudocode, lang: 'pseudo' });
  if (!block) return;
  const code = renderCode({ ...block, highlight: current.lines }, ctx, { reference: !!def.algo });
  el.append(code);
  const active = new Set(current.lines);
  for (const row of code.querySelectorAll('[data-vx-line]')) row.dataset.vxActive = active.has(Number(row.dataset.vxLine));
  const line = code.querySelector('[data-vx-active="true"]');
  const body = code.querySelector('.vx-scroll');
  if (line && body?.clientHeight) body.scrollTop = line.offsetTop - body.clientHeight / 2;
}

function swap(host, cells) {
  const pair = [...cells.values()].filter(({ item }) => item.mark === 'swap');
  if (pair.length !== 2) return;
  const [a, b] = pair.map(x => x.button);
  const dx = b.offsetLeft - a.offsetLeft;
  host.motion.tween({ scope: host, ms: 400, update(t) {
    a.style.transform = t === 1 ? '' : 'translateX(' + dx * (1 - t) + 'px)';
    b.style.transform = t === 1 ? '' : 'translateX(' + -dx * (1 - t) + 'px)';
  } });
}

function create(host) {
  const { viewDef: def, t, sandbox } = host;
  const ctx = componentContext(host);
  const figure = host.mode === 'figure';
  const cursor = figure ? { key: def.id, pos: 0 } : host.cursor(def.id);
  const local = !!def.tracer;
  const list = controls(def);
  const cells = new Map();
  let root, body, panel, status, frame, model, session, rove;
  let draws = [], order = [], generation = 0;

  function activate(event, id) {
    host.actions.select({ type: 'cell', id }, 'reader');
  }

  function draw() {
    if (!model?.frames.length) return;
    const index = cursor.pos;
    const animate = frame && frame.index + 1 === index;
    frame = frameAt(model, index);
    const active = body.ownerDocument.activeElement?.dataset.vxCell;
    rove?.();
    host.motion.cancel(host);
    cells.clear();
    draws = [];
    body.replaceChildren(...frame.structures.map(s => structureBlock(s, ctx, cells, draws, activate)));
    if (!frame.structures.length) body.append(dataText(host.tx(frame.text ?? def.title).s, ctx));
    frameDetails(panel, host, model, frame);
    const positions = [...cells.values()].map(({ button }) => ({ button, rect: button.getBoundingClientRect() }));
    positions.sort((a, b) => a.rect.bottom - b.rect.bottom || a.rect.x - b.rect.x);
    const buttons = positions.map(p => p.button);
    order = buttons.map(b => b.dataset.vxCell);
    rove = rovingTabindex(buttons, buttons.findIndex(b => b.dataset.vxCell === active));
    if (active) cells.get(active)?.button.focus({ preventScroll: true });
    for (const render of draws) render();
    if (animate && frame.event === 'swap') swap(host, cells);
  }

  async function trace() {
    const run = ++generation;
    const inputs = cursor.inputs;
    let reply;
    try {
      if (local) {
        root.dataset.vxBusy = 'true';
        root.setAttribute('aria-busy', 'true');
        status.replaceChildren(t('algorithm.busy'));
        reply = await sandbox.trace(def.tracer.file, cursor.inputs ?? def.values ?? {});
        if (generation !== run) return sandbox.close(reply);
      }
      const result = algorithmModel(def, cursor.inputs, reply, host.doc);
      if (result.error) throw result.error;
      if (session) sandbox.close(session);
      session = reply;
      model = result;
      frame = null;
      status.replaceChildren();
      if (local && !figure) host.actions.traceReady({ key: cursor.key, inputs, items: reply.frames });
      if (!frame) draw();
    } catch (error) {
      if (generation !== run) return;
      if (reply && reply !== session) sandbox.close(reply);
      // On invalid built-in inputs the shell cursor also has zero beats.
      if (!local) {
        model = frame = null;
        rove?.();
        cells.clear();
        order = [];
        draws = [];
        body.replaceChildren();
        panel.replaceChildren();
      }
      status.replaceChildren(errorCard(host, error));
    } finally {
      if (generation === run) {
        root.dataset.vxBusy = 'false';
        root.setAttribute('aria-busy', 'false');
      }
    }
  }

  function mount(el) {
    body = h('div', { class: 'vx-algo-body' });
    panel = h('aside', { class: 'vx-algo-panel' });
    status = h('div', { role: 'status' });
    root = h('section', { class: 'vx-code-stage vx-scroll-stage vx-algorithm' },
      status, h('div', { class: 'vx-algo-main' }, body, panel));
    el.replaceChildren(root);
    trace();
  }

  return {
    mount,
    update(changed) {
      if (!figure && changed.has('inputs')) trace();
      else if (changed.has('pos') || changed.has('lang')) draw();
      else if (changed.has('size') || changed.has('local')) for (const render of draws) render();
    },
    inputs: () => ({ list, apply: 'manual' }),
    panels: () => [{ id: 'trace', tab: 'step', title: t('algorithm.trace'), order: 10,
      render(el) { if (frame) frameDetails(el, host, model, frame); } }],
    reveal(id) {
      const el = cells.get(id)?.button;
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return el?.getBoundingClientRect() ?? null;
    },
    describe({ id }) {
      const entry = cells.get(id);
      if (!entry) return;
      const { item, structure } = entry;
      return { title: structure, kindLabel: item.mark && t('algorithm.' + item.mark),
        sections: [], data: [{ title: plainText(item.key, true), value: item.value }] };
    },
    focusOrder: () => order.slice(),
    focus(ids) {
      for (const [id, { button }] of cells) button.classList.toggle('vx-spotlight', ids.includes(id));
    },
    selfCheck() {
      const findings = host.checkDom(root);
      for (const row of body.children) {
        const boxes = [...row.querySelectorAll('[data-vx-cell]')].map(el => [el.dataset.vxCell, el.getBoundingClientRect()]);
        boxes.sort((a, b) => a[1].x - b[1].x);
        for (let i = 0; i < boxes.length; i++) {
          const [id, a] = boxes[i];
          for (let j = i + 1; j < boxes.length && boxes[j][1].x < a.right - 2; j++) {
            const [other, b] = boxes[j];
            if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) {
              findings.push({ type: 'overlap', ids: [id, other], view: def.id, note: row.textContent.slice(0, 40) });
              return findings;
            }
          }
        }
      }
      return findings;
    },
    unmount() {
      generation++;
      rove?.();
      host.motion.cancel(host);
      if (session) sandbox.close(session);
    }
  };
}

const view = { type: 'algorithm', create };

return { view };
})();

// engine/src/shared/evidence.js
const __vx_34 = (function () {
const { parseRef } = __vx_4;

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

/** Resolve a claim independently of which badges happen to be visible.
 * @param {object} item @param {object} doc @param {string|null} basis
 * @returns {string|null}
 */
function effectiveStatus(item, doc, basis) {
  const status = own(item, 'status');
  if (status != null) return status;
  if (basis !== 'code-derived') return defaultStatus(basis, false);
  const refs = own(item, 'refs');
  const sources = own(own(doc, 'rendered'), 'sources');
  const disk = (Array.isArray(refs) ? refs : [refs]).some(ref => {
    const src = typeof ref === 'string' ? parseRef(ref)?.src : own(ref, 'src');
    return typeof src === 'string' && own(own(sources, src), 'origin') === 'disk';
  });
  return defaultStatus(basis, disk);
}

// Counts describe authored items once. Story steps and sequence lanes can
// additionally inherit a different status in each bound view.
function documentStatuses(doc) {
  const statuses = new Set(Object.keys(evidenceCounts(doc)));
  for (const view of list(doc, 'views')) {
    const basis = effectiveBasis(doc, { view });
    const type = own(view, 'type');
    if (basis && (type === 'algorithm' || type === 'timeline' && list(view, 'events').length)) {
      statuses.add(defaultStatus(basis, false));
    }
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      const id = own(side, 'flow');
      const flow = id && own(own(doc, 'flows'), id);
      for (const scenario of list(flow, 'scenarios')) {
        const current = effectiveBasis(doc, { view, flow, scenario });
        if (!current) continue;
        const lanes = new Set(list(view, 'participants').map(p => typeof p === 'string' ? p : own(p, 'id')));
        for (const step of list(scenario, 'steps')) {
          if (own(step, 'use') !== undefined) continue;
          if (type === 'sequence' && !own(view, 'participants')) {
            for (const key of ['from', 'to', 'at']) if (own(step, key)) lanes.add(own(step, key));
          }
          statuses.add(effectiveStatus(step, doc, current));
          for (const block of list(step, 'blocks')) {
            if (own(block, 't') !== 'cards') continue;
            for (const card of list(block, 'items')) statuses.add(effectiveStatus(card, doc, current));
          }
        }
        for (const lane of lanes) statuses.add(effectiveStatus(own(own(doc, 'entities'), lane), doc, current));
      }
    }
  }
  return [...statuses];
}

/** A declared basis takes precedence over any consensus among its items.
 * Only a label actually displayed by the parent can stand in for this one.
 * @param {{doc?:object,basis?:string|null,status?:string|null,statuses?:(string|null)[],enclosing?:string|null}} options
 * @returns {string|null} The label to render here, or null for no badge.
 */
function evidenceLabel({ doc, basis, status, statuses, enclosing }) {
  let value = doc ? effectiveBasis(doc) : basis ?? status;
  if (!value) {
    const items = doc ? documentStatuses(doc) : statuses;
    if (!items?.length || !items.every(s => s === items[0])) return null;
    value = items[0];
  }
  return value && value !== enclosing ? value : null;
}

/** Count status-bearing elements once where written, excluding arbitrary payloads.
 * @param {object} doc @returns {Record<string,number>}
 */
function evidenceCounts(doc) {
  const counts = Object.create(null);
  const entities = own(doc, 'entities');
  const basis = effectiveBasis(doc);

  function count(item, inherited) {
    if (!item || typeof item !== 'object') return;
    const status = effectiveStatus(item, doc, inherited);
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
    if (own(view, 'type') === 'chart') count(own(view, 'source'), current);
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

return { effectiveBasis, defaultStatus, effectiveStatus, evidenceLabel, evidenceCounts };
})();

// engine/src/views/custom/inputs.js
const __vx_35 = (function () {
const { object, list, record, own } = __vx_29;
const { coerceInput, defaultsOf, overlay } = __vx_14;
const { parseExpr, namesOf, evalExpr } = __vx_6;
const { MAX_PATH } = __vx_2;

const codeFile = object({ file: 'Path' }, 'file');

/** Disk checks and the code scan remain the renderer's responsibility.
 * @param {object} entry @param {string} field @param {object} ctx */
function checkFile(entry, field, ctx) {
  const file = entry?.file;
  if (typeof file === 'string' && (file.length > MAX_PATH || !file.endsWith('.js') ||
      /[\\:\x00-\x1f]/.test(file) || file.split('/').some(s => !s || s === '.' || s === '..'))) {
    ctx.report('E100', field + '.file', file);
  }
}

/** @param {object[]} items @param {string} path @param {object} ctx */
function uniqueIds(items, path, ctx) {
  const ids = new Set();
  list(items).forEach((item, i) => {
    if (typeof item?.id !== 'string') return;
    if (ids.has(item.id)) ctx.report('E010', path + '[' + i + '].id', item.id);
    ids.add(item.id);
  });
  return ids;
}

/** @param {string} source @param {Set<string>} names @param {string} path @param {object} ctx */
function expression(source, names, path, ctx) {
  const { ast, error } = parseExpr(source);
  if (error) ctx.report(error.code, path, error.message);
  else for (const id of namesOf(ast)) if (!names.has(id)) ctx.report('E044', path, id);
  return ast;
}

/** Check defaults and each complete overlay, including predicates across inputs.
 * @param {object[]} items @param {string} field @param {object} ctx */
function checkInputs(items, field, ctx) {
  const ids = uniqueIds(items, field, ctx);
  const defaults = defaultsOf(items);
  const rules = new Map();
  for (const [i, item] of list(items).entries()) {
    if (typeof item?.validate === 'string') {
      rules.set(item.id, expression(item.validate, ids, field + '[' + i + '].validate', ctx));
    }
  }
  function check(values, path, code = 'E046') {
    const scope = overlay(defaults, values);
    for (const key of Object.keys(values ?? {})) if (!ids.has(key)) ctx.report(code, path + '.' + key, key);
    for (const [i, input] of list(items).entries()) {
      if (!record(input)) continue;
      const value = own(scope, input.id);
      const where = path ? path + '.' + input.id : field + '[' + i + '].value';
      const ast = rules.get(input.id);
      const result = ast && evalExpr(ast, scope);
      if (result?.error) ctx.report('E044', field + '[' + i + '].validate', result.error.message);
      if (!coerceInput(input, value).ok || (input.type === 'list' && !Array.isArray(value)) ||
          (['range', 'number'].includes(input.type) && !Number.isFinite(value)) ||
          (result && !result.value)) ctx.report(code, where, input.id);
    }
  }
  check();
  return check;
}

return { codeFile, checkFile, uniqueIds, expression, checkInputs };
})();

// engine/src/views/algorithm/schema.js
const __vx_36 = (function () {
const { SHAPES, array, object, enumeration, list, own, record } = __vx_29;
const { MAX_STRUCTURES, MAX_FRAMES, MAX_INLINE_LINES, MAX_INLINE_CHARS, MAX_WATCH, MAX_ITEMS, DEFAULT_ITEMS, FIRST_LINE } = __vx_2;
const { effectiveBasis } = __vx_34;
const { parseRef } = __vx_4;
const { defaultsOf, overlay } = __vx_14;
const { checkFrames } = __vx_15;
const { createFrameValidator } = __vx_16;
const { TRACERS } = __vx_28;
const { codeFile, checkFile, checkInputs, uniqueIds, expression } = __vx_35;
const { lastLine, cellId } = __vx_30;

const base = SHAPES.ViewBase;
const line = { kind: 'number', integer: true, min: FIRST_LINE };
const lines = { kind: 'union', items: [line, array(line)] };
const structure = object({
  id: 'Id', label: 'Label', type: enumeration('array bars matrix list tree graph stack queue map callstack')
}, 'id type');
const frame = object({
  line: lines, text: 'Text', event: enumeration('compare swap write read visit push pop call return found not-found done info'),
  vars: { kind: 'dict', items: 'Json', max: MAX_WATCH }, s: { kind: 'dict', keys: 'Id', items: 'Json' },
  counters: { kind: 'dict', items: 'Number' }, calc: array('Calc')
});
const snippet = object({ code: { kind: 'string', max: MAX_INLINE_CHARS, code: 'E006' }, lang: 'Lang', ref: 'Ref' });

function validate(view, ctx) {
  const tracer = own(TRACERS, view.algo);
  const basis = effectiveBasis(ctx.doc, { view });
  const supplied = key => view[key] !== undefined;
  if (['algo', 'tracer', 'frames'].filter(supplied).length !== 1 || supplied('structures') !== supplied('frames') ||
      (supplied('frames') && (supplied('inputs') || supplied('values') || !list(view.structures).length ||
        !list(view.frames).length)) || (basis === 'code-derived' && (tracer || !parseRef(view.code?.ref)))) {
    ctx.report('E070', '', view.type);
  }
  if (view.tracer) checkFile(view.tracer, 'tracer', ctx);
  if (view.frames && ['runtime', 'recorded'].includes(basis) && !view.origin) ctx.report('E059', 'origin');
  const code = view.code;
  if (record(code) && (Object.hasOwn(code, 'code') === Object.hasOwn(code, 'ref'))) ctx.report('E070', 'code');
  const last = lastLine(view, ctx.doc);
  if (code?.code && last > MAX_INLINE_LINES) ctx.report('E006', 'code.code', last);
  if ((view.lineMap !== undefined && !tracer) || (tracer && code && !view.lineMap)) ctx.report('E072', 'lineMap');
  if (record(view.lineMap)) for (const [key, value] of Object.entries(view.lineMap)) {
    const numbers = Array.isArray(value) ? value : [value];
    if (!tracer?.anchors.includes(key) || !numbers.length || numbers.some(n => !Number.isInteger(n) || n < 1 || n > last)) {
      ctx.report('E072', 'lineMap.' + key, key);
    }
  }
  uniqueIds(view.structures, 'structures', ctx);
  if (Array.isArray(view.frames) && view.frames.length <= MAX_FRAMES) {
    let index = 0;
    const valid = createFrameValidator(view.structures, last);
    const result = checkFrames(view.frames, { checkFrame(item) {
      if (!valid(item)) return false;
      for (const [i, calc] of list(item.calc).entries()) {
        if (calc.expr) expression(calc.expr, new Set(Object.keys(item.vars ?? {})),
          'frames[' + index + '].calc[' + i + '].expr', ctx);
      }
      index++;
      return true;
    } });
    if (!result.ok) ctx.report('E071', 'frames[' + index + ']', result.error);
  }
  const check = checkInputs(view.inputs, 'inputs', ctx);
  if (!tracer) {
    if (view.tracer && view.values) check(view.values, 'values', 'E070');
    return;
  }
  const overrides = defaultsOf(view.inputs);
  const run = tracer.trace(overlay(overrides, view.values));
  if (!run.ok) {
    ctx.report(run.finding.code, run.finding.path, view.algo, run.finding.hint);
    return;
  }
  for (const [i, input] of list(view.inputs).entries()) {
    if (!input || input.type !== own(tracer.kinds, input.id) || ['graph', 'tree'].includes(input.type)) {
      ctx.report('E070', 'inputs[' + i + ']', input?.id);
    }
  }
  const values = Object.create(null);
  for (const id of Object.keys(overrides)) if (own(view.values, id) !== undefined) values[id] = view.values[id];
  check(values, 'values', 'E070');
}

function addressables(view) {
  const tracer = own(TRACERS, view.algo);
  const structures = tracer?.structures ?? list(view.structures);
  const elements = [];
  // A Worker trace is absent from the static document. Reserve positional
  // addresses up to the input list limit without reading any author code.
  if (view.tracer) {
    for (let i = 0; i < MAX_STRUCTURES; i++) for (let j = 0; j < MAX_ITEMS; j++) {
      elements.push({ type: 'cell', id: cellId(i, j), label: view.title });
    }
    return elements;
  }
  for (const [i, s] of structures.entries()) {
    if (!s?.id) continue;
    // Built-in controls can change the length without changing the document.
    let size = tracer ? Math.max(DEFAULT_ITEMS, ...tracer.inputs.map(input => input.maxItems ?? 0)) : 0;
    for (const f of list(view.frames)) {
      const state = own(f?.s, s.id);
      if (!record(state)) continue;
      const n = list(state.rows).reduce((k, row) => k + list(row).length, 0);
      size = Math.max(size, n, list(state.values ?? state.nodes ?? state.items ?? state.entries ?? state.frames).length);
    }
    for (let j = 0; j < size; j++) elements.push({ type: 'cell', id: cellId(i, j), label: s.label ?? s.id });
  }
  return elements;
}

const schema = {
  type: 'algorithm', figure: true, modes: ['algorithm'],
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'algorithm' }, algo: enumeration(Object.keys(TRACERS).join(' ')),
    tracer: codeFile, frames: array(frame, MAX_FRAMES), origin: 'Origin', structures: array(structure, MAX_STRUCTURES),
    inputs: SHAPES.Flow.fields.inputs, values: { kind: 'dict', keys: 'Id', items: 'Json' },
    code: { kind: 'union', items: [snippet, 'Ref'] }, lineMap: { kind: 'dict', items: lines }
  }, 'id type title', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    for (const f of list(view.frames)) if (record(f) && f.event === undefined) f.event = 'info';
    if (['bfs', 'dfs'].includes(view.algo) && view.values?.start === undefined &&
        typeof view.values?.graph?.nodes?.[0] === 'string') view.values.start = view.values.graph.nodes[0];
    // Keep a named Ref in the normalized code block for source collection.
    const ref = parseRef(view.code);
    if (ref) view.code = { ref: view.code };
    if (record(view.code) && view.code.code !== undefined && view.code.lang === undefined) view.code.lang = 'text';
    if (view.algo && own(TRACERS, view.algo) && Array.isArray(view.inputs)) {
      const tracer = TRACERS[view.algo];
      for (const input of view.inputs) {
        if (!record(input)) continue;
        const base = tracer.inputs.find(i => i.id === input.id);
        if (base) for (const [key, value] of Object.entries(base)) {
          if (!Object.hasOwn(input, key)) input[key] = structuredClone(value);
        }
      }
    }
  },
  validate, addressables,
  refs() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};

return { schema };
})();

// engine/src/views/algorithm/strings.js
const __vx_37 = (function () {
const strings = {
  ar: {
    trace: 'تتبّع الخوارزمية', variables: 'المتغيّرات', counters: 'العدّادات', calc: 'الحسابات',
    top: 'القمة', front: 'الأول', back: 'الأخير', position: 'الموضع', busy: 'جارٍ التتبّع…',
    active: 'نشط', compare: 'مقارنة', swap: 'تبديل', write: 'كتابة', read: 'قراءة', visited: 'تمت الزيارة',
    frontier: 'بانتظار الزيارة', sorted: 'مرتّب', found: 'تم العثور عليه', pivot: 'المحور',
    min: 'الأصغر', dim: 'خارج النطاق', error: 'خطأ'
  },
  en: {
    trace: 'Algorithm trace', variables: 'Variables', counters: 'Counters', calc: 'Calculations',
    top: 'Top', front: 'Front', back: 'Back', position: 'Position', busy: 'Tracing…',
    active: 'Active', compare: 'Compare', swap: 'Swap', write: 'Write', read: 'Read', visited: 'Visited',
    frontier: 'Frontier', sorted: 'Sorted', found: 'Found', pivot: 'Pivot',
    min: 'Minimum', dim: 'Outside range', error: 'Error'
  }
};

return { strings };
})();

// engine/src/ui/diff-view.js
const __vx_38 = (function () {
const { h, icon } = __vx_0;
const { sentence, visibleText } = __vx_7;
const { colorLines } = __vx_9;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

function lineModel(line) {
  return {
    old: line.old ?? null, new: line.new ?? null, text: line.s,
    mark: line.t === '+' ? 'added' : line.t === '-' ? 'removed' : ''
  };
}

// Pair only within a single contiguous run of edits. Never shift a context line.
function paired(lines, rows) {
  let left = [], right = [];
  function flush() {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      rows.push({ left: left[i] ?? null, right: right[i] ?? null });
    }
    left = [];
    right = [];
  }
  for (const line of lines) {
    const item = lineModel(line);
    if (line.t === '-') left.push(item);
    else if (line.t === '+') right.push(item);
    else {
      flush();
      rows.push({ left: item, right: item });
    }
  }
  flush();
}

/** @param {object} file A FileDiff or RenderedFileDiff
 * @param {'unified'|'side-by-side'} [mode]
 * @returns {{path:string,oldPath?:string,status:string,lang?:string,flags:string[],stats:object,mode:string,rows:object[]}}
 */
function diffModel(file, mode = 'unified') {
  const flags = ['withheld', 'untracked', 'binary', 'truncated'].filter(flag => file[flag] === true);
  const rows = [];
  let added = 0, removed = 0;
  if (!file.withheld && !file.binary) {
    for (const hunk of file.hunks ?? []) {
      rows.push({ header: hunk.header });
      for (const line of hunk.lines) {
        if (line.t === '+') added++;
        if (line.t === '-') removed++;
        if (mode === 'unified') rows.push(lineModel(line));
      }
      if (mode === 'side-by-side') paired(hunk.lines, rows);
    }
  }
  return {
    path: file.path, oldPath: file.oldPath, status: file.status, lang: file.lang,
    stats: file.stats ?? { added, removed }, flags, mode, rows
  };
}

function gutter(number) {
  return h('bdi', { class: 'vx-gutter', dir: 'ltr' }, number);
}

function column(rows, side, model, ctx) {
  const cell = row => side ? row[side] : row;
  const lines = rows.map(cell).filter(Boolean);
  const colored = colorLines(lines.map(line => line.text), model.lang, model.path, ctx);
  let i = 0;
  return rows.map(row => {
    const line = cell(row);
    if (!line) return h('div', { class: 'vx-gap' });
    const el = h('div', { class: 'vx-code-line', dataset: { vxChange: line.mark } });
    if (side !== 'right') el.append(gutter(line.old));
    if (side !== 'left') el.append(gutter(line.new));
    el.append(h('span', { class: 'vx-sign' }, line.mark && icon(line.mark)),
      h('bdi', { dir: 'ltr' }, ...colored[i++]));
    return el;
  });
}

/** @param {ReturnType<typeof diffModel>} model @param {ComponentContext} ctx @returns {HTMLElement} */
function renderDiffModel(model, ctx) {
  const { path, oldPath, stats, status, flags, rows, mode } = model;
  const name = s => h('bdi', { dir: 'ltr' }, ...visibleText(s, ctx));
  const summary = h('header', { class: 'vx-toolbar' },
    icon(status === 'deleted' ? 'removed' : status === 'renamed' ? 'transformed' : status),
    oldPath && name(oldPath), oldPath && icon('arrow'), name(path),
    name('+' + stats.added), name('−' + stats.removed),
    ...flags.map(flag => h('span', { dataset: { vxStatus: flag } }, ctx.t('changes.' + flag))));
  const root = h('section', { class: 'vx-code', dir: ctx.dir, dataset: { vxDiff: mode } }, summary);
  if (!rows.length) return root;
  const split = mode === 'side-by-side';
  const body = h('pre', { dir: 'ltr' });
  for (let i = 0; i < rows.length;) {
    const row = rows[i++];
    body.append(h('bdi', { dir: 'ltr', class: 'vx-hunk' }, ...visibleText(row.header, ctx)));
    const start = i;
    while (i < rows.length && rows[i].header === undefined) i++;
    const slice = rows.slice(start, i);
    if (split) {
      const left = column(slice, 'left', model, ctx);
      const right = column(slice, 'right', model, ctx);
      const grid = h('div', { class: 'vx-diff-grid' });
      left.forEach((cell, index) => grid.append(cell, right[index]));
      body.append(grid);
    } else body.append(...column(slice, null, model, ctx));
  }
  root.append(h('div', { class: 'vx-scroll', dir: 'ltr' }, body));
  return root;
}

/** @param {{files:object[],scope?:{shown:number,changed:number}}} diff Resolved or authored files
 * @param {ComponentContext} ctx @param {'unified'|'side-by-side'} [mode] @returns {HTMLElement}
 */
function renderDiff(diff, ctx, mode = 'unified') {
  const root = h('div', { dir: ctx.dir, class: 'vx-files' });
  if (diff.scope) root.append(sentence('changes.scope', { m: diff.scope.shown, n: diff.scope.changed }, ctx));
  for (const file of diff.files) root.append(renderDiffModel(diffModel(file, mode), ctx));
  return root;
}

return { diffModel, renderDiffModel, renderDiff };
})();

// engine/src/ui/status.js
const __vx_39 = (function () {
const { h, icon } = __vx_0;
const { effectiveStatus, evidenceLabel } = __vx_34;
const { parseRef } = __vx_4;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const scenarios = new Set(['success', 'failure', 'partial', 'neutral']);

function badge(group, value, ctx) {
  if (!value) return null;
  return h('span', {
    class: 'vx-badge', dir: ctx.dir, dataset: { vxStatus: value }
  }, icon(value), h('bdi', { dir: ctx.dir }, ctx.t(group + '.' + value)));
}

function rendererChecked(status, ctx, refs) {
  const list = Array.isArray(refs) ? refs : refs ? [refs] : [];
  return status === 'verified' && list.length > 0 && list.every(ref => {
    const id = parseRef(ref)?.src;
    const records = ctx.doc.rendered?.sources;
    const source = id && records && Object.hasOwn(records, id) && records[id];
    return source?.origin === 'disk' && source.checked === true;
  });
}

/** @param {string} status @param {ComponentContext} ctx @param {unknown} [refs]
 * @returns {HTMLElement|null}
 */
function statusBadge(status, ctx, refs) {
  const el = badge('status', status, ctx);
  if (rendererChecked(status, ctx, refs)) el.append(badge('status', 'checked', ctx));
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

// A renderer check belongs to the referenced item, even when the enclosing
// label already says "verified".
function itemBadge(value, ctx, refs, basis = ctx.basis) {
  const status = effectiveStatus({ status: value, refs }, ctx.doc, basis);
  const label = evidenceLabel({ status, enclosing: ctx.evidence });
  if (label) return statusBadge(label, ctx, refs);
  return rendererChecked(status, ctx, refs) ? badge('status', 'checked', ctx) : null;
}

function localBasisBadge(basis, ctx) {
  return basisBadge(evidenceLabel({ basis, enclosing: ctx.evidence }), ctx);
}

// Collapsed edges and overlaid graph controls can stand for several claims.
// Show distinct statuses together in a mixed group. A check on the combined
// control requires checked references for every member.
function combinedEvidence(items, ctx, refs = item => item.refs) {
  const statuses = items.map(item => effectiveStatus(item, ctx.doc, ctx.basis));
  const status = evidenceLabel({ statuses });
  if (!status) {
    const badges = [...new Set(statuses)].map(value => statusBadge(value, ctx)).filter(Boolean);
    return { status, badges };
  }
  const checked = items.every(item => rendererChecked(status, ctx, refs(item)));
  return { status, badges: [itemBadge(status, ctx, checked ? refs(items[0]) : null)].filter(Boolean) };
}

return { rendererChecked, statusBadge, basisBadge, outcomeBadge, itemBadge, localBasisBadge, combinedEvidence };
})();

// engine/src/shared/jsondiff.js
const __vx_40 = (function () {
const { MAX_JSON_DEPTH } = __vx_2;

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

// engine/src/shared/jsonpath.js
const __vx_41 = (function () {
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

// engine/src/ui/json-view.js
const __vx_42 = (function () {
const { h, icon } = __vx_0;
const { dataText, plainText, renderLabel, renderRich, sentence } = __vx_7;
const { diffJson } = __vx_40;
const { getPath } = __vx_41;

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
 * @param {ComponentContext} ctx @param {{original?:boolean,untrusted?:boolean}} [side] @returns {HTMLElement}
 */
function renderJson(block, ctx, { original = false, untrusted = false } = {}) {
  const { value, format = 'json', before, marks } = block;
  const root = h('section', { class: 'vx-json', dir: 'ltr', dataset: { vxFormat: format } });
  const toolbar = h('div', { class: 'vx-toolbar', dir: ctx.dir });
  if (block.title) toolbar.append(h('h3', null,
    untrusted ? dataText(ctx.tx(block.title).s, ctx) : renderLabel(block.title, ctx)));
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

// engine/src/ui/blocks.js
const __vx_43 = (function () {
const { h, icon, mml } = __vx_0;
const { plainText, renderLabel, renderLink, renderRich, visibleText } = __vx_7;
const { DEFAULT_FIGURE_HEIGHT } = __vx_2;
const { parseRef } = __vx_4;
const { itemBadge, localBasisBadge } = __vx_39;
const { renderCode } = __vx_9;
const { renderJson } = __vx_42;

/**
 * @typedef {object} ComponentContext
 * @property {object} doc Resolved document
 * @property {string|null} [basis] Basis used for inherited item statuses
 * @property {string|null} [evidence] Label displayed by the enclosing page or pane
 * @property {'ar'|'en'} lang
 * @property {'rtl'|'ltr'} dir
 * @property {(key:string,params?:object)=>string} t
 * @property {(text:unknown)=>{s:string,lang:string,dir:string}} tx
 * @property {(number:number,opts?:Intl.NumberFormatOptions)=>string} fmt
 * @property {{openView:(id:string)=>void,select:(sel:{type:string,id:string})=>void,
 *   openSource:(ref:unknown)=>void,pickScenario:(flow:string,scenario:string)=>void,
 *   seekStep:(flow:string,scenario:string,step:string)=>void,showTerm:(id:string)=>void}} actions
 * @property {boolean} externalLinks
 * @property {(el:HTMLElement,viewId:string,ctx:ComponentContext)=>void} mountFigure
 * @property {{get:(id:string)=>number[]|undefined,set:(id:string,value:number[])=>void}} checks
 */

function heading(title, ctx) {
  return title ? h('h3', null, renderLabel(title, ctx)) : null;
}

function list(items, ctx, ordered = false) {
  return h(ordered ? 'ol' : 'ul', null, ...items.map(item =>
    h('li', { dir: ctx.tx(item).dir }, renderRich(item, ctx))));
}

function disclosure(ref, content, ctx) {
  const region = h('div', { hidden: true, dir: ctx.dir });
  const button = h('button', {
    type: 'button', 'aria-expanded': false, dataset: { vxAction: 'excerpt' },
    onclick() {
      if (!region.hasChildNodes()) region.append(renderCode({ ref }, ctx));
      region.hidden = !region.hidden;
      button.setAttribute('aria-expanded', String(!region.hidden));
    }
  }, content);
  return h('div', null, button, region);
}

function references(refs, ctx, expand) {
  const el = h('div', { class: 'vx-refs' });
  for (const ref of Array.isArray(refs) ? refs : refs ? [refs] : []) {
    const parsed = parseRef(ref);
    if (!parsed) continue;
    const { src, lines } = parsed;
    const source = Object.hasOwn(ctx.doc.sources ?? {}, src) && ctx.doc.sources[src];
    const name = source?.path ?? source?.symbol ?? source?.cite?.title ?? src;
    const range = lines ? ':' + lines[0] + (lines[1] === lines[0] ? '' : '-' + lines[1]) : '';
    const label = h('bdi', { dir: 'ltr' }, ...visibleText(name + range.replace('-', '–'), ctx));
    el.append(expand ? disclosure(ref, label, ctx) : renderLink('#src:' + src + range, label, ctx));
  }
  return el;
}

function callout(block, ctx) {
  const { tone, title, text, limits, refs } = block;
  return h('aside', { class: 'vx-callout', dataset: { vxTone: tone } },
    h('header', { class: 'vx-toolbar' }, icon(tone), ctx.t('tone.' + tone), heading(title, ctx)),
    renderRich(text, ctx),
    limits && h('strong', null, ctx.t('analogy.limits')), limits && renderRich(limits, ctx),
    refs && references(refs, ctx, false));
}

function table(block, ctx) {
  const head = h('tr', null, ...block.head.map(cell => h('th', null, renderLabel(cell, ctx))));
  const body = h('tbody');
  for (const row of block.rows) {
    body.append(h('tr', null, ...row.map(cell => {
      const { dir } = ctx.tx(cell);
      return h('td', null, h('bdi', { dir }, renderRich(cell, ctx)));
    })));
  }
  return h('div', { class: 'vx-scroll' }, h('table', { dir: ctx.dir }, h('thead', null, head), body));
}

function comparison({ before, after, marks, labels, title }, ctx) {
  return h('div', null, heading(title, ctx), h('div', { class: 'vx-comparison' },
    renderJson({ value: before, before: after, marks, title: labels?.[0] ?? ctx.t('diff.before') }, ctx, { original: true }),
    renderJson({ value: after, before, marks, title: labels?.[1] ?? ctx.t('diff.after') }, ctx)));
}

function evidence(block, ctx) {
  const { title, basis } = block;
  const header = h('header', { class: 'vx-toolbar', dir: ctx.dir },
    heading(title, ctx), localBasisBadge(basis, ctx),
    basis === 'illustrative' && h('span', null, ctx.t('log.illustrative')));
  const body = h('div', { class: 'vx-scroll', dir: 'ltr' });
  if (block.t === 'log') {
    const pre = h('pre', { dir: 'ltr' });
    for (const item of block.lines) {
      const { level = 'info', highlight, text } = typeof item === 'string' ? { text: item } : item;
      pre.append(h('div', {
        class: 'vx-code-line', dataset: { vxStatus: level, vxActive: Boolean(highlight) }
      }, icon(level === 'info' ? 'dot' : level), h('bdi', { dir: 'ltr' }, ...visibleText(text, ctx))));
    }
    body.append(pre);
  } else {
    header.prepend(h('code', { dir: 'ltr' }, ...visibleText(block.error, ctx)));
    for (const frame of block.frames) {
      const line = h('span', { class: 'vx-frame', dir: 'ltr', dataset: { vxOurs: Boolean(frame.ours) } },
        frame.ours && icon('dot'), h('code', { dir: 'ltr' }, ...visibleText(frame.fn, ctx)),
        frame.at && h('code', { dir: 'ltr' }, ...visibleText(frame.at, ctx)),
        frame.ours && h('bdi', { dir: ctx.dir }, ctx.t('trace.ours')));
      body.append(frame.ref ? disclosure(frame.ref, line, ctx) : line);
    }
  }
  return h('section', { class: 'vx-code', dir: 'ltr' }, header, body);
}

// The enclosing details card can pass its path directly. For a block rendered on
// its own, locate the very same object, including duplicate-looking checklists.
function pathTo(value, target, path = '') {
  if (value === target) return path;
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const next = Array.isArray(value) ? '[' + key + ']' : /^[A-Za-z_$][\w$]*$/.test(key)
        ? (path ? '.' : '') + key : '[' + JSON.stringify(key) + ']';
      const result = pathTo(value[key], target, path + next);
      if (result !== undefined) return result;
    }
  }
}

function checklist(block, ctx, path) {
  const id = path ?? pathTo(ctx.doc, block);
  const saved = id == null ? [] : ctx.checks.get(id) ?? [];
  const root = h('section', null, heading(block.title, ctx));
  const boxes = [];
  function save() {
    if (id != null) ctx.checks.set(id, boxes.flatMap((box, i) => box.checked ? [i] : []));
  }
  block.items.forEach((item, i) => {
    const box = h('input', {
      type: 'checkbox', checked: saved.includes(i), 'aria-label': plainText(ctx.tx(item).s),
      dataset: { vxAction: 'check', vxStep: i }, onchange: save
    });
    boxes.push(box);
    root.append(h('div', { class: 'vx-check' }, box, h('div', null, renderRich(item, ctx))));
  });
  root.append(h('button', {
    type: 'button', dataset: { vxAction: 'clear-checks' },
    onclick() {
      for (const box of boxes) box.checked = false;
      save();
    }
  }, ctx.t('steps.clear')));
  return root;
}

const hues = new Map();
for (const names of [
  'blue actor ui client', 'purple service process function worker model agent tool auth',
  'orange decision', 'cyan store data cache queue file event', 'gray external network note start end',
  'teal concept state', 'green success', 'red error'
]) {
  const [hue, ...kinds] = names.split(' ');
  for (const kind of kinds) hues.set(kind, hue);
}

function card(item, ctx) {
  const kind = item.kind ?? 'process';
  const custom = ctx.doc.legend?.find(entry => entry.key === kind);
  const glyph = h('span', { dataset: { vxHue: custom?.hue ?? hues.get(kind) } },
    icon(custom ? custom.icon ?? 'process' : kind));
  const title = renderLabel(item.title, ctx);
  // Stretch only the title link, leaving links in the body independently operable.
  return h('article', { class: 'vx-card' },
    h('h3', null, glyph, item.link ? renderLink(item.link, title, ctx) : title),
    item.text && renderRich(item.text, ctx), itemBadge(item.status, ctx));
}

function hypothesis(item, ctx) {
  const state = h('span', { class: 'vx-badge', dataset: { vxStatus: item.state } },
    icon(item.state), ctx.t('hyp.' + item.state));
  return h('article', { class: 'vx-card' }, state, renderRich(item.claim, ctx),
    item.for && h('strong', null, ctx.t('hyp.for')), item.for && list(item.for, ctx),
    item.against && h('strong', null, ctx.t('hyp.against')), item.against && list(item.against, ctx),
    item.refs && references(item.refs, ctx, true));
}

function quiz(block, ctx) {
  const root = h('section', null, renderRich(block.q, ctx));
  const why = h('div', { role: 'status' });
  block.options.forEach((option, i) => {
    const button = h('button', {
      type: 'button', 'aria-label': plainText(ctx.tx(option).s), dataset: { vxAction: 'quiz', vxOption: i },
      onclick() {
        const right = i === block.answer;
        button.dataset.vxStatus = right ? 'ok' : 'error';
        const word = ctx.t(right ? 'quiz.right' : 'quiz.wrong');
        button.replaceChildren(icon(right ? 'check' : 'cross'), word);
        button.setAttribute('aria-label', plainText(ctx.tx(option).s) + ' ' + word);
        why.replaceChildren(h('strong', null, word));
        if (block.why) why.append(renderRich(block.why, ctx));
      }
    }, icon('question'));
    root.append(h('div', { class: 'vx-option' }, button, h('div', null, renderRich(option, ctx))));
  });
  root.append(why);
  return root;
}

function content(block, ctx, path) {
  switch (block.t) {
    case 'p': return renderRich(block.text, ctx);
    case 'h': return heading(block.text, ctx);
    case 'list': return list(block.items, ctx, block.ordered);
    case 'callout': return callout(block, ctx);
    case 'kv': return h('dl', { class: 'vx-kv' }, ...block.rows.flatMap(([key, value]) =>
      [h('dt', null, renderLabel(key, ctx)), h('dd', null, renderRich(value, ctx))]));
    case 'table': return table(block, ctx);
    case 'code': return renderCode(block, ctx);
    case 'json': return renderJson(block, ctx);
    case 'diff': return comparison(block, ctx);
    case 'log':
    case 'trace': return evidence(block, ctx);
    case 'steps': return checklist(block, ctx, path);
    case 'proscons': return h('section', null, heading(block.title, ctx),
      h('div', { class: 'vx-proscons' }, ...['pros', 'cons'].map((key, i) =>
        h('div', null, ...block[key].map(text => h('div', { class: 'vx-check' },
          icon(i ? 'minus' : 'plus'), h('div', null, renderRich(text, ctx))))))));
    case 'cards': return h('div', { class: 'vx-cards' }, ...block.items.map(item => card(item, ctx)));
    case 'hypotheses': return h('div', { class: 'vx-cards' }, ...block.items.map(item => hypothesis(item, ctx)));
    case 'quiz': return quiz(block, ctx);
    case 'formula': {
      const math = block.mml && mml(block.mml);
      return h('div', null, h('div', { dir: 'ltr', class: 'vx-scroll' },
        math ?? h('code', { dir: 'ltr' }, ...visibleText(block.tex, ctx))),
      !math && h('p', null, ctx.t('formula.failed')), block.text && renderRich(block.text, ctx));
    }
    case 'figure': {
      const el = h('div', {
        style: { blockSize: (block.height ?? DEFAULT_FIGURE_HEIGHT) + 'px' },
        dataset: { vxView: block.view }
      });
      ctx.mountFigure(el, block.view, ctx);
      return h('figure', null, el, h('button', {
        type: 'button', dataset: { vxAction: 'open-figure' }, onclick: () => ctx.actions.openView(block.view)
      }, ctx.t('figure.open')));
    }
    default: return renderRich(block, ctx);
  }
}

/** @param {string|object} block @param {ComponentContext} ctx @param {string} [path] @returns {HTMLElement} */
function renderBlock(block, ctx, path) {
  return h('div', {
    dir: ctx.dir, class: 'vx-block', dataset: { vxBlock: block.t ?? 'p' }
  }, content(block, ctx, path));
}

/** @param {Array<string|object>} blocks @param {ComponentContext} ctx
 * @param {string} [path] Document path of the block list. @returns {DocumentFragment}
 */
function renderBlocks(blocks, ctx, path) {
  const result = document.createDocumentFragment();
  blocks.forEach((block, i) => result.append(renderBlock(block, ctx, path == null ? undefined : path + '[' + i + ']')));
  return result;
}

return { renderBlock, renderBlocks };
})();

// engine/src/ui/topbar.js
const __vx_44 = (function () {
const { h, icon, svg } = __vx_0;
const { renderLabel } = __vx_7;
const { langsOf } = __vx_5;

/** @param {string} action @param {string} name @param {Function} onclick @param {object} [props] */
function button(action, name, onclick, props = {}, ...children) {
  return h('button', { type: 'button', class: 'vx-button', 'aria-label': name, title: name,
    dataset: { vxAction: action }, onclick, ...props }, ...(children.length ? children : [name]));
}

function mark() {
  const el = svg('svg', { class: 'vx-mark', 'aria-hidden': true });
  el.setAttribute('viewBox', '0 0 28 28');
  const path = svg('path');
  path.setAttribute('d', 'M6 7v5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7m-8 8v7');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.5');
  el.append(path);
  for (const [x, y] of [[1, 1], [17, 1], [9, 17]]) {
    const tile = svg('rect');
    for (const [attr, value] of Object.entries({ width: 10, height: 10, x, y, rx: 3 })) tile.setAttribute(attr, value);
    tile.setAttribute('fill', x === 17 ? 'var(--highlight)' : 'currentColor');
    el.append(tile);
  }
  return el;
}

function chapters(state, { ctx, actions, close, finished }, sheet = false) {
  const nav = h('nav', { class: 'vx-chapters', 'aria-label': ctx.t('story.chapters') });
  for (const [i, view] of state.doc.views.filter(v => !v.hidden).entries()) {
    const done = finished.has(view.id);
    const name = (i + 1) + ' · ' + ctx.tx(view.title).s + (done ? ' · ' + ctx.t('story.complete') : '');
    nav.append(button('view', name, () => {
      if (sheet) close();
      actions.go(view.id);
    }, {
      'aria-current': view.id === state.viewId ? 'page' : 'false',
      dataset: { vxAction: 'view', vxTarget: view.id, vxDone: done }
    }, h('bdi', { class: 'vx-index', dir: 'ltr' }, done ? icon('check') : String(i + 1).padStart(2, '0')),
    h('span', { class: 'vx-chapter-name' }, renderLabel(view.title, ctx))));
  }
  return h('section', { class: 'vx-contents' }, h('h2', null, ctx.t('story.contents')), nav);
}

function frameChapter(root) {
  const current = root.querySelector('.vx-chapters [aria-current="page"]');
  if (!current) return;
  const nav = current.parentElement;
  const dy = current.getBoundingClientRect().top - nav.getBoundingClientRect().top;
  if (dy < 0 || dy + current.offsetHeight > nav.clientHeight) {
    nav.scrollTop += dy - Math.max(0, (nav.clientHeight - current.offsetHeight) / 2);
  }
}

/** @param {object} state @param {object} ui */
function topbar(state, ui) {
  const { ctx, actions, language, theme, more, phone, startTour, openOverlay } = ui;
  const { meta, views } = state.doc;
  const { t } = ctx;
  const visible = views.filter(v => !v.hidden);
  const view = views.find(v => v.id === state.viewId);
  const i = visible.indexOf(view) + 1;
  const chapter = visible.length > 1 && button('chapters', t('story.chapters') + ' · ' + ctx.tx(view.title).s,
    () => openOverlay('chapters'), { class: 'vx-button vx-chapter-toggle', 'aria-haspopup': 'dialog' },
    icon('steps'), h('span', null, i ? t('story.chapter', { i, n: visible.length }) + ' · ' : '', ctx.tx(view.title).s), icon('down'));
  const lang = langsOf(state.doc).length > 1 && button('lang', t('top.lang'), language,
    { class: 'vx-button vx-language', dir: 'ltr' },
    h(ctx.lang === 'ar' ? 'b' : 'span', { lang: 'ar' }, 'ع'), '/',
    h(ctx.lang === 'en' ? 'b' : 'span', { lang: 'en' }, 'EN'));
  const name = t('top.theme') + ' · ' + t('theme.' + state.theme);
  const appearance = button('theme', name, theme, {}, icon(state.theme === 'dark' ? 'sun' : 'moon'), phone && name);
  const search = button('search', t('top.search'), () => openOverlay('search'),
    { class: 'vx-button vx-search-open', 'aria-haspopup': 'dialog' }, icon('search'),
    h('span', null, t('top.search')), !phone && h('kbd', null, '/'));
  const tour = state.stops.length > 0 && button('tour', t('top.tour'), startTour,
    { 'aria-pressed': !!state.tour }, icon('tour'), t('top.tour'));
  const menu = h('div', { class: 'vx-menu', hidden: !more },
    phone && search, phone && appearance, phone && button('intro', t('start.title'), () => openOverlay('intro'),
      { 'aria-haspopup': 'dialog' }, icon('info'), t('start.title')), tour, ...ui.startActions(state, ui));
  if (document.fullscreenEnabled) menu.append(button('fullscreen', t('top.fullscreen'), () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => { menu.querySelector('[data-vx-action="fullscreen"]')?.remove(); });
  }, {}, icon('fullscreen'), t('top.fullscreen')));
  for (const key of ['help', 'export']) menu.append(button(key, t('top.' + key), () => openOverlay(key),
    { 'aria-haspopup': 'dialog' }, icon(key), t('top.' + key)));
  return h('header', { class: 'vx-top' },
    h('div', { class: 'vx-brand' }, mark(), h('div', { class: 'vx-title', title: ctx.tx(meta.title).s },
      h('span', null, renderLabel(meta.title, ctx)))),
    chapter, !phone && search, lang, !phone && appearance,
    button('more', t('top.more'), actions.more, { 'aria-expanded': more }, icon('more')), menu);
}

return { button, chapters, frameChapter, topbar };
})();

// engine/src/core/measure.js
const __vx_45 = (function () {
const { h, on } = __vx_0;

/** @param {HTMLElement} el */
function hasSize(el) {
  return el.clientWidth > 0 && el.clientHeight > 0;
}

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
        if (size.width && size.height) cache.set(el, size);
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

return { hasSize, bilingualLabel, createMeasure };
})();

// engine/src/shared/flow.js
const __vx_46 = (function () {
const { MAX_SCENARIOS, MAX_STEPS, MIN_STEPS, MAX_SELECT_RULES, MIN_DURATION, MAX_DURATION, DEFAULT_DURATION, MIN_ATTEMPT, MAX_ATTEMPT, FIRST_ORDINAL } = __vx_2;
const { isId, stepId, edgeKey } = __vx_3;
const { defaultsOf, overlay } = __vx_14;
const { parseExpr, evalExpr, renderTemplates } = __vx_6;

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

// engine/src/shared/normalize.js
const __vx_47 = (function () {
const C = __vx_2;
const { own, record, list, registered, SHAPES, describe } = __vx_29;
const { isId, stepId } = __vx_3;
const { parseRef } = __vx_4;
const { rulesOf, expandScenario } = __vx_46;
const { defaultStatus, effectiveBasis } = __vx_34;
const { LANG_BY_EXT, GRAMMAR_BY_LANG } = __vx_8;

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

// engine/src/core/playback.js
const __vx_48 = (function () {
const { parseRich, pickText } = __vx_5;

const speeds = [0.5, 1, 1.5, 2, 4];

function length(tokens) {
  let count = 0;
  for (const token of tokens) {
    if (token.text) count += [...token.text].length;
    if (token.children) count += length(token.children);
    if (token.items) for (const row of token.items) count += length(row);
  }
  return count;
}

/** Position duration in milliseconds. Steps already contain evaluated text.
 * @param {object[]} steps @param {string} lang @param {number} [speed] @param {string} [kind] */
function beatDuration(steps, lang, speed = 1, kind = 'flow') {
  if (kind === 'algorithm') return 450 / speed;
  const sync = steps.filter(step => !step.async);
  const durations = (sync.length ? sync : steps).map(step => step.dur ?? 1);
  const travel = kind === 'flow' ? Math.min(4, Math.max(0.5, ...durations)) : 1;
  let count = 0;
  for (const step of steps) {
    for (const field of [step.label ?? step.title, step.text, kind === 'data' && step.op]) {
      if (field) count += length(parseRich(pickText(field, lang).s));
    }
  }
  return (900 * travel + Math.min(12000, Math.max(1200, 60 * count))) / speed;
}

/** One timer for the active player. Remaining time is measured at speed one,
 * independently of decorative animation and reduced motion.
 * @param {Function} advance */
function createPlayback(advance) {
  let timer, started, remaining, speed, key, pos;

  function stop() {
    clearTimeout(timer);
    timer = undefined;
  }

  function sync(player, state) {
    if (!state.playing || player?.key !== state.playing) return stop();
    const now = performance.now();
    if (timer !== undefined && key === player.key && pos === player.pos) {
      if (speed === state.speed) return;
      remaining = Math.max(0, remaining - (now - started) * speed);
    } else {
      key = player.key;
      pos = player.pos;
      remaining = pos < 0 || state.tour?.playInto ? 0 : player.ms(pos);
    }
    stop();
    started = now;
    speed = state.speed;
    timer = setTimeout(() => {
      timer = undefined;
      advance(key);
    }, remaining / speed);
  }
  return { sync, stop };
}

return { speeds, beatDuration, createPlayback };
})();

// engine/src/core/cursors.js
const __vx_49 = (function () {
const { landing, resolve, select, startCursor } = __vx_46;
const { defaultsOf, overlay } = __vx_14;
const { effectiveBasis } = __vx_34;
const { own } = __vx_29;
const { viewInfo } = __vx_47;
const { pickText } = __vx_5;
const { beatDuration } = __vx_48;

const priority = ['error', 'retry', 'wait', 'warn', 'skip', 'info', 'ok'];

/** @param {object} doc @returns {object} */
function firstView(doc) {
  return doc.views.filter(v => !v.hidden).reduce((a, b) => !a || a.level > b.level ? b : a, null)
    ?? doc.views[0];
}

/** @param {object} doc @param {object} view */
function boundFlow(doc, view) {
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
function reflow(cursor, changes, pos) {
  const next = { ...cursor, ...changes };
  next.resolution = resolve(next.flow, next.scenarioId, next.inputs);
  const result = landing(cursor.resolution, next.resolution, pos);
  const changed = result.k !== cursor.resolution.beats.length || result.k !== next.resolution.beats.length;
  next.fork = changed ? { pos: result.k, prev: cursor.scenarioId } : null;
  if (cursor.pos !== undefined) next.pos = result.pos;
  return { cursor: next, ...result, changed };
}

/** @param {object} cursor @param {object} inputs */
function recompute(cursor, inputs) {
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
function activate(state, view) {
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
function cursorAt(state, key = state.cursorKey) {
  const cursor = state.cursors.get(key);
  if (!cursor || cursor.pos !== undefined && !state.paneKeys?.includes(key)) return cursor;
  const g = state.cursors.get(key.split('#')[0])?.pos ?? -1;
  const count = (cursor.resolution ?? cursor).beats.length;
  return { ...cursor, pos: Math.max(cursor.minPos, Math.min(g, count - 1)) };
}

/** @param {object} state @returns {object[]} */
function inputCursors(state) {
  return state.paneKeys.length ? state.paneKeys.map(key => cursorAt(state, key)) : [cursorAt(state)].filter(Boolean);
}

/** Story cards and the steps list can describe a different view in each pane.
 * @param {object} state @param {object} cursor
 */
function cursorBasis(state, cursor) {
  const { doc, viewId } = state;
  const current = doc.views.find(v => v.id === viewId);
  const pane = current?.panes?.[cursor?.key.split('#')[1]];
  const view = pane ? doc.views.find(v => v.id === pane.view) : current;
  const flow = cursor?.flow;
  const scenario = flow?.scenarios.find(s => s.id === cursor.scenarioId);
  return effectiveBasis(doc, { view, flow, scenario });
}

/** @param {object} cursor @param {number} [pos] */
function beatItems(cursor, pos = cursor.pos) {
  const source = cursor.resolution ?? cursor;
  return (source.beats?.[pos] ?? []).map(i => (source.steps ?? cursor.items)[i]);
}

/** @param {object[]} items */
function severity(items) {
  return priority.find(value => items.some(item => item.outcome === value)) ?? 'ok';
}

/** @param {object} state @param {Function} [seek] */
function playerFor(state, seek) {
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
function cursorHandle(store, key) {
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

return { firstView, boundFlow, reflow, recompute, activate, cursorAt, inputCursors, cursorBasis, beatItems, severity, playerFor, cursorHandle };
})();

// engine/src/ui/caption.js
const __vx_50 = (function () {
const { h, icon } = __vx_0;
const { dataText, renderLabel, renderRich, sentence } = __vx_7;
const { beatItems, cursorBasis } = __vx_49;
const { expandScenario } = __vx_46;
const { overlay } = __vx_14;
const { viewInfo } = __vx_47;
const { itemBadge, outcomeBadge } = __vx_39;
const { button } = __vx_44;

function endpoint(id, state, { ctx, actions }, inside) {
  const entity = state.doc.entities?.[id];
  if (!entity) return null;
  const outside = !inside.has(id);
  const name = ctx.tx(entity.name).s + (outside ? ' · ' + ctx.t('caption.outside') : '');
  return button('endpoint', name, () => actions.select({ sel: id }), {
    dataset: { vxAction: 'endpoint', vxTarget: id }
  }, icon(entity.kind === 'store' ? 'database' : entity.kind), renderLabel(entity.name, ctx), outside && icon('external-link'));
}

function note(state, cursor, items, ctx) {
  if (state.paused) return ctx.t('caption.paused');
  if (state.moved && cursor.fork) {
    const k = cursor.fork.pos;
    return k ? ctx.t('caption.fork', { k }) : ctx.t('caption.fork.start');
  }
  if (cursor.resolution?.errors.some(e => items.some(s => e.path.startsWith('steps.' + s.id + '.')))) {
    return ctx.t('template.failed');
  }
}

function decision(step, cursor, ui, scope) {
  const { ctx, actions } = ui;
  const el = h('div', { class: 'vx-choices' }, renderLabel(step.decision.q, ctx, scope));
  for (const option of step.decision.options ?? []) {
    const text = option.label ?? option;
    const taken = ctx.tx(text).s === ctx.tx(step.decision.a).s;
    const label = h('span', null, taken && icon('success'), renderLabel(text, ctx, scope));
    el.append(option.to && cursor.mode !== 'fixed' ? button('decision', ctx.tx(text).s,
      () => actions.pickScenario({ key: cursor.key, scenario: option.to }), {}, label) : label);
  }
  return el;
}

function recap(cursor, scenario, { ctx, actions }) {
  const failure = cursor.flow.scenarios.find(s => s.outcome === 'failure');
  return h('div', { class: 'vx-choices' }, icon(scenario.outcome),
    sentence('caption.end', { outcome: ctx.t('scenario.' + scenario.outcome) }, ctx),
    cursor.mode !== 'fixed' && scenario.outcome === 'success' && failure &&
      button('try-failure', ctx.t('recap.failure'), () => actions.pickScenario({ scenario: failure.id })),
    cursor.list.length > 0 && button('change-inputs', ctx.t('recap.inputs'), actions.openInputs),
    button('again', ctx.t('recap.again'), () => { actions.restart(); actions.play(); }));
}

// Parallel steps update disjoint variables in written order. A later step's
// assignments must not leak into an earlier label in the same beat.
function scopesFor(cursor, items) {
  const { resolution, pos, inputs } = cursor;
  const result = new Map();
  if (!resolution || !items.length) return result;
  const watch = resolution.states[pos].watch;
  const scope = overlay(inputs, (resolution.states[pos - 1] ?? resolution.initial).watch);
  for (const item of items) {
    if (item.outcome !== 'skip') {
      for (const id of Object.keys(item.set ?? {})) if (Object.hasOwn(watch, id)) scope[id] = watch[id];
      for (const id of item.unset ?? []) delete scope[id];
    }
    result.set(item.id, overlay(scope));
  }
  return result;
}

// Share expansion and membership lookups across all the cards in a chapter.
function narration(state, cursor) {
  const view = state.doc.views.find(v => v.id === state.viewId);
  const { flow } = cursor;
  const scenario = flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const basis = cursorBasis(state, cursor);
  const raw = new Map(flow ? expandScenario(flow, scenario.id).steps.map(s => [s.id, s]) : []);
  const inside = new Set(viewInfo(state.doc, view).elements.flatMap(e => [e.id, e.entity]));
  return { scenario, basis, raw, inside };
}

function technicalTitle(text) {
  return /^(?:`[^`]+`|[1-5]\d\d\s+[A-Z].*|(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+\S+|[\w$.:]+\([^)]*\)|[\w$]+(?:\.[\w$]+)+)$/.test(text.trim());
}

function stepTitles(cursor, source, ctx) {
  const items = beatItems(cursor);
  const scopes = scopesFor(cursor, items);
  return items.map(item => {
    const step = source.raw.get(item.id) ?? item;
    const frame = cursor.kind === 'algorithm' && step.text;
    const title = step.label ?? step.title ?? (frame || ctx.t('event.' + (step.event ?? 'info')));
    const literal = ctx.tx(title).s;
    const label = cursor.untrusted ? dataText(literal, ctx) : renderLabel(title, ctx, scopes.get(item.id) ?? cursor.inputs);
    return h('span', { class: !cursor.untrusted && technicalTitle(literal) ? 'vx-technical' : '' }, label);
  });
}

function snippet(item, ctx) {
  const value = item.data ?? item.out ?? item.in ?? item.value ?? item.set;
  if (value == null) return;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text || text === '{}') return;
  const sample = [...text.slice(0, 240)];
  const code = h('code', { class: 'vx-sample', dir: 'ltr' });
  const preview = sample.length > 112 ? sample.slice(0, 112).join('') + '…' : text;
  if (typeof value === 'string') code.append(dataText(preview, ctx));
  else {
    for (const token of preview.match(/"(?:\\.|[^"\\])*"(?=:)|"(?:\\.|[^"\\])*"|[,:]|[^",:]+|"/g) ?? []) {
      const type = token === ':' || token === ',' ? 'punctuation' : token.startsWith('"') ? 'string' : 'number';
      code.append(h('span', { class: 'vx-tok-' + type }, dataText(token, ctx)), type === 'punctuation' ? ' ' : '');
    }
  }
  return code;
}

/** Use the saved scope for each parallel step. Only the original authored
 * strings can introduce markup, including in cards ahead of the playhead. */
function caption(state, cursor, ui, source = narration(state, cursor), story = false) {
  const { ctx } = ui;
  const { resolution, flow, pos, untrusted } = cursor;
  const count = (resolution ?? cursor).beats.length;
  const { scenario, basis, raw, inside } = source;
  const items = beatItems(cursor);
  const el = h('section', { class: 'vx-caption' });
  if (pos < 0) {
    if (scenario) el.append(sentence('caption.invite', { title: ctx.tx(scenario.title).s }, ctx));
    if (scenario?.desc) el.append(renderRich(scenario.desc, ctx, cursor.inputs));
    return el;
  }
  const scopes = scopesFor(cursor, items);
  const titles = !story && stepTitles(cursor, source, ctx);
  for (const [index, item] of items.entries()) {
    const step = raw.get(item.id) ?? item;
    const scope = scopes.get(item.id) ?? cursor.inputs;
    const line = h('section', { class: 'vx-caption-line', dataset: { vxStep: item.id ?? pos } },
      h('div', { class: 'vx-choices' },
        item.outcome && item.outcome !== 'ok' && outcomeBadge(item.outcome, ctx),
        itemBadge(item.status, ctx, item.refs, basis),
        item.attempt && sentence('caption.attempt', { n: item.attempt }, ctx)),
      !story && h('strong', null, titles[index]));
    // A built-in frame's narration already supplies its card title. Keep
    // Worker text literal in the caption as well as in the heading.
    const titled = story && cursor.kind === 'algorithm' && !step.label && !step.title;
    if (step.text && untrusted) {
      const { s, dir, lang } = ctx.tx(step.text);
      line.append(h('p', { dir, lang }, dataText(s, ctx)));
    } else if (step.text && !titled) line.append(renderRich(step.text, ctx, scope));
    if (scenario?.failure?.cause && scenario.failure.step === item.id) {
      line.append(h('div', { class: 'vx-cause' }, icon('cross'), renderRich(scenario.failure.cause, ctx, scope)));
    }
    if (story) {
      const sample = snippet(item, ctx);
      if (sample) line.append(sample);
    }
    if (flow) line.append(h('div', { class: 'vx-endpoints' },
      endpoint(item.at ?? item.from, state, ui, inside), item.to && icon('arrow'),
      item.to && endpoint(item.to, state, ui, inside)));
    if (!untrusted && step.decision) line.append(decision(step, cursor, ui, scope));
    el.append(line);
  }
  if (scenario && pos === count - 1 && !state.tour && !state.paneKeys.length) el.append(recap(cursor, scenario, ui));
  return el;
}

return { note, narration, stepTitles, caption };
})();

// engine/src/views/graph/card.js
const __vx_51 = (function () {
const { h, icon } = __vx_0;
const { renderLabel } = __vx_7;

function hue(kind) {
  switch (kind) {
    case 'actor': case 'auth': case 'ui': case 'client': return 'blue';
    case 'decision': case 'queue': case 'external': return 'orange';
    case 'store': case 'data': case 'cache': case 'file': case 'event': return 'purple';
    case 'network': case 'note': return 'gray';
    case 'concept': case 'state': return 'teal';
    case 'success': case 'start': return 'green';
    case 'end': case 'error': return 'red';
    default: return 'teal';
  }
}

// The full graph and aligned comparison panes share the same node face.
function nodeFace(node, custom, kindName, ctx) {
  const kind = node.icon ?? custom?.icon ?? node.kind;
  const tile = h('span', { class: 'vg-icon' }, icon(kind === 'store' ? 'database' : kind));
  const copy = h('span', { class: 'vg-copy' },
    h('span', { class: 'vg-name' }, renderLabel(node.name, ctx)),
    h('span', { class: 'vg-sub' }, renderLabel(node.sub ?? kindName, ctx)));
  return { tile, copy, hue: custom?.hue ?? hue(node.kind) };
}

return { nodeFace };
})();

// engine/src/views/graph/route.js
const __vx_52 = (function () {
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
    const r = Math.min(32, distance(p, a) / 2, distance(p, b) / 2);
    if (r) d += ' L' + xy(mix(p, a, r / distance(p, a))) + ' Q' + xy(p) + ' ' + xy(mix(p, b, r / distance(p, b)));
  }
  return d + ' L' + xy(points.at(-1));
}

function endpoints(a, b, bends) {
  const outer = bends.filter(p => !inside(p, a) && !inside(p, b));
  return [clip(a, outer[0] ?? center(b)), ...outer, clip(b, outer.at(-1) ?? center(a))];
}

// Keep the layered route up to the obstruction. Move the approach across
// the top of the receiving node, leaving group boundaries traversable.
function approach(a, b, boxes, points) {
  if (b.y + b.height < a.y) return approach(b, a, boxes, points.reverse()).reverse();
  if (a.y + a.height >= b.y) return points;
  const blocked = path => boxes.find(box => box !== a && box !== b && crossesBox(path, box, 3));
  let hit = blocked(points);
  if (!hit) return points;
  const low = b.x + 10, high = b.x + b.width - 10;
  const landing = x => Math.max(low, Math.min(high, x));
  const desired = points.at(-1).x;
  // A steep fan-out can clip a taller sibling at either end of a rank.
  // Keep the lateral movement in the gap between ranks.
  if (points.length > 2 && points[1].y > a.y + a.height + 8 && points.at(-2).y < b.y - 8 &&
      (hit.y <= a.y + a.height || hit.y + hit.height >= b.y)) {
    const start = { x: Math.max(a.x + 10, Math.min(a.x + a.width - 10, points[0].x)), y: a.y + a.height };
    const end = { x: landing(desired), y: b.y };
    points = [start, { x: start.x, y: points[1].y - 8 }, ...points.slice(1, -1),
      { x: end.x, y: points.at(-2).y + 8 }, end];
    hit = blocked(points);
    if (!hit) return points;
  }
  const choices = [hit.x - 8, hit.x + hit.width + 8];
  const cost = x => Math.abs(x - desired) + 2 * Math.abs(x - landing(x));
  for (const x of choices.sort((l, r) => cost(l) - cost(r))) {
    const above = hit.y - 6, below = hit.y + hit.height + 6;
    const path = points.slice(0, -1).filter((p, i) => !i || p.y < above - Math.abs(x - p.x) / 2);
    if (path[0].y >= above) continue;
    path.push({ x, y: above }, { x, y: below });
    if (below >= b.y) continue;
    path.push({ x: landing(x), y: b.y });
    if (!blocked(path)) return path;
  }
  return points;
}

// Bound the fallback to four doglegs around the first remaining obstacle.
// Check each against the entire drawing, including the approach to both ends.
function detour(a, b, boxes, hit, points) {
  const p = center(a), q = center(b);
  if (a === b) {
    const left = points.map(({ x, y }) => ({ x: 2 * p.x - x, y }));
    return boxes.some(box => box !== a && crossesBox(left, box)) ? null : left;
  }
  const choices = [];
  if (p.x !== q.x) {
    for (const y of [Math.min(a.y, b.y, hit.y) - 8,
      Math.max(a.y + a.height, b.y + b.height, hit.y + hit.height) + 8]) {
      choices.push(endpoints(a, b, [{ x: p.x, y }, { x: q.x, y }]));
    }
  }
  if (p.y !== q.y) {
    for (const x of [Math.min(a.x, b.x, hit.x) - 8,
      Math.max(a.x + a.width, b.x + b.width, hit.x + hit.width) + 8]) {
      choices.push(endpoints(a, b, [{ x, y: p.y }, { x, y: q.y }]));
    }
  }
  const length = ([s, u, v, t]) => distance(s, u) + distance(u, v) + distance(v, t);
  return choices.sort((l, r) => length(l) - length(r))
    .find(path => !boxes.some(box => crossesBox(path, box)));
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
    points = approach(a, b, boxes, endpoints(a, b, bends));
  }
  const hit = boxes.find(box => box !== a && box !== b && crossesBox(points, box));
  const alternate = hit && detour(a, b, boxes, hit, points);
  if (alternate) points = alternate;
  // Simple fan-outs have room for a continuous cubic between ranks.
  // Keep the obstacle-tested bends when the swept area is occupied.
  let d;
  const start = points[0], end = points.at(-1);
  const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
  const width = Math.abs(start.x - end.x), height = Math.abs(start.y - end.y);
  if (a !== b && !offset && width && height && !hit &&
      !boxes.some(box => box !== a && box !== b && intersects({ x: left, y: top, width, height }, box, 3))) {
    const vertical = a.y + a.height <= b.y || b.y + b.height <= a.y;
    const u = vertical ? { x: start.x, y: top + height / 2 } : { x: left + width / 2, y: start.y };
    const v = vertical ? { x: end.x, y: top + height / 2 } : { x: left + width / 2, y: end.y };
    const facing = vertical
      ? start.y === (a.y < b.y ? a.y + a.height : a.y) && end.y === (a.y < b.y ? b.y : b.y + b.height)
      : start.x === (a.x < b.x ? a.x + a.width : a.x) && end.x === (a.x < b.x ? b.x : b.x + b.width);
    if (facing) {
      d = 'M' + xy(start) + ' C' + xy(u) + ' ' + xy(v) + ' ' + xy(end);
      // Plate placement, tangents and crossing checks use the same curve.
      points = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        const mid = mix(u, v, t);
        return mix(mix(mix(start, u, t), mid, t), mix(mid, mix(v, end, t), t), t);
      });
    }
  }
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  return { points, d: d ?? smooth(points), lengths, exhausted: Boolean(hit && !alternate) };
}

/** @param {object} path @param {number} t @returns {object} */
function pointAt(path, t) {
  const { lengths, points } = path;
  const s = lengths.at(-1) * t;
  let i = 1;
  while (i < lengths.length - 1 && s > lengths[i]) i++;
  return mix(points[i - 1], points[i], (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1));
}

/** An unlabeled edge still has a focusable control at its midpoint.
 * @param {object} path @returns {object}
 */
function edgeBox(path) {
  if (path.label) return path.label;
  const middle = pointAt(path, 0.5);
  return { x: middle.x - 16, y: middle.y - 16, width: 32, height: 32 };
}

function plate(path, size, obstacles) {
  const { width, height } = size;
  function at(p) {
    return { x: p.x - width / 2, y: p.y - height / 2, width, height };
  }
  const free = b => !obstacles.some(other => intersects(b, other, 4));
  // Search outwards along the actual path before using a nearby free spot.
  const steps = Math.min(256, Math.ceil(path.lengths.at(-1) / 4));
  for (let i = 0; i <= steps; i++) {
    const delta = i / (2 * (steps || 1));
    for (const k of [0.5 - delta, 0.5 + delta]) {
      const box = at(pointAt(path, k));
      if (free(box)) return box;
    }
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

/** The same inset row positions the controls and protects the title.
 * @param {object} group @returns {object}
 */
function titleBox(group) {
  return { x: group.x + 36, y: group.y + 4, width: group.titleWidth, height: group.title };
}

/** Only the title strip of an expanded group is an obstacle.
 * @param {Map} boxes @returns {object[]}
 */
function obstaclesFor(boxes) {
  return [...boxes.values()].map(b => b.expanded ? titleBox(b) : b);
}

/** @param {object} model @param {Map} boxes @param {Map} labels @param {Map} [hints] @param {boolean} [fallback]
 * @returns {Map}
 */
function routes(model, boxes, labels, hints = new Map(), fallback = false) {
  const paths = new Map(), counts = new Map(), used = new Map();
  const obstacles = obstaclesFor(boxes);
  const plates = obstacles.slice();
  // Paths may cross borders, but their labels must clear all four sides.
  for (const { expanded, x, y, width, height } of boxes.values()) {
    if (!expanded) continue;
    plates.push({ x, y, width, height: 0 }, { x, y: y + height, width, height: 0 },
      { x, y, width: 0, height }, { x: x + width, y, width: 0, height });
  }
  const pair = e => [e.from, e.to].sort().join('>');
  for (const e of model.edges) counts.set(pair(e), (counts.get(pair(e)) ?? 0) + 1);
  for (const edge of model.edges) {
    const a = boxes.get(edge.from), b = boxes.get(edge.to);
    if (!a || !b) continue;
    const key = pair(edge), i = used.get(key) ?? 0;
    used.set(key, i + 1);
    const offset = a === b ? i * 16 : (i - (counts.get(key) - 1) / 2) * (edge.from < edge.to ? 36 : -36);
    const path = route(a, b, obstacles, fallback ? [] : hints.get(edge.key), offset);
    const label = labels.get(edge.key) ?? (edge.count > 1 ? { width: 48, height: 28 } : null);
    if (label?.width && label?.height) {
      path.label = plate(path, label, plates);
      plates.push(path.label);
    }
    paths.set(edge.key, path);
  }
  return paths;
}

return { center, intersects, crossesBox, route, pointAt, edgeBox, titleBox, obstaclesFor, routes };
})();

// engine/src/views/graph/model.js
const __vx_53 = (function () {
const { edgeKey, isId } = __vx_3;
const { list, own, record } = __vx_29;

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
      item = { ...edge, from, to, count: 0, keys: [], members: [] };
      edges.push(item);
      if (!pairs.has(pair)) pairs.set(pair, item);
      if (bundle) bundles.set(bucket, item);
    }
    item.keys.push(edge.key);
    item.members.push(edge);
    item.count++;
    byKey.set(edge.key, item);
  }
  return { id: view.id, layout: view.layout ?? {}, level: options.level ?? view.level, band,
    nodes, groups, edges, index, representative, matches, collapsed, byKey, pairs };
}

/** @param {object} model @param {string[]} leaves @returns {Map} */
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

return { topology, resolveEndpoint, keyedEdges, zoomBand, filtersOf, visibleModel, flowRanks, connection };
})();

// engine/src/views/graph/layout.js
const __vx_54 = (function () {
const { edgeBox, intersects, obstaclesFor, routes, titleBox } = __vx_52;
const { flowRanks } = __vx_53;

const pad = 16;
const gap = 40;

/** Padded rectangle in stage coordinates, excluding the floating controls.
 * @param {object} viewport @param {object} [insets] @returns {object}
 */
function fitArea(viewport, { top = 0, right = 0, bottom = 0, left = 0 } = {}) {
  const padding = 32;
  return {
    x: left + padding, y: top + padding,
    width: Math.max(1, viewport.width - left - right - 2 * padding),
    height: Math.max(1, viewport.height - top - bottom - 2 * padding)
  };
}

/** Fit can go below the manual zoom floor when the whole drawing requires it.
 * @param {object} bounds @param {object} area @param {number} [maxScale] @returns {object}
 */
function fitBounds(bounds, area, maxScale = 2.5) {
  const k = Math.min(maxScale, area.width / (bounds.width || 1), area.height / (bounds.height || 1));
  return {
    x: area.x + area.width / 2 - ((bounds.x ?? 0) + bounds.width / 2) * k,
    y: area.y + area.height / 2 - ((bounds.y ?? 0) + bounds.height / 2) * k,
    k
  };
}

/** Choose the larger fit beside or between the corner controls.
 * @param {object} bounds @param {object} viewport @param {object} insets
 */
function stageArea(bounds, viewport, { top = 0, bottom = 0, left = 0, right = 0 } = {}) {
  const rows = fitArea(viewport, { top, bottom });
  const sides = fitArea(viewport, { left, right });
  const scale = fitBounds(bounds, sides).k;
  if (scale <= fitBounds(bounds, rows).k) return rows;
  // Keep the drawing centred on the stage if both side margins fit.
  const margin = Math.max(left, right);
  const centered = fitArea(viewport, { left: margin, right: margin });
  return fitBounds(bounds, centered).k >= scale ? centered : sides;
}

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

// A card changes between whole, clipped and outside only when one of its
// edges meets a stage edge. Try those nearby positions without losing the
// participants or the connecting labels already in the frame.
function avoidCuts(cards, frame, stage, camera, axis) {
  const [size, cross, breadth] = axis === 'x' ? ['width', 'y', 'height'] : ['height', 'x', 'width'];
  const { k } = camera, offset = camera[axis];
  const start = stage[axis] ?? 0, length = stage[size];
  const low = start - frame[axis] * k;
  const high = start + length - (frame[axis] + frame[size]) * k;
  if (low >= high) return offset;
  const spans = [];
  for (const card of cards) {
    const side = card[cross] * k + camera[cross] - (stage[cross] ?? 0);
    if (side >= stage[breadth] || side + card[breadth] * k <= 0) continue;
    const a = card[axis] * k + offset - start;
    spans.push([a, a + card[size] * k]);
  }
  const cuts = (a, b) => a < 0 && b > 0 || a < length && b > length;
  const clipped = spans.filter(([a, b]) => cuts(a, b));
  if (!clipped.length) return offset;
  // Limit the correction to one clipped card. Prefer showing a card in
  // full to moving it out of view, then take the smallest displacement.
  const reach = Math.max(...clipped.map(([a, b]) => b - a));
  let best = 0, fewest = clipped.length, most = 0;
  for (const [a, b] of spans) {
    for (const delta of [-a, length - b, -b, length - a]) {
      if (Math.abs(delta) > reach || offset + delta < low || offset + delta > high) continue;
      let cut = 0, whole = 0;
      for (const [left, right] of spans) {
        if (cuts(left + delta, right + delta)) cut++;
        else if (left + delta >= 0 && right + delta <= length) whole++;
      }
      if (cut >= clipped.length || cut > fewest) continue;
      if (cut === fewest && whole < most) continue;
      if (cut === fewest && whole === most && Math.abs(delta) >= Math.abs(best)) continue;
      best = delta;
      fewest = cut;
      most = whole;
    }
  }
  return offset + best;
}

/** Frame the receiving cards first, then the other participants and nearby
 * connections. Never sacrifice the readable scale to include a distant peer.
 * @param {object} graph @param {Set} active @param {Set} neighbours
 * @param {object} area @param {number} minimum @param {object} [stage]
 */
function storyFrame(graph, active, neighbours, area, minimum, stage = area) {
  function box(id) {
    const item = graph.boxes.get(id);
    if (item) return item.expanded ? titleBox(item) : item;
    const path = graph.paths.get(id);
    if (path) return edgeBox(path);
  }
  const targets = [...active].filter(id => box(id));
  const framed = new Set(targets.slice(0, 1));
  let frame = targets.length ? box(targets[0]) : graph.bounds;
  function include(item) {
    const larger = bounds([frame, item]);
    if (fitBounds(larger, area).k < minimum) return false;
    frame = larger;
    return true;
  }
  // Reserve the plates connecting the framed participants before spending
  // the remaining space on another neighbour.
  function labelsFor(id) {
    for (const { key, from, to } of graph.edges ?? []) {
      if (id !== undefined && from !== id && to !== id) continue;
      if (!framed.has(from) || !framed.has(to)) continue;
      const label = graph.paths.get(key)?.label;
      if (label) include(label);
    }
  }
  for (const id of targets.slice(1)) if (include(box(id))) framed.add(id);
  labelsFor();
  const wanted = bounds(targets.map(box));
  const crowded = targets.length && fitBounds(wanted, area).k < minimum;
  if (!crowded) {
    const distance = item => Math.hypot(
      item.x + item.width / 2 - frame.x - frame.width / 2,
      item.y + item.height / 2 - frame.y - frame.height / 2);
    const nearby = [...neighbours].filter(id => !active.has(id) && graph.boxes.has(id));
    for (const id of nearby.sort((a, b) => distance(box(a)) - distance(box(b)))) {
      if (!include(box(id))) continue;
      framed.add(id);
      labelsFor(id);
    }
  }
  const k = crowded ? minimum : Math.max(minimum, fitBounds(frame, area, 1).k);
  function offset(axis, size) {
    // The routed bounds include the edge labels. An overflowing height
    // must not pull a drawing that fits horizontally off centre (or vice versa).
    if (graph.bounds[size] * k <= stage[size]) {
      return (stage[axis] ?? 0) + stage[size] / 2 - (graph.bounds[axis] + graph.bounds[size] / 2) * k;
    }
    // Bias a crowded shot towards the sender while keeping the receiver in view.
    const goal = crowded ? wanted : frame;
    const middle = area[axis] + area[size] / 2 - (goal[axis] + goal[size] / 2) * k;
    const start = area[axis] - frame[axis] * k;
    return Math.min(start, Math.max(start + area[size] - frame[size] * k, middle));
  }
  const camera = { x: offset('x', 'width'), y: offset('y', 'height'), k };
  const cards = obstaclesFor(graph.boxes);
  if (graph.bounds.width * k > stage.width) camera.x = avoidCuts(cards, frame, stage, camera, 'x');
  if (graph.bounds.height * k > stage.height) camera.y = avoidCuts(cards, frame, stage, camera, 'y');
  return camera;
}

function geometry(model, sizes) {
  const children = new Map(), boxes = new Map();
  children.set(null, []);
  for (const g of model.groups) if (!g.collapsed) children.set(g.id, []);
  for (const item of [...model.nodes, ...model.groups]) {
    const { id } = item;
    if (boxes.has(id)) continue;
    const size = sizes.nodes.get(id);
    const width = Math.min(270, Math.max(120, Math.ceil(size?.width || 0)));
    const height = Math.max(44, Math.ceil(size?.height || 0));
    const expanded = children.has(id);
    const header = sizes.titles?.get(id);
    const title = expanded ? Math.max(32, Math.ceil(header?.height ?? 0)) : height;
    const titleWidth = Math.ceil(header?.width ?? width);
    boxes.set(id, { x: 0, y: 0, width, height, title, titleWidth, expanded, rank: 0 });
    const parent = model.index.parent.get(id);
    (children.get(parent) ?? children.get(null)).push(id);
  }
  const leaves = [...boxes.keys()].filter(id => !children.has(id));
  return { model, sizes, boxes, children, leaves, hints: new Map(), horizontal: model.layout.dir === 'LR' };
}

function layered(state, dagre) {
  const { model, boxes, children, hints, sizes, horizontal } = state;
  const graph = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  graph.setGraph({ rankdir: horizontal ? 'LR' : 'TB', nodesep: model.layout.nodeGap ?? 40,
    ranksep: model.layout.rankGap ?? 64, edgesep: 16,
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
  // Leave a vertical approach to the first member beside the header.
  group.width = Math.max(group.titleWidth + 44, rect.width + 2 * pad);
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
    items.push(...path.points, edgeBox(path));
  }
  return { boxes, paths, edges: model.edges, bounds: bounds(items), fallback };
}

/** @param {object} model @param {{nodes:Map,titles?:Map,edgeLabels?:Map}} sizes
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

return { fitArea, fitBounds, stageArea, storyFrame, project, layout };
})();

// engine/src/views/graph/packets.js
const __vx_55 = (function () {
const { h, icon } = __vx_0;
const { renderLabel } = __vx_7;
const { parseRich } = __vx_5;
const { connection, resolveEndpoint } = __vx_53;
const { obstaclesFor, route } = __vx_52;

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

/** A seek needs only the requested frame. During layout, sample badge rows
 * for every beat in the same pass, accumulating previous visits just once.
 * @param {object} model @param {object} cursor @param {object} flow
 * @param {Function} [sample] @returns {object}
 */
function marksAt(model, cursor, flow, sample) {
  const participants = new Set(), past = new Map();
  const resolve = id => resolveEndpoint(model.index, id, model.collapsed).id;
  const r = cursor?.resolution, pos = cursor?.pos ?? -1;
  if (!r) return { marks: new Map(), participants, current: [], outside: [] };
  const failure = flow?.scenarios.find(s => s.id === r.scenarioId)?.failure;
  let failed;
  const beats = r.beats.map((indices, indexInPath) => indices.map(index => {
    const step = r.steps[index], link = connection(model, step);
    const ids = [link.from, link.to, link.edge].filter(Boolean);
    if (indexInPath <= pos) for (const id of ids) participants.add(id);
    if (failure?.step && step.id === failure.step) failed = link.to;
    return { ...link, step, ids };
  }));

  function frame(beat) {
    const marks = new Map(), current = [], outside = [];
    function mark(id) {
      if (!marks.has(id)) marks.set(id, { count: 0, ...past.get(id), outcomes: [], badges: [] });
      return marks.get(id);
    }
    // A measurement needs only changed rows. A real frame includes all history.
    if (sample) {
      for (const link of beats[beat - 1] ?? []) for (const id of link.ids) mark(id);
    } else {
      for (const id of past.keys()) mark(id);
      for (const id of failure?.affected ?? []) {
        const target = resolve(id) ?? model.byKey.get(id)?.key;
        if (target) mark(target).affected = true;
      }
    }
    if (failed) mark(failed).failure = failure.state;
    const state = beat < 0 ? r.initial : r.states[beat];
    for (const [id, text] of Object.entries(state?.badges ?? {})) {
      const target = resolve(id);
      if (target) mark(target).badges.push(text);
    }
    for (const input of flow?.inputs ?? []) {
      const target = resolve(input.target);
      if (!target || !Object.hasOwn(r.inputs, input.id)) continue;
      const value = r.inputs[input.id];
      // An off switch can mean "do not retry" or "no delay". It says
      // nothing about the availability of the node it controls.
      if (value === input.value || Array.isArray(value) && JSON.stringify(value) === JSON.stringify(input.value)) continue;
      const option = input.options?.find(o => o.value === value);
      (mark(target).inputs ??= []).push({ label: input.label, value, option: option?.label });
    }
    for (const link of beats[beat] ?? []) {
      const { step } = link;
      const failurePoint = failure?.step && step.id === failure.step;
      const packetStep = failurePoint || step.outcome === 'error'
        ? { ...step, outcome: 'error', reason: failurePoint && failure.cause || step.label } : step;
      for (const id of step.focus ?? []) participants.add(resolve(id));
      if (link.outside && (link.from || link.to)) outside.push(step.id);
      if (link.from) {
        if (link.to) mark(link.from).sender = true;
        else mark(link.from).active = true;
      }
      if (link.to) {
        const target = mark(link.to);
        target.active = true;
        if (link.local) {
          if (packetStep.outcome === 'error') (target.packets ??= []).push(packetStep);
          else (target.work ??= []).push(step.id);
        }
        if (step.outcome !== 'ok') target.outcomes.push(step);
      }
      if (link.edge) {
        mark(link.edge).active = true;
        mark(link.edge).outcomes.push(step);
      }
      if (link.from && link.to) {
        current.push({ ...link, step: packetStep });
        (mark(link.edge ?? link.to).packets ??= []).push(packetStep);
      }
    }
    return { marks, participants, current, outside };
  }

  if (sample) sample(frame(-1).marks);
  for (let beat = 0; beat < (sample ? beats.length : pos); beat++) {
    if (sample) sample(frame(beat).marks);
    for (const { step, ids } of beats[beat]) {
      if (step.outcome === 'skip') continue;
      for (const id of ids) past.set(id, { count: (past.get(id)?.count ?? 0) + 1, last: step.outcome });
    }
  }
  if (!sample) return frame(pos);
}

/** @param {object} link @param {object} geometry @returns {object} */
function travelPath(link, geometry) {
  if (link.edge) return geometry.paths.get(link.edge);
  const boxes = geometry.boxes;
  return route(boxes.get(link.from), boxes.get(link.to), obstaclesFor(boxes));
}

function short(text) {
  const chars = [...text];
  return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : text;
}

/** @param {object} step @param {object} ctx */
function packetBadge(step, ctx) {
  const picked = ctx.tx(step.reason ?? step.label);
  const text = picked.s.replace(/`([^`]+)`/g, '$1');
  const label = typeof (step.reason ?? step.label) === 'string' ? short(text) : { [picked.lang]: short(text) };
  return h('span', { class: 'vg-packet', dir: ctx.dir, title: picked.s,
    dataset: { vxStep: step.id, vxDocked: step.id, outcome: step.outcome } }, icon(step.outcome === 'error' ? 'cross' : step.kind), renderLabel(label, ctx));
}

/** Keep the destination slot in the measured row during travel.
 * @param {HTMLElement} layer @param {object} link @param {SVGPathElement} stroke
 * @param {object} ctx @param {HTMLElement} dock @param {object} scope
 */
function packet(layer, link, stroke, ctx, dock, scope) {
  const { step, reverse } = link;
  const pill = dock.cloneNode(true);
  dock.style.visibility = 'hidden';
  delete pill.dataset.vxDocked;
  pill.dataset.vxPacket = step.id;
  layer.append(pill);
  const length = stroke.getTotalLength();
  function update(t) {
    const progress = step.outcome === 'error' ? t * .5 : t;
    const p = stroke.getPointAtLength(length * (reverse ? 1 - progress : progress));
    pill.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
  }
  update(0);
  ctx.motion.tween({ scope, ms: 360,
    ease: t => t * t * (3 - 2 * t), update, done() {
      pill.remove();
      dock.style.visibility = '';
    } });
}

return { beatPlayer, marksAt, travelPath, packetBadge, packet };
})();

// engine/src/views/sequence/model.js
const __vx_56 = (function () {
const { expandedPaths } = __vx_47;
const { list, own } = __vx_29;
const { parseRich } = __vx_5;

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

// engine/src/views/compare/model.js
const __vx_57 = (function () {
const { landing } = __vx_46;
const { visibleModel } = __vx_53;

/** Project one playhead onto flow beats and zero-based frame/stage players.
 * @param {object[]} panes @param {number} g
 */
function compareModel(panes, g) {
  const counts = panes.map(p => p.resolution?.beats.length ?? p.count ?? 0);
  const count = Math.max(0, ...counts);
  const pos = Math.max(-1, Math.min(g, count - 1));
  let diverge = null;
  const positions = panes.map((pane, i) => {
    for (let j = 0; j < i; j++) {
      const other = panes[j];
      if (!pane.resolution || !other.resolution || !pane.flowId || pane.flowId !== other.flowId) continue;
      const { k } = landing(pane.resolution, other.resolution, pos);
      if (k < Math.max(counts[i], counts[j])) diverge = Math.min(diverge ?? k, k);
    }
    const last = counts[i] - 1;
    return { count: counts[i], pos: last < 0 ? -1 : Math.max(pane.resolution ? -1 : 0, Math.min(pos, last)),
      ended: last >= 0 && pos >= last };
  });
  return { count, pos, positions, diverge };
}

/** Preserve side membership independently of the union used for layout.
 * @param {object[]} graphs @param {string[]} [modified]
 */
function graphUnion(graphs, modified = []) {
  const sides = graphs.map(v => visibleModel(v, { collapsed: new Set() }));
  const nodes = new Map(), groups = new Map(), edges = new Map();
  const changed = new Set(modified);
  for (const side of sides) {
    for (const n of side.nodes) if (!nodes.has(n.id)) nodes.set(n.id, n);
    for (const g of side.groups) if (!groups.has(g.id)) groups.set(g.id, { ...g, nodes: [] });
    for (const e of side.edges) if (!edges.has(e.key)) edges.set(e.key, { ...e, id: e.key });
  }
  // A group can move between parents. Never introduce a cycle by combining
  // two individually valid forests. Membership is already on each node.
  for (const g of groups.values()) {
    const seen = new Set([g.id]);
    for (let p = g.parent; groups.has(p); p = groups.get(p).parent) {
      if (seen.has(p)) { delete g.parent; break; }
      seen.add(p);
    }
  }
  const union = visibleModel({ ...graphs[0], nodes: [...nodes.values()], groups: [...groups.values()],
    edges: [...edges.values()] }, { collapsed: new Set() });
  function status(type, id) {
    const has = side => type === 'edge' ? side.byKey.has(id) : side.index.nodes.has(id);
    if (sides.every(has)) return type === 'node' && changed.has(id) ? 'modified' : 'unchanged';
    if (sides.length !== 2) return 'only';
    return has(sides[0]) ? 'removed' : 'added';
  }
  return { union, sides, status };
}

return { compareModel, graphUnion };
})();

// engine/src/views/compare/panes.js
const __vx_58 = (function () {
const { h, svg, icon } = __vx_0;
const { hasSize } = __vx_45;
const { rovingTabindex } = __vx_1;
const { dataText, renderLabel } = __vx_7;
const { effectiveBasis, effectiveStatus, evidenceLabel } = __vx_34;
const { own } = __vx_29;
const { basisBadge, combinedEvidence, outcomeBadge, statusBadge } = __vx_39;
const { button } = __vx_44;
const { renderJson } = __vx_42;
const { caption } = __vx_50;
const { nodeFace } = __vx_51;
const { layout } = __vx_54;
const { intersects } = __vx_52;
const { marksAt, beatPlayer } = __vx_55;
const { participants } = __vx_56;
const { compareModel, graphUnion } = __vx_57;

// Measure the actual labels, marks and evidence before routing. For an
// aligned pair, each slot must fit the larger of its two controls.
function geometry(root, model, projections) {
  const nodes = new Map(), titles = new Map(), edgeLabels = new Map();
  const bin = h('div', { class: 'vc-world vc-sizing', 'aria-hidden': true });
  for (const { controls } of projections) bin.append(...controls.values());
  root.append(bin);
  for (const { controls } of projections) for (const [id, el] of controls) {
    const sizes = el.dataset.vxEdge ? edgeLabels : el.dataset.vxGroup ? titles : nodes;
    const prior = sizes.get(id);
    sizes.set(id, { width: Math.max(prior?.width ?? 0, el.offsetWidth + 1),
      height: Math.max(prior?.height ?? 0, el.offsetHeight + 1) });
  }
  bin.remove();
  return layout({ ...model, layout: { ...model.layout, rankGap: 24 } }, { nodes, titles, edgeLabels });
}

function place(box, bounds) {
  return { left: box.x - bounds.x + 'px', top: box.y - bounds.y + 'px',
    width: box.width + 'px', height: box.height + 'px' };
}

function arrow(path, edge, change) {
  const el = svg('g', { dataset: { vxEdgeLine: edge.key, vxChange: change } });
  const stroke = svg('path');
  stroke.setAttribute('d', path.d);
  el.append(stroke);
  function head(p, q) {
    const angle = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
    const tip = svg('path');
    tip.setAttribute('d', 'M-9 -5L0 0L-9 5');
    tip.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') rotate(' + angle + ')');
    el.append(tip);
  }
  if (!['relation', 'contains'].includes(edge.kind)) head(path.points.at(-1), path.points.at(-2));
  if (edge.bidir) head(path.points[0], path.points[1]);
  return el;
}

// Each child compares against the badge in its own header, falling back
// to the enclosing label when the header has none.
function paneEvidence(host, pane, sides = []) {
  const { doc, ctx } = host;
  const { def, cursor } = pane;
  const flow = own(doc.flows, def.flow);
  const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
  const basis = effectiveBasis(doc, { flow, scenario, view: def });
  const items = [];
  if (!basis) {
    for (const side of sides) items.push(...side.nodes, ...side.edges);
    if (def.type === 'sequence') {
      for (const lane of participants(def, flow, doc.entities)) items.push(lane.entity);
    }
    if (cursor?.resolution) items.push(...cursor.resolution.steps);
    if (def.spans || def.stages) items.push(...(def.spans ?? def.stages));
  }
  const label = evidenceLabel({ basis, enclosing: ctx.evidence,
    statuses: items.map(item => effectiveStatus(item, doc, basis)) });
  return { ctx: { ...ctx, basis, evidence: label ?? ctx.evidence },
    badge: basis ? basisBadge(label, ctx) : statusBadge(label, ctx) };
}

// Compact graph projection. Empty slots have no control, label or selection
// target. Both projections and the overlay use the same world coordinates.
function graphControls(host, family, side, evidence, overlay, flow) {
  const { actions, t, tx, doc } = host;
  const { ctx } = evidence;
  const changeView = host.viewDef.type === 'changes';
  const controls = new Map();
  const declarations = new Map((doc.legend ?? []).map(item => [item.key, item]));
  const refs = item => item.from ? item.refs : own(doc.entities, item.id)?.refs;
  function status(type, id) {
    if (type === 'group' || overlay && overlay !== 'both') return 'unchanged';
    const change = family.status(type, id);
    return !overlay && !changeView && change !== 'unchanged' ? 'only' : change;
  }
  function mark(value) {
    if (value === 'unchanged') return null;
    const word = value === 'only' ? t('compare.only') : t('mark.' + value);
    return h('span', { class: 'vc-mark', title: word }, icon(value === 'only' ? 'plus' : value), word);
  }
  function control(type, id, item) {
    const change = status(type, id);
    const label = item.name ?? item.label;
    const name = label ? tx(label).s : item.from + ' → ' + item.to;
    const key = type === 'node' ? 'entity' : type;
    const data = type === 'node' ? { vxNode: id } : type === 'group' ? { vxGroup: id } : { vxEdge: id };
    const custom = declarations.get(item.kind);
    const face = type === 'node' && nodeFace(item, custom, custom?.label ?? t('graph.' + item.kind), ctx);
    const marker = mark(change);
    const members = overlay === 'both' ? family.sides.map(s =>
      type === 'node' ? s.index.nodes.get(id) : s.byKey.get(id)).filter(Boolean) : [item];
    const claim = type === 'group' ? { badges: [] } : combinedEvidence(members, ctx, refs);
    const el = button('pane-select', name, () => actions.select({ type: key, id }), {
      class: face ? 'vc-node vg-node' : 'vc-' + type, dir: ctx.dir,
      dataset: { vxAction: 'pane-select', ...data, vxChange: change, vxStatus: claim.status ?? '', hue: face?.hue }
    }, face?.tile, face?.copy ?? (label ? h('span', { class: 'vc-name' }, renderLabel(label, ctx)) : icon('arrow')),
    ...claim.badges, marker, flow && h('span', { class: 'vc-badges' }));
    if (marker) el.setAttribute('aria-label', name + ' · ' + marker.textContent);
    controls.set(id, el);
  }
  for (const g of side.groups) control('group', g.id, g);
  for (const node of side.nodes) control('node', node.id, node);
  for (const edge of side.edges) control('edge', edge.key, edge);
  return { side, controls, evidence, flow };
}

function compactGraph(host, projection, graph, overlay, related) {
  const { ctx } = host;
  const { bounds, boxes, paths } = graph;
  const { side, controls, flow } = projection;
  const world = h('div', { class: 'vc-world', dir: 'ltr', style: {
    width: bounds.width + 'px', height: bounds.height + 'px'
  } });
  const layer = svg('svg', { class: 'vc-links', 'aria-hidden': true });
  layer.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
  const links = new Map();
  function add(id, rect) {
    const el = controls.get(id);
    Object.assign(el.style, place(rect, bounds));
    world.append(el);
  }
  for (const g of side.groups) {
    const box = boxes.get(g.id);
    if (!box) continue;
    world.append(h('div', { class: 'vc-boundary', style: place(box, bounds) }));
    add(g.id, { ...box, height: box.title });
  }
  world.append(layer);
  for (const edge of side.edges) {
    const path = paths.get(edge.key);
    if (!path) continue;
    const line = arrow(path, edge, controls.get(edge.key).dataset.vxChange);
    links.set(edge.key, line);
    layer.append(line);
    if (path.label) add(edge.key, path.label);
  }
  for (const [id, box] of boxes) {
    if (box.expanded) continue;
    const node = side.index.nodes.get(id);
    if (node) add(id, box);
    else if (!overlay) world.append(h('div', { class: 'vc-ghost', 'aria-hidden': true, style: place(box, bounds) }));
  }
  const ordered = [...controls.values()].sort((a, b) =>
    parseFloat(a.style.top) - parseFloat(b.style.top) || parseFloat(a.style.left) - parseFloat(b.style.left));
  const dispose = rovingTabindex(ordered);
  let focus = [], cursor;
  function draw() {
    const { marks } = marksAt(side, cursor, flow);
    const selected = host.selection;
    const nodes = selected?.type === 'file' && related?.(selected.id);
    for (const [id, el] of controls) {
      const mark = marks.get(id);
      const active = !!(mark?.active || mark?.sender);
      const pressed = selected?.type === 'entity' ? (side.index.covers.get(selected.id) ?? selected.id) === id :
        nodes ? nodes.has(id) : selected?.id === id;
      el.setAttribute('aria-pressed', String(pressed));
      el.dataset.vxActive = String(active);
      el.dataset.vxFocus = String(focus.includes(id));
      el.dataset.vxVisited = String(!!mark?.count);
      if (links.has(id)) links.get(id).dataset.vxActive = String(active);
      const badges = el.querySelector('.vc-badges');
      if (badges) {
        badges.replaceChildren(...(mark?.badges ?? []).map(v => renderLabel(v, ctx)),
          ...(mark?.outcomes ?? []).map(step => icon(step.outcome)));
        badges.title = (mark?.badges ?? []).map(v => ctx.tx(v).s).join(' · ');
      }
    }
  }
  return {
    mount(el) { el.append(world); },
    update(changed, current) { cursor = current; draw(); },
    focus(ids) { focus = ids; draw(); },
    focusOrder: () => [...controls.keys()],
    reveal(id) {
      const el = controls.get(side.index.covers.get(id) ?? id);
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return el?.getBoundingClientRect();
    },
    describe({ id, type }) {
      const item = type === 'edge' ? side.byKey.get(id) : type === 'group' && side.index.groups.get(id);
      if (!item) return null;
      return { title: item.label ?? id, kind: item.kind, note: item.text ?? item.summary,
        status: item.status, refs: item.refs };
    },
    selfCheck() {
      const findings = [], cards = [];
      for (const [id, box] of boxes) {
        if (box.expanded || !controls.has(id)) continue;
        for (const [other, rect] of cards) if (intersects(box, rect, -2)) {
          findings.push({ type: 'overlap', view: host.viewDef.id, ids: [id, other], note: 'Overlapping graph nodes' });
        }
        cards.push([id, box]);
      }
      return findings;
    },
    unmount: dispose
  };
}

function paneHeader(host, pane, ended) {
  const { ctx, tx, doc } = host;
  const { def, cursor, values } = pane;
  const flow = own(doc.flows, def.flow);
  const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
  const head = h('header', { class: 'vc-header' }, h('strong', null, renderLabel(pane.title(), ctx)),
    pane.evidence.badge);
  if (scenario) head.append(h('div', { class: 'vc-scenario', dataset: { vxOutcome: scenario.outcome, vxEnded: ended } },
    ended ? outcomeBadge(scenario.outcome, ctx) : icon(scenario.outcome), renderLabel(scenario.title, ctx)));
  for (const [key, value] of Object.entries(values ?? {})) {
    const input = (flow?.inputs ?? def.inputs ?? def.params)?.find(item => item.id === key);
    const option = input?.options?.find(o => o.value === value);
    const title = input?.label ?? key;
    if (value && typeof value === 'object') head.append(renderJson({ title, value }, ctx));
    else head.append(h('span', { class: 'vx-chip' }, renderLabel(title, ctx), ' ',
      dataText(option ? tx(option.label).s : JSON.stringify(value), ctx)));
  }
  return head;
}

function footer(host, pane, position) {
  const { doc, viewDef, actions } = host;
  const { cursor, def } = pane;
  const { pos, count } = position;
  if (!count) return;
  if (!cursor?.resolution) {
    pane.foot.replaceChildren(h('bdi', { dir: 'ltr' }, pos + 1, ' / ', count));
    return;
  }
  const flow = own(doc.flows, def.flow);
  const state = { doc, viewId: viewDef.id, paneKeys: [pane.key] };
  const current = { kind: 'flow', flow, flowId: def.flow, key: cursor.key, scenarioId: cursor.scenarioId,
    inputs: cursor.inputs, mode: cursor.mode, resolution: cursor.resolution, pos };
  const ui = { ctx: pane.evidence.ctx, actions: { ...actions, select: ({ sel }) => actions.select(sel),
    steps: () => actions.setOverlay('steps'), pickScenario: ({ key, scenario }) => actions.pickScenario(key, scenario) } };
  const line = caption(state, current, ui);
  if (pos < 0) line.prepend(h('bdi', { class: 'vx-counter', dir: 'ltr' }, '0 / ', count, ' '));
  pane.foot.replaceChildren(line);
}

/** Shared stage for compare panes and before/after graph sides.
 * @param {object} host @param {object[]} panes @param {object} options
 */
function createPanes(host, panes, options) {
  const { actions, viewDef: view, ctx, t, tx } = host;
  const graphs = panes.filter(p => p.def.type === 'graph');
  const family = graphs.length && graphUnion(graphs.map(p => p.def), view.modified);
  const stream = host.mode === 'full';
  const global = stream && host.cursor(view.id);
  const modes = [];
  if (panes.length) modes.push('side');
  if (graphs.length === 2 && panes.length === 2) modes.push('overlay');
  if (options.files) modes.push('files');
  let mode = global?.paneMode ?? modes[0], overlay = 'both', tab = 0, root, content, controls, instances = [], focus = [];
  const phone = () => root.ownerDocument.documentElement.clientWidth < 760;
  let cursorIndex = 0;
  for (const [i, pane] of panes.entries()) {
    pane.hue ??= ['blue', 'purple', 'teal', 'orange'][i];
    if (stream && (pane.def.flow || pane.def.type === 'timeline' || pane.def.stages)) {
      pane.cursor = host.cursor(pane.key);
      pane.index = cursorIndex++;
    }
  }

  function projection() {
    return compareModel(panes.map(p => ({ flowId: p.def.flow, resolution: p.cursor?.resolution,
      count: p.instance?.player?.()?.count })), global?.pos ?? -1);
  }

  function switchTo(next, filter = 'both') {
    mode = next;
    overlay = filter;
    render();
    if (stream) actions.setPaneMode(mode);
    const key = next === 'overlay' ? filter : next;
    controls.querySelector('[data-vx-mode="' + key + '"]')?.focus({ preventScroll: true });
  }

  function modeButton(name, active, change, label) {
    return button('mode-' + name, tx(label).s, change, { 'aria-pressed': active,
      dataset: { vxAction: 'mode-' + name, vxMode: name } }, renderLabel(label, ctx));
  }

  function selectTab(i) {
    tab = i;
    for (const [n, p] of panes.entries()) {
      p.el.dataset.vxCurrent = String(n === i);
      p.tab?.setAttribute('aria-pressed', String(n === i));
    }
    if (panes[i].index !== undefined) actions.setFocusPane(panes[i].index);
    const pane = panes[i];
    pane.instance.update(new Set(['size']), pane.def.type === 'graph' ? pane.cursor : undefined);
  }

  function dispose() {
    for (const instance of instances) instance.unmount();
    for (const pane of panes) pane.instance = null;
    instances = [];
  }

  function render() {
    // A changes view can itself be inside a hidden comparison tab.
    // Its sizing bin must be measurable before graph geometry is built.
    if (!hasSize(root)) return;
    dispose();
    content.replaceChildren();
    controls.replaceChildren();
    root.dataset.vxMode = mode;
    if (modes.length > 1) for (const key of modes) {
      controls.append(modeButton(key, key === mode, () => switchTo(key), t('changes.' + key)));
    }
    if (mode === 'files') {
      const files = options.files();
      instances.push(files);
      files.mount(content);
    } else if (mode === 'overlay') {
      const filters = h('div', { class: 'vx-choices' });
      for (const [i, key] of ['both', 'before', 'after'].entries()) {
        filters.append(modeButton(key, key === overlay, () => switchTo('overlay', key),
          i ? panes[i - 1].title() : t('changes.both')));
      }
      controls.append(filters);
      const projections = [family.union, ...family.sides].map((side, i) => {
        const evidence = i ? paneEvidence(host, graphs[i - 1], [side]) :
          paneEvidence(host, { def: view }, family.sides);
        return graphControls(host, family, side, evidence, ['both', 'before', 'after'][i]);
      });
      const projection = projections[overlay === 'both' ? 0 : overlay === 'before' ? 1 : 2];
      if (projection.evidence.badge) controls.append(projection.evidence.badge);
      const instance = compactGraph(host, projection, geometry(root, family.union, projections), overlay, options.related);
      instances.push(instance);
      instance.mount(content);
      instance.update(new Set());
    } else {
      const projections = graphs.map((pane, i) => {
        pane.evidence = paneEvidence(host, pane, [family.sides[i]]);
        pane.graph = graphControls(host, family, family.sides[i], pane.evidence, null, own(host.doc.flows, pane.def.flow));
        return pane.graph;
      });
      const aligned = family && view.align !== false && geometry(root, family.union, projections);
      const tabs = h('div', { class: 'vc-tabs' });
      if (panes.length > 2) controls.append(tabs);
      for (const [i, p] of panes.entries()) {
        if (!p.graph) p.evidence = paneEvidence(host, p);
        const body = h('div', { class: 'vc-body', dataset: { vxView: p.def.id } });
        p.foot = h('footer', { class: 'vx-pane-caption' });
        p.el = h('section', { class: 'vc-pane', style: { '--vc-hue': 'var(--' + p.hue + '-ink)' },
          dataset: { vxPane: i, vxCurrent: tab === i, vxHue: p.hue },
          onpointerdown: () => { if (p.index !== undefined) actions.setFocusPane(p.index); }
        }, paneHeader(host, p, false), body, p.foot);
        content.append(p.el);
        if (panes.length > 2) {
          p.tab = button('pane-tab', tx(p.title()).s, () => selectTab(i),
            { 'aria-pressed': i === tab }, renderLabel(p.title(), ctx));
          tabs.append(p.tab);
        }
        if (p.graph) {
          const graph = aligned || geometry(root, p.graph.side, [p.graph]);
          p.instance = compactGraph(host, p.graph, graph, null, options.related);
        } else p.instance = options.child(p);
        instances.push(p.instance);
        p.instance.mount(body);
      }
      update(new Set());
    }
    for (const instance of instances) instance.focus?.(focus);
  }

  function update(changed) {
    if (!instances.length || changed.has('lang') || changed.has('cursor')) return render();
    if (mode !== 'side') {
      for (const instance of instances) instance.update(changed);
      return;
    }
    const { positions } = projection();
    const minimum = Math.max(0, ...panes.map(p => p.instance.minimumWidth?.() ?? 0));
    if (content.clientWidth) content.classList.toggle('vc-stacked', minimum > 0 &&
      (minimum + 2) * panes.length + 12 * (panes.length - 1) > content.clientWidth);
    for (const [i, p] of panes.entries()) {
      if (p.graph) p.instance.update(changed, p.cursor);
      else if (changed.size) p.instance.update(changed);
      p.el.firstElementChild.replaceWith(paneHeader(host, p, positions[i].ended));
      footer(host, p, positions[i]);
    }
  }

  function player() {
    if (!stream || mode !== 'side' || !instances.length) return null;
    const players = panes.map(p => p.cursor?.resolution ? beatPlayer(p.cursor, host) : p.instance.player?.()).filter(Boolean);
    const { count, pos, diverge } = projection();
    if (!count) return null;
    const order = ['error', 'retry', 'wait', 'warn', 'skip', 'info', 'ok'];
    return { kind: 'beats', key: view.id, count, pos, minPos: -1, diverge, fork: null,
      beats: players.find(p => p.count === count).beats,
      get marks() {
        return Array.from({ length: count }, (_, i) => {
          const marks = players.map(p => p.marks[i]).filter(Boolean);
          return { outcome: order.find(o => marks.some(m => m.outcome === o)) ?? 'ok',
            label: marks.map(m => m.label).join(' · ') };
        });
      },
      ms: i => Math.max(...players.filter(p => p.count > i).map(p => p.ms(i))),
      seek: actions.seek
    };
  }

  return {
    mount(el) {
      controls = h('nav', { class: 'vc-tools' });
      content = h('div', { class: 'vc-content' });
      root = h('div', { class: 'vc-stage vx-scroll-stage', dataset: { vxPanes: panes.length } }, controls, content);
      el.append(root);
      render();
    },
    update, player,
    focus(ids) { focus = ids; for (const instance of instances) instance.focus?.(ids); },
    focusOrder: () => [...new Set(instances.flatMap(v => v.focusOrder?.() ?? []))],
    describe(sel) { return options.describe?.(sel) ?? instances.map(v => v.describe?.(sel)).find(Boolean); },
    reveal(id) {
      if (!hasSize(root)) return null;
      if (options.related?.(id) && host.selection?.type === 'file' && mode !== 'files') {
        mode = 'files';
        render();
      }
      if (mode === 'side' && panes.length > 2 && phone()) {
        const found = panes.findIndex(p => p.instance.focusOrder?.().includes(id));
        if (found >= 0 && !panes[tab].instance.focusOrder?.().includes(id)) selectTab(found);
      }
      for (const [i, instance] of instances.entries()) {
        if (mode === 'side' && !hasSize(panes[i].el)) continue;
        const rect = instance.reveal?.(id);
        if (rect) return rect;
      }
      return null;
    },
    selfCheck() {
      const findings = host.checkDom(root);
      for (const instance of instances) {
        const pane = panes.find(p => p.instance === instance);
        if (!pane || pane.el.getClientRects().length) findings.push(...(instance.selfCheck?.() ?? []));
      }
      return findings;
    },
    unmount() { dispose(); root.remove(); }
  };
}

return { createPanes };
})();

// engine/src/views/changes/model.js
const __vx_59 = (function () {
const { list, own } = __vx_29;
const { MAX_DIFF_LINES, MAX_DIFF_BYTES, MAX_SOURCE_LINE } = __vx_2;

/** @param {number} index */
function fileId(index) {
  return 'file.' + (index + 1);
}

/** An absent Git result must never turn an authored patch into Git evidence.
 * @param {object} view @param {object} rendered
 */
function filesFor(view, rendered) {
  return list(view.git ? own(rendered?.diffs, view.id)?.files : view.files);
}

function notesOf(view) {
  const notes = [view.summary, view.why];
  for (const block of view.notes ?? []) {
    if (typeof block === 'string' || !block.t) notes.push(block);
    if (block.t === 'p' || block.t === 'callout') notes.push(block.text);
    if (block.t === 'list' || block.t === 'steps') notes.push(...block.items);
  }
  for (const row of view.behavior ?? []) notes.push(row.before, row.after);
  for (const impact of view.impacts ?? []) notes.push(impact.text);
  return notes.filter(Boolean);
}

// Backticked path:line references use the new side (the old side for
// deletions and old names). An explicit minus always requests the old side.
function noteLinks(notes, files) {
  const paths = new Map();
  for (const file of files) {
    for (const key of new Set([file.path, file.oldPath])) {
      if (key) paths.set(key, paths.has(key) ? null : file);
    }
  }
  const result = [];
  for (const text of notes) {
    const refs = new Map();
    for (const s of typeof text === 'string' ? [text] : Object.values(text)) {
      for (const [, path, sign, n] of s.matchAll(/`([^`\n]+?)(?::|#L)([+-]?)(\d+)`/g)) {
        const file = paths.get(path);
        if (!file) continue;
        const old = sign === '-' || !sign && (path === file.oldPath || file.status === 'deleted');
        const anchor = (old ? '-' : '+') + Number(n);
        const hunk = file.lines.get(anchor);
        if (hunk != null) refs.set(file.id + anchor, { file: file.id, hunk, path, anchor });
      }
    }
    if (refs.size) result.push({ text, links: [...refs.values()] });
  }
  return result;
}

/** Only index lines that can actually be displayed. Keep recorded statistics
 * (including those for withheld and cut patches) separate from visible rows.
 * @param {object} view @param {object} rendered @param {object} [entities]
 */
function changesModel(view, rendered, entities = {}) {
  const diff = view.git && own(rendered?.diffs, view.id);
  const encoder = new TextEncoder();
  const byPath = new Map();
  for (const id of new Set([...(view.before?.nodes ?? []), ...(view.after?.nodes ?? [])].map(n => n.id ?? n))) {
    for (const path of own(entities, id)?.files ?? []) {
      if (!byPath.has(path)) byPath.set(path, new Set());
      byPath.get(path).add(id);
    }
  }
  let bytes = MAX_DIFF_BYTES;
  const files = filesFor(view, rendered).map((file, i) => {
    const withheld = !!file.withheld || file.skipped === 'denied';
    const lines = new Map(), hunks = [];
    const nodes = new Set([...(byPath.get(file.path) ?? []), ...(byPath.get(file.oldPath) ?? [])]);
    let added = 0, removed = 0, count = 0, truncated = !!file.truncated, plain = false;
    if (!withheld && !file.skipped && !file.binary) {
      outer: for (const hunk of file.hunks ?? []) {
        bytes -= encoder.encode(hunk.header).length + 1;
        if (bytes < 0) { truncated = true; break; }
        const index = hunks.length, body = [];
        hunks.push({ header: hunk.header, lines: body });
        for (const line of hunk.lines) {
          bytes -= encoder.encode(line.s).length + 2;
          if (bytes < 0 || ++count > MAX_DIFF_LINES) { truncated = true; break outer; }
          if (line.t === '+') added++;
          if (line.t === '-') removed++;
          if (line.s.length > MAX_SOURCE_LINE) plain = true;
          if (line.old != null && line.t !== '+') lines.set('-' + line.old, index);
          if (line.new != null && line.t !== '-') lines.set('+' + line.new, index);
          body.push(line);
        }
      }
    }
    const stats = file.stats ?? { added, removed };
    return { ...file, id: fileId(i), nodes, lines, stats, withheld, truncated, hunks, lang: plain ? 'text' : file.lang };
  });
  const totals = { added: 0, removed: 0 };
  for (const { stats } of files) {
    totals.added += stats.added;
    totals.removed += stats.removed;
  }
  return { files, totals, mode: diff?.mode, base: diff?.base, head: diff?.head,
    scope: diff?.scope, missing: !!view.git && !diff, notes: noteLinks(notesOf(view), files) };
}

/** Bound the DOM and tokenizer cost even for a single very long hunk.
 * Each page starts with the original header, including continuations.
 * @param {object[]} rows @param {number} [limit]
 */
function diffPages(rows, limit = 80) {
  const pages = [];
  let page, header, hunk = -1;
  for (const row of rows) {
    if (row.header !== undefined) {
      header = row;
      hunk++;
    }
    if (!page || page.rows.length >= limit || row.header !== undefined && page.rows.length === limit - 1) {
      page = { rows: [], first: hunk, last: hunk };
      pages.push(page);
      if (row !== header) page.rows.push(header);
    }
    page.last = hunk;
    page.rows.push(row);
  }
  return pages;
}

return { fileId, filesFor, changesModel, diffPages };
})();

// engine/src/views/changes/view.js
const __vx_60 = (function () {
const { h, icon } = __vx_0;
const { dataText, plainText, renderLabel, renderLink, renderRich, sentence, visibleText } = __vx_7;
const { rovingTabindex } = __vx_1;
const { GRAMMAR_BY_LANG, LANG_BY_EXT } = __vx_8;
const { diffModel, renderDiffModel } = __vx_38;
const { renderBlock } = __vx_43;
const { itemBadge } = __vx_39;
const { button } = __vx_44;
const { createPanes } = __vx_58;
const { changesModel, diffPages } = __vx_59;

const filesPerPage = 60;

function literal(value, ctx) {
  return h('bdi', { dir: 'ltr' }, ...visibleText(value, ctx));
}

function counts(stats) {
  return h('span', { class: 'vd-counts', dir: 'ltr' },
    h('bdi', { dir: 'ltr' }, '+' + stats.added), h('bdi', { dir: 'ltr' }, '−' + stats.removed));
}

function status(file, ctx) {
  const key = file.status;
  return ctx.t((key === 'deleted' || key === 'renamed' ? 'changes.' : 'mark.') + key);
}

function origin(model, view, ctx) {
  const { t } = ctx;
  const { mode, scope, base, head } = model;
  const info = h('header', { class: 'vd-origin' });
  if (!mode) {
    info.append(t(model.missing ? 'changes.missing' : 'changes.author'));
    return info;
  }
  const revision = (id, name) => id ? h('bdi', { dir: 'ltr', title: id }, id.slice(0, 12)) :
    h('bdi', { dir: ctx.dir }, t('changes.' + name));
  info.append(h('strong', { dataset: { vxGit: mode } }, t('changes.git'), ' · ', t('changes.' + mode)),
    h('span', { class: 'vd-range', dir: 'ltr' }, revision(base, mode === 'unstaged' ? 'index' : 'initial'),
      icon('arrow'), revision(head, mode === 'staged' ? 'index' : 'tree')));
  if (mode === 'range' && !head) info.append(t('changes.tracked'));
  const pr = view.git.pr;
  if (pr) {
    const label = h('span', null, t('changes.pr'), pr.number && ' #' + pr.number,
      pr.title && ' · ', pr.title && dataText(pr.title, ctx));
    info.append(pr.url ? renderLink(pr.url, label, ctx, true) : label);
  }
  info.append(sentence('changes.scope', { m: scope.shown, n: scope.changed }, ctx), counts(model.totals));
  return info;
}

function linkButton(link, open, ctx) {
  const title = ctx.t('changes.open') + ' · ' + plainText(link.path, true) + ':' + link.anchor;
  return button('hunk', title, () => open(link), {
    dataset: { vxAction: 'hunk', vxTarget: link.file, vxHunkIndex: link.hunk }
  }, icon('file'), literal(link.path + ':' + link.anchor, ctx));
}

function linkedNotes(notes, open, ctx) {
  const group = h('section', { class: 'vd-notes' }, h('strong', null, ctx.t('changes.notes')));
  for (const note of notes) {
    group.append(h('div', null, renderRich(note.text, ctx),
      ...note.links.map(link => linkButton(link, open, ctx))));
  }
  return group;
}

function filesView(host, model, state, open) {
  const { doc, ctx, t, actions, viewDef: view } = host;
  const { files } = model;
  const root = h('section', { class: 'vd-files', dataset: { vxFiles: '' } });
  const list = h('nav', { class: 'vd-list', 'aria-label': t('changes.files') });
  const detail = h('article', { class: 'vd-detail' });
  const items = new Map();
  let stop, current;
  const selected = () => host.selection?.type === 'file' ? host.selection.id : null;

  function choose(id) {
    state.page = 0;
    state.anchor = null;
    actions.select({ type: 'file', id });
  }

  function renderList(offset) {
    stop?.();
    items.clear();
    list.replaceChildren();
    const entity = host.selection?.type === 'entity' ? host.selection.id : null;
    if (entity) {
      list.append(button('clear-files', t('changes.clear'), () => actions.select(null), {}, icon('close'),
        renderLabel(doc.entities?.[entity]?.name ?? entity, ctx), t('changes.clear')));
    }
    const shown = entity ? files.filter(f => f.nodes.has(entity)) : files;
    current = shown.find(f => f.id === selected()) ?? shown[0];
    const index = shown.indexOf(current);
    const start = offset ?? Math.max(0, index - index % filesPerPage);
    const end = start + filesPerPage;
    function jump(n) {
      renderList(n);
      items.get(shown[n].id)?.focus();
    }
    if (start) list.append(button('previous-files', t('changes.prevFiles'), () => jump(start - filesPerPage)));
    for (const file of shown.slice(start, end)) {
      const mark = file.status === 'deleted' ? 'removed' : file.status === 'renamed' ? 'transformed' : file.status;
      const label = status(file, ctx);
      const flags = ['withheld', 'untracked', 'binary', 'truncated'].filter(key => file[key]);
      if (file.skipped && !file.withheld) flags.push('skipped');
      const control = button('file', label + ' · ' + plainText(file.path, true), () => choose(file.id), {
        class: 'vx-button vd-file', 'aria-pressed': current === file,
        dataset: { vxAction: 'file', vxFile: file.id, vxFileStatus: file.status }
      }, h('span', { class: 'vd-path', dir: 'ltr' }, file.oldPath && literal(file.oldPath, ctx),
        file.oldPath && icon('arrow'), literal(file.path, ctx)),
      h('span', { class: 'vd-status' }, icon(mark), label), counts(file.stats),
      ...flags.map(key => h('span', { class: 'vx-chip', dataset: { vxFlag: key } }, t('changes.' + key))));
      list.append(control);
      items.set(file.id, control);
    }
    if (end < shown.length) list.append(button('more-files', t('changes.nextFiles'), () => jump(end)));
    if (items.size) stop = rovingTabindex([...items.values()], index - start);
  }

  function drawDiff() {
    detail.replaceChildren();
    if (!current) {
      detail.append(h('p', null, t('changes.empty')));
      return;
    }
    const patch = diffModel(current, state.layout);
    const pages = diffPages(patch.rows);
    const anchor = state.anchor?.file === current.id ? state.anchor : null;
    if (anchor) {
      const n = Number(anchor.anchor.slice(1));
      const old = anchor.anchor.startsWith('-');
      const page = pages.findIndex(p => p.first <= anchor.hunk && p.last >= anchor.hunk &&
        p.rows.some(r => old ? (r.left ?? r).old === n : (r.right ?? r).new === n));
      if (page >= 0) state.page = page;
    }
    const index = Math.min(state.page, Math.max(0, pages.length - 1));
    const page = pages[index];
    const toolbar = h('div', { class: 'vx-choices' });
    function switchDiff(layout, number, action) {
      if (layout === state.layout) state.anchor = null;
      state.layout = layout;
      state.page = number;
      drawDiff();
      const next = detail.querySelector('[data-vx-action="' + action + '"]:enabled');
      (next ?? detail.querySelector('button'))?.focus({ preventScroll: true });
    }
    if (page) {
      for (const key of ['unified', 'side-by-side']) {
        const action = 'diff-' + key;
        toolbar.append(button(action, t(key === 'unified' ? 'changes.unified' : 'changes.side'),
          () => { if (key !== state.layout) switchDiff(key, 0, action); }, { 'aria-pressed': state.layout === key }));
      }
      if (pages.length > 1) toolbar.append(
        button('diff-prev', t('changes.previous'), () => switchDiff(state.layout, index - 1, 'diff-prev'),
          { disabled: !index }, icon('prev')),
        sentence('changes.page', { i: index + 1, n: pages.length }, ctx),
        button('diff-next', t('changes.next'), () => switchDiff(state.layout, index + 1, 'diff-next'),
          { disabled: index === pages.length - 1 }, icon('next')));
    }
    for (const id of current.nodes) {
      const name = doc.entities[id].name;
      toolbar.append(button('file-node', ctx.tx(name).s, () => actions.select({ type: 'entity', id }),
        { dataset: { vxAction: 'file-node', vxNode: id }, 'aria-pressed': selected() === current.id },
        renderLabel(name, ctx)));
    }
    const rendered = renderDiffModel({ ...patch, rows: page?.rows ?? [] }, ctx);
    const lang = patch.lang ?? LANG_BY_EXT.get(patch.path.match(/\.[^./]+$/)?.[0].toLowerCase());
    if (page && lang !== 'clike' && GRAMMAR_BY_LANG.get(lang) === 'clike') toolbar.append(t('origin.approx'));
    let hunk = page?.first;
    for (const header of rendered.querySelectorAll('.vx-hunk')) {
      header.dataset.vxHunk = String(hunk);
      header.tabIndex = -1;
      header.dataset.vxActive = String(hunk++ === anchor?.hunk);
    }
    const scroll = rendered.querySelector('.vx-scroll');
    if (scroll) scroll.tabIndex = 0;
    detail.append(toolbar, rendered);
    if (!page && !current.withheld && !current.binary) {
      detail.append(h('p', null, t(current.skipped ? 'changes.skipped' : 'changes.none')));
    }
    if (model.notes.length) detail.append(linkedNotes(model.notes, open, ctx));
    detail.scrollTop = 0;
  }

  function update(changed) {
    if (!changed.has('selection')) return;
    if (selected() !== state.anchor?.file) state.anchor = null;
    if (selected() !== current?.id) state.page = 0;
    renderList();
    drawDiff();
  }

  return {
    mount(el) {
      root.append(origin(model, view, ctx), h('div', { class: 'vd-browser' }, list, detail));
      el.append(root);
      renderList();
      drawDiff();
    },
    update,
    reveal(id) {
      const item = items.get(id);
      const hunk = detail.querySelector('[data-vx-hunk][data-vx-active="true"]');
      const target = hunk ?? item;
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      target?.focus({ preventScroll: true });
      return target?.getBoundingClientRect();
    },
    focus(ids) {
      for (const [id, el] of items) el.classList.toggle('vx-highlight', ids.includes(id));
    },
    focusOrder: () => [...items.keys()],
    unmount() { stop?.(); root.remove(); }
  };
}

function panels(host, model, open) {
  const { viewDef: view, t, doc } = host;
  const section = (id, order, render) => ({ id, tab: 'doc', title: t('changes.' + id), order, render });
  return [
    section('summary', 10, (el, ctx) => {
      if (view.summary) el.append(renderRich(view.summary, ctx));
      if (view.why) el.append(h('h4', null, t('changes.why')), renderRich(view.why, ctx));
      for (const row of view.behavior ?? []) {
        const block = h('article', { class: 'vx-card' }, h('strong', null, renderLabel(row.topic, ctx)),
          itemBadge(row.status, ctx));
        for (const key of ['before', 'after']) block.append(h('h4', null,
          renderLabel(view.labels?.[key] ?? t('diff.' + key), ctx)), renderRich(row[key], ctx));
        el.append(block);
      }
      for (const note of model.notes) for (const link of note.links) el.append(linkButton(link, open, ctx));
    }),
    section('impact', 20, (el, ctx) => {
      for (const item of view.impacts ?? []) {
        const id = item.entity;
        if (id) {
          const name = doc.entities?.[id]?.name ?? id;
          el.append(button('impact', ctx.tx(name).s, () => host.actions.select({ type: 'entity', id }),
            {}, renderLabel(name, ctx)));
        }
        if (item.risk) el.append(h('span', { class: 'vx-chip' }, t('changes.' + item.risk)));
        el.append(h('div', null, itemBadge(item.status, ctx), renderRich(item.text, ctx)));
      }
      if (view.regressions?.length) el.append(h('h4', null, t('changes.regressions')),
        renderBlock({ t: 'list', items: view.regressions }, ctx));
    }),
    section('verify', 30, (el, ctx) => {
      if (view.verify?.length) el.append(renderBlock({ t: 'steps', items: view.verify }, ctx,
        'views[' + doc.views.indexOf(view) + '].verify'));
    })
  ];
}

function create(host) {
  const { doc, viewDef: view, t, ctx } = host;
  const model = changesModel(view, doc.rendered, doc.entities);
  const index = new Map(model.files.map(f => [f.id, f]));
  const state = { layout: 'unified', page: 0, anchor: null };
  const open = link => {
    state.anchor = link;
    host.actions.select({ type: 'file', id: link.file });
  };
  const panes = view.before && view.after ? ['before', 'after'].map(name => ({
    def: { ...view[name], type: 'graph', id: view.id + '.' + name, layout: view.layout, basis: view.basis },
    title: () => view.labels?.[name] ?? t('diff.' + name), key: view.id + '#' + name
  })) : [];
  const stage = createPanes(host, panes, {
    files: (view.files || view.git) && (() => filesView(host, model, state, open)),
    related: id => index.get(id)?.nodes,
    describe(sel) {
      const file = sel.type === 'file' && index.get(sel.id);
      if (!file) return null;
      const chips = [...file.nodes].map(id => ({ label: doc.entities[id].name, action: { type: 'entity', id } }));
      return { title: plainText(file.path, true), kind: 'file', kindLabel: status(file, ctx),
        sections: chips.length ? [{ title: t('changes.nodes'), chips }] : [] };
    }
  });
  return { ...stage, panels: () => panels(host, model, open) };
}

const view = { type: 'changes', create };

return { view };
})();

// engine/src/views/graph/schema.js
const __vx_61 = (function () {
const { SHAPES, array, enumeration, object, own, list, record } = __vx_29;
const { MAX_NODES, MAX_GROUPS, MAX_EDGES, MAX_GROUP_DEPTH, MIN_GRID_COORD, MAX_GRID_COORD, MIN_MANUAL_COORD, MAX_MANUAL_COORD } = __vx_2;
const { expandedPaths, detached } = __vx_47;
const { isId, stepId } = __vx_3;
const { defaultStatus } = __vx_34;
const { parseRef } = __vx_4;
const { pickText } = __vx_5;
const { topology, resolveEndpoint, keyedEdges, visibleModel, connection, flowRanks } = __vx_53;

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

// Authoring has no DOM measurements. Estimate the space needed at half scale
// on the 1440 × 900 reference viewport, allowing 32 px of padding per side.
function mayNeedPan(model) {
  const visible = [...model.nodes, ...model.groups.filter(g => g.collapsed)];
  if (!visible.length) return false;
  const width = 2 * (1440 - 64), height = 2 * (900 - 64);
  const { mode, dir, spacing } = model.layout;
  // At the readable font floor roughly 15 characters fit per 180 px line.
  const length = label => Math.max(pickText(label, 'ar').s.length, pickText(label, 'en').s.length);
  const cards = visible.map(card => {
    const n = length(card.name ?? card.label);
    return { id: card.id, w: Math.min(240, Math.max(120, 60 + 12 * n)), h: Math.max(44, 12 + 32 * Math.ceil(n / 15)) };
  });
  if (mode === 'manual' || mode === 'grid' || mode === 'radial') {
    const w = Math.max(...cards.map(c => c.w)), h = Math.max(...cards.map(c => c.h));
    const step = spacing === 'roomy' ? 96 : spacing === 'compact' ? 40 : 64;
    // Ring r holds 6r cards around the central card.
    let ring = 0;
    while (1 + 3 * ring * (ring + 1) < cards.length) ring++;
    const span = key => {
      if (mode === 'radial') return 2 * ring;
      const coords = visible.map(n => n[key]).filter(Number.isFinite);
      if (!coords.length) return 0;
      return Math.max(...coords) - Math.min(...coords);
    };
    return span('x') * (mode === 'manual' ? 1 : w + step) + w > width ||
      span('y') * (mode === 'manual' ? 1 : h + step) + h > height;
  }
  // Reserve the largest card and outgoing edge plate along each rank.
  const ranks = flowRanks(model, cards.map(c => c.id));
  const bands = new Map();
  const horizontal = dir === 'LR';
  for (const { id, w, h } of cards) {
    const rank = ranks.get(id) ?? 0;
    if (!bands.has(rank)) bands.set(rank, { depth: 0, cross: 0, plate: 0 });
    const band = bands.get(rank);
    band.depth = Math.max(band.depth, horizontal ? w : h);
    band.cross += (horizontal ? h : w) + 40;
    if (band.cross - 40 > (horizontal ? height : width)) return true;
  }
  for (const edge of model.edges) {
    const band = bands.get(ranks.get(edge.from) ?? 0), n = length(edge.label);
    if (band && n) band.plate = Math.max(band.plate, horizontal ? Math.min(180, 12 * n) : 32 * Math.ceil(n / 15));
  }
  let depth = 0;
  for (const band of bands.values()) depth += band.depth + band.plate + 64;
  return depth - 64 > (horizontal ? width : height);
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
  if (view.type === 'graph' && mayNeedPan(model)) report('W222', 'nodes', nodes.length);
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

// engine/src/views/changes/schema.js
const __vx_62 = (function () {
const { SHAPES, object, array, enumeration, list, record } = __vx_29;
const { MAX_GIT_PATHS, MAX_PATH } = __vx_2;
const { schema: graph } = __vx_61;
const { filesFor, fileId } = __vx_59;

const base = SHAPES.ViewBase;
const fields = graph.shape.fields;
const sides = ['before', 'after'];
const side = object({ nodes: fields.nodes, edges: fields.edges, groups: fields.groups,
  flow: fields.flow, scenario: 'Id' });
const git = object({ root: 'Path', mode: SHAPES.RenderedDiff.fields.mode,
  base: 'String', head: 'String', mergeBase: 'Boolean', paths: array('String', MAX_GIT_PATHS),
  pr: object({ number: { kind: 'number', min: 1, integer: true }, title: 'String', url: 'External' }) });
// The shared FileDiff also describes resolved Git files. Those flags are never author fields.
const file = SHAPES.FileDiff.fields;
const authored = object({ path: file.path, oldPath: file.oldPath, status: file.status, lang: file.lang,
  binary: file.binary, truncated: file.truncated, stats: file.stats, hunks: file.hunks }, 'path status');
const shape = object({ ...base.fields, type: { kind: 'const', value: 'changes' },
  summary: 'Text', why: 'Text', git, files: array(authored),
  labels: object({ before: 'Label', after: 'Label' }, 'before after'),
  before: side, after: side, modified: array('Id'), layout: fields.layout,
  behavior: array(object({ topic: 'Label', before: 'Text', after: 'Text', status: 'Status' }, 'topic before after')),
  impacts: array(object({ entity: 'Id', text: 'Text', risk: enumeration('low medium high'), status: 'Status' }, 'text')),
  regressions: array('Text'), verify: array('Text')
}, 'id type title', base.aliases);

function normalize(view, ctx) {
  if (view.level === undefined) view.level = 5;
  if (record(view.git) && view.git.mode === undefined) view.git.mode = 'working';
  for (const name of sides) {
    const part = view[name];
    if (!record(part)) continue;
    if (record(part.flow)) part.flow = ctx.addFlow(view.id + '.' + name, part.flow);
    // Reuse graph defaults without adding graph-only fields to a Side.
    const proxy = { ...part, id: view.id, basis: view.basis, layout: view.layout };
    graph.normalize(proxy, ctx);
    part.nodes = proxy.nodes;
    if (proxy.edges !== undefined) part.edges = proxy.edges;
    if (view.layout === undefined) view.layout = proxy.layout;
  }
}

function validPath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= MAX_PATH &&
    !/^[/~]|[\\:\0]/.test(path) && !path.split('/').includes('..');
}

function validateGit(git, report) {
  if (git.root !== undefined && !validPath(git.root)) report('E054', 'git.root', git.root);
  if (git.mode === 'range' && git.base === undefined) report('E064', 'git.base', 'Missing range base');
  if (git.mergeBase !== undefined && (git.mode !== 'range' || !git.head)) report('E064', 'git.mergeBase', git.mergeBase);
  for (const key of ['base', 'head']) {
    const rev = git[key];
    if (rev === undefined) continue;
    if (typeof rev !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/@^~-]{0,199}$/.test(rev) || rev.includes('..')) {
      report('E064', 'git.' + key, rev);
    }
  }
  if (list(git.paths).length > MAX_GIT_PATHS) report('E064', 'git.paths', git.paths.length);
  else list(git.paths).forEach((path, i) => {
    if (!validPath(path) || path.startsWith('-')) report('E064', 'git.paths[' + i + ']', path);
  });
}

function validate(view, ctx) {
  if (!view.git && !view.files && !(view.before && view.after)) ctx.report('E061', '', view.id);
  if (record(view.git)) validateGit(view.git, ctx.report);
  const nodes = new Set();
  for (const name of sides) {
    const part = view[name];
    if (!record(part)) continue;
    graph.validate({ ...part, id: view.id, level: view.level, layout: view.layout }, {
      ...ctx, report: (code, path, ...args) => ctx.report(code, path.startsWith('layout.') ? path : name + '.' + path, ...args)
    });
    for (const n of list(part.nodes)) nodes.add(n?.id);
  }
  list(view.modified).forEach((id, i) => {
    if (!nodes.has(id)) ctx.report('E034', 'modified[' + i + ']', id);
  });
  list(view.impacts).forEach((item, i) => {
    if (item?.entity !== undefined && !nodes.has(item.entity)) ctx.report('E034', 'impacts[' + i + '].entity', item.entity);
  });
}

const schema = {
  type: 'changes', modes: ['changes'], figure: true, shape, normalize, validate,
  refs(view) {
    return sides.flatMap(name => record(view[name]) ? graph.refs(view[name]).map(ref => ({
      ...ref, path: name + '.' + ref.path, flowId: view[name].flow
    })) : []);
  },
  addressables(view, ctx) {
    const elements = new Map();
    for (const name of sides) {
      if (!record(view[name])) continue;
      for (const el of graph.addressables(view[name], ctx)) elements.set(el.type + ':' + el.id, el);
    }
    filesFor(view, ctx.doc.rendered).forEach((file, i) => {
      elements.set('file:' + i, { type: 'file', id: fileId(i), label: file?.path });
    });
    return [...elements.values()];
  },
  cursors(view) {
    return sides.filter(name => typeof view[name]?.flow === 'string').map(name => ({
      key: view.id + '#' + name, flowId: view[name].flow, scenario: view[name].scenario
    }));
  },
  endpoint(view, id, ctx, collapsed) {
    for (const name of sides) {
      if (!record(view[name])) continue;
      const result = graph.endpoint(view[name], id, ctx, collapsed);
      if (result.how !== 'off') return result;
    }
    return { how: 'off', id: null };
  }
};

return { schema };
})();

// engine/src/views/changes/strings.js
const __vx_63 = (function () {
const strings = {
  ar: {
    git: 'فرق من Git', author: 'فرق كتبه المؤلف', notes: 'ملاحظات المؤلف', why: 'سبب التغيير',
    missing: 'لم يُضمّن فرق من Git لهذا العرض.', empty: 'لا توجد ملفات معروضة.',
    none: 'لا توجد أسطر مضمّنة.', clear: 'عرض كل الملفات', nodes: 'المكوّنات المرتبطة',
    unified: 'موحّد', renamed: 'نُقل أو تغيّر اسمه', deleted: 'محذوف',
    working: 'كل التعديلات غير المثبتة', staged: 'التعديلات المجهّزة', unstaged: 'التعديلات غير المجهّزة',
    commit: 'تعديل واحد', range: 'نطاق المراجعات', index: 'الفهرس', tree: 'ملفات العمل', initial: 'شجرة فارغة',
    tracked: 'الملفات المتتبعة فقط', open: 'عرض المقطع', previous: 'الأسطر السابقة', next: 'الأسطر التالية',
    prevFiles: 'الملفات السابقة', nextFiles: 'الملفات التالية',
    skipped: 'لم يُضمّن محتوى الملف',
    low: 'خطر منخفض', medium: 'خطر متوسط', high: 'خطر مرتفع', regressions: 'ما قد يتعطّل',
    page: 'الصفحة {i} من {n}', pr: 'طلب دمج'
  },
  en: {
    git: 'Git diff', author: 'Author-written diff', notes: 'Author notes', why: 'Why it changed',
    missing: 'No Git diff was embedded for this view.', empty: 'No files to show.',
    none: 'No lines embedded.', clear: 'Show all files', nodes: 'Related components',
    unified: 'Unified', renamed: 'Renamed', deleted: 'Deleted',
    working: 'All uncommitted changes', staged: 'Staged changes', unstaged: 'Unstaged changes',
    commit: 'Single commit', range: 'Revision range', index: 'Index', tree: 'Working tree', initial: 'Empty tree',
    tracked: 'Tracked files only', open: 'Show hunk', previous: 'Previous lines', next: 'Next lines',
    prevFiles: 'Previous files', nextFiles: 'Next files',
    skipped: 'File contents skipped',
    low: 'Low risk', medium: 'Medium risk', high: 'High risk', regressions: 'Possible regressions',
    page: 'Page {i} of {n}', pr: 'Pull request'
  }
};

return { strings };
})();

// engine/src/views/chart/model.js
const __vx_64 = (function () {
const { defaultsOf, overlay } = __vx_14;
const { evalExpr, parseExpr } = __vx_6;

const samples = 200;

/** @param {number} series @param {number} index */
function pointId(series, index) { return 'p' + series + '.' + index; }

/** @param {number} n */
function tickLabel(n) { return String(Number(n.toPrecision(6))); }

function extent(values) {
  let min = Infinity, max = -Infinity;
  for (const n of values) {
    if (!Number.isFinite(n)) continue;
    min = Math.min(min, n);
    max = Math.max(max, n);
  }
  return { min, max };
}

/** Normalized coordinates, with positive-only logarithms and ordered categories.
 * @param {Array<string|number>} values @param {object} [axis] @param {boolean} [zero]
 * @param {number} [intervals] */
function chartScale(values, axis = {}, zero = false, intervals = 4) {
  const log = axis.scale === 'log';
  if (!log && values.some(v => typeof v === 'string')) {
    const categories = [...new Set(values)];
    const positions = new Map(categories.map((v, i) => [v, (i + 0.5) / categories.length]));
    const ticks = categories.map((value, i) => ({ value, at: positions.get(value), label: String(value), index: i }));
    return { categories, ticks, at: v => positions.get(v) };
  }
  const { min, max } = extent(log ? values.filter(n => n > 0) : values);
  let lo = axis.min ?? (min === Infinity ? log ? 1 : 0 : zero && !log ? Math.min(min, 0) : min);
  let hi = axis.max ?? (max === -Infinity ? log ? 10 : 1 : zero && !log ? Math.max(max, 0) : max);
  if (lo >= hi) {
    const delta = Math.max(1, Math.abs(lo) * 0.1);
    if (axis.min === undefined) lo = log ? hi / 10 : hi - delta;
    if (axis.max === undefined) hi = log ? Math.max(hi, lo) * 10 : Math.max(hi, lo) + delta;
  }
  if (!Number.isFinite(lo)) lo = -Number.MAX_VALUE;
  if (!Number.isFinite(hi)) hi = Number.MAX_VALUE;
  if (log) lo = Math.max(Number.MIN_VALUE, lo);
  const magnitude = Math.max(Math.abs(lo), Math.abs(hi), Number.MIN_VALUE);
  const project = n => log ? Math.log(n) : n / magnitude;
  const start = project(lo), end = project(hi);
  const ticks = [];
  for (let i = 0; i <= intervals; i++) {
    const at = i / intervals;
    const value = !i ? lo : i === intervals ? hi :
      log ? Math.exp(start * (1 - at) + end * at) : lo * (1 - at) + hi * at;
    ticks.push({ at, value, label: tickLabel(value) });
  }
  function at(n) {
    if (!Number.isFinite(n) || n < lo || n > hi || (log && n <= 0)) return;
    return end === start ? 0.5 : (project(n) - start) / (end - start);
  }
  return { min: lo, max: hi, ticks, at };
}

function sample(series, domain, params) {
  if (series.points) return series.points.map(p => Array.isArray(p) ? { x: p[0], y: p[1] } : p);
  const { ast } = parseExpr(series.fn);
  const scope = overlay(params);
  return Array.from({ length: samples }, (_, i) => {
    const t = i / (samples - 1);
    const x = domain[0] * (1 - t) + domain[1] * t;
    scope.x = x;
    const { value, error } = evalExpr(ast, scope);
    return { x, y: !error && Number.isFinite(value) ? value : null };
  });
}

/** Keep gaps in each series, including non-finite expression samples.
 * @param {object} view @param {object} [inputs] */
function chartModel(view, inputs) {
  if (view.matrix) {
    const { rows, cols, values, unit } = view.matrix;
    const scale = chartScale(values.flat());
    const points = values.flatMap((row, r) => row.map((value, c) => ({
      id: pointId(r, c), x: cols[c], y: rows[r], r, c, value, fill: scale.at(value)
    })));
    return { rows, cols, points, scale, unit };
  }
  const params = overlay(defaultsOf(view.params), inputs);
  const series = view.series.map((s, i) => ({
    name: s.name, hue: s.hue, marker: i % 5, dash: i % 4,
    points: sample(s, view.x?.domain, params).map((p, j) => ({ ...p, series: i, id: pointId(i, j) }))
  }));
  const all = series.flatMap(s => s.points);
  const x = chartScale(all.map(p => p.x), view.x);
  const y = chartScale(all.map(p => p.y), view.y, view.kind === 'bar');
  const points = [];
  for (const point of all) {
    point.u = x.at(point.x);
    point.v = y.at(point.y);
    if (point.u !== undefined && point.v !== undefined) points.push(point);
  }
  const annotations = (view.annotations ?? []).map(item => ({
    item, u: item.x === undefined ? 0.5 : x.at(item.x), v: item.y === undefined ? 0.5 : y.at(item.y)
  }));
  return { x, y, series, points, all, annotations };
}

return { pointId, tickLabel, chartScale, chartModel };
})();

// engine/src/views/chart/plot.js
const __vx_65 = (function () {
const { svg } = __vx_0;
const { plainText } = __vx_7;
const { tickLabel } = __vx_64;

const hues = ['blue', 'orange', 'green', 'purple', 'pink', 'cyan', 'red', 'teal', 'gray', 'yellow'];
const dash = ['none', '8 4', '2 4', '8 4 2 4'];
const shapes = [
  'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0', 'M-4 -4h8v8h-8Z', 'M0 -5L5 4H-5Z',
  'M0 -5L5 0L0 5L-5 0Z', 'M-4 -4L4 4M4 -4L-4 4'
];

function node(tag, attrs, props, ...children) {
  const el = svg(tag, props, ...children);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

function text(x, y, s, anchor = 'middle') {
  return node('text', { x, y, 'text-anchor': anchor }, null, plainText(String(s), true));
}

function widthOf(s) { return 14 * [...plainText(String(s), true)].length + 14; }

function ink(s, i) {
  return 'var(--' + (hues.includes(s.hue) ? s.hue : hues[i % hues.length]) + '-solid)';
}

function marker(s, x, y) {
  return node('path', { d: shapes[s.marker], transform: 'translate(' + x + ' ' + y + ')',
    fill: 'var(--surface)', stroke: 'currentColor', 'stroke-width': 2 });
}

/** @param {object} s @param {number} i */
function legendKey(s, i) {
  return node('svg', { width: 40, height: 16 }, { style: { color: ink(s, i) }, 'aria-hidden': true },
    node('path', { d: 'M1 8H39', stroke: 'currentColor', 'stroke-width': 2, 'stroke-dasharray': dash[s.dash] }),
    marker(s, 20, 8));
}

function heatmap(model, el, size) {
  const { rows, cols, points } = model;
  const left = Math.max(...rows.map(widthOf));
  const cell = Math.max(48, ...cols.map(widthOf), ...points.map(p => widthOf(tickLabel(p.value))),
    Math.floor((size - left - 12) / cols.length));
  const width = left + cell * cols.length + 12, height = 44 + rows.length * 36;
  cols.forEach((label, i) => el.append(text(left + (i + 0.5) * cell, 20, label)));
  rows.forEach((label, i) => el.append(text(left - 10, 54 + 36 * i, label, 'end')));
  const coords = points.map(p => {
    const x = left + cell * p.c, y = 30 + 36 * p.r;
    const tile = node('rect', { x, y, width: cell - 2, height: 34,
      fill: 'var(--blue-solid)', opacity: 0.08 + p.fill * 0.42 }, { dataset: { vxCell: p.id } });
    el.append(tile, text(x + cell / 2, y + 23, tickLabel(p.value)));
    return { x: x + cell / 2, y: y + 18, point: p };
  });
  return { width, height, coords };
}

function cartesian(model, el, host, size) {
  const { x, y, series } = model;
  const kind = host.viewDef.kind;
  const bars = kind === 'bar';
  const labelWidth = Math.max(...x.ticks.map(t => widthOf(t.label)));
  const left = Math.max(40, labelWidth / 2 + 6, ...y.ticks.map(t => widthOf(t.label)));
  const right = Math.max(28, labelWidth / 2 + 6);
  const top = 20, bottom = 300;
  const inner = Math.max(224, size - left - right, bars || x.categories ? 16 * x.ticks.length : 0);
  const width = left + inner + right, height = bottom + 42;
  const pad = bars && !x.categories ? Math.min(42, inner / (2 * (new Set(model.all.map(p => p.x)).size || 1))) : 0;
  const X = u => left + pad + u * (inner - 2 * pad);
  const Y = v => bottom - v * (bottom - top);
  const grid = svg('g', { class: 'vx-chart-grid' });
  el.append(grid);
  for (const tick of y.ticks) {
    const b = Y(tick.at);
    grid.append(node('path', { d: 'M' + left + ' ' + b + 'h' + inner }), text(left - 10, b + 5, tick.label, 'end'));
  }
  let end = -Infinity;
  for (const tick of x.ticks) {
    const a = X(tick.at), half = widthOf(tick.label) / 2;
    if (a - half < end) continue;
    end = a + half;
    grid.append(node('path', { d: 'M' + a + ' ' + top + 'V' + bottom }), text(a, bottom + 24, tick.label));
  }
  const coords = [];
  const positions = [...new Set(model.points.map(p => X(p.u)))].sort((a, b) => a - b);
  const group = positions.reduce((gap, a, i) => i ? Math.min(gap, a - positions[i - 1]) : gap, 90);
  const bar = group * 0.8 / series.length;
  const base = Y(y.at(0) ?? (y.min > 0 ? 0 : 1));
  const used = [];
  series.forEach((s, i) => {
    const layer = svg('g', { style: { color: ink(s, i) } });
    el.append(layer);
    let d = '', next = 'M', last;
    for (const [j, p] of s.points.entries()) {
      if (p.u === undefined || p.v === undefined) {
        next = 'M';
        continue;
      }
      const a = X(p.u) + (bars ? bar * (i - (series.length - 1) / 2) : 0), b = Y(p.v);
      last = { x: a, y: b, point: p };
      coords.push(last);
      if (bars) layer.append(node('rect', { x: a - bar / 2, y: Math.min(base, b), width: bar,
        height: Math.max(1, Math.abs(base - b)), fill: 'currentColor' }));
      else if (kind !== 'scatter') {
        d += next + a + ',' + b;
        next = 'L';
      }
      if (bars || kind === 'scatter' || p.text || !(j % Math.ceil(s.points.length * 14 / inner))) {
        const mark = marker(s, a, b);
        mark.dataset.vxPoint = p.id;
        layer.append(mark);
      }
    }
    if (d) layer.prepend(node('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
      'stroke-dasharray': dash[s.dash] }));
    const name = host.tx(s.name).s;
    if (last && width - last.x > widthOf(name) + 12 && used.every(y => Math.abs(last.y - y) > 22)) {
      layer.append(text(last.x + 10, last.y, name, 'start'));
      used.push(last.y);
    }
  });
  for (const [i, a] of model.annotations.entries()) {
    if (a.u === undefined || a.v === undefined) continue;
    const tag = text(X(a.u), Y(a.v), i + 1);
    tag.classList.add('vx-chart-note');
    el.append(tag);
  }
  return { coords, width, height };
}

/** @param {object} model @param {object} host @param {number} size */
function plot(model, host, size) {
  const el = svg('svg', { dir: 'ltr', class: 'vx-chart-svg', 'aria-hidden': true });
  const { coords, width, height } = model.rows ? heatmap(model, el, size) : cartesian(model, el, host, size);
  el.setAttribute('width', width);
  el.setAttribute('height', height);
  const cross = svg('path', { class: 'vx-chart-cross' });
  const ring = svg('circle', { class: 'vx-chart-ring' });
  el.append(cross, ring);
  function highlight(index) {
    const { x, y } = coords[index];
    cross.setAttribute('d', 'M0,' + y + 'H' + width + 'M' + x + ',0V' + height);
    ring.setAttribute('cx', x);
    ring.setAttribute('cy', y);
    ring.setAttribute('r', 8);
    ring.dataset.vxActive = coords[index].point.id;
  }
  return { el, coords, highlight, ring };
}

return { legendKey, plot };
})();

// engine/src/views/chart/view.js
const __vx_66 = (function () {
const { h, on } = __vx_0;
const { dataText, renderLabel, plainText } = __vx_7;
const { effectiveBasis, evidenceLabel } = __vx_34;
const { parseRef } = __vx_4;
const { basisBadge, itemBadge } = __vx_39;
const { componentContext } = __vx_13;
const { chartModel, tickLabel } = __vx_64;
const { legendKey, plot } = __vx_65;

function axis(label, fallback, ctx) {
  return h('span', null, label?.label ? renderLabel(label.label, ctx) : fallback,
    label?.unit && ' · ', label?.unit && dataText(label.unit, ctx));
}

function provenance(host) {
  const { doc, viewDef: def } = host;
  const ctx = componentContext(host);
  const basis = effectiveBasis(doc, { view: def }) ?? 'illustrative';
  const label = evidenceLabel({ basis, enclosing: ctx.evidence });
  const row = h('header', null, basisBadge(label, ctx));
  const src = def.source;
  if (src) {
    row.append(host.t('chart.source'));
    const badge = itemBadge(src.status, { ...ctx, evidence: label ?? ctx.evidence }, src.refs, basis);
    if (badge) row.append(badge);
    for (const ref of [src.refs ?? []].flat()) {
      const id = parseRef(ref)?.src;
      const source = doc.sources?.[id];
      if (id) row.append(dataText(source?.cite?.title ?? source?.path ?? id, ctx));
    }
    if (src.note) row.append(host.renderRich(src.note));
  }
  return row;
}

function table(model, host) {
  const { viewDef: def, t } = host;
  const ctx = componentContext(host);
  const header = [axis(def.x, 'x', ctx), axis(def.y, 'y', ctx)];
  if (model.rows) header.push(model.unit ?? t('chart.value'));
  else header.unshift(t('chart.series'));
  const details = h('details', null, h('summary', { dataset: { vxAction: 'chart-table' } }, t('chart.table')));
  on(details, 'toggle', () => {
    if (!details.open || details.querySelector('table')) return;
    const body = h('tbody');
    const data = h('table', { dir: 'ltr' }, h('caption', null, renderLabel(def.title, ctx)),
      h('thead', null, h('tr', null, ...header.map(title => h('th', null, title)))), body);
    for (const p of model.all ?? model.points) {
      const row = model.rows ? [p.x, p.y, p.value] : [host.tx(model.series[p.series].name).s, p.x, p.y ?? '–'];
      body.append(h('tr', null, ...row.map(value => h('td', null, dataText(String(value), ctx)))));
    }
    details.append(data);
  });
  return details;
}

function create(host) {
  const { viewDef: def, t } = host;
  const ctx = componentContext(host);
  const cursor = host.mode === 'figure' ? {} : host.cursor(def.id);
  let root, model, chart, area, tip, explore;
  let index = 0;

  function pointTitle(p) {
    const prefix = model.rows ? '' : host.tx(model.series[p.series].name).s;
    return [prefix, p.group, p.label, p.x, def.x?.unit, '·', p.y, def.y?.unit, p.value, model.unit]
      .filter(v => v !== undefined && v !== '').join(' ');
  }

  function show(n, { scroll = false, expanded = true } = {}) {
    if (!chart.coords[n]) return;
    index = n;
    const { x, y, point: p } = chart.coords[n];
    chart.highlight(index);
    const title = pointTitle(p);
    explore.dataset.vxPoint = p.id;
    explore.setAttribute('aria-label', t('chart.point') + ' · ' + plainText(title, true));
    // Only annotated points have item details. For a numeric sample
    // the explorer button discloses its value without changing selection.
    tip.hidden = !p.text && !expanded;
    if (p.text) explore.removeAttribute('aria-expanded');
    else explore.setAttribute('aria-expanded', String(expanded));
    tip.replaceChildren(dataText(title, ctx));
    if (p.text) tip.append(' · ', host.renderRich(p.text), ' ', h('button', {
      type: 'button', class: 'vx-button', dataset: { vxAction: 'details' }, onclick: select
    }, t('item.details')));
    if (scroll) {
      if (x < area.scrollLeft + 10 || x > area.scrollLeft + area.clientWidth - 10) area.scrollLeft = x - area.clientWidth / 2;
      if (y < area.scrollTop + 10 || y > area.scrollTop + area.clientHeight - 10) area.scrollTop = y - area.clientHeight / 2;
    }
  }

  function select() {
    const point = chart.coords[index]?.point;
    if (point?.text) host.actions.select({ type: 'point', id: point.id }, 'reader');
  }

  function activate() {
    if (chart.coords[index]?.point.text) select();
    else show(index, { expanded: tip.hidden, scroll: tip.hidden });
  }

  function pointer(event) {
    const box = chart.el.getBoundingClientRect();
    let nearest = -1, min = Infinity;
    chart.coords.forEach(({ x, y }, i) => {
      const d = (event.clientX - box.x - x) ** 2 + (event.clientY - box.y - y) ** 2;
      if (d < min) { min = d; nearest = i; }
    });
    if (nearest !== index || tip.hidden) show(nearest);
    if (event.type === 'click') select();
  }

  function key(event) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return;
    const last = chart.coords.length - 1;
    const stride = model.cols?.length ?? 1;
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - stride,
      ArrowDown: index + stride, Home: 0, End: last };
    if (!Object.hasOwn(target, event.code)) return;
    event.preventDefault();
    show(Math.max(0, Math.min(last, target[event.code])), { scroll: true });
  }

  function resize() {
    if (!area.clientWidth) return;
    chart = plot(model, host, Math.max(0, area.clientWidth - 2));
    area.replaceChildren(chart.el);
    on(chart.el, 'pointermove', pointer);
    on(chart.el, 'click', pointer);
    explore.disabled = !chart.coords.length;
    if (explore.disabled) {
      tip.hidden = false;
      tip.textContent = t('empty.view');
    } else show(Math.min(index, chart.coords.length - 1), { expanded: !tip.hidden });
  }

  function draw() {
    const focused = explore && root.ownerDocument.activeElement === explore;
    model = chartModel(def, cursor.inputs);
    const legend = h('div', { class: 'vx-chart-legend' });
    if (model.series) model.series.forEach((s, i) => {
      legend.append(h('span', null, legendKey(s, i), renderLabel(s.name, ctx)));
    });
    else {
      legend.append(dataText(tickLabel(model.scale.min), ctx), h('span', { class: 'vx-chart-scale' }),
        dataText(tickLabel(model.scale.max), ctx));
      if (model.unit) legend.append(dataText(model.unit, ctx));
    }
    area = h('div', { class: 'vx-chart-area', dir: 'ltr' });
    tip = h('div', { role: 'status', class: 'vx-chart-tip', hidden: true });
    explore = h('button', { type: 'button', disabled: true, dir: 'ltr', dataset: { vxAction: 'chart-point' },
      onclick: activate, onkeydown: key }, '← ', t('chart.point'), ' →');
    const notes = (def.annotations ?? []).map((a, i) => h('p', null, i + 1, ' · ',
      renderLabel(a.label, ctx), ' ', a.text && host.renderRich(a.text)));
    root.replaceChildren(provenance(host), legend, h('div', { class: 'vx-chart-axes', dir: 'ltr' },
      axis(def.y, 'y', ctx), area, axis(def.x, 'x', ctx)),
    h('div', { class: 'vx-chart-explore' }, explore, tip), ...notes, table(model, host));
    resize();
    if (focused) explore.focus({ preventScroll: true });
  }

  function reveal(id) {
    if (!chart || !area.clientWidth) return null;
    const n = chart.coords.findIndex(c => c.point.id === id);
    if (n < 0) return null;
    show(n, { scroll: true });
    return chart.ring.getBoundingClientRect();
  }

  return {
    mount(el) {
      root = h('section', { class: 'vx-code-stage vx-scroll-stage vx-chart' });
      el.replaceChildren(root);
      draw();
    },
    update(changed) {
      if (changed.has('inputs')) index = 0;
      if (changed.has('inputs') || changed.has('lang')) draw();
      else if (changed.has('size') || changed.has('local')) resize();
    },
    player: () => null,
    inputs: () => ({ list: def.params ?? [], apply: 'live' }),
    reveal,
    focus(ids) { if (ids.length) reveal(ids[0]); },
    focusOrder: () => model.points.filter(p => p.text).map(p => p.id),
    describe({ id }) {
      const p = model.points.find(p => p.id === id);
      if (p?.text) return { title: pointTitle(p), sections: [{ title: t('chart.value'), blocks: [p.text] }] };
    },
    selfCheck: () => host.checkDom(root),
    unmount() { host.motion.cancel(host); }
  };
}

const view = { type: 'chart', create };

return { view };
})();

// engine/src/views/chart/schema.js
const __vx_67 = (function () {
const { SHAPES, array, object, enumeration, list, record } = __vx_29;
const { MAX_SERIES, MAX_POINTS, MAX_HEATMAP_SIDE } = __vx_2;
const { effectiveBasis } = __vx_34;
const { checkInputs, expression, uniqueIds } = __vx_35;
const { pointId } = __vx_64;

const base = SHAPES.ViewBase;
const x = { kind: 'union', items: ['Number', 'String'] };
const axis = object({
  label: 'Label', unit: 'String', min: 'Number', max: 'Number', scale: enumeration('linear log'),
  domain: { kind: 'tuple', items: ['Number', 'Number'] }
});
const point = object({ x, y: 'Number', label: 'String', text: 'Text', group: 'String' }, 'x y');
const series = object({
  id: 'Id', name: 'Label', hue: SHAPES.Legend.fields.hue,
  points: array({ kind: 'union', items: [{ kind: 'tuple', items: [x, 'Number'] }, point] }, MAX_POINTS),
  fn: 'Expr'
}, 'name');
const names = array('String', MAX_HEATMAP_SIDE);
const matrix = object({
  rows: names, cols: names, values: array(array('Number', MAX_HEATMAP_SIDE), MAX_HEATMAP_SIDE), unit: 'String'
}, 'rows cols values');

function validate(view, ctx) {
  checkInputs(view.params, 'params', ctx);
  const allowed = new Set(['x', ...list(view.params).map(p => p?.id)]);
  const sets = list(view.series);
  uniqueIds(sets, 'series', ctx);
  const heat = view.kind === 'heatmap';
  const bad = field => ctx.report('E076', field, view.kind);
  if (heat ? !record(view.matrix) || view.series !== undefined : !sets.length || view.matrix !== undefined) bad('');
  if (record(view.matrix)) {
    const { rows, cols, values } = view.matrix;
    if (!list(rows).length || !list(cols).length || list(values).length !== list(rows).length ||
        list(values).some(row => list(row).length !== list(cols).length)) bad('matrix.values');
  }
  for (const key of ['x', 'y']) {
    const a = view[key];
    if (Number.isFinite(a?.min) && Number.isFinite(a?.max) && a.min >= a.max) ctx.report('E005', key, a.min);
    if (a?.scale === 'log' && [a.min, a.max].some(n => Number.isFinite(n) && n <= 0)) bad(key + '.scale');
  }
  const domain = view.x?.domain;
  if (sets.some(s => s?.fn !== undefined) !== (domain !== undefined) ||
      (Array.isArray(domain) && domain.every(Number.isFinite) && domain[0] >= domain[1])) bad('x.domain');
  if (view.x?.scale === 'log' && Array.isArray(domain) && domain.some(n => Number.isFinite(n) && n <= 0)) bad('x.domain');
  if (view.y?.domain !== undefined) bad('y.domain');
  sets.forEach((s, i) => {
    if (!record(s)) return;
    const path = 'series[' + i + ']';
    if ((s.points === undefined) === (s.fn === undefined) ||
        (s.fn !== undefined && !['line', 'function'].includes(view.kind)) ||
        (view.kind === 'function' && s.fn === undefined)) bad(path);
    if (typeof s.fn === 'string') expression(s.fn, allowed, path + '.fn', ctx);
    for (const [j, p] of list(s.points).entries()) {
      const [x, y] = Array.isArray(p) ? p : [p?.x, p?.y];
      if ((view.x?.scale === 'log' && !(Number.isFinite(x) && x > 0)) ||
          (view.y?.scale === 'log' && !(Number.isFinite(y) && y > 0))) bad(path + '.points[' + j + ']');
    }
  });
  if (!view.source && ['runtime', 'recorded'].includes(effectiveBasis(ctx.doc, { view }))) ctx.report('W260', 'source');
  if (view.source && !list(view.source.refs).length) {
    if (view.source.status === 'verified') ctx.report('W240', 'source.status', 'verified');
    if (view.source.status === 'measured') ctx.report('W260', 'source.status', 'measured');
  }
}

const schema = {
  type: 'chart', figure: true,
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'chart' }, kind: enumeration('line bar scatter heatmap function'),
    x: axis, y: axis, series: array(series, MAX_SERIES), matrix, params: SHAPES.Flow.fields.inputs,
    annotations: array(object({ x, y: 'Number', label: 'Label', text: 'Text' }, 'label')),
    source: object({ status: 'Status', note: 'Text', refs: 'Refs' }, 'status')
  }, 'id type title kind', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    for (const a of [view.x, view.y]) if (record(a) && a.scale === undefined) a.scale = 'linear';
  },
  validate,
  refs() { return []; },
  addressables(view) {
    const result = [];
    list(view.series).forEach((s, i) => list(s?.points).forEach((p, j) => {
      if (p?.text) result.push({ type: 'point', id: pointId(i, j), label: p.label ?? s.name });
    }));
    return result;
  },
  cursors(view) { return [{ key: view.id }]; }
};

return { schema };
})();

// engine/src/views/chart/strings.js
const __vx_68 = (function () {
const strings = {
  ar: { table: 'جدول القيم', series: 'السلسلة', value: 'القيمة', source: 'المصدر', point: 'استعراض النقاط' },
  en: { table: 'Data table', series: 'Series', value: 'Value', source: 'Source', point: 'Explore points' }
};

return { strings };
})();

// engine/src/views/notes/view.js
const __vx_69 = (function () {
const { h } = __vx_0;
const { renderLabel } = __vx_7;
const { renderBlocks } = __vx_43;

function create(host) {
  const { doc, viewDef } = host;
  const path = 'views[' + doc.views.indexOf(viewDef) + '].blocks';
  let column;
  function render() {
    column.setAttribute('aria-label', host.t('notes.notes'));
    column.replaceChildren();
    if (host.mode !== 'full') column.append(h('h2', null, renderLabel(viewDef.title, host.ctx)));
    if (viewDef.intro) column.append(host.renderRich(viewDef.intro));
    if (viewDef.blocks.length) column.append(renderBlocks(viewDef.blocks, host.ctx, path));
    else if (!viewDef.intro) column.append(h('p', null, host.t('empty.view')));
  }
  return {
    mount(el) {
      column = h('article', { class: 'vx-notes' });
      el.replaceChildren(column);
      render();
    },
    update(changed) {
      if (changed.has('lang')) render();
    },
    player() { return null; },
    reveal(id) {
      const item = [...column.querySelectorAll('[data-vx-node]')].find(el => el.dataset.vxNode === id);
      item?.scrollIntoView({ block: 'nearest' });
      return item?.getBoundingClientRect() ?? null;
    },
    focus(ids) {
      for (const el of column.querySelectorAll('[data-vx-node]')) {
        el.classList.toggle('vx-highlight', ids.includes(el.dataset.vxNode));
      }
    },
    selfCheck() { return host.checkDom(column); },
    unmount() { column?.remove(); }
  };
}

const view = { create };

return { view };
})();

// engine/src/core/keys.js
const __vx_70 = (function () {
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
      for (const name of ['closeOverlay', 'closeSplit', 'clearSelection', 'tourExit']) {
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
const __vx_71 = (function () {
const { on } = __vx_0;
const { createKeys } = __vx_70;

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

// engine/src/views/sequence/schema.js
const __vx_72 = (function () {
const { SHAPES, object, array, enumeration, list, record } = __vx_29;
const { MAX_PARTICIPANTS } = __vx_2;
const { expandedPaths, ORIGIN } = __vx_47;
const { participants } = __vx_56;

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
const __vx_73 = (function () {
const { h, icon, on } = __vx_0;
const { hasSize } = __vx_45;
const { zoomAbout } = __vx_71;
const { renderLabel, sentence } = __vx_7;
const { rovingTabindex } = __vx_1;
const { itemBadge, statusBadge, rendererChecked } = __vx_39;
const { effectiveBasis, effectiveStatus, evidenceLabel } = __vx_34;
const { own } = __vx_29;
const { schema } = __vx_72;
const { beatPlayer, sequenceModel, sequencePosition } = __vx_56;

/** Adapt the view host to the existing component renderers.
 * @param {object} host @param {object} cursor
 */
function context(host, cursor) {
  const { doc, viewDef: view, actions, t, tx, fmt } = host;
  const lang = tx({ ar: 'ع', en: 'E' }).lang;
  const flow = own(doc.flows, view.flow);
  const scenario = flow?.scenarios.find(item => item.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { view, flow, scenario });
  return { doc, actions, t, tx, fmt, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', basis, evidence: host.ctx?.evidence };
}

/** @param {object} item @param {object} ctx */
function statusOf(item, ctx) {
  return effectiveStatus(item, ctx.doc, ctx.basis);
}

/** @param {object} item @param {object} ctx @param {boolean} [always] */
function evidence(item, ctx, always = false) {
  return always ? statusBadge(statusOf(item, ctx), ctx, item?.refs) : itemBadge(item?.status, ctx, item?.refs);
}

// Keep native scroll offsets for sticky headers, focus and virtual windows.
// A one-finger drag pans the stage, a pinch magnifies around its midpoint.
function touchScroll(el, actions, onZoom) {
  const touches = new Map();
  let scale = 1, dragging = false;
  function point() {
    const [a, b = a] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function down(e) {
    if (e.pointerType !== 'touch' || touches.size === 2 || el.ownerDocument.documentElement.clientWidth >= 760) return;
    if (!touches.size) dragging = false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function move(e) {
    if (!touches.has(e.pointerId)) return;
    const prev = point();
    if (!dragging && touches.size === 1 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 6) return;
    if (!dragging) actions.pause?.();
    dragging = true;
    // Let the finger move freely between snap points. Snap only on release
    // at the original scale, when the cards fit the viewport again.
    el.classList.add('vx-panning');
    el.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const next = point();
    const rect = el.getBoundingClientRect();
    const factor = prev.span ? Math.max(1 / scale, next.span / prev.span) : 1;
    const t = zoomAbout({ k: scale, x: -el.scrollLeft, y: -el.scrollTop },
      { x: prev.x - rect.left, y: prev.y - rect.top }, factor);
    scale = t.k;
    if (scale > 1) el.style.setProperty('--vx-magnification', scale);
    else el.style.removeProperty('--vx-magnification');
    onZoom(scale);
    el.scrollTo(-t.x + prev.x - next.x, -t.y + prev.y - next.y);
  }
  function up(e) {
    touches.delete(e.pointerId);
    if (!touches.size && scale === 1) el.classList.remove('vx-panning');
  }
  const off = [on(el, 'pointerdown', down), on(el, 'pointermove', move), on(el, 'pointerup', up),
    on(el, 'pointercancel', up), on(el, 'click', e => {
      if (dragging && e.detail) { e.preventDefault(); e.stopPropagation(); }
      dragging = false;
    }, true)];
  return {
    get scale() { return scale; },
    fit() {
      scale = 1;
      el.classList.remove('vx-panning');
      el.style.removeProperty('--vx-magnification');
      el.scrollTo(0, 0);
      onZoom(scale);
    },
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
  // These boards use native scrolling. Leave the optional instance.fit
  // unset for the shell and offer a local reset only after a pinch.
  let reset;
  const touch = touchScroll(scroll, host.actions, scale => {
    if (host.mode === 'figure' || Boolean(reset) === (scale > 1)) return;
    if (scale > 1) {
      reset = h('button', { type: 'button', dataset: { vxAction: 'fit' },
        'aria-label': host.t('tool.fit'), onclick() { host.actions.pause?.(); touch.fit(); } }, icon('fit'));
      tools.append(reset);
    } else {
      reset.remove();
      reset = null;
    }
    rove();
  });
  // Read the scroller itself. A comparison can stack after a child has
  // mounted, and a scrollbar can also change the usable width.
  let resize;
  const visible = () => hasSize(scroll);
  function edges() {
    if (!visible()) return;
    scroll.classList.toggle('vx-more-left', scroll.scrollLeft > 1);
    scroll.classList.toggle('vx-more-right', scroll.scrollLeft + scroll.clientWidth < scroll.scrollWidth - 1);
    scroll.classList.toggle('vx-more-below', scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 1);
    scroll.classList.toggle('vx-more-above', scroll.scrollTop > 1);
  }
  const offEdges = on(scroll, 'scroll', edges, { passive: true });
  function watchWidth(update, onHeight) {
    let width = visible() ? scroll.clientWidth : 0;
    let height = scroll.clientHeight;
    resize = new ResizeObserver(() => {
      if (!root.isConnected || !visible()) {
        // Rebuild even when the pane returns at its previous width.
        width = 0;
        return;
      }
      if (width !== scroll.clientWidth) {
        width = scroll.clientWidth;
        update(new Set(['size']));
      } else if (height !== scroll.clientHeight) onHeight?.();
      height = scroll.clientHeight;
      edges();
    });
    resize.observe(scroll);
    edges();
  }
  let stopRoving, selection, focus = [], clearAt, remembered, owner, chip;
  let controlsChanged = false;
  let neighbors = () => [];
  const nodes = new Map();
  const controls = () => [...scroll.querySelectorAll('button[data-vx-key]'),
    ...scroll.querySelectorAll('button:not([data-vx-key])'), ...tools.querySelectorAll('button')];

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
    if (owner && host.mode !== 'figure' && !host.actions.clearFocus) {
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
      beforeSelect?.();
      selection = type === 'entity' ? { type, id } : { type, id, viewId: def.id };
      host.actions.select(selection, 'reader');
      emphasis();
      reveal(id);
    }
    on(button, 'click', select);
    return select;
  }
  function begin() {
    host.motion.cancel(scope);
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
    if (!el || !visible()) return null;
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
    root, scroll, scope, register, begin, finish, emphasis, rove, touch, watchWidth, edges, visible,
    instance: {
      reveal, selfCheck,
      focus(ids) { focus = ids ?? []; emphasis(); },
      focusOrder() { return Array.from(nodes.keys()); },
      unmount() {
        host.motion.cancel(scope);
        stopRoving?.();
        resize?.disconnect();
        offEdges();
        touch.destroy();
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
    h('span', { class: 'vx-seq-title' }, icon(step.kind), renderLabel(step.label, ctx), local && icon(step.outcome)),
    step.attempt ? sentence('caption.attempt', { n: step.attempt }, ctx) : null,
    evidence(step, ctx));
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
    '--center': left + span / 2 + 'px',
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
  let model, resolution, player, last, current, header, offScroll, range, laneBadges, framePlates;
  let rowHeight = 160;
  // Lanes with a shared header badge need no extra width for evidence.
  const minimumWidth = () => host.mode === 'pane' && laneBadges ? 112 : 96;
  const columns = () => Math.max(1, model.lanes.length + Number(model.outside));
  const gutter = () => model.rows.length >= 100 ? 40 : 32;
  const margins = () => gutter() + 8;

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
    if (rebuild || changed.has('lang')) {
      player = beatPlayer(cursor, host, resolution.steps, model.beats);
      laneBadges = model.lanes.some(({ entity }) => {
        const status = statusOf(entity, ctx);
        return evidenceLabel({ status, enclosing: ctx.evidence }) || rendererChecked(status, ctx, entity?.refs);
      });
    }
    if (!stage.visible()) return;
    const animate = !rebuild && player.moved(last, changed);
    last = cursor.pos;
    stage.begin();
    const preview = host.mode === 'pane' && last < 0;
    range = sequencePosition(preview ? { ...model, reveal: 'all' } : model, last,
      !!(cursor.pendingPrediction ?? host.pendingPrediction), center);
    const minimum = minimumWidth();
    const available = Math.max(minimum, scroll.clientWidth - margins());
    const visible = Math.min(columns(), Math.floor(available / minimum));
    const width = available / visible;
    const board = h('div', { class: 'vx-seq-board', style: {
      inlineSize: width * columns() + margins() + 'px',
      '--seq-gutter': gutter() + 'px',
      '--available-width': available + 'px'
    } });
    header = h('div', { class: 'vx-seq-header', role: 'group', 'aria-label': ctx.t('sequence.lanes') });
    const lines = h('div', { class: 'vx-seq-lines', 'aria-hidden': true });
    const badges = (resolution.states[last] ?? resolution.initial).badges;
    for (const lane of model.lanes) {
      const state = range.lanes[lane.index];
      const button = h('button', { type: 'button', dir: 'ltr',
        class: 'vx-seq-lane', style: { inlineSize: width - 8 + 'px' },
        'aria-label': ctx.tx(lane.name).s + ' · ' + ctx.t('sequence.' + state),
        dataset: { vxNode: lane.id, vxKey: lane.id, vxBox: lane.id, vxState: state,
          vxActive: state === 'active', vxAction: 'select' }
      }, icon(lane.kind), h('span', { dir: ctx.dir }, renderLabel(lane.name, ctx)),
      evidence(lane.entity, ctx));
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
    const dots = [], plates = [];
    for (const row of range.rows) {
      const line = h('div', { class: 'vx-seq-row', dataset: { vxBeat: row.beat } });
      for (const box of starts.get(row.index) ?? []) {
        line.append(h('div', { class: 'vx-seq-frame', dataset: { vxFrame: box.kind } },
          h('bdi', { dir: 'ltr' }, box.kind), renderLabel(box.label, ctx)));
        depth++;
      }
      const button = message(row, ctx, width, player.seek);
      if (visible < columns()) plates.push(button.querySelector('.vx-seq-plate'));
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
    if (center === undefined && (rebuild || changed.has('pos') || changed.has('size') || changed.has('lang'))) {
      scroll.scrollTop = current ? Math.max(0, current.offsetTop - 16) * stage.touch.scale : 0;
      if (current) {
        const lanes = range.current.flatMap(i => [model.rows[i].start, model.rows[i].end]);
        const first = Math.min(...lanes), last = Math.max(...lanes);
        const start = last - first < visible ? Math.floor((first + last + 1 - visible) / 2) :
          model.rows[range.current[0]].end - Math.floor(visible / 2);
        scroll.scrollLeft = Math.max(0, Math.min(columns() - visible, start)) * width * stage.touch.scale;
      } else scroll.scrollLeft = 0;
    }
    // Clamp to the visible lanes, including in a scrolled comparison pane.
    // Leave the line and its arrowhead anchored to the original endpoints.
    let firstLane;
    framePlates = () => {
      if (!plates.length) return;
      const first = Math.max(0, Math.min(columns() - visible, Math.round(scroll.scrollLeft / stage.touch.scale / width)));
      if (first === firstLane) return;
      firstLane = first;
      board.style.setProperty('--lane-start', first * width + 'px');
      for (const [i, { start, end }] of range.rows.entries()) {
        const outside = Math.max(start, end) < first || Math.min(start, end) >= first + visible;
        plates[i].style.visibility = outside ? 'hidden' : '';
      }
    };
    framePlates();
    stage.edges();
    const travel = dots.map(dot => [dot, dot.parentElement.clientWidth]);
    if (dots.length) host.motion.tween({
      scope, ms: 360,
      ease: t => t * t * (3 - 2 * t),
      update(t) {
        for (const [dot, width] of travel) dot.style.transform = 'translate(calc(' + width * t + 'px - 50%), -50%)';
      },
      done() { for (const dot of dots) dot.remove(); }
    });
  }
  return {
    ...stage.instance,
    mount(el) {
      el.append(root);
      update();
      stage.watchWidth(update);
      offScroll = on(scroll, 'scroll', () => {
        if (!stage.visible() || !framePlates) return;
        framePlates();
        if (model.rows.length <= 200) return;
        const center = Math.floor(scroll.scrollTop / rowHeight / stage.touch.scale);
        if ((range.first && center < range.first + 10) ||
            (range.end < range.count && center > range.end - 10)) update(new Set(), center);
      });
    },
    minimumWidth: () => columns() * minimumWidth() + margins(),
    focusOrder: () => model.lanes.map(lane => lane.id),
    player: () => player,
    update,
    unmount() { offScroll?.(); stage.instance.unmount(); }
  };
}

const view = { type: 'sequence', create };

return { context, statusOf, evidence, createStage, view };
})();

// engine/src/views/timeline/model.js
const __vx_74 = (function () {
const { list, own, record } = __vx_29;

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
const __vx_75 = (function () {
/** Place true-duration bars and give short bars their own label space.
 * @param {object} model @param {number} viewport
 */
function timelineLayout(model, viewport) {
  const { events, items, lanes, moments } = model;
  const ordinal = events && !items.every(item => typeof item.start === 'number');
  const min = ordinal ? 0 : Math.min(...items.map(item => item.start));
  const max = ordinal ? Math.max(0, items.length - 1) : Math.max(...items.map(item => item.end));
  const gutter = events ? 16 : Math.max(96, Math.min(148, Math.floor(viewport * .2)));
  const label = Math.max(128, Math.min(212, Math.floor(viewport * .22)));
  const width = Math.max(240, viewport - gutter - label - 16, events ? (items.length - 1) * (label + 16) : 0);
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
const __vx_76 = (function () {
const { h, svg, icon, clear } = __vx_0;
const { dataText, renderLabel, renderRich } = __vx_7;
const { own } = __vx_29;
const { renderCode } = __vx_9;
const { outcomeBadge } = __vx_39;
const { beatPlayer } = __vx_56;
const { context, createStage, evidence, statusOf } = __vx_73;
const { timelineModel, timelinePosition } = __vx_74;
const { timelineLayout, nearestMoment, dependencyRoutes } = __vx_75;

function dependencies(board, model, layout, buttons) {
  if (!model.dependencies.length) return;
  // Read every anchor once before writing paths.
  const top = buttons.map(button => button.parentElement.offsetTop + button.offsetTop);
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
  const chronology = def.variant === 'chronology' && model.events;
  // Numeric dates used to get their order from the axis. Keep the original
  // indices for the player, including ties. String dates are authored labels.
  const order = chronology && model.items.every(item => typeof item.start === 'number')
    ? [...model.items].sort((a, b) => a.start - b.start) : model.items;
  const legend = chronology && h('div', { class: 'vx-time-legend' });
  if (legend) root.insertBefore(legend, scroll);
  let player, layout, head, ctx, last, state, links;
  const buttons = [];

  function itemButton(item, style, ...children) {
    const button = h('button', {
      type: 'button', class: chronology ? 'vx-time-event' : 'vx-time-span', dir: chronology ? ctx.dir : 'ltr',
      dataset: { vxAction: 'select', vxKey: 'span.' + item.id, vxSpan: item.id, vxBox: item.id, vxNode: item.id,
        vxKind: item.item.kind, vxOutcome: item.outcome }, style
    }, ...children);
    buttons[item.index] = button;
    stage.register(item.id, button, 'span');
    return button;
  }

  function entityName(item) {
    return item.entity && (own(ctx.doc.entities, item.entity)?.name ?? item.entity);
  }

  function buildEvents(heading) {
    legend.replaceChildren(heading);
    const list = h('ol', { class: 'vx-time-events', 'aria-label': ctx.t('timeline.events') });
    for (const item of order) {
      const entity = entityName(item);
      const badge = evidence(item.item, ctx, true);
      const button = itemButton(item, {},
        h('span', { class: 'vx-time-at' }, dataText(String(item.start), ctx)),
        h('span', { class: 'vx-time-title' }, item.item.kind && icon(item.item.kind), renderLabel(item.label, ctx)),
        (badge || entity) && h('span', { class: 'vx-time-meta' }, badge, entity && renderLabel(entity, ctx)));
      list.append(h('li', null, button));
    }
    scroll.replaceChildren(h('div', { dir: ctx.dir }, list));
    stage.finish();
  }

  function build() {
    stage.begin();
    const heading = h('div', { class: 'vx-time-heading', dir: chronology ? ctx.dir : 'ltr' },
      def.unit ? h('bdi', { dir: 'ltr' }, def.unit) : null,
      def.measured ? icon('measured') : h('bdi', { dir: ctx.dir }, ctx.t('timeline.illustrative')));
    if (chronology) return buildEvents(heading);
    layout = timelineLayout(model, scroll.clientWidth);
    const board = h('div', { class: 'vx-time-board', style: {
      inlineSize: layout.total + 'px', '--lane': layout.gutter + 'px'
    } });
    const axis = h('button', {
      type: 'button', class: 'vx-time-axis', dataset: { vxKey: 'axis', vxAction: 'seek' },
      'aria-label': ctx.t('timeline.axis'), disabled: model.beats.length < 2,
      onclick(event) {
        const x = (event.clientX - axis.getBoundingClientRect().left) / stage.touch.scale;
        // Keyboard activation has no pointer coordinate. Visit the next moment.
        player.seek(event.detail ? nearestMoment(layout.positions, x) : (cursor.pos + 1) % player.count);
      }
    }, ...layout.ticks.map(tick => h('bdi', { dir: 'ltr', style: { insetInlineStart: tick.left + 'px' } }, tick.label)));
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
        const button = itemButton(item, { marginInlineStart: box.left + 'px', inlineSize: box.width + 'px' },
          model.events ? h('bdi', { dir: 'ltr' }, item.start) :
          h('span', { class: 'vx-time-bar', style: { inlineSize: box.bar + 'px' } }), label);
        line.append(button);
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

  function showEvent(pos) {
    // Move just this scroller, leaving the story and other panes in place.
    const box = buttons[pos].getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    const top = box.top - viewport.top - 12;
    const bottom = box.bottom - viewport.top + 24 - scroll.clientHeight;
    if (top < 0) scroll.scrollTop += top;
    else if (bottom > 0) scroll.scrollTop += Math.min(top, bottom);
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
    // Hidden panes still contribute their beats to the comparison player.
    if (!player || changed.has('lang')) {
      ctx = context(host, cursor);
      player = beatPlayer(cursor, host, model.items, model.beats);
    }
    host.motion.cancel(scope);
    const pos = cursor.pos;
    state = timelinePosition(model, pos);
    if (!stage.visible()) return;
    const rebuild = !buttons.length || changed.has('lang') || changed.has('size');
    if (rebuild) build();
    for (const item of model.items) {
      const button = buttons[item.index];
      const phase = state.states[item.index];
      button.dataset.vxActive = String(phase === 'active');
      button.dataset.vxState = phase;
      const label = [ctx.t('sequence.' + phase), ctx.tx(item.label).s,
        item.start, model.events ? '' : item.end, def.unit, model.events ? '' : ctx.t('outcome.' + item.outcome)];
      if (chronology) {
        const entity = entityName(item), status = statusOf(item.item, ctx);
        if (status) label.push(ctx.t('status.' + status));
        if (entity) label.push(ctx.tx(entity).s);
      }
      button.setAttribute('aria-label', label.filter(v => v !== undefined && v !== '').join(' · '));
    }
    stage.emphasis();
    if (chronology) {
      if (rebuild || changed.has('pos')) showEvent(pos);
      stage.edges();
      return;
    }
    const x = layout.positions[pos];
    head.style.insetInlineStart = layout.gutter + x + 'px';
    head.style.transform = '';
    if (!rebuild && player.moved(last, changed)) {
      const delta = layout.positions[last] - x;
      const update = t => {
        head.style.transform = t === 1 ? '' : 'translateX(' + delta * (1 - t) + 'px)';
      };
      update(0);
      host.motion.tween({ scope, ms: 360, ease: t => t * t * (3 - 2 * t), update });
    }
    if (rebuild || changed.has('pos')) {
      const scale = stage.touch.scale;
      const active = model.beats[pos].map(i => buttons[i]);
      const start = Math.min(...active.map(el => el.parentElement.offsetTop));
      const bottom = Math.max(...active.map(el => el.parentElement.offsetTop + el.offsetTop + el.offsetHeight));
      const header = scroll.querySelector('.vx-time-top').offsetHeight;
      const room = scroll.clientHeight / scale - header;
      // Keep the unit and the lane names pinned. Only pan when the next
      // span no longer fits, aligning to the start of its track.
      if (!pos) scroll.scrollTo(0, 0);
      else {
        const left = scroll.scrollLeft / scale;
        const right = Math.max(...model.beats[pos].map(i => layout.boxes[i].left + layout.boxes[i].width));
        if (x < left || right > left + scroll.clientWidth / scale - layout.gutter) {
          scroll.scrollLeft = x * scale;
        }
        const top = scroll.scrollTop / scale;
        if (start < top || bottom > top + room) scroll.scrollTop = start * scale;
      }
    }
    stage.edges();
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
      title: label, kind: item.kind, status: statusOf(item, ctx), refs: item.refs,
      sections: [{ title: ctx.t(model.events ? 'timeline.events' : 'timeline.spans'), blocks }],
      data: Object.hasOwn(item, 'data') ? [{ title: label, value: item.data }] : []
    };
  }
  return {
    ...stage.instance,
    mount(el) {
      el.append(root);
      update();
      stage.watchWidth(update, chronology ? () => showEvent(cursor.pos) : undefined);
    },
    focusOrder: () => order.map(item => item.id),
    update, panels, describe, selfCheck, player: () => player
  };
}

const view = { type: 'timeline', create };

return { view };
})();

// engine/src/views/data/schema.js
const __vx_77 = (function () {
const { SHAPES, array, object, list, record } = __vx_29;
const { expandedPaths, expressions } = __vx_47;
const { MAX_STAGES, MAX_LINEAGE } = __vx_2;
const { getPath } = __vx_41;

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
const __vx_78 = (function () {
const { diffJson, walkJson } = __vx_40;
const { getPath } = __vx_41;
const { jsonModel } = __vx_42;
const { lineageEnd, payloadSlot } = __vx_77;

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
const __vx_79 = (function () {
const { h, icon, clear, on } = __vx_0;
const { dataText, renderLabel, renderRich } = __vx_7;
const { getPath } = __vx_41;
const { renderJson } = __vx_42;
const { renderCode } = __vx_9;
const { beatPlayer } = __vx_56;
const { context, createStage, evidence, statusOf } = __vx_73;
const { schema } = __vx_77;
const { dataModel, dataPosition } = __vx_78;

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
  let first, end, stride, visible;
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
      dataset: { vxKey: item.id, vxStage: item.id, vxNode: item.id, vxAction: action,
        vxStep: resolution ? item.id : undefined, vxBeat: item.beat },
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
    const count = model.stages.length;
    const gap = 112, padding = 16;
    const available = scroll.clientWidth - 2 * padding;
    visible = count > 1 && available >= 2 * 240 + gap ? 2 : 1;
    const width = Math.max(1, (available - (visible - 1) * gap) / visible);
    stride = width + gap;
    first = count > 200 ? Math.max(0, center - 40) : 0;
    end = count > 200 ? Math.min(count, center + 41) : count;
    while (first > 0 && model.stages[first - 1].beat === model.stages[first].beat) first--;
    while (end < count && model.stages[end - 1].beat === model.stages[end].beat) end++;
    track = h('div', { class: 'vx-stage-track', style: {
      '--card': width + 'px', paddingInlineStart: padding + first * stride - (first ? gap : 0) + 'px',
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
    if (!stage.visible()) return;
    const current = state.active[0] ?? model.byBeat.get(state.previous)?.at(-1);
    const index = current?.index ?? 0;
    if (rebuild || changed.has('size') || index < first || index >= end) draw(index);
    mark();
    if (rebuild || changed.has('size') || changed.has('pos')) {
      const start = Math.max(0, Math.min(index, model.stages.length - visible));
      scroll.scrollLeft = start * stride * stage.touch.scale;
    }
    stage.edges();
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
    if (!item || !stage.visible()) return null;
    if (!cards.has(id)) { draw(item.index); mark(); }
    return stage.instance.reveal(id);
  }

  function describe(selection) {
    const item = selection?.type === 'stage' && model.byId.get(selection.id);
    if (!item) return null;
    return {
      title: item.label, kindLabel: item.op, refs: item.refs, status: statusOf(item, ctx),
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
      stage.watchWidth(update);
      offClick = on(scroll, 'click', e => {
        if (e.target.closest('.vx-json')) stage.rove();
      });
      offScroll = on(scroll, 'scroll', () => {
        if (!stage.visible() || !track || model.stages.length <= 200) return;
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

// engine/src/views/compare/view.js
const __vx_80 = (function () {
const { h, icon } = __vx_0;
const { renderLabel, renderRich } = __vx_7;
const { itemBadge } = __vx_39;
const { view: notes } = __vx_69;
const { view: sequence } = __vx_73;
const { view: timeline } = __vx_76;
const { view: data } = __vx_79;
const { view: changes } = __vx_60;
const { createPanes } = __vx_58;

function ribbon(ctx) {
  return h('span', { class: 'vc-best' }, icon('ribbon'), ctx.t('compare.best'));
}

function criteria(view, el, ctx) {
  if (view.criteria?.length) {
    const rows = h('tbody');
    for (const row of view.criteria) {
      const name = h('th', null, renderLabel(row.name, ctx), itemBadge(row.status, ctx),
        row.note && h('div', { class: 'vc-note' }, renderRich(row.note, ctx)));
      const different = new Set(row.values.map(value => ctx.tx(value).s)).size > 1;
      rows.append(h('tr', { dataset: { vxDifferent: different } }, name,
        ...row.values.map((value, i) => h('td', { dataset: { vxBest: i === row.best } },
          renderRich(value, ctx), i === row.best && ribbon(ctx)))));
    }
    const titles = view.panes.map(pane => h('th', null, renderLabel(pane.title, ctx)));
    el.append(h('div', { class: 'vx-scroll', tabindex: 0 },
      h('table', { class: 'vc-table' }, h('thead', null, h('tr', null,
        h('th', null, ctx.t('compare.criterion')), ...titles)), rows)));
  }
  if (view.verdict) el.append(h('h3', null, ctx.t('compare.verdict')), renderRich(view.verdict, ctx));
  if (view.chooseWhen?.length) {
    el.append(h('h3', null, ctx.t('compare.when')));
    for (const { pick, when } of view.chooseWhen) {
      el.append(h('article', { class: 'vx-card' }, h('strong', null, renderLabel(pick, ctx)), renderRich(when, ctx)));
    }
  }
}

function create(host) {
  const { doc, viewDef: view } = host;
  const views = new Map(doc.views.map(v => [v.id, v]));
  const panes = view.panes.map((p, i) => ({ ...p, title: () => p.title, def: views.get(p.view),
    key: view.id + '#' + i }));
  const types = new Map([['notes', notes], ['sequence', sequence], ['timeline', timeline],
    ['data', data], ['changes', changes]]);
  const stage = createPanes(host, panes, {
    child(pane) {
      const def = pane.def;
      return types.get(def.type).create({
        ...host, mode: 'pane', viewDef: def, cursor: () => pane.cursor, ctx: pane.evidence.ctx,
        get speed() { return host.speed; },
        get selection() {
          const sel = host.selection;
          return sel?.viewId ? { ...sel, viewId: def.id } : sel;
        },
        get pendingPrediction() { return host.pendingPrediction; }
      });
    }
  });
  return {
    ...stage,
    panels() {
      return [{ id: 'criteria', tab: 'doc', title: host.t('compare.criteria'), order: 10,
        render: (el, ctx) => criteria(view, el, ctx) }];
    }
  };
}

const view = { type: 'compare', create };

return { view };
})();

// engine/src/views/compare/schema.js
const __vx_81 = (function () {
const { SHAPES, object, array, list, record } = __vx_29;
const { MAX_CRITERIA, MAX_PANES, MIN_PANES } = __vx_2;
const { detached, viewInfo } = __vx_47;
const { coerceInput, defaultsOf, overlay } = __vx_14;
const { evalExpr, parseExpr } = __vx_6;
const { schema: graph } = __vx_61;

const base = SHAPES.ViewBase;
const pane = object({ title: 'Label', view: 'Id', scenario: 'Id', values: SHAPES.Scenario.fields.given,
  hue: SHAPES.Legend.fields.hue }, 'title view', base.aliases);
const criterion = object({ name: 'Label', values: array('Text'), best: { kind: 'union', items: ['Number', 'Null'] },
  note: 'Text', status: 'Status' }, 'name values', { label: 'name', title: 'name' });

function targets(view, ctx) {
  const index = new Map(list(ctx.doc.views).filter(v => record(v) && v.type !== 'compare').map(v => [v.id, v]));
  return list(view.panes).slice(0, MAX_PANES).map(p => index.get(p?.view));
}

function normalize(view, ctx) {
  if (view.level === undefined) view.level = 5;
  if (view.align !== undefined) return;
  const shared = new Set();
  // A forward reference may still have shorthand nodes or an inline flow.
  view.align = targets(view, ctx).some(target => {
    if (target?.type !== 'graph') return false;
    let nodes = target.nodes;
    if (nodes === undefined) {
      const copy = detached(target);
      graph.normalize(copy, { ...ctx, addFlow: id => id,
        flowById: id => record(target.flow) ? target.flow : ctx.flowById(id) });
      nodes = copy.nodes;
    }
    const ids = new Set(list(nodes).map(n => typeof n === 'string' ? n : n?.id).filter(Boolean));
    for (const id of ids) {
      if (shared.has(id)) return true;
      shared.add(id);
    }
    return false;
  });
}

function sameOptions(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((o, i) => {
    const p = b[i];
    if (o?.value !== p?.value) return false;
    if (!record(o?.label) || !record(p?.label)) return o?.label === p?.label;
    return o.label.ar === p.label.ar && o.label.en === p.label.en;
  });
}

function fits(input, value, scope) {
  if (!input || !coerceInput(input, value).ok) return false;
  if (input.type === 'list' && !Array.isArray(value)) return false;
  if (['number', 'range'].includes(input.type) && typeof value !== 'number') return false;
  if (!input.validate) return true;
  const result = parseExpr(input.validate);
  return !result.error && !!evalExpr(result.ast, scope).value;
}

function validate(view, ctx) {
  const count = list(view.panes).length;
  if (count < MIN_PANES || count > MAX_PANES) ctx.report('E060', 'panes', count);
  const controls = new Map();
  targets(view, ctx).forEach((target, i) => {
    const p = view.panes[i], path = 'panes[' + i + ']';
    if (!target) return ctx.report('E060', path + '.view', p?.view);
    if (!record(p)) return;
    const flow = ctx.flow(target.flow);
    const scenario = list(flow?.scenarios).find(s => s?.id === (p.scenario ?? target.scenario));
    if (p.scenario !== undefined && !scenario) ctx.report('E043', path + '.scenario', p.scenario);
    const inputs = list(flow?.inputs ?? target.inputs ?? target.params).filter(record);
    const byId = new Map();
    for (const input of inputs) {
      byId.set(input.id, input);
      const other = controls.get(input.id);
      if (other && (other.type !== input.type || !sameOptions(other.options, input.options))) {
        ctx.report('E065', path + '.view', input.id);
      }
      controls.set(input.id, input);
    }
    if (!record(p.values)) return;
    const scope = overlay(overlay(defaultsOf(inputs), scenario?.given ?? target.values), p.values);
    for (const [id, value] of Object.entries(p.values)) {
      if (!fits(byId.get(id), value, scope)) ctx.report('E046', path + '.values.' + id, id);
    }
  });
  list(view.criteria).forEach((row, i) => {
    const path = 'criteria[' + i + ']';
    if (list(row?.values).length !== count) ctx.report('E060', path + '.values', count);
    const best = row?.best;
    if (best != null && (!Number.isInteger(best) || best < 0 || best >= count)) ctx.report('E060', path + '.best', best);
  });
}

const schema = {
  type: 'compare', figure: false, modes: ['compare'],
  shape: object({ ...base.fields, type: { kind: 'const', value: 'compare' },
    panes: array(pane, MAX_PANES, MIN_PANES), align: 'Boolean', criteria: array(criterion, MAX_CRITERIA),
    verdict: 'Text', chooseWhen: array(object({ pick: 'Label', when: 'Text' }, 'pick when'))
  }, 'id type title panes', base.aliases),
  normalize, validate,
  // Pane references have the more specific E060 rule above.
  refs() { return []; },
  addressables(view, ctx) {
    const items = new Map();
    for (const target of targets(view, ctx)) {
      if (!target) continue;
      for (const item of viewInfo(ctx.doc, target).elements) items.set(item.type + ':' + item.id, item);
    }
    return [...items.values()];
  },
  cursors(view, ctx) {
    const cursors = [{ key: view.id }];
    targets(view, ctx).forEach((target, i) => {
      if (target?.type === 'timeline' || target?.stages) cursors.push({ key: view.id + '#' + i });
      if (typeof target?.flow !== 'string') return;
      const p = view.panes[i];
      cursors.push({ key: view.id + '#' + i, flowId: target.flow,
        scenario: p.scenario ?? target.scenario, values: p.values });
    });
    return cursors;
  }
};

return { schema };
})();

// engine/src/views/compare/strings.js
const __vx_82 = (function () {
const strings = {
  ar: { criterion: 'المعيار' },
  en: { criterion: 'Criterion' }
};

return { strings };
})();

// engine/src/core/theme.js
const __vx_83 = (function () {
const tokens = ['bg', 'surface', 'surface-2', 'border', 'text', 'text-2', 'text-3', 'focus'];
for (const hue of ['blue', 'purple', 'orange', 'green', 'red', 'cyan', 'gray', 'yellow', 'teal', 'pink']) {
  tokens.push(hue + '-solid', hue + '-soft', hue + '-ink');
}

let cached;
let cachedTheme;
let prefersDark;

/** @param {'light' | 'dark' | 'auto'} theme */
function applyTheme(theme) {
  const root = document.documentElement;
  if (!['light', 'dark', 'auto'].includes(theme)) return;
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  cached = undefined;
}

/** @returns {Readonly<Record<string,string>>} Canvas colours keyed by token name without the leading dashes. */
function colors() {
  const root = document.documentElement;
  let theme = root.dataset.theme;
  if (theme === 'auto') {
    prefersDark ??= matchMedia('(prefers-color-scheme: dark)');
    theme = prefersDark.matches ? 'dark' : 'light';
  }
  if (cached && cachedTheme === theme) return cached;
  const style = getComputedStyle(root);
  const values = Object.create(null);
  for (const name of tokens) values[name] = style.getPropertyValue('--' + name).trim();
  cachedTheme = theme;
  cached = Object.freeze(values);
  return cached;
}

// Custom SVG, tree and canvas labels use the same six sizes as the page.
// Resolve tokens once per render so a language or breakpoint change applies.
function typeScale(style) {
  const sizes = ['small', 'label', 'body', 'step', 'section', 'title'].map(key =>
    parseFloat(style.getPropertyValue('--size-' + key)));
  return value => {
    const requested = parseFloat(value);
    if (!Number.isFinite(requested)) return sizes[2];
    return sizes.reduce((a, b) => Math.abs(a - requested) <= Math.abs(b - requested) ? a : b);
  };
}

return { applyTheme, colors, typeScale };
})();

// engine/src/core/tree.js
const __vx_84 = (function () {
const { checkTree, visibleText } = __vx_15;
const { typeScale } = __vx_83;
const { on } = __vx_0;

/**
 * @param {HTMLElement} root
 * @param {(event:object)=>void} send
 * @returns {{render:(tree:object)=>{ok:boolean,error:string|null},destroy:()=>void}}
 */
function createTreeRenderer(root, send) {
  const data = new WeakMap();
  const keys = new WeakMap();
  let frame = null;
  let move;

  function emit(el, name, type, event) {
    const message = { name, type };
    if (data.has(el)) message.data = data.get(el);
    if (type === 'keydown') message.key = event.code;
    else {
      const box = root.getBoundingClientRect();
      message.x = event.clientX - box.left;
      message.y = event.clientY - box.top;
    }
    if (type !== 'pointermove') return send(message);
    move = message;
    if (frame === null) {
      frame = requestAnimationFrame(() => {
        frame = null;
        send(move);
      });
    }
  }

  function build(node, keyed, scaled) {
    if (typeof node === 'string') return document.createTextNode(visibleText(node));
    const el = node.ns === 'html' ? document.createElement(node.tag)
      : document.createElementNS('http://www.w3.org/2000/svg', node.tag);
    if (node.tag === 'button') el.type = 'button';
    for (const [name, value] of Object.entries(node.attrs)) {
      switch (name) {
        case 'key':
          keys.set(el, value);
          keyed.set(value, el);
          break;
        case 'data': data.set(el, value); break;
        case 'on':
          for (const [type, handler] of Object.entries(value)) {
            on(el, type, event => emit(el, handler, type, event));
          }
          break;
        case 'font-size': el.style.fontSize = scaled(value) + 'px'; break;
        case 'style':
          for (const [prop, css] of Object.entries(value)) {
            el.style.setProperty(prop, prop === 'font-size' ? scaled(css) + 'px' : css);
          }
          break;
        case 'class':
          for (const token of value.split(/\s+/)) el.classList.add('vxc-' + token);
          break;
        case 'disabled': el.disabled = value; break;
        default: el.setAttribute(name, visibleText(String(value)));
      }
    }
    for (const child of node.children) el.appendChild(build(child, keyed, scaled));
    return el;
  }

  function cancelMove() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    move = null;
  }

  function render(tree) {
    const result = checkTree(tree);
    if (!result.ok) return result;
    const keyed = new Map();
    const next = build(tree, keyed, typeScale(getComputedStyle(document.documentElement)));
    const active = document.activeElement;
    const restore = active !== root && root.contains(active);
    const path = [];
    if (restore && !keys.has(active)) {
      for (let el = active; el !== root; el = el.parentNode) {
        path.unshift(Array.prototype.indexOf.call(el.parentNode.childNodes, el));
      }
    }
    cancelMove();
    root.replaceChildren(next);
    if (restore) {
      const target = keys.has(active) ? keyed.get(keys.get(active)) :
        path.reduce((el, index) => el?.childNodes[index], root);
      target?.focus?.({ preventScroll: true });
    }
    return result;
  }

  return { render, destroy() { cancelMove(); root.replaceChildren(); } };
}

return { createTreeRenderer };
})();

// engine/src/views/custom/view.js
const __vx_85 = (function () {
const { h } = __vx_0;
const { createTreeRenderer } = __vx_84;
const { componentContext, environment, observeStage, errorCard } = __vx_13;

function create(host) {
  const { viewDef: def, sandbox } = host;
  const ctx = componentContext(host);
  const cursor = host.cursor(def.id);
  let root, stage, tree, session, stop, sent;
  let disposed = false, failed = false;

  function env() {
    return { ...environment(stage, ctx), inputs: cursor.inputs, data: def.data };
  }

  function fail(error) {
    if (disposed || failed) return;
    failed = true;
    tree.destroy();
    stage.replaceChildren(errorCard(host, error));
    if (session) sandbox.close(session);
    session = null;
  }

  function refresh() {
    if (disposed || !session || failed) return;
    const next = env();
    if (Object.keys(next).every(k => next[k] === sent[k])) return;
    sent = next;
    session.render(next).catch(fail);
  }

  async function open() {
    try {
      sent = env();
      const handle = await sandbox.openView(def.code.file, {
        env: sent, entities: Object.keys(host.doc.entities ?? {}),
        select(id) {
          if (!disposed && !failed) host.actions.select({ type: 'entity', id }, 'reader');
        },
        onTree(value) {
          if (disposed || failed) return;
          const result = tree.render(value);
          if (!result.ok) fail(result.error);
        }
      });
      if (disposed || failed) return sandbox.close(handle);
      session = handle;
      refresh();
    } catch (error) {
      fail(error);
    }
  }

  function mount(el) {
    stage = h('div', {
      class: 'vx-custom-tree', dataset: { vxTree: '' }, role: 'group', 'aria-label': host.tx(def.title).s,
      style: def.height ? { blockSize: def.height + 'px', flex: 'none' } : {}
    }, host.t('custom.loading'));
    root = h('section', { class: 'vx-scroll-stage vx-code-stage vx-custom' },
      stage);
    el.replaceChildren(root);
    tree = createTreeRenderer(stage, event => session?.event(event).catch(fail));
    stop = observeStage(host, stage, refresh);
    open();
  }

  return {
    mount,
    update(changed) {
      if (changed.has('lang')) {
        stage.setAttribute('aria-label', host.tx(def.title).s);
      }
      refresh();
    },
    player: () => null,
    inputs: () => ({ list: def.inputs ?? [], apply: 'live' }),
    reveal: () => null, focus() {},
    selfCheck: () => host.checkDom(root),
    unmount() {
      disposed = true;
      stop();
      tree.destroy();
      if (session) sandbox.close(session);
    }
  };
}

const view = { type: 'custom', create };

return { view };
})();

// engine/src/views/custom/schema.js
const __vx_86 = (function () {
const { SHAPES, object } = __vx_29;
const { MIN_HEIGHT, MAX_HEIGHT } = __vx_2;
const { codeFile, checkFile, checkInputs } = __vx_35;

const base = SHAPES.ViewBase;
const schema = {
  type: 'custom', figure: false,
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'custom' },
    code: codeFile, data: 'Json', inputs: SHAPES.Flow.fields.inputs,
    height: { kind: 'number', min: MIN_HEIGHT, max: MAX_HEIGHT }
  }, 'id type title code', base.aliases),
  normalize(view) { if (view.level === undefined) view.level = 3; },
  validate(view, ctx) {
    checkFile(view.code, 'code', ctx);
    checkInputs(view.inputs, 'inputs', ctx);
  },
  refs() { return []; },
  addressables() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};

return { schema };
})();

// engine/src/views/custom/strings.js
const __vx_87 = (function () {
const strings = {
  ar: { loading: 'جارٍ التشغيل…', hide: 'إخفاء المدخلات' },
  en: { loading: 'Starting…', hide: 'Hide inputs' }
};

return { strings };
})();

// engine/src/views/data/strings.js
const __vx_88 = (function () {
const strings = {
  ar: { stage: 'المرحلة', lineage: 'مسار الحقول', before: 'قبل', after: 'بعد', input: 'المدخل', output: 'المخرج' },
  en: { stage: 'Stage', lineage: 'Field lineage', before: 'Before', after: 'After', input: 'Input', output: 'Output' }
};

return { strings };
})();

// engine/src/views/graph/strings.js
const __vx_89 = (function () {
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
  ['compute', 'معالجة', 'Compute'], ['fitAll', 'إظهار الكل', 'Fit all'],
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

// engine/src/views/graph/view.js
const __vx_90 = (function () {
const { h, svg, icon, on, clear } = __vx_0;
const { createMeasure } = __vx_45;
const { createPanZoom, zoomAbout } = __vx_71;
const { dataText, renderLabel, sentence } = __vx_7;
const { combinedEvidence, itemBadge } = __vx_39;
const { defaultStatus, effectiveBasis } = __vx_34;
const { own } = __vx_29;
const { dirOf } = __vx_5;
const { nodeFace } = __vx_51;
const { schema } = __vx_61;
const { strings } = __vx_89;
const { visibleModel, keyedEdges, filtersOf } = __vx_53;
const { fitBounds, layout, project, stageArea, storyFrame } = __vx_54;
const { center, edgeBox, pointAt, intersects, crossesBox, titleBox } = __vx_52;
const { marksAt, beatPlayer, packet, packetBadge, travelPath } = __vx_55;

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

// Measure once at the smallest normal zoom. A camera move then changes
// only the transform, never the line breaks, routes or shape of a card.
const minZoom = 0.8;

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
  const travel = {}, movement = {}, camera = {};
  const inMenu = !!host.toolMenu;
  const band = host.mode === 'full' ? 'full' : 'compact';
  const cleanups = [];
  let stage, world, layer, overlay, decoration, toolbar, navigation, tooltip, pan, measure;
  let sizes, model, graph, cursor, context, lastPos, lastResolution, layoutWidth, rankGap;
  let order = [], focused, selection = host.selection, spotlight = [], reach = null, hovered, timer;
  let legendOpen = false, suppressStep = false, fitted = false, reported = false;
  let transform = { x: 0, y: 0, k: 1 }, adjustment = { x: 0, y: 0, k: 1 };
  let overview = false, syncing = false, manual = false, fittedArea;
  const hasSize = () => stage.clientWidth > 0 && stage.clientHeight > 0;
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
      basis, evidence: host.ctx?.evidence, status: defaultStatus(basis, false) };
  }

  function badge(item, refs) {
    return itemBadge(item.status, context, refs);
  }

  function label(value, className) {
    return h('span', { class: className, dir: context.dir }, renderLabel(value, context));
  }

  function nodeCard(n) {
    const custom = declarations.get(n.kind);
    const name = tx(n.name).s;
    const { tile, copy, hue } = nodeFace(n, custom, kindName(n.kind), context);
    const evidence = badge(n, own(doc.entities, n.id)?.refs);
    if (evidence) copy.append(evidence);
    const hops = reach?.get(n.id);
    if (hops) copy.append(h('bdi', { class: 'vg-hops', dir: 'ltr' }, hops));
    const el = button('graph-select', { class: 'vg-node', dir: context.dir, tabindex: -1, title: name,
      'aria-label': name + ' · ' + kindName(n.kind), dataset: { vxNode: n.id, kind: n.kind, drill: !!n.drill,
        hue, emphasis: n.emphasis ?? '', vxStatus: n.status ?? '' }
    }, tile, copy);
    el.append(markRow());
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
    g.collapsed && sentence('item.members', { n: g.count }, context), g.collapsed && markRow());
  }

  function edgePlate(e) {
    const count = e.count > 1;
    const glyph = ['data', 'event'].includes(e.kind) && icon(e.kind);
    const { status, badges } = combinedEvidence(e.members, context);
    const visible = count || e.label || badges.length || glyph;
    return button('graph-select', { class: 'vg-plate', dir: context.dir, tabindex: -1,
      'aria-label': [edgeName(e), tx(e.label).s, count ? e.count : null].filter(Boolean).join(' · '),
      dataset: { vxEdge: e.key, vxStatus: status ?? '', blank: !visible, merged: count }
    }, h('span', { class: 'vg-edge-copy' }, count && h('bdi', { dir: 'ltr' }, '×' + e.count),
      !count && glyph, !count && e.label && label(e.label, 'vg-edge-label'), ...badges), markRow());
  }

  function markRow() {
    return h('span', { class: 'vg-marks', dir: context.dir });
  }

  function readSizes() {
    const bin = h('div', { class: 'vg-world vg-sizing', 'aria-hidden': true, dataset: { band } });
    const nodes = new Map(), titles = new Map(), labels = new Map(), entries = [];
    const samples = new Map();
    // Opening the chapter must not reserve space for future packets. On a
    // phone, measure the current beat too so both endpoints can share a frame.
    function sample(frame) {
      for (const [id, value] of frame) {
        const signature = JSON.stringify([value.failure, value.count, value.work?.length, value.inputs,
          value.badges, value.outcomes.map(s => [s.outcome, s.attempt]), value.packets?.map(s => s.reason ?? s.label)]);
        if (!samples.has(id)) samples.set(id, new Map());
        samples.get(id).set(signature, value);
      }
    }
    if (inMenu && (cursor?.pos < 0 || stage.clientWidth < 500)) sample(marksAt(model, cursor, flow).marks);
    else marksAt(model, cursor, flow, sample);
    function add(table, key, el) {
      const serial = entries.length;
      table.set(serial, el);
      entries.push(key);
      bin.append(el);
    }
    function measureRows(table, id, control) {
      if (control.dataset.blank !== 'true') add(table, id, control);
      for (const value of samples.get(id)?.values() ?? []) {
        const parts = passMarks(value);
        if (!parts.length) continue;
        const sample = control.cloneNode(true);
        sample.querySelector('.vg-marks').append(...parts);
        add(table, id, sample);
      }
    }
    // Two branches can share a phone-width rank at the label floor.
    // Leave single nodes the full width, especially drill-down titles.
    const branchWidth = Math.floor(((stage.clientWidth - 24) / minZoom - 16) / 2) - 1;
    for (const v of familyViews) {
      const visible = visibleModel(v, { collapsed });
      const children = new Map();
      if (inMenu && stage.clientWidth < 500 && v.layout?.mode === 'layered' && !v.groups?.length) {
        for (const edge of visible.edges) {
          if (!children.has(edge.from)) children.set(edge.from, new Set());
          children.get(edge.from).add(edge.to);
        }
      }
      const siblings = new Set([...children.values()].flatMap(ids => ids.size > 1 ? [...ids] : []));
      for (const n of v.nodes) {
        const card = nodeCard(n);
        if (siblings.has(n.id)) card.style.maxInlineSize = Math.min(270, Math.max(180, branchWidth)) + 'px';
        measureRows(nodes, n.id, card);
      }
      for (const g of visible.groups) {
        if (g.collapsed) measureRows(nodes, g.id, groupTab(g));
        else add(titles, g.id, groupTab(g));
      }
      for (const e of visible.edges) measureRows(labels, e.key, edgePlate(e));
    }
    stage.append(bin);
    const measured = measure.read(nodes, labels);
    const headers = measure.read(titles, new Map()).nodes;
    bin.remove();
    function maxima(values) {
      const result = new Map();
      for (const [serial, size] of values) {
        const id = entries[serial], old = result.get(id);
        // offsetWidth rounds fractional advances, so reserve the pixel that
        // can otherwise push the last word or flex item onto another line.
        result.set(id, { width: Math.max(old?.width ?? 0, size.width + 1), height: Math.max(old?.height ?? 0, size.height + 1) });
      }
      return result;
    }
    sizes = { nodes: maxima(measured.nodes), titles: maxima(headers), edgeLabels: maxima(measured.edgeLabels) };
  }

  function rankSpacing() {
    if (!inMenu || combined.layout?.spacing !== 'normal' || combined.groups?.length) return;
    if (stage.clientWidth < 500) return 16;
    if (stage.clientHeight < 540 && (cursor?.pos ?? -1) < 0) return 24;
    return combined.nodes.length <= 5 ? 80 : 64;
  }

  function geometry(set) {
    layoutWidth = stage.clientWidth;
    const narrow = layoutWidth <= 800 || (inMenu && combined.nodes.length <= 5 && !combined.layout?.dir);
    rankGap = rankSpacing();
    const nodeGap = rankGap && layoutWidth < 500 ? 16 :
      rankGap && layoutWidth >= 600 && combined.nodes.length <= 5 ? 88 : 40;
    const cacheKey = JSON.stringify(['graph', combined.id, narrow, rankGap, nodeGap, [...set].sort(), [...expandedRows].sort(),
      ...[...sizes.nodes, ...sizes.titles, ...sizes.edgeLabels].map(([id, v]) => [id, v.width, v.height])]);
    if (!cache.has(cacheKey)) {
      const source = visibleModel(combined, { collapsed: set });
      if (narrow && [undefined, 'layered', 'lanes'].includes(source.layout.mode)) {
        source.layout = { ...source.layout, dir: 'TB' };
      }
      source.layout = { ...source.layout, rankGap, nodeGap };
      const result = layout(source, sizes);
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
    let row = wrap;
    if (box.expanded) {
      row = h('div', { class: 'vg-header', dir: context.dir });
      const title = titleBox(box);
      position(row, { ...title, x: title.x - box.x, y: title.y - box.y });
      wrap.append(row);
    }
    row.append(control);
    if (group) {
      row.append(button('graph-group-info', { class: 'vg-extra', tabindex: -1,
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
    if (!box.expanded) marks.set(id, control.querySelector('.vg-marks'));
    world.append(wrap);
  }

  function addEdge(edge) {
    const path = graph.paths.get(edge.key);
    if (!path) return;
    const { group } = strokeFor(path, edge);
    layer.append(group);
    lines.set(edge.key, group);
    const control = edgePlate(edge);
    const wrap = h('div', { class: 'vg-edge', dataset: { element: edge.key } });
    position(wrap, edgeBox(path));
    wrap.append(control);
    controls.set(edge.key, control);
    wrappers.set(edge.key, wrap);
    marks.set(edge.key, control.querySelector('.vg-marks'));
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

  function render(restore = false, animate = false) {
    motion.cancel(travel);
    motion.cancel(movement);
    hideTip();
    controls.clear();
    lines.clear();
    marks.clear();
    wrappers.clear();
    clear(world);
    tooltip.dir = context.dir;
    model = viewModel();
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
    return draw(animate);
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
    for (const input of value.inputs ?? []) {
      const text = input.option ? renderLabel(input.option, context) :
        typeof input.value === 'boolean' ? t(input.value ? 'input.on' : 'input.off') : dataText(String(input.value), context);
      parts.push(h('span', { class: 'vg-badge' }, renderLabel(input.label, context), ' · ', text));
    }
    for (const s of value.outcomes) {
      if (s.outcome !== 'ok' && !value.packets?.some(p => p.id === s.id)) parts.push(h('span', { dataset: { outcome: s.outcome } },
        icon(s.outcome), s.outcome === 'retry' && s.attempt && h('bdi', { dir: 'ltr' }, s.attempt)));
    }
    for (const text of value.badges) parts.push(label(text, 'vg-badge'));
    for (const step of value.packets ?? []) parts.push(packetBadge(step, context));
    return parts;
  }

  function draw(animate) {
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
      wrappers.get(id).dataset.affected = String(!!value?.affected);
      marks.get(id)?.replaceChildren(...(value ? passMarks(value) : []));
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
      if (animate) {
        const dock = [...(marks.get(link.edge ?? link.to)?.querySelectorAll('[data-vx-docked]') ?? [])]
          .find(el => el.dataset.vxDocked === link.step.id);
        if (dock) packet(decoration, link, stroke, context, dock, travel);
      }
    }
    const outside = stage.querySelector('[data-vx-outside]');
    outside.hidden = !state.outside.length;
    outside.textContent = state.outside.length ? t('caption.outside') : '';
    outside.dataset.vxOutside = state.outside.join(' ');
    emphasis(state);
    return state;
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
        const text = name === 'fit' ? local('fitAll') : t('tool.' + name);
        navigation.append(button('graph-' + name, { class: inMenu ? 'vx-button' : '',
          'aria-label': text, title: text }, icon(name), inMenu && name === 'fit' && text));
      }
    }
    if (owner && (!actions.clearFocus || owner === 'filter')) {
      const word = t('focus.' + owner, { n: (cursor?.pos ?? 0) + 1 });
      toolbar.append(button('graph-clear', { class: inMenu ? 'vx-button' : '', 'aria-label': t('focus.clear'), title: t('focus.clear'),
        dataset: { owner } }, sentence('focus.chip', { owner: word }, context), icon('close')));
    }
    if (!inMenu) toolbar.append(button('graph-legend', { 'aria-expanded': legendOpen, 'aria-label': t('legend'),
      title: t('legend') }, icon('legend')));
    if (inMenu || legendOpen) {
      const menu = h('div', { class: inMenu ? 'vx-choices' : 'vg-legend' });
      const entries = new Set(view.nodes.flatMap(n => filtersOf(n, doc.entities)));
      for (const value of entries) {
        const k = value.slice(value.indexOf(':') + 1);
        const kind = value.startsWith('kind:'), status = value.startsWith('status:');
        menu.append(button('graph-filter', { class: inMenu ? 'vx-button' : '', dataset: { filter: value }, 'aria-pressed': filters.has(value) },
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

  // A distant plate may not fit even at the minimum readable zoom. Use
  // the routed box so panning can reveal it again without remeasuring.
  function frameLabels({ x, y, k }) {
    const { width, height } = viewport();
    for (const [id, { label }] of graph.paths) {
      if (!label) continue;
      const left = x + label.x * k, top = y + label.y * k;
      const clipped = left < 0 || top < 0 || left + label.width * k > width || top + label.height * k > height;
      wrappers.get(id).style.visibility = clipped ? 'hidden' : '';
    }
  }

  function applyTransform(next) {
    transform = next;
    frameLabels(next);
    const { x, y, k } = next;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    const out = navigation.querySelector('[data-vx-action="graph-zoomout"]');
    const into = navigation.querySelector('[data-vx-action="graph-zoomin"]');
    if (out) out.disabled = k <= minZoom;
    if (into) into.disabled = k >= 1;
  }

  // An explicit overview may be smaller than the pan controller's floor.
  function placeViewport(next) {
    if (next.k !== pan.transform.k) {
      const { width, height } = viewport();
      const k = Math.max(0.25, Math.min(1, next.k));
      syncing = true;
      pan.fit({ x: 0, y: 0, width: width / k, height: height / k }, 0);
      syncing = false;
    }
    const raw = pan.transform;
    adjustment = { x: (next.x - raw.x) / raw.k, y: (next.y - raw.y) / raw.k, k: next.k / raw.k };
    applyTransform(next);
  }

  function change(raw) {
    if (syncing) return;
    motion.cancel(camera);
    manual = true;
    paused();
    fitted = false;
    const requested = raw.k * adjustment.k;
    const k = Math.min(1, Math.max(Math.min(minZoom, transform.k), requested));
    const next = { x: raw.x + raw.k * adjustment.x, y: raw.y + raw.k * adjustment.y, k };
    if (requested !== k) {
      // Clamp the pointer-centred translation by the same fraction as zoom.
      const fraction = (k - transform.k) / (requested - transform.k);
      next.x = transform.x + (next.x - transform.x) * fraction;
      next.y = transform.y + (next.y - transform.y) * fraction;
    }
    if (requested !== k || adjustment.k !== 1 && k <= 1) placeViewport(next);
    else applyTransform(next);
  }

  function availableArea(bounds) {
    const rect = stage.getBoundingClientRect();
    if (inMenu) {
      const pad = rect.width < 500 || rect.height < 400 ? 12 : 24;
      return { x: pad, y: pad, width: Math.max(1, rect.width - 2 * pad), height: Math.max(1, rect.height - 2 * pad) };
    }
    const insets = { left: 0, right: 0, top: 0, bottom: 0 };
    for (const el of [toolbar, navigation]) {
      const control = el.getBoundingClientRect();
      if (!control.width || !control.height) continue;
      if (el === toolbar) insets.top = control.bottom - rect.top;
      else insets.bottom = rect.bottom - control.top;
      if (control.left - rect.left < rect.right - control.right) {
        insets.left = Math.max(insets.left, control.right - rect.left);
      } else insets.right = Math.max(insets.right, rect.right - control.left);
    }
    return stageArea(bounds, rect, insets);
  }

  function frameStep(state, area) {
    const active = new Set(), neighbours = new Set();
    for (const [id, value] of state.marks) {
      if (value.active && graph.boxes.has(id)) active.add(id);
    }
    for (const [id, value] of state.marks) if (value.sender) active.add(id);
    const r = cursor?.resolution;
    for (const i of r?.beats[cursor.pos] ?? []) {
      for (const id of r.steps[i].focus ?? []) if (idFor(id)) active.add(idFor(id));
    }
    for (const link of state.current) if (link.edge) active.add(link.edge);
    if (!active.size) {
      const entry = r?.steps[0];
      active.add(idFor(entry?.from ?? entry?.at) ?? idFor(view.nodes[0]?.id));
    }
    if (!world.contains(stage.ownerDocument.activeElement)) rove(active.values().next().value);
    for (const id of active) {
      for (const peer of neighbourhood(id)) neighbours.add(peer);
      for (const group of model.index.ancestors.get(id) ?? []) neighbours.add(group);
    }
    return storyFrame(graph, active, neighbours, area, minZoom, inMenu ? viewport() : area);
  }

  function fitGraph(state, animate = false) {
    motion.cancel(camera);
    fitted = false;
    if (!hasSize()) {
      fittedArea = undefined;
      return;
    }
    hideTip();
    const area = availableArea(graph.bounds);
    fittedArea = area;
    const whole = fitBounds(graph.bounds, area, 1);
    const fits = overview || whole.k >= minZoom;
    const next = fits ? whole : frameStep(state, area);
    const start = transform;
    if (!animate || start.k < minZoom || (start.x === next.x && start.y === next.y && start.k === next.k)) {
      placeViewport(next);
      fitted = fits;
      return;
    }
    motion.tween({ scope: camera, ms: 360, ease: t => t * t * (3 - 2 * t),
      update(t) {
        if (t === 1) return placeViewport(next);
        placeViewport({ x: start.x + (next.x - start.x) * t, y: start.y + (next.y - start.y) * t,
          k: start.k + (next.k - start.k) * t });
      },
      done() { fitted = fits; }
    });
  }

  function fit() {
    paused();
    overview = true;
    manual = false;
    fitGraph();
  }

  function zoom(direction) {
    motion.cancel(camera);
    manual = true;
    paused();
    fitted = false;
    const factor = direction < 0 ? Math.max(1 / 1.2, minZoom / transform.k) : Math.min(1.2, 1 / transform.k);
    if (factor === 1) return;
    if (direction < 0 && factor >= 1) return;
    const { width, height } = viewport();
    placeViewport(zoomAbout(transform, { x: width / 2, y: height / 2 }, factor));
  }

  function relayout(id, restore) {
    motion.cancel(camera);
    const old = graph, anchor = old.boxes.get(id);
    readSizes();
    graph = geometry(collapsed);
    const target = graph.boxes.get(id);
    const state = render(restore);
    fitted = false;
    if (overview || !anchor || !target) {
      overview = manual = false;
      fitGraph(state);
      bringIntoView(id);
      return;
    }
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
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    relayout(id, true);
  }

  function bringIntoView(id) {
    const el = controls.get(id);
    if (!el || !hasSize()) return null;
    motion.cancel(camera);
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
    if (changed || overview) {
      overview = manual = false;
      resizeLabels();
    }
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
      fit();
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
      bringIntoView(next);
      rove(next, true);
    }
  }

  function targetId(el) {
    if (!el?.closest) return;
    return el.closest('[data-element]')?.dataset.element ?? el.closest('[data-vx-edge-line]')?.dataset.vxEdgeLine;
  }

  function hideTip() {
    clearTimeout(timer);
    hovered = null;
    tooltip.hidden = true;
    for (const el of [...wrappers.values(), ...lines.values()]) delete el.dataset.neighbour;
  }

  function showTip(id) {
    hideTip();
    const target = controls.get(id);
    if (!target) return;
    hovered = id;
    for (const key of neighbourhood(id)) {
      for (const el of [wrappers.get(key), lines.get(key)]) if (el) el.dataset.neighbour = 'true';
    }
    const item = model.index.nodes.get(id) ?? model.index.groups.get(id) ?? model.byKey.get(id);
    tooltip.replaceChildren(label(item.name ?? item.label ?? edgeName(item), 'vg-name'));
    const summary = item.summary ?? item.text;
    if (summary) tooltip.append(host.renderRich(summary));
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
    relayout(id, true);
  }

  function click(event) {
    const action = event.target.closest('[data-vx-action]');
    const id = targetId(event.target);
    if (id) rove(id, true);
    switch (action?.dataset.vxAction) {
      case 'graph-fit': fit(); return;
      case 'graph-zoomin':
      case 'graph-zoomout':
        zoom(action.dataset.vxAction === 'graph-zoomin' ? 1 : -1);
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
      case 'graph-group-info': select(id); return;
    }
    if (!id && (toolbar.contains(event.target) || tooltip.contains(event.target))) return;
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
    const findings = [...host.checkDom(stage, fitted ? null : world)];
    const add = (type, ids, note) => findings.push({ type, view: view.id, ids, note });
    const nodes = [], plates = [];
    if (!hasSize() || !controls.size) add('empty', [], 'Empty graph stage');
    if (!graph) return findings;
    for (const [id, box] of graph.boxes) {
      const rect = box.expanded ? titleBox(box) : box;
      for (const [other, b] of nodes) {
        if (intersects(rect, b, -2)) add('overlap', [id, other], 'Cards or group titles overlap');
      }
      nodes.push([id, rect]);
    }
    for (const [id, path] of graph.paths) {
      const edge = model.byKey.get(id);
      for (const [key, box] of nodes) {
        if (!path.exhausted && key !== edge.from && key !== edge.to && crossesBox(path.points, box)) {
          add('edge-through-node', [id, key], 'Edge crosses a card or group title');
        }
      }
      if (!path.label) continue;
      for (const [key, box] of plates) {
        if (intersects(path.label, box)) add('label-collision', [id, key], 'Edge plates intersect');
      }
      plates.push([id, path.label]);
    }
    // Compare with the area that produced the transform, even before a pending resize.
    const stageRect = stage.getBoundingClientRect(), area = fittedArea;
    const outside = (x, y, width, height) => x < area.x - 1 || y < area.y - 1 ||
      x + width > Math.min(stageRect.width, area.x + area.width) + 1 ||
      y + height > Math.min(stageRect.height, area.y + area.height) + 1;
    if (fitted) {
      const { x, y, width, height } = graph.bounds;
      const left = transform.x + x * transform.k, top = transform.y + y * transform.k;
      if (outside(left, top, width * transform.k, height * transform.k)) {
        add('offstage', [], 'Graph extends beyond fitted stage');
      }
    }
    for (const [id, el] of controls) {
      const box = (graph.boxes.get(id)?.expanded ? wrappers.get(id) : el).getBoundingClientRect();
      if (fitted && outside(box.left - stageRect.left, box.top - stageRect.top, box.width, box.height)) {
        add('offstage', [id], 'Outside fitted bounds');
      }
      for (const label of el.querySelectorAll('bdi[lang]')) {
        const style = getComputedStyle(label);
        if (!label.getClientRects().length || style.visibility === 'hidden') continue;
        if (style.direction !== label.dir) add('direction', [id], 'Label direction changed');
        const font = parseFloat(style.fontSize), arabic = dirOf(label.textContent) === 'rtl';
        if (font < (arabic ? 13 : 11) || !overview && font * transform.k < (arabic ? 13 : 12) - 0.01) {
          add('tiny', [id], 'Label below minimum readable size');
        }
        if (label.clientWidth && (label.scrollWidth > label.clientWidth + 1 ||
            label.scrollHeight > label.clientHeight + 1) && style.textOverflow !== 'ellipsis' &&
            !(parseInt(style.webkitLineClamp, 10) > 0)) add('clipped', [id], 'Label exceeds its box');
      }
    }
    return findings;
  }

  function resizeLabels(animate = false) {
    if (!hasSize()) {
      fittedArea = undefined;
      return;
    }
    readSizes();
    graph = geometry(collapsed);
    const state = render(world.contains(stage.ownerDocument.activeElement), animate);
    if (manual) applyTransform(transform);
    else fitGraph(state);
  }

  function mount(el) {
    cursor = getCursor();
    refresh();
    model = viewModel();
    world = h('div', { class: 'vg-world' });
    toolbar = h('div', { class: inMenu ? 'vx-choices' : 'vg-tools' });
    navigation = h('div', { class: inMenu ? 'vx-choices' : 'vg-navigation' });
    if (inMenu) {
      host.toolMenu.append(navigation, toolbar);
      cleanups.push(on(host.toolMenu, 'click', event => {
        if (event.target.closest('button')) click(event);
      }));
    }
    tooltip = h('div', { class: 'vg-tooltip', role: 'tooltip', hidden: true });
    const outside = h('span', { class: 'vg-outside', dataset: { vxOutside: '' }, hidden: true });
    stage = h('div', { class: 'vg-stage', dir: 'ltr', role: 'group', 'aria-label': tx(view.title).s,
      dataset: { vxView: view.id } }, world, !inMenu && toolbar, !inMenu && navigation, tooltip, outside);
    el.append(stage);
    let dragged = false;
    cleanups.push(
      on(stage, 'pointerdown', () => {
        motion.cancel(camera);
        dragged = false;
      }),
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
        timer = setTimeout(() => showTip(id), 300);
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
    resizeLabels();
    document.fonts.ready.then(() => {
      if (stage.isConnected) resizeLabels();
    });
    // The shell can finish laying out the caption and player after mount,
    // without a window resize. Preserve a reader's manual viewport.
    const observer = new ResizeObserver(() => {
      if (!stage.isConnected || !hasSize()) return;
      if (manual && fittedArea) return frameLabels(transform);
      if (!fittedArea || stage.clientWidth !== layoutWidth || rankGap !== rankSpacing()) {
        resizeLabels();
        return;
      }
      const area = availableArea(graph.bounds);
      if (area.width !== fittedArea.width || area.height !== fittedArea.height ||
          area.x !== fittedArea.x || area.y !== fittedArea.y) {
        // Scrolling the introduction changes the viewport height, not the
        // measured graph. Preserve the travelling packet and the live controls.
        fitGraph(marksAt(model, cursor, flow));
      }
    });
    observer.observe(stage);
    if (!inMenu) {
      observer.observe(toolbar);
      observer.observe(navigation);
    }
    cleanups.push(() => observer.disconnect());
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function update(changed) {
    cursor = getCursor();
    const prior = context.status;
    refresh();
    if (changed.has('selection') && 'selection' in host) selection = host.selection;
    const moved = changed.has('reset') || cursor?.pos !== lastPos || cursor?.resolution !== lastResolution;
    if (moved) {
      suppressStep = false;
      manual = overview = false;
    }
    const advance = changed.has('pos') && cursor?.resolution === lastResolution && cursor?.pos === lastPos + 1;
    const remeasure = inMenu && moved && (cursor?.pos < 0 || lastPos < 0 || stage.clientWidth < 500);
    if (!graph || !hasSize() || remeasure || prior !== context.status || cursor?.resolution !== lastResolution ||
        changed.has('lang') || changed.has('size')) {
      stage.setAttribute('aria-label', tx(view.title).s);
      resizeLabels(advance);
    } else {
      const state = changed.has('theme') ? render(world.contains(stage.ownerDocument.activeElement)) : draw(advance);
      if (moved) fitGraph(state, true);
      else if (changed.has('theme')) frameLabels(transform);
    }
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function unmount() {
    for (const off of cleanups) off();
    for (const scope of [travel, movement, camera]) motion.cancel(scope);
    clearTimeout(timer);
    measure.destroy();
    pan.destroy();
    stage.remove();
  }

  return {
    mount, update, reveal, selfCheck, describe, unmount,
    focus(ids = [], hops = null) {
      if (hops === reach && ids.length === spotlight.length && ids.every((id, i) => id === spotlight[i])) return;
      spotlight = ids;
      if (hops !== reach) {
        reach = hops;
        resizeLabels();
        if (selection) bringIntoView(idFor(selection.id));
      } else if (graph) draw(false);
    },
    focusOrder: () => [...order],
    player: () => beatPlayer(cursor, host),
    zoomIn: () => zoom(1), zoomOut: () => zoom(-1), fit
  };
}

const view = { type: 'graph', create };

return { view };
})();

// engine/src/views/notes/schema.js
const __vx_91 = (function () {
const { SHAPES, object, array } = __vx_29;
const { MAX_BLOCKS, MIN_LEVEL } = __vx_2;

const base = SHAPES.ViewBase;
const schema = {
  type: 'notes',
  shape: object({ ...base.fields, type: { kind: 'const', value: 'notes' }, blocks: array('Block', MAX_BLOCKS) },
    'id type title blocks', base.aliases),
  figure: false,
  normalize(view) {
    if (!Object.hasOwn(view, 'level')) view.level = MIN_LEVEL;
  },
  validate() {},
  refs() { return []; },
  addressables() { return []; },
  cursors() { return []; }
};

return { schema };
})();

// engine/src/views/notes/strings.js
const __vx_92 = (function () {
const strings = {
  ar: { notes: 'ملاحظات' },
  en: { notes: 'Notes' }
};

return { strings };
})();

// engine/src/views/sequence/strings.js
const __vx_93 = (function () {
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

// engine/src/core/replay.js
const __vx_94 = (function () {
const { MAX_CANVAS_PIXELS, DEFAULT_FONT, DEFAULT_STROKE } = __vx_2;
const { checkDisplayList, visibleText } = __vx_15;
const { dirOf } = __vx_5;
const { colors, typeScale } = __vx_83;

const aliases = new Map([
  ['text', 'text'], ['muted', 'text-2'], ['line', 'border'], ['surface', 'surface'], ['accent', 'focus']
]);

/**
 * Coordinates are in CSS pixels. Invert x, y and scale for pointer events.
 * @param {number} width @param {number} height @param {{width:number,height:number}} [world]
 */
function worldTransform(width, height, world) {
  if (!world) return { x: 0, y: 0, scale: 1 };
  const scale = Math.min(width / world.width, height / world.height);
  return { x: (width - world.width * scale) / 2, y: (height - world.height * scale) / 2, scale };
}

function rect(ctx, x, y, w, h, radius) {
  if (!radius) return ctx.rect(x, y, w, h);
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.moveTo(x + w / 2, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {unknown[][]} list
 * @param {{width?:number,height?:number,world?:{width:number,height:number}}} [options]
 * @returns {{ok:boolean,error:string|null}}
 */
function replay(canvas, list, { width = canvas.clientWidth, height = canvas.clientHeight, world } = {}) {
  const result = checkDisplayList(list);
  if (!result.ok) return result;
  const ctx = canvas.getContext('2d');
  if (!ctx || !(width > 0 && height > 0)) return { ok: false, error: 'Canvas unavailable.' };
  const palette = colors();
  const css = getComputedStyle(document.documentElement);
  const ui = css.getPropertyValue('--font-ui');
  const mono = css.getPropertyValue('--font-code');
  const scaled = typeScale(css);
  const font = (size, options) => (options?.bold ? '600 ' : '400 ') + scaled(size) + 'px ' + (options?.mono ? mono : ui);
  const paint = name => name === null || name.startsWith('#') ? name : palette[aliases.get(name) ?? name + '-solid'];
  const ratio = Math.min(devicePixelRatio, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
  const w = Math.floor(width * ratio);
  const h = Math.floor(height * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const { x, y, scale } = worldTransform(width, height, world);
  let fill = null;
  let stroke = palette.text;
  const stack = [];

  function shape(closed) {
    if (closed && fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function draw([name, a, b, c, d, e]) {
    switch (name) {
      case 'fill': fill = paint(a); return;
      case 'stroke': stroke = paint(a); ctx.lineWidth = b ?? DEFAULT_STROKE; return;
      case 'alpha': ctx.globalAlpha = a; return;
      case 'dash': ctx.setLineDash(a || b ? [a, b] : []); return;
      case 'font': ctx.font = font(a, b); return;
      case 'save':
        stack.push({ fill, stroke, alpha: ctx.globalAlpha, width: ctx.lineWidth, dash: ctx.getLineDash(),
          font: ctx.font, transform: ctx.getTransform() });
        return;
      case 'restore': {
        const saved = stack.pop();
        if (!saved) return;
        fill = saved.fill;
        stroke = saved.stroke;
        ctx.globalAlpha = saved.alpha;
        ctx.lineWidth = saved.width;
        ctx.setLineDash(saved.dash);
        ctx.font = saved.font;
        ctx.setTransform(saved.transform);
        return;
      }
      case 'translate': ctx.translate(a, b); return;
      case 'rotate': ctx.rotate(a); return;
      case 'scale': ctx.scale(a, b); return;
      case 'text':
        ctx.fillStyle = fill ?? palette.text;
        ctx.direction = dirOf(a);
        ctx.textAlign = d?.align ?? 'start';
        ctx.textBaseline = d?.baseline ?? 'middle';
        ctx.fillText(visibleText(a), b, c);
        return;
    }
    ctx.beginPath();
    switch (name) {
      case 'line':
      case 'arrow': {
        if (!stroke) return;
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        shape(false);
        if (name === 'line') return;
        const angle = Math.atan2(d - b, c - a);
        const length = Math.max(6, 4 * ctx.lineWidth);
        ctx.beginPath();
        ctx.moveTo(c, d);
        for (const offset of [-0.45, 0.45]) {
          ctx.lineTo(c - length * Math.cos(angle + offset), d - length * Math.sin(angle + offset));
        }
        ctx.closePath();
        ctx.fillStyle = stroke;
        ctx.fill();
        return;
      }
      case 'arc': ctx.arc(a, b, c, d, e); return shape(false);
      case 'rect': rect(ctx, a, b, c, d, e); break;
      case 'circle': ctx.arc(a, b, c, 0, Math.PI * 2); break;
      case 'ellipse': ctx.ellipse(a, b, c, d, 0, 0, Math.PI * 2); break;
      case 'poly':
        if (!a.length) return;
        ctx.moveTo(a[0][0], a[0][1]);
        for (let i = 1; i < a.length; i++) ctx.lineTo(a[i][0], a[i][1]);
        if (b) ctx.closePath();
        return shape(b);
    }
    shape(true);
  }

  ctx.save();
  try {
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.lineWidth = DEFAULT_STROKE;
    ctx.font = font(DEFAULT_FONT);
    for (const command of list) draw(command);
  } finally {
    ctx.restore();
  }
  return result;
}

return { worldTransform, replay };
})();

// engine/src/views/simulation/model.js
const __vx_95 = (function () {
const { MAX_FRAME_DELTA_MS, MAX_TICK_STEPS } = __vx_2;

/** Seconds waiting for the Worker, never more than one batch behind.
 * @param {number} acc @param {number} deltaMs @param {number} speed
 * @param {number} dt @param {boolean} pending */
function advance(acc, deltaMs, speed, dt, pending) {
  acc += Math.min(MAX_FRAME_DELTA_MS, Math.max(0, deltaMs)) * speed / 1000;
  let steps = 0;
  while (acc >= dt && steps < MAX_TICK_STEPS) {
    steps++;
    acc -= dt;
  }
  const slow = acc >= dt;
  if (slow) acc = 0;
  if (steps && pending) {
    acc = Math.min(acc + steps * dt, MAX_TICK_STEPS * dt);
    steps = 0;
  }
  return { acc, steps, slow };
}

/** Replace a same-time redraw, clear on restart and retain the last window.
 * @param {object[]} history @param {object} frame @param {number} limit */
function samples(history, frame, limit) {
  const last = history.at(-1);
  const next = !last || frame.time < last.time ? [] :
    history.slice(frame.time === last.time ? 0 : Math.max(0, history.length + 1 - limit));
  if (next.at(-1)?.time === frame.time) next.pop();
  next.push({ time: frame.time, readouts: frame.readouts });
  return next;
}

/** @param {object[]} history @param {object} plot */
function stripPath(history, plot) {
  const values = history.slice(-plot.window).map(sample => sample.readouts[plot.y]);
  const magnitude = Math.max(...values.map(Math.abs), Number.MIN_VALUE);
  const scaled = values.map(n => n / magnitude);
  const min = Math.min(...scaled), max = Math.max(...scaled);
  return scaled.map((n, i) => (i ? 'L' : 'M') + i * 240 / (plot.window - 1) + ' ' +
    (max === min ? 30 : 58 - (n - min) / (max - min) * 56)).join('');
}

return { advance, samples, stripPath };
})();

// engine/src/views/simulation/view.js
const __vx_96 = (function () {
const { h, on, svg } = __vx_0;
const { createKeys } = __vx_70;
const { speeds } = __vx_48;
const { dataText, renderLabel } = __vx_7;
const { replay, worldTransform } = __vx_94;
const { defaultsOf } = __vx_14;
const { localBasisBadge } = __vx_39;
const { componentContext, environment, errorCard, observeStage } = __vx_13;
const { advance, samples, stripPath } = __vx_95;

function readouts(el, host) {
  const { viewDef: def } = host;
  const ctx = componentContext(host);
  const time = h('bdi', { dir: 'ltr', dataset: { vxTime: '' } });
  const warning = h('strong', { hidden: true, role: 'status' }, host.t('sim.slow'));
  const list = h('dl', { class: 'vx-sim-values' },
    h('div', null, h('dt', null, host.t('simulation.time')), h('dd', null, time, warning)));
  const fields = (def.readouts ?? []).map(r => {
    const value = h('bdi', { dir: 'ltr', dataset: { vxReadout: r.id } });
    list.append(h('div', null, h('dt', null, renderLabel(r.label, ctx)),
      h('dd', null, value, ' ', r.unit && dataText(r.unit, ctx)), r.text && h('dd', null, host.renderRich(r.text))));
    return { r, value };
  });
  el.replaceChildren(list);
  const plots = (def.plots ?? []).map(plot => {
    const path = svg('path');
    const graph = svg('svg', { role: 'img', 'aria-label': host.tx(plot.label).s, dir: 'ltr' }, path);
    graph.setAttribute('viewBox', '0 0 240 60');
    el.append(h('figure', { class: 'vx-sim-plot' }, h('figcaption', null, renderLabel(plot.label, ctx)), graph));
    return { plot, path };
  });
  return (frame, history, slow) => {
    warning.hidden = !slow;
    time.textContent = frame.time.toFixed(3) + ' s';
    for (const { r, value } of fields) value.textContent = frame.readouts[r.id].toFixed(r.digits);
    for (const { plot, path } of plots) path.setAttribute('d', stripPath(history, plot));
  };
}

function create(host) {
  const { viewDef: def, sandbox, t } = host;
  const ctx = componentContext(host);
  const figure = host.mode === 'figure';
  const cursor = figure ? { inputs: defaultsOf(def.params) } : host.cursor(def.id);
  const limit = Math.max(1, ...(def.plots ?? []).map(p => p.window));
  let root, canvas, top, controls, assumptions, panel, refresh, errors, play, step, reset, clock;
  let frame, session, opening, observer, unsubscribe, off, keys, sent, sentParams, fault;
  let speed = host.speed ?? 1, acc = 0, last, raf, slow = false, pending = false, revision = 0;
  let history = [];

  function buttons() {
    play.textContent = t(raf ? 'play.pause' : 'play.play');
    play.dataset.vxAction = raf ? 'pause' : 'play';
    play.disabled = step.disabled = !session || !!fault;
    reset.disabled = !session && !fault;
  }

  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    acc = 0;
    buttons();
  }

  function fail(error, run) {
    if (run !== revision || fault) return;
    fault = error;
    pause();
    errors.replaceChildren(errorCard(host, error));
  }

  function request(promise) {
    const run = revision;
    return promise.catch(error => fail(error, run));
  }

  // Use the session's explicit tick so a rejected step can show its finding.
  // The Worker owns all model state, including the simulation clock.
  function animate(now) {
    if (canvas.ownerDocument.hidden || !sandbox.state().running) return pause();
    raf = requestAnimationFrame(animate);
    const batch = advance(acc, now - last, speed, def.dt, pending);
    last = now;
    acc = batch.acc;
    if (batch.slow) slow = true;
    if (!batch.steps) return;
    pending = true;
    const run = revision;
    request(session.tick(batch.steps)).finally(() => { if (revision === run) pending = false; });
  }

  function start() {
    if (raf || fault || !session || figure || canvas.ownerDocument.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(animate);
    buttons();
  }

  const continuous = {
    kind: 'continuous',
    get running() { return !!raf; },
    get time() { return frame?.time ?? 0; },
    play: start, pause,
    step() {
      pause();
      if (session && !fault) return request(session.step());
    },
    reset() {
      if (session || fault) return open(false);
    }
  };

  function labels() {
    top.replaceChildren();
    const label = localBasisBadge('illustrative', ctx);
    if (label) top.append(label);
    const action = (name, fn) => h('button', {
      type: 'button', dataset: { vxAction: name }, onclick: fn
    }, t('sim.' + name));
    play = action('play', () => raf ? pause() : start());
    step = action('step', continuous.step);
    reset = action('reset', continuous.reset);
    const select = h('select', {
      'aria-label': t('play.speed'), dataset: { vxAction: 'speed' }, value: speed,
      onchange: event => {
        speed = Number(event.target.value);
        host.actions.setSpeed?.(speed);
      }
    }, ...speeds.map(value => h('option', { value }, value + '×')));
    clock = h('bdi', { dir: 'ltr' });
    controls.replaceChildren(play, step, reset, select, clock);
    buttons();
    canvas.setAttribute('aria-label', host.tx(def.title).s);
    const [first, ...rest] = def.assumptions ?? [];
    assumptions.replaceChildren(h('summary', { dataset: { vxAction: 'assumptions' } },
      h('strong', null, t('sim.assumptions')), ' · ', first ? host.renderRich(first) : t('simulation.none')),
    ...rest.map(item => h('p', null, host.renderRich(item))));
    const update = readouts(panel, host);
    refresh = (next, values, late) => {
      clock.textContent = 't = ' + next.time.toFixed(2) + ' s';
      update(next, values, late);
    };
    if (frame) refresh(frame, history, slow);
    if (fault) errors.replaceChildren(errorCard(host, fault));
  }

  function draw() {
    if (!frame || !canvas.clientWidth || !canvas.clientHeight) return;
    const result = replay(canvas, frame.list, { world: def.world });
    if (!result.ok) fail(result.error, revision);
  }

  function accept(next, run) {
    if (run !== revision || fault) return;
    if (!next.time && frame?.time) {
      slow = false;
      pause();
    }
    frame = next;
    history = samples(history, frame, limit);
    draw();
    refresh(frame, history, slow);
  }

  function sync() {
    if (!session || fault || !canvas.clientWidth || !canvas.clientHeight) return;
    const next = environment(canvas, ctx, def.world);
    if (Object.keys(next).some(k => next[k] !== sent[k])) {
      sent = next;
      request(session.env(sent));
    }
    if (sentParams !== cursor.inputs) {
      sentParams = cursor.inputs;
      request(session.params(sentParams));
    }
    draw();
  }

  async function open(resume) {
    const run = ++revision;
    opening?.abort();
    opening = new AbortController();
    if (session) sandbox.close(session);
    session = null;
    fault = null;
    slow = pending = false;
    history = [];
    pause();
    errors.replaceChildren();
    sent = environment(canvas, ctx, def.world);
    sentParams = cursor.inputs;
    try {
      const handle = await sandbox.openModel(def.model.file, {
        view: sent, params: sentParams, readouts: (def.readouts ?? []).map(r => r.id),
        dt: def.dt, signal: opening.signal, onFrame: next => accept(next, run)
      });
      if (run !== revision) return sandbox.close(handle);
      session = handle;
      sync();
      buttons();
      if (resume) start();
    } catch (error) { fail(error, run); }
  }

  function pointer(event) {
    if (!session || fault || figure) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const { x, y, scale } = worldTransform(rect.width, rect.height, def.world);
    if (event.type === 'pointerdown' && event.isTrusted) canvas.setPointerCapture(event.pointerId);
    const type = event.type === 'pointercancel' ? 'up' : event.type.slice(7);
    request(session.pointer({ type, x: (event.clientX - rect.left - x) / scale,
      y: (event.clientY - rect.top - y) / scale }));
  }

  function mount(el) {
    canvas = h('canvas', { role: 'img', dir: 'ltr', onpointerdown: pointer,
      onpointermove: pointer, onpointerup: pointer, onpointercancel: pointer });
    top = h('header');
    panel = h('aside');
    controls = h('div', { class: 'vx-sim-controls', hidden: figure });
    assumptions = h('details');
    errors = h('div', { class: 'vx-sim-errors' });
    root = h('section', { class: 'vx-scroll-stage vx-code-stage vx-sim' }, top,
      h('div', { class: 'vx-sim-body' }, h('div', { class: 'vx-sim-world' }, canvas, errors), panel),
      controls, assumptions);
    el.replaceChildren(root);
    labels();
    observer = observeStage(host, canvas, sync);
    off = on(canvas.ownerDocument, 'visibilitychange', () => { if (canvas.ownerDocument.hidden) pause(); });
    if (!figure) keys = on(el, 'keydown', createKeys({
      playPause: () => raf ? pause() : start(), next: continuous.step
    }, { single: false }).dispatch);
    unsubscribe = cursor.subscribe?.((next, old) => {
      if ((next.generation ?? 0) !== (old?.generation ?? 0)) open(!!raf);
      else sync();
    });
    open(false);
  }

  return {
    mount,
    update(changed) {
      if (changed.has('lang')) labels();
      if ((!unsubscribe && changed.has('inputs')) || changed.has('lang') || changed.has('theme') || changed.has('size')) sync();
    },
    // The current shell's transport accepts only cursors with beats.
    player: () => figure || host.actions.setAlgorithmValues ? null : continuous,
    continuous: () => figure ? null : continuous,
    inputs: () => ({ list: def.params ?? [], presets: def.presets, apply: 'live' }),
    panels: () => [{ id: 'readouts', tab: 'step', order: 10, title: t('simulation.readouts'),
      render(el) { const update = readouts(el, host); if (frame) update(frame, history, slow); } }],
    exportImage: () => new Promise(resolve => canvas.toBlob(resolve)),
    reveal: () => null, focus() {},
    selfCheck: () => host.checkDom(root),
    unmount() {
      revision++;
      opening?.abort();
      pause();
      unsubscribe?.();
      observer();
      off();
      keys?.();
      if (session) sandbox.close(session);
      session = null;
      fault = null;
    }
  };
}

const view = { type: 'simulation', create };

return { view };
})();

// engine/src/views/simulation/schema.js
const __vx_97 = (function () {
const { SHAPES, object, array, list, record } = __vx_29;
const caps = __vx_2;
const { codeFile, checkFile, checkInputs, uniqueIds } = __vx_35;

const base = SHAPES.ViewBase;
const size = { kind: 'number', min: caps.MIN_WORLD_SIZE, max: caps.MAX_WORLD_SIZE };
const preset = object({ label: 'Label', values: SHAPES.Scenario.fields.given, text: 'Text' }, 'label values');
const readout = object({
  id: 'Id', label: 'Label', unit: 'String', text: 'Text',
  digits: { kind: 'number', integer: true, min: caps.MIN_DIGITS, max: caps.MAX_DIGITS }
}, 'id label');
const plot = object({
  id: 'Id', label: 'Label', y: 'Id',
  window: { kind: 'number', integer: true, min: caps.MIN_PLOT_WINDOW, max: caps.MAX_PLOT_WINDOW }
}, 'id label y');

const schema = {
  type: 'simulation', figure: true,
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'simulation' }, model: codeFile,
    params: SHAPES.Flow.fields.inputs, presets: array(preset), readouts: array(readout), plots: array(plot),
    dt: { kind: 'number', min: caps.MIN_DT, max: caps.MAX_DT },
    world: object({ width: size, height: size, unit: 'String' }, 'width height'), assumptions: array('Text')
  }, 'id type title model', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    if (view.dt === undefined) view.dt = caps.DEFAULT_DT;
    for (const r of list(view.readouts)) if (record(r) && r.digits === undefined) r.digits = caps.DEFAULT_READOUT_DIGITS;
    for (const p of list(view.plots)) if (record(p) && p.window === undefined) p.window = caps.DEFAULT_PLOT_WINDOW;
  },
  validate(view, ctx) {
    checkFile(view.model, 'model', ctx);
    const check = checkInputs(view.params, 'params', ctx);
    list(view.presets).forEach((p, i) => check(p?.values, 'presets[' + i + '].values'));
    const ids = uniqueIds(view.readouts, 'readouts', ctx);
    list(view.plots).forEach((p, i) => {
      if (!ids.has(p?.y)) ctx.report('E034', 'plots[' + i + '].y', p?.y);
    });
  },
  refs() { return []; },
  addressables() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};

return { schema };
})();

// engine/src/views/simulation/strings.js
const __vx_98 = (function () {
const strings = {
  ar: { time: 'زمن المحاكاة', readouts: 'نتائج المحاكاة', none: 'لم تُذكر افتراضات' },
  en: { time: 'Simulated time', readouts: 'Simulation results', none: 'No assumptions supplied' }
};

return { strings };
})();

// engine/src/views/timeline/schema.js
const __vx_99 = (function () {
const { SHAPES, object, array, enumeration, list, record } = __vx_29;
const { MAX_LANES, MAX_SPANS, MAX_EVENTS } = __vx_2;
const { effectiveBasis } = __vx_34;
const { timelineItems } = __vx_74;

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
const __vx_100 = (function () {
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

// engine/src/generated/registry.js
const __vx_101 = (function () {
const { view: binding0 } = __vx_33;
const { schema: binding1 } = __vx_36;
const { strings: binding2 } = __vx_37;
const { view: binding3 } = __vx_60;
const { schema: binding4 } = __vx_62;
const { strings: binding5 } = __vx_63;
const { view: binding6 } = __vx_66;
const { schema: binding7 } = __vx_67;
const { strings: binding8 } = __vx_68;
const { view: binding9 } = __vx_80;
const { schema: binding10 } = __vx_81;
const { strings: binding11 } = __vx_82;
const { view: binding12 } = __vx_85;
const { schema: binding13 } = __vx_86;
const { strings: binding14 } = __vx_87;
const { view: binding15 } = __vx_79;
const { schema: binding16 } = __vx_77;
const { strings: binding17 } = __vx_88;
const { view: binding18 } = __vx_90;
const { schema: binding19 } = __vx_61;
const { strings: binding20 } = __vx_89;
const { view: binding21 } = __vx_69;
const { schema: binding22 } = __vx_91;
const { strings: binding23 } = __vx_92;
const { view: binding24 } = __vx_73;
const { schema: binding25 } = __vx_72;
const { strings: binding26 } = __vx_93;
const { view: binding27 } = __vx_96;
const { schema: binding28 } = __vx_97;
const { strings: binding29 } = __vx_98;
const { view: binding30 } = __vx_76;
const { schema: binding31 } = __vx_99;
const { strings: binding32 } = __vx_100;
const { tracer: binding33 } = __vx_23;
const { tracer: binding34 } = __vx_18;
const { tracer: binding35 } = __vx_19;
const { tracer: binding36 } = __vx_24;
const { tracer: binding37 } = __vx_27;
const { tracer: binding38 } = __vx_16;
const { tracer: binding39 } = __vx_28;
const { tracer: binding40 } = __vx_20;
const { tracer: binding41 } = __vx_17;
const { tracer: binding42 } = __vx_21;
const { tracer: binding43 } = __vx_22;
const { tracer: binding44 } = __vx_26;
const { tracer: binding45 } = __vx_10;
const { tracer: binding46 } = __vx_25;
const VIEWS = Object.create(null);
const SCHEMAS = Object.create(null);
const TRACERS = Object.create(null);
VIEWS["algorithm"] = { view: binding0, schema: binding1, strings: binding2 };
SCHEMAS["algorithm"] = binding1;
VIEWS["changes"] = { view: binding3, schema: binding4, strings: binding5 };
SCHEMAS["changes"] = binding4;
VIEWS["chart"] = { view: binding6, schema: binding7, strings: binding8 };
SCHEMAS["chart"] = binding7;
VIEWS["compare"] = { view: binding9, schema: binding10, strings: binding11 };
SCHEMAS["compare"] = binding10;
VIEWS["custom"] = { view: binding12, schema: binding13, strings: binding14 };
SCHEMAS["custom"] = binding13;
VIEWS["data"] = { view: binding15, schema: binding16, strings: binding17 };
SCHEMAS["data"] = binding16;
VIEWS["graph"] = { view: binding18, schema: binding19, strings: binding20 };
SCHEMAS["graph"] = binding19;
VIEWS["notes"] = { view: binding21, schema: binding22, strings: binding23 };
SCHEMAS["notes"] = binding22;
VIEWS["sequence"] = { view: binding24, schema: binding25, strings: binding26 };
SCHEMAS["sequence"] = binding25;
VIEWS["simulation"] = { view: binding27, schema: binding28, strings: binding29 };
SCHEMAS["simulation"] = binding28;
VIEWS["timeline"] = { view: binding30, schema: binding31, strings: binding32 };
SCHEMAS["timeline"] = binding31;
TRACERS["bfs"] = binding33;
TRACERS["binary-search"] = binding34;
TRACERS["bubble-sort"] = binding35;
TRACERS["dfs"] = binding36;
TRACERS["fibonacci"] = binding37;
TRACERS["frames"] = binding38;
TRACERS["index"] = binding39;
TRACERS["insertion-sort"] = binding40;
TRACERS["linear-search"] = binding41;
TRACERS["merge-sort"] = binding42;
TRACERS["quick-sort"] = binding43;
TRACERS["stack-queue"] = binding44;
TRACERS["strings"] = binding45;
TRACERS["tree-traversal"] = binding46;
return { VIEWS, SCHEMAS, TRACERS };
})();

// engine/src/shared/codes.js
const __vx_102 = (function () {
// The phase belongs to the rule. The input schema is chosen independently.
const definitions = {
  E001: ["schema", "The supported vx version is 1",
    "Set vx to 1."],
  E002: ["schema", "Only declared fields are allowed and each may be written once",
    "Remove the key or use one of the listed keys."],
  E003: ["schema", "The value must be one of the registered choices",
    "Use one of the listed values."],
  E004: ["schema", "A required field is missing",
    "Supply the missing field."],
  E005: ["schema", "The value has the wrong type, range or index",
    "Write a value of the indicated type and within its bounds."],
  E006: ["schema", "The value exceeds a size, nesting or count limit",
    "Shorten the value or split it into smaller parts."],
  E007: ["schema", "The value fails its length or syntax rule",
    "Use a value matching the indicated pattern and length."],
  E010: ["semantic", "This identifier already occurs in the same scope",
    "Choose a unique id and update references to it."],
  E011: ["schema", "This name is reserved",
    "Choose a different key or identifier."],
  E012: ["semantic", "The kind must be built in or declared in legend",
    "Use a built-in kind or declare it in legend."],
  E020: ["schema", "At least one translation must be nonempty",
    "Provide nonempty text in at least one language."],
  E021: ["schema", "Direction overrides and isolate controls are forbidden in prose",
    "Remove direction overrides and isolate controls."],
  E022: ["schema", "The language list must contain the initial language and no duplicates",
    "List ar or en once each and include the initial language."],
  E030: ["semantic", "Each node needs a name or entity and exclusive coverage",
    "Declare a named node or use an existing entity id."],
  E031: ["semantic", "Both ends of an edge must exist in the view",
    "Point both ends at nodes or groups in the view."],
  E032: ["semantic", "Membership must be unique, acyclic and local to the view",
    "Use an acyclic group hierarchy with one parent per member."],
  E033: ["semantic", "Each group must contain a node or a child group",
    "Add a node or subgroup."],
  E034: ["semantic", "The reference has no valid target in this scope",
    "Point the reference at an existing target in the correct scope."],
  E040: ["semantic", "A flow binding must exist and cover every endpoint",
    "Bind an existing flow and include its endpoints in a bound view."],
  E041: ["semantic", "The step combines incompatible endpoints, payloads, effects, comparisons or decision options",
    "Use at with in and out, or distinct from and to with data."],
  E042: ["semantic", "The copy must be acyclic and span complete beats in order",
    "Use an acyclic scenario chain and inclusive bounds at beat boundaries."],
  E043: ["semantic", "Selection requires inputs, valid scenarios and one final fallback",
    "Use one rule list with valid targets and a final unconditional rule."],
  E044: ["semantic", "The expression must parse, use in-scope names and evaluate within the limits",
    "Use an expression with declared names that evaluates within the limits."],
  E045: ["semantic", "The inputs select a different scenario",
    "Adjust given or the rule so the scenario selects itself."],
  E046: ["semantic", "This input key or value is outside its declaration",
    "Supply a value accepted by the declared input."],
  E047: ["semantic", "A variable or badge can be written only once per beat",
    "Write each variable or badge once per beat."],
  E048: ["semantic", "Only declared watch variables can be assigned or unset",
    "Declare the variable in watch before assigning it."],
  E049: ["semantic", "A recorded path must have literal values and unconditional steps",
    "Use literal recorded values and omit conditions."],
  E050: ["semantic", "A reference must name a source and stay inside its line range",
    "Use a registered source and an inclusive range inside the excerpt."],
  E051: ["semantic", "Supply one source kind and use file options only with a path",
    "Choose exactly one of path, code and cite. Reserve range fields for path."],
  E052: ["render", "A readable file under the approved root is required",
    "Choose a permitted relative path inside the read root."],
  E053: ["render", "The expected text is absent from the source range",
    "Update expect or the source range."],
  E054: ["render", "The read root or repository is outside the allowed location",
    "Use an allowed project root."],
  E055: ["render", "A regular UTF-8 text file within the size limit is required",
    "Choose a regular UTF-8 text file within the size limit."],
  E056: ["render", "Git ignores the file",
    "Use a source that Git does not ignore."],
  E057: ["schema", "The field is reserved for the renderer",
    "Remove the renderer-owned field from authoring input."],
  E058: ["schema", "Output names must start with a letter or digit and be safe file names",
    "Start with a letter or digit and use only letters, digits, spaces, dots, underscores and hyphens."],
  E059: ["semantic", "An observed run requires an origin",
    "Describe the run in origin.text or use an appropriate synthetic basis."],
  E060: ["semantic", "Each pane must target a permitted view and match the criteria",
    "Use two to four compatible panes with matching criteria."],
  E061: ["semantic", "A change needs repository data, files or both sides",
    "Supply a diff or both sides."],
  E062: ["render", "Local repository configuration can execute untrusted commands",
    "Use a repository with safe local configuration."],
  E063: ["semantic", "A figure needs an existing embeddable view",
    "Choose an existing view that allows figure embedding."],
  E064: ["schema, render", "git.base or git.head is not a valid revision or does not resolve and a git.paths entry is not a valid path",
    "Provide literal relative paths and a valid revision."],
  E065: ["semantic", "Shared controls require identical types and options",
    "Give shared inputs matching types and options."],
  E066: ["semantic", "The pattern must be a bounded literal without back-references, look-around or nested quantifiers",
    "Use a short literal pattern without back-references, look-around or nested repetition."],
  E067: ["semantic", "A measurement requires a recorded or runtime basis, a unit and an origin",
    "Provide measured evidence, its unit and its origin."],
  E070: ["semantic", "Exactly one compatible execution source is required",
    "Choose one valid algorithm source and matching inputs."],
  E071: ["semantic", "Frame state must match declared structures",
    "Use only declared structures and their required state."],
  E072: ["semantic", "Source lines must map to known anchors",
    "Map valid anchors to source lines."],
  E073: ["semantic", "The path must resolve in the marked value or a permitted base",
    "Use a path present in the payload or an allowed base."],
  E074: ["semantic", "The payload does not match the declared data format",
    "Change the payload to fit the chosen data format."],
  E075: ["semantic", "Both step bounds must occur in one expanded scenario",
    "Choose steps that coexist in an expanded scenario."],
  E076: ["semantic", "The view lacks the fields required for its data",
    "Provide the required data for the chosen view."],
  E080: ["semantic", "A stop must target an existing view, element and position",
    "Use a target and position supported by this view."],
  E090: ["semantic", "The internal link has an invalid form or missing target",
    "Point the link at an existing internal target."],
  E091: ["schema", "Only public HTTPS links within the link limits are allowed",
    "Use a short public HTTPS URL without credentials."],
  E100: ["render", "The author code file violates a file rule",
    "Use a local JavaScript file within the file limits."],
  E101: ["render", "The author code file failed the code scan",
    "Remove prohibited code operations."],
  W200: ["semantic", "This many texts have only one translation",
    "Complete the missing translations."],
  W201: ["semantic", "Arabic is selected but no text contains Arabic",
    "Add Arabic prose or change the initial language."],
  W210: ["semantic", "The label may be clipped",
    "Shorten the label."],
  W215: ["semantic", "A technical term needs isolation in the Arabic label",
    "Wrap technical identifiers in backticks."],
  W216: ["semantic", "An arrow in Arabic prose may display in reverse",
    "Replace the arrow with words or wrap the technical fragment in backticks."],
  W217: ["semantic", "A technical expression in Arabic prose needs a code span",
    "Isolate technical runs with backticks."],
  W220: ["semantic", "The view contains too many ungrouped elements",
    "Group or split the nodes."],
  W221: ["semantic", "This level needs a smaller set of elements",
    "Reduce the number of nodes at this level."],
  W222: ["semantic", "The graph may need panning at a readable scale",
    "Group related nodes and set collapsed: true on groups that should start closed."],
  W230: ["semantic", "Key steps have no explanation",
    "Explain the step in text."],
  W231: ["semantic", "No rule selects the scenario",
    "Add a rule for this scenario or make its manual role clear."],
  W232: ["semantic", "Playback starts with a failure outside debug mode",
    "Start with a successful scenario or include debug mode."],
  W235: ["semantic", "This reference relies on an automatically numbered step",
    "Give the referenced step an explicit stable id."],
  W236: ["semantic", "The payload repeats a literal input default",
    "Use a template referring to the input."],
  W240: ["semantic", "A verified claim lacks references",
    "Attach supporting references or revise the status."],
  W241: ["semantic", "A code-derived step lacks supporting references",
    "Attach a reference to the implementation."],
  W245: ["semantic", "A confirmed hypothesis lacks references",
    "Provide evidence or mark the hypothesis suspected."],
  W250: ["semantic", "The flow has no effective basis",
    "Set the basis on the flow or meta."],
  W260: ["semantic", "A measurement lacks supporting evidence",
    "Attach a measurement source."],
  W270: ["render", "A secret was redacted",
    "Remove the secret from the input."],
  W271: ["render", "Personal data was masked",
    "Replace personal information with example data."],
  W272: ["semantic", "Synthetic content resembles real contact details",
    "Use an example domain and fictitious contact details."],
  W274: ["render", "The excerpt or diff exceeded the display limit",
    "Narrow the requested excerpt or diff."],
  W275: ["render", "The optional source is missing",
    "Check the optional source path."],
  W276: ["render", "The formula could not be converted",
    "Correct the formula or supply a text explanation."],
  W277: ["semantic", "The language is unknown and will use plain text",
    "Choose a supported language or use text."],
  W278: ["render", "A listed file was not found",
    "Correct the file spelling or remove the missing entry."],
  W280: ["semantic", "No view binds this flow or the declared item is unused",
    "Reference the item or remove it."],
  W290: ["semantic", "The view order or level coverage does not fit the declared complexity",
    "Order views by level and add suitable detail."],
  W291: ["semantic", "The opening graph is static. Bind it to a flow or put a flow-bound graph first",
    "Set the graph's flow field to a flow id to show the step list and player."],
  W300: ["semantic", "The endpoints have no connecting edge",
    "Add an edge between the endpoints if appropriate."],
  W301: ["semantic", "An endpoint lies outside the view",
    "Show the missing endpoint or declare coverage."],
  W302: ["run", "The mark is absent from both the current value and its base",
    "Correct the mark path or remove the stale mark."],
  W310: ["semantic", "Illustrative numbers look like measurements",
    "State a measurement basis or remove simulated timings."],
  W320: ["semantic", "The displayed host differs from the link destination",
    "Make the visible host match the destination."],
  W330: ["render", "The content includes an invisible or direction-control character",
    "Remove or explain the invisible character."],
  W400: ["semantic", "The mode lacks a required ingredient",
    "Add the missing ingredient or remove the mode."]
};

const CODES = new Map();
for (const [code, [phase, rule, hint]] of Object.entries(definitions)) {
  CODES.set(code, { phase, severity: code.startsWith('E') ? 'error' : 'warning',
    message: '{path} has {found}. ' + rule + '.', hint });
}

return { CODES };
})();

// engine/src/shared/validate.js
const __vx_103 = (function () {
const C = __vx_2;
const { CODES } = __vx_102;
const { BLOCKS, SHAPES, describe, list, own, record, registered, typesOf } = __vx_29;
const { detached, expandedPaths, expressions, ORIGIN, templateFields } = __vx_47;
const { parseExpr, evalExpr, namesOf } = __vx_6;
const { defaultsOf, overlay, coerceInput } = __vx_14;
const { effectiveBasis } = __vx_34;
const { classifyLink, dirOf } = __vx_5;
const { parseRef } = __vx_4;
const { getPath } = __vx_41;
const { GRAMMAR_BY_LANG } = __vx_8;

const MAX_FINDINGS = 100;
const reserved = new Set(['__proto__', 'constructor', 'prototype']);
const invalidIds = new Set([...reserved, 'toString', 'valueOf', 'hasOwnProperty']);
const variables = new Set('PI E x true false null len lower upper trim contains startsWith endsWith matches isEmail isNumber int float str min max abs floor ceil sqrt exp log round pow atan2 clamp sin cos tan'.split(' '));
const runtime = new Set(['runtime', 'recorded']);
const synthetic = new Set(['illustrative', 'conceptual', 'hypothetical']);
const idFields = new Set(['Id', 'StepId', 'ScenarioId', 'ViewId', 'Kind', 'Variable']);
const fields = value => record(value) ? Object.keys(value) : [];
const has = (value, key) => value != null && typeof key === 'string' && Object.hasOwn(value, key);
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;

function child(path, key) {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? (path ? path + '.' : '') + key : path + '[' + JSON.stringify(key) + ']';
}

function display(value) {
  if (typeof value === 'string') return JSON.stringify(value.length > C.MAX_LABEL ? value.slice(0, C.MAX_LABEL) + '…' : value);
  if (value === undefined) return 'a missing value';
  if (value === null) return 'null';
  if (Array.isArray(value)) return `an array of ${value.length} items`;
  return typeof value === 'object' ? 'an object' : String(value);
}

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return Infinity;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(a[i] !== b[j])));
    }
    row = next;
  }
  return row[b.length];
}

function unknown(ctx, path, key, valid) {
  let closest, best = 3;
  for (const candidate of valid) {
    const cost = distance(key, candidate);
    if (cost < best) { best = cost; closest = candidate; }
  }
  const hint = closest ? `Did you mean "${closest}"? ` : '';
  ctx.report('E002', path, key, hint + 'Allowed keys are ' + valid.join(', ') + '.');
}

function unique(ctx, seen, id, path) {
  if (typeof id !== 'string') return;
  if (seen.has(id)) ctx.report('E010', path, id);
  seen.add(id);
}

function enumError(ctx, path, value, allowed) {
  ctx.report('E003', path, value, 'Choose one of ' + (allowed.join(', ') || '(no types registered)') + '.');
}

function realContact(s) {
  if (/\+\d(?:[ -]?\d){7,14}\b/.test(s)) return true;
  if (!s.includes('@')) return false;
  for (const token of s.split(/\s+/)) {
    const at = token.indexOf('@');
    if (at <= 0) continue;
    const host = /^[a-z0-9.-]+/i.exec(token.slice(at + 1))?.[0]?.toLowerCase().replace(/\.$/, '');
    if (host?.includes('.') && !['example.com', 'example.org', 'example.net'].includes(host)) return true;
  }
  return false;
}

function checkJson(ctx, value, path, basis) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop();
    if (v && typeof v === 'object') {
      if (depth >= C.MAX_JSON_DEPTH) return ctx.report('E006', path, 'excessive JSON depth');
      for (const key of Object.keys(v)) stack.push([v[key], depth + 1]);
    } else if (typeof v === 'number' && !Number.isFinite(v)) ctx.report('E005', path, v);
    else if (synthetic.has(basis) && typeof v === 'string' && realContact(v)) ctx.report('W272', path, 'contact details');
  }
  if ((typeof value === 'string' && value.length > C.MAX_JSON_BYTES / 6 || value && typeof value === 'object') &&
      bytes(value) > C.MAX_JSON_BYTES) ctx.report('E006', path, 'oversized JSON');
}

function checkRef(ctx, raw, path, code = 'E050') {
  const ref = parseRef(raw);
  const source = ref && own(ctx.doc.sources, ref.src);
  if (!ref || !record(source)) return ctx.report(code, path, raw);
  ctx.sources.add(ref.src);
  if (!ref.lines) return;
  const [start, end] = ref.lines;
  const excerpt = own(ctx.doc.rendered?.sources, ref.src);
  const lines = ctx.lines.get(ref.src);
  if (source.cite !== undefined || (Array.isArray(source.lines) && source.lines.every(Number.isFinite) &&
      (start < source.lines[0] || end > source.lines[1])) ||
      (lines !== undefined && end > lines) ||
      (ctx.resolved && Number.isFinite(excerpt?.totalLines) && end > excerpt.totalLines)) {
    ctx.report(code, path, raw);
  }
}

function checkLink(ctx, href, path, external, label) {
  const link = classifyLink(href);
  if (link.kind === 'external') {
    if (label && /^[a-z0-9.-]+$/i.test(label) && label.includes('.') &&
        label.toLowerCase() !== new URL(href).hostname) ctx.report('W320', path, label);
    return;
  }
  if (external || typeof href !== 'string' || !href.startsWith('#')) return ctx.report('E091', path, href);
  const { id, kind } = link;
  if (kind === 'src') return checkRef(ctx, link.ref, path, 'E090');
  if (kind === 'entity' && has(ctx.doc.entities, id)) { ctx.entities.add(id); return; }
  if (kind === 'view' && ctx.views.has(id)) return;
  if (kind === 'term' && ctx.terms.has(id)) return;
  const expanded = ctx.flows.get(link.flow)?.get(link.scenario);
  if (expanded && (kind === 'scenario' || expanded.indices.has(link.step))) {
    if (kind === 'step') warnGenerated(ctx, expanded.steps[expanded.indices.get(link.step)], path);
    return;
  }
  ctx.report('E090', path, href);
}

// Extract links in one forward scan. Code spans and malformed delimiters
// cannot restart a search over the remainder of a long string.
function prose(ctx, s, path, rich, ar) {
  let open = -1;
  let visible = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '`') {
      const end = s.indexOf('`', i + 1);
      if (end !== -1) { i = end; visible += ' '; continue; }
    }
    if (rich && s[i] === '[') open = i;
    if (rich && open >= 0 && s.startsWith('](', i)) {
      const end = s.indexOf(')', i + 2);
      if (end < 0) break;
      checkLink(ctx, s.slice(i + 2, end), path, false, s.slice(open + 1, i));
      open = -1;
      i = end;
    } else visible += s[i];
  }
  if (!ar) return;
  if (!rich && /[A-Za-z][0-9_./:()[\]-]|[0-9_./:()[\]-][A-Za-z]/.test(visible)) ctx.report('W215', path, visible);
  if (/[\u2190-\u21ff]|->|=>|<-/.test(visible)) ctx.report('W216', path, visible);
  if (/[A-Za-z0-9_][[(]|[\w.]\/[\w.]|--[a-zA-Z]|\d\s*[a-zA-Z]/.test(visible)) ctx.report('W217', path, visible);
}

function checkText(ctx, spec, value, path, max, basis) {
  const bare = typeof value === 'string';
  if (!bare && !record(value)) return ctx.report('E005', path, value, 'Write a string or an object with ar or en.');
  let nonempty = false;
  const keys = bare ? [''] : Object.keys(value);
  if (!bare && (!value.ar || !value.en)) ctx.single++;
  for (const key of keys) {
    const p = bare ? path : child(path, key);
    const s = bare ? value : value[key];
    if (!bare && key !== 'ar' && key !== 'en') {
      if (reserved.has(key)) ctx.report('E011', p, key);
      else unknown(ctx, p, key, ['ar', 'en']);
      continue;
    }
    if (typeof s !== 'string') { ctx.report('E005', p, s); continue; }
    if (s.length) nonempty = true;
    if (!bare && synthetic.has(basis) && realContact(s)) ctx.report('W272', p, 'contact details');
    if (s.length > max) { ctx.report('E007', p, s.length, `Use at most ${max} characters.`); continue; }
    if (/[\u202a-\u202e\u2066-\u2069]/.test(s)) ctx.report('E021', p, 'a direction control');
    const arabic = dirOf(s) === 'rtl';
    if (arabic) ctx.arabic = true;
    prose(ctx, s, p, spec === 'Text', key === 'ar' || (bare && arabic && spec === 'Label'));
  }
  if (!nonempty) ctx.report('E020', path, value);
}

function scalar(ctx, spec, shape, value, path) {
  const { kind, min, max, pattern } = shape;
  if (kind === 'enum') {
    if (!shape.values.includes(value)) enumError(ctx, path, value, shape.values);
  } else if (kind === 'const') {
    if (value !== shape.value) ctx.report(path === 'vx' ? 'E001' : 'E003', path, value, 'Write ' + display(shape.value) + '.');
  } else if (kind === 'number') {
    if (!Number.isFinite(value) || (shape.integer && !Number.isInteger(value)) ||
        value < min || value > max || value <= shape.exclusiveMin) {
      ctx.report('E005', path, value, 'Write a finite ' + (shape.integer ? 'integer' : 'number') +
        (min !== undefined ? ' at least ' + min : '') + (max !== undefined ? ' at most ' + max : '') + '.');
    }
  } else if (kind === 'string') {
    if (typeof value !== 'string') return ctx.report('E005', path, value, 'Write a string.');
    if (idFields.has(spec) && (invalidIds.has(value) || (spec === 'Variable' && variables.has(value)) ||
        (spec === 'StepId' && ['first', 'none'].includes(value)))) ctx.report('E011', path, value);
    else if (value.length > max || (pattern && !pattern.test(value))) {
      ctx.report(shape.code, path, value, pattern ? 'Match ' + pattern.source + '.' : `Use at most ${max} characters.`);
    }
    if (spec === 'Kind' && !ctx.kinds.has(value)) ctx.report('E012', path, value);
    if (spec === 'Lang' && !GRAMMAR_BY_LANG.has(value) && !ctx.unknownLang) {
      ctx.unknownLang = true;
      ctx.report('W277', path, value);
    }
    if (spec === 'Link' || spec === 'External') checkLink(ctx, value, path, spec === 'External');
  } else if (kind === 'null' ? value !== null : typeof value !== kind) {
    ctx.report('E005', path, value, 'Write a ' + kind + ' value.');
  }
}

function fits(format, value) {
  if (!format || format === 'json') return true;
  if (format === 'text') return typeof value === 'string';
  if (format === 'matrix') {
    const matrix = record(value) ? value.values : value;
    if (!Array.isArray(matrix)) return false;
    if (record(value) && (!Array.isArray(value.rows) || !Array.isArray(value.cols) ||
        value.rows.length !== matrix.length || !value.rows.every(x => typeof x === 'string') ||
        !value.cols.every(x => typeof x === 'string'))) return false;
    const width = record(value) ? value.cols.length : matrix[0]?.length;
    return matrix.every(row => Array.isArray(row) && row.length === width && row.every(Number.isFinite));
  }
  if (!Array.isArray(value)) return false;
  if (format === 'table') return value.every(row => record(row) &&
    Object.values(row).every(v => v === null || ['number', 'string', 'boolean'].includes(typeof v)));
  if (format === 'tokens') return value.every(x => typeof x === 'string') ||
    value.every(x => record(x) && typeof x.t === 'string' && (x.id === undefined || Number.isFinite(x.id)));
  return format === 'vector' && value.every(Number.isFinite);
}

function whole(s) {
  if (typeof s !== 'string' || !s.startsWith('{{') || !s.endsWith('}}')) return false;
  let one = false;
  expressions(s, false, (_, closed, start, end) => { one = closed && start === 0 && end === s.length; });
  return one;
}

// Follow one segment at a time to stop at a dynamic leaf. A substituted
// value is available for runtime diagnostics only.
function belowTemplate(value, path) {
  const segment = /\.?[A-Za-z_$][\w$]*|\[(?:\d+|"(?:[^"\\]|\\.)*")\]/y;
  let dynamic = false;
  while (segment.lastIndex < path.length) {
    const start = segment.lastIndex;
    const part = segment.exec(path)?.[0];
    if (!part || (part[0] !== '[' && (part[0] === '.') !== (start > 0))) return false;
    if (whole(value)) dynamic = true;
    if (!dynamic) value = getPath(value, part[0] === '.' ? part.slice(1) : part);
  }
  return dynamic;
}

function marks(ctx, item, value, base, path, raw, rawBase) {
  const format = item.format;
  for (const key of fields(item.marks)) {
    const m = item.marks[key];
    const removed = ['removed', 'rejected'].includes(record(m) ? m.mark : m);
    let allowed = true;
    if (format === 'text') allowed = !key;
    if (format === 'tokens' || format === 'vector') allowed = /^\[\d+\]$/.test(key);
    if (format === 'table') allowed = /^\[\d+\](?:\.[A-Za-z_$][\w$]*)?$/.test(key);
    if (format === 'matrix') allowed = /^(?:values)?\[\d+\]\[\d+\]$/.test(key);
    const lookup = v => format === 'matrix' && record(v) && key.startsWith('[') ? v.values : v;
    if (allowed && (getPath(lookup(value), key) !== undefined || (removed && getPath(lookup(base), key) !== undefined))) continue;
    if (allowed && (belowTemplate(raw, key) || (removed && belowTemplate(rawBase, key)))) {
      if (ctx.viewer && removed) ctx.report('W302', child(path + '.marks', key), key);
      continue;
    }
    ctx.report('E073', child(path + '.marks', key), key);
  }
}

function need(ctx, item, path, key) {
  if (!has(item, key)) ctx.report('E004', child(path, key), undefined, 'Supply the ' + key + ' field.');
}

function checkBlock(ctx, block, path, basis) {
  switch (block.t) {
    case 'code':
      if (has(block, 'ref') === has(block, 'code')) ctx.report('E004', path, block, 'Write exactly one of ref or code.');
      if (has(block, 'ref')) {
        for (const k of ['lang', 'highlight', 'title']) if (has(block, k)) unknown(ctx, path + '.' + k, k, ['t', 'ref']);
      }
      break;
    case 'callout':
      if (block.limits !== undefined && block.tone !== 'analogy') ctx.report('E002', path + '.limits', block.limits);
      if (block.tone === 'conflict' && list(block.refs).length < 2) ctx.report('E004', path + '.refs', block.refs);
      break;
    case 'table':
      for (const [i, row] of list(block.rows).entries()) {
        if (list(row).length !== list(block.head).length) ctx.report('E005', `${path}.rows[${i}]`, row, 'Match the header width.');
      }
      break;
    case 'json':
      if (!fits(block.format, block.value)) ctx.report('E074', path + '.value', block.value);
      marks(ctx, block, block.value, undefined, path);
      break;
    case 'diff': marks(ctx, block, block.after, block.before, path); break;
    case 'trace': case 'log':
      if (runtime.has(basis) && !block.origin) ctx.report('E059', path + '.origin');
      if (block.t === 'log' && basis === 'illustrative' && list(block.lines).some(line => {
        const s = record(line) ? line.text : line;
        return typeof s === 'string' && /\d\s*(?:ms|sec|s\b|MB|KB|%)/i.test(s);
      })) ctx.report('W310', path + '.lines', 'measurement-like numbers');
      break;
    case 'hypotheses': ctx.hypotheses = true; break;
    case 'figure': {
      const view = ctx.views.get(block.view);
      if (!view || registered(ctx.schemas, view.type)?.figure === false) ctx.report('E063', path + '.view', block.view);
      break;
    }
  }
}

function semantic(ctx, spec, item, path, basis) {
  if (spec === 'Source') {
    if (['path', 'code', 'cite'].filter(k => has(item, k)).length !== 1 ||
        (!has(item, 'path') && ['lines', 'expect', 'optional'].some(k => has(item, k))) ||
        (has(item, 'cite') && has(item, 'lang'))) ctx.report('E051', path, item);
    if (Array.isArray(item.lines) && item.lines.every(Number.isFinite) && item.lines[0] > item.lines[1]) {
      ctx.report('E005', path + '.lines', item.lines, 'Write an ascending inclusive range.');
    }
  }
  if (spec === 'Block' || spec === 'Source') {
    if (typeof item.code === 'string' && item.code.split('\n', C.MAX_INLINE_LINES + 2).length -
        Number(item.code.endsWith('\n')) > C.MAX_INLINE_LINES) ctx.report('E006', path + '.code', 'too many lines');
  }
  if (spec === 'Meta') {
    const langs = list(item.langs);
    if (!langs.includes(item.lang) || langs.length !== new Set(langs).size || langs.length > 2) {
      ctx.report('E022', path + '.langs', item.langs);
    }
  }
  if (spec === 'Block') checkBlock(ctx, item, path, basis);
  if ((spec === 'Block' && item.t === 'quiz') || spec === 'Predict') {
    if (Number.isInteger(item.answer) && item.answer >= list(item.options).length) {
      ctx.report('E005', path + '.answer', item.answer, 'Choose a zero-based index in options.');
    }
  }
  if (spec === 'Input') {
    if (item.type === 'range') for (const k of ['min', 'max']) need(ctx, item, path, k);
    if (item.type === 'select') need(ctx, item, path, 'options');
    if (Number.isFinite(item.min) && Number.isFinite(item.max) && item.min > item.max) {
      ctx.report('E005', path + '.min', item.min, 'Use a minimum no greater than max.');
    }
  }
  if (spec === 'Calc') {
    if (item.expr === undefined) {
      need(ctx, item, path, 'show');
      need(ctx, item, path, 'value');
    } else if (item.show !== undefined || item.value !== undefined) ctx.report('E002', path, item, 'Use expr or show and value.');
  }
  if (spec === 'Entity') {
    if (item.drill !== undefined && !ctx.views.has(item.drill)) ctx.report('E034', path + '.drill', item.drill);
    for (const [i, id] of list(item.dependsOn).entries()) {
      if (!has(ctx.doc.entities, id)) ctx.report('E034', `${path}.dependsOn[${i}]`, id);
      else ctx.entities.add(id);
    }
  }
  if (spec === 'Hypothesis' && item.state === 'confirmed' && !list(item.refs).length) {
    ctx.report('W245', path + '.refs');
  }
  if (['Entity', 'Card', 'Step'].includes(spec) && !list(item.refs).length) {
    if (item.status === 'verified') ctx.report('W240', path + '.status', item.status);
    if (item.status === 'measured') ctx.report('W260', path + '.status', item.status);
    if (spec === 'Step' && basis === 'code-derived') ctx.report('W241', path + '.refs');
  }
}

function inspect(ctx, spec, value, path, basis, depth = 0) {
  if (ctx.full()) return;
  if (depth > C.MAX_JSON_DEPTH) return ctx.report('E006', path, 'excessive nesting');
  if (spec === 'StepOrUse') spec = own(value, 'use') === undefined ? 'Step' : 'Use';
  if (spec === 'Ref') checkRef(ctx, value, path);
  if (spec === 'Mark' && value === 'masked' && !ctx.resolved) ctx.report('E057', path, value);
  if (spec === 'Json') return checkJson(ctx, value, path, basis);
  if (spec === 'Block' || spec === 'View') {
    if (!record(value)) return ctx.report('E005', path, value, 'Write an object.');
    const key = spec === 'View' ? 'type' : 't';
    if (!has(value, key)) return need(ctx, value, path, key);
    if (!describe(spec, value, ctx.schemas)) {
      return enumError(ctx, path + '.' + key, value[key], spec === 'View' ? typesOf(ctx.schemas) : Object.keys(BLOCKS));
    }
  }
  const shape = describe(spec, value, ctx.schemas);
  if (typeof shape === 'string') return inspect(ctx, shape, value, path, basis, depth);
  if (!shape) return ctx.report('E005', path, value);
  if (shape.kind === 'text') checkText(ctx, spec, value, path, shape.max, basis);
  if (typeof value === 'string' && synthetic.has(basis) && realContact(value)) ctx.report('W272', path, 'contact details');
  if (shape.kind === 'text') return;
  if (shape.kind === 'array' || shape.kind === 'tuple') {
    if (!Array.isArray(value)) return ctx.report('E005', path, value, 'Write an array.');
    if (shape.kind === 'tuple' && value.length !== shape.items.length) return ctx.report('E005', path, value);
    if (value.length > shape.max || value.length < shape.min) ctx.report('E006', path, value);
    for (let i = 0; i < value.length && i < (shape.max ?? Infinity) && !ctx.full(); i++) {
      const childSpec = shape.kind === 'tuple' ? shape.items[i] : shape.items;
      inspect(ctx, childSpec, value[i], path + '[' + i + ']', basis, depth + 1);
    }
    return;
  }
  if (shape.kind !== 'object' && shape.kind !== 'dict') return scalar(ctx, spec, shape, value, path);
  if (!record(value)) return ctx.report('E005', path, value, 'Write an object.');
  if (['View', 'Flow', 'Scenario', 'Block'].includes(spec)) basis = value.basis ?? basis;
  const keys = Object.keys(value);
  if (keys.length > shape.max) ctx.report('E006', path, keys.length);
  if (shape.required) {
    for (const key of shape.required) need(ctx, value, path, key);
    if (spec === 'Document' && ctx.resolved) need(ctx, value, path, 'rendered');
    if (spec === 'Step') {
      const conflict = SHAPES.Step.fields.outcome.values.includes(value.status) ? 'status' :
        ['error', 'wait', 'retry'].includes(value.kind) ? 'kind' : null;
      if (conflict && has(value, 'outcome')) ctx.report('E002', path + '.' + conflict, value[conflict], 'Keep only outcome.');
    }
  }
  for (const key of keys) {
    if (ctx.full()) break;
    const next = child(path, key);
    if (reserved.has(key)) { ctx.report('E011', next, key); continue; }
    if (shape.kind === 'dict') {
      if (shape.keys) scalar(ctx, shape.keys, SHAPES[shape.keys], key, next);
      inspect(ctx, shape.items, value[key], next, basis, depth + 1);
    } else if (!has(shape.fields, key)) {
      unknown(ctx, next, key, Object.keys(shape.fields));
    } else if (!ctx.resolved && ((spec === 'Document' && key === 'rendered') || (spec === 'Block' && key === 'mml'))) {
      ctx.report('E057', next, key);
    } else inspect(ctx, shape.fields[key], value[key], next, basis, depth + 1);
  }
  semantic(ctx, spec, value, path, basis);
}

function warnGenerated(ctx, step, path) {
  if (step?.[ORIGIN]?.generated) ctx.report('W235', path, step.id);
}

function same(a, b, depth = 0) {
  if (depth > C.MAX_JSON_DEPTH) return false;
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => has(b, k) && same(a[k], b[k], depth + 1));
}

function accepts(input, value) {
  if (!record(input)) return false;
  if (input.type === 'list' && !Array.isArray(value)) return false;
  if (['number', 'range'].includes(input.type) && typeof value !== 'number') return false;
  return coerceInput(input, value).ok;
}

// Parse each occurrence once. The bound functions below are reused for
// defaults and all given combinations, including an unselected scenario.
function compile(ctx, source, names, path) {
  let parsed = ctx.parsed.get(source);
  if (!parsed) {
    parsed = parseExpr(source);
    parsed.names = parsed.ast ? namesOf(parsed.ast) : [];
    ctx.parsed.set(source, parsed);
  }
  const { ast, error } = parsed;
  if (error) {
    ctx.report(error.code, path, error.message);
    return () => null;
  }
  for (const name of parsed.names) {
    ctx.reads?.add(name);
    if (!names.has(name)) ctx.report('E044', path, name, 'Declare this name in scope or use a declared input or variable.');
  }
  return scope => {
    const result = evalExpr(ast, scope);
    if (result.error) ctx.report('E044', path, result.error.message);
    return result.value;
  };
}

function compileValue(ctx, value, names, path, literal, depth = 0) {
  if (depth > C.MAX_JSON_DEPTH) return null;
  if (value && typeof value === 'object') {
    const children = [];
    for (const k of Object.keys(value)) {
      const p = Array.isArray(value) ? path + '[' + k + ']' : child(path, k);
      const run = compileValue(ctx, value[k], names, p, literal, depth + 1);
      if (run) children.push([k, run]);
    }
    if (!children.length) return null;
    return scope => {
      const out = Array.isArray(value) ? value.slice() : overlay(value);
      // A watch can embed its previous value more than once. Bound the
      // expansion during construction, before a later step can double it.
      let size = 0;
      for (const [key, run] of children) {
        const part = run(scope);
        if (part && typeof part === 'object') size += bytes(part);
        else if (typeof part === 'string') size += part.length;
        if (size > C.MAX_JSON_BYTES) {
          ctx.report('E006', path, 'oversized template output');
          return null;
        }
        out[key] = part;
      }
      return out;
    };
  }
  if (typeof value !== 'string' || !value.includes('{{')) return null;
  const parts = [];
  let pos = 0;
  expressions(value, false, (src, closed, open, end) => {
    if (!closed || !names) ctx.report('E044', path, closed ? 'a disallowed template' : 'an unclosed template');
    if (literal) ctx.report('E049', path, 'a template');
    if (closed && !names) {
      const { error } = parseExpr(src);
      if (error) ctx.report(error.code, path, error.message);
    } else if (closed) {
      parts.push({ prefix: value.slice(pos, open), run: compile(ctx, src, names, path) });
      pos = end;
    }
  });
  if (!parts.length) return null;
  if (parts.length === 1 && !parts[0].prefix && pos === value.length) return parts[0].run;
  return scope => {
    let out = '';
    for (const part of parts) {
      const v = part.run(scope);
      out += part.prefix + (typeof v === 'string' ? v : JSON.stringify(v));
      if (out.length > C.MAX_JSON_BYTES) {
        ctx.report('E006', path, 'oversized template output');
        return null;
      }
    }
    return out + value.slice(pos);
  };
}

function checkStep(ctx, step, path, vars, scenarios, ids, dynamic, recorded, inputNames, names, literals) {
  const local = has(step, 'at') && !has(step, 'from') && !has(step, 'to') && !has(step, 'data');
  const transfer = !has(step, 'at') && has(step, 'from') && has(step, 'to') && step.from !== step.to &&
    !has(step, 'in') && !has(step, 'out');
  if ((!local && !transfer) || (step.outcome === 'skip' && (step.set || step.unset || step.badge)) ||
      (step.against === 'first' && !step.channel)) ctx.report('E041', path, step);
  for (const key of ['at', 'from', 'to']) if (typeof step[key] === 'string') ctx.entities.add(step[key]);
  for (const id of [...fields(step.badge), ...list(step.focus)]) ctx.entities.add(id);
  const options = list(step.decision?.options);
  for (const key of fields(step.marks)) {
    compileValue(ctx, step.marks[key]?.note, null, child(path + '.marks', key) + '.note');
  }
  if (step.decision?.options !== undefined) {
    const matches = options.filter(o => same(o?.label, step.decision.a));
    if (matches.length !== 1 || matches[0]?.to !== undefined) ctx.report('E041', path + '.decision.options', options);
    for (const [i, opt] of options.entries()) {
      if (opt?.to !== undefined && !scenarios.has(opt.to)) ctx.report('E043', `${path}.decision.options[${i}].to`, opt.to);
    }
  }
  for (const key of fields(step.set)) if (!vars.has(key)) ctx.report('E048', child(path + '.set', key), key);
  for (const [i, key] of list(step.unset).entries()) {
    if (!vars.has(key)) ctx.report('E048', `${path}.unset[${i}]`, key);
  }
  if (!step.text && (local || step.decision || ['error', 'retry', 'wait'].includes(step.outcome))) ctx.report('W230', path + '.text');
  const labels = typeof step.label === 'string' ? [step.label] : Object.values(step.label ?? {});
  if (labels.some(s => typeof s === 'string' && s.length > C.MAX_ID)) ctx.report('W210', path + '.label', step.label);
  if (step.against !== undefined) warnGenerated(ctx, ids.get(step.against), path + '.against');
  if (recorded && step.when !== undefined) ctx.report('E049', path + '.when', step.when);
  const when = step.when === undefined ? null : compile(ctx, step.when, inputNames, path + '.when');
  const fieldsToRun = [];
  const set = [];
  for (const key of templateFields('Step', dynamic)) {
    if (!has(step, key)) continue;
    const p = path + '.' + key;
    if (key === 'set') {
      for (const id of fields(step.set)) {
        set.push({ id, run: compileValue(ctx, step.set[id], names, child(p, id), recorded), value: step.set[id] });
      }
      continue;
    }
    const run = compileValue(ctx, step[key], key === 'dur' ? inputNames : names, p, recorded);
    if (run) fieldsToRun.push({ key, run, path: p });
    if (['attempt', 'dur'].includes(key) && typeof step[key] === 'string' && !whole(step[key])) {
      ctx.report('E044', p, step[key], 'Write a number or a single template.');
    }
  }
  for (const [i, calc] of list(step.calc).entries()) {
    if (!record(calc)) continue;
    const p = `${path}.calc[${i}]`;
    compileValue(ctx, calc.label, null, p + '.label');
    if (calc.expr !== undefined) fieldsToRun.push({ key: 'expr', run: compile(ctx, calc.expr, names, p + '.expr') });
  }
  for (const slot of ['data', 'in', 'out']) {
    if (!has(step, slot)) continue;
    if (!fieldsToRun.some(field => field.key === slot) && !fits(step.format, step[slot])) {
      ctx.report('E074', path + '.' + slot, step[slot]);
    }
    if (literals.length) {
      const stack = [step[slot]];
      while (stack.length) {
        const current = stack.pop();
        if (literals.some(v => same(v, current))) { ctx.report('W236', path + '.' + slot, 'a literal input value'); break; }
        if (current && typeof current === 'object') for (const child of Object.values(current)) stack.push(child);
      }
    }
  }
  const unset = list(step.unset).filter(k => typeof k === 'string');
  const changes = [...new Set([...fields(step.set), ...unset]), ...fields(step.badge).map(k => '#' + k)];
  const slots = ['data', 'in', 'out'].filter(k => has(step, k));
  const templated = set.some(item => item.run) || fieldsToRun.some(field => field.key !== 'expr');
  return { path, when, set, unset, changes, slots, fieldsToRun, dynamic, recorded, templated };
}

// Copied steps are identical objects. Share their evaluation only while
// both the inherited initializers and every preceding step also match.
function executionPaths(paths) {
  const roots = new Map();
  for (const [id, entry] of paths) {
    const ancestors = new Set();
    let current = id;
    while (paths.has(current) && !ancestors.has(current)) {
      ancestors.add(current);
      current = paths.get(current).scenario.extends;
    }
    const chain = [...ancestors].reverse().filter(key => paths.get(key).scenario.init !== undefined);
    const key = JSON.stringify(chain);
    if (!roots.has(key)) roots.set(key, { chain, next: new Map() });
    let { next } = roots.get(key);
    for (const step of entry.steps) {
      if (!next.has(step)) next.set(step, new Map());
      next = next.get(step);
    }
  }
  return roots.values();
}

function runPaths(ctx, root, plans, inputs, initial) {
  const pending = [];
  const stack = [];
  function branch(next, scope, previous, changes, channels, first, byId) {
    for (const [step, children] of next) {
      stack.push({ step, children, previous, scope: overlay(scope), changes: new Set(changes),
        channels: new Map(channels), first: new Map(first), byId: new Map(byId) });
    }
  }
  branch(root, initial);
  while (stack.length && !ctx.full()) {
    const state = stack.pop();
    const { scope, changes, channels, first, byId } = state;
    let { step, children, previous } = state;
    while (true) {
      const visible = runStep(step, previous, scope, changes, channels, first, byId);
      if (visible) previous = step.par;
      if (children.size !== 1) {
        if (children.size) branch(children, scope, previous, changes, channels, first, byId);
        break;
      }
      [step, children] = children.entries().next().value;
    }
  }
  function runStep(step, previous, scope, changes, channels, first, byId) {
    const plan = plans.get(step);
    if (!plan) return false;
    const visible = !plan.when || !!plan.when(inputs);
    if (visible && (!step.par || step.par !== previous)) changes.clear();
    const keys = plan.slots;
    const slots = keys.length ? Object.create(null) : null;
    for (const key of keys) slots[key] = step[key];
    for (let i = 0; i < plan.set.length; i++) {
      const entry = plan.set[i];
      pending[i] = entry.run ? entry.run(scope) : entry.value;
    }
    for (const field of plan.fieldsToRun) {
      if (field.key === 'in') {
        slots.in = field.run(scope);
        if (!fits(step.format, slots.in)) ctx.report('E074', field.path, slots.in);
      }
    }
    if (visible && step.outcome !== 'skip') {
      if (step.par) {
        for (const key of plan.changes) {
          if (changes.has(key)) ctx.report('E047', plan.path, key);
          changes.add(key);
        }
      }
      for (let i = 0; i < plan.set.length; i++) scope[plan.set[i].id] = pending[i];
      for (const key of plan.unset) delete scope[key];
    }
    for (const field of plan.fieldsToRun) {
      if (field.key === 'in') continue;
      const result = field.run(field.key === 'dur' ? inputs : scope);
      if (has(slots, field.key)) {
        slots[field.key] = result;
        if (!fits(step.format, result)) ctx.report('E074', field.path, result);
      }
      if (field.key === 'attempt' && (!Number.isInteger(result) || result < C.MIN_ATTEMPT || result > C.MAX_ATTEMPT)) {
        ctx.report('E005', field.path, result);
      }
      if (field.key === 'dur' && !Number.isFinite(result)) ctx.report('E005', field.path, result);
    }
    if (!keys.length) {
      if (step.marks) marks(ctx, step, undefined, undefined, plan.path);
      return visible;
    }
    let base = step.against === 'first' ? first.get(step.channel) :
      step.against === 'none' ? undefined : step.against === undefined ? channels.get(step.channel) : byId.get(step.against);
    const snapshot = key => ({ value: slots[key], raw: plan.dynamic ? step[key] : undefined });
    if (keys.length === 2 && step.against !== 'none') base = snapshot('in');
    const value = snapshot(keys.at(-1));
    if (has(step, 'marks')) marks(ctx, step, value.value, base?.value, plan.path, value.raw, base?.raw);
    if (visible) {
      byId.set(step.id, value);
      if (step.channel) {
        if (!first.has(step.channel)) first.set(step.channel, snapshot(keys[0]));
        channels.set(step.channel, value);
      }
    }
    return visible;
  }
}

function checkFlow(ctx, id, flow) {
  ctx.reads = new Set();
  const root = child('flows', id);
  const inputs = list(flow.inputs);
  const watch = list(flow.watch);
  const scenarios = list(flow.scenarios);
  if (inputs.length > C.MAX_INPUTS || watch.length > C.MAX_WATCH || scenarios.length > C.MAX_SCENARIOS ||
      list(flow.select).length > C.MAX_SELECT_RULES || scenarios.some(s => list(s?.steps).length > C.MAX_STEPS)) return;
  const paths = ctx.flows.get(id);
  const defaults = defaultsOf(inputs);
  const inputNames = new Set();
  const inputMap = new Map();
  const names = new Set();
  const vars = new Set();
  const initializers = [];
  const validations = [];
  const literals = [];
  const dynamic = flow.inputs !== undefined || flow.watch !== undefined;
  const basis = effectiveBasis(ctx.doc, { flow });
  if (!basis) ctx.report('W250', root + '.basis');
  if (runtime.has(basis) && !flow.origin) ctx.report('E059', root + '.origin');
  compileValue(ctx, flow.title, null, root + '.title');
  compileValue(ctx, flow.origin?.text, null, root + '.origin.text');
  for (const [i, input] of inputs.entries()) {
    if (!record(input)) continue;
    const p = `${root}.inputs[${i}]`;
    unique(ctx, inputNames, input.id, p + '.id');
    if (typeof input.id === 'string') {
      inputMap.set(input.id, input);
      names.add(input.id);
    }
    if (input.target) ctx.entities.add(input.target);
    if ((input.type === 'text' || input.type === 'list') && input.value?.length) literals.push(input.value);
    for (const key of ['label', 'help']) compileValue(ctx, input[key], null, p + '.' + key);
    for (const [j, option] of list(input.options).entries()) {
      compileValue(ctx, option?.label, null, `${p}.options[${j}].label`);
    }
  }
  for (const [i, input] of inputs.entries()) {
    if (!record(input)) continue;
    const p = `${root}.inputs[${i}]`;
    const run = input.validate === undefined ? null : compile(ctx, input.validate, inputNames, p + '.validate');
    const error = compileValue(ctx, input.error, inputNames, p + '.error');
    validations.push({ input, run, error, path: p + '.value' });
  }
  for (const [i, entry] of watch.entries()) {
    if (!record(entry) || typeof entry.id !== 'string') continue;
    const p = `${root}.watch[${i}]`;
    if (entry.at) ctx.entities.add(entry.at);
    compileValue(ctx, entry.label, null, p + '.label');
    const run = compileValue(ctx, entry.init, names, p + '.init', runtime.has(basis));
    initializers.push({ id: entry.id, run, value: entry.init });
    unique(ctx, names, entry.id, p + '.id');
    vars.add(entry.id);
  }

  const rules = list(flow.select);
  const used = new Set();
  const tests = [];
  const reasons = [];
  const mixed = scenarios.some(s => s?.when !== undefined);
  if (mixed || (flow.select !== undefined && (!rules.length || !inputs.length))) ctx.report('E043', root + '.select', flow.select);
  for (const [i, rule] of rules.entries()) {
    if (!record(rule)) continue;
    const path = `${root}.select[${i}]`;
    if (!paths.has(rule.use)) ctx.report('E043', path + '.use', rule.use);
    if ((rule.when === undefined) !== (i === rules.length - 1)) ctx.report('E043', path + '.when', rule.when);
    used.add(rule.use);
    tests.push({ id: rule.use, run: rule.when === undefined ? null : compile(ctx, rule.when, inputNames, path + '.when') });
    const source = scenarios[rule[ORIGIN]?.scenarioIndex];
    reasons.push(compileValue(ctx, rule.because, inputNames, path + '.because',
      source && runtime.has(source.basis ?? basis)));
  }
  const ids = new Map(), plans = new Map(), setups = new Map();
  const cases = [{ values: defaults }];
  const seen = new Set();
  for (const [i, s] of scenarios.entries()) {
    if (!record(s)) continue;
    const path = `${root}.scenarios[${i}]`;
    unique(ctx, seen, s.id, path + '.id');
    for (const [n, step] of list(s.steps).entries()) {
      if (!record(step) || step.use !== undefined || typeof step.id !== 'string') continue;
      if (ids.has(step.id)) ctx.report('E010', `${path}.steps[${n}].id`, step.id);
      ids.set(step.id, step);
    }
  }
  for (const [i, s] of scenarios.entries()) {
    if (!record(s) || ctx.full()) continue;
    const path = `${root}.scenarios[${i}]`;
    const recorded = runtime.has(s.basis ?? basis);
    if (recorded && s[ORIGIN]?.hadWhen) ctx.report('E049', path + '.when', 'a rule');
    if (recorded && !s.origin && !flow.origin) ctx.report('E059', path + '.origin');
    if (rules.length && !used.has(s.id)) ctx.report('W231', path + '.id', s.id);
    if (s.outcome === 'failure') ctx.failure = true;
    if (record(s.given)) {
      for (const key of fields(s.given)) {
        if (!accepts(inputMap.get(key), s.given[key])) ctx.report('E046', child(path + '.given', key), s.given[key]);
      }
      cases.push({ values: overlay(defaults, s.given), path: path + '.given', id: s.id });
    }
    compileValue(ctx, s.title, null, path + '.title');
    compileValue(ctx, s.origin?.text, null, path + '.origin.text');
    compileValue(ctx, s.failure?.cause, null, path + '.failure.cause');
    reasons.push(compileValue(ctx, s.desc, inputNames, path + '.desc', recorded));
    reasons.push(compileValue(ctx, s.because, inputNames, path + '.because', recorded));
    if (s.when !== undefined) {
      if (recorded) ctx.report('E049', path + '.when', s.when);
      reasons.push(compile(ctx, s.when, inputNames, path + '.when'));
    }
    for (const key of fields(s.init?.set)) if (!vars.has(key)) ctx.report('E048', child(path + '.init.set', key), key);
    for (const key of [...fields(s.init?.badge), ...list(s.failure?.affected)]) ctx.entities.add(key);
    const setup = fields(s.init?.set).map(name => ({
      name, run: compileValue(ctx, s.init.set[name], names, child(path + '.init.set', name), recorded)
    }));
    const badges = compileValue(ctx, s.init?.badge, names, path + '.init.badge', recorded);
    setups.set(s.id, (initial, scope) => {
      badges?.(initial);
      for (const { name, run } of setup) scope[name] = run ? run(initial) : s.init.set[name];
    });
    warnGenerated(ctx, ids.get(s.upto), path + '.upto');
    if (record(s.failure)) {
      if (!paths.get(s.id)?.indices.has(s.failure.step)) ctx.report('E034', path + '.failure.step', s.failure.step);
      warnGenerated(ctx, ids.get(s.failure.step), path + '.failure.step');
    }
    for (const [j, step] of list(s.steps).entries()) {
      if (!record(step) || ctx.full()) continue;
      const field = `${path}.steps[${j}]`;
      if (step.use !== undefined) {
        for (const key of ['from', 'upto']) warnGenerated(ctx, ids.get(step[key]), field + '.' + key);
      } else {
        plans.set(step, checkStep(ctx, step, field, vars, paths, ids, dynamic, recorded, inputNames, names, literals));
      }
    }
  }
  for (const entry of paths.values()) {
    const payloads = new Set();
    const recorded = runtime.has(entry.scenario.basis ?? basis);
    let explained = 0;
    for (const step of entry.steps) {
      const plan = plans.get(step);
      if (recorded && plan && !plan.recorded && (plan.when || plan.templated)) {
        ctx.report('E049', root + '.' + entry.path + '.steps', step.id, 'Copy only unconditional, literal steps into this scenario.');
      }
      if (step.text) explained++;
      if (step.against !== undefined && !['first', 'none'].includes(step.against) && !payloads.has(step.against)) {
        ctx.report('E034', plan?.path + '.against', step.against);
      }
      if (['data', 'in', 'out'].some(key => has(step, key))) payloads.add(step.id);
    }
    if (explained * 2 < entry.steps.length) ctx.report('W230', root + '.' + entry.path + '.steps', 'too few explanations');
  }
  const relevant = [...inputNames].filter(name => ctx.reads.has(name));
  const runs = [...executionPaths(paths)];
  const evaluated = new Set();
  for (const sample of cases) {
    if (ctx.full()) return;
    const values = sample.values;
    for (const { input, run, error, path } of validations) {
      error?.(values);
      const value = own(values, input.id);
      if (!accepts(input, value) || (run && !run(values))) {
        ctx.report('E046', sample.path && typeof input.id === 'string' ? child(sample.path, input.id) : path, value);
      }
    }
    for (const reason of reasons) reason?.(values);
    let pick;
    for (const test of tests) {
      const matches = !test.run || test.run(values);
      if (matches && pick === undefined) pick = test.id;
    }
    if (sample.path && used.has(sample.id) && pick !== sample.id) ctx.report('E045', sample.path, pick);
    if (!sample.path && !list(ctx.doc.meta?.modes).includes('debug')) {
      const start = paths.get(pick ?? scenarios[0]?.id);
      if (start?.scenario.outcome === 'failure') ctx.report('W232', root + '.' + start.path + '.outcome', 'failure');
    }
    // Equivalent scopes produce identical evaluations. Still check each
    // rule and input above, as their diagnostics belong to a given path.
    const signature = JSON.stringify(relevant.map(name => values[name]));
    if (evaluated.has(signature)) continue;
    evaluated.add(signature);
    const initialized = overlay(values);
    for (const init of initializers) initialized[init.id] = init.run ? init.run(initialized) : init.value;
    for (const { chain, next } of runs) {
      if (ctx.full()) return;
      const scope = overlay(initialized);
      for (const parent of chain) setups.get(parent)?.(initialized, scope);
      runPaths(ctx, next, plans, values, scope);
    }
  }
}

function viewContext(ctx, view, path) {
  const { doc } = ctx;
  return {
    doc, entity: id => own(doc.entities, id), flow: id => own(doc.flows, id), source: id => own(doc.sources, id),
    view: id => ctx.views.get(id),
    report(code, field, message, hint) {
      ctx.report(code, field ? path + '.' + field : path, message, hint);
    }
  };
}

function checkViews(ctx) {
  const levels = new Set();
  const modes = new Set();
  let prior = 0, visible = 0;
  let opening;
  const bindings = new Map();
  for (const [i, view] of list(ctx.doc.views).entries()) {
    if (i >= C.MAX_VIEWS || ctx.full()) break;
    if (!record(view)) continue;
    const schema = registered(ctx.schemas, view.type);
    if (!schema) continue;
    const path = `views[${i}]`;
    if (!view.hidden) visible++;
    if (Number.isFinite(view.level)) {
      // The viewer opens the first visible view at the lowest level.
      if (!view.hidden && (!opening || view.level < opening.view.level)) opening = { view, path };
      levels.add(view.level);
      if (view.level < prior) ctx.report('W290', path + '.level', view.level);
      prior = view.level;
    }
    const chain = new Set([view.id]);
    let parent = view.parent;
    while (parent !== undefined) {
      if (chain.has(parent) || !ctx.views.has(parent)) {
        ctx.report('E034', path + '.parent', view.parent);
        break;
      }
      chain.add(parent);
      parent = ctx.views.get(parent).parent;
    }
    const context = viewContext(ctx, view, path);
    schema.validate?.(view, context);
    const addressables = list(schema.addressables?.(view, context));
    for (const target of addressables) if (target.entity) ctx.entities.add(target.entity);
    const locals = new Set(addressables.map(t => t.id));
    const cursors = list(schema.cursors?.(view, context));
    ctx.targets.set(view.id, { locals, cursors, view });
    for (const cursor of cursors) {
      if (!cursor.flowId) continue;
      ctx.bound.add(cursor.flowId);
      if (schema.endpoint) {
        if (!bindings.has(cursor.flowId)) bindings.set(cursor.flowId, []);
        bindings.get(cursor.flowId).push({ view, schema, context });
      }
    }
    for (const ref of list(schema.refs?.(view))) {
      const field = path + '.' + ref.path;
      const id = ref.id;
      const flow = ctx.flows.get(ref.flowId ?? cursors[0]?.flowId);
      switch (ref.space) {
        case 'entity':
          ctx.entities.add(id);
          if (!has(ctx.doc.entities, id)) ctx.report('E034', field, id);
          break;
        case 'source': checkRef(ctx, id, field); break;
        case 'view': if (!ctx.views.has(id)) ctx.report('E034', field, id); break;
        case 'flow':
          if (!ctx.flows.has(id)) ctx.report('E040', field, id);
          break;
        case 'scenario': if (!flow?.has(id)) ctx.report('E043', field, id); break;
        case 'step':
          if (!flow || ![...flow.values()].some(p => p.indices.has(id))) ctx.report('E034', field, id);
          break;
        case 'local': if (!locals.has(id)) ctx.report('E034', field, id); break;
      }
    }
    for (const mode of list(schema.modes)) modes.add(mode);
    if (list(view.inputs).length || list(view.params).length) modes.add('interactive');
  }
  if (ctx.flows.size && opening?.view.type === 'graph' && opening.view.flow === undefined) {
    ctx.report('W291', opening.path + '.id', opening.view.id);
  }
  for (const [id, owners] of bindings) {
    const flow = own(ctx.doc.flows, id);
    if (!record(flow)) continue;
    const root = child('flows', id);
    function endpoint(value, path) {
      if (typeof value === 'string' && !owners.some(o => {
        const target = o.schema.endpoint(o.view, value, o.context);
        return target && target.how !== 'off';
      })) ctx.report('E040', root + '.' + path, value);
    }
    for (const [i, input] of list(flow.inputs).entries()) endpoint(input?.target, `inputs[${i}].target`);
    for (const [i, watch] of list(flow.watch).entries()) endpoint(watch?.at, `watch[${i}].at`);
    for (const [i, s] of list(flow.scenarios).entries()) {
      const path = `scenarios[${i}]`;
      for (const key of fields(s?.init?.badge)) endpoint(key, child(path + '.init.badge', key));
      list(s?.failure?.affected).forEach((v, j) => endpoint(v, `${path}.failure.affected[${j}]`));
      for (const [j, step] of list(s?.steps).entries()) {
        if (!record(step) || step.use !== undefined) continue;
        const p = `${path}.steps[${j}]`;
        for (const k of ['at', 'from', 'to']) endpoint(step[k], p + '.' + k);
        for (const key of fields(step.badge)) endpoint(key, child(p + '.badge', key));
        list(step.focus).forEach((v, n) => endpoint(v, `${p}.focus[${n}]`));
        if (step.via && !owners.some(o => ctx.targets.get(o.view.id).locals.has(step.via))) {
          ctx.report('E034', p + '.via', step.via);
        }
      }
    }
  }
  if (ctx.doc.meta?.complexity === 'high' && levels.size === 1) ctx.report('W290', 'views', 'one level');
  if (levels.has(C.MIN_LEVEL)) modes.add('overview');
  if (levels.size >= 3) modes.add('deep');
  if (ctx.bound.size) modes.add('flow');
  if (ctx.failure && ctx.hypotheses) modes.add('debug');
  if (ctx.doc.tour) modes.add('teach');
  if (Object.values(ctx.doc.flows ?? {}).some(flow => list(flow?.inputs).length)) modes.add('interactive');
  if (modes.has('interactive')) modes.add('what-if');
  const declared = list(ctx.doc.meta?.modes);
  if (visible === 1 && !ctx.doc.tour && !declared.includes('deep')) modes.add('quick');
  for (const [i, mode] of declared.entries()) if (!modes.has(mode)) ctx.report('W400', `meta.modes[${i}]`, mode);
}

function checkTour(ctx) {
  for (const [i, stop] of list(ctx.doc.tour?.stops).entries()) {
    if (i >= C.MAX_STOPS || ctx.full()) break;
    if (!record(stop)) continue;
    const path = `tour.stops[${i}]`;
    const target = ctx.targets.get(stop.view);
    if (!target) {
      if (!ctx.views.has(stop.view)) ctx.report('E080', path + '.view', stop.view);
      continue;
    }
    for (const [n, key] of list(stop.focus).entries()) {
      if (!target.locals.has(key)) ctx.report('E080', `${path}.focus[${n}]`, key);
    }
    const { at } = stop;
    if (!record(at)) continue;
    const cursor = target.cursors[0];
    const paths = ctx.flows.get(cursor?.flowId);
    if (stop[ORIGIN]?.seekFlow && stop[ORIGIN].seekFlow !== cursor?.flowId) ctx.report('E080', path + '.seek', stop[ORIGIN].seekFlow);
    if (at.scenario !== undefined && !paths?.has(at.scenario)) ctx.report('E080', path + '.at.scenario', at.scenario);
    if (at.step !== undefined) {
      const found = at.scenario ? paths?.get(at.scenario) : paths && [...paths.values()].find(p => p.indices.has(at.step));
      if (!found?.indices.has(at.step)) ctx.report('E080', path + '.at.step', at.step);
      else warnGenerated(ctx, found.steps[found.indices.get(at.step)], path + '.at.step');
    }
    if (at.frame !== undefined) {
      const frames = list(target.view.frames);
      if (record(at.frame) ? !Number.isInteger(at.frame.nth) || frames.filter(f => f?.event === at.frame.event).length < at.frame.nth :
        !Number.isInteger(at.frame) || at.frame >= frames.length) ctx.report('E080', path + '.at.frame', at.frame);
    }
    const inputs = list(own(ctx.doc.flows, cursor?.flowId)?.inputs ?? target.view.inputs ?? target.view.params);
    for (const key of fields(at.values)) {
      if (!accepts(inputs.find(v => v?.id === key), at.values[key])) ctx.report('E080', child(path + '.at.values', key), at.values[key]);
    }
  }
}

function checkResolved(ctx) {
  const data = ctx.doc.rendered;
  if (!ctx.resolved || !record(data)) return;
  let total = 0;
  for (const key of fields(data.sources)) {
    const path = child('rendered.sources', key);
    const source = own(ctx.doc.sources, key);
    const entry = data.sources[key];
    if (!record(entry)) continue;
    if (!source?.path || (entry.origin === 'missing' && !source.optional)) ctx.report('E050', path, key);
    if (entry.origin === 'missing') continue;
    let prior = 0;
    for (const [i, line] of list(entry.lines).entries()) {
      if (!record(line) || !Number.isInteger(line.n)) continue;
      if (line.n <= prior || (Number.isInteger(entry.totalLines) && line.n > entry.totalLines)) {
        ctx.report('E005', `${path}.lines[${i}].n`, line.n);
      }
      prior = line.n;
      if (typeof line.s === 'string') total += new TextEncoder().encode(line.s).length;
    }
  }
  if (total > C.MAX_EXCERPT_BYTES) ctx.report('E006', 'rendered.sources', total);
  for (const key of ctx.sources) {
    if (own(ctx.doc.sources, key)?.path && !has(data.sources, key)) ctx.report('E004', child('rendered.sources', key));
  }
}

// Rank only reported paths. Indexing every leaf would retain hundreds of
// thousands of strings for a large, valid input.
function location(doc, path) {
  const tokens = /(?:^|\.)([A-Za-z_$][\w$]*)|\[(\d+|"(?:[^"\\]|\\.)*")\]/gy;
  const rank = [];
  let value = doc;
  let printed = '';
  while (tokens.lastIndex < path.length) {
    const part = tokens.exec(path);
    if (!part) return { rank, path };
    const key = part[1] ?? (part[2][0] === '"' ? JSON.parse(part[2]) : part[2]);
    const meta = value?.[ORIGIN];
    const original = meta?.['alias.' + key] ?? key;
    const item = own(value, key);
    if (Array.isArray(value)) {
      rank.push(Number(key));
      if (!meta?.single) printed += '[' + key + ']';
      const index = item?.[ORIGIN]?.scenarioIndex;
      if (index !== undefined) {
        printed = printed.slice(0, printed.lastIndexOf('.select')) + '.scenarios[' + index + ']';
        rank[rank.length - 1] = index;
      }
    } else if (meta?.bare !== key) {
      const keys = meta?.order ?? fields(value);
      const n = keys.indexOf(original);
      rank.push(n === -1 ? keys.length : n);
      if (original === 'seek' && printed.endsWith('.at')) printed = printed.slice(0, -3);
      printed = child(printed, original);
    }
    value = item;
  }
  return { rank, path: printed };
}

function compareFindings(a, b) {
  for (let i = 0; i < Math.min(a.rank.length, b.rank.length); i++) {
    if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
  }
  return a.rank.length - b.rank.length || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
}

function findings(ctx) {
  const seen = new Set();
  const errors = [], warnings = [];
  ctx.full = () => errors.length >= MAX_FINDINGS;
  ctx.report = (code, field, found, hint) => {
    const def = CODES.get(code);
    if (!def || def.phase === 'render' || (def.phase === 'run' && !ctx.viewer)) return;
    const bucket = def.severity === 'error' ? errors : warnings;
    if (bucket.length >= MAX_FINDINGS) return;
    const { rank, path } = location(ctx.doc, field);
    if (seen.has(code + path)) return;
    seen.add(code + path);
    const message = def.message.replace(/\{path\}|\{found\}/g, k => k === '{path}' ? path || '$' : display(found));
    bucket.push({ code, path, severity: def.severity, message, hint: hint || def.hint, rank });
  };
  // Warning floods must never turn a failing check into a successful one.
  return () => errors.concat(warnings).slice(0, MAX_FINDINGS).sort(compareFindings)
    .map(({ rank, ...finding }) => finding);
}

function prepare(ctx) {
  const { doc } = ctx;
  for (const [i, view] of list(doc.views).entries()) {
    if (i >= C.MAX_VIEWS) break;
    if (typeof view?.id !== 'string') continue;
    if (ctx.views.has(view.id)) ctx.report('E010', `views[${i}].id`, view.id);
    ctx.views.set(view.id, view);
  }
  for (const [i, item] of list(doc.glossary).entries()) unique(ctx, ctx.terms, item?.id, `glossary[${i}].id`);
  for (const [i, item] of list(doc.legend).entries()) unique(ctx, ctx.kinds, item?.key, `legend[${i}].key`);
  for (const id of fields(doc.sources)) {
    const code = doc.sources[id]?.code;
    if (typeof code === 'string') ctx.lines.set(id, code.replace(/\n$/, '').split('\n').length);
  }
  const collision = doc.flows?.[ORIGIN]?.collision;
  if (collision) ctx.report('E010', child('flows', collision), collision);
  for (const id of fields(doc.flows).slice(0, C.MAX_FLOWS)) {
    const path = child('flows', id);
    ctx.flows.set(id, expandedPaths(doc.flows[id], (code, field, value) =>
      ctx.report(code, path + '.' + field, value)));
  }
}

/** Check a normalized value without loading files or executing any view.
 * @param {object} doc @param {object|Map} schemas
 * @param {{schema?:string,phase?:string}} [options] @returns {Array<{code:string,severity:string,path:string,message:string,hint:string}>}
 */
function validate(doc, schemas, options = {}) {
  const phase = own(options, 'phase') ?? own(options, 'schema') ?? 'authoring';
  const viewer = phase === 'viewer';
  const ctx = {
    doc: detached(doc), schemas, viewer, resolved: phase === 'resolved' || viewer,
    views: new Map(), flows: new Map(), terms: new Set(), kinds: new Set(SHAPES.BuiltinKind.values),
    sources: new Set(), entities: new Set(), bound: new Set(),
    targets: new Map(), lines: new Map(), parsed: new Map(), single: 0
  };
  const result = findings(ctx);
  doc = ctx.doc;
  if (!record(doc)) {
    ctx.report('E005', '', doc, 'Write an object containing vx, meta and views.');
    return result();
  }
  if (doc[ORIGIN]?.tooDeep) {
    ctx.report('E006', '', 'excessive nesting');
    return result();
  }
  if (!ctx.resolved) {
    const size = doc[ORIGIN]?.size;
    if (size > C.MAX_SPEC_BYTES) {
      ctx.report('E006', '', size, `Use at most ${C.MAX_SPEC_BYTES} bytes.`);
      return result();
    }
  }
  prepare(ctx);
  inspect(ctx, 'Document', doc, '', doc.meta?.basis);
  for (const id of ctx.flows.keys()) {
    if (record(doc.flows[id]) && !ctx.full()) checkFlow(ctx, id, doc.flows[id]);
  }
  if (!ctx.full()) {
    checkViews(ctx);
    checkTour(ctx);
    checkResolved(ctx);
    if (ctx.single && list(doc.meta?.langs).length === 2) ctx.report('W200', 'meta.langs', ctx.single);
    if (!ctx.arabic && doc.meta?.lang === 'ar') ctx.report('W201', 'meta.lang', 'no Arabic text');
    for (const [key, seen] of [['entities', ctx.entities], ['sources', ctx.sources], ['flows', ctx.bound]]) {
      for (const id of fields(doc[key])) if (!seen.has(id)) ctx.report('W280', child(key, id), id);
    }
  }
  return result();
}

return { validate };
})();

// engine/src/core/sandbox.js
const __vx_104 = (function () {
const caps = __vx_2;
const { isId } = __vx_3;
const { messages: msg, eventTypes, plain, checkFrames, checkDisplayList, checkTree, visibleText } = __vx_15;

const issued = new Set();
let vxPolicy;

/** Create once at boot. @returns {TrustedTypePolicy|null} */
function createSandboxPolicy() {
  if (vxPolicy) return vxPolicy;
  try {
    vxPolicy = globalThis.trustedTypes.createPolicy('vx', {
      createScriptURL(url) {
        if (!issued.has(url)) throw new TypeError('vx: not an engine URL');
        return url;
      }
    });
    return vxPolicy;
  } catch {
    return null;
  }
}

function finding(message, path, code = 'ready WorkerError') {
  return { source: 'worker', message: visibleText(message), path, code };
}

function shape(value, keys) {
  return plain(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function validError(data) {
  return typeof data.file === 'string' && typeof data.message === 'string' && data.message.length <= caps.MAX_TEXT &&
    (data.line === undefined || (Number.isSafeInteger(data.line) && data.line > 0)) &&
    Object.keys(data).every(key => ['t', 's', 'n', 'file', 'message', 'line'].includes(key));
}

function checkReply(session, data) {
  if (data.t === msg.frames) {
    if (!shape(data, ['t', 's', 'n', 'frames', 'overflow']) || typeof data.overflow !== 'boolean') {
      throw new Error('Invalid frames reply.');
    }
    const result = checkFrames(data.frames, { overflow: data.overflow, checkFrame: session.file.checkFrame });
    if (!result.ok) throw new Error(result.error);
    return { frames: data.frames, overflow: false };
  }
  if (data.t === msg.frame) {
    if (!shape(data, ['t', 's', 'n', 'time', 'readouts', 'list']) ||
        !Number.isFinite(data.time) || data.time < 0 || !plain(data.readouts)) throw new Error('Invalid model reply.');
    const result = checkDisplayList(data.list);
    if (!result.ok) throw new Error(result.error);
    const readouts = Object.create(null);
    for (const id of session.readouts) {
      if (!Object.hasOwn(data.readouts, id) || !Number.isFinite(data.readouts[id])) throw new Error('Model diverged.');
      readouts[id] = data.readouts[id];
    }
    return { time: data.time, readouts, list: data.list };
  }
  if (!shape(data, ['t', 's', 'n', 'tree'])) throw new Error('Invalid view reply.');
  const result = checkTree(data.tree);
  if (!result.ok) throw new Error(result.error);
  return data.tree;
}

function environment({ width, height, lang, dark }) {
  return { width, height, lang, dark };
}

function viewEnv(env) {
  return { ...environment(env), data: env.data ?? null, inputs: env.inputs ?? Object.create(null) };
}

/**
 * @typedef {{source:'worker',message:string,path?:string,code:string}} Finding
 * @typedef {{id:string,surface:'tracer'|'model'|'view',code?:string,checkFrame?:(frame:object)=>boolean}} File
 * @typedef {{width:number,height:number,lang:'ar'|'en',dark:boolean}} Environment
 * @typedef {{time:number,readouts:Record<string,number>,list:unknown[][]}} Frame
 * @typedef {{ns:string,tag:string,attrs:object,children:Array<Tree|string>}} Tree
 * @typedef {{id:string,value:Frame,tick:(steps?:number)=>Promise<Frame>,step:()=>Promise<Frame>,
 *   params:(params:object)=>Promise<Frame>,env:(view:Environment)=>Promise<Frame>,
 *   pointer:(event:{type:string,x:number,y:number})=>Promise<Frame>,restart:()=>Promise<Frame>,
 *   play:(speed?:number)=>void,pause:()=>void,setCurrent:(current:boolean)=>void,playing:boolean}} ModelSession
 * @typedef {{id:string,value:Tree,render:(env:Environment & {data?:unknown,inputs?:object})=>Promise<Tree>,
 *   event:(event:object)=>Promise<Tree>}} ViewSession
 */

/**
 * One host per page. Files are in document order. All request failures reject
 * with a Finding. Keep the returned handle to read the latest validated value,
 * including replacement values after a Worker restart. close accepts the handle.
 * @param {{files:Iterable<File>,policy:TrustedTypePolicy|null,onError?:(finding:Finding)=>void}} options
 */
function createSandbox({ files, policy, onError = () => {} }) {
  const registry = new Map();
  const sessions = new Map();
  const failed = new Map();
  const overruns = new Map();
  let worker;
  let url;
  let pending;
  let disabled;
  let disposed = false;
  let sequence = 0;
  let counter = 0;
  let queued = 0;
  let tail = Promise.resolve();

  function report(error) {
    try {
      onError(error);
    } catch (cause) {
      globalThis.reportError?.(cause);
    }
    return error;
  }

  function snapshot(value, fileId) {
    try {
      return structuredClone(value);
    } catch {
      throw report(finding('Worker input could not be cloned.', fileId));
    }
  }

  for (const file of files) {
    const { id, code, surface, checkFrame } = file;
    if (registry.has(id)) {
      if (registry.get(id).surface !== surface) failed.set(id, report(finding('Conflicting file registrations.', id)));
      continue;
    }
    registry.set(id, { id, code, surface, checkFrame });
    if (registry.size > caps.MAX_CODE_FILES || typeof code !== 'string' ||
        new TextEncoder().encode(code).length >= caps.CODE_BYTES_EXCLUSIVE) {
      failed.set(id, report(finding('Missing or oversized code file.', id)));
    }
  }

  function revoke() {
    if (!url) return;
    issued.delete(url);
    URL.revokeObjectURL(url);
    url = undefined;
  }

  function take() {
    const request = pending;
    pending = undefined;
    clearTimeout(request.timer);
    document.removeEventListener('visibilitychange', request.visibility);
    return request;
  }

  function terminate(error, owner) {
    worker?.terminate();
    worker = undefined;
    revoke();
    if (pending) take().reject(error);
    for (const session of sessions.values()) {
      session.pause?.();
      session.active = false;
      session.reopen = session.opened && session.file !== owner && !session.fault;
    }
  }

  function startupFailure(message, line, reason = 'WorkerError') {
    const file = [...registry.values()].find(f => !failed.has(f.id) && line >= f.first && line <= f.last);
    const error = finding(message, file?.id, msg.ready + ' ' + reason);
    if (file) failed.set(file.id, error);
    else for (const id of registry.keys()) failed.set(id, error);
    terminate(error);
    report(error);
  }

  function failure(session, message, name = 'WorkerError') {
    const file = session.file;
    if (!sessions.has(session.id)) {
      // A closed request may still be running. End it without penalising
      // the file or any replacement session that uses it.
      return terminate(finding('Closed Worker session.', file.id));
    }
    const timeout = name === 'TimeoutError';
    const reason = timeout ? name + ' (' + caps.WORKER_REQUEST_MS + ' ms)' : name;
    const error = finding(message, file.id, pending.kind + ' ' + reason);
    if (timeout) {
      const count = (overruns.get(file.id) ?? 0) + 1;
      overruns.set(file.id, count);
      if (count >= caps.MAX_OVERRUNS) failed.set(file.id, error);
    }
    session.fault = error;
    terminate(error, file);
    report(error);
    return error;
  }

  function timeout(request) {
    if (pending !== request || document.hidden) return;
    if (pending.session) failure(pending.session, 'Worker request exceeded its time budget.', 'TimeoutError');
    else startupFailure('Worker startup exceeded its time budget.', undefined,
      'TimeoutError (' + caps.WORKER_START_MS + ' ms)');
  }

  // Only one request is posted at a time. A queued request has no running timer.
  function wait(session, kind, expected, send) {
    const n = ++sequence;
    const budget = session ? caps.WORKER_REQUEST_MS : caps.WORKER_START_MS;
    return new Promise((resolve, reject) => {
      let remaining = budget;
      const request = { session, kind, expected, n, resolve, reject, deadline: Infinity, visibility };
      function visibility() {
        if (document.hidden && request.deadline !== Infinity) {
          clearTimeout(request.timer);
          remaining = Math.max(0, request.deadline - performance.now());
          request.deadline = Infinity;
        } else if (!document.hidden && request.deadline === Infinity) {
          request.deadline = performance.now() + remaining;
          request.timer = setTimeout(() => timeout(request), remaining);
        }
      }
      pending = request;
      document.addEventListener('visibilitychange', visibility);
      visibility();
      try {
        send(n);
      } catch {
        if (session) failure(session, 'Could not send the Worker request.', 'MessageError');
        else {
          disabled = finding('The author-code Worker could not start.');
          terminate(disabled);
          report(disabled);
        }
      }
    });
  }

  function ready(data, included) {
    if (!shape(data, ['t', 'files']) || !Array.isArray(data.files) || data.files.length !== included.length) {
      return startupFailure('Invalid Worker registration reply.');
    }
    for (let i = 0; i < included.length; i++) {
      const row = data.files[i];
      if (!shape(row, ['id', 'surface']) || row.id !== included[i].id ||
          ![null, 'tracer', 'model', 'view'].includes(row.surface)) {
        return startupFailure('Invalid Worker registration.');
      }
    }
    revoke();
    for (const [i, file] of included.entries()) {
      if (data.files[i].surface === null || data.files[i].surface !== file.surface) {
        failed.set(file.id, report(finding('Missing, duplicate or incorrect registration.', file.id)));
      }
    }
    take().resolve();
  }

  function receive(data, included) {
    if (!pending || !plain(data)) return;
    const { session, n, expected, deadline } = pending;
    if (!session) {
      if (!document.hidden && performance.now() > deadline) return timeout(pending);
      if (data.t === msg.ready) ready(data, included);
      else if (data.t === msg.error && data.s === undefined && data.n === undefined && validError(data)) {
        startupFailure(data.message, data.line);
      }
      return;
    }
    if (data.s !== session.id) return;
    // Closing a session cannot cancel code already running. Drain its reply
    // without committing it or charging the file for a spurious timeout.
    if (!sessions.has(data.s)) {
      if (data.n === n && (data.t === expected || data.t === msg.error)) {
        take().reject(finding('Closed Worker session.', session.file.id));
      }
      return;
    }
    if (data.t === msg.select) {
      if (expected === msg.tree && shape(data, ['t', 's', 'id']) && isId(data.id) && session.entities.has(data.id)) {
        pending.selection = data.id;
      }
      return;
    }
    if (data.n !== n) return;
    if (!document.hidden && performance.now() > deadline) return timeout(pending);
    if (data.t === msg.error) {
      const valid = data.file === session.file.id && validError(data);
      return valid ? failure(session, data.message) : failure(session, 'Invalid Worker error.', 'ProtocolError');
    }
    if (data.t !== expected) return;
    let value;
    try {
      value = checkReply(session, data);
    } catch (error) {
      return failure(session, error.message, 'ProtocolError');
    }
    const request = take();
    request.resolve({ value, selection: request.selection });
  }

  async function start() {
    if (worker) return;
    if (!policy || policy !== vxPolicy || !globalThis.trustedTypes ||
        typeof Worker !== 'function' || typeof Blob !== 'function') {
      disabled = report(finding('Author code requires Worker, Blob and Trusted Types support.'));
      throw disabled;
    }
    const runtime = document.getElementById('vx-worker')?.textContent;
    if (!runtime) {
      disabled = report(finding('Missing Worker runtime.'));
      throw disabled;
    }
    const parts = [runtime];
    const included = [];
    const lines = text => text.match(/\r\n?|\n|\u2028|\u2029/g)?.length ?? 0;
    let line = lines(runtime) + 1;
    for (const file of registry.values()) {
      if (failed.has(file.id)) continue;
      const part = '\n__vx.define(' + JSON.stringify(file.id) + ', function (vx) {\n"use strict";\n' + file.code + '\n});\n';
      file.first = line + 1;
      line += lines(part);
      file.last = line - 1;
      included.push(file);
      parts.push(part);
    }
    let trustedURL;
    try {
      url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }));
      issued.add(url);
      trustedURL = policy.createScriptURL(url);
    } catch {
      revoke();
      disabled = report(finding('Could not create the author-code Worker URL.'));
      throw disabled;
    }
    await wait(null, msg.ready, msg.ready, () => {
      const current = new Worker(trustedURL);
      worker = current;
      current.onmessage = event => {
        if (worker === current) receive(event.data, included);
      };
      current.onerror = event => {
        event.preventDefault();
        if (worker !== current) return;
        if (pending?.expected === msg.ready) startupFailure('Worker failed to load.', event.lineno);
        else if (pending) failure(pending.session, 'Worker execution failed.');
        else {
          const error = finding('Worker stopped unexpectedly.');
          terminate(error);
          report(error);
        }
      };
      current.onmessageerror = () => {
        if (worker !== current || !pending) return;
        if (pending.session) failure(pending.session, 'Unreadable Worker reply.', 'MessageError');
        else startupFailure('Unreadable Worker registration.');
      };
    });
  }

  function requireSession(session) {
    if (disposed || !sessions.has(session.id)) throw finding('Closed Worker session.', session.file.id);
    if (disabled) throw disabled;
    if (failed.has(session.file.id)) throw failed.get(session.file.id);
  }

  async function request(session, type, payload, expected) {
    requireSession(session);
    const { value, selection } = await wait(session, type, expected, n => {
      worker.postMessage({ t: type, s: session.id, n, ...payload });
    });
    requireSession(session);
    session.value = value;
    session.opened = session.active = true;
    session.fault = null;
    if (selection) session.select?.(selection);
    session.notify?.(value);
    return value;
  }

  function initialize(session) {
    const file = session.file.id;
    switch (session.file.surface) {
      case 'tracer': return request(session, msg.trace, { file, inputs: session.inputs }, msg.frames);
      case 'model': return request(session, msg.init, { file, params: session.params, view: session.view }, msg.frame);
      case 'view': return request(session, msg.render, { file, env: session.env }, msg.tree);
    }
  }

  function enqueue(session, action, shouldRun = () => true) {
    queued++;
    const result = tail.then(async () => {
      requireSession(session);
      if (!shouldRun()) return session.value;
      await start();
      requireSession(session);
      for (const other of sessions.values()) {
        if (!other.reopen || failed.has(other.file.id)) continue;
        other.reopen = false;
        if (other === session && !action) continue;
        try {
          await initialize(other);
        } catch (error) {
          if (!worker || sessions.has(other.id)) throw error;
        }
      }
      requireSession(session);
      if (!shouldRun()) return session.value;
      if (!session.active || !action) await initialize(session);
      return action ? action() : session.value;
    }).finally(() => { queued--; });
    tail = result.catch(() => {});
    return result;
  }

  function open(id, surface, options) {
    const file = registry.get(id);
    if (!file || file.surface !== surface) throw report(finding('Unknown file or wrong surface.', id));
    const session = { id: 's' + ++counter, file, opened: false, ...options };
    sessions.set(session.id, session);
    return session;
  }

  async function begin(session) {
    try {
      await enqueue(session);
      return { id: session.id, get value() { return session.value; } };
    } catch (error) {
      sessions.delete(session.id);
      throw error;
    }
  }

  /** @param {string} fileId @param {object} inputs @returns {Promise<{id:string,frames:object[],overflow:boolean}>} */
  async function trace(fileId, inputs) {
    const session = open(fileId, 'tracer', { inputs: snapshot(inputs, fileId) });
    const handle = await begin(session);
    return { id: handle.id, get frames() { return session.value.frames; }, overflow: false };
  }

  /**
   * @param {string} fileId
   * @param {{env:Environment & {data?:unknown,inputs?:object},entities?:Iterable<string>,
   *   select?:(id:string)=>void,onTree?:(tree:Tree)=>void}} opts
   * @returns {Promise<ViewSession>}
   */
  async function openView(fileId, { env, entities = [], select, onTree }) {
    const session = open(fileId, 'view', {
      env: snapshot(viewEnv(env), fileId), entities: new Set(entities), select, notify: onTree
    });
    const handle = await begin(session);
    handle.render = next => enqueue(session, () => {
      session.env = snapshot(viewEnv(next), fileId);
      return request(session, msg.render, { file: fileId, env: session.env }, msg.tree);
    });
    handle.event = ({ name, type, x, y, key, data }) => {
      if (!eventTypes.has(type) || typeof name !== 'string' ||
          (type === 'keydown' ? typeof key !== 'string' : !Number.isFinite(x) || !Number.isFinite(y))) {
        return Promise.reject(report(finding('Invalid custom view event.', fileId)));
      }
      const event = type === 'keydown' ? { name, type, key } : { name, type, x, y };
      if (data !== undefined) event.data = data;
      return enqueue(session, () => request(session, msg.event, { event }, msg.tree));
    };
    return handle;
  }

  /**
   * view dimensions and pointer coordinates are in world units, or CSS
   * pixels without a world. Paused updates redraw with zero simulation steps.
   * @param {string} fileId
   * @param {{view:Environment,params?:object,readouts?:string[],dt?:number,
   *   onFrame?:(frame:Frame)=>void,onSlow?:()=>void,signal?:AbortSignal}} opts
   * @returns {Promise<ModelSession>}
   */
  async function openModel(fileId, { view, params = {}, readouts = [], dt = caps.DEFAULT_DT, onFrame, onSlow, signal }) {
    signal?.throwIfAborted();
    if (!Number.isFinite(dt) || dt < caps.MIN_DT || dt > caps.MAX_DT) throw report(finding('Invalid model dt.', fileId));
    const session = open(fileId, 'model', {
      params: snapshot(params, fileId), view: environment(view), readouts: new Set(readouts), notify: onFrame
    });
    // Allow an unmount or restart to cancel even the first sim.init.
    const cancel = () => close(session);
    signal?.addEventListener('abort', cancel);
    const handle = await begin(session).finally(() => signal?.removeEventListener('abort', cancel));
    requireSession(session);
    let current = true;
    let animation = null;
    let last;
    let acc = 0;
    let speed = 1;
    let ticking = false;
    let generation = 0;
    const tick = steps => request(session, msg.tick, { steps, dt }, msg.frame);

    function update(type, payload) {
      return enqueue(session, () => {
        if (type === msg.params) session.params = payload.params;
        if (type === msg.env) session.view = payload.view;
        worker.postMessage({ t: type, s: session.id, ...payload });
        return animation === null ? tick(0) : session.value;
      });
    }

    function pause() {
      generation++;
      if (animation !== null) cancelAnimationFrame(animation);
      animation = null;
      acc = 0;
    }

    function animate(now) {
      if (!current || document.hidden || session.fault) return pause();
      animation = requestAnimationFrame(animate);
      acc += Math.max(0, Math.min(now - last, caps.MAX_FRAME_DELTA_MS)) * speed / 1000;
      last = now;
      let steps = 0;
      while (acc >= dt && steps < caps.MAX_TICK_STEPS) {
        acc -= dt;
        steps++;
      }
      if (acc >= dt) {
        acc = 0;
        onSlow?.();
      }
      if (!steps) return;
      if (ticking) {
        acc = Math.min(acc + steps * dt, caps.MAX_TICK_STEPS * dt);
        return;
      }
      ticking = true;
      const run = generation;
      enqueue(session, () => tick(steps), () => run === generation)
        .catch(pause).finally(() => { ticking = false; });
    }

    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    session.cleanup = () => document.removeEventListener('visibilitychange', visibility);
    session.pause = pause;
    handle.pause = pause;
    handle.play = (rate = 1) => {
      if (!current || document.hidden || !sessions.has(session.id) || session.fault) return;
      speed = rate;
      if (animation !== null) return;
      last = performance.now();
      animation = requestAnimationFrame(animate);
    };
    Object.defineProperty(handle, 'playing', { get: () => animation !== null });
    handle.setCurrent = value => {
      current = value;
      if (!current) pause();
    };
    handle.tick = (steps = 1) => {
      if (!Number.isInteger(steps) || steps < 0 || steps > caps.MAX_TICK_STEPS) {
        return Promise.reject(report(finding('Invalid model step count.', fileId)));
      }
      return enqueue(session, () => tick(steps));
    };
    handle.step = () => handle.tick(1);
    handle.params = async value => update(msg.params, { params: snapshot(value, fileId) });
    handle.env = value => update(msg.env, { view: environment(value) });
    handle.pointer = ({ type, x, y }) => {
      if (!['down', 'move', 'up'].includes(type) || !Number.isFinite(x) || !Number.isFinite(y)) {
        return Promise.reject(report(finding('Invalid pointer event.', fileId)));
      }
      return update(msg.pointer, { type, x, y });
    };
    handle.restart = () => {
      pause();
      return enqueue(session);
    };
    return handle;
  }

  /** @param {{id:string}} handle */
  function close(handle) {
    const session = sessions.get(handle.id);
    if (!session) return;
    session.pause?.();
    session.cleanup?.();
    sessions.delete(handle.id);
    if (!sessions.size && pending?.expected === msg.ready) {
      return terminate(finding('Closed Worker session.', session.file.id));
    }
    worker?.postMessage({ t: msg.close, s: handle.id });
  }

  function dispose() {
    disposed = true;
    terminate(finding('Worker disposed.'));
    for (const session of sessions.values()) close(session);
  }

  function state() {
    const counts = Object.create(null);
    for (const [id, count] of overruns) counts[id] = count;
    return {
      running: Boolean(worker), pending: queued, disposed, failed: Array.from(failed.keys()),
      overruns: counts, sessions: Array.from(sessions.keys())
    };
  }

  // A snapshot of the serial queue. A later animation tick has its own tail.
  return { trace, openModel, openView, close, dispose, state, settled: () => tail };
}

return { createSandboxPolicy, createSandbox };
})();

// engine/src/core/store.js
const __vx_105 = (function () {
/**
 * Actions supply shallow patches. Each flush observes one snapshot, even if
 * a listener dispatches another action during notification.
 * @template {object} T
 * @param {T} state
 */
function createStore(state) {
  const listeners = new Set();
  let queued = false;

  function flush() {
    queued = false;
    const snapshot = state;
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        const value = listener.selector(snapshot);
        const previous = listener.value;
        if (Object.is(value, previous)) continue;
        listener.value = value;
        listener.fn(value, previous);
      } catch (error) {
        globalThis.reportError?.(error);
      }
    }
  }

  /** @param {Partial<T> | ((state: T) => Partial<T>)} patch */
  function set(patch) {
    const changes = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...changes };
    if (queued) return;
    queued = true;
    queueMicrotask(flush);
  }

  /**
   * @template V
   * @param {(state: T) => V} selector
   * @param {(value: V, previous: V) => void} fn
   */
  function subscribe(selector, fn) {
    const listener = { selector, fn, value: selector(state) };
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { get: () => state, set, subscribe };
}

return { createStore };
})();

// engine/src/core/motion.js
const __vx_106 = (function () {
/**
 * @param {{now?: () => number, raf?: (fn: FrameRequestCallback) => number,
 *   caf?: (id: number) => void}} [clock]
 */
function createMotion({
  now = () => performance.now(),
  raf = fn => requestAnimationFrame(fn),
  caf = id => cancelAnimationFrame(id)
} = {}) {
  const jobs = new Set();
  const waiters = new Set();
  let frame = null;
  let instant = false;

  function schedule() {
    if (jobs.size) {
      if (frame === null) frame = raf(tick);
      return;
    }
    if (frame !== null) caf(frame);
    frame = null;
    for (const resolve of waiters) resolve();
    waiters.clear();
  }

  function tick() {
    frame = null;
    const time = now();
    // A callback can cancel another job or enqueue one for the next frame.
    for (const job of [...jobs]) {
      if (!jobs.has(job)) continue;
      const t = instant ? 1 : Math.min(1, (time - job.start) / job.ms);
      if (t === 1) {
        job.update?.(1);
        if (jobs.delete(job)) job.done?.();
      } else if (job.update) {
        job.update(job.ease ? job.ease(t) : t);
      }
    }
    schedule();
  }

  /**
   * @param {{ms: number, ease?: (t: number) => number, update?: (t: number) => void,
   *   done?: () => void, scope?: unknown}} options
   */
  function tween({ ms, ease, update, done, scope }) {
    if (instant || ms <= 0) {
      update?.(1);
      done?.();
      return;
    }
    jobs.add({ ms, ease, update, done, scope, start: now() });
    schedule();
  }

  function cancel(scope) {
    for (const job of jobs) {
      if (job.scope === scope) jobs.delete(job);
    }
    schedule();
  }

  function setInstant(value) {
    instant = value;
    if (instant && frame !== null) {
      caf(frame);
      tick();
    }
  }

  return {
    get pending() { return jobs.size; },
    tween,
    after: (ms, fn, scope) => tween({ ms, done: fn, scope }),
    cancel,
    settled: () => jobs.size ? new Promise(resolve => waiters.add(resolve)) : Promise.resolve(),
    setInstant
  };
}

return { createMotion };
})();

// engine/src/core/prefs.js
const __vx_107 = (function () {
const { langsOf } = __vx_5;
const { getPath } = __vx_41;
const { record } = __vx_29;

const themes = ['auto', 'light', 'dark'];

/** Validate before merging so a bad higher-priority field never masks a valid one.
 * @param {object} doc @param {object} data */
function preferences(doc, data) {
  const result = {};
  if (!record(data)) return result;
  if (langsOf(doc).includes(data.lang)) result.lang = data.lang;
  if (themes.includes(data.theme)) result.theme = data.theme;
  if (['instant', 'full'].includes(data.motion)) result.motion = data.motion;
  for (const key of ['keys', 'predict']) if (typeof data[key] === 'boolean') result[key] = data[key];
  return result;
}

/** @param {object} doc @param {object} stored @param {object} hash @param {boolean} reduced */
function resolvePrefs(doc, stored, hash, reduced = false) {
  return { lang: doc.meta.lang, theme: 'auto', keys: true, predict: false, motion: reduced ? 'instant' : 'full',
    ...preferences(doc, stored), ...preferences(doc, hash) };
}

function read(key) {
  try {
    const value = JSON.parse(globalThis.localStorage.getItem(key));
    if (record(value)) return value;
  } catch { /* File origins may deny storage. */ }
  return {};
}

function save(key, data) {
  try { globalThis.localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* The in-memory state remains usable. */ }
}

/** @param {object} doc */
function createPrefs(doc) {
  const key = 'vx:doc:' + doc.rendered.docId;
  const stored = read('vx:prefs');
  const saved = read(key).checks;
  const checks = Object.create(null);
  for (const [path, indices] of Object.entries(record(saved) ? saved : {})) {
    const block = getPath(doc, path);
    if (block?.t !== 'steps' || !Array.isArray(indices) || !Array.isArray(block.items)) continue;
    checks[path] = indices.filter(i => Number.isInteger(i) && i >= 0 && i < block.items.length);
  }
  return {
    stored,
    persist(field, value) {
      if (!['lang', 'theme', 'keys', 'predict'].includes(field)) return;
      // Retain a global language unused by this document and any read-only motion setting.
      const data = read('vx:prefs');
      const next = preferences(doc, data);
      if (['ar', 'en'].includes(data.lang)) next.lang = data.lang;
      save('vx:prefs', { ...next, [field]: value });
    },
    checks: {
      get all() { return checks; },
      get: path => checks[path] ?? [],
      set(path, indices) {
        checks[path] = indices;
        save(key, { checks });
      }
    }
  };
}

return { themes, preferences, resolvePrefs, createPrefs };
})();

// engine/src/shared/tour.js
const __vx_108 = (function () {
const { MAX_GENERATED_STOPS, MAX_LEVEL, MIN_LEVEL } = __vx_2;
const { startCursor, resolve, landing } = __vx_46;
const { detached, viewInfo } = __vx_47;
const { list, own, record } = __vx_29;
const { renderTemplates } = __vx_6;

function stop(stops, view, title, text, extra = {}) {
  if (!view?.id || !title || !text) return;
  const result = { view: view.id, title, text, ...extra };
  stops.push(result);
  return result;
}

function components(doc, view, success, stops) {
  if (!view) return;
  const ids = new Set(view.nodes.map(v => typeof v === 'string' ? v : v?.id));
  const ordered = new Set();
  for (const step of success?.steps ?? []) {
    for (const id of [step.at, step.from, step.to]) if (ids.has(id)) ordered.add(id);
  }
  for (const id of ids) ordered.add(id);
  for (const id of ordered) {
    const entity = own(doc.entities, id);
    if (entity) stop(stops, view, entity.name, entity.summary ?? entity.does, { focus: [id] });
  }
}

function paths(view, flow, success, main, others) {
  let lastAt;
  for (const beat of success.beats) {
    const first = success.steps[beat[0]];
    const at = beat.length === 1 ? first.at : undefined;
    const prior = at && at === lastAt ? main.pop() : null;
    const item = stop(main, view, first.label, first.text ?? prior?.text,
      { at: { scenario: success.scenarioId, step: first.id }, play: true });
    const predict = beat.map(i => success.steps[i].predict).find(Boolean) ?? prior?.predict;
    if (item && predict) item.predict = predict;
    lastAt = item && at;
  }
  for (const s of list(flow.scenarios)) {
    if (!record(s) || s.id === success.scenarioId) continue;
    const next = resolve(flow, s.id, s.given);
    const { k } = landing(success, next, -1);
    const first = next.steps[next.beats[k]?.[0]];
    if (!first) continue;
    const desc = s.desc && renderTemplates(s.desc, next.inputs).value;
    stop(others, view, s.title, desc || first.text, { at: { scenario: s.id, step: first.id } });
  }
}

function trim(intro, items, main, others, recap) {
  const size = () => intro.length + items.length + main.length + others.length + recap.length;
  while (size() > MAX_GENERATED_STOPS && items.length > 3) items.pop();
  while (size() > MAX_GENERATED_STOPS && others.length > 1) others.pop();
  const room = MAX_GENERATED_STOPS - (size() - main.length);
  const stride = Math.max(1, Math.ceil(main.length / room));
  const path = main.filter((_, i) => (i + 1) % stride === 0 || i === main.length - 1);
  return [...intro, ...items, ...path, ...others, ...recap];
}

/** @param {object} doc @returns {{autostart:boolean,stops:object[]}} */
function generatedTour(doc) {
  doc = detached(doc);
  const views = list(doc?.views).filter(v => record(v) && !v.hidden && v.level < MAX_LEVEL - 1);
  const first = views.reduce((best, v) => !best || v.level < best.level ? v : best, undefined);
  const overview = views.find(v => v.level === MIN_LEVEL);
  const meta = doc?.meta;
  const intro = [], items = [], main = [], others = [], recap = [];
  const summary = stop(intro, first, meta?.title, meta?.summary);
  if (summary && meta.analogy) summary.example = { t: 'callout', tone: 'analogy',
    text: meta.analogy.text, limits: meta.analogy.limits };
  stop(intro, overview, overview?.title, overview?.intro);
  const id = record(doc?.flows) ? Object.keys(doc.flows)[0] : undefined;
  const flow = own(doc?.flows, id);
  const bound = id && views.find(v => viewInfo(doc, v).flows.includes(id));
  let success;
  if (record(flow)) {
    const scenario = list(flow.scenarios).find(s => s?.outcome === 'success');
    const start = startCursor(flow);
    success = resolve(flow, scenario?.id ?? start.scenarioId, scenario ? scenario.given : start.inputs);
    if (bound) paths(bound, flow, success, main, others);
  } else {
    const view = views.find(v => Array.isArray(v.frames));
    for (const [i, frame] of list(view?.frames).entries()) {
      if (['compare', 'swap', 'found'].includes(frame?.event)) {
        stop(main, view, view.title, frame.text, { at: { frame: i } });
      }
    }
    if (main.length > 12) main.splice(11, main.length - 12);
  }
  components(doc, views.find(v => v.level === MIN_LEVEL + 1 && Array.isArray(v.nodes)), success, items);
  stop(recap, first, { ar: 'وش تعلّمنا', en: 'What we covered' }, meta?.summary);
  return { autostart: false, stops: trim(intro, items, main, others, recap) };
}

return { generatedTour };
})();

// engine/src/core/hash.js
const __vx_109 = (function () {
const { parseSel, formatSel } = __vx_3;
const { coerceInput, defaultsOf, overlay } = __vx_14;
const { parseExpr, evalExpr } = __vx_6;
const { viewInfo } = __vx_47;
const { own, record } = __vx_29;
const { generatedTour } = __vx_108;
const { preferences } = __vx_107;
const { activate, cursorAt, firstView, inputCursors, playerFor } = __vx_49;

const maxInputs = 2000;

/** @param {object} doc @param {object} view @param {string|object} ref */
function selectionFor(doc, view, ref) {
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
function checkedValues(list, raw, base) {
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
function decodeHash(hash, doc, state = {}) {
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
function encodeHash(state) {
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
function createHistory(store, apply) {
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

return { selectionFor, checkedValues, decodeHash, encodeHash, createHistory };
})();

// engine/src/shared/index.js
const __vx_110 = (function () {
const { detached, expandedPaths, viewInfo } = __vx_47;
const { list, own, record } = __vx_29;
const { MAX_VIEWS, MAX_FLOWS } = __vx_2;

function entries(value) {
  return record(value) ? Object.entries(value) : [];
}

function sides(view) {
  return [view, view?.before, view?.after].filter(record);
}

/** One entry per entity. Step locations refer to expanded paths, including
 * steps currently hidden by a condition.
 * @param {object} doc @returns {Map<string,{views:string[],steps:object[],failures:object[],files:string[]}>}
 */
function usageIndex(doc) {
  doc = detached(doc);
  const result = new Map();
  const files = new Map();
  for (const [id, entity] of entries(doc?.entities)) {
    result.set(id, { views: [], steps: [], failures: [], files: [] });
    for (const file of list(entity?.files)) {
      if (!files.has(file)) files.set(file, new Set());
      files.get(file).add(id);
    }
  }
  for (const view of list(doc?.views).slice(0, MAX_VIEWS)) {
    if (!record(view)) continue;
    const contained = new Set();
    for (const target of viewInfo(doc, view).elements) if (target.entity) contained.add(target.entity);
    for (const side of sides(view)) {
      for (const item of [...list(side.nodes), ...list(side.participants)]) {
        contained.add(typeof item === 'string' ? item : item?.id);
      }
    }
    for (const id of contained) result.get(id)?.views.push(view.id);
    const diff = own(doc.rendered?.diffs, view.id);
    for (const file of list(diff?.files ?? view.files)) {
      if (typeof file?.path !== 'string') continue;
      const ids = new Set([...(files.get(file.path) ?? []), ...(files.get(file.oldPath) ?? [])]);
      for (const id of ids) result.get(id).files.push(file.path);
    }
  }
  for (const [flowId, flow] of entries(doc?.flows).slice(0, MAX_FLOWS)) {
    const paths = expandedPaths(flow);
    for (const scenario of list(flow?.scenarios)) {
      const scenarioId = scenario?.id;
      const failed = new Set();
      for (const step of paths.get(scenarioId)?.steps ?? []) {
        for (const id of new Set([step.at, step.from, step.to])) {
          const item = result.get(id);
          if (!item) continue;
          item.steps.push({ flowId, scenarioId, stepId: step.id });
          if (step.outcome === 'error' && !failed.has(id)) {
            failed.add(id);
            item.failures.push({ flowId, scenarioId });
          }
        }
      }
    }
  }
  return result;
}

function closure(doc, start, reverse) {
  const edges = new Map();
  function connect(from, to) {
    if (typeof from !== 'string' || typeof to !== 'string') return;
    if (reverse) [from, to] = [to, from];
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from).add(to);
  }
  for (const [id, entry] of entries(own(doc, 'entities'))) {
    for (const dep of list(own(entry, 'dependsOn'))) connect(id, dep);
  }
  for (const view of list(own(doc, 'views'))) {
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      for (const edge of list(own(side, 'edges'))) {
        connect(own(edge, 'from'), own(edge, 'to'));
        if (own(edge, 'bidir')) connect(own(edge, 'to'), own(edge, 'from'));
      }
    }
  }
  const hops = new Map([[start, 0]]);
  for (const [id, count] of hops) {
    for (const next of edges.get(id) ?? []) if (!hops.has(next)) hops.set(next, count + 1);
  }
  hops.delete(start);
  return hops;
}

/** @param {object} doc @param {string} id @returns {Map<string,number>} */
function dependencies(doc, id) {
  return closure(doc, id, false);
}

/** @param {object} doc @param {string} id @returns {Map<string,number>} */
function dependents(doc, id) {
  return closure(doc, id, true);
}

return { usageIndex, dependencies, dependents };
})();

// engine/src/core/actions.js
const __vx_111 = (function () {
const { beatOfStep, expandScenario, pickScenario: pick, select: choose, startCursor } = __vx_46;
const { defaultsOf, overlay } = __vx_14;
const { generatedTour } = __vx_108;
const { dependencies, dependents, usageIndex } = __vx_110;
const { langsOf } = __vx_5;
const { activate, beatItems, boundFlow, cursorAt, firstView, inputCursors, playerFor, recompute, reflow } = __vx_49;
const { checkedValues, selectionFor } = __vx_109;
const { speeds } = __vx_48;
const { resolvePrefs, themes } = __vx_107;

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
function closeSplit(state) {
  if (!state.split) return state;
  const cursors = new Map(state.cursors);
  for (const key of state.paneKeys) cursors.delete(key);
  cursors.delete(state.cursorKey);
  return activate({ ...interrupt(state), split: null, cursors }, current(state));
}

/** @param {object} state @param {string} id */
function go(state, id) {
  const view = state.doc.views.find(v => v.id === id);
  if (!view) return state;
  const next = activate(interrupt(closeSplit(state)), view);
  return { ...next, lastView: view.hidden ? state.lastView : overlay(state.lastView, { [view.level]: id }),
    moved: next.cursorKey === state.cursorKey && state.moved,
    selection: id === state.viewId || state.selection?.type === 'entity' ? state.selection : null,
    details: { ...state.details, open: false }, overlay: null, filter: null, focusCleared: false, focusStep: null, pending: stopPending(state), feedback: null };
}

/** @param {object} state @param {number} n */
function level(state, n) {
  const views = state.doc.views.filter(v => v.level === n && !v.hidden);
  return go(state, (views.find(v => v.id === state.lastView[n]) ?? views[0])?.id);
}

/** @param {object} state @param {string} lang */
function setLang(state, lang) {
  return langsOf(state.doc).includes(lang) ? { ...interrupt(state), lang } : state;
}

/** @param {object} state @param {string} theme */
function setTheme(state, theme) {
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
function pickScenario(state, { key, scenario }) {
  const cursor = cursorAt(state, key);
  if (!cursor?.flow || cursor.mode === 'fixed' || !cursor.flow.scenarios.some(s => s.id === scenario)) return state;
  if (cursor.scenarioId === scenario) return interrupt(state);
  return replaceFlow(state, cursor, { ...pick(cursor.flow, cursor, scenario), drafts: Object.create(null) });
}

/** @param {object} state @param {string} [key] */
function followInputs(state, key) {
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
function input(state, { key, id, raw, draft, immediate }) {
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
function applyInputs(state, key) {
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
function applyPreset(state, { key, n }) {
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
function seek(state, b) {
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
function pause(state) {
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
function next(state) {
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
function prev(state) {
  return playerFor(state) ? position(pause(state), cursorAt(state).pos - 1) : state;
}

/** @param {object} state */
function restart(state) {
  return playerFor(state) ? position({ ...pause(state), pending: stopPending(state), feedback: null }, cursorAt(state).minPos) : state;
}

/** @param {object} state */
function play(state) {
  const player = playerFor(state);
  if (!player || state.pending || player.count - 1 === player.minPos) return state;
  const start = player.pos === player.count - 1 ? restart(state) : state;
  return { ...start, playing: player.key, paused: false };
}

/** @param {object} state @param {string} key */
function advance(state, key) {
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
function setSpeed(state, speed) {
  return speeds.includes(speed) ? { ...state, speed } : state;
}

/** @param {object} state @param {{sel:string|object,origin?:string}} payload */
function select(state, { sel, origin = 'reader' }) {
  if (sel === null) return clearSelection(state);
  const selection = selectionFor(state.doc, current(state), sel);
  if (!selection) return state;
  if (selection.type === 'file' && current(state).type === 'changes') state = setPaneMode(state, 'files');
  return { ...(origin === 'auto' ? state : interrupt(state)), selection, focusCleared: false, reach: null,
    details: { tab: 'item', open: true } };
}

/** @param {object} state */
function clearSelection(state) {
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
function seekStep(state, { flow, scenario, step }) {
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
function compareWith(state, { viewId, scenario }) {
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
function focusOwner(state) {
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
function tourGo(state, n) {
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
function applyHash(state, hash) {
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
function initialState(doc, prefs = {}, hash = {}, options = {}) {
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
const transitions = {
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
function createActions(store, commit) {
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

return { closeSplit, go, level, setLang, setTheme, pickScenario, followInputs, input, applyInputs, applyPreset, seek, pause, next, prev, restart, play, advance, setSpeed, select, clearSelection, seekStep, compareWith, focusOwner, tourGo, applyHash, initialState, transitions, createActions };
})();

// engine/src/version.js
const __vx_112 = (function () {
const VERSION = '0.1.0';

return { VERSION };
})();

// engine/src/core/api.js
const __vx_113 = (function () {
const { VERSION } = __vx_112;
const { cursorAt, playerFor } = __vx_49;
const { focusOwner } = __vx_111;

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function flowState(cursor) {
  if (!cursor?.resolution) return null;
  const { key, flowId, scenarioId, mode, resolution, pos, fork, inputs } = cursor;
  const { watch, badges, visited } = pos < 0 ? resolution.initial : resolution.states[pos];
  return {
    key, id: flowId, scenario: scenarioId, pick: mode, rule: resolution.pick?.rule ?? null,
    position: pos, count: resolution.beats.length, fork: fork?.pos ?? null,
    steps: resolution.steps.map(({ id, outcome }) => ({ id, outcome: outcome ?? 'ok' })),
    inputs, watch, badges, visited
  };
}

/** Detached, JSON-safe projection. No timer, caches, drafts or DOM references.
 * @param {object} state @param {object} [checks] */
function snapshot(state, checks = {}) {
  const player = playerFor(state);
  const cursor = cursorAt(state);
  return plain({
    view: state.viewId, lang: state.lang, theme: state.theme, selection: state.selection, checks,
    tab: !player && state.details.tab === 'step' ? 'doc' : state.details.tab,
    playing: Boolean(state.playing), speed: state.speed,
    position: player?.pos ?? null, count: player?.count ?? null, flow: flowState(cursor),
    panes: cursor?.kind === 'compare' ? state.paneKeys.map(key => flowState(cursorAt(state, key))) : undefined,
    tour: state.tour && { stop: state.tour.stop, count: state.stops.length },
    predict: { on: state.predict, pending: Boolean(state.pending) }, focus: focusOwner(state)
  });
}

function frame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}

/** @param {object} store @param {object} runtime */
function publicApi(store, { actions, stage, motion, sandbox, errors, describe, prefs }) {
  const continuous = () => stage.invoke('continuous');
  const state = () => {
    const current = snapshot(store.get(), prefs?.checks.all);
    if (continuous()?.running) current.playing = true;
    return current;
  };
  const call = fn => (...args) => {
    fn(...args);
    return state();
  };
  async function settled() {
    do {
      await motion.settled();
      await frame();
      await frame();
      // A playing model can post a tick on every frame. Wait for the
      // current round-trip here, between frames, while the queue can drain.
      if (continuous()?.running) await sandbox.settled();
    } while (sandbox.state().pending || motion.pending);
  }
  async function selfCheckAll() {
    const before = store.get();
    const results = Object.create(null);
    try {
      for (const view of before.doc.views) {
        actions.visit(view.id);
        await settled();
        results[view.id] = stage.selfCheck();
      }
    } finally {
      actions.restore(before);
      await settled();
    }
    return plain(results);
  }
  return {
    version: VERSION, ready: settled(), state, settled, errors,
    player() {
      const player = continuous();
      if (!player) return null;
      return {
        kind: player.kind,
        get running() { return player.running; },
        pause: player.pause,
        reset: player.reset,
        async step() {
          const result = await player.step();
          if (result) return plain({ time: result.time, readouts: result.readouts });
        }
      };
    },
    go: call(actions.go), level: call(actions.level), select: call(sel => actions.select({ sel, origin: 'reader' })),
    seek: call(actions.seek), next: call(actions.next), prev: call(actions.prev),
    play: call(() => (continuous()?.play ?? actions.play)()),
    pause: call(() => (continuous()?.pause ?? actions.pause)()), restart: call(actions.restart),
    scenario: call(scenario => actions.pickScenario({ scenario })),
    input: call((id, raw) => actions.input({ id, raw, immediate: true })),
    lang: call(actions.setLang), theme: call(actions.setTheme),
    tour: call(on => on ? actions.tourStart() : actions.tourExit()),
    views: () => plain(store.get().doc.views.map(({ id, title }) => ({ id, title }))),
    flows: () => plain(Object.entries(store.get().doc.flows ?? {}).map(([id, flow]) => ({ id, title: flow.title }))),
    configure: options => { actions.configure(options?.motion); },
    describe: () => plain(describe()),
    selfCheck: () => plain(stage.selfCheck()), selfCheckAll
  };
}

return { snapshot, publicApi };
})();

// engine/src/core/i18n.js
const __vx_114 = (function () {
const { pickText } = __vx_5;

/**
 * @param {{strings: {ar: Record<string,string>, en: Record<string,string>},
 *   getLang: () => 'ar'|'en'}} options
 * @returns {{t: (key:string, params?:object) => string,
 *   tx: (text:unknown) => {s:string, lang:string, dir:string},
 *   fmt: (number:number, opts?:Intl.NumberFormatOptions) => string}}
 */
function createI18n({ strings, getLang }) {
  const lang = () => getLang() === 'en' ? 'en' : 'ar';
  const defaults = new Map();
  function t(key, params) {
    const table = strings[lang()];
    if (!Object.hasOwn(table, key)) return key;
    if (!params) return table[key];
    return table[key].replace(/\{(\w+)\}/g, (slot, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : slot);
  }
  function tx(text) {
    const { s, lang: language, dir } = pickText(text, lang());
    return { s, lang: language, dir };
  }
  function fmt(number, opts) {
    const language = lang();
    if (opts) return new Intl.NumberFormat(language, { ...opts, numberingSystem: 'latn' }).format(number);
    if (!defaults.has(language)) {
      defaults.set(language, new Intl.NumberFormat(language, { numberingSystem: 'latn' }));
    }
    return defaults.get(language).format(number);
  }
  return { t, tx, fmt };
}

return { createI18n };
})();

// engine/src/ui/landing.js
const __vx_115 = (function () {
const { h, icon } = __vx_0;
const { renderLabel, renderRich, sentence } = __vx_7;
const { boundFlow, playerFor, activate } = __vx_49;
const { startCursor } = __vx_46;
const { button } = __vx_44;

/** @param {object} state */
function playTarget(state) {
  const { doc } = state;
  const views = doc.views.filter(v => !v.hidden);
  for (const view of views) {
    const id = boundFlow(doc, view);
    const flow = id && doc.flows?.[id];
    if (!flow) continue;
    const scenario = view.scenario ?? flow.scenarios.find(s => s.outcome === 'success')?.id ?? startCursor(flow).scenarioId;
    return { view: view.id, scenario, title: flow.scenarios.find(s => s.id === scenario).title };
  }
  const view = views.find(v => playerFor(activate({ ...state, split: null }, v)));
  return view && { view: view.id, title: view.title };
}

/** @param {object} state @param {object} ui */
function landing(state, { ctx }) {
  const { meta } = state.doc;
  const card = h('section', { class: 'vx-intro', dataset: { vxLanding: '' } },
    h('div', { class: 'vx-heading' }, meta.title && h('h1', null, renderLabel(meta.title, ctx))),
    meta.subtitle && renderRich(meta.subtitle, ctx),
    meta.summary && renderRich(meta.summary, ctx));
  const facts = h('dl', { class: 'vx-facts' });
  for (const [key, glyph] of [['what', 'model'], ['does', 'arrow'], ['why', 'found'], ['solves', 'tip'], ['fits', 'network']]) {
    if (meta.frame?.[key]) facts.append(h('div', null,
      h('dt', null, icon(glyph), ctx.t('frame.' + key)), h('dd', null, renderRich(meta.frame[key], ctx))));
    if (facts.childElementCount === 3) break;
  }
  if (facts.childElementCount) card.append(facts);
  const analogy = meta.analogy;
  if (analogy) card.append(h('details', null,
    h('summary', null, icon('down'), ctx.t('story.analogy')),
    analogy.title && renderLabel(analogy.title, ctx), renderRich(analogy.text, ctx),
    analogy.limits && h('div', null, h('strong', null, ctx.t('analogy.limits')), renderRich(analogy.limits, ctx))));
  return card;
}

// Keep the launch shortcuts available from any chapter.
function startActions(state, { ctx, stage, actions, close, showChapter }) {
  const items = [];
  const target = playTarget(state);
  if (target) {
    const params = { title: ctx.tx(target.title).s };
    items.push(button('start-play', ctx.t('start.play', params), () => {
      close();
      actions.startPlayback(target);
    }, {}, icon('play'), sentence('start.play', params, ctx)));
  }
  items.push(button('start-pick', ctx.t('start.pick'), () => {
    close();
    showChapter();
    const nodes = stage.el.querySelectorAll('button:enabled, a[href], input:enabled, [tabindex="0"]');
    const first = [...nodes].find(el => el.tabIndex >= 0 && !el.closest('[inert]') &&
      el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    (first ?? stage.el.firstElementChild).focus({ preventScroll: true });
  }, {}, icon('entity'), ctx.t('start.pick')),
  button('overview', ctx.t('tab.doc'), () => {
    close();
    actions.openDetails('doc');
  }, {}, icon('book'), ctx.t('tab.doc')));
  return items;
}

return { playTarget, landing, startActions };
})();

// engine/src/ui/tab-step.js
const __vx_116 = (function () {
const { h } = __vx_0;
const { dataText, renderLabel, sentence } = __vx_7;
const { beatItems } = __vx_49;
const { effectiveStatus } = __vx_34;
const { expandScenario } = __vx_46;
const { overlay } = __vx_14;
const { renderBlocks } = __vx_43;
const { itemBadge } = __vx_39;
const { renderJson } = __vx_42;
const { renderCode } = __vx_9;
const { button } = __vx_44;

function valueText(value) {
  return value === undefined ? '—' : JSON.stringify(value);
}

// Substitute variable tokens only, leaving strings, properties and calls intact.
function substitute(expr, scope) {
  return expr.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[a-zA-Z_]\w*/g, (word, offset) => {
    if (!Object.hasOwn(scope, word) || /\.\s*$/.test(expr.slice(0, offset)) ||
        /^\s*\(/.test(expr.slice(offset + word.length))) return word;
    return valueText(scope[word]);
  });
}

/** @param {object} cursor @param {object} ctx @param {string} [at] */
function watchRows(cursor, ctx, at) {
  if (!cursor?.resolution) return [];
  const { resolution, pos, flow } = cursor;
  const now = resolution.states[pos] ?? resolution.initial;
  const before = resolution.states[pos - 1] ?? resolution.initial;
  return (flow.watch ?? []).filter(v => !at || v.at === at).map(({ id, label, type, unit }) => {
    const changed = now.changed.includes(id);
    return h('div', { class: 'vx-watch', dataset: { vxChanged: changed } },
      renderLabel(label ?? id, ctx), type && h('span', { class: 'vx-chip', dir: 'ltr' }, type),
      changed && h('s', { dir: 'ltr' }, dataText(valueText(before.watch[id]), ctx)),
      h('bdi', { dir: 'ltr' }, dataText(valueText(now.watch[id]), ctx), unit && ' ', unit));
  });
}

function payload(step, cursor, { ctx, actions }) {
  const { resolution } = cursor;
  const columns = h('div', { class: 'vx-snapshots' });
  for (const slot of ['data', 'in', 'out']) {
    if (!Object.hasOwn(step, slot)) continue;
    const base = step.base[slot];
    const i = base ? resolution.steps.findIndex(s => s.id === base.stepId) : -1;
    const prior = resolution.steps[i];
    const cell = h('div');
    if (prior) {
      const pos = resolution.beatOf[i];
      const params = { n: pos + 1, label: ctx.tx(prior.label).s };
      cell.append(button('base', ctx.t('data.base', params), () => {
        actions.seek(pos);
        actions.setStep(prior.id);
      }, { class: 'vx-link' }, sentence('data.base', params, ctx)));
    }
    cell.append(renderJson({ value: step[slot], format: step.format, marks: step.marks,
      title: slot === 'data' ? undefined : ctx.t(slot === 'in' ? 'data.input' : 'data.output'),
      before: prior && prior[base.slot] }, ctx));
    columns.append(cell);
  }
  return columns.childElementCount ? columns : null;
}

function calculations(step, raw, cursor, before, after, ctx) {
  const groups = [];
  function add(item, scope) {
    const { label, expr, show, value, unit } = item;
    groups.push(h('div', { class: 'vx-calculation', dir: 'ltr' },
      label && renderLabel(label, ctx), h('code', { dir: 'ltr' }, expr ?? show),
      expr && h('code', { dir: 'ltr' }, substitute(expr, scope)),
      h('output', { dir: 'ltr' }, dataText(valueText(value), ctx), unit && ' ', unit)));
  }
  for (const calc of step.calc ?? []) add(calc, after);
  for (const [id, value] of Object.entries(raw.set ?? {})) {
    if (typeof value !== 'string' || !/^\{\{(?!.*\}\}.*\{\{).+\}\}$/s.test(value)) continue;
    const variable = cursor.flow.watch?.find(v => v.id === id);
    add({ label: variable?.label ?? id, expr: value.slice(2, -2).trim(), value: step.set[id], unit: variable?.unit }, before);
  }
  return groups;
}

// Steps in a parallel beat still write in order. A set expression sees the
// previous scope, whereas a calc sees the result of this step's writes.
function stepScopes(cursor, items, step) {
  const { resolution, pos } = cursor;
  const scope = overlay(cursor.inputs, (resolution.states[pos - 1] ?? resolution.initial).watch);
  const watch = resolution.states[pos].watch;
  for (const item of items) {
    const before = overlay(scope);
    for (const id of Object.keys(item.set ?? {})) if (Object.hasOwn(watch, id)) scope[id] = watch[id];
    for (const id of item.unset ?? []) delete scope[id];
    if (item === step) return { before, after: scope };
  }
}

function blocksPath(cursor, step) {
  for (const [n, s] of cursor.flow.scenarios.entries()) {
    const i = s.steps.findIndex(item => item.id === step.id);
    if (i >= 0) return 'flows[' + JSON.stringify(cursor.flowId) + '].scenarios[' + n + '].steps[' + i + '].blocks';
  }
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {Function} panels */
function tabStep(el, state, ui, panels) {
  const { ctx, cursor, actions } = ui;
  if (state.paneKeys.length) {
    el.append(h('div', { class: 'vx-choices' }, ...state.paneKeys.map((key, i) => {
      const pane = state.cursors.get(key);
      const scenario = pane.flow?.scenarios.find(s => s.id === pane.scenarioId);
      const def = ui.view.panes?.[Number(key.split('#')[1])];
      const title = def?.title ?? scenario?.title ?? pane.view.title;
      return button('pane', ctx.tx(title).s, () => actions.setFocusPane(i),
        { 'aria-pressed': key === cursor.key, dataset: { vxAction: 'pane', vxHue: def?.hue ?? (i ? 'purple' : 'blue') } },
        renderLabel(title, ctx));
    })));
  }
  if (!cursor?.flow) return panels();
  const items = beatItems(cursor);
  const step = items.find(s => s.id === state.focusStep) ?? items[0];
  const builtins = [];
  function add(id, order, content) {
    builtins.push({ id, order, render: section => section.append(...content) });
  }
  if (step) {
    const raw = expandScenario(cursor.flow, cursor.scenarioId).steps.find(s => s.id === step.id);
    const { before, after } = stepScopes(cursor, items, step);
    const status = effectiveStatus(step, ctx.doc, ctx.basis);
    const badge = itemBadge(status, ctx, step.refs);
    if (badge) add('evidence', 15, [badge]);
    if (items.length > 1) add('switcher', 10, [h('div', { class: 'vx-choices' }, ...items.map(item =>
      button('focus-step', ctx.tx(item.label).s, () => actions.setStep(item.id),
        { 'aria-pressed': step === item }, dataText(ctx.tx(item.label).s, ctx))))]);
    if (step.when) add('condition', 20, [h('code', { dir: 'ltr' }, step.when), ' · ',
      h('code', { dir: 'ltr' }, substitute(step.when, cursor.inputs))]);
    const data = payload(step, cursor, ui);
    if (data) add('data', 30, [data]);
    add('calc', 40, calculations(step, raw, cursor, before, after, ctx));
    add('code', 60, (step.refs ?? []).map(ref => renderCode({ ref }, ctx, { compact: true })));
    if (step.blocks) add('blocks', 70, [renderBlocks(step.blocks,
      { ...ctx, evidence: status ?? ctx.evidence }, blocksPath(cursor, step))]);
  }
  add('watch', 50, watchRows(cursor, ctx));
  panels(builtins);
}

return { watchRows, stepScopes, tabStep };
})();

// engine/src/ui/tour.js
const __vx_117 = (function () {
const { h, icon } = __vx_0;
const { renderLabel, renderRich, sentence } = __vx_7;
const { beatItems } = __vx_49;
const { expandScenario } = __vx_46;
const { renderBlock } = __vx_43;
const { button } = __vx_44;
const { stepScopes } = __vx_116;

function chapters(state) {
  let previous;
  return state.stops.map((stop, i) => {
    if (!state.doc.tour) {
      if (stop.at) return stop.play || stop.at.frame != null ? 4 : 5;
      if (stop.focus) return 3;
      if (state.doc.meta.summary && i === state.stops.length - 1) return 6;
      return !i && state.doc.meta.summary ? 1 : 2;
    }
    const start = stop.view !== previous;
    previous = stop.view;
    return start ? i : null;
  });
}

function progress(state, n) {
  const count = state.stops.length;
  const bar = h('div', { class: 'vx-tour-progress', dir: 'ltr', role: 'progressbar', 'aria-valuemin': 1,
    'aria-valuemax': count, 'aria-valuenow': n }, h('bdi', { dir: 'ltr' }, n, ' / ', count));
  let segment, chapter;
  for (const [i, id] of chapters(state).entries()) {
    if (id != null && chapter !== id) {
      chapter = id;
      segment = h('span');
      bar.append(segment);
    }
    segment.append(h('i', { dataset: { vxDone: i < n } }));
    segment.style.flexGrow = String(segment.childElementCount);
  }
  return bar;
}

function quiz(question, choice, respond, ctx, scope, decision = false) {
  const answered = choice !== undefined;
  const el = h('div', { class: 'vx-prediction', dataset: { vxPrediction: answered ? 'answered' : 'pending' } },
    decision ? renderLabel(question.q, ctx, scope) : renderRich(question.q, ctx, scope));
  const options = h('div', { class: 'vx-choices' });
  for (const [i, option] of question.options.entries()) {
    const correct = i === question.answer;
    const chosen = i === choice;
    const mark = answered && (chosen || correct);
    const label = decision ? renderLabel(option, ctx, scope) : renderRich(option, ctx, scope);
    const content = h('span', null, label);
    const row = h('div', { class: 'vx-option', dataset: { vxChosen: chosen } });
    if (answered) {
      row.append(content);
      if (mark) row.append(h('strong', { dataset: { vxStatus: correct ? 'ok' : 'error' } },
        icon(correct ? 'check' : 'cross'), ctx.t(correct ? 'quiz.right' : 'quiz.wrong')));
    } else {
      const control = button('answer', content.textContent, () => respond(i),
        { dataset: { vxAction: 'answer', vxOption: i } }, icon('question'));
      // Rich options can themselves contain links. Keep those outside buttons.
      if (content.querySelector('button,a')) row.append(control, content);
      else { control.append(content); row.append(control); }
    }
    options.append(row);
  }
  el.append(options);
  if (answered && question.why) el.append(renderRich(question.why, ctx, scope));
  return el;
}

// Keep the controls outside the scrolling text, examples and quiz options.
function withActions(card, controls) {
  const body = h('div', { class: 'vx-action-body' }, ...card.childNodes);
  card.append(body, controls);
  return card;
}

/** Resolve the correct decision branch before interpolating either language.
 * @param {object} state @param {object} cursor @param {object} ui */
function predictionCard(state, cursor, { ctx, actions }) {
  const { step, option } = state.pending || state.feedback;
  const pos = cursor.pos + Number(Boolean(state.pending));
  const items = beatItems(cursor, pos);
  const focused = items.find(s => s.id === step);
  const raw = expandScenario(cursor.flow, cursor.scenarioId).steps.find(s => s.id === step);
  const { after } = stepScopes({ ...cursor, pos }, items, focused);
  let question = raw.predict;
  if (!question) {
    const { q, a, options } = raw.decision;
    const labels = options.map(o => o.label ?? o);
    const answer = labels.findIndex(label => typeof label === 'string' ? label === a :
      typeof a === 'object' && label.ar === a.ar && label.en === a.en);
    question = { q, options: labels, answer };
  }
  const card = quiz(question, option, actions.answerPrediction, ctx, after, !raw.predict);
  if (state.pending) return withActions(card, button('reveal', ctx.t('tour.reveal'), () => actions.answerPrediction(null)));
  return card;
}

function recap(doc, { ctx, actions }) {
  const el = h('div');
  for (const [i, objective] of (doc.meta.objectives ?? []).entries()) {
    el.append(h('label', { class: 'vx-check' }, h('input', { type: 'checkbox',
      dataset: { vxAction: 'objective', vxObjective: i } }),
    sentence('tour.can', { objective: ctx.tx(objective).s }, ctx)));
  }
  const deeper = doc.views.filter(v => !v.hidden && v.level >= 4);
  if (deeper.length) el.append(h('h3', null, ctx.t('tour.deeper')), h('div', { class: 'vx-choices' },
    ...deeper.map(view => button('deeper', ctx.tx(view.title).s, () => actions.go(view.id),
      { class: 'vx-link' }, renderLabel(view.title, ctx)))));
  return el;
}

/** @param {object} state @param {object} ui */
function tourCard(state, ui) {
  const { ctx, actions } = ui;
  const { stop: n, answers, playInto } = state.tour;
  const stop = state.stops[n - 1];
  const el = h('section', { class: 'vx-caption vx-tour', dataset: { vxTour: n, vxCaption: '' } },
    progress(state, n), h('h2', null, renderLabel(stop.title, ctx)),
    stop.example && renderBlock(stop.example, ctx, 'tour.stops[' + (n - 1) + '].example'),
    renderRich(stop.text, ctx));
  if (stop.predict && (state.pending || (!playInto && Object.hasOwn(answers, n)))) {
    el.append(quiz(stop.predict, answers[n], option => actions.tourAnswer({ n, option }), ctx));
  }
  if (!state.doc.tour && state.doc.meta.summary && n === state.stops.length) el.append(recap(state.doc, ui));
  return withActions(el, h('div', { class: 'vx-choices' },
    button('tour-prev', ctx.t('tour.prev'), () => actions.tourGo(n - 1), { disabled: n === 1 }),
    button('tour-next', ctx.t(state.pending ? 'tour.reveal' : 'tour.next'), actions.tourNext),
    button('tour-exit', ctx.t('tour.exit'), actions.tourExit)));
}

/** @param {object} ui */
function resumeTour({ ctx, actions, get }) {
  const { stop: n } = get().lastTour;
  return h('div', { class: 'vx-choices' },
    button('resume', ctx.t('tour.resume', { n }), () => actions.tourStart(true), {}, sentence('tour.resume', { n }, ctx)),
    button('from-start', ctx.t('tour.start'), () => actions.tourStart()));
}

return { predictionCard, tourCard, resumeTour };
})();

// engine/src/ui/story.js
const __vx_118 = (function () {
const { h, icon, on } = __vx_0;
const { renderLabel } = __vx_7;
const { beatItems, cursorAt, inputCursors } = __vx_49;
const { button } = __vx_44;
const { caption, narration, note, stepTitles } = __vx_50;
const { predictionCard, tourCard } = __vx_117;

function stepCard(ui, sources, pos, count) {
  const { ctx, actions } = ui;
  const kind = sources.length === 1 && sources[0].cursor.kind;
  const unit = kind === 'timeline' ? 'moment' : kind === 'data' ? 'stage' : 'step';
  const counter = ctx.t('counter.' + unit, { i: pos + 1, n: count });
  const names = h('span', { class: 'vx-step-name' });
  const titles = new Set();
  const dot = h('span', { class: 'vx-dot', dir: 'ltr' });
  let failure = false;
  for (const { cursor, source } of sources) {
    const items = beatItems(cursor, pos);
    if (!items.length) continue;
    if (items.some(item => item.outcome === 'error' ||
        (item.id && item.id === source.scenario?.failure?.step))) failure = true;
    for (const title of stepTitles({ ...cursor, pos }, source, ctx)) {
      const text = title.querySelector('bdi[lang]:not([aria-hidden])')?.textContent ?? title.textContent;
      if (titles.has(text)) continue;
      if (titles.size) names.append(' + ');
      titles.add(text);
      names.append(title);
    }
  }
  const name = [counter, ...titles].join(' · ');
  const seek = () => actions.seek(pos);
  const head = button('read', name, seek, {
    class: 'vx-step-head', dataset: { vxAction: 'read', vxBeat: pos }
  }, dot, names);
  const card = h('article', { class: 'vx-step-card', dataset: { vxCard: pos },
    onclick(event) {
      if (event.target.closest('button, a, input, select, summary') || document.getSelection()?.toString()) return;
      seek();
    }
  }, h('h2', null, head));

  function set(active) {
    const failed = failure && pos <= active;
    const done = pos < active;
    card.classList.toggle('vx-past', done);
    card.classList.toggle('vx-adjacent', Math.abs(pos - active) === 1 || active === -1 && pos === 1);
    card.dataset.vxFailure = String(failed);
    head.setAttribute('aria-expanded', String(active === pos));
    head.setAttribute('aria-label', name + (failed ? ' · ' + ctx.t('failure.point') : done ? ' · ' + ctx.t('story.complete') : ''));
    dot.replaceChildren(failed ? icon('cross') : done ? icon('check') : String(pos + 1));
    if (active !== pos) {
      card.removeAttribute('aria-current');
      card.querySelector('.vx-step-body')?.remove();
      return;
    }
    card.setAttribute('aria-current', 'step');
    const body = h('div', { class: 'vx-step-body' });
    for (const { cursor, source } of sources) {
      if (!beatItems(cursor, pos).length) continue;
      if (sources.length > 1) body.append(h('strong', null, renderLabel(source.scenario?.title ?? cursor.view.title, ctx)));
      body.append(caption(ui.get(), { ...cursor, pos }, ui, source, true));
    }
    card.append(body);
  }
  return { card, set };
}

// The document is the track. Opening a card changes only the list's internal
// scroll offset. A flow's initial position (-1) has its own stop.
const stride = 144;
function createStory(root, run, list, ui) {
  const { ctx, actions, get, header, intro, evidence } = ui;
  let rows = [], active, player, question, guided, invitation;
  let ownScroll, savedScroll, tabbing, resizeFrame;
  let width, height, introHeight = 0;
  const hint = h('div', { class: 'vx-caption-note' });
  const viewportChanged = () => width !== innerWidth || height !== innerHeight;
  const target = () => introHeight + (player ? (player.pos - player.minPos) * stride : 0);
  function placeEvidence() {
    // Keep a single label in sight after the heading scrolls under the bar.
    const heading = intro.querySelector('.vx-heading');
    const pinned = ui.phone || scrollY > heading.offsetHeight + 16;
    const slot = pinned ? header.querySelector('.vx-title') : heading;
    if (slot === evidence.parentElement) return;
    if (evidence.parentElement === heading && pinned && !ui.phone) {
      heading.style.minHeight = heading.offsetHeight + 'px';
    } else heading.style.minHeight = '';
    slot.append(evidence);
  }
  function visibleIntro() {
    placeEvidence();
    const visible = Math.max(0, introHeight - Math.max(0, scrollY));
    root.style.setProperty('--intro-visible', visible + 'px');
  }
  function measure() {
    width = innerWidth;
    height = innerHeight;
    root.style.setProperty('--screen', height + 'px');
    root.style.setProperty('--stage-height', Math.round(height * .4) + 'px');
    placeEvidence();
    introHeight = intro.offsetHeight;
    run.style.height = player ? height - header.offsetHeight + (player.count - 1 - player.minPos) * stride + 'px' : '';
    visibleIntro();
  }
  function fit(reset = false) {
    const row = guided || (get().pending && question) || rows[active]?.card || invitation;
    if (!row?.offsetHeight || !list.clientHeight || !list.clientWidth) return;
    if (ui.phone && height > 520) {
      // Keep short beats spacious. Borrow height from the figure for a
      // longer card, leaving the rail scrollable beyond that limit.
      const figure = run.querySelector('.vx-figure');
      const body = row.querySelector(':scope > .vx-action-body');
      const available = figure.offsetHeight + list.clientHeight - 8;
      const room = available - row.offsetHeight - (body ? body.scrollHeight - body.clientHeight : 0);
      // On short screens reserve the footer and at least one line of text.
      const minimum = body ? Math.min(height * .34, available - (row.offsetHeight - body.clientHeight) - 36) : height * .34;
      const desired = Math.round(Math.max(0, minimum, Math.min(height * .4, room)));
      if (figure.offsetHeight !== desired) root.style.setProperty('--stage-height', desired + 'px');
    }
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    const spare = list.clientHeight - row.offsetHeight;
    list.style.overflowY = ui.phone || spare < 0 || guided || question ? 'auto' : 'hidden';
    if (reset || !ui.phone) list.scrollTop = Math.max(0, top - Math.max(4, spare / 2));
  }
  function reachedEnd() {
    if (!player && !get().tour && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) ui.complete();
  }
  function scrollToOffset(top) {
    window.scrollTo({ top, behavior: 'instant' });
    ownScroll = scrollY;
    visibleIntro();
    fit(true);
  }
  function show() {
    scrollToOffset(target());
    reachedEnd();
  }

  function resize() {
    if (resizeFrame != null) return;
    resizeFrame = requestAnimationFrame(() => {
      const y = scrollY;
      const inIntro = player && player.pos === player.minPos && y < introHeight;
      measure();
      if (player) scrollToOffset(inIntro ? Math.min(y, introHeight) : target());
      resizeFrame = null;
    });
  }
  function read() {
    // Some engines clamp scrollY on the old track before firing resize.
    if (viewportChanged() || intro.offsetHeight !== introHeight) resize();
    if (resizeFrame != null) return;
    visibleIntro();
    const expected = ownScroll;
    ownScroll = undefined;
    if (scrollY === expected || tabbing || savedScroll != null) return;
    const state = get();
    if (state.overlay) return;
    reachedEnd();
    if (player && !state.tour && !state.pending) {
      const index = player.minPos + Math.round((scrollY - introHeight) / stride);
      const pos = Math.max(player.minPos, Math.min(player.count - 1, index));
      if (pos !== player.pos) return actions.read(pos);
    }
    if (state.playing) actions.interrupt();
  }
  on(document, 'keydown', event => {
    if (event.code !== 'Tab') return;
    tabbing = true;
    requestAnimationFrame(() => { tabbing = false; });
  }, true);
  on(window, 'scroll', read, { passive: true });
  on(window, 'resize', () => { if (viewportChanged()) resize(); });
  new ResizeObserver(() => { if (intro.offsetHeight !== introHeight) resize(); }).observe(intro);
  let fitFrame;
  const listObserver = new ResizeObserver(() => {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => fit(true));
  });
  listObserver.observe(list);

  function render(state) {
    rows = [];
    active = undefined;
    guided = question = invitation = null;
    list.replaceChildren();
    if (!player || state.tour) return;
    const sources = inputCursors(state).map(cursor => ({ cursor, source: narration(state, cursor) }));
    const count = state.pending ? player.pos + 1 : player.count;
    if (player.minPos < 0 && sources[0]?.source.scenario) {
      invitation = caption(state, { ...sources[0].cursor, pos: -1 }, ui, sources[0].source);
      invitation.classList.add('vx-invite');
      list.append(invitation);
    }
    for (let pos = 0; pos < count; pos++) {
      const row = stepCard(ui, sources, pos, player.count);
      row.set(player.pos);
      rows.push(row);
      list.append(row.card);
    }
  }

  function update(state, old, name, nextPlayer, rebuild) {
    const cursor = cursorAt(state);
    const wasIntro = scrollY < introHeight;
    player = nextPlayer;
    const pos = player?.pos ?? -1;
    if (rebuild) render(state);
    const moved = active !== pos;
    if (state.tour) {
      if (!guided || state.tour !== old?.tour || old.pending !== state.pending) {
        guided = tourCard(state, ui);
        list.replaceChildren(guided);
        list.scrollTop = 0;
      }
    } else if (player) {
      if (moved && !rebuild) {
        for (let i = Math.max(0, Math.min(active, pos) - 1); i <= Math.min(rows.length - 1, Math.max(active, pos) + 1); i++) {
          rows[i].set(pos);
        }
      }
      if (invitation) invitation.hidden = pos >= 0 || !!state.pending;
      const message = cursor && !state.paneKeys.length && note(state, cursor, beatItems(cursor), ctx);
      hint.textContent = message || '';
      if (message) (rows[pos]?.card ?? invitation ?? list).prepend(hint);
      else hint.remove();
      if (rebuild || old.feedback !== state.feedback) {
        question?.remove();
        question = null;
        if (state.pending || state.feedback) {
          question = predictionCard(state, cursor, ui);
          if (state.pending) list.append(question);
          else rows[pos]?.card.querySelector('.vx-step-body')?.prepend(question);
        }
      }
      if (pos === player.count - 1 && name !== 'visit') ui.complete();
    }
    if (moved || rebuild) ui.motion.cancel(list);
    const body = moved && !rebuild && rows[pos]?.card.querySelector('.vx-step-body');
    if (body) {
      const update = t => {
        body.style.opacity = t === 1 ? '' : String(.5 + .5 * t);
        body.style.transform = t === 1 ? '' : 'translateY(' + (1 - t) * 6 + 'px)';
      };
      update(0);
      ui.motion.tween({ scope: list, ms: 360, update });
    }
    active = pos;
    if (rebuild || viewportChanged()) measure();
    else placeEvidence();
    if (name === 'restore' && savedScroll != null) {
      scrollToOffset(savedScroll);
      savedScroll = undefined;
      return;
    }
    const bootLink = name === 'boot' && (state.tour || state.selection || /(?:#|&)(?:v|i|sc)=/.test(location.hash));
    const navigation = (name === 'showEntity' && old.viewId !== state.viewId) ||
      ['go', 'level', 'applyHash', 'compareWith', 'closeSplit', 'tourGo', 'tourStart',
        'tourNext', 'tourExit', 'startPlayback', 'seekStep'].includes(name);
    const follow = ['seek', 'prev', 'next', 'play', 'advance', 'restart', 'answerPrediction'].includes(name);
    if (bootLink || navigation || follow || (name === 'traceReady' && cursorAt(old)?.requested != null) ||
        (name === 'pickScenario' && cursor?.scenarioId !== cursorAt(old)?.scenarioId) ||
        (rebuild && player && old && !wasIntro && name !== 'visit')) show();
    else {
      if (rebuild) ownScroll = scrollY;
      if (moved || rebuild || old?.paused !== state.paused) fit(true);
    }
  }
  return { update, show, saveScroll() { savedScroll ??= scrollY; } };
}

return { createStory };
})();

// engine/src/ui/stage.js
const __vx_119 = (function () {
const { h } = __vx_0;
const { hasSize } = __vx_45;
const { colors } = __vx_83;
const { renderRich } = __vx_7;
const { cursorAt, cursorBasis, cursorHandle, playerFor } = __vx_49;
const { evidenceLabel } = __vx_34;
const { basisBadge } = __vx_39;
const { focusOwner } = __vx_111;
const { viewError } = __vx_12;

function checkDom(el, view, panSurface) {
  const findings = new Map();
  const issue = type => findings.set(type, { type, view, ids: [], note: type });
  const bounds = el.getBoundingClientRect();
  if (!bounds.width || !bounds.height || !el.childElementCount && !el.textContent.trim()) issue('empty');
  const scrolling = el.closest('.vx-scroll-stage');
  for (const node of el.querySelectorAll('*')) {
    if (!node.getClientRects().length || node.closest('[aria-hidden="true"]')) continue;
    const text = [...node.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data).join('').trim();
    if (!text) continue;
    const style = getComputedStyle(node);
    // MathML shrinks scripts and fraction parts. The base, surrounding
    // prose and TeX fallback still have to meet the normal minimum.
    const script = node.namespaceURI === 'http://www.w3.org/1998/Math/MathML' &&
      node.closest('mfrac, :is(msub, msup, msubsup, munder, mover, munderover, mroot) > :not(:first-child)');
    if (!script && parseFloat(style.fontSize) < (/\p{Script=Arabic}/u.test(text) ? 13 : 11)) issue('tiny');
    if (node.matches('pre, code, math, [dir=ltr]') && style.direction !== 'ltr' ||
        node.dir === 'rtl' && style.direction !== 'rtl') issue('direction');
    if (style.textOverflow !== 'ellipsis' && style.webkitLineClamp === 'none' &&
        (node.clientWidth && node.scrollWidth > node.clientWidth + 1 && style.overflowX === 'hidden' ||
         node.clientHeight && node.scrollHeight > node.clientHeight + 1 && style.overflowY === 'hidden')) issue('clipped');
    if (!scrolling && !panSurface?.contains(node)) {
      const box = node.getBoundingClientRect();
      // Flow boards scroll in both axes. Check the reachable content extent,
      // including rows that are currently below the viewport.
      const scroll = node.closest('.vx-flow-scroll');
      const rect = scroll?.getBoundingClientRect();
      const left = scroll ? rect.left - scroll.scrollLeft : bounds.left;
      const top = scroll ? rect.top - scroll.scrollTop : bounds.top;
      if (box.top < top - 1 || box.bottom > top + (scroll?.scrollHeight ?? bounds.height) + 1 ||
          box.left < left - 1 || box.right > left + (scroll?.scrollWidth ?? bounds.width) + 1) issue('offstage');
    }
  }
  return [...findings.values()];
}

/** Keep full views, panes and figures in independent motion scopes.
 * @param {HTMLElement} el @param {object} store @param {object} runtime */
function createStage(el, store, runtime) {
  const { doc } = store.get();
  const { views, errors, ctx, actions, motion, sandbox } = runtime;
  const layoutCache = new Map();
  let mounted = [];
  const figures = new Set();

  function mount(target, viewDef, mode, key, parent = ctx) {
    const toolMenu = mode !== 'figure' && h('div', { class: 'vx-view-tools' });
    const context = mode === 'pane' ? Object.create(parent) : parent;
    const host = {
      toolMenu, doc, viewDef, mode, ctx: context, motion, sandbox, colors, layoutCache, measure: runtime.measure,
      actions: { ...actions, select: (sel, origin = 'reader') => actions.select({ sel, origin }),
        pickScenario: (key, scenario) => actions.pickScenario({ key, scenario }),
        input: (key, id, raw) => actions.input({ key, id, raw }) },
      cursor: id => cursorHandle(store, mode === 'pane' ? key : id ?? key),
      renderRich: (text, scope) => renderRich(text, context, scope),
      t: ctx.t, tx: ctx.tx, checkDom: (node, panSurface) => checkDom(node, viewDef.id, panSurface)
    };
    let instance, paneBadge;
    function invoke(name, ...args) {
      try {
        if (name === 'mount') instance = views[viewDef.type].view.create(host);
        return instance?.[name]?.(...args);
      } catch (error) {
        errors.push({ source: 'view', message: String(error.message ?? error), path: viewDef.id });
        target.replaceChildren(viewError(viewDef.id, error, ctx.t));
        motion.cancel(host);
        instance = null;
      }
    }
    function labelPane() {
      const state = store.get();
      const basis = cursorBasis(state, cursorAt(state, key));
      const label = evidenceLabel({ basis, enclosing: parent.evidence });
      context.evidence = label ?? parent.evidence;
      paneBadge?.remove();
      paneBadge = basisBadge(label, context);
      if (paneBadge) target.before(paneBadge);
    }
    target.dataset.vxView = viewDef.id;
    target.classList.toggle('vx-scroll-stage', viewDef.type === 'notes');
    if (mode === 'pane') labelPane();
    invoke('mount', target);
    return { invoke, key, target, toolMenu, ctx: context, labelPane, supports: method => typeof instance?.[method] === 'function',
      cancel() { motion.cancel(host); }, dispose() { invoke('unmount'); motion.cancel(host); } };
  }

  function mountFigure(target, id, parent) {
    const view = doc.views.find(v => v.id === id);
    if (!view || !views[view.type]?.schema.figure) return;
    // Blocks create their figures before attaching them. Wait for a real
    // viewport before plotting a chart, tracing a frame or sizing a canvas.
    let handle;
    const pending = new Set();
    const observer = new ResizeObserver(() => {
      if (!target.isConnected || !hasSize(target)) return;
      if (!handle) handle = mount(target, view, 'figure', undefined, parent);
      else handle.invoke('update', new Set(['size', ...pending]));
      pending.clear();
    });
    observer.observe(target);
    figures.add({ target,
      update(changed) {
        if (!handle) return;
        if (hasSize(target)) handle.invoke('update', changed);
        else for (const field of changed) pending.add(field);
      },
      dispose() { observer.disconnect(); handle?.dispose(); } });
  }

  function stackPanes() {
    if (!store.get().split || !el.clientWidth) return;
    const minimum = Math.max(0, ...mounted.map(item => item.invoke('minimumWidth') ?? 0));
    el.classList.toggle('vx-stacked', minimum * mounted.length > el.clientWidth);
  }

  function update(state, old, name) {
    const view = doc.views.find(v => v.id === state.viewId);
    const changed = new Set();
    const cursor = cursorAt(state);
    const before = old && cursorAt(old);
    if (!old || old.viewId !== state.viewId || old.split !== state.split) {
      for (const handle of [...mounted, ...figures]) handle.dispose();
      figures.clear();
      el.replaceChildren();
      el.classList.toggle('vx-split', Boolean(state.split));
      const keys = state.split ? state.paneKeys : [state.cursorKey];
      mounted = keys.map((key, i) => {
        const body = h('div', { class: 'vx-view', tabindex: 0, 'aria-label': ctx.tx(view.title).s });
        const caption = h('div', { class: 'vx-pane-caption' });
        if (state.split) {
          el.append(h('section', { class: 'vx-pane', onpointerdown: () => actions.setFocusPane(i) }, body, caption));
        } else el.append(body);
        return { ...mount(body, view, state.split ? 'pane' : 'full', key), caption };
      });
    } else {
      for (const field of ['lang', 'theme', 'selection']) if (state[field] !== old[field]) changed.add(field);
      if (cursor?.pos !== before?.pos) changed.add('pos');
      if (name === 'restart' || name === 'seek' && cursor?.pos === -1) changed.add('reset');
      if (cursor?.resolution !== before?.resolution || state.paneKeys.some(key =>
        state.cursors.get(key)?.resolution !== old.cursors.get(key)?.resolution)) changed.add('cursor');
      if (cursor?.inputs !== before?.inputs || cursor?.generation !== before?.generation) changed.add('inputs');
      if (state.viewport !== old.viewport || state.collapsed !== old.collapsed) changed.add('local');
      if (state.filter !== old.filter || focusOwner(state) !== focusOwner(old) || state.tour !== old.tour) changed.add('focus');
      if (changed.size) for (const handle of mounted) {
        if (state.split && (changed.has('lang') || changed.has('cursor'))) handle.labelPane();
        handle.target.setAttribute('aria-label', ctx.tx(view.title).s);
        if (changed.has('pos') || changed.has('cursor') || changed.has('inputs')) handle.cancel();
        handle.invoke('update', changed);
      }
      for (const handle of figures) {
        if (!handle.target.isConnected) { handle.dispose(); figures.delete(handle); }
        else if (changed.size) handle.update(changed);
      }
    }
    stackPanes();
    const owner = focusOwner(state);
    const reach = owner === 'selection' ? state.reach : null;
    const spotlight = owner === 'tour' ? state.stops[state.tour.stop - 1].focus :
      reach ? [state.selection.id, ...reach.keys()] : [];
    for (const handle of mounted) {
      handle.invoke('focus', spotlight, reach);
      if (state.selection && (name === 'select' || old?.viewId !== state.viewId)) {
        handle.invoke('reveal', state.selection.id);
      }
      if (!old || old.filter !== state.filter || changed.has('focus') || changed.has('lang')) {
        const filtering = focusOwner(state) === 'filter';
        for (const item of handle.target.querySelectorAll('[data-vx-status]')) {
          item.classList.toggle('vx-dim', filtering && !state.filter.includes(item.dataset.vxStatus));
        }
      }
    }
  }

  return {
    el, update, mountFigure, panes: () => mounted,
    resize() {
      for (const item of mounted) item.invoke('update', new Set(['size']));
      stackPanes();
    },
    supports: method => mounted[0]?.supports(method),
    invoke: method => mounted[0]?.invoke(method),
    describe: selection => mounted[0]?.invoke('describe', selection),
    player: () => !store.get().split && mounted[0]?.invoke('player') || playerFor(store.get(), actions.seek),
    selfCheck: () => mounted.flatMap(item => item.invoke('selfCheck') ?? [])
  };
}

return { createStage };
})();

// engine/src/ui/legend.js
const __vx_120 = (function () {
const { h, icon } = __vx_0;
const { focusOwner } = __vx_111;
const { cursorAt, cursorBasis, inputCursors } = __vx_49;
const { effectiveStatus, evidenceLabel } = __vx_34;
const { button } = __vx_44;

/** @param {object} state @param {object} ui */
function legend(state, { ctx, actions, stage }) {
  const tools = h('div', { class: 'vx-view-options', role: 'group', 'aria-label': ctx.t('story.tools') });
  for (const pane of stage.panes()) {
    if (pane.toolMenu.childElementCount) tools.append(pane.toolMenu);
  }
  const owner = focusOwner(state);
  const reach = owner === 'selection' && state.reach;
  for (const el of stage.el.querySelectorAll('[data-vx-hop]')) delete el.dataset.vxHop;
  if (reach) {
    for (const node of stage.el.querySelectorAll('[data-vx-node]')) {
      const hops = reach.get(node.dataset.vxNode);
      if (hops) node.dataset.vxHop = String(hops);
    }
    tools.append(h('span', { class: 'vx-chip' }, ctx.t('item.reach')));
  }
  if (state.focusCleared && !owner) {
    for (const node of stage.el.querySelectorAll('[data-dim="true"]')) node.dataset.dim = 'false';
    for (const node of stage.el.querySelectorAll('[data-vx-dim="true"]')) node.dataset.vxDim = 'false';
  }
  if (owner) {
    const label = ctx.t('focus.' + owner, { n: cursorAt(state)?.pos + 1 });
    const name = ctx.t('focus.chip', { owner: label });
    tools.append(button('clear-focus', name + ' · ' + ctx.t('focus.clear'), actions.clearFocus, {},
      h('span', null, name), icon('close')));
  }
  const entries = new Map();
  for (const c of inputCursors(state)) {
    const basis = cursorBasis(state, c);
    for (const [i, step] of (c.resolution?.steps ?? []).entries()) {
      if (state.pending && c.resolution.beatOf[i] > c.pos) break;
      if (step.outcome && step.outcome !== 'ok') entries.set(step.outcome, ctx.t('outcome.' + step.outcome));
      const status = evidenceLabel({ status: effectiveStatus(step, state.doc, basis), enclosing: ctx.evidence });
      if (status) entries.set(status, ctx.t('status.' + status));
    }
  }
  for (const el of stage.el.querySelectorAll('[data-vx-status]')) {
    const name = el.dataset.vxStatus;
    const word = ['status', 'outcome', 'mark', 'hyp'].map(group => group + '.' + name).find(key => ctx.t(key) !== key);
    if (word) entries.set(name, ctx.t(word));
  }
  if (entries.size) {
    const list = h('div', { class: 'vx-choices', role: 'group', 'aria-label': ctx.t('legend') });
    for (const [key, label] of entries) {
      const active = state.filter?.includes(key) ?? false;
      list.append(button('filter', label, () => {
        const filter = new Set(state.filter);
        if (!filter.delete(key)) filter.add(key);
        actions.setFilter([...filter]);
      }, { 'aria-pressed': active }, icon(key), label));
    }
    tools.append(list);
  }
  return tools;
}

return { legend };
})();

// engine/src/ui/inputs.js
const __vx_121 = (function () {
const { h, on } = __vx_0;
const { dataText, plainText, renderLabel, renderRich } = __vx_7;
const { coerceInput, overlay } = __vx_14;
const { evalExpr, parseExpr } = __vx_6;
const { DEFAULT_NUMBER_STEP, DEFAULT_RANGE_STEPS, DEFAULT_TEXT_LENGTH } = __vx_2;

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */
/** @typedef {{ok:boolean,value:unknown,error:string|null}} Result */

function optionText(label, ctx) {
  return plainText(ctx.tx(label).s.replace(/`([^`]+)`/g, '$1'));
}

function numeric(input, el) {
  if (input.min != null) el.min = String(input.min);
  if (input.max != null) el.max = String(input.max);
  const step = input.type === 'range'
    ? (input.max - input.min) / DEFAULT_RANGE_STEPS : DEFAULT_NUMBER_STEP;
  el.step = String(input.step ?? (step || DEFAULT_NUMBER_STEP));
}

function buildControl(input, ctx, edit) {
  const { type, options } = input;
  const name = optionText(input.label, ctx);
  const dataset = { vxAction: 'input', vxInput: input.id };
  const props = { dataset, 'aria-label': name };
  if (type === 'select' && options.length <= 4) {
    const buttons = options.map(option => h('button', {
      type: 'button', dataset, onclick: () => edit(option.value)
    }, renderLabel(option.label, ctx)));
    return {
      el: h('div', { class: 'vx-segments', role: 'group', 'aria-label': name }, ...buttons),
      controls: buttons,
      write(raw) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(raw === options[i].value)));
      }
    };
  }
  if (type === 'select') {
    const el = h('select', props, ...options.map((option, i) => {
      const { dir, lang } = ctx.tx(option.label);
      return h('option', { dir, lang, value: i }, optionText(option.label, ctx));
    }));
    on(el, 'change', () => edit(options[el.selectedIndex]?.value));
    return { el, controls: [el], write(raw) { el.selectedIndex = options.findIndex(o => o.value === raw); } };
  }
  if (type === 'toggle') {
    const el = h('input', { ...props, type: 'checkbox', role: 'switch' });
    on(el, 'change', () => edit(el.checked));
    return { el, controls: [el], write(raw) { el.checked = raw === true; } };
  }
  const el = h('input', {
    ...props, type: type === 'list' ? 'text' : type, dir: type === 'text' ? 'auto' : 'ltr'
  });
  if (type === 'text') el.maxLength = input.maxLength ?? DEFAULT_TEXT_LENGTH;
  if (type === 'range' || type === 'number') numeric(input, el);
  on(el, 'input', () => edit(el.value));
  return {
    el, controls: [el],
    write(raw) { el.value = Array.isArray(raw) ? raw.join(', ') : String(raw); }
  };
}

function field(input, value, ctx, onChange, getValues) {
  const { id, type, unit, validate } = input;
  const rule = validate && parseExpr(validate);
  const control = buildControl(input, ctx, raw => update(raw, true));
  const readout = h('output', { dir: 'ltr' });
  const error = h('div', { class: 'vx-validation', role: 'status', dataset: { vxError: id } });
  const reset = h('button', {
    type: 'button', dataset: { vxAction: 'input-reset' },
    onclick() {
      update(input.value, true, true);
      control.controls[0].focus();
    }
  }, ctx.t('inputs.resetone'));
  const el = h('div', { class: 'vx-input', dir: ctx.dir, dataset: { vxField: id } },
    h('div', { class: 'vx-label' }, renderLabel(input.label, ctx)),
    h('div', { class: 'vx-toolbar' }, control.el, readout, reset),
    input.help && renderRich(input.help, ctx), error);

  function update(raw, report, write = false) {
    // Retain the native draft and caret on input. In particular a partial
    // decimal can have an empty .value while the user is still typing.
    if (write || type === 'select') control.write(raw);
    const result = coerceInput(input, raw);
    const scope = overlay(getValues(), null);
    scope[id] = result.ok ? result.value : raw;
    if (result.ok && rule && (rule.error || !evalExpr(rule.ast, scope).value)) {
      result.ok = false;
      result.value = null;
      result.error = 'input.invalid';
    }
    for (const item of control.controls) item.setAttribute('aria-invalid', String(!result.ok));
    error.replaceChildren();
    if (!result.ok) error.append(input.error ? renderRich(input.error, ctx, scope) : ctx.t(result.error));
    error.hidden = result.ok;
    readout.replaceChildren();
    if (type === 'range') readout.append(String(raw));
    if (unit) readout.append(' ', dataText(unit, ctx));
    readout.hidden = !unit && type !== 'range';
    reset.hidden = result.ok && JSON.stringify(result.value) === JSON.stringify(input.value);
    if (report) onChange(raw, result);
  }
  update(value, false, true);
  return { el, reset, restore: () => update(input.value, true, true) };
}

/** The caller supplies current applied values for cross-field validation.
 * @param {object} input @param {unknown} value @param {ComponentContext} ctx
 * @param {(raw:unknown,result:Result)=>void} onChange @param {()=>object} [getValues]
 * @returns {HTMLElement}
 */
function renderInput(input, value, ctx, onChange, getValues = () => null) {
  return field(input, value, ctx, onChange, getValues).el;
}

/** @param {object[]} inputs @param {()=>object} getValues @param {ComponentContext} ctx
 * @param {(id:string,raw:unknown,result:Result)=>void} onChange @returns {HTMLElement}
 */
function renderInputs(inputs, getValues, ctx, onChange) {
  const reset = h('button', {
    type: 'button', dataset: { vxAction: 'inputs-reset' },
    onclick() {
      for (const entry of fields) if (!entry.reset.hidden) entry.restore();
    }
  }, ctx.t('inputs.reset'));
  const refresh = () => { reset.hidden = fields.every(entry => entry.reset.hidden); };
  const fields = inputs.map(input => {
    const values = getValues();
    const current = Object.hasOwn(values, input.id) ? values[input.id] : input.value;
    return field(input, current, ctx, (raw, result) => {
      refresh();
      onChange(input.id, raw, result);
    }, getValues);
  });
  refresh();
  return h('div', { class: 'vx-inputs' }, ...fields.map(entry => entry.el), reset);
}

return { renderInput, renderInputs };
})();

// engine/src/ui/story-setup.js
const __vx_122 = (function () {
const { h, icon } = __vx_0;
const { dataText, renderLabel, sentence, plainText } = __vx_7;
const { inputCursors } = __vx_49;
const { checkedValues } = __vx_109;
const { defaultsOf } = __vx_14;
const { beatOfStep, expandScenario } = __vx_46;
const { renderInputs } = __vx_121;
const { button } = __vx_44;

function why(cursor, { ctx, actions }) {
  const match = cursor.resolution.pick;
  if (cursor.mode === 'fixed') return ctx.t('why.fixed');
  if (!match) return null;
  const title = ctx.tx(cursor.flow.scenarios.find(s => s.id === match.scenarioId).title).s;
  if (cursor.mode === 'manual') return h('div', null, sentence('why.manual', { title }, ctx), ' ',
    button('follow', ctx.t('why.follow'), () => actions.followInputs(cursor.key)));
  return sentence(match.because ? 'why.auto' : 'why.auto.plain', { title, because: ctx.tx(match.because).s }, ctx);
}

function scenarios(state, cursor, ui) {
  const { ctx, actions } = ui;
  const { flow, mode, scenarioId, key } = cursor;
  const current = flow.scenarios.find(s => s.id === scenarioId);
  const setup = h('div', { class: 'vx-path' });
  const single = flow.scenarios.length === 1;
  const fixed = mode === 'fixed';
  const reason = why(cursor, ui);
  const row = () => [h('span', null, ctx.t('story.scenario')), icon(current.outcome),
    h('b', null, renderLabel(current.title, ctx))];
  function jump() {
    ui.closePicker(true);
    actions.seek(beatOfStep(cursor.resolution, expandScenario(flow, scenarioId), current.failure.step));
  }
  if (fixed || single) {
    if (current.failure?.step) setup.append(button('failure', ctx.t('strip.failure'), jump, {}, icon('failure-pin')));
    if (mode === 'manual' && reason) setup.append(reason);
    if (state.paneKeys.length) setup.append(h('div', { class: 'vx-button vx-picker',
      dataset: { vxOutcome: current.outcome } }, ...row()));
    else if (fixed) setup.append(icon(current.outcome), renderLabel(current.title, ctx));
  } else {
    const menu = h('div', { class: 'vx-menu vx-scenarios', hidden: true, role: 'group',
      'aria-label': ctx.tx(flow.title ?? current.title).s });
    const name = [ctx.t('story.scenario'), ctx.tx(current.title).s, ctx.t('scenario.' + current.outcome)].join(' · ');
    const pick = button('scenarios', name, () => {
      if (!menu.hidden) return ui.closePicker(true);
      actions.interrupt();
      ui.openPicker(pick, menu);
    }, { class: 'vx-button vx-picker', 'aria-expanded': false, dataset: { vxAction: 'scenarios', vxOutcome: current.outcome } },
    ...row(), icon('down'));
    for (const s of flow.scenarios) {
      menu.append(button('scenario', ctx.tx(s.title).s + ' · ' + ctx.t('scenario.' + s.outcome), () => {
        ui.closePicker(true);
        actions.pickScenario({ key, scenario: s.id });
      }, { title: plainText(ctx.tx(s.desc ?? s.title).s), 'aria-pressed': scenarioId === s.id,
        dataset: { vxAction: 'scenario', vxScenario: s.id, vxOutcome: s.outcome } },
      icon(s.outcome), h('span', null, h('b', null, renderLabel(s.title, ctx)),
        h('small', null, ctx.t('scenario.' + s.outcome), s.desc && ' · ', s.desc && renderLabel(s.desc, ctx, cursor.inputs))),
      scenarioId === s.id && icon('check')));
    }
    if (reason) menu.append(h('div', { class: 'vx-why', dataset: { vxWhy: mode } }, reason));
    if (current.failure?.step) menu.append(button('failure', ctx.t('strip.failure'), jump, {}, icon('failure-pin'), ctx.t('strip.failure')));
    if (!state.paneKeys.length) {
      const others = flow.scenarios.filter(s => s.id !== scenarioId);
      const list = h('div', { class: 'vx-compare-choices', hidden: true }, ...others.map(s =>
        button('compare-with', ctx.tx(s.title).s, () => {
          ui.closePicker(true);
          actions.compareWith({ viewId: state.viewId, scenario: s.id });
        }, { dataset: { vxAction: 'compare-with', vxScenario: s.id } }, icon(s.outcome), renderLabel(s.title, ctx))));
      const toggle = button('compare', ctx.t('strip.compare'), () => {
        list.hidden = !list.hidden;
        toggle.setAttribute('aria-expanded', String(!list.hidden));
        if (!list.hidden) menu.scrollTop = menu.scrollHeight;
      }, { 'aria-expanded': false }, icon('compare'), ctx.t('strip.compare'));
      menu.append(toggle, list);
    }
    setup.append(pick, menu);
  }
  return setup;
}

function values(state) {
  const data = Object.create(null);
  for (const c of inputCursors(state)) {
    for (const input of c.list) {
      if (Object.hasOwn(c.locked ?? {}, input.id)) continue;
      data[input.id] = c.drafts[input.id] ? c.drafts[input.id].raw : c.inputs[input.id];
    }
  }
  return data;
}

function randomValue(input) {
  const pick = n => Math.floor(Math.random() * n);
  const min = input.min ?? 0;
  const max = input.max ?? min + 100;
  const step = input.step ?? 1;
  const number = () => min + step * pick(1 + Math.floor((max - min) / step));
  switch (input.type) {
    case 'number':
    case 'range': return number();
    case 'select': return input.options[pick(input.options.length)].value;
    case 'toggle': return Boolean(pick(2));
    case 'list': return input.value.map(v => typeof v === 'number' ? number() : v);
    default: return input.value;
  }
}

function randomize(cursor, actions) {
  const raw = Object.create(null);
  for (const input of cursor.list) raw[input.id] = randomValue(input);
  if (cursor.view.algo === 'binary-search') raw.array.sort((a, b) => a - b);
  const values = checkedValues(cursor.list, raw, cursor.inputs);
  actions.setAlgorithmValues({ key: cursor.key, raw: values });
}

/** @param {object} state @param {object} ui */
function storySetup(state, ui) {
  const { ctx, actions } = ui;
  const setup = h('section', { class: 'vx-setup' });
  const panes = inputCursors(state);
  const list = new Map();
  for (const cursor of panes) {
    if (cursor.flow) setup.append(scenarios(state, cursor, ui));
    for (const input of cursor.list) if (!Object.hasOwn(cursor.locked ?? {}, input.id)) list.set(input.id, input);
  }
  if (state.split) setup.append(button('close-split', ctx.t('strip.close'), actions.closeSplit));
  if (!list.size) return setup;
  const card = h('div', { class: 'vx-whatif' });
  setup.append(card);
  card.append(button('inputs', ctx.t('inputs.open', { n: list.size }), actions.disclose,
    { 'aria-expanded': ui.inputsOpen }, ctx.t('inputs.label')));
  if (ui.inputsOpen) {
    const cursor = panes[0];
    const panel = h('div', { class: 'vx-input-panel' });
    const sheet = state.overlay === 'inputs';
    const body = sheet ? h('div', { class: 'vx-action-body' }) : panel;
    if (sheet) panel.append(body);
    for (const [n, preset] of (cursor.view?.presets ?? []).entries()) {
      body.append(button('preset', ctx.tx(preset.label).s, () => actions.applyPreset({ n }),
        { title: ctx.tx(preset.text ?? preset.label).s }, renderLabel(preset.label, ctx)));
    }
    const fields = renderInputs([...list.values()], () => values(ui.get()), ctx, ui.edit);
    body.append(fields);
    const reset = fields.querySelector('[data-vx-action="inputs-reset"]');
    if (cursor.kind === 'algorithm') {
      for (const key of ['graph', 'tree']) {
        if (cursor.inputs[key]) body.append(dataText(JSON.stringify(cursor.inputs[key]), ctx));
      }
      reset.remove();
      panel.append(h('div', { class: 'vx-input-actions' },
        button('inputs-reset', ctx.t('inputs.reset'), () =>
          actions.setAlgorithmValues({ key: cursor.key, raw: defaultsOf(cursor.list) })),
        button('random', ctx.t('inputs.random'), () => randomize(cursor, actions)),
        button('apply', ctx.t('inputs.apply'), () => actions.applyInputs(cursor.key),
          { disabled: Object.values(cursor.drafts).some(d => d.error) })));
    } else if (sheet) {
      reset.classList.add('vx-button');
      panel.append(reset);
    }
    setup.append(panel);
  }
  return setup;
}

return { storySetup };
})();

// engine/src/ui/playback.js
const __vx_123 = (function () {
const { h, icon, on } = __vx_0;
const { cursorAt, cursorBasis, inputCursors, beatItems } = __vx_49;
const { speeds } = __vx_48;
const { beatOfStep, expandScenario } = __vx_46;
const { dataText, renderLabel } = __vx_7;
const { itemBadge } = __vx_39;
const { button } = __vx_44;

const segmentLimit = 24;

function marks(player, cursor, pending, ctx) {
  const ticks = h('div', { class: 'vx-ticks', 'aria-hidden': true });
  const scenario = cursor.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const failure = scenario?.failure?.step;
  const pin = failure && beatOfStep(cursor.resolution, expandScenario(cursor.flow, scenario.id), failure);
  const fork = player.fork ?? player.diverge;
  if (player.count <= segmentLimit) {
    for (const [n, mark] of player.marks.entries()) {
      const outcome = pending && n > player.pos ? 'neutral' : mark.outcome;
      ticks.append(h('span', { class: 'vx-segment', dataset: { vxOutcome: outcome } }));
    }
  }
  function marker(index, name, title) {
    if (index == null || index < 0) return;
    const percent = Math.min(100, (index + 0.5) * 100 / player.count);
    ticks.append(h('span', { class: 'vx-marker', title, style: { insetInlineStart: percent + '%' },
      dataset: { vxMark: name } }, icon(name)));
  }
  marker(pin, 'failure-pin', ctx.t('failure.point'));
  marker(fork, 'fork', ctx.t(player.fork === null ? 'strip.diverge' : 'caption.fork', { k: fork }));
  return ticks;
}

function scrubber(ui) {
  let frame, hold, pointer;
  const slider = h('input', { type: 'range', dir: 'ltr', dataset: { vxAction: 'seek' } });
  const bubble = h('output', { class: 'vx-bubble', hidden: true });
  const track = h('div', { class: 'vx-track' }, slider, bubble);
  function segmentAt(event) {
    const r = slider.getBoundingClientRect();
    if (!r.width) return slider.valueAsNumber;
    const count = Number(slider.max) + 1;
    return Math.max(0, Math.min(count - 1, Math.floor((event.clientX - r.left) * count / r.width)));
  }
  function preview(pos = slider.valueAsNumber) {
    const player = ui.stage.player();
    const label = player.marks[pos]?.label ?? '';
    const sample = [...label].slice(0, 18).join('');
    bubble.replaceChildren((pos + 1) + ' · ', cursorAt(ui.get())?.untrusted ? dataText(sample, ui.ctx) : sample);
  }
  on(slider, 'input', () => {
    if (!bubble.hidden) preview();
    if (!frame) frame = requestAnimationFrame(() => {
      frame = null;
      if (slider.isConnected) ui.actions.seek(slider.valueAsNumber);
    });
  });
  function drag(event) {
    slider.value = String(segmentAt(event));
    slider.dispatchEvent(new Event('input'));
  }
  on(slider, 'pointermove', event => {
    if (pointer === event.pointerId) drag(event);
    if (!ui.phone && track.classList.contains('vx-segmented')) {
      preview(segmentAt(event));
      bubble.hidden = false;
    }
  });
  on(slider, 'pointerleave', () => { if (!ui.phone) bubble.hidden = true; });
  on(slider, 'pointerdown', event => {
    if (track.classList.contains('vx-segmented') && event.button === 0) {
      event.preventDefault();
      slider.focus({ preventScroll: true });
      slider.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      drag(event);
    }
    if (!ui.phone) return;
    hold = setTimeout(() => {
      track.classList.add('vx-holding');
      bubble.hidden = false;
      preview();
    }, 300);
  });
  function release() {
    pointer = null;
    clearTimeout(hold);
    track.classList.remove('vx-holding');
    bubble.hidden = true;
  }
  on(slider, 'pointerup', release);
  on(slider, 'pointercancel', release);
  on(slider, 'blur', release);
  return {
    track,
    sync(player, state, rebuild) {
      slider.min = String(player.minPos);
      slider.max = String(player.count - 1);
      slider.disabled = player.count - 1 <= player.minPos;
      if (!frame) slider.value = String(player.pos);
      slider.setAttribute('aria-label', ui.ctx.t('play.steps'));
      slider.setAttribute('aria-valuetext', player.pos + 1 + ' / ' + player.count);
      track.classList.toggle('vx-segmented', player.count <= segmentLimit);
      if (rebuild || state.pending) {
        track.querySelector('.vx-ticks')?.remove();
        track.prepend(marks(player, cursorAt(state), state.pending, ui.ctx));
      }
      track.querySelectorAll('.vx-segment').forEach((tick, i) => {
        tick.classList.toggle('vx-past', i < player.pos);
        tick.classList.toggle('vx-current', i === player.pos);
      });
    }
  };
}

/** Preserve the native range control and its pointer capture across seeks.
 * @param {HTMLElement} bar @param {object} ui */
function createTransport(bar, ui) {
  const { actions, ctx } = ui;
  const { t } = ctx;
  const track = scrubber(ui);
  const row = h('div', { class: 'vx-transport', dir: 'ltr' });
  const group = h('div', { class: 'vx-transport-group' });
  const options = h('div', { class: 'vx-menu vx-options' });
  const control = (name, fn) => button(name, t('play.' + name), fn, {}, icon(name));
  const prev = control('prev', actions.prev);
  const play = control('play', actions.playPause);
  const next = control('next', actions.next);
  const counter = button('steps', t('play.steps'), actions.steps, { class: 'vx-button vx-counter', dir: 'ltr' });
  const open = control('options', actions.options);
  const restart = control('restart', () => {
    actions.options();
    open.focus({ preventScroll: true });
    actions.restart();
  });
  const speed = h('select', { dir: 'ltr', dataset: { vxAction: 'speed' },
    onchange: event => actions.setSpeed(Number(event.target.value)) },
  ...speeds.map(x => h('option', { value: x }, x + '×')));
  const predict = button('predict', t('play.predict'), () => actions.setPredict(!ui.get().predict));
  group.append(prev, play, next);
  const meter = h('div', { class: 'vx-meter' }, track.track, counter);
  row.append(group, meter, speed, open, options);
  bar.append(row);

  return function update(state, player, rebuild) {
    bar.hidden = !player;
    if (!player) return;
    if (rebuild) {
      options.replaceChildren(restart, predict);
      for (const el of [prev, next, open, restart, counter, speed, predict]) {
        const label = t('play.' + el.dataset.vxAction);
        el.setAttribute('aria-label', label);
        el.title = label;
      }
      restart.replaceChildren(icon('restart'), t('play.restart'));
      predict.replaceChildren(icon('question'), t('play.predict'));
      predict.hidden = state.paneKeys.length > 0 || !cursorAt(state)?.resolution?.steps.some(s =>
        s.predict || s.decision?.options?.length);
    }
    options.hidden = !ui.options;
    open.setAttribute('aria-expanded', String(ui.options));
    const single = player.count - 1 <= player.minPos;
    prev.disabled = player.pos === player.minPos;
    const end = player.pos === player.count - 1;
    next.disabled = end || Boolean(state.pending);
    play.disabled = single || Boolean(state.pending);
    restart.disabled = speed.disabled = single;
    const kind = state.playing ? 'pause' : end ? 'replay' : 'play';
    play.title = t('play.' + kind);
    play.setAttribute('aria-label', play.title);
    play.dataset.vxAction = kind;
    play.replaceChildren(icon(kind));
    predict.setAttribute('aria-pressed', String(state.predict));
    speed.value = String(state.speed);
    counter.textContent = player.pos + 1 + ' / ' + player.count;
    track.sync(player, state, rebuild);
  };
}

function rowContent(cursor, b, state, ctx) {
  const basis = cursorBasis(state, cursor);
  return beatItems(cursor, b).map(item => h('span', { class: 'vx-step-label' },
    icon(item.outcome ?? 'ok'), dataText(ctx.tx(item.label ?? item.title ?? item.text ?? item.event ?? '').s, ctx),
    itemBadge(item.status, ctx, item.refs, basis)));
}

/** @param {object} state @param {object} player @param {object} ui */
function stepsList(state, player, { ctx, actions }) {
  const panes = inputCursors(state);
  const cursor = panes[0];
  const scenario = cursor.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const list = h('div', { class: 'vx-step-list' });
  const content = h('section', null, h('h2', null, cursor.flow?.title && renderLabel(cursor.flow.title, ctx),
    scenario && ' · ', scenario && renderLabel(scenario.title, ctx)), list);
  const off = new Map();
  if (cursor.resolution?.off.length) {
    const raw = expandScenario(cursor.flow, scenario.id).steps;
    for (const step of cursor.resolution.off) {
      const pos = cursor.resolution.beatOf[step.after] ?? -1;
      if (!off.has(pos)) off.set(pos, []);
      off.get(pos).push(raw.find(s => s.id === step.id));
    }
  }
  function omitted(b) {
    for (const step of off.get(b) ?? []) list.append(h('div', { class: 'vx-off' },
      ctx.t('stepslist.off'), ' ', h('code', { dir: 'ltr' }, step.when)));
  }
  const windowed = player.count > 200;
  const height = 52;
  let start;
  function draw(center) {
    const from = windowed ? Math.max(0, center - 40) : 0;
    if (start === from) return;
    start = from;
    const to = windowed ? Math.min(player.count, center + 41) : player.count;
    list.replaceChildren();
    list.style.paddingBlock = (from * height) + 'px ' + ((player.count - to) * height) + 'px';
    if (!from) omitted(-1);
    for (let b = from; b < to; b++) {
      const hidden = state.pending && b > player.pos;
      const cells = hidden ? ['—'] : panes.flatMap(c => rowContent(c, b, state, ctx));
      const labels = h('span', { class: 'vx-step-labels' }, ...cells);
      const row = button('seek-step', (b + 1) + ' ' + labels.textContent, () => {
        actions.setOverlay(null);
        player.seek(b);
      }, { 'aria-current': b === player.pos ? 'step' : 'false', disabled: hidden,
        dataset: { vxAction: 'seek-step', vxStep: b, vxActive: b === player.pos, vxDone: b < player.pos } },
      h('bdi', { dir: 'ltr' }, b + 1), labels);
      if (windowed) row.style.blockSize = height + 'px';
      list.append(row);
      omitted(b);
    }
  }
  draw(Math.max(0, player.pos));
  if (windowed) on(list, 'scroll', () => draw(Math.floor(list.scrollTop / height)));
  requestAnimationFrame(() => list.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'center' }));
  return content;
}

return { createTransport, stepsList };
})();

// engine/src/ui/tab-doc.js
const __vx_124 = (function () {
const { h } = __vx_0;
const { renderLabel, renderRich, sentence, dataText } = __vx_7;
const { evidenceCounts } = __vx_34;
const { basisBadge, statusBadge } = __vx_39;
const { renderBlocks } = __vx_43;
const { button } = __vx_44;

function embedded(doc, ctx) {
  const { rendered, sources } = doc;
  const rows = [];
  for (const [id, source] of Object.entries(rendered.sources)) {
    const path = sources?.[id]?.path;
    if (!path) continue;
    const name = dataText(path, ctx);
    if (source.origin === 'missing') {
      rows.push(h('li', null, name, ' · ', ctx.t('origin.missing')));
      continue;
    }
    const bytes = new TextEncoder().encode(source.lines.map(line => line.s).join('\n')).length;
    rows.push(h('li', null, name, ' ', h('bdi', { dir: 'ltr' }, source.startLine, '–', source.endLine),
      ' · ', sentence('doc.bytes', { n: bytes }, ctx), ' · ', ctx.t('origin.' + source.origin)));
  }
  for (const diff of Object.values(rendered.diffs ?? {})) {
    for (const file of diff.files) rows.push(h('li', null, dataText(file.path, ctx)));
  }
  const n = Object.keys(rendered.code ?? {}).length;
  if (n || rows.length) rows.push(h('li', null, sentence('doc.files', { n }, ctx)));
  return rows;
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {Function} panels */
function tabDoc(el, state, ui, panels) {
  const { doc } = state;
  const { ctx, view, basis } = ui;
  const { meta, rendered } = doc;
  el.append(h('section', null, h('h2', null, renderLabel(view.title, ctx)),
    basisBadge(basis, ctx), view.intro && renderRich(view.intro, ctx),
    view.notes && renderBlocks(view.notes, ctx, 'views[' + doc.views.indexOf(view) + '].notes')));
  panels();
  function section(key, rows) {
    if (!rows?.length) return;
    el.append(h('details', null, h('summary', { dataset: { vxAction: key } }, ctx.t('doc.' + key)),
      h('ul', null, ...rows)));
  }
  for (const key of ['objectives', 'caveats']) {
    section(key, meta[key]?.map(text => h('li', null, renderRich(text, ctx))));
  }
  section('evidence', Object.entries(evidenceCounts(doc)).map(([status, count]) =>
    h('li', null, statusBadge(status, ctx), ' ', h('bdi', { dir: 'ltr' }, count))));
  section('glossary', doc.glossary?.map(entry => h('li', null,
    button('term', entry.term, () => ctx.actions.showTerm(entry.id ?? entry.term),
      { class: 'vx-link' }, dataText(entry.term, ctx)), renderRich(entry.def, ctx))));
  section('embedded', embedded(doc, ctx));
  section('facts', [rendered.created, rendered.repo?.commit, rendered.generator].filter(Boolean)
    .map(value => h('li', null, dataText(value, ctx))));
}

return { tabDoc };
})();

// engine/src/ui/whatif.js
const __vx_125 = (function () {
const { on } = __vx_0;
const { inputCursors } = __vx_49;
const { renderInputs } = __vx_121;

// Use the same validated draft and debounce for a control in either location.
// A timer may only apply the exact draft it was created for.
function createWhatIf(get, actions) {
  const timers = new Map();
  function clear() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }
  function draft(id) {
    return inputCursors(get()).find(c => c.drafts[id])?.drafts[id];
  }
  function edit(id, raw, result) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const flow = inputCursors(get()).some(c => c.flow);
    actions.input({ id, raw, draft: flow });
    const pending = draft(id);
    if (!flow || !result.ok || !pending || pending.error) return;
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      if (draft(id) === pending) actions.input({ id, raw: pending.raw });
    }, 150));
  }
  function bindReset(root, target) {
    // renderInputs owns per-field resets. Batch its group reset into one reflow.
    const reset = root.querySelector('[data-vx-action="inputs-reset"]');
    if (reset) on(reset, 'click', event => {
      event.stopImmediatePropagation();
      actions.resetInputs(target);
    }, true);
  }
  return { edit, clear, bindReset };
}

/** @param {string} target @param {object} ui */
function targetInputs(target, { ctx, edit, get, whatif }) {
  const list = new Map();
  for (const cursor of inputCursors(get())) {
    for (const input of cursor.list) {
      if (input.target === target && !Object.hasOwn(cursor.locked ?? {}, input.id)) list.set(input.id, input);
    }
  }
  if (!list.size) return null;
  const values = () => {
    const data = Object.create(null);
    for (const cursor of inputCursors(get())) {
      // A target's validate expression may reference inputs on other entities.
      for (const input of cursor.list) {
        if (Object.hasOwn(cursor.locked ?? {}, input.id)) continue;
        data[input.id] = cursor.drafts[input.id]?.raw ?? cursor.inputs[input.id];
      }
    }
    return data;
  };
  const fields = renderInputs([...list.values()], values, ctx, edit);
  whatif.bindReset(fields, target);
  return fields;
}

return { createWhatIf, targetInputs };
})();

// engine/src/ui/tab-item.js
const __vx_126 = (function () {
const { h, icon } = __vx_0;
const { renderRich, renderLabel, dataText } = __vx_7;
const { boundFlow, cursorAt, cursorBasis } = __vx_49;
const { seekStep } = __vx_111;
const { pickText } = __vx_5;
const { dependencies, dependents } = __vx_110;
const { effectiveStatus } = __vx_34;
const { parseRef } = __vx_4;
const { renderBlocks } = __vx_43;
const { renderCode } = __vx_9;
const { renderJson } = __vx_42;
const { statusBadge } = __vx_39;
const { strings } = __vx_11;
const { button } = __vx_44;
const { watchRows } = __vx_116;
const { targetInputs } = __vx_125;

function list(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function labels(cursor, key, id, lang) {
  const seen = new Set();
  const blocks = [];
  for (const step of cursor?.resolution?.steps ?? []) {
    if (step[key] !== id) continue;
    const text = pickText(step.label, lang).s;
    if (seen.has(text)) continue;
    seen.add(text);
    blocks.push({ t: 'h', text: step.label });
  }
  return blocks;
}

/** The shell and VX.describe share the same item description.
 * @param {object} state @param {object} stage */
function describeItem(state, stage) {
  const { doc, selection, lang } = state;
  if (!selection) return null;
  const pane = state.paneKeys.length ? state.focusPane[state.viewId] ?? 0 : 0;
  const cursor = cursorAt(state, state.paneKeys[pane]);
  const view = doc.views.find(v => v.id === state.viewId);
  const basis = cursorBasis(state, cursor);
  if (selection.type !== 'entity') {
    const desc = stage.panes()[state.split ? pane : 0]?.invoke('describe', selection);
    if (desc && selection.type !== 'group') return { ...desc, status: effectiveStatus(desc, doc, basis) ?? 'unknown' };
    return desc ?? null;
  }
  const { id } = selection;
  const entity = doc.entities?.[id] ?? view.nodes?.find(node => node.id === id);
  if (!entity) return null;
  const usage = state.usage.get(id);
  const sections = [];
  for (const [key, value, direction] of [['what', entity.summary], ['does', entity.does], ['why', entity.why],
    ['receives', entity.receives, 'to'], ['produces', entity.produces, 'from']]) {
    const blocks = value ? list(value).map(text => ({ t: 'p', text })) :
      direction ? labels(cursor, direction, id, lang) : [];
    if (blocks.length) sections.push({ title: strings[lang]['item.' + key], blocks });
  }
  for (const [key, closure] of [['depends', dependencies], ['usedby', dependents]]) {
    const chips = [];
    for (const [target, hops] of closure(doc, id)) {
      if (hops === 1 && doc.entities?.[target]) chips.push({ label: doc.entities[target].name, action: target });
    }
    if (chips.length) sections.push({ title: strings[lang]['item.' + key], chips });
  }
  for (const [key, level] of [['details', 4], ['advanced', 5]]) {
    if (entity[key]?.length) sections.push({ title: strings[lang][level === 4 ? 'item.internals' : 'item.advanced'],
      blocks: entity[key], open: view.level === level });
  }
  return { title: entity.name, kind: entity.kind, status: effectiveStatus(entity, doc, basis) ?? 'unknown', note: entity.note,
    refs: entity.refs, sections, where: usage && { views: usage.views, files: usage.files,
      fails: usage.failures.map(f => f.scenarioId),
      steps: usage.steps.map(item => ({ scenario: item.scenarioId, step: item.stepId })) } };
}

function itemTitle(desc, { ctx }) {
  const custom = ctx.doc.legend?.find(item => item.key === desc.kind);
  const word = desc.kind && ctx.t('graph.' + desc.kind);
  const kind = custom?.label ?? desc.kindLabel ?? (word === 'graph.' + desc.kind ? desc.kind : word);
  const glyph = ctx.doc.entities?.[desc.id]?.icon ?? custom?.icon ?? desc.kind ?? 'entity';
  const title = desc.untrusted ? dataText(ctx.tx(desc.title).s, ctx) : renderLabel(desc.title, ctx);
  return h('span', { class: 'vx-item-title' }, icon(glyph), title,
    kind && h('span', { class: 'vx-chip' }, renderLabel(kind, ctx)));
}

function excerpts(refs, ctx) {
  return list(refs).flatMap((ref, i) => {
    const parsed = parseRef(ref);
    const source = ctx.doc.sources?.[parsed?.src];
    if (!source) return [];
    const { lines, src } = parsed;
    const name = source.path ?? source.symbol ?? source.cite?.title ?? src;
    const suffix = lines ? ':' + lines[0] + (lines[1] === lines[0] ? '' : '-' + lines[1]) : '';
    const row = h('details', null, h('summary', { dataset: { vxAction: 'excerpt' } },
      dataText(name + suffix, ctx)), renderCode({ ref }, ctx));
    row.open = i === 0;
    return [row];
  });
}

function appearances(usage, views, state, ui) {
  const { ctx, actions, closeDetails } = ui;
  const { doc } = ctx;
  const links = [];
  const paths = new Map();
  function location(item, failure) {
    const { flowId, scenarioId, stepId } = item;
    const scenario = doc.flows[flowId].scenarios.find(s => s.id === scenarioId);
    const key = flowId + '/' + scenarioId;
    if (!paths.has(key)) {
      const reachable = doc.views.some(view => boundFlow(doc, view) === flowId && (!view.scenario || view.scenario === scenarioId));
      // Resolve once per scenario with the very pick the link will make.
      const cursor = reachable && cursorAt(seekStep(state, { flow: flowId, scenario: scenarioId }));
      const { steps, beatOf } = cursor?.resolution ?? {};
      paths.set(key, steps && new Map(steps.map((s, i) => [s.id, { n: beatOf[i] + 1, label: s.label }])));
    }
    const path = paths.get(key);
    const step = path?.get(stepId);
    const label = step ? step.n + ' · ' + ctx.tx(step.label).s : stepId;
    const title = ctx.tx(scenario.title).s + (label ? ' · ' + label : '');
    const content = h('span', null, failure && icon('error'), renderLabel(scenario.title, ctx),
      label && ' · ', label && dataText(label, ctx));
    if (!path) return content;
    return button('appearance', title, () => {
      closeDetails();
      actions.seekStep({ flow: flowId, scenario: scenarioId, step: stepId });
    }, {}, content);
  }
  for (const item of usage.steps) links.push(location(item, false));
  for (const item of usage.failures) links.push(location(item, true));
  links.push(...views());
  for (const path of usage.files) links.push(dataText(path, ctx));
  return links;
}

function renderSection(section, state, ui) {
  const { ctx, actions } = ui;
  const { selection } = state;
  const title = renderLabel(section.title, ctx);
  if (section.open !== undefined) {
    const key = section.blocks === state.doc.entities?.[selection.id]?.details ? 'details' : 'advanced';
    const details = h('details', null, h('summary', { dataset: { vxAction: key } }, title),
      renderBlocks(section.blocks, ctx, 'entities[' + JSON.stringify(selection.id) + '].' + key));
    details.open = section.open;
    return details;
  }
  const group = h('section', null, h('h3', null, title));
  if (section.blocks) group.append(renderBlocks(section.blocks, ctx));
  if (section.chips) {
    const chips = h('div', { class: 'vx-choices' });
    for (const { label, action } of section.chips) {
      if (selection.type === 'edge' && chips.childElementCount) chips.append(icon('arrow'));
      const activate = typeof action === 'function' ? action : () => actions.select({ sel: action });
      chips.append(button('chip', ctx.tx(label).s, activate, {}, renderLabel(label, ctx)));
    }
    if (selection.type === 'entity') {
      const reverse = section.title === ctx.t('item.usedby');
      chips.append(button('reach', ctx.t(reverse ? 'item.allusers' : 'item.alldeps'), () => actions.showReach(reverse)));
    }
    group.append(chips);
  }
  return group;
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {object} desc */
function tabItem(el, state, ui, desc) {
  const { ctx, actions, cursor, closeDetails } = ui;
  if (!desc) return el.append(h('p', null, ctx.t('item.empty')));
  const { doc, selection, reach } = state;
  const { id, type } = selection;
  const untrusted = type === 'cell' && cursor?.untrusted;
  const note = desc.note && (untrusted ? dataText(ctx.tx(desc.note).s, ctx) : renderRich(desc.note, ctx));
  const entity = type === 'entity' && doc.entities?.[id];
  const usage = state.usage.get(id);
  const jump = view => { closeDetails(); actions.go(view); };
  const views = () => doc.views.filter(v => !v.hidden && usage.views.includes(v.id)).map(v =>
    button('appearance-view', ctx.tx(v.title).s, () => jump(v.id), {}, renderLabel(v.title, ctx)));
  el.append(h('header', null, h('h2', null, itemTitle({ ...desc, id, untrusted }, ui)),
    statusBadge(desc.status, ctx, desc.refs), type !== 'edge' && note,
    entity?.drill && button('drill', ctx.t('item.open'), () => jump(entity.drill))));
  if (usage && entity && !usage.views.includes(state.viewId)) {
    const targets = views();
    if (targets.length) el.append(h('div', { class: 'vx-choices' }, ctx.t('item.absent', { views: '' }), ...targets));
  }
  for (const section of desc.sections ?? []) {
    if (section.open === undefined) el.append(renderSection(section, state, ui));
  }
  if (type === 'edge' && note) el.append(note);
  if (entity) {
    if (reach) el.append(h('div', { class: 'vx-choices' }, ctx.t('item.reach'),
      ...[...reach].map(([target, n]) => h('span', { class: 'vx-chip' },
        renderLabel(doc.entities?.[target]?.name ?? target, ctx), ' ', h('bdi', { dir: 'ltr' }, n)))));
    const watch = watchRows(cursor, ctx, id);
    if (watch.length) el.append(h('h3', null, ctx.t('item.state')), ...watch);
    const fields = targetInputs(id, ui);
    if (fields) el.append(h('h3', null, ctx.t('item.controls')), fields);
    for (const tag of entity.tags ?? []) el.append(h('span', { class: 'vx-chip' }, dataText(tag, ctx)));
    for (const path of entity.files ?? []) el.append(h('div', null, dataText(path, ctx)));
    if (usage) {
      const links = appearances(usage, views, state, ui);
      if (links.length) el.append(h('h3', null, ctx.t('item.elsewhere')), h('div', { class: 'vx-choices' }, ...links));
    }
  }
  for (const section of desc.sections ?? []) {
    if (section.open !== undefined) el.append(renderSection(section, state, ui));
  }
  for (const item of desc.data ?? []) el.append(renderJson(item, ctx, { untrusted }));
  for (const { label, action } of desc.actions ?? []) el.append(button('item-action', ctx.tx(label).s, action));
  const code = excerpts(desc.refs, ctx);
  if (code.length) el.append(h('h3', null, ctx.t('item.code')), ...code);
}

return { describeItem, itemTitle, tabItem };
})();

// engine/src/ui/details.js
const __vx_127 = (function () {
const { h, icon, on } = __vx_0;
const { saveFocus } = __vx_1;
const { cursorAt, cursorBasis } = __vx_49;
const { renderLabel } = __vx_7;
const { button } = __vx_44;
const { tabDoc } = __vx_124;
const { tabStep } = __vx_116;
const { describeItem, tabItem } = __vx_126;

function renderPanels(el, tab, pane, ctx, builtins = []) {
  const panels = (pane?.invoke('panels') ?? []).filter(panel => panel.tab === tab);
  const removed = new Set(panels.flatMap(panel => panel.replaces ?? []));
  const sections = [...builtins.filter(panel => !removed.has(panel.id)), ...panels];
  for (const panel of sections.sort((a, b) => a.order - b.order)) {
    const body = h('div');
    panel.render(body, ctx);
    if (body.hasChildNodes()) el.append(h('section', { dataset: { vxPanel: panel.id } },
      panel.title && h('h3', null, renderLabel(panel.title, ctx)), body));
  }
}

// Use live stage geometry after a reveal. Most views rebuild their nodes on
// selection, so a reference to the original event target can already be stale.
function createDetails(card, ui) {
  const { ctx, stage, actions, get, header } = ui;
  const body = h('div', { class: 'vx-detail-body' });
  const close = button('close-details', ctx.t('help.close'), actions.closeDetails, {}, icon('close'));
  card.append(close, body);
  const targets = '[data-vx-node],[data-vx-edge],[data-vx-group],[data-vx-cell],[data-vx-point],[data-vx-file]';
  let restore, opener, point, clicked;
  on(stage.el, 'click', e => {
    clicked = e.target.closest(targets);
    point = e.detail ? { x: e.clientX, y: e.clientY } : null;
  }, true);

  function anchor() {
    const { selection, details } = get();
    if (!selection || details.tab !== 'item') return opener?.isConnected && opener.getBoundingClientRect();
    const keys = { group: 'vxGroup', edge: 'vxEdge', cell: 'vxCell', point: 'vxPoint', file: 'vxFile' };
    const key = keys[selection.type] ?? 'vxNode';
    if (clicked?.isConnected && clicked.dataset[key] === selection.id) return clicked.getBoundingClientRect();
    const nodes = stage.el.querySelectorAll(targets);
    const item = [...nodes].find(el => el.dataset[key] === selection.id && !el.closest('[inert], .vg-sizing') &&
      el.getClientRects().length);
    if (item) return item.getBoundingClientRect();
    if (point) return { left: point.x, right: point.x, top: point.y, height: 0 };
    return stage.el.getBoundingClientRect();
  }
  function place() {
    if (card.hidden || ui.phone) return;
    const rect = anchor() || stage.el.getBoundingClientRect();
    const width = card.offsetWidth, height = card.offsetHeight;
    const right = rect.right + 12;
    const left = rect.left - width - 12;
    const x = right + width < innerWidth - 12 ? right : left >= 12 ? left :
      rect.left < innerWidth / 2 ? innerWidth - width - 12 : 12;
    const y = Math.min(rect.top + rect.height / 2 - height / 2, innerHeight - height - 12);
    card.style.left = Math.max(12, x) + 'px';
    card.style.top = Math.max(header.offsetHeight + 8, y) + 'px';
  }
  on(window, 'resize', place);
  on(document, 'scroll', place, { capture: true, passive: true });
  const size = new ResizeObserver(place);
  size.observe(card);

  return function update(state, old, player) {
    const { open, tab } = state.details;
    if (!open || (tab === 'step' && !player)) {
      if (!card.hidden) {
        const focused = card.contains(document.activeElement);
        card.hidden = true;
        body.replaceChildren();
        if (focused) restore?.();
        clicked = point = null;
      }
      return;
    }
    const opening = card.hidden;
    const changed = opening || old?.details.tab !== tab || old?.selection !== state.selection;
    if (!changed && old.lang === state.lang && old.theme === state.theme && old.cursors === state.cursors &&
        old.focusPane === state.focusPane && old.focusStep === state.focusStep && old.reach === state.reach) return;
    if (opening) {
      opener = document.activeElement;
      restore = saveFocus(stage.el.firstElementChild);
    }
    const paneIndex = state.paneKeys.length ? state.focusPane[state.viewId] ?? 0 : 0;
    const pane = stage.panes()[state.split ? paneIndex : 0];
    const cursor = cursorAt(state, state.paneKeys[paneIndex]);
    const view = state.doc.views.find(v => v.id === state.viewId);
    const basis = tab === 'doc' ? ctx.basis : cursorBasis(state, cursor);
    const desc = tab === 'item' && describeItem(state, stage);
    const enclosing = tab === 'doc' ? basis : desc?.status;
    const detail = { ...ui, cursor, view, basis, ctx: { ...ctx, basis, evidence: enclosing ?? ctx.evidence } };
    const opened = changed ? [] : [...body.querySelectorAll('details')].map(item => item.open);
    card.hidden = false;
    card.dataset.vxDetails = tab;
    card.setAttribute('aria-label', ctx.t(tab === 'step' ? 'story.step' : 'tab.' + tab));
    close.title = ctx.t('help.close');
    close.setAttribute('aria-label', close.title);
    body.replaceChildren();
    const panels = builtins => renderPanels(body, tab, pane, detail.ctx, builtins);
    if (tab === 'doc') tabDoc(body, state, detail, panels);
    if (tab === 'item') tabItem(body, state, detail, desc);
    if (tab === 'step') tabStep(body, state, detail, panels);
    if (!body.hasChildNodes()) body.append(h('p', null, ctx.t('empty.view')));
    body.querySelectorAll('details').forEach((item, i) => { if (i < opened.length) item.open = opened[i]; });
    if (changed) body.scrollTop = 0;
    place();
    if (opening) close.focus({ preventScroll: true });
  };
}

return { createDetails };
})();

// engine/src/ui/search.js
const __vx_128 = (function () {
const { h, icon, on } = __vx_0;
const { pickText } = __vx_5;
const { dataText } = __vx_7;
const { button } = __vx_44;

// Keep offsets into the original spelling for highlights across removed marks.
function folded(text) {
  let value = '';
  const offsets = [];
  for (let i = 0; i < text.length;) {
    const ch = String.fromCodePoint(text.codePointAt(i));
    const part = ch.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه').replace(/[ـ\u064b-\u0652]/g, '');
    for (let j = 0; j < part.length; j++) offsets.push(i);
    value += part;
    i += ch.length;
  }
  offsets.push(text.length);
  return { value, offsets };
}

/** @param {object} doc @param {string} query @param {string} [lang] */
function searchResults(doc, query, lang = doc.meta.lang) {
  const needle = folded(query.trim()).value;
  const results = [];
  function add(type, id, title, aliases = []) {
    const names = [lang, lang === 'en' ? 'ar' : 'en'].map(l => pickText(title, l).s.replace(/`([^`]+)`/g, '$1'));
    for (const name of new Set([...names, ...aliases])) {
      const { value, offsets } = folded(name);
      const at = value.indexOf(needle);
      if (at < 0) continue;
      results.push({ type, id, name: names[0], match: name, start: offsets[at], end: offsets[at + needle.length] });
      break;
    }
  }
  for (const [id, entity] of Object.entries(doc.entities ?? {})) add('entity', id, entity.name);
  for (const view of doc.views) if (!view.hidden) add('view', view.id, view.title);
  for (const entry of doc.glossary ?? []) add('term', entry.id ?? entry.term, entry.term, entry.aka);
  return results;
}

/** @param {object} ui */
function search({ ctx, actions, close }) {
  const field = h('input', { type: 'search', dir: 'auto', 'aria-label': ctx.t('top.search'),
    dataset: { vxAction: 'query' } });
  field.placeholder = ctx.t('search.placeholder');
  const list = h('div', { class: 'vx-results' });
  function activate({ type, id }) {
    if (type === 'term') return ctx.actions.showTerm(id);
    close();
    if (type === 'entity') actions.showEntity({ id, origin: 'reader' });
    else actions.go(id);
  }
  function draw() {
    const results = searchResults(ctx.doc, field.value, ctx.lang);
    list.replaceChildren();
    if (!results.length) list.append(h('p', { role: 'status' }, ctx.t('empty.search')));
    for (const result of results) {
      const { type, name, match, start, end } = result;
      const label = h('bdi', { dir: ctx.tx(match).dir }, match.slice(0, start),
        end > start && h('mark', null, match.slice(start, end)), match.slice(end));
      list.append(button('result', name, () => activate(result),
        { dataset: { vxAction: 'result', vxType: type } }, icon(type),
        name !== match && dataText(name, ctx), label));
    }
  }
  on(field, 'input', draw);
  const section = h('section', { class: 'vx-search' }, h('h2', null, ctx.t('top.search')), field, list);
  on(section, 'keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const { code, target } = event;
    if (target === field && (code === 'Enter' || code === 'NumpadEnter')) {
      event.preventDefault();
      list.querySelector('button')?.click();
    } else if (code === 'ArrowDown' || code === 'ArrowUp') {
      event.preventDefault();
      const items = [field, ...list.querySelectorAll('button')];
      items[(items.indexOf(target) + (code === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  draw();
  return section;
}

return { searchResults, search };
})();

// engine/src/ui/help.js
const __vx_129 = (function () {
const { h, icon } = __vx_0;
const { createKeys } = __vx_70;
const { strings } = __vx_11;
const { basisBadge, statusBadge } = __vx_39;

// Probe physical positions through the real dispatcher, including its modifier
// and guided-mode rules. No separate key-to-command mapping lives in Help.
function bindings() {
  const rows = new Map();
  let cap;
  const handlers = Object.create(null);
  for (const action of [...Object.keys(labels), 'level', 'playPause']) {
    handlers[action] = n => {
      const name = action === 'level' ? 'level.' + n : action;
      if (!rows.has(name)) rows.set(name, []);
      rows.get(name).push(cap);
    };
  }
  const keys = createKeys(handlers, { guided: () => true });
  const positions = ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter',
    'PageDown', 'PageUp', 'Home', 'End', 'Escape', 'Tab', 'Backspace', 'Delete', 'Minus', 'Equal',
    'BracketLeft', 'BracketRight', 'Slash', 'Backslash', 'Backquote', 'Quote', 'Period', 'Comma',
    'Semicolon', 'NumpadAdd', 'NumpadSubtract', 'NumpadMultiply', 'NumpadDivide',
    ...[...'0123456789'].map(n => 'Digit' + n), ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c)];
  for (const code of positions) {
    const key = keycaps[code] ?? code.replace(/^(Key|Digit)/, '');
    for (const [prefix, mod] of [['', {}], ['Shift + ', { shiftKey: true }],
      ['Ctrl + ', { ctrlKey: true }], ['Cmd + ', { metaKey: true }]]) {
      cap = prefix + key;
      keys.dispatch({ code, ...mod, preventDefault() {} });
    }
  }
  return rows;
}

const keycaps = {
  ArrowRight: '→', ArrowLeft: '←', Equal: '=', Minus: '-', Slash: '/', BracketLeft: '[', BracketRight: ']',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadEnter: 'Num Enter'
};

const labels = {
  next: 'play.next', prev: 'play.prev', restart: 'play.restart', fit: 'tool.fit', zoomIn: 'tool.zoomin',
  zoomOut: 'tool.zoomout', prevView: 'help.prevView', nextView: 'help.nextView', search: 'top.search',
  help: 'top.help', tour: 'top.tour', language: 'top.lang', theme: 'top.theme', nextStop: 'tour.next',
  prevStop: 'tour.prev', closeOverlay: 'help.close'
};

function edges(ctx) {
  const list = h('div', { class: 'vx-choices' });
  for (const kind of ['flow', 'async', 'return', 'data', 'event', 'dependency', 'contains', 'inherits',
    'implements', 'relation', 'transition', 'temporary']) {
    const head = ['inherits', 'implements'].includes(kind) ? '▷' :
      ['flow', 'data', 'transition'].includes(kind) ? '▶' : ['async', 'return', 'event', 'dependency'].includes(kind) ? '›' : '';
    list.append(h('span', { class: 'vx-chip' }, h('span', { class: 'vx-edge-key', dir: 'ltr' },
      kind === 'contains' && '◇', h('i', { dataset: { vxLineStyle: kind } }), head,
      kind === 'data' && icon('database'), kind === 'event' && 'ϟ', kind === 'temporary' && icon('unknown')),
    ctx.t(kind === 'temporary' ? 'help.temporary' : 'graph.' + kind)));
  }
  return list;
}

/** @param {object} ui */
function help({ ctx, actions, get }) {
  const { t } = ctx;
  const table = h('dl', { class: 'vx-shortcuts' });
  for (const [command, caps] of bindings()) {
    const label = command === 'playPause' ? t('play.play') + ' / ' + t('play.pause') : t(labels[command] ?? command);
    table.append(h('dt', null, label), h('dd', { dir: 'ltr' }, ...caps.map(cap => h('kbd', null, cap))));
  }
  const badges = prefix => Object.keys(strings.en).filter(key => key.startsWith(prefix + '.')).map(key => {
    const value = key.split('.')[1];
    return prefix === 'basis' ? basisBadge(value, ctx) : statusBadge(value, ctx);
  });
  return h('section', { class: 'vx-help' }, h('h2', null, t('help.title')),
    h('label', { class: 'vx-check' }, h('input', { role: 'switch', type: 'checkbox', checked: get().keys,
      dataset: { vxAction: 'keys' }, onchange: e => actions.setKeys(e.target.checked) }), t('help.keys')),
    table, h('p', null, t('help.playback')),
    h('h3', null, t('help.status')), h('div', { class: 'vx-choices' }, ...badges('status')),
    h('h3', null, t('help.basis')), h('div', { class: 'vx-choices' }, ...badges('basis')),
    h('h3', null, t('help.edges')), edges(ctx));
}

return { help };
})();

// engine/src/core/export.js
const __vx_130 = (function () {
const { encodeHash } = __vx_109;

/** @param {Blob} blob @param {string} name */
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}

/** Download the exact embedded document. @param {string} [subject] */
function downloadDocument(subject = 'document') {
  const text = document.getElementById('vx-doc').textContent;
  download(new Blob([text], { type: 'application/json' }), subject + '.vx.json');
}

/** Use the current state even inside the history debounce interval. @param {object} state */
function copyLink(state) {
  return navigator.clipboard.writeText(location.href.split('#')[0] + encodeHash(state));
}

return { download, downloadDocument, copyLink };
})();

// engine/src/ui/export.js
const __vx_131 = (function () {
const { h } = __vx_0;
const { copyLink, download, downloadDocument } = __vx_130;
const { button } = __vx_44;

/** @param {object} ui */
function exportMenu({ ctx, stage, get }) {
  const { doc, t } = ctx;
  const view = doc.views.find(v => v.id === get().viewId);
  const subject = doc.meta.subject ?? 'document';
  const menu = h('section', { class: 'vx-exports' }, h('h2', null, t('top.export')));
  function entry(kind, run) {
    const control = button('export-' + kind, t('export.' + kind), async () => {
      try {
        await run();
        if (kind === 'link') control.replaceChildren(t('code.copied'));
      } catch { control.remove(); }
    });
    menu.append(control);
  }
  const canvas = view.type === 'simulation' && stage.el.querySelector('canvas');
  if (canvas?.toBlob || (canvas && stage.supports('exportImage'))) entry('png', async () => {
    const blob = stage.supports('exportImage') ? await stage.invoke('exportImage') :
      await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (blob) download(blob, subject + '.png');
  });
  const chart = view.type === 'chart' && stage.el.querySelector('svg:not(.vx-icon, .vx-arrow)');
  if (chart && globalThis.XMLSerializer) entry('svg', () => {
    const text = new XMLSerializer().serializeToString(chart);
    download(new Blob([text], { type: 'image/svg+xml' }), subject + '.svg');
  });
  if (navigator.clipboard?.writeText) entry('link', () => copyLink(get()));
  entry('doc', () => downloadDocument(subject));
  return menu;
}

return { exportMenu };
})();

// engine/src/ui/shell.js
const __vx_132 = (function () {
const { h, icon, on } = __vx_0;
const { createI18n } = __vx_114;
const { renderRich, dataText, plainText } = __vx_7;
const { applyTheme } = __vx_83;
const { createKeys } = __vx_70;
const { createHistory } = __vx_109;
const { themes } = __vx_107;
const { cursorAt, cursorBasis, inputCursors, beatItems, playerFor } = __vx_49;
const { createActions } = __vx_111;
const { createPlayback } = __vx_48;
const { liveRegion, saveFocus } = __vx_1;
const { strings } = __vx_11;
const { button, topbar, chapters, frameChapter } = __vx_44;
const { evidenceLabel } = __vx_34;
const { basisBadge, statusBadge } = __vx_39;
const { landing, startActions } = __vx_115;
const { createStory } = __vx_118;
const { createStage } = __vx_119;
const { legend } = __vx_120;
const { caption } = __vx_50;
const { storySetup } = __vx_122;
const { createTransport, stepsList } = __vx_123;
const { renderCode } = __vx_9;
const { createDetails } = __vx_127;
const { describeItem } = __vx_126;
const { search } = __vx_128;
const { help } = __vx_129;
const { exportMenu } = __vx_131;
const { resumeTour } = __vx_117;
const { createWhatIf } = __vx_125;

function dictionary(views) {
  const tables = { ar: Object.create(null), en: Object.create(null) };
  for (const lang of ['ar', 'en']) {
    Object.assign(tables[lang], strings[lang]);
    for (const [name, entry] of Object.entries(views)) {
      for (const [key, value] of Object.entries(entry.strings?.[lang] ?? {})) tables[lang][name + '.' + key] = value;
    }
  }
  return tables;
}

function preserveFocus(root, render) {
  const active = document.activeElement;
  const action = active?.dataset.vxAction;
  const controls = () => [...root.querySelectorAll('[data-vx-action]')].filter(el => el.dataset.vxAction === action);
  const index = action ? controls().indexOf(active) : -1;
  render();
  if (index < 0 || active.isConnected || document.activeElement !== document.body) return;
  const replacement = controls()[index];
  replacement?.focus({ preventScroll: true });
  if (active.selectionStart != null && replacement?.setSelectionRange) {
    replacement.setSelectionRange(active.selectionStart, active.selectionEnd);
  }
}

function shortcuts(ui) {
  const { actions, get } = ui;
  function walk(offset) {
    const state = get();
    const views = state.doc.views.filter(v => !v.hidden);
    const index = views.findIndex(v => v.id === state.viewId);
    return actions.go(views[index + offset]?.id);
  }
  const keymap = {
    playPause: actions.playPause, next: actions.next, prev: actions.prev, restart: actions.restart,
    level: actions.level, prevView: () => walk(-1), nextView: () => walk(1),
    language: ui.language, theme: ui.theme, closeOverlay: ui.close,
    search: () => ui.openOverlay('search'), help: () => ui.openOverlay('help'),
    closeSplit: actions.closeSplit, clearSelection: () => get().selection ? actions.clearSelection() : false,
    tourExit: () => get().tour ? actions.tourExit() : false,
    nextStop: actions.tourNext, prevStop: () => actions.tourGo(get().tour.stop - 1),
    tour: ui.startTour
  };
  for (const name of ['fit', 'zoomIn', 'zoomOut']) keymap[name] = () => {
    if (!ui.stage.supports(name)) return false;
    actions.interrupt();
    ui.stage.invoke(name);
  };
  return createKeys(keymap, { single: get().keys, guided: () => Boolean(get().tour) });
}

// View instances read these live values when drawing selection, sequence
// masks and playback effects. The registry itself is shared with figures.
function shellViews(views, get, ctx, errors) {
  const result = Object.create(null);
  for (const [type, entry] of Object.entries(views)) {
    result[type] = { ...entry, view: { create(host) {
      return entry.view.create({ ...host, fmt: ctx.fmt, errors,
        actions: { ...host.actions, openView: ctx.actions.openView, showTerm: ctx.actions.showTerm,
          openSource: ctx.actions.openSource, seekStep: ctx.actions.seekStep },
        get speed() { return get().speed; },
        get selection() { return get().selection; },
        get pendingPrediction() { return Boolean(get().pending); }
      });
    } } };
  }
  return result;
}

/** @param {HTMLElement} root @param {object} store @param {object} runtime */
function mountShell(root, store, runtime) {
  const { get } = store;
  const { doc } = get();
  const { prefs, errors, motion } = runtime;
  const phone = matchMedia('(width < 760px)');
  const wide = matchMedia('(width >= 1200px)');
  const multiple = doc.views.filter(v => !v.hidden).length > 1;
  const sidebar = h('aside', { class: 'vx-sidebar' });
  const finished = new Set();
  const header = h('div', { class: 'vx-header' });
  const intro = h('div', { class: 'vx-introduction' });
  const panel = h('div', { class: 'vx-settings' });
  const cards = h('div', { class: 'vx-rail' });
  const article = h('div', { class: 'vx-story' }, panel, cards);
  const stageEl = h('div', { class: 'vx-stage' });
  const evidence = h('div', { class: 'vx-evidence' });
  const step = button('step-details', '', () => {
    close();
    actions.openDetails('step');
  }, { 'aria-haspopup': 'dialog' });
  const bar = h('div', { class: 'vx-controls', dir: 'ltr', dataset: { vxPlayback: '' } });
  const figure = h('section', { class: 'vx-figure' }, stageEl, bar);
  const work = h('section', { class: 'vx-work' }, article, figure);
  const run = h('div', { class: 'vx-run' }, work);
  const details = h('aside', { class: 'vx-details', role: 'dialog', hidden: true });
  const live = h('div', { class: 'vx-live' });
  const announce = liveRegion(live);
  const modal = h('dialog', { class: 'vx-dialog' });
  root.className = 'vx-shell';
  root.classList.toggle('vx-multiple', multiple);
  root.replaceChildren(header, ...(multiple ? [sidebar] : []), h('main', null, intro, run), details, live, modal);
  function navigation(state) {
    if (!multiple || !wide.matches) return sidebar.replaceChildren();
    const scroll = sidebar.querySelector('nav')?.scrollTop ?? 0;
    sidebar.replaceChildren(chapters(state, ui));
    sidebar.querySelector('nav').scrollTop = scroll;
    frameChapter(sidebar);
  }
  function complete() {
    const state = get();
    if (finished.has(state.viewId) || state.tour) return;
    finished.add(state.viewId);
    navigation(state);
  }
  const clock = createPlayback(key => actions.advance(key));
  const history = createHistory(store, hash => actions.applyHash(hash));
  const actions = createActions(store, commit);
  let booting = true;
  const whatif = createWhatIf(get, actions);
  const ctx = {
    evidence: evidenceLabel({ doc }),
    get basis() { return cursorBasis(get(), cursorAt(get())); },
    doc, externalLinks: doc.rendered.externalLinks !== false, checks: prefs.checks,
    get lang() { return get().lang; }, get dir() { return get().lang === 'ar' ? 'rtl' : 'ltr'; },
    ...createI18n({ strings: dictionary(runtime.views), getLang: () => get().lang }),
    mountFigure: (el, id, parent) => stage.mountFigure(el, id, parent),
    actions: {
      openView(id) { leavePopup(); closeDetails(); actions.go(id); },
      select(sel) { leavePopup(); actions.showEntity({ id: sel.id, origin: 'auto' }); },
      pickScenario: (flow, scenario) => ctx.actions.seekStep(flow, scenario),
      seekStep(flow, scenario, step) { leavePopup(); closeDetails(); actions.seekStep({ flow, scenario, step }); },
      openSource: ref => popup(renderCode({ ref }, ctx), ctx.t('item.code')),
      showTerm(id) {
        const term = doc.glossary?.find(g => (g.id ?? g.term) === id);
        if (term) popup(h('section', null, h('h2', null, dataText(term.term, ctx)),
          term.aka && dataText(term.aka.join(' · '), ctx), renderRich(term.def, ctx)), term.term);
      }
    }
  };
  const stage = createStage(stageEl, store, { ...runtime, actions, ctx,
    views: shellViews(runtime.views, get, ctx, errors) });
  function playerForTransport() {
    const player = stage.player();
    if (!player?.count) return null;
    if (!get().pending) return player;
    return { ...player, marks: player.marks.map((mark, i) =>
      i > player.pos ? { label: '', outcome: 'neutral' } : mark) };
  }
  function stepsForOverlay(state, player) {
    // Conditional omissions after the playhead would reveal future conditions.
    if (!state.pending) return stepsList(state, player, ui);
    const cursors = new Map(state.cursors);
    for (const key of state.paneKeys.length ? state.paneKeys : [state.cursorKey]) {
      const cursor = cursors.get(key);
      const r = cursor.resolution;
      if (!r?.off.length) continue;
      const off = r.off.filter(step => (r.beatOf[step.after] ?? -1) < player.pos);
      cursors.set(key, { ...cursor, resolution: { ...r, off } });
    }
    return stepsList({ ...state, cursors }, player, ui);
  }
  const ui = {
    actions, get, ctx, stage, header, motion, panel, whatif, edit: whatif.edit, close,
    openPicker, closePicker, startTour, startActions, openOverlay, closeDetails, finished, complete, intro, evidence, showChapter: () => story.show(),
    get phone() { return phone.matches; },
    more: false, options: false,
    get inputsOpen() {
      const state = get();
      return state.overlay === 'inputs' || (state.disclosures[state.viewId] ??
        ['algorithm', 'simulation', 'chart'].includes(cursorAt(state)?.kind));
    },
    theme: () => actions.setTheme(themes[(themes.indexOf(get().theme) + 1) % themes.length]),
    language: () => actions.setLang(get().lang === 'ar' ? 'en' : 'ar')
  };
  function refresh() {
    preserveFocus(root, () => draw(get(), get(), 'ui'));
  }
  Object.assign(actions, {
    more() { ui.more = !ui.more; actions.interrupt(); refresh(); },
    options() { closeDetails(); ui.options = !ui.options; refresh(); },
    disclose(event) {
      if (event.currentTarget.getAttribute('aria-expanded') === 'true') actions.setInputsOpen(false);
      else showInputs();
    },
    openInputs() { story.show(); showInputs(); },
    steps() { openOverlay('steps'); },
    playPause() { return get().playing ? actions.pause() : actions.play(); }
  });
  const transport = createTransport(bar, { actions, ctx, panel, get, stage: { player: playerForTransport },
    get phone() { return phone.matches; }, get options() { return ui.options; } });
  const inspect = createDetails(details, ui);
  const story = createStory(root, run, cards, ui);
  const keys = shortcuts(ui);
  let restoreFocus;

  function showInputs() {
    if (ui.phone) return openOverlay('inputs');
    closeDetails();
    actions.setInputsOpen(true);
  }

  // A reset button, validation message or smaller viewport can make an
  // initially inline form too tall. Never open a modal just by loading a view.
  function fitInputs(requested, wasInline) {
    const fields = panel.querySelector('.vx-input-panel');
    if (!fields || fields.hidden || get().overlay) return;
    const rect = fields.getBoundingClientRect();
    // In a non-sticky view a reader can scroll past the form. Only check
    // its viewport position when opening it, not on an unrelated redraw.
    const inView = requested ? rect.top >= header.offsetHeight && rect.bottom <= innerHeight :
      rect.height <= innerHeight - header.offsetHeight;
    if (!ui.phone && panel.scrollHeight <= panel.clientHeight && panel.scrollWidth <= panel.clientWidth &&
        inView) return;
    if (requested || wasInline) return openOverlay('inputs');
    inputSize.disconnect();
    fields.hidden = true;
    panel.querySelector('[data-vx-action="inputs"]').setAttribute('aria-expanded', 'false');
  }
  const inputSize = new ResizeObserver(() => fitInputs(false, true));

  let picker;
  function openPicker(anchor, menu) {
    closePicker();
    picker = { anchor, menu };
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(innerWidth - 24, Math.max(rect.width, 320));
    menu.style.width = width + 'px';
    menu.style.left = Math.max(12, Math.min(innerWidth - width - 12,
      ctx.dir === 'rtl' ? rect.right - width : rect.left)) + 'px';
    menu.hidden = false;
    const above = rect.top - 20;
    const below = innerHeight - rect.bottom - 20;
    const flip = below < menu.scrollHeight && above > below;
    menu.style.maxHeight = Math.max(144, flip ? above : below) + 'px';
    menu.style.top = Math.max(12, Math.min(innerHeight - menu.offsetHeight - 12,
      flip ? rect.top - menu.offsetHeight - 8 : rect.bottom + 8)) + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    const selected = menu.querySelector('[aria-pressed="true"]');
    selected?.focus({ preventScroll: true });
    if (selected) menu.scrollTop = selected.offsetTop - menu.clientHeight / 2;
  }
  function closePicker(restore = false) {
    if (!picker) return false;
    const { anchor, menu } = picker;
    picker = null;
    menu.hidden = true;
    anchor.setAttribute('aria-expanded', 'false');
    if (restore) anchor.focus({ preventScroll: true });
    return true;
  }
  function outsidePicker(event) {
    if (picker && !picker.menu.contains(event.target) && !picker.anchor.contains(event.target)) closePicker();
  }
  on(document, 'click', outsidePicker, true);
  on(document, 'focusin', outsidePicker);
  on(window, 'scroll', () => closePicker(), { passive: true });
  on(window, 'resize', () => closePicker());

  function closeDetails() {
    return actions.closeDetails();
  }

  function openOverlay(name) {
    if (ui.more) {
      ui.more = false;
      refresh();
      header.querySelector('[data-vx-action="more"]').focus();
    }
    closeDetails();
    actions.setOverlay(name);
  }

  function startTour(fromStart) {
    if (ui.more) { ui.more = false; refresh(); }
    closeDetails();
    if (fromStart !== true && get().tour) return actions.tourExit();
    if (!get().stops.length) return false;
    if (fromStart !== true && get().lastTour?.stop > 1) return openOverlay('resume');
    return actions.tourStart();
  }

  function popup(content, label) {
    if (!modal.open) {
      restoreFocus = saveFocus(stageEl.firstElementChild);
      actions.interrupt();
    }
    const inputs = get().overlay === 'inputs';
    modal.classList.toggle('vx-sheet', inputs || ['chapters', 'intro'].includes(get().overlay));
    modal.classList.toggle('vx-setup', inputs);
    if (inputs) {
      const recap = document.activeElement?.matches('[data-vx-action="change-inputs"]');
      restoreFocus = () => {
        const source = recap && cards.querySelector('[data-vx-action="change-inputs"]');
        (source || panel.querySelector('[data-vx-action="inputs"]'))?.focus({ preventScroll: true });
      };
    }
    modal.setAttribute('aria-label', label);
    modal.replaceChildren(button('close', ctx.t('help.close'), close, {}, icon('close')), content);
    if (!modal.open) modal.showModal();
    (modal.querySelector('[type="search"]') ?? modal.firstElementChild).focus();
  }
  function leavePopup() {
    if (!modal.open) return;
    if (get().overlay) actions.setOverlay(null);
    else modal.close();
  }
  function close() {
    if (modal.open) {
      leavePopup();
      return true;
    } else if (ui.more) {
      ui.more = false;
      refresh();
      header.querySelector('[data-vx-action="more"]').focus();
      return true;
    }
    else if (closePicker(true)) return true;
    else if (ui.options) {
      ui.options = false;
      refresh();
      bar.querySelector('[data-vx-action="options"]').focus({ preventScroll: true });
      return true;
    }
    return get().details.open ? closeDetails() : false;
  }

  function draw(state, old, name) {
    const viewChanged = !old || old.viewId !== state.viewId || old.split !== state.split;
    const language = !old || old.lang !== state.lang;
    const theme = !old || old.theme !== state.theme;
    if (language) {
      document.documentElement.lang = state.lang;
      document.documentElement.dir = ctx.dir;
      document.title = ctx.tx(doc.meta.title).s;
    }
    if (theme) applyTheme(state.theme);
    const cursor = cursorAt(state);
    const playerChanged = viewChanged || Boolean(playerFor(state)) !== Boolean(playerFor(old));
    const path = playerChanged || language || name === 'restore' || inputCursors(state).some(c => {
      const before = old.cursors.get(c.key);
      return c.resolution !== before?.resolution || c.items !== before?.items || c.inputs !== before?.inputs;
    });
    const content = path || Boolean(state.tour) !== Boolean(old.tour) || old.pending !== state.pending;
    const inputSheet = state.overlay === 'inputs';
    const rebuild = content || theme || name === 'ui' || name === 'input' || name === 'resetInputs' ||
      inputSheet !== (old?.overlay === 'inputs') ||
      state.disclosures !== old.disclosures;
    const wasInline = rebuild && !viewChanged && !!panel.querySelector('.vx-input-panel:not([hidden])');
    if (viewChanged) {
      ui.options = false;
      ui.more = false;
    }
    if (language || theme) ui.more = false;
    if (language) {
      const open = intro.querySelector('details')?.open;
      intro.replaceChildren(landing(state, ui));
      if (open) intro.querySelector('details').open = true;
    }
    if (viewChanged || language || theme || name === 'ui' || Boolean(state.tour) !== Boolean(old.tour)) {
      header.replaceChildren(topbar(state, ui));
      navigation(state);
    }
    if (rebuild) {
      const badge = doc.meta.basis ? basisBadge(ctx.evidence, ctx) : statusBadge(ctx.evidence, ctx);
      evidence.replaceChildren(...(badge ? [badge] : []));
      closePicker();
      const panelScroll = panel.scrollTop;
      inputSize.disconnect();
      panel.replaceChildren(storySetup(state, ui));
      if (cursor?.kind !== 'algorithm') whatif.bindReset(panel);
      const fields = panel.querySelector('.vx-input-panel');
      if (fields && inputSheet) {
        // Keep the same dialog, scroll position and focus trap across edits.
        const previous = modal.querySelector('.vx-input-panel');
        if (old?.overlay === 'inputs' && previous) {
          const top = previous.querySelector('.vx-action-body').scrollTop;
          previous.replaceWith(fields);
          fields.querySelector('.vx-action-body').scrollTop = top;
        } else popup(h('section', null, h('h2', null, ctx.t('inputs.label')), fields), ctx.t('inputs.label'));
      } else if (fields) {
        inputSize.observe(panel);
        inputSize.observe(fields);
      }
      panel.scrollTop = name === 'setInputsOpen' || viewChanged ? 0 : panelScroll;
      step.title = ctx.t('story.step');
      step.setAttribute('aria-label', step.title);
      step.replaceChildren(icon('info'), step.title);
    }
    root.dataset.vxGuided = String(Boolean(state.tour));
    const reading = Boolean(playerFor(state));
    work.classList.toggle('vx-reading', reading);
    work.classList.toggle('vx-graph', doc.views.find(v => v.id === state.viewId).type === 'graph');
    work.classList.toggle('vx-prose', !playerFor(state) && doc.views.find(v => v.id === state.viewId).type === 'notes');
    stage.update(state, old, name === 'showEntity' ? 'select' : name);
    if (Boolean(state.pending) !== Boolean(old?.pending) && !viewChanged) {
      for (const pane of stage.panes()) pane.invoke('update', new Set(['focus']));
    }
    if (state.selection && name === 'seekStep') {
      for (const pane of stage.panes()) pane.invoke('reveal', state.selection.id);
    }
    const player = playerForTransport();
    transport(state, player, rebuild);
    const options = bar.querySelector('.vx-options');
    const tools = legend(state, ui);
    root.querySelector('.vx-view-options')?.remove();
    if (player) {
      options.dir = ctx.dir;
      if (step.parentElement !== options) options.append(step);
    }
    if (tools.childElementCount) (player ? options : header.querySelector('.vx-menu')).append(tools);
    if (state.pending) {
      for (const pin of bar.querySelectorAll('.vx-marker')) pin.hidden = true;
    }
    story.update(state, old, name, player, content);
    if (state.split) for (const pane of stage.panes()) {
      pane.caption.replaceChildren();
      if (!state.tour) pane.caption.append(caption(state, cursorAt(state, pane.key), { ...ui, ctx: pane.ctx }));
    }
    if (player && !state.paneKeys.length && cursor.pos !== (old && cursorAt(old)?.pos) && name !== 'advance') {
      const label = beatItems(cursor).map(item => ctx.tx(item.label ?? item.title ?? item.text).s).join(' · ');
      const announcement = cursor.untrusted ? plainText(label, true) : label;
      announce((cursor.pos + 1) + ' / ' + player.count + ' ' + announcement, { playing: !!state.playing });
    }
    inspect(state, old, player);
    if (state.overlay !== old?.overlay) {
      switch (state.overlay) {
        case 'inputs': break;
        case 'chapters':
          popup(chapters(state, ui, true), ctx.t('story.chapters'));
          frameChapter(modal);
          modal.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
          break;
        case 'intro': popup(landing(state, ui), ctx.t('start.title')); break;
        case 'steps': if (player) popup(stepsForOverlay(state, player), ctx.t('play.steps')); break;
        case 'search': popup(search(ui), ctx.t('top.search')); break;
        case 'help': popup(help(ui), ctx.t('help.title')); break;
        case 'export': popup(exportMenu(ui), ctx.t('top.export')); break;
        case 'resume': popup(resumeTour(ui), ctx.t('top.tour')); break;
        default: if (modal.open) modal.close();
      }
    }
    keys.setSingle(state.keys);
    clock.sync(player, state);
    if (rebuild && !inputSheet) fitInputs(name === 'setInputsOpen', wasInline);
  }

  function commit(state, old, name) {
    if (booting) return;
    if (name === 'visit') story.saveScroll();
    const field = { setLang: 'lang', setTheme: 'theme', setPredict: 'predict', setKeys: 'keys' }[name];
    if (field) prefs.persist(field, state[field]);
    if (state.motion !== old?.motion) {
      root.dataset.vxMotion = state.motion;
      motion.setInstant(state.motion === 'instant');
    }
    if (state.cursorKey !== old?.cursorKey || name === 'applyHash' || name === 'restore') {
      whatif.clear();
    }
    for (const cursor of inputCursors(state)) {
      if (!cursor.resolution || cursor.resolution === old?.cursors.get(cursor.key)?.resolution) continue;
      for (const { code, path, message } of cursor.resolution.errors) errors.push({ source: 'template', code, path, message });
    }
    const draft = name === 'input' && inputCursors(state).every(c => c.inputs === old.cursors.get(c.key)?.inputs);
    if (draft && cursorAt(state)?.kind === 'flow' && document.activeElement?.dataset.vxInput) return;
    preserveFocus(root, () => draw(state, old, name));
    if (old && !draft && name !== 'restore') history(state, old, name);
  }

  on(document, 'keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    if (modal.open) {
      if (event.code === 'Escape') { event.preventDefault(); close(); }
      if (event.code === 'Tab') {
        const controls = [...modal.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href], summary')]
          .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      return;
    }
    const menu = event.target.closest?.('.vx-menu');
    if (menu && ['ArrowDown', 'ArrowUp'].includes(event.code) && !event.target.matches('select,input')) {
      const items = [...menu.querySelectorAll('button:enabled')].filter(el => el.getClientRects().length);
      const next = items.indexOf(document.activeElement) + (event.code === 'ArrowDown' ? 1 : -1);
      items[(next + items.length) % items.length]?.focus();
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape' && get().details.open) {
      event.preventDefault();
      closeDetails();
      return;
    }
    keys.dispatch(event);
  });
  on(stageEl, 'click', event => {
    const control = event.target.closest('[data-vx-action]');
    if (control && !['entity', 'view', 'scenario', 'step', 'input'].includes(control.dataset.vxAction)) {
      actions.interrupt();
    }
  });
  on(document, 'visibilitychange', () => { if (document.hidden) actions.interrupt(); });
  on(modal, 'cancel', event => { event.preventDefault(); close(); });
  on(modal, 'close', () => {
    if (!modal.open) {
      modal.classList.remove('vx-setup');
      modal.replaceChildren();
      restoreFocus?.();
    }
  });
  on(document, 'click', event => {
    if (modal.open) return;
    if (get().details.open && !details.contains(event.target)) closeDetails();
    if (ui.more && !header.contains(event.target)) {
      ui.more = false;
      header.querySelector('.vx-menu').hidden = true;
      header.querySelector('[data-vx-action="more"]').setAttribute('aria-expanded', 'false');
    }
    if (ui.options && !event.target.closest('.vx-options, [data-vx-action="options"]')) {
      ui.options = false;
      bar.querySelector('.vx-options').hidden = true;
      bar.querySelector('[data-vx-action="options"]').setAttribute('aria-expanded', 'false');
    }
  }, true);
  on(root, 'click', event => {
    if (event.target.closest('[data-vx-action="graph-fit"]')) close();
  });
  on(phone, 'change', refresh);
  on(wide, 'change', () => {
    if (get().overlay === 'chapters') close();
    navigation(get());
  });
  on(globalThis, 'resize', () => {
    frameChapter(sidebar);
    stage.resize();
  });
  on(modal, 'click', event => {
    if (event.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
  });
  window.history.scrollRestoration = 'manual';
  booting = false;
  commit(get(), null, 'boot');
  return { actions, stage, ctx, describe: () => describeItem(get(), stage) };
}

return { mountShell };
})();

// engine/src/main.js
const __vx_133 = (function () {
const { VIEWS, SCHEMAS, TRACERS } = __vx_101;
const { normalize } = __vx_47;
const { validate } = __vx_103;
const { createSandboxPolicy, createSandbox } = __vx_104;
const { createStore } = __vx_105;
const { createMeasure } = __vx_45;
const { createMotion } = __vx_106;
const { createPrefs } = __vx_107;
const { decodeHash } = __vx_109;
const { initialState } = __vx_111;
const { publicApi } = __vx_113;
const { mountShell } = __vx_132;
const { documentError } = __vx_12;

function codeFiles(doc) {
  const files = [];
  for (const view of doc.views) {
    const file = (view.tracer ?? view.model ?? view.code)?.file;
    if (!file) continue;
    const surface = view.tracer ? 'tracer' : view.model ? 'model' : 'view';
    files.push({ id: file, surface, code: doc.rendered.code?.[file] });
  }
  return files;
}

async function boot() {
  const root = document.getElementById('vx-root');
  root.querySelector('p')?.remove();
  const errors = [];
  const report = reason => errors.push({ source: 'page', message: String(reason?.message ?? reason) });
  globalThis.addEventListener('error', event => report(event.error ?? event.message));
  globalThis.addEventListener('unhandledrejection', event => report(event.reason));

  const policy = createSandboxPolicy();
  let doc, findings;
  try {
    if (globalThis.trustedTypes && !policy) throw new Error('Trusted Types policy vx unavailable');
    const raw = JSON.parse(document.getElementById('vx-doc').textContent);
    if (raw?.vx > 1) {
      documentError(root, [{ code: 'E001', path: 'vx', message: 'Unsupported document version' }]);
      return;
    }
    doc = normalize(raw, SCHEMAS);
    findings = validate(doc, SCHEMAS, { schema: 'resolved' });
  } catch (error) {
    documentError(root, [{ code: 'E005', path: '$', message: error.message }]);
    return;
  }
  if (findings.some(f => f.severity === 'error')) {
    documentError(root, findings);
    return;
  }

  const prefs = createPrefs(doc);
  const hash = decodeHash(location.hash, doc, { tracers: TRACERS });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = createStore(initialState(doc, prefs.stored, hash, { findings, reduced, tracers: TRACERS }));
  let shell;
  const measure = createMeasure(() => shell?.stage.resize());
  await measure.ready;
  const sandbox = createSandbox({ files: codeFiles(doc), policy,
    onError: error => errors.push({ ...error, view: store.get().viewId }) });
  const runtime = { views: VIEWS, motion: createMotion(), sandbox, errors, prefs, measure };
  shell = mountShell(root, store, runtime);
  globalThis.VX = publicApi(store, { ...runtime, ...shell });
}

boot();

return {};
})();
})();
