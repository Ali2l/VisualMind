import { h, icon } from '../core/dom.js';
import { focusOwner } from '../core/actions.js';
import { cursorAt, cursorBasis, inputCursors } from '../core/cursors.js';
import { effectiveStatus, evidenceLabel } from '../shared/evidence.js';
import { button } from './topbar.js';

/** @param {object} state @param {object} ui */
export function legend(state, { ctx, actions, stage }) {
  const tools = h('div', { class: 'vx-view-options', role: 'group', 'aria-label': ctx.t('story.tools') });
  for (const pane of stage.panes()) {
    if (pane.toolMenu.childElementCount) tools.append(pane.toolMenu);
  }
  const owner = focusOwner(state);
  const reach = owner === 'selection' && state.reach;
  for (const el of stage.el.querySelectorAll('[data-vx-hop]')) delete el.dataset.vxHop;
  if (reach) {
    for (const node of stage.el.querySelectorAll('[data-vx-node]')) {
      const hops = reach.get(node.dataset.vxNode);
      if (hops) node.dataset.vxHop = String(hops);
    }
    tools.append(h('span', { class: 'vx-chip' }, ctx.t('item.reach')));
  }
  if (state.focusCleared && !owner) {
    for (const node of stage.el.querySelectorAll('[data-dim="true"]')) node.dataset.dim = 'false';
    for (const node of stage.el.querySelectorAll('[data-vx-dim="true"]')) node.dataset.vxDim = 'false';
  }
  if (owner) {
    const label = ctx.t('focus.' + owner, { n: cursorAt(state)?.pos + 1 });
    const name = ctx.t('focus.chip', { owner: label });
    tools.append(button('clear-focus', name + ' · ' + ctx.t('focus.clear'), actions.clearFocus, {},
      h('span', null, name), icon('close')));
  }
  const entries = new Map();
  for (const c of inputCursors(state)) {
    const basis = cursorBasis(state, c);
    for (const [i, step] of (c.resolution?.steps ?? []).entries()) {
      if (state.pending && c.resolution.beatOf[i] > c.pos) break;
      if (step.outcome && step.outcome !== 'ok') entries.set(step.outcome, ctx.t('outcome.' + step.outcome));
      const status = evidenceLabel({ status: effectiveStatus(step, state.doc, basis), enclosing: ctx.evidence });
      if (status) entries.set(status, ctx.t('status.' + status));
    }
  }
  for (const el of stage.el.querySelectorAll('[data-vx-status]')) {
    const name = el.dataset.vxStatus;
    const word = ['status', 'outcome', 'mark', 'hyp'].map(group => group + '.' + name).find(key => ctx.t(key) !== key);
    if (word) entries.set(name, ctx.t(word));
  }
  if (entries.size) {
    const list = h('div', { class: 'vx-choices', role: 'group', 'aria-label': ctx.t('legend') });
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
  return tools;
}
