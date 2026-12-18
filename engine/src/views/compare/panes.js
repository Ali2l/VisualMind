import { h, svg, icon } from '../../core/dom.js';
import { rovingTabindex } from '../../core/a11y.js';
import { dataText, renderLabel } from '../../core/rich.js';
import { effectiveBasis } from '../../shared/evidence.js';
import { own } from '../../shared/shapes.js';
import { basisBadge, outcomeBadge } from '../../ui/status.js';
import { button } from '../../ui/topbar.js';
import { renderJson } from '../../ui/json-view.js';
import { caption } from '../../ui/caption.js';
import { layout } from '../graph/layout.js';
import { intersects } from '../graph/route.js';
import { marksAt, beatPlayer } from '../graph/packets.js';
import { compareModel, graphUnion } from './model.js';

function geometry(model) {
  const nodes = new Map(), edgeLabels = new Map();
  for (const node of model.nodes) nodes.set(node.id, { width: 184, height: 80 });
  for (const group of model.groups) nodes.set(group.id, { width: 184, height: 44 });
  for (const edge of model.edges) edgeLabels.set(edge.key, { width: edge.label ? 144 : 88, height: 44 });
  return layout(model, { nodes, edgeLabels });
}

function place(box, bounds) {
  return { left: box.x - bounds.x + 'px', top: box.y - bounds.y + 'px',
    width: box.width + 'px', height: box.height + 'px' };
}

function arrow(path, edge, change) {
  const el = svg('g', { dataset: { vxEdgeLine: edge.key, vxChange: change } });
  const stroke = svg('path');
  stroke.setAttribute('d', path.d);
  el.append(stroke);
  function head(p, q) {
    const angle = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
    const tip = svg('path');
    tip.setAttribute('d', 'M-9 -5L0 0L-9 5');
    tip.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ') rotate(' + angle + ')');
    el.append(tip);
  }
  if (!['relation', 'contains'].includes(edge.kind)) head(path.points.at(-1), path.points.at(-2));
  if (edge.bidir) head(path.points[0], path.points[1]);
  return el;
}

