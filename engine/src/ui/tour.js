import { h, icon } from '../core/dom.js';
import { renderLabel, renderRich, sentence } from '../core/rich.js';
import { beatItems } from '../core/cursors.js';
import { expandScenario } from '../shared/flow.js';
import { renderBlock } from './blocks.js';
import { button } from './topbar.js';
import { stepScopes } from './tab-step.js';

function chapters(state) {
  let previous;
  return state.stops.map((stop, i) => {
    if (!state.doc.tour) {
      if (stop.at) return stop.play || stop.at.frame != null ? 4 : 5;
      if (stop.focus) return 3;
      if (state.doc.meta.summary && i === state.stops.length - 1) return 6;
      return !i && state.doc.meta.summary ? 1 : 2;
    }
    const start = stop.view !== previous;
    previous = stop.view;
    return start ? i : null;
  });
}

function progress(state, n) {
  const count = state.stops.length;
  const bar = h('div', { class: 'vx-tour-progress', dir: 'ltr', role: 'progressbar', 'aria-valuemin': 1,
    'aria-valuemax': count, 'aria-valuenow': n }, h('bdi', { dir: 'ltr' }, n, ' / ', count));
  let segment, chapter;
  for (const [i, id] of chapters(state).entries()) {
    if (id != null && chapter !== id) {
      chapter = id;
      segment = h('span');
      bar.append(segment);
    }
    segment.append(h('i', { dataset: { vxDone: i < n } }));
    segment.style.flexGrow = String(segment.childElementCount);
  }
  return bar;
}

function quiz(question, choice, respond, ctx, scope, decision = false) {
  const answered = choice !== undefined;
  const el = h('div', { class: 'vx-prediction', dataset: { vxPrediction: answered ? 'answered' : 'pending' } },
    decision ? renderLabel(question.q, ctx, scope) : renderRich(question.q, ctx, scope));
  const options = h('div', { class: 'vx-choices' });
  for (const [i, option] of question.options.entries()) {
    const correct = i === question.answer;
    const chosen = i === choice;
    const mark = answered && (chosen || correct);
    const label = decision ? renderLabel(option, ctx, scope) : renderRich(option, ctx, scope);
    const content = h('span', null, label);
    const row = h('div', { class: 'vx-option', dataset: { vxChosen: chosen } });
    if (answered) {
      row.append(content);
      if (mark) row.append(h('strong', { dataset: { vxStatus: correct ? 'ok' : 'error' } },
        icon(correct ? 'check' : 'cross'), ctx.t(correct ? 'quiz.right' : 'quiz.wrong')));
    } else {
      const control = button('answer', content.textContent, () => respond(i),
        { dataset: { vxAction: 'answer', vxOption: i } }, icon('question'));
      // Rich options can themselves contain links. Keep those outside buttons.
      if (content.querySelector('button,a')) row.append(control, content);
      else { control.append(content); row.append(control); }
    }
    options.append(row);
  }
  el.append(options);
  if (answered && question.why) el.append(renderRich(question.why, ctx, scope));
  return el;
}

// Keep the controls outside the scrolling text, examples and quiz options.
function withActions(card, controls) {
  const body = h('div', { class: 'vx-action-body' }, ...card.childNodes);
  card.append(body, controls);
  return card;
}

/** Resolve the correct decision branch before interpolating either language.
 * @param {object} state @param {object} cursor @param {object} ui */
export function predictionCard(state, cursor, { ctx, actions }) {
  const { step, option } = state.pending || state.feedback;
  const pos = cursor.pos + Number(Boolean(state.pending));
  const items = beatItems(cursor, pos);
  const focused = items.find(s => s.id === step);
  const raw = expandScenario(cursor.flow, cursor.scenarioId).steps.find(s => s.id === step);
  const { after } = stepScopes({ ...cursor, pos }, items, focused);
  let question = raw.predict;
  if (!question) {
    const { q, a, options } = raw.decision;
    const labels = options.map(o => o.label ?? o);
    const answer = labels.findIndex(label => typeof label === 'string' ? label === a :
      typeof a === 'object' && label.ar === a.ar && label.en === a.en);
    question = { q, options: labels, answer };
  }
  const card = quiz(question, option, actions.answerPrediction, ctx, after, !raw.predict);
  if (state.pending) return withActions(card, button('reveal', ctx.t('tour.reveal'), () => actions.answerPrediction(null)));
  return card;
}

function recap(doc, { ctx, actions }) {
  const el = h('div');
  for (const [i, objective] of (doc.meta.objectives ?? []).entries()) {
    el.append(h('label', { class: 'vx-check' }, h('input', { type: 'checkbox',
      dataset: { vxAction: 'objective', vxObjective: i } }),
    sentence('tour.can', { objective: ctx.tx(objective).s }, ctx)));
  }
  const deeper = doc.views.filter(v => !v.hidden && v.level >= 4);
  if (deeper.length) el.append(h('h3', null, ctx.t('tour.deeper')), h('div', { class: 'vx-choices' },
    ...deeper.map(view => button('deeper', ctx.tx(view.title).s, () => actions.go(view.id),
      { class: 'vx-link' }, renderLabel(view.title, ctx)))));
  return el;
}

/** @param {object} state @param {object} ui */
export function tourCard(state, ui) {
  const { ctx, actions } = ui;
  const { stop: n, answers, playInto } = state.tour;
  const stop = state.stops[n - 1];
  const el = h('section', { class: 'vx-caption vx-tour', dataset: { vxTour: n, vxCaption: '' } },
    progress(state, n), h('h2', null, renderLabel(stop.title, ctx)),
    stop.example && renderBlock(stop.example, ctx, 'tour.stops[' + (n - 1) + '].example'),
    renderRich(stop.text, ctx));
  if (stop.predict && (state.pending || (!playInto && Object.hasOwn(answers, n)))) {
    el.append(quiz(stop.predict, answers[n], option => actions.tourAnswer({ n, option }), ctx));
  }
  if (!state.doc.tour && state.doc.meta.summary && n === state.stops.length) el.append(recap(state.doc, ui));
  return withActions(el, h('div', { class: 'vx-choices' },
    button('tour-prev', ctx.t('tour.prev'), () => actions.tourGo(n - 1), { disabled: n === 1 }),
    button('tour-next', ctx.t(state.pending ? 'tour.reveal' : 'tour.next'), actions.tourNext),
    button('tour-exit', ctx.t('tour.exit'), actions.tourExit)));
}

/** @param {object} ui */
export function resumeTour({ ctx, actions, get }) {
  const { stop: n } = get().lastTour;
  return h('div', { class: 'vx-choices' },
    button('resume', ctx.t('tour.resume', { n }), () => actions.tourStart(true), {}, sentence('tour.resume', { n }, ctx)),
    button('from-start', ctx.t('tour.start'), () => actions.tourStart()));
}
