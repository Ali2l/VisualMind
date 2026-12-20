import { h } from '../core/dom.js';
import { hasSize } from '../core/measure.js';
import { colors } from '../core/theme.js';
import { renderRich } from '../core/rich.js';
import { cursorAt, cursorBasis, cursorHandle, playerFor } from '../core/cursors.js';
import { evidenceLabel } from '../shared/evidence.js';
import { basisBadge } from './status.js';
import { focusOwner } from '../core/actions.js';
import { viewError } from './errors.js';

function checkDom(el, view, panSurface) {
  const findings = new Map();
  const issue = type => findings.set(type, { type, view, ids: [], note: type });
  const bounds = el.getBoundingClientRect();
  if (!bounds.width || !bounds.height || !el.childElementCount && !el.textContent.trim()) issue('empty');
  const scrolling = el.closest('.vx-scroll-stage');
  for (const node of el.querySelectorAll('*')) {
    if (!node.getClientRects().length || node.closest('[aria-hidden="true"]')) continue;
    const text = [...node.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data).join('').trim();
    if (!text) continue;
    const style = getComputedStyle(node);
    // MathML shrinks scripts and fraction parts. The base, surrounding
    // prose and TeX fallback still have to meet the normal minimum.
    const script = node.namespaceURI === 'http://www.w3.org/1998/Math/MathML' &&
      node.closest('mfrac, :is(msub, msup, msubsup, munder, mover, munderover, mroot) > :not(:first-child)');
    if (!script && parseFloat(style.fontSize) < (/\p{Script=Arabic}/u.test(text) ? 13 : 11)) issue('tiny');
    if (node.matches('pre, code, math, [dir=ltr]') && style.direction !== 'ltr' ||
        node.dir === 'rtl' && style.direction !== 'rtl') issue('direction');
    if (style.textOverflow !== 'ellipsis' && style.webkitLineClamp === 'none' &&
        (node.clientWidth && node.scrollWidth > node.clientWidth + 1 && style.overflowX === 'hidden' ||
         node.clientHeight && node.scrollHeight > node.clientHeight + 1 && style.overflowY === 'hidden')) issue('clipped');
    if (!scrolling && !panSurface?.contains(node)) {
      const box = node.getBoundingClientRect();
      // Flow boards scroll in both axes. Check the reachable content extent,
      // including rows that are currently below the viewport.
      const scroll = node.closest('.vx-flow-scroll');
      const rect = scroll?.getBoundingClientRect();
      const left = scroll ? rect.left - scroll.scrollLeft : bounds.left;
      const top = scroll ? rect.top - scroll.scrollTop : bounds.top;
      if (box.top < top - 1 || box.bottom > top + (scroll?.scrollHeight ?? bounds.height) + 1 ||
          box.left < left - 1 || box.right > left + (scroll?.scrollWidth ?? bounds.width) + 1) issue('offstage');
    }
  }
  return [...findings.values()];
}

/** Keep full views, panes and figures in independent motion scopes.
 * @param {HTMLElement} el @param {object} store @param {object} runtime */
