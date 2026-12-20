import { h, icon } from '../core/dom.js';
import { renderLabel, renderRich, sentence } from '../core/rich.js';
import { boundFlow, playerFor, activate } from '../core/cursors.js';
import { startCursor } from '../shared/flow.js';
import { button } from './topbar.js';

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
export function landing(state, { ctx }) {
  const { meta } = state.doc;
  const card = h('section', { class: 'vx-intro', dataset: { vxLanding: '' } },
    h('div', { class: 'vx-heading' }, meta.title && h('h1', null, renderLabel(meta.title, ctx))),
    meta.subtitle && renderRich(meta.subtitle, ctx),
    meta.summary && renderRich(meta.summary, ctx));
  const facts = h('dl', { class: 'vx-facts' });
  for (const [key, glyph] of [['what', 'model'], ['does', 'arrow'], ['why', 'found'], ['solves', 'tip'], ['fits', 'network']]) {
    if (meta.frame?.[key]) facts.append(h('div', null,
      h('dt', null, icon(glyph), ctx.t('frame.' + key)), h('dd', null, renderRich(meta.frame[key], ctx))));
    if (facts.childElementCount === 3) break;
  }
  if (facts.childElementCount) card.append(facts);
  const analogy = meta.analogy;
  if (analogy) card.append(h('details', null,
    h('summary', null, icon('down'), ctx.t('story.analogy')),
    analogy.title && renderLabel(analogy.title, ctx), renderRich(analogy.text, ctx),
    analogy.limits && h('div', null, h('strong', null, ctx.t('analogy.limits')), renderRich(analogy.limits, ctx))));
  return card;
}

// Keep the launch shortcuts available from any chapter.
export function startActions(state, { ctx, stage, actions, close, showChapter }) {
  const items = [];
  const target = playTarget(state);
  if (target) {
    const params = { title: ctx.tx(target.title).s };
    items.push(button('start-play', ctx.t('start.play', params), () => {
      close();
      actions.startPlayback(target);
    }, {}, icon('play'), sentence('start.play', params, ctx)));
  }
  items.push(button('start-pick', ctx.t('start.pick'), () => {
    close();
    showChapter();
    const nodes = stage.el.querySelectorAll('button:enabled, a[href], input:enabled, [tabindex="0"]');
    const first = [...nodes].find(el => el.tabIndex >= 0 && !el.closest('[inert]') &&
      el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    (first ?? stage.el.firstElementChild).focus({ preventScroll: true });
  }, {}, icon('entity'), ctx.t('start.pick')),
  button('overview', ctx.t('tab.doc'), () => {
    close();
    actions.openDetails('doc');
  }, {}, icon('book'), ctx.t('tab.doc')));
  return items;
}