// Compact graph projection. Empty slots have no control, label or selection
// target. Both projections and the overlay use the same world coordinates.
function compactGraph(host, family, graph, side, overlay, related, flow) {
  const { ctx, actions, t, tx } = host;
  const { bounds, boxes, paths } = graph;
  const changeView = host.viewDef.type === 'changes';
  const world = h('div', { class: 'vc-world', dir: 'ltr', style: {
    width: bounds.width + 'px', height: bounds.height + 'px'
  } });
  const layer = svg('svg', { class: 'vc-links', 'aria-hidden': true });
  layer.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
  const controls = new Map(), links = new Map();
  function status(type, id) {
    if (overlay && overlay !== 'both') return 'unchanged';
    const change = family.status(type, id);
    return !overlay && !changeView && change !== 'unchanged' ? 'only' : change;
  }
  function mark(value) {
    if (value === 'unchanged') return null;
    const word = value === 'only' ? t('compare.only') : t('mark.' + value);
    return h('span', { class: 'vc-mark', title: word }, icon(value === 'only' ? 'plus' : value), word);
  }
  function control(type, id, item, rect, change) {
    const label = item.name ?? item.label;
    const name = label ? tx(label).s : item.from + ' → ' + item.to;
    const key = type === 'node' ? 'entity' : type;
    const data = type === 'node' ? { vxNode: id } : type === 'group' ? { vxGroup: id } : { vxEdge: id };
    const el = button('pane-select', name, () => actions.select({ type: key, id }), {
      class: 'vc-' + type, dir: ctx.dir, style: place(rect, bounds),
      dataset: { vxAction: 'pane-select', ...data, vxChange: change, vxStatus: item.status ?? '' }
    }, label ? h('span', { class: 'vc-name' }, renderLabel(label, ctx)) : icon('arrow'), mark(change));
    if (change !== 'unchanged') el.setAttribute('aria-label', name + ' · ' + el.lastElementChild.textContent);
    controls.set(id, el);
    world.append(el);
  }
  for (const g of side.groups) {
    const box = boxes.get(g.id);
    if (!box) continue;
    world.append(h('div', { class: 'vc-boundary', style: place(box, bounds) }));
    control('group', g.id, g, { ...box, height: box.title }, 'unchanged');
  }
  world.append(layer);
  for (const edge of side.edges) {
    const path = paths.get(edge.key);
    if (!path) continue;
    const change = status('edge', edge.key);
    const line = arrow(path, edge, change);
    links.set(edge.key, line);
    layer.append(line);
    if (path.label) control('edge', edge.key, edge, path.label, change);
  }
  for (const [id, box] of boxes) {
    if (box.expanded) continue;
    const node = side.index.nodes.get(id);
    if (node) control('node', id, node, box, status('node', id));
    else if (!overlay) world.append(h('div', { class: 'vc-ghost', 'aria-hidden': true, style: place(box, bounds) }));
  }
  const ordered = [...controls.values()].sort((a, b) =>
    parseFloat(a.style.top) - parseFloat(b.style.top) || parseFloat(a.style.left) - parseFloat(b.style.left));
  const dispose = rovingTabindex(ordered);
  let focus = [], cursor;
  function draw() {
    const { marks } = marksAt(side, cursor, flow);
    const selected = host.selection;
    const nodes = selected?.type === 'file' && related?.(selected.id);
    for (const [id, el] of controls) {
      const mark = marks.get(id);
      const active = !!(mark?.active || mark?.sender);
      const pressed = selected?.type === 'entity' ? (side.index.covers.get(selected.id) ?? selected.id) === id :
        nodes ? nodes.has(id) : selected?.id === id;
      el.setAttribute('aria-pressed', String(pressed));
      el.dataset.vxActive = String(active);
      el.dataset.vxFocus = String(focus.includes(id));
      el.dataset.vxVisited = String(!!mark?.count);
      if (links.has(id)) links.get(id).dataset.vxActive = String(active);
      el.querySelector('.vc-badges')?.remove();
      if (mark?.badges.length || mark?.outcomes.length) {
        el.append(h('span', { class: 'vc-badges' }, ...mark.badges.map(v => renderLabel(v, ctx)),
          ...mark.outcomes.map(step => icon(step.outcome))));
      }
    }
  }
  return {
    mount(el) { el.append(world); },
    update(changed, current) { cursor = current; draw(); },
    focus(ids) { focus = ids; draw(); },
    focusOrder: () => [...controls.keys()],
    reveal(id) {
      const el = controls.get(side.index.covers.get(id) ?? id);
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return el?.getBoundingClientRect();
    },
    describe({ id, type }) {
      const item = type === 'edge' ? side.byKey.get(id) : type === 'group' && side.index.groups.get(id);
      if (!item) return null;
      return { title: item.label ?? id, kind: item.kind, note: item.text ?? item.summary,
        status: item.status, refs: item.refs };
    },
    selfCheck() {
      const findings = [], cards = [];
      for (const [id, box] of boxes) {
        if (box.expanded || !controls.has(id)) continue;
        for (const [other, rect] of cards) if (intersects(box, rect, -2)) {
          findings.push({ type: 'overlap', view: host.viewDef.id, ids: [id, other], note: 'Overlapping graph nodes' });
        }
        cards.push([id, box]);
      }
      return findings;
    },
    unmount: dispose
  };
}

function paneHeader(host, pane, ended) {
  const { ctx, tx, doc } = host;
  const { def, cursor, values } = pane;
  const flow = own(doc.flows, def.flow);
  const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
  const basis = effectiveBasis(doc, { flow, scenario, view: def });
  const head = h('header', { class: 'vc-header' }, h('strong', null, renderLabel(pane.title(), ctx)),
    basisBadge(basis, ctx));
  if (scenario) head.append(h('div', { class: 'vc-scenario', dataset: { vxOutcome: scenario.outcome, vxEnded: ended } },
    ended ? outcomeBadge(scenario.outcome, ctx) : icon(scenario.outcome), renderLabel(scenario.title, ctx)));
  for (const [key, value] of Object.entries(values ?? {})) {
    const input = (flow?.inputs ?? def.inputs ?? def.params)?.find(item => item.id === key);
    const option = input?.options?.find(o => o.value === value);
    const title = input?.label ?? key;
    if (value && typeof value === 'object') head.append(renderJson({ title, value }, ctx));
    else head.append(h('span', { class: 'vx-chip' }, renderLabel(title, ctx), ' ',
      dataText(option ? tx(option.label).s : JSON.stringify(value), ctx)));
  }
  return head;
}

