import { h, icon } from '../core/dom.js';
import { rovingTabindex } from '../core/a11y.js';
import { cursorAt } from '../core/cursors.js';
import { renderLabel } from '../core/rich.js';
import { effectiveBasis } from '../shared/evidence.js';
import { button } from './topbar.js';
import { tabDoc } from './tab-doc.js';
import { tabStep } from './tab-step.js';
import { describeItem, itemTitle, tabItem } from './tab-item.js';

function renderPanels(el, tab, pane, ctx, builtins = []) {
  const panels = (pane?.invoke('panels') ?? []).filter(panel => panel.tab === tab);
  const removed = new Set(panels.flatMap(panel => panel.replaces ?? []));
  const sections = [...builtins.filter(panel => !removed.has(panel.id)), ...panels];
  for (const panel of sections.sort((a, b) => a.order - b.order)) {
    const body = h('div');
    panel.render(body, ctx);
    if (body.hasChildNodes()) el.append(h('section', { dataset: { vxPanel: panel.id } },
      panel.title && h('h3', null, renderLabel(panel.title, ctx)), body));
  }
}

/** @param {HTMLElement} aside @param {HTMLElement} peek @param {object} ui */
export function createInspector(aside, peek, ui) {
  const { ctx, stage, actions, toggleDrawer } = ui;
  const tabs = h('div', { role: 'tablist', class: 'vx-inspector-tabs' });
  const body = h('div', { class: 'vx-inspector-body', role: 'tabpanel', tabindex: 0 });
  const close = button('inspector-close', ctx.t('help.close'), () => toggleDrawer(), {}, icon('close'));
  aside.append(h('div', { class: 'vx-inspector-header' }, tabs, close), body);
  let previousTab, previousView, previousSelection, previousPane, previousBasis, previousPlayer;
  function draw(state, old, player) {
    const { open } = state.inspector;
    const current = state.inspector.tab;
    const tab = !player && current === 'step' ? 'doc' : current;
    const paneIndex = state.paneKeys.length ? state.focusPane[state.viewId] ?? 0 : 0;
    const pane = stage.panes()[state.split ? paneIndex : 0];
    const cursor = cursorAt(state, state.paneKeys[paneIndex]);
    const view = state.doc.views.find(v => v.id === state.viewId);
    const scenario = cursor?.flow?.scenarios.find(s => s.id === cursor.scenarioId);
    const basis = effectiveBasis(state.doc, { view, flow: cursor?.flow, scenario });
    const changed = previousView !== view || previousTab !== tab || previousPane !== pane ||
      old?.focusPane[state.viewId] !== state.focusPane[state.viewId] ||
      previousSelection !== state.selection || previousPlayer !== Boolean(player);
    const refresh = changed || old?.lang !== state.lang || old?.theme !== state.theme || previousBasis !== basis;
    const showPeek = !state.docked && !open && state.selection;
    aside.hidden = !open;
    peek.hidden = !showPeek;
    const trigger = ui.header.querySelector('[data-vx-action="inspector"]');
    trigger.setAttribute('aria-expanded', String(open));
    if (!open && !showPeek) return;
    const detail = { ...ui, cursor, view, basis };
    if (showPeek) {
      const desc = describeItem(state, stage);
      if (desc) peek.replaceChildren(button('details', ctx.t('item.details'), () => toggleDrawer('item'), {},
        itemTitle({ ...desc, id: state.selection.id }, detail), h('strong', null, ctx.t('item.details'))));
      else peek.hidden = true;
      return;
    }
    if (refresh || !old?.inspector.open) {
      const names = player ? ['step', 'item', 'doc'] : ['item', 'doc'];
      const controls = names.map(name => button('tab-' + name, ctx.t('tab.' + name), () => actions.setTab(name),
        { role: 'tab', 'aria-selected': tab === name, dataset: { vxAction: 'tab-' + name, vxTab: name } }));
      rovingTabindex(controls, names.indexOf(tab));
      tabs.replaceChildren(...controls);
      aside.setAttribute('aria-label', ctx.t('top.inspector'));
      close.title = ctx.t('help.close');
      close.setAttribute('aria-label', close.title);
      body.setAttribute('aria-label', ctx.t('tab.' + tab));
    }
    if (!refresh && old?.inspector.open && (tab === 'doc' && !pane?.supports('panels') ?
      old.cursors.get(cursor?.key)?.resolution === cursor?.resolution :
      old.cursors === state.cursors && old.focusStep === state.focusStep && old.reach === state.reach)) return;
    const opened = changed ? [] : [...body.querySelectorAll('details')].map(item => item.open);
    body.replaceChildren();
    if (changed) body.scrollTop = 0;
    const panels = builtins => renderPanels(body, tab, pane, ctx, builtins);
    if (tab === 'doc') tabDoc(body, state, detail, panels);
    if (tab === 'item') tabItem(body, state, detail, describeItem(state, stage));
    if (tab === 'step') tabStep(body, state, detail, panels);
    body.querySelectorAll('details').forEach((item, i) => { if (i < opened.length) item.open = opened[i]; });
    previousTab = tab;
    previousView = view;
    previousPane = pane;
    previousSelection = state.selection;
    previousPlayer = Boolean(player);
    previousBasis = basis;
  }
  return draw;
}
