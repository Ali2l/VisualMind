import { h, icon } from '../core/dom.js';
import { dataText, renderLabel, renderRich, sentence, plainText } from '../core/rich.js';
import { inputCursors } from '../core/cursors.js';
import { checkedValues } from '../core/hash.js';
import { defaultsOf } from '../shared/inputs.js';
import { beatOfStep, expandScenario } from '../shared/flow.js';
import { effectiveBasis } from '../shared/evidence.js';
import { basisBadge, outcomeBadge } from './status.js';
import { renderInputs } from './inputs.js';
import { button } from './topbar.js';

function why(cursor, { ctx, actions }) {
  const match = cursor.resolution.pick;
  if (cursor.mode === 'fixed') return ctx.t('why.fixed');
  if (!match) return null;
  const title = ctx.tx(cursor.flow.scenarios.find(s => s.id === match.scenarioId).title).s;
  if (cursor.mode === 'manual') return h('div', null, sentence('why.manual', { title }, ctx), ' ',
    button('follow', ctx.t('why.follow'), () => actions.followInputs(cursor.key)));
  return sentence(match.because ? 'why.auto' : 'why.auto.plain', { title, because: ctx.tx(match.because).s }, ctx);
}

function scenarios(state, cursor, ui) {
  const { ctx, actions } = ui;
  const { flow, mode, scenarioId, key } = cursor;
  const current = flow.scenarios.find(s => s.id === scenarioId);
  const choices = h('div', { class: 'vx-choices' });
  const strip = h('div', { class: 'vx-path' },
    flow.title && h('strong', null, renderLabel(flow.title, ctx)), choices);
  const fixed = mode === 'fixed';
  const single = flow.scenarios.length === 1;
  const menu = flow.scenarios.length > 4;
  function chip(s, detailed) {
    const view = state.doc.views.find(v => v.id === state.viewId);
    const basis = effectiveBasis(state.doc, { view, flow, scenario: s });
    return button('scenario', ctx.tx(s.title).s, () => actions.pickScenario({ key, scenario: s.id }), {
      title: plainText(ctx.tx(s.desc ?? s.title).s), 'aria-pressed': scenarioId === s.id,
      dataset: { vxAction: 'scenario', vxScenario: s.id }
    }, detailed ? outcomeBadge(s.outcome, ctx) : icon(s.outcome), renderLabel(s.title, ctx),
    detailed && basisBadge(basis, ctx), detailed && s.desc && renderRich(s.desc, ctx));
  }
  if (fixed || single) {
    choices.append(icon(current.outcome), renderLabel(current.title, ctx));
    if (single && !cursor.list.length) return strip;
  } else if (menu) {
    const list = h('div', { class: 'vx-menu', hidden: true }, ...flow.scenarios.map(s => chip(s, true)));
    const toggle = button('scenarios', ctx.tx(current.title).s, () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
    }, { 'aria-expanded': false }, icon(current.outcome), renderLabel(current.title, ctx));
    choices.append(toggle, list);
  } else choices.append(...flow.scenarios.map(s => chip(s, false)));

  const reason = why(cursor, ui);
  if (reason) strip.append(h('div', { class: 'vx-why', dataset: { vxWhy: mode } }, reason));
  const controls = h('div', { class: 'vx-choices' });
  if (current.failure?.step) controls.append(button('failure', ctx.t('strip.failure'), () =>
    actions.seek(beatOfStep(cursor.resolution, expandScenario(flow, scenarioId), current.failure.step))));
  if (!single && !state.paneKeys.length) {
    const others = flow.scenarios.filter(s => s.id !== scenarioId);
    const list = h('div', { class: 'vx-menu', hidden: true }, ...others.map(s =>
      button('compare-with', ctx.tx(s.title).s, () => actions.compareWith({ viewId: state.viewId, scenario: s.id }),
        { dataset: { vxAction: 'compare-with', vxScenario: s.id } }, icon(s.outcome), renderLabel(s.title, ctx))));
    const toggle = button('compare', ctx.t('strip.compare'), () => {
      list.hidden = !list.hidden;
      toggle.setAttribute('aria-expanded', String(!list.hidden));
    }, { 'aria-expanded': false });
    controls.append(toggle, list);
  }
  if (controls.childElementCount) strip.append(controls);
  return strip;
}

