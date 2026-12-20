import { h, icon } from '../core/dom.js';
import { dataText, renderLabel, sentence, plainText } from '../core/rich.js';
import { inputCursors } from '../core/cursors.js';
import { checkedValues } from '../core/hash.js';
import { defaultsOf } from '../shared/inputs.js';
import { beatOfStep, expandScenario } from '../shared/flow.js';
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
  const setup = h('div', { class: 'vx-path' });
  const single = flow.scenarios.length === 1;
  const fixed = mode === 'fixed';
  const reason = why(cursor, ui);
  const row = () => [h('span', null, ctx.t('story.scenario')), icon(current.outcome),
    h('b', null, renderLabel(current.title, ctx))];
  function jump() {
    ui.closePicker(true);
    actions.seek(beatOfStep(cursor.resolution, expandScenario(flow, scenarioId), current.failure.step));
  }
  if (fixed || single) {
    if (current.failure?.step) setup.append(button('failure', ctx.t('strip.failure'), jump, {}, icon('failure-pin')));
    if (mode === 'manual' && reason) setup.append(reason);
    if (state.paneKeys.length) setup.append(h('div', { class: 'vx-button vx-picker',
      dataset: { vxOutcome: current.outcome } }, ...row()));
    else if (fixed) setup.append(icon(current.outcome), renderLabel(current.title, ctx));
  } else {
    const menu = h('div', { class: 'vx-menu vx-scenarios', hidden: true, role: 'group',
      'aria-label': ctx.tx(flow.title ?? current.title).s });
    const name = [ctx.t('story.scenario'), ctx.tx(current.title).s, ctx.t('scenario.' + current.outcome)].join(' · ');
    const pick = button('scenarios', name, () => {
      if (!menu.hidden) return ui.closePicker(true);
      actions.interrupt();
      ui.openPicker(pick, menu);
    }, { class: 'vx-button vx-picker', 'aria-expanded': false, dataset: { vxAction: 'scenarios', vxOutcome: current.outcome } },
    ...row(), icon('down'));
    for (const s of flow.scenarios) {
      menu.append(button('scenario', ctx.tx(s.title).s + ' · ' + ctx.t('scenario.' + s.outcome), () => {
        ui.closePicker(true);
        actions.pickScenario({ key, scenario: s.id });
      }, { title: plainText(ctx.tx(s.desc ?? s.title).s), 'aria-pressed': scenarioId === s.id,
        dataset: { vxAction: 'scenario', vxScenario: s.id, vxOutcome: s.outcome } },
      icon(s.outcome), h('span', null, h('b', null, renderLabel(s.title, ctx)),
        h('small', null, ctx.t('scenario.' + s.outcome), s.desc && ' · ', s.desc && renderLabel(s.desc, ctx, cursor.inputs))),
      scenarioId === s.id && icon('check')));
    }
    if (reason) menu.append(h('div', { class: 'vx-why', dataset: { vxWhy: mode } }, reason));
    if (current.failure?.step) menu.append(button('failure', ctx.t('strip.failure'), jump, {}, icon('failure-pin'), ctx.t('strip.failure')));
    if (!state.paneKeys.length) {
      const others = flow.scenarios.filter(s => s.id !== scenarioId);
      const list = h('div', { class: 'vx-compare-choices', hidden: true }, ...others.map(s =>
        button('compare-with', ctx.tx(s.title).s, () => {
          ui.closePicker(true);
          actions.compareWith({ viewId: state.viewId, scenario: s.id });
        }, { dataset: { vxAction: 'compare-with', vxScenario: s.id } }, icon(s.outcome), renderLabel(s.title, ctx))));
      const toggle = button('compare', ctx.t('strip.compare'), () => {
        list.hidden = !list.hidden;
        toggle.setAttribute('aria-expanded', String(!list.hidden));
        if (!list.hidden) menu.scrollTop = menu.scrollHeight;
      }, { 'aria-expanded': false }, icon('compare'), ctx.t('strip.compare'));
      menu.append(toggle, list);
    }
    setup.append(pick, menu);
  }
  return setup;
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
export function storySetup(state, ui) {
  const { ctx, actions } = ui;
  const setup = h('section', { class: 'vx-setup' });
  const panes = inputCursors(state);
  const list = new Map();
  for (const cursor of panes) {
    if (cursor.flow) setup.append(scenarios(state, cursor, ui));
    for (const input of cursor.list) if (!Object.hasOwn(cursor.locked ?? {}, input.id)) list.set(input.id, input);
  }
  if (state.split) setup.append(button('close-split', ctx.t('strip.close'), actions.closeSplit));
  if (!list.size) return setup;
  const card = h('div', { class: 'vx-whatif' });
  setup.append(card);
  card.append(button('inputs', ctx.t('inputs.open', { n: list.size }), actions.disclose,
    { 'aria-expanded': ui.inputsOpen }, ctx.t('inputs.label')));
  if (ui.inputsOpen) {
    const cursor = panes[0];
    const panel = h('div', { class: 'vx-input-panel' });
    const sheet = state.overlay === 'inputs';
    const body = sheet ? h('div', { class: 'vx-action-body' }) : panel;
    if (sheet) panel.append(body);
    for (const [n, preset] of (cursor.view?.presets ?? []).entries()) {
      body.append(button('preset', ctx.tx(preset.label).s, () => actions.applyPreset({ n }),
        { title: ctx.tx(preset.text ?? preset.label).s }, renderLabel(preset.label, ctx)));
    }
    const fields = renderInputs([...list.values()], () => values(ui.get()), ctx, ui.edit);
    body.append(fields);
    const reset = fields.querySelector('[data-vx-action="inputs-reset"]');
    if (cursor.kind === 'algorithm') {
      for (const key of ['graph', 'tree']) {
        if (cursor.inputs[key]) body.append(dataText(JSON.stringify(cursor.inputs[key]), ctx));
      }
      reset.remove();
      panel.append(h('div', { class: 'vx-input-actions' },
        button('inputs-reset', ctx.t('inputs.reset'), () =>
          actions.setAlgorithmValues({ key: cursor.key, raw: defaultsOf(cursor.list) })),
        button('random', ctx.t('inputs.random'), () => randomize(cursor, actions)),
        button('apply', ctx.t('inputs.apply'), () => actions.applyInputs(cursor.key),
          { disabled: Object.values(cursor.drafts).some(d => d.error) })));
    } else if (sheet) {
      reset.classList.add('vx-button');
      panel.append(reset);
    }
    setup.append(panel);
  }
  return setup;
}