export function createStage(el, store, runtime) {
  const { doc } = store.get();
  const { views, errors, ctx, actions, motion, sandbox } = runtime;
  const layoutCache = new Map();
  let mounted = [];
  const figures = new Set();

  function mount(target, viewDef, mode, key, parent = ctx) {
    const toolMenu = mode !== 'figure' && h('div', { class: 'vx-view-tools' });
    const context = mode === 'pane' ? Object.create(parent) : parent;
    const host = {
      toolMenu, doc, viewDef, mode, ctx: context, motion, sandbox, colors, layoutCache, measure: runtime.measure,
      actions: { ...actions, select: (sel, origin = 'reader') => actions.select({ sel, origin }),
        pickScenario: (key, scenario) => actions.pickScenario({ key, scenario }),
        input: (key, id, raw) => actions.input({ key, id, raw }) },
      cursor: id => cursorHandle(store, mode === 'pane' ? key : id ?? key),
      renderRich: (text, scope) => renderRich(text, context, scope),
      t: ctx.t, tx: ctx.tx, checkDom: (node, panSurface) => checkDom(node, viewDef.id, panSurface)
    };
    let instance, paneBadge;
    function invoke(name, ...args) {
      try {
        if (name === 'mount') instance = views[viewDef.type].view.create(host);
        return instance?.[name]?.(...args);
      } catch (error) {
        errors.push({ source: 'view', message: String(error.message ?? error), path: viewDef.id });
        target.replaceChildren(viewError(viewDef.id, error, ctx.t));
        motion.cancel(host);
        instance = null;
      }
    }
    function labelPane() {
      const state = store.get();
      const basis = cursorBasis(state, cursorAt(state, key));
      const label = evidenceLabel({ basis, enclosing: parent.evidence });
      context.evidence = label ?? parent.evidence;
      paneBadge?.remove();
      paneBadge = basisBadge(label, context);
      if (paneBadge) target.before(paneBadge);
    }
    target.dataset.vxView = viewDef.id;
    target.classList.toggle('vx-scroll-stage', viewDef.type === 'notes');
    if (mode === 'pane') labelPane();
    invoke('mount', target);
    return { invoke, key, target, toolMenu, ctx: context, labelPane, supports: method => typeof instance?.[method] === 'function',
      cancel() { motion.cancel(host); }, dispose() { invoke('unmount'); motion.cancel(host); } };
  }

  function mountFigure(target, id, parent) {
    const view = doc.views.find(v => v.id === id);
    if (!view || !views[view.type]?.schema.figure) return;
    // Blocks create their figures before attaching them. Wait for a real
    // viewport before plotting a chart, tracing a frame or sizing a canvas.
    let handle;
    const pending = new Set();
    const observer = new ResizeObserver(() => {
      if (!target.isConnected || !hasSize(target)) return;
      if (!handle) handle = mount(target, view, 'figure', undefined, parent);
      else handle.invoke('update', new Set(['size', ...pending]));
      pending.clear();
    });
    observer.observe(target);
    figures.add({ target,
      update(changed) {
        if (!handle) return;
        if (hasSize(target)) handle.invoke('update', changed);
        else for (const field of changed) pending.add(field);
      },
      dispose() { observer.disconnect(); handle?.dispose(); } });
  }

  function stackPanes() {
    if (!store.get().split || !el.clientWidth) return;
    const minimum = Math.max(0, ...mounted.map(item => item.invoke('minimumWidth') ?? 0));
    el.classList.toggle('vx-stacked', minimum * mounted.length > el.clientWidth);
  }

  function update(state, old, name) {
    const view = doc.views.find(v => v.id === state.viewId);
    const changed = new Set();
    const cursor = cursorAt(state);
    const before = old && cursorAt(old);
    if (!old || old.viewId !== state.viewId || old.split !== state.split) {
      for (const handle of [...mounted, ...figures]) handle.dispose();
      figures.clear();
      el.replaceChildren();
      el.classList.toggle('vx-split', Boolean(state.split));
      const keys = state.split ? state.paneKeys : [state.cursorKey];
      mounted = keys.map((key, i) => {
        const body = h('div', { class: 'vx-view', tabindex: 0, 'aria-label': ctx.tx(view.title).s });
        const caption = h('div', { class: 'vx-pane-caption' });
        if (state.split) {
          el.append(h('section', { class: 'vx-pane', onpointerdown: () => actions.setFocusPane(i) }, body, caption));
        } else el.append(body);
        return { ...mount(body, view, state.split ? 'pane' : 'full', key), caption };
      });
    } else {
      for (const field of ['lang', 'theme', 'selection']) if (state[field] !== old[field]) changed.add(field);
      if (cursor?.pos !== before?.pos) changed.add('pos');
      if (name === 'restart' || name === 'seek' && cursor?.pos === -1) changed.add('reset');
      if (cursor?.resolution !== before?.resolution || state.paneKeys.some(key =>
        state.cursors.get(key)?.resolution !== old.cursors.get(key)?.resolution)) changed.add('cursor');
      if (cursor?.inputs !== before?.inputs || cursor?.generation !== before?.generation) changed.add('inputs');
      if (state.viewport !== old.viewport || state.collapsed !== old.collapsed) changed.add('local');
      if (state.filter !== old.filter || focusOwner(state) !== focusOwner(old) || state.tour !== old.tour) changed.add('focus');
      if (changed.size) for (const handle of mounted) {
        if (state.split && (changed.has('lang') || changed.has('cursor'))) handle.labelPane();
        handle.target.setAttribute('aria-label', ctx.tx(view.title).s);
        if (changed.has('pos') || changed.has('cursor') || changed.has('inputs')) handle.cancel();
        handle.invoke('update', changed);
      }
      for (const handle of figures) {
        if (!handle.target.isConnected) { handle.dispose(); figures.delete(handle); }
        else if (changed.size) handle.update(changed);
      }
    }
    stackPanes();
    const owner = focusOwner(state);
    const reach = owner === 'selection' ? state.reach : null;
    const spotlight = owner === 'tour' ? state.stops[state.tour.stop - 1].focus :
      reach ? [state.selection.id, ...reach.keys()] : [];
    for (const handle of mounted) {
      handle.invoke('focus', spotlight, reach);
      if (state.selection && (name === 'select' || old?.viewId !== state.viewId)) {
        handle.invoke('reveal', state.selection.id);
      }
      if (!old || old.filter !== state.filter || changed.has('focus') || changed.has('lang')) {
        const filtering = focusOwner(state) === 'filter';
        for (const item of handle.target.querySelectorAll('[data-vx-status]')) {
          item.classList.toggle('vx-dim', filtering && !state.filter.includes(item.dataset.vxStatus));
        }
      }
    }
  }

  return {
    el, update, mountFigure, panes: () => mounted,
    resize() {
      for (const item of mounted) item.invoke('update', new Set(['size']));
      stackPanes();
    },
    supports: method => mounted[0]?.supports(method),
    invoke: method => mounted[0]?.invoke(method),
    describe: selection => mounted[0]?.invoke('describe', selection),
    player: () => !store.get().split && mounted[0]?.invoke('player') || playerFor(store.get(), actions.seek),
    selfCheck: () => mounted.flatMap(item => item.invoke('selfCheck') ?? [])
  };
}
