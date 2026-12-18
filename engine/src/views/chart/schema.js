import { SHAPES, array, object, enumeration, list, record } from '../../shared/shapes.js';
import { MAX_SERIES, MAX_POINTS, MAX_HEATMAP_SIDE } from '../../shared/caps.js';
import { effectiveBasis } from '../../shared/evidence.js';
import { checkInputs, expression, uniqueIds } from '../custom/inputs.js';
import { pointId } from './model.js';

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

export const schema = {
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
