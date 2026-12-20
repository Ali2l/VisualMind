import { h } from '../core/dom.js';
import { dataText, renderLabel, sentence } from '../core/rich.js';
import { beatItems } from '../core/cursors.js';
import { effectiveStatus } from '../shared/evidence.js';
import { expandScenario } from '../shared/flow.js';
import { overlay } from '../shared/inputs.js';
import { renderBlocks } from './blocks.js';
import { itemBadge } from './status.js';
import { renderJson } from './json-view.js';
import { renderCode } from './code-view.js';
import { button } from './topbar.js';

function valueText(value) {
  return value === undefined ? '—' : JSON.stringify(value);
}

// Substitute variable tokens only, leaving strings, properties and calls intact.
function substitute(expr, scope) {
  return expr.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[a-zA-Z_]\w*/g, (word, offset) => {
    if (!Object.hasOwn(scope, word) || /\.\s*$/.test(expr.slice(0, offset)) ||
        /^\s*\(/.test(expr.slice(offset + word.length))) return word;
    return valueText(scope[word]);
  });
}

/** @param {object} cursor @param {object} ctx @param {string} [at] */
export function watchRows(cursor, ctx, at) {
  if (!cursor?.resolution) return [];
  const { resolution, pos, flow } = cursor;
  const now = resolution.states[pos] ?? resolution.initial;
  const before = resolution.states[pos - 1] ?? resolution.initial;
  return (flow.watch ?? []).filter(v => !at || v.at === at).map(({ id, label, type, unit }) => {
    const changed = now.changed.includes(id);
    return h('div', { class: 'vx-watch', dataset: { vxChanged: changed } },
      renderLabel(label ?? id, ctx), type && h('span', { class: 'vx-chip', dir: 'ltr' }, type),
      changed && h('s', { dir: 'ltr' }, dataText(valueText(before.watch[id]), ctx)),
      h('bdi', { dir: 'ltr' }, dataText(valueText(now.watch[id]), ctx), unit && ' ', unit));
  });
}

function payload(step, cursor, { ctx, actions }) {
  const { resolution } = cursor;
  const columns = h('div', { class: 'vx-snapshots' });
  for (const slot of ['data', 'in', 'out']) {
    if (!Object.hasOwn(step, slot)) continue;
    const base = step.base[slot];
    const i = base ? resolution.steps.findIndex(s => s.id === base.stepId) : -1;
    const prior = resolution.steps[i];
    const cell = h('div');
    if (prior) {
      const pos = resolution.beatOf[i];
      const params = { n: pos + 1, label: ctx.tx(prior.label).s };
      cell.append(button('base', ctx.t('data.base', params), () => {
        actions.seek(pos);
        actions.setStep(prior.id);
      }, { class: 'vx-link' }, sentence('data.base', params, ctx)));
    }
    cell.append(renderJson({ value: step[slot], format: step.format, marks: step.marks,
      title: slot === 'data' ? undefined : ctx.t(slot === 'in' ? 'data.input' : 'data.output'),
      before: prior && prior[base.slot] }, ctx));
    columns.append(cell);
  }
  return columns.childElementCount ? columns : null;
}

function calculations(step, raw, cursor, before, after, ctx) {
  const groups = [];
  function add(item, scope) {
    const { label, expr, show, value, unit } = item;
    groups.push(h('div', { class: 'vx-calculation', dir: 'ltr' },
      label && renderLabel(label, ctx), h('code', { dir: 'ltr' }, expr ?? show),
      expr && h('code', { dir: 'ltr' }, substitute(expr, scope)),
      h('output', { dir: 'ltr' }, dataText(valueText(value), ctx), unit && ' ', unit)));
  }
  for (const calc of step.calc ?? []) add(calc, after);
  for (const [id, value] of Object.entries(raw.set ?? {})) {
    if (typeof value !== 'string' || !/^\{\{(?!.*\}\}.*\{\{).+\}\}$/s.test(value)) continue;
    const variable = cursor.flow.watch?.find(v => v.id === id);
    add({ label: variable?.label ?? id, expr: value.slice(2, -2).trim(), value: step.set[id], unit: variable?.unit }, before);
  }
  return groups;
}

// Steps in a parallel beat still write in order. A set expression sees the
// previous scope, whereas a calc sees the result of this step's writes.
export function stepScopes(cursor, items, step) {
  const { resolution, pos } = cursor;
  const scope = overlay(cursor.inputs, (resolution.states[pos - 1] ?? resolution.initial).watch);
  const watch = resolution.states[pos].watch;
  for (const item of items) {
    const before = overlay(scope);
    for (const id of Object.keys(item.set ?? {})) if (Object.hasOwn(watch, id)) scope[id] = watch[id];
    for (const id of item.unset ?? []) delete scope[id];
    if (item === step) return { before, after: scope };
  }
}

function blocksPath(cursor, step) {
  for (const [n, s] of cursor.flow.scenarios.entries()) {
    const i = s.steps.findIndex(item => item.id === step.id);
    if (i >= 0) return 'flows[' + JSON.stringify(cursor.flowId) + '].scenarios[' + n + '].steps[' + i + '].blocks';
  }
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {Function} panels */
export function tabStep(el, state, ui, panels) {
  const { ctx, cursor, actions } = ui;
  if (state.paneKeys.length) {
    el.append(h('div', { class: 'vx-choices' }, ...state.paneKeys.map((key, i) => {
      const pane = state.cursors.get(key);
      const scenario = pane.flow?.scenarios.find(s => s.id === pane.scenarioId);
      const def = ui.view.panes?.[Number(key.split('#')[1])];
      const title = def?.title ?? scenario?.title ?? pane.view.title;
      return button('pane', ctx.tx(title).s, () => actions.setFocusPane(i),
        { 'aria-pressed': key === cursor.key, dataset: { vxAction: 'pane', vxHue: def?.hue ?? (i ? 'purple' : 'blue') } },
        renderLabel(title, ctx));
    })));
  }
  if (!cursor?.flow) return panels();
  const items = beatItems(cursor);
  const step = items.find(s => s.id === state.focusStep) ?? items[0];
  const builtins = [];
  function add(id, order, content) {
    builtins.push({ id, order, render: section => section.append(...content) });
  }
  if (step) {
    const raw = expandScenario(cursor.flow, cursor.scenarioId).steps.find(s => s.id === step.id);
    const { before, after } = stepScopes(cursor, items, step);
    const status = effectiveStatus(step, ctx.doc, ctx.basis);
    const badge = itemBadge(status, ctx, step.refs);
    if (badge) add('evidence', 15, [badge]);
    if (items.length > 1) add('switcher', 10, [h('div', { class: 'vx-choices' }, ...items.map(item =>
      button('focus-step', ctx.tx(item.label).s, () => actions.setStep(item.id),
        { 'aria-pressed': step === item }, dataText(ctx.tx(item.label).s, ctx))))]);
    if (step.when) add('condition', 20, [h('code', { dir: 'ltr' }, step.when), ' · ',
      h('code', { dir: 'ltr' }, substitute(step.when, cursor.inputs))]);
    const data = payload(step, cursor, ui);
    if (data) add('data', 30, [data]);
    add('calc', 40, calculations(step, raw, cursor, before, after, ctx));
    add('code', 60, (step.refs ?? []).map(ref => renderCode({ ref }, ctx, { compact: true })));
    if (step.blocks) add('blocks', 70, [renderBlocks(step.blocks,
      { ...ctx, evidence: status ?? ctx.evidence }, blocksPath(cursor, step))]);
  }
  add('watch', 50, watchRows(cursor, ctx));
  panels(builtins);
}
