import { h } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { cursorAt } from '../core/cursors.js';
import { effectiveBasis, defaultStatus } from '../shared/evidence.js';
import { basisBadge } from './status.js';

/** @param {object} state @param {object} ui */
export function figureTitle(state, { ctx, phone }) {
  const { doc, viewId } = state;
  const view = doc.views.find(v => v.id === viewId);
  const cursor = cursorAt(state);
  const scenario = cursor?.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { view, flow: cursor?.flow, scenario });
  const index = doc.views.filter(v => !v.hidden).indexOf(view);
  const line = h('div', { class: 'vx-figure-title' },
    !phone && index >= 0 && h('span', { class: 'vx-eyebrow' },
      ctx.t('story.figure', { n: String(index + 1).padStart(2, '0') })),
    h('h2', { title: ctx.tx(view.title).s }, renderLabel(view.title, ctx)));
  let badge;
  if (basis) {
    const exceptions = (cursor?.resolution?.steps ?? []).filter(s => s.status &&
      s.status !== defaultStatus(basis, true)).length;
    const message = basis === 'code-derived' ? ctx.t('viewbar.all.code') :
      ctx.t('viewbar.all', { basis: ctx.t('basis.' + basis) });
    badge = basisBadge(basis, ctx);
    badge.title = message + (exceptions ? ' · ' + ctx.t('viewbar.except', { n: exceptions }) : '');
    if (!phone) line.append(badge);
  }
  return { line, menuBadge: phone && badge };
}
