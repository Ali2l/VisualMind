import { h, svg } from '../../core/dom.js';
import { plainText, dataText, renderLabel } from '../../core/rich.js';
import { slots } from './layout.js';

const glyph = { compare: '⇄', swap: '⤨', write: '✎', read: '◉', visited: '✓', sorted: '✓',
  pivot: '◆', min: '⌄', error: '×' };

/** @param {unknown} value */
export function display(value) {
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
export function structureBlock(structure, ctx, cells, draws, activate) {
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
