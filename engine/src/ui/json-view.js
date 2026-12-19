import { h, icon } from '../core/dom.js';
import { dataText, plainText, renderLabel, renderRich, sentence } from '../core/rich.js';
import { diffJson } from '../shared/jsondiff.js';
import { getPath } from '../shared/jsonpath.js';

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
export function jsonModel(value, { marks, before, original, expanded, limits } = {}) {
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
export function renderJsonModel(model, ctx, options) {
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
export function renderJson(block, ctx, { original = false, untrusted = false } = {}) {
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
