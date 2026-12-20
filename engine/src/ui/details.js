import { h, icon, on } from '../core/dom.js';
import { saveFocus } from '../core/a11y.js';
import { cursorAt, cursorBasis } from '../core/cursors.js';
import { renderLabel } from '../core/rich.js';
import { button } from './topbar.js';
import { tabDoc } from './tab-doc.js';
import { tabStep } from './tab-step.js';
import { describeItem, tabItem } from './tab-item.js';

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

// Use live stage geometry after a reveal. Most views rebuild their nodes on
// selection, so a reference to the original event target can already be stale.
export function createDetails(card, ui) {
  const { ctx, stage, actions, get, header } = ui;
  const body = h('div', { class: 'vx-detail-body' });
  const close = button('close-details', ctx.t('help.close'), actions.closeDetails, {}, icon('close'));
  card.append(close, body);
  const targets = '[data-vx-node],[data-vx-edge],[data-vx-group],[data-vx-cell],[data-vx-point],[data-vx-file]';
  let restore, opener, point, clicked;
  on(stage.el, 'click', e => {
    clicked = e.target.closest(targets);
    point = e.detail ? { x: e.clientX, y: e.clientY } : null;
  }, true);

  function anchor() {
    const { selection, details } = get();
    if (!selection || details.tab !== 'item') return opener?.isConnected && opener.getBoundingClientRect();
    const keys = { group: 'vxGroup', edge: 'vxEdge', cell: 'vxCell', point: 'vxPoint', file: 'vxFile' };
    const key = keys[selection.type] ?? 'vxNode';
    if (clicked?.isConnected && clicked.dataset[key] === selection.id) return clicked.getBoundingClientRect();
    const nodes = stage.el.querySelectorAll(targets);
    const item = [...nodes].find(el => el.dataset[key] === selection.id && !el.closest('[inert], .vg-sizing') &&
      el.getClientRects().length);
    if (item) return item.getBoundingClientRect();
    if (point) return { left: point.x, right: point.x, top: point.y, height: 0 };
    return stage.el.getBoundingClientRect();
  }
  function place() {
    if (card.hidden || ui.phone) return;
    const rect = anchor() || stage.el.getBoundingClientRect();
    const width = card.offsetWidth, height = card.offsetHeight;
    const right = rect.right + 12;
    const left = rect.left - width - 12;
    const x = right + width < innerWidth - 12 ? right : left >= 12 ? left :
      rect.left < innerWidth / 2 ? innerWidth - width - 12 : 12;
    const y = Math.min(rect.top + rect.height / 2 - height / 2, innerHeight - height - 12);
    card.style.left = Math.max(12, x) + 'px';
    card.style.top = Math.max(header.offsetHeight + 8, y) + 'px';
  }
  on(window, 'resize', place);
  on(document, 'scroll', place, { capture: true, passive: true });
  const size = new ResizeObserver(place);
  size.observe(card);

  return function update(state, old, player) {
    const { open, tab } = state.details;
    if (!open || (tab === 'step' && !player)) {
      if (!card.hidden) {
        const focused = card.contains(document.activeElement);
        card.hidden = true;
        body.replaceChildren();
        if (focused) restore?.();
        clicked = point = null;
      }
      return;
    }
    const opening = card.hidden;
    const changed = opening || old?.details.tab !== tab || old?.selection !== state.selection;
    if (!changed && old.lang === state.lang && old.theme === state.theme && old.cursors === state.cursors &&
        old.focusPane === state.focusPane && old.focusStep === state.focusStep && old.reach === state.reach) return;
    if (opening) {
      opener = document.activeElement;
      restore = saveFocus(stage.el.firstElementChild);
    }
    const paneIndex = state.paneKeys.length ? state.focusPane[state.viewId] ?? 0 : 0;
    const pane = stage.panes()[state.split ? paneIndex : 0];
    const cursor = cursorAt(state, state.paneKeys[paneIndex]);
    const view = state.doc.views.find(v => v.id === state.viewId);
    const basis = tab === 'doc' ? ctx.basis : cursorBasis(state, cursor);
    const desc = tab === 'item' && describeItem(state, stage);
    const enclosing = tab === 'doc' ? basis : desc?.status;
    const detail = { ...ui, cursor, view, basis, ctx: { ...ctx, basis, evidence: enclosing ?? ctx.evidence } };
    const opened = changed ? [] : [...body.querySelectorAll('details')].map(item => item.open);
    card.hidden = false;
    card.dataset.vxDetails = tab;
    card.setAttribute('aria-label', ctx.t(tab === 'step' ? 'story.step' : 'tab.' + tab));
    close.title = ctx.t('help.close');
    close.setAttribute('aria-label', close.title);
    body.replaceChildren();
    const panels = builtins => renderPanels(body, tab, pane, detail.ctx, builtins);
    if (tab === 'doc') tabDoc(body, state, detail, panels);
    if (tab === 'item') tabItem(body, state, detail, desc);
    if (tab === 'step') tabStep(body, state, detail, panels);
    if (!body.hasChildNodes()) body.append(h('p', null, ctx.t('empty.view')));
    body.querySelectorAll('details').forEach((item, i) => { if (i < opened.length) item.open = opened[i]; });
    if (changed) body.scrollTop = 0;
    place();
    if (opening) close.focus({ preventScroll: true });
  };
}
