import { h, icon } from '../core/dom.js';
import { dataText, renderLabel, renderRich, sentence } from '../core/rich.js';
import { beatItems } from '../core/cursors.js';
import { expandScenario } from '../shared/flow.js';
import { overlay } from '../shared/inputs.js';
import { effectiveBasis, defaultStatus } from '../shared/evidence.js';
import { viewInfo } from '../shared/normalize.js';
import { statusBadge, outcomeBadge } from './status.js';
import { button } from './topbar.js';

function endpoint(id, state, { ctx, actions }) {
  const entity = state.doc.entities?.[id];
  if (!entity) return null;
  const view = state.doc.views.find(v => v.id === state.viewId);
  const outside = !viewInfo(state.doc, view).elements.some(e => e.entity === id || e.id === id);
  return button('endpoint', ctx.tx(entity.name).s, () => actions.select({ sel: id }), {
    dataset: { vxAction: 'endpoint', vxNode: id }
  }, renderLabel(entity.name, ctx), outside && h('small', null, ctx.t('caption.outside')));
}

function note(state, cursor, items, ctx) {
  if (state.paused) return ctx.t('caption.paused');
  if (state.moved && cursor.fork) {
    const k = cursor.fork.pos;
    return k ? ctx.t('caption.fork', { k }) : ctx.t('caption.fork.start');
  }
  if (cursor.resolution?.errors.some(e => items.some(s => e.path.startsWith('steps.' + s.id + '.')))) {
    return ctx.t('template.failed');
  }
}

function decision(step, cursor, ui, scope) {
  const { ctx, actions } = ui;
  const el = h('div', { class: 'vx-choices' }, renderLabel(step.decision.q, ctx, scope));
  for (const option of step.decision.options ?? []) {
    const text = option.label ?? option;
    const taken = ctx.tx(text).s === ctx.tx(step.decision.a).s;
    const label = h('span', null, taken && icon('success'), renderLabel(text, ctx, scope));
    el.append(option.to && cursor.mode !== 'fixed' ? button('decision', ctx.tx(text).s,
      () => actions.pickScenario({ key: cursor.key, scenario: option.to }), {}, label) : label);
  }
  return el;
}

function recap(cursor, scenario, { ctx, actions }) {
  const failure = cursor.flow.scenarios.find(s => s.outcome === 'failure');
  return h('div', { class: 'vx-choices' }, icon(scenario.outcome),
    sentence('caption.end', { outcome: ctx.t('scenario.' + scenario.outcome) }, ctx),
    cursor.mode !== 'fixed' && scenario.outcome === 'success' && failure &&
      button('try-failure', ctx.t('recap.failure'), () => actions.pickScenario({ scenario: failure.id })),
    cursor.list.length > 0 && button('change-inputs', ctx.t('recap.inputs'), actions.openInputs),
    button('again', ctx.t('recap.again'), () => { actions.restart(); actions.play(); }));
}

function promptFor(state, cursor, { actions, ctx }) {
  const tour = state.tour && state.stops[state.tour.stop - 1];
  const id = state.pending.step ?? state.feedback?.step;
  const step = cursor.resolution?.steps.find(s => s.id === id);
  const question = tour?.predict ?? step?.predict ?? step?.decision;
  if (!question) return null;
  const options = question.options.map(o => o.label ?? o);
  const answer = question.answer ?? options.findIndex(o => ctx.tx(o).s === ctx.tx(question.a).s);
  const respond = option => state.tour ? actions.tourAnswer({ n: state.tour.stop, option }) :
    actions.answerPrediction(option);
  const line = h('div', { class: 'vx-choices' });
  if (state.pending) {
    line.append(dataText(ctx.tx(question.q).s, ctx));
    options.forEach((option, n) => line.append(button('answer', ctx.tx(option).s, () => respond(n))));
    line.append(button('reveal', ctx.t('tour.reveal'), () => respond(null)));
  } else {
    if (state.feedback.option !== null) {
      const correct = state.feedback.option === answer;
      line.append(icon(correct ? 'success' : 'failure'), ctx.t(correct ? 'quiz.right' : 'quiz.wrong'));
    }
    line.append(dataText(ctx.tx(options[answer]).s, ctx));
    if (question.why) line.append(dataText(ctx.tx(question.why).s, ctx));
  }
  return line;
}

