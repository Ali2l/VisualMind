import * as caps from './caps.js';

export const messages = Object.freeze({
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
export function plain(value) {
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
export function checkFrames(frames, options = {}) {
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

export const colorNames = names('blue purple orange green red cyan gray yellow pink teal text muted line surface accent');
const color = value => typeof value === 'string' && (colorNames.has(value) || /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value));
const fontOptions = new Map([['bold', bool], ['mono', bool]]);
const textOptions = new Map([['align', oneOf('start', 'center', 'end')], ['baseline', oneOf('top', 'middle', 'bottom')]]);
const options = table => value => plain(value) && Object.keys(value).every(k => table.get(k)?.(value[k]));
const points = value => array(value, caps.MAX_POLY_POINTS) &&
  value.every(pair => array(pair, 2) && pair.length === 2 && pair.every(finite));
const text = value => typeof value === 'string' && value.length <= caps.MAX_DRAW_TEXT;

export const operations = new Map([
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
export function checkDisplayList(list) {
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

export const htmlTags = names('div span p ul ol li strong em code pre small h3 h4 br hr table thead tbody tr th td button');
export const svgTags = names('svg g path rect circle ellipse line polyline polygon text tspan title');
export const eventTypes = names('click pointerdown pointermove pointerup pointerenter pointerleave keydown');
export const styleNames = names('color background border border-radius padding margin gap display flex-direction flex-wrap flex align-items justify-content grid-template-columns width height min-width max-width min-height max-height font-size font-weight text-align opacity');
export const svgAttributes = names('viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry dx dy d points transform fill stroke stroke-width stroke-dasharray stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity text-anchor dominant-baseline font-size font-weight');
const handler = new RegExp(`^[A-Za-z][A-Za-z0-9_-]{0,${caps.MAX_HANDLER - 1}}$`);
const token = /^[a-z][a-z0-9-]{0,39}$/;
const unsafe = /url\s*\(|javascript\s*:/i;
const style = val => typeof val === 'string' && val.length <= caps.MAX_STYLE &&
  /^[A-Za-z0-9 #%.,()/+-]+$/.test(val) && !unsafe.test(val);
const scalar = val => typeof val === 'string' || bool(val) || finite(val);
const span = val => Number.isInteger(val) && val >= 1 && val <= caps.MAX_SPAN;

export const attributes = new Map([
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
export const htmlAttributes = new Map([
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
export function checkTree(tree, handlers) {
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
export function visibleText(text) {
  return text.replace(/[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060\u00ad\ufeff\u{e0000}-\u{e007f}]/gu,
    ch => '‹U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '›');
}
