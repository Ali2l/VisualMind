import { h } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { cursorAt } from '../core/cursors.js';
import { effectiveBasis, defaultStatus } from '../shared/evidence.js';
import { basisBadge } from './status.js';
import { button } from './topbar.js';

/** @param {object} state @param {object} ui */
export function viewbar(state, { ctx, actions }) {
  const { doc, viewId } = state;
  const view = doc.views.find(v => v.id === viewId);
  const cursor = cursorAt(state);
  const scenario = cursor?.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { view, flow: cursor?.flow, scenario });
  const tabs = h('nav', { class: 'vx-tabs' });
  const seen = new Set();
  let ancestor = view;
  function tab(v) {
    return button('view', ctx.tx(v.title).s, () => actions.go(v.id), {
      'aria-current': v.id === viewId ? 'page' : 'false', dataset: { vxAction: 'view', vxTarget: v.id }
    }, renderLabel(v.title, ctx));
  }
  while (ancestor?.parent && !seen.has(ancestor.parent)) {
    seen.add(ancestor.parent);
    ancestor = doc.views.find(v => v.id === ancestor.parent);
    if (ancestor) tabs.prepend(tab(ancestor), ' / ');
  }
  for (const v of doc.views) if (!v.hidden && v.level === view.level) tabs.append(tab(v));
  const line = h('div', { class: 'vx-basis' });
  if (basis) {
    const exceptions = (cursor?.resolution?.steps ?? []).filter(s => s.status &&
      s.status !== defaultStatus(basis, true)).length;
    const message = basis === 'code-derived' ? ctx.t('viewbar.all.code') :
      ctx.t('viewbar.all', { basis: ctx.t('basis.' + basis) });
    line.title = message + (exceptions ? ' · ' + ctx.t('viewbar.except', { n: exceptions }) : '');
    line.append(h('span', null, line.title), basisBadge(basis, ctx));
  }
  return h('div', { class: 'vx-viewbar' }, tabs, line);
}