function body(text, scope, el, { ctx }) {
  if (!text) return;
  const content = h('div', { class: 'vx-narration' }, renderRich(text, ctx, scope));
  const more = button('more-caption', ctx.t('caption.more'), () => {
    const expanded = el.classList.toggle('vx-expanded');
    const word = ctx.t(expanded ? 'caption.less' : 'caption.more');
    more.setAttribute('aria-expanded', String(expanded));
    more.setAttribute('aria-label', word);
    more.title = word;
    more.textContent = word;
  }, { hidden: true, 'aria-expanded': false });
  el.append(content, more);
  requestAnimationFrame(() => {
    if (content.isConnected) more.hidden = content.scrollHeight <= content.clientHeight + 1;
  });
}

// Parallel steps update disjoint variables in written order. A later step's
// assignments must not leak into an earlier label in the same beat.
function scopesFor(cursor, items) {
  const { resolution, pos, inputs } = cursor;
  const result = new Map();
  if (!resolution) return result;
  const watch = resolution.states[pos].watch;
  const scope = overlay(inputs, (resolution.states[pos - 1] ?? resolution.initial).watch);
  for (const item of items) {
    if (item.outcome !== 'skip') {
      for (const id of Object.keys(item.set ?? {})) if (Object.hasOwn(watch, id)) scope[id] = watch[id];
      for (const id of item.unset ?? []) delete scope[id];
    }
    result.set(item.id, overlay(scope));
  }
  return result;
}

/** Render only authored markup. Interpolate against the saved state of the beat.
 * @param {object} state @param {object} cursor @param {object} ui */
export function caption(state, cursor, ui) {
  const { ctx, actions } = ui;
  const { resolution, flow, pos } = cursor;
  const count = (resolution ?? cursor).beats.length;
  const scenario = flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const items = beatItems(cursor);
  const hint = note(state, cursor, items, ctx);
  const el = h('section', { class: 'vx-caption', dataset: { vxCaption: '' } },
    hint && h('div', { class: 'vx-caption-note' }, hint));
  if (state.pending || state.feedback) {
    const prompt = promptFor(state, cursor, ui);
    if (prompt) el.append(prompt);
    if (state.pending) return el;
  }
  if (pos < 0) {
    el.append(sentence('caption.invite', { title: ctx.tx(scenario.title).s }, ctx));
    body(scenario.desc, cursor.inputs, el, ui);
    return el;
  }
  const view = state.doc.views.find(v => v.id === state.viewId);
  const basis = effectiveBasis(state.doc, { view, flow, scenario });
  const counter = cursor.kind === 'data' ? 'stage' : cursor.kind === 'timeline' ? 'moment' : 'step';
  const label = ctx.t('counter.' + counter, { i: pos + 1, n: count });
  const raw = new Map(flow ? expandScenario(flow, scenario.id).steps.map(s => [s.id, s]) : []);
  const scopes = scopesFor(cursor, items);
  const selected = items.find(s => s.id === state.focusStep) ?? items[0];
  for (const [i, item] of items.entries()) {
    const step = raw.get(item.id) ?? item;
    const scope = scopes.get(item.id) ?? cursor.inputs;
    const title = renderLabel(step.label ?? step.title ?? ctx.t('event.' + step.event), ctx, scope);
    const endpoints = flow && h('div', { class: 'vx-endpoints' },
      item.at ? endpoint(item.at, state, ui) : endpoint(item.from, state, ui),
      item.to && icon('arrow'), item.to && endpoint(item.to, state, ui));
    el.append(h('div', { class: 'vx-caption-line', dataset: { vxStep: item.id ?? pos } },
      item.outcome && item.outcome !== 'ok' && outcomeBadge(item.outcome, ctx),
      item.status && item.status !== defaultStatus(basis, true) && statusBadge(item.status, ctx, item.refs),
      i === 0 && button('steps', label, actions.steps),
      items.length > 1 && flow ? button('focus-step', ctx.tx(item.label).s, () => actions.setStep(item.id),
        { 'aria-pressed': item === selected }, title) : h('strong', null, title),
      item.attempt && sentence('caption.attempt', { n: item.attempt }, ctx), endpoints));
  }
  const step = raw.get(selected.id) ?? selected;
  const scope = scopes.get(selected.id) ?? cursor.inputs;
  body(step.text, scope, el, ui);
  if (step.decision) el.append(decision(step, cursor, ui, scope));
  if (scenario && pos === count - 1 && !state.tour && !state.paneKeys.length) el.append(recap(cursor, scenario, ui));
  return el;
}
