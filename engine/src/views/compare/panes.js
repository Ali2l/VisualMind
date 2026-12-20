import { h, svg, icon } from '../../core/dom.js';
import { hasSize } from '../../core/measure.js';
import { rovingTabindex } from '../../core/a11y.js';
import { dataText, renderLabel } from '../../core/rich.js';
import { effectiveBasis, effectiveStatus, evidenceLabel } from '../../shared/evidence.js';
import { own } from '../../shared/shapes.js';
import { basisBadge, combinedEvidence, outcomeBadge, statusBadge } from '../../ui/status.js';
import { button } from '../../ui/topbar.js';
import { renderJson } from '../../ui/json-view.js';
import { caption } from '../../ui/caption.js';
import { nodeFace } from '../graph/card.js';
import { layout } from '../graph/layout.js';
import { intersects } from '../graph/route.js';
import { marksAt, beatPlayer } from '../graph/packets.js';
import { participants } from '../sequence/model.js';
import { compareModel, graphUnion } from './model.js';

// Measure the actual labels, marks and evidence before routing. For an
// aligned pair, each slot must fit the larger of its two controls.
function geometry(root, model, projections) {
  const nodes = new Map(), titles = new Map(), edgeLabels = new Map();
  const bin = h('div', { class: 'vc-world vc-sizing', 'aria-hidden': true });
  for (const { controls } of projections) bin.append(...controls.values());
  root.append(bin);
  for (const { controls } of projections) for (const [id, el] of controls) {
    const sizes = el.dataset.vxEdge ? edgeLabels : el.dataset.vxGroup ? titles : nodes;
    const prior = sizes.get(id);
    sizes.set(id, { width: Math.max(prior?.width ?? 0, el.offsetWidth + 1),
      height: Math.max(prior?.height ?? 0, el.offsetHeight + 1) });
  }
  bin.remove();
  return layout({ ...model, layout: { ...model.layout, rankGap: 24 } }, { nodes, titles, edgeLabels });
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

// Each child compares against the badge in its own header, falling back
// to the enclosing label when the header has none.
function paneEvidence(host, pane, sides = []) {
  const { doc, ctx } = host;
  const { def, cursor } = pane;
  const flow = own(doc.flows, def.flow);
  const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
  const basis = effectiveBasis(doc, { flow, scenario, view: def });
  const items = [];
  if (!basis) {
    for (const side of sides) items.push(...side.nodes, ...side.edges);
    if (def.type === 'sequence') {
      for (const lane of participants(def, flow, doc.entities)) items.push(lane.entity);
    }
    if (cursor?.resolution) items.push(...cursor.resolution.steps);
    if (def.spans || def.stages) items.push(...(def.spans ?? def.stages));
  }
  const label = evidenceLabel({ basis, enclosing: ctx.evidence,
    statuses: items.map(item => effectiveStatus(item, doc, basis)) });
  return { ctx: { ...ctx, basis, evidence: label ?? ctx.evidence },
    badge: basis ? basisBadge(label, ctx) : statusBadge(label, ctx) };
}

// Compact graph projection. Empty slots have no control, label or selection
// target. Both projections and the overlay use the same world coordinates.
function graphControls(host, family, side, evidence, overlay, flow) {
  const { actions, t, tx, doc } = host;
  const { ctx } = evidence;
  const changeView = host.viewDef.type === 'changes';
  const controls = new Map();
  const declarations = new Map((doc.legend ?? []).map(item => [item.key, item]));
  const refs = item => item.from ? item.refs : own(doc.entities, item.id)?.refs;
  function status(type, id) {
    if (type === 'group' || overlay && overlay !== 'both') return 'unchanged';
    const change = family.status(type, id);
    return !overlay && !changeView && change !== 'unchanged' ? 'only' : change;
  }
  function mark(value) {
    if (value === 'unchanged') return null;
    const word = value === 'only' ? t('compare.only') : t('mark.' + value);
    return h('span', { class: 'vc-mark', title: word }, icon(value === 'only' ? 'plus' : value), word);
  }
  function control(type, id, item) {
    const change = status(type, id);
    const label = item.name ?? item.label;
    const name = label ? tx(label).s : item.from + ' → ' + item.to;
    const key = type === 'node' ? 'entity' : type;
    const data = type === 'node' ? { vxNode: id } : type === 'group' ? { vxGroup: id } : { vxEdge: id };
    const custom = declarations.get(item.kind);
    const face = type === 'node' && nodeFace(item, custom, custom?.label ?? t('graph.' + item.kind), ctx);
    const marker = mark(change);
    const members = overlay === 'both' ? family.sides.map(s =>
      type === 'node' ? s.index.nodes.get(id) : s.byKey.get(id)).filter(Boolean) : [item];
    const claim = type === 'group' ? { badges: [] } : combinedEvidence(members, ctx, refs);
    const el = button('pane-select', name, () => actions.select({ type: key, id }), {
      class: face ? 'vc-node vg-node' : 'vc-' + type, dir: ctx.dir,
      dataset: { vxAction: 'pane-select', ...data, vxChange: change, vxStatus: claim.status ?? '', hue: face?.hue }
    }, face?.tile, face?.copy ?? (label ? h('span', { class: 'vc-name' }, renderLabel(label, ctx)) : icon('arrow')),
    ...claim.badges, marker, flow && h('span', { class: 'vc-badges' }));
    if (marker) el.setAttribute('aria-label', name + ' · ' + marker.textContent);
    controls.set(id, el);
  }
  for (const g of side.groups) control('group', g.id, g);
  for (const node of side.nodes) control('node', node.id, node);
  for (const edge of side.edges) control('edge', edge.key, edge);
  return { side, controls, evidence, flow };
}

function compactGraph(host, projection, graph, overlay, related) {
  const { ctx } = host;
  const { bounds, boxes, paths } = graph;
  const { side, controls, flow } = projection;
  const world = h('div', { class: 'vc-world', dir: 'ltr', style: {
    width: bounds.width + 'px', height: bounds.height + 'px'
  } });
  const layer = svg('svg', { class: 'vc-links', 'aria-hidden': true });
  layer.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
  const links = new Map();
  function add(id, rect) {
    const el = controls.get(id);
    Object.assign(el.style, place(rect, bounds));
    world.append(el);
  }
  for (const g of side.groups) {
    const box = boxes.get(g.id);
    if (!box) continue;
    world.append(h('div', { class: 'vc-boundary', style: place(box, bounds) }));
    add(g.id, { ...box, height: box.title });
  }
  world.append(layer);
  for (const edge of side.edges) {
    const path = paths.get(edge.key);
    if (!path) continue;
    const line = arrow(path, edge, controls.get(edge.key).dataset.vxChange);
    links.set(edge.key, line);
    layer.append(line);
    if (path.label) add(edge.key, path.label);
  }
  for (const [id, box] of boxes) {
    if (box.expanded) continue;
    const node = side.index.nodes.get(id);
    if (node) add(id, box);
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
      const badges = el.querySelector('.vc-badges');
      if (badges) {
        badges.replaceChildren(...(mark?.badges ?? []).map(v => renderLabel(v, ctx)),
          ...(mark?.outcomes ?? []).map(step => icon(step.outcome)));
        badges.title = (mark?.badges ?? []).map(v => ctx.tx(v).s).join(' · ');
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
  const head = h('header', { class: 'vc-header' }, h('strong', null, renderLabel(pane.title(), ctx)),
    pane.evidence.badge);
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
  const { doc, viewDef, actions } = host;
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
  const ui = { ctx: pane.evidence.ctx, actions: { ...actions, select: ({ sel }) => actions.select(sel),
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
  const stream = host.mode === 'full';
  const global = stream && host.cursor(view.id);
  const modes = [];
  if (panes.length) modes.push('side');
  if (graphs.length === 2 && panes.length === 2) modes.push('overlay');
  if (options.files) modes.push('files');
  let mode = global?.paneMode ?? modes[0], overlay = 'both', tab = 0, root, content, controls, instances = [], focus = [];
  const phone = () => root.ownerDocument.documentElement.clientWidth < 760;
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
    const pane = panes[i];
    pane.instance.update(new Set(['size']), pane.def.type === 'graph' ? pane.cursor : undefined);
  }

  function dispose() {
    for (const instance of instances) instance.unmount();
    for (const pane of panes) pane.instance = null;
    instances = [];
  }

  function render() {
    // A changes view can itself be inside a hidden comparison tab.
    // Its sizing bin must be measurable before graph geometry is built.
    if (!hasSize(root)) return;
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
      const projections = [family.union, ...family.sides].map((side, i) => {
        const evidence = i ? paneEvidence(host, graphs[i - 1], [side]) :
          paneEvidence(host, { def: view }, family.sides);
        return graphControls(host, family, side, evidence, ['both', 'before', 'after'][i]);
      });
      const projection = projections[overlay === 'both' ? 0 : overlay === 'before' ? 1 : 2];
      if (projection.evidence.badge) controls.append(projection.evidence.badge);
      const instance = compactGraph(host, projection, geometry(root, family.union, projections), overlay, options.related);
      instances.push(instance);
      instance.mount(content);
      instance.update(new Set());
    } else {
      const projections = graphs.map((pane, i) => {
        pane.evidence = paneEvidence(host, pane, [family.sides[i]]);
        pane.graph = graphControls(host, family, family.sides[i], pane.evidence, null, own(host.doc.flows, pane.def.flow));
        return pane.graph;
      });
      const aligned = family && view.align !== false && geometry(root, family.union, projections);
      const tabs = h('div', { class: 'vc-tabs' });
      if (panes.length > 2) controls.append(tabs);
      for (const [i, p] of panes.entries()) {
        if (!p.graph) p.evidence = paneEvidence(host, p);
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
        if (p.graph) {
          const graph = aligned || geometry(root, p.graph.side, [p.graph]);
          p.instance = compactGraph(host, p.graph, graph, null, options.related);
        } else p.instance = options.child(p);
        instances.push(p.instance);
        p.instance.mount(body);
      }
      update(new Set());
    }
    for (const instance of instances) instance.focus?.(focus);
  }

  function update(changed) {
    if (!instances.length || changed.has('lang') || changed.has('cursor')) return render();
    if (mode !== 'side') {
      for (const instance of instances) instance.update(changed);
      return;
    }
    const { positions } = projection();
    const minimum = Math.max(0, ...panes.map(p => p.instance.minimumWidth?.() ?? 0));
    if (content.clientWidth) content.classList.toggle('vc-stacked', minimum > 0 &&
      (minimum + 2) * panes.length + 12 * (panes.length - 1) > content.clientWidth);
    for (const [i, p] of panes.entries()) {
      if (p.graph) p.instance.update(changed, p.cursor);
      else if (changed.size) p.instance.update(changed);
      p.el.firstElementChild.replaceWith(paneHeader(host, p, positions[i].ended));
      footer(host, p, positions[i]);
    }
  }

  function player() {
    if (!stream || mode !== 'side' || !instances.length) return null;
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
      if (!hasSize(root)) return null;
      if (options.related?.(id) && host.selection?.type === 'file' && mode !== 'files') {
        mode = 'files';
        render();
      }
      if (mode === 'side' && panes.length > 2 && phone()) {
        const found = panes.findIndex(p => p.instance.focusOrder?.().includes(id));
        if (found >= 0 && !panes[tab].instance.focusOrder?.().includes(id)) selectTab(found);
      }
      for (const [i, instance] of instances.entries()) {
        if (mode === 'side' && !hasSize(panes[i].el)) continue;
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
