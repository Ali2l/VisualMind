import { SHAPES, object, array, enumeration, list, record } from '../../shared/shapes.js';
import { MAX_LANES, MAX_SPANS, MAX_EVENTS } from '../../shared/caps.js';
import { effectiveBasis } from '../../shared/evidence.js';
import { timelineItems } from './model.js';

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

export const schema = {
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
