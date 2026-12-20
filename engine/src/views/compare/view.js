import { h, icon } from '../../core/dom.js';
import { renderLabel, renderRich } from '../../core/rich.js';
import { itemBadge } from '../../ui/status.js';
import { view as notes } from '../notes/view.js';
import { view as sequence } from '../sequence/view.js';
import { view as timeline } from '../timeline/view.js';
import { view as data } from '../data/view.js';
import { view as changes } from '../changes/view.js';
import { createPanes } from './panes.js';

function ribbon(ctx) {
  return h('span', { class: 'vc-best' }, icon('ribbon'), ctx.t('compare.best'));
}

function criteria(view, el, ctx) {
  if (view.criteria?.length) {
    const rows = h('tbody');
    for (const row of view.criteria) {
      const name = h('th', null, renderLabel(row.name, ctx), itemBadge(row.status, ctx),
        row.note && h('div', { class: 'vc-note' }, renderRich(row.note, ctx)));
      const different = new Set(row.values.map(value => ctx.tx(value).s)).size > 1;
      rows.append(h('tr', { dataset: { vxDifferent: different } }, name,
        ...row.values.map((value, i) => h('td', { dataset: { vxBest: i === row.best } },
          renderRich(value, ctx), i === row.best && ribbon(ctx)))));
    }
    const titles = view.panes.map(pane => h('th', null, renderLabel(pane.title, ctx)));
    el.append(h('div', { class: 'vx-scroll', tabindex: 0 },
      h('table', { class: 'vc-table' }, h('thead', null, h('tr', null,
        h('th', null, ctx.t('compare.criterion')), ...titles)), rows)));
  }
  if (view.verdict) el.append(h('h3', null, ctx.t('compare.verdict')), renderRich(view.verdict, ctx));
  if (view.chooseWhen?.length) {
    el.append(h('h3', null, ctx.t('compare.when')));
    for (const { pick, when } of view.chooseWhen) {
      el.append(h('article', { class: 'vx-card' }, h('strong', null, renderLabel(pick, ctx)), renderRich(when, ctx)));
    }
  }
}

function create(host) {
  const { doc, viewDef: view } = host;
  const views = new Map(doc.views.map(v => [v.id, v]));
  const panes = view.panes.map((p, i) => ({ ...p, title: () => p.title, def: views.get(p.view),
    key: view.id + '#' + i }));
  const types = new Map([['notes', notes], ['sequence', sequence], ['timeline', timeline],
    ['data', data], ['changes', changes]]);
  const stage = createPanes(host, panes, {
    child(pane) {
      const def = pane.def;
      return types.get(def.type).create({
        ...host, mode: 'pane', viewDef: def, cursor: () => pane.cursor, ctx: pane.evidence.ctx,
        get speed() { return host.speed; },
        get selection() {
          const sel = host.selection;
          return sel?.viewId ? { ...sel, viewId: def.id } : sel;
        },
        get pendingPrediction() { return host.pendingPrediction; }
      });
    }
  });
  return {
    ...stage,
    panels() {
      return [{ id: 'criteria', tab: 'doc', title: host.t('compare.criteria'), order: 10,
        render: (el, ctx) => criteria(view, el, ctx) }];
    }
  };
}

export const view = { type: 'compare', create };
