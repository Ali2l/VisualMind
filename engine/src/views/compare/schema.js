import { SHAPES, object, array, list, record } from '../../shared/shapes.js';
import { MAX_CRITERIA, MAX_PANES, MIN_PANES } from '../../shared/caps.js';
import { detached, viewInfo } from '../../shared/normalize.js';
import { coerceInput, defaultsOf, overlay } from '../../shared/inputs.js';
import { evalExpr, parseExpr } from '../../shared/expr.js';
import { schema as graph } from '../graph/schema.js';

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

export const schema = {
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
