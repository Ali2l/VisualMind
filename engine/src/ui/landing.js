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
export function landing(state, { ctx, actions, stage, startTour, showChapter }) {
  const { meta } = state.doc;
  const card = h('section', { class: 'vx-start', dataset: { vxLanding: '' } },
    h('strong', { class: 'vx-eyebrow' }, ctx.t('start.title')),
    h('h2', null, renderLabel(meta.title, ctx)), meta.subtitle && renderRich(meta.subtitle, ctx));
  const frame = h('div', { class: 'vx-hero-frame' });
  card.append(frame);
  if (meta.frame) {
    for (const key of ['what', 'does', 'solves', 'why', 'fits']) {
      if (meta.frame[key]) frame.append(h('section', null, h('strong', null, ctx.t('frame.' + key)),
        renderRich(meta.frame[key], ctx)));
    }
  } else if (meta.summary) card.append(renderRich(meta.summary, ctx));
  if (meta.analogy) card.append(renderBlock({ t: 'callout', tone: 'analogy', ...meta.analogy }, ctx));
  const links = h('div', { class: 'vx-choices' });
  const target = playTarget(state);
  if (target) {
    const params = { title: ctx.tx(target.title).s };
    links.append(button('start-play', ctx.t('start.play', params), () => {
      actions.startPlayback(target);
    }, { class: 'vx-button vx-primary' }, icon('play'), sentence('start.play', params, ctx)));
  }
  const n = state.stops.length;
  links.append(
    n > 0 && button('start-tour', ctx.t('start.tour', { n }), () => startTour(true),
      { class: 'vx-link' }, sentence('start.tour', { n }, ctx)),
    button('start-pick', ctx.t('start.pick'), () => {
      showChapter();
      const items = stage.el.querySelectorAll('button:enabled, a[href], input:enabled, [tabindex="0"]');
      const item = [...items].find(el => el.tabIndex >= 0 && !el.closest('[inert]') &&
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
      (item ?? stage.el.firstElementChild).focus({ preventScroll: true });
    }, { class: 'vx-link' }),
    button('overview', ctx.t('tab.doc'), () => actions.openDetails('doc'), { class: 'vx-link' }));
  card.append(links);
  return card;
}