function values(state) {
  const data = Object.create(null);
  for (const c of inputCursors(state)) {
    for (const input of c.list) {
      if (Object.hasOwn(c.locked ?? {}, input.id)) continue;
      data[input.id] = c.drafts[input.id] ? c.drafts[input.id].raw : c.inputs[input.id];
    }
  }
  return data;
}

function randomValue(input) {
  const pick = n => Math.floor(Math.random() * n);
  const min = input.min ?? 0;
  const max = input.max ?? min + 100;
  const step = input.step ?? 1;
  const number = () => min + step * pick(1 + Math.floor((max - min) / step));
  switch (input.type) {
    case 'number':
    case 'range': return number();
    case 'select': return input.options[pick(input.options.length)].value;
    case 'toggle': return Boolean(pick(2));
    case 'list': return input.value.map(v => typeof v === 'number' ? number() : v);
    default: return input.value;
  }
}

function randomize(cursor, actions) {
  const raw = Object.create(null);
  for (const input of cursor.list) raw[input.id] = randomValue(input);
  if (cursor.view.algo === 'binary-search') raw.array.sort((a, b) => a - b);
  const values = checkedValues(cursor.list, raw, cursor.inputs);
  actions.setAlgorithmValues({ key: cursor.key, raw: values });
}

/** @param {object} state @param {object} ui */
export function scenarioStrip(state, ui) {
  const { ctx, actions } = ui;
  const strip = h('section', { class: 'vx-strip', dataset: { vxStrip: '' } });
  const panes = inputCursors(state);
  const list = new Map();
  for (const cursor of panes) {
    if (cursor.flow) strip.append(scenarios(state, cursor, ui));
    for (const input of cursor.list) if (!Object.hasOwn(cursor.locked ?? {}, input.id)) list.set(input.id, input);
  }
  if (state.split) strip.append(button('close-split', ctx.t('strip.close'), actions.closeSplit));
  if (!list.size) return strip;
  strip.append(button('inputs', ctx.t('inputs.open', { n: list.size }), actions.disclose,
    { 'aria-expanded': ui.inputsOpen }));
  if (ui.inputsOpen) {
    const cursor = panes[0];
    const panel = h('div', { class: 'vx-input-panel' });
    for (const [n, preset] of (cursor.view?.presets ?? []).entries()) {
      panel.append(button('preset', ctx.tx(preset.label).s, () => actions.applyPreset({ n }),
        { title: ctx.tx(preset.text ?? preset.label).s }, renderLabel(preset.label, ctx)));
    }
    const fields = renderInputs([...list.values()], () => values(ui.get()), ctx, ui.edit);
    panel.append(fields);
    if (cursor.kind === 'algorithm') {
      for (const key of ['graph', 'tree']) {
        if (cursor.inputs[key]) panel.append(dataText(JSON.stringify(cursor.inputs[key]), ctx));
      }
      fields.querySelector('[data-vx-action="inputs-reset"]').replaceWith(
        button('inputs-reset', ctx.t('inputs.reset'), () =>
          actions.setAlgorithmValues({ key: cursor.key, raw: defaultsOf(cursor.list) })));
      panel.append(button('random', ctx.t('inputs.random'), () => randomize(cursor, actions)));
      panel.append(button('apply', ctx.t('inputs.apply'), () => actions.applyInputs(cursor.key),
        { disabled: Object.values(cursor.drafts).some(d => d.error) }));
    }
    strip.append(panel);
  }
  return strip;
}
