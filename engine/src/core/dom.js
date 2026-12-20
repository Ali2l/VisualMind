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
export function setDomReporter(fn) {
  refused = fn;
}

/**
 * @param {EventTarget} el
 * @param {string} type
 * @param {EventListener} fn
 * @param {AddEventListenerOptions | boolean} [opts]
 * @returns {() => void}
 */
export function on(el, type, fn, opts) {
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
export function h(tag, props, ...children) {
  return build(document.createElement(tag), props, children);
}

/** @param {string} tag @param {object | null} props @param {...unknown} children @returns {SVGElement} */
export function svg(tag, props, ...children) {
  return build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, children);
}

/** @param {Element} el */
export function clear(el) {
  el.replaceChildren();
}

/** @typedef {{text: string} | {tag: string, attrs?: Record<string,string>, children?: MathTree[]}} MathTree */

/** @param {MathTree} tree @returns {MathMLElement | Text | null} */
export function mml(tree) {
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
export function icon(name) {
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
