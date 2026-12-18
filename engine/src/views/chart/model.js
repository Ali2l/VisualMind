import { defaultsOf, overlay } from '../../shared/inputs.js';
import { evalExpr, parseExpr } from '../../shared/expr.js';

const samples = 200;

/** @param {number} series @param {number} index */
export function pointId(series, index) { return 'p' + series + '.' + index; }

/** @param {number} n */
export function tickLabel(n) { return String(Number(n.toPrecision(6))); }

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
export function chartScale(values, axis = {}, zero = false, intervals = 4) {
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
export function chartModel(view, inputs) {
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
