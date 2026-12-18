import { svg } from '../../core/dom.js';
import { plainText } from '../../core/rich.js';
import { tickLabel } from './model.js';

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
export function legendKey(s, i) {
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
export function plot(model, host, size) {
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
