import { SHAPES, array, object, list, record } from '../../shared/shapes.js';
import { expandedPaths, expressions } from '../../shared/normalize.js';
import { MAX_STAGES, MAX_LINEAGE } from '../../shared/caps.js';
import { getPath } from '../../shared/jsonpath.js';

/** @param {string} end */
export function lineageEnd(end) {
  const i = end.indexOf(':');
  return i < 0 ? { id: end, path: '' } : { id: end.slice(0, i), path: end.slice(i + 1) };
}

/** @param {object} step */
export function payloadSlot(step) {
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

export const schema = {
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
