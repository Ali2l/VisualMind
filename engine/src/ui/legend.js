import { h, icon } from '../core/dom.js';
import { focusOwner } from '../core/actions.js';
import { cursorAt, inputCursors } from '../core/cursors.js';
import { defaultStatus, effectiveBasis } from '../shared/evidence.js';
import { button } from './topbar.js';

/** @param {object} state @param {object} ui */
export function legend(state, { ctx, actions, legendOpen, stage }) {
  const tools = h('div', { class: 'vx-tools' });
  const owner = focusOwner(state);
  if (owner) {
    const label = ctx.t('focus.' + owner, { n: cursorAt(state)?.pos + 1 });
    const name = ctx.t('focus.chip', { owner: label });
    tools.append(button('clear-focus', name + ' · ' + ctx.t('focus.clear'), actions.clearFocus, {}, name, icon('close')));
  }
  const entries = new Map();
  const view = state.doc.views.find(v => v.id === state.viewId);
  for (const c of inputCursors(state)) {
    const scenario = c.flow?.scenarios.find(s => s.id === c.scenarioId);
    const basis = effectiveBasis(state.doc, { view, flow: c.flow, scenario });
    for (const step of c.resolution?.steps ?? []) {
      if (step.outcome && step.outcome !== 'ok') entries.set(step.outcome, ctx.t('outcome.' + step.outcome));
      if (step.status && step.status !== defaultStatus(basis, true)) entries.set(step.status, ctx.t('status.' + step.status));
    }
  }
  for (const el of stage.el.querySelectorAll('[data-vx-status]')) {
    const name = el.dataset.vxStatus;
    const word = ['status', 'outcome', 'mark', 'hyp'].map(group => group + '.' + name).find(key => ctx.t(key) !== key);
    if (word) entries.set(name, ctx.t(word));
  }
  if (entries.size) {
    tools.append(button('legend', ctx.t('legend'), actions.legend, { 'aria-expanded': legendOpen }, icon('legend')));
    if (legendOpen) {
      const list = h('div', { class: 'vx-menu' });
      for (const [key, label] of entries) {
        const active = state.filter?.includes(key) ?? false;
        list.append(button('filter', label, () => {
          const filter = new Set(state.filter);
          if (!filter.delete(key)) filter.add(key);
          actions.setFilter([...filter]);
        }, { 'aria-pressed': active }, icon(key), label));
      }
      tools.append(list);
    }
  }
  return tools;
}