function footer(host, pane, position) {
  const { doc, viewDef, ctx, actions } = host;
  const { cursor, def } = pane;
  const { pos, count } = position;
  if (!count) return;
  if (!cursor?.resolution) {
    pane.foot.replaceChildren(h('bdi', { dir: 'ltr' }, pos + 1, ' / ', count));
    return;
  }
  const flow = own(doc.flows, def.flow);
  const state = { doc, viewId: viewDef.id, paneKeys: [pane.key] };
  const current = { kind: 'flow', flow, flowId: def.flow, key: cursor.key, scenarioId: cursor.scenarioId,
    inputs: cursor.inputs, mode: cursor.mode, resolution: cursor.resolution, pos };
  const ui = { ctx, actions: { ...actions, select: ({ sel }) => actions.select(sel),
    steps: () => actions.setOverlay('steps'), pickScenario: ({ key, scenario }) => actions.pickScenario(key, scenario) } };
  const line = caption(state, current, ui);
  if (pos < 0) line.prepend(h('bdi', { class: 'vx-counter', dir: 'ltr' }, '0 / ', count, ' '));
  pane.foot.replaceChildren(line);
}

/** Shared stage for compare panes and before/after graph sides.
 * @param {object} host @param {object[]} panes @param {object} options
 */
export function createPanes(host, panes, options) {
  const { actions, viewDef: view, ctx, t, tx } = host;
  const graphs = panes.filter(p => p.def.type === 'graph');
  const family = graphs.length && graphUnion(graphs.map(p => p.def), view.modified);
  const aligned = family && geometry(family.union);
  const stream = host.mode === 'full';
  const global = stream && host.cursor(view.id);
  const modes = [];
  if (panes.length) modes.push('side');
  if (graphs.length === 2 && panes.length === 2) modes.push('overlay');
  if (options.files) modes.push('files');
  let mode = global?.paneMode ?? modes[0], overlay = 'both', tab = 0, root, content, controls, instances = [], focus = [];
  const phone = () => root.ownerDocument.documentElement.clientWidth < 700;
  let cursorIndex = 0;
  for (const [i, pane] of panes.entries()) {
    pane.hue ??= ['blue', 'purple', 'teal', 'orange'][i];
    if (stream && (pane.def.flow || pane.def.type === 'timeline' || pane.def.stages)) {
      pane.cursor = host.cursor(pane.key);
      pane.index = cursorIndex++;
    }
  }

  function projection() {
    return compareModel(panes.map(p => ({ flowId: p.def.flow, resolution: p.cursor?.resolution,
      count: p.instance?.player?.()?.count })), global?.pos ?? -1);
  }

  function switchTo(next, filter = 'both') {
    mode = next;
    overlay = filter;
    render();
    if (stream) actions.setPaneMode(mode);
    const key = next === 'overlay' ? filter : next;
    controls.querySelector('[data-vx-mode="' + key + '"]')?.focus({ preventScroll: true });
  }

  function modeButton(name, active, change, label) {
    return button('mode-' + name, tx(label).s, change, { 'aria-pressed': active,
      dataset: { vxAction: 'mode-' + name, vxMode: name } }, renderLabel(label, ctx));
  }

  function selectTab(i) {
    tab = i;
    for (const [n, p] of panes.entries()) {
      p.el.dataset.vxCurrent = String(n === i);
      p.tab?.setAttribute('aria-pressed', String(n === i));
    }
    if (panes[i].index !== undefined) actions.setFocusPane(panes[i].index);
    panes[i].instance.update(new Set(['size']), panes[i].cursor);
  }

  function dispose() {
    for (const instance of instances) instance.unmount();
    for (const pane of panes) pane.instance = null;
    instances = [];
  }

  function render() {
    dispose();
    content.replaceChildren();
    controls.replaceChildren();
    root.dataset.vxMode = mode;
    if (modes.length > 1) for (const key of modes) {
      controls.append(modeButton(key, key === mode, () => switchTo(key), t('changes.' + key)));
    }
    if (mode === 'files') {
      const files = options.files();
      instances.push(files);
      files.mount(content);
    } else if (mode === 'overlay') {
      const filters = h('div', { class: 'vx-choices' });
      for (const [i, key] of ['both', 'before', 'after'].entries()) {
        filters.append(modeButton(key, key === overlay, () => switchTo('overlay', key),
          i ? panes[i - 1].title() : t('changes.both')));
      }
      controls.append(filters);
      const side = overlay === 'both' ? family.union : family.sides[overlay === 'before' ? 0 : 1];
      const instance = compactGraph(host, family, aligned, side, overlay, options.related);
      instances.push(instance);
      instance.mount(content);
      instance.update(new Set());
    } else {
      const tabs = h('div', { class: 'vc-tabs' });
      if (panes.length > 2) controls.append(tabs);
      for (const [i, p] of panes.entries()) {
        const body = h('div', { class: 'vc-body', dataset: { vxView: p.def.id } });
        p.foot = h('footer', { class: 'vx-pane-caption' });
        p.el = h('section', { class: 'vc-pane', style: { '--vc-hue': 'var(--' + p.hue + '-ink)' },
          dataset: { vxPane: i, vxCurrent: tab === i, vxHue: p.hue },
          onpointerdown: () => { if (p.index !== undefined) actions.setFocusPane(p.index); }
        }, paneHeader(host, p, false), body, p.foot);
        content.append(p.el);
        if (panes.length > 2) {
          p.tab = button('pane-tab', tx(p.title()).s, () => selectTab(i),
            { 'aria-pressed': i === tab }, renderLabel(p.title(), ctx));
          tabs.append(p.tab);
        }
        const n = graphs.indexOf(p);
        if (n >= 0) {
          const side = family.sides[n];
          p.instance = compactGraph(host, family, view.align === false ? geometry(side) : aligned,
            side, null, options.related, own(host.doc.flows, p.def.flow));
        } else p.instance = options.child(p);
        instances.push(p.instance);
        p.instance.mount(body);
      }
      update(new Set());
    }
    for (const instance of instances) instance.focus?.(focus);
  }

  function update(changed) {
    if (changed.has('lang')) return render();
    if (mode !== 'side') {
      for (const instance of instances) instance.update(changed);
      return;
    }
    const { positions } = projection();
    for (const [i, p] of panes.entries()) {
      if (changed.size || p.def.type === 'graph') p.instance.update(changed, p.cursor);
      p.el.firstElementChild.replaceWith(paneHeader(host, p, positions[i].ended));
      footer(host, p, positions[i]);
    }
  }

  function player() {
    if (!stream || mode !== 'side') return null;
    const players = panes.map(p => p.cursor?.resolution ? beatPlayer(p.cursor, host) : p.instance.player?.()).filter(Boolean);
    const { count, pos, diverge } = projection();
    if (!count) return null;
    const order = ['error', 'retry', 'wait', 'warn', 'skip', 'info', 'ok'];
    return { kind: 'beats', key: view.id, count, pos, minPos: -1, diverge, fork: null,
      beats: players.find(p => p.count === count).beats,
      get marks() {
        return Array.from({ length: count }, (_, i) => {
          const marks = players.map(p => p.marks[i]).filter(Boolean);
          return { outcome: order.find(o => marks.some(m => m.outcome === o)) ?? 'ok',
            label: marks.map(m => m.label).join(' · ') };
        });
      },
      ms: i => Math.max(...players.filter(p => p.count > i).map(p => p.ms(i))),
      seek: actions.seek
    };
  }

  return {
    mount(el) {
      controls = h('nav', { class: 'vc-tools' });
      content = h('div', { class: 'vc-content' });
      root = h('div', { class: 'vc-stage vx-scroll-stage', dataset: { vxPanes: panes.length } }, controls, content);
      el.append(root);
      render();
    },
    update, player,
    focus(ids) { focus = ids; for (const instance of instances) instance.focus?.(ids); },
    focusOrder: () => [...new Set(instances.flatMap(v => v.focusOrder?.() ?? []))],
    describe(sel) { return options.describe?.(sel) ?? instances.map(v => v.describe?.(sel)).find(Boolean); },
    reveal(id) {
      if (options.related?.(id) && host.selection?.type === 'file' && mode !== 'files') {
        mode = 'files';
        render();
      }
      if (mode === 'side' && panes.length > 2 && phone()) {
        const found = panes.findIndex(p => p.instance.focusOrder?.().includes(id));
        if (found >= 0 && !panes[tab].instance.focusOrder?.().includes(id)) selectTab(found);
      }
      for (const instance of instances) {
        const rect = instance.reveal?.(id);
        if (rect) return rect;
      }
      return null;
    },
    selfCheck() {
      const findings = host.checkDom(root);
      for (const instance of instances) {
        const pane = panes.find(p => p.instance === instance);
        if (!pane || pane.el.getClientRects().length) findings.push(...(instance.selfCheck?.() ?? []));
      }
      return findings;
    },
    unmount() { dispose(); root.remove(); }
  };
}
