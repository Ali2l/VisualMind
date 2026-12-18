import { h, icon } from '../core/dom.js';
import { renderLabel, renderRich, sentence } from '../core/rich.js';
import { boundFlow, playerFor, activate } from '../core/cursors.js';
import { startCursor } from '../shared/flow.js';
import { button } from './topbar.js';
import { renderBlock } from './blocks.js';

/** @param {object} state */
export function playTarget(state) {
  const { doc } = state;
  const views = doc.views.filter(v => !v.hidden);
  for (const view of views) {
    const id = boundFlow(doc, view);
    const flow = id && doc.flows?.[id];
    if (!flow) continue;
    const scenario = view.scenario ?? flow.scenarios.find(s => s.outcome === 'success')?.id ?? startCursor(flow).scenarioId;
    return { view: view.id, scenario, title: flow.scenarios.find(s => s.id === scenario).title };
  }
  const view = views.find(v => playerFor(activate({ ...state, split: null }, v)));
  return view && { view: view.id, title: view.title };
}

/** @param {object} state @param {object} ui */
export function landing(state, { ctx, actions, stage, closeDrawer, startTour }) {
  const { meta } = state.doc;
  const card = h('section', { class: 'vx-start', dataset: { vxLanding: '' } },
    h('h2', null, ctx.t('start.title')), h('h3', null, renderLabel(meta.title, ctx)));
  if (meta.frame) {
    for (const key of ['what', 'does', 'solves', 'why', 'fits']) {
      if (meta.frame[key]) card.append(h('strong', null, ctx.t('frame.' + key)), renderRich(meta.frame[key], ctx));
    }
  } else if (meta.summary) card.append(renderRich(meta.summary, ctx));
  if (meta.analogy) card.append(renderBlock({ t: 'callout', tone: 'analogy', ...meta.analogy }, ctx));
  const target = playTarget(state);
  if (target) {
    const params = { title: ctx.tx(target.title).s };
    card.append(button('start-play', ctx.t('start.play', params), () => {
      closeDrawer();
      actions.startPlayback(target);
    }, { class: 'vx-button vx-primary' }, icon('play'), sentence('start.play', params, ctx)));
  }
  const n = state.stops.length;
  card.append(h('div', { class: 'vx-choices' },
    n > 0 && button('start-tour', ctx.t('start.tour', { n }), () => startTour(true),
      { class: 'vx-link' }, sentence('start.tour', { n }, ctx)),
    button('start-pick', ctx.t('start.pick'), () => {
      actions.setTab('item');
      closeDrawer();
      const items = stage.el.querySelectorAll('button:enabled, a[href], input:enabled, [tabindex="0"]');
      [...items].find(el => el.tabIndex >= 0 && el.getClientRects().length)?.focus();
    }, { class: 'vx-link' })));
  return card;
}
