import { h, svg, icon, on, clear } from '../../core/dom.js';
import { createMeasure } from '../../core/measure.js';
import { createPanZoom, zoomAbout } from '../../core/panzoom.js';
import { dataText, renderLabel, sentence } from '../../core/rich.js';
import { combinedEvidence, itemBadge } from '../../ui/status.js';
import { defaultStatus, effectiveBasis } from '../../shared/evidence.js';
import { own } from '../../shared/shapes.js';
import { dirOf } from '../../shared/text.js';
import { nodeFace } from './card.js';
import { schema } from './schema.js';
import { strings } from './strings.js';
import { visibleModel, keyedEdges, filtersOf } from './model.js';
import { fitBounds, layout, project, stageArea, storyFrame } from './layout.js';
import { center, edgeBox, pointAt, intersects, crossesBox, titleBox } from './route.js';
import { marksAt, beatPlayer, packet, packetBadge, travelPath } from './packets.js';

function button(action, props, ...children) {
  return h('button', { type: 'button', ...props, dataset: { vxAction: action, ...props.dataset } }, ...children);
}

function position(el, rect) {
  el.style.transform = `translate(${rect.x}px, ${rect.y}px)`;
  if (rect.width) el.style.inlineSize = rect.width + 'px';
  if (rect.height) el.style.blockSize = rect.height + 'px';
}

function line(d, name) {
  const path = svg('path', { class: name });
  path.setAttribute('d', d);
  return path;
}

// Measure once at the smallest normal zoom. A camera move then changes
// only the transform, never the line breaks, routes or shape of a card.
const minZoom = 0.8;

// Arrowheads use local coordinates so instances need no shared SVG ids.
function head(layer, points, end, style) {
  const p = end ? points.at(-1) : points[0], q = end ? points.at(-2) : points[1];
  const angle = Math.atan2(p.y - q.y, p.x - q.x) * 180 / Math.PI;
  const shape = style === 'diamond' ? 'M0 0 -7 -5 -14 0 -7 5 Z' :
    style === 'open' ? 'M-9 -5 0 0 -9 5' : 'M-10 -5 0 0 -10 5 Z';
  const arrow = line(shape, 'vg-head vg-' + style);
  arrow.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle})`);
  layer.append(arrow);
}

function strokeFor(path, edge, step, reverse) {
  const { d, points } = path;
  const kind = step ? step.kind : edge.kind;
  const group = svg('g', { class: 'vg-line', dataset: { kind, vxAction: 'graph-select', vxEdgeLine: edge?.key ?? '',
    outcome: step?.outcome ?? '', temporary: !edge } });
  const stroke = line(d, 'vg-stroke');
  group.append(stroke);
  if (edge && !step) group.append(line(d, 'vg-hit'));
  if (kind !== 'relation' && kind !== 'contains') {
    const style = ['implements', 'inherits'].includes(kind) ? 'hollow' :
      step?.async || ['event', 'response', 'return', 'async', 'dependency'].includes(kind) ? 'open' : 'solid';
    head(group, points, !reverse, style);
    if (edge?.bidir && !step) head(group, points, false, style);
  } else if (kind === 'contains') head(group, points, false, 'diamond');
  return { group, stroke };
}

// Order sameAs components by the referenced root, then by authored order.
function family(doc, view) {
  function base(v) {
    const visited = new Set();
    while (v.layout?.sameAs && !visited.has(v.id)) {
      visited.add(v.id);
      const next = doc.views.find(x => x.id === v.layout.sameAs);
      if (!next) break;
      v = next;
    }
    return v;
  }
  const first = base(view);
  return [first, ...doc.views.filter(v => v.type === 'graph' && v.id !== first.id && base(v).id === first.id)];
}

function union(views) {
  if (views.length === 1) return views[0];
  const nodes = new Map(), groups = new Map(), edges = new Map();
  for (const v of views) {
    for (const n of v.nodes) if (!nodes.has(n.id)) nodes.set(n.id, n);
    for (const g of v.groups ?? []) if (!groups.has(g.id)) groups.set(g.id, g);
    for (const e of keyedEdges(v)) if (!edges.has(e.key)) edges.set(e.key, e);
  }
  return { ...views[0], nodes: [...nodes.values()], groups: [...groups.values()], edges: [...edges.values()] };
}

/** @param {object} host @returns {object} */
function create(host) {
  const { doc, viewDef: view, actions, motion, tx, t } = host;
  const key = schema.cursors(view)[0]?.key;
  const flow = own(doc.flows, view.flow);
  const familyViews = family(doc, view), combined = union(familyViews);
  const cache = host.layoutCache ?? new Map();
  const declarations = new Map((doc.legend ?? []).map(item => [item.key, item]));
  const initial = visibleModel(view);
  const collapsed = new Set(initial.collapsed), expandedRows = new Set(), filters = new Set();
  const controls = new Map(), marks = new Map(), lines = new Map(), wrappers = new Map();
  const travel = {}, movement = {}, camera = {};
  const inMenu = !!host.toolMenu;
  const band = host.mode === 'full' ? 'full' : 'compact';
  const cleanups = [];
  let stage, world, layer, overlay, decoration, toolbar, navigation, tooltip, pan, measure;
  let sizes, model, graph, cursor, context, lastPos, lastResolution, layoutWidth, rankGap;
  let order = [], focused, selection = host.selection, spotlight = [], reach = null, hovered, timer;
  let legendOpen = false, suppressStep = false, fitted = false, reported = false;
  let transform = { x: 0, y: 0, k: 1 }, adjustment = { x: 0, y: 0, k: 1 };
  let overview = false, syncing = false, manual = false, fittedArea;
  const hasSize = () => stage.clientWidth > 0 && stage.clientHeight > 0;
  const viewport = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const paused = () => actions.pause?.();
  const getCursor = () => key ? host.cursor(key) : null;
  const local = (name, params) => {
    const value = t('graph.' + name, params);
    if (value && value !== 'graph.' + name) return value;
    return (strings[context.lang][name] ?? name).replace(/\{(\w+)\}/g, (_, k) => params?.[k] ?? '');
  };
  const nameOf = id => model.index.nodes.get(id)?.name ?? model.index.groups.get(id)?.label ?? id;
  const edgeName = e => local('connection', { from: tx(nameOf(e.from)).s, to: tx(nameOf(e.to)).s });
  const kindName = kind => tx(declarations.get(kind)?.label).s || local(kind);
  const idFor = key => model.representative.get(key) ?? model.representative.get(model.index.covers.get(key)) ??
    model.byKey.get(key)?.key;
  const viewModel = () => visibleModel(view, { collapsed, band, filters, entities: doc.entities });
  const fallback = () => {
    if (reported) return;
    reported = true;
    const error = { source: 'layout', message: local('fallback'), path: view.id };
    if (host.reportError) host.reportError(error);
    else host.errors?.push(error);
  };

  function refresh() {
    const lang = tx('').lang;
    const scenario = flow?.scenarios.find(s => s.id === cursor?.scenarioId);
    const basis = effectiveBasis(doc, { view, flow, scenario });
    context = { doc, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', tx, t, actions, motion,
      basis, evidence: host.ctx?.evidence, status: defaultStatus(basis, false) };
  }

  function badge(item, refs) {
    return itemBadge(item.status, context, refs);
  }

  function label(value, className) {
    return h('span', { class: className, dir: context.dir }, renderLabel(value, context));
  }

  function nodeCard(n) {
    const custom = declarations.get(n.kind);
    const name = tx(n.name).s;
    const { tile, copy, hue } = nodeFace(n, custom, kindName(n.kind), context);
    const evidence = badge(n, own(doc.entities, n.id)?.refs);
    if (evidence) copy.append(evidence);
    const hops = reach?.get(n.id);
    if (hops) copy.append(h('bdi', { class: 'vg-hops', dir: 'ltr' }, hops));
    const el = button('graph-select', { class: 'vg-node', dir: context.dir, tabindex: -1, title: name,
      'aria-label': name + ' · ' + kindName(n.kind), dataset: { vxNode: n.id, kind: n.kind, drill: !!n.drill,
        hue, emphasis: n.emphasis ?? '', vxStatus: n.status ?? '' }
    }, tile, copy);
    el.append(markRow());
    if (n.rows?.length) {
      const rows = h('span', { class: 'vg-rows', dir: 'ltr' });
      for (const row of n.rows.slice(0, expandedRows.has(n.id) ? undefined : 12)) {
        rows.append(h('span', { class: 'vg-row' }, row.key && h('bdi', { dir: 'ltr' }, row.key.toUpperCase()),
          renderLabel(row.name, context), row.type && renderLabel(row.type, context),
          row.note && renderLabel(row.note, context)));
      }
      if (!expandedRows.has(n.id) && n.rows.length > 12) rows.append(h('span', { class: 'vg-row-spacer' }));
      el.append(rows);
    }
    return el;
  }

  function groupTab(g) {
    const title = tx(g.label).s;
    const members = g.collapsed ? ' · ' + t('item.members', { n: g.count }) : '';
    return button('graph-toggle', { class: 'vg-tab', dir: context.dir, tabindex: -1,
      'aria-label': local(g.collapsed ? 'expand' : 'collapse') + ' · ' + title + members, 'aria-expanded': !g.collapsed,
      dataset: { vxGroup: g.id }, title
    }, icon(g.collapsed ? 'plus' : 'minus'), label(g.label, 'vg-name'),
    g.collapsed && sentence('item.members', { n: g.count }, context), g.collapsed && markRow());
  }

  function edgePlate(e) {
    const count = e.count > 1;
    const glyph = ['data', 'event'].includes(e.kind) && icon(e.kind);
    const { status, badges } = combinedEvidence(e.members, context);
    const visible = count || e.label || badges.length || glyph;
    return button('graph-select', { class: 'vg-plate', dir: context.dir, tabindex: -1,
      'aria-label': [edgeName(e), tx(e.label).s, count ? e.count : null].filter(Boolean).join(' · '),
      dataset: { vxEdge: e.key, vxStatus: status ?? '', blank: !visible, merged: count }
    }, h('span', { class: 'vg-edge-copy' }, count && h('bdi', { dir: 'ltr' }, '×' + e.count),
      !count && glyph, !count && e.label && label(e.label, 'vg-edge-label'), ...badges), markRow());
  }

  function markRow() {
    return h('span', { class: 'vg-marks', dir: context.dir });
  }

  function readSizes() {
    const bin = h('div', { class: 'vg-world vg-sizing', 'aria-hidden': true, dataset: { band } });
    const nodes = new Map(), titles = new Map(), labels = new Map(), entries = [];
    const samples = new Map();
    // Opening the chapter must not reserve space for future packets. On a
    // phone, measure the current beat too so both endpoints can share a frame.
    function sample(frame) {
      for (const [id, value] of frame) {
        const signature = JSON.stringify([value.failure, value.count, value.work?.length, value.inputs,
          value.badges, value.outcomes.map(s => [s.outcome, s.attempt]), value.packets?.map(s => s.reason ?? s.label)]);
        if (!samples.has(id)) samples.set(id, new Map());
        samples.get(id).set(signature, value);
      }
    }
    if (inMenu && (cursor?.pos < 0 || stage.clientWidth < 500)) sample(marksAt(model, cursor, flow).marks);
    else marksAt(model, cursor, flow, sample);
    function add(table, key, el) {
      const serial = entries.length;
      table.set(serial, el);
      entries.push(key);
      bin.append(el);
    }
    function measureRows(table, id, control) {
      if (control.dataset.blank !== 'true') add(table, id, control);
      for (const value of samples.get(id)?.values() ?? []) {
        const parts = passMarks(value);
        if (!parts.length) continue;
        const sample = control.cloneNode(true);
        sample.querySelector('.vg-marks').append(...parts);
        add(table, id, sample);
      }
    }
    // Two branches can share a phone-width rank at the label floor.
    // Leave single nodes the full width, especially drill-down titles.
    const branchWidth = Math.floor(((stage.clientWidth - 24) / minZoom - 16) / 2) - 1;
    for (const v of familyViews) {
      const visible = visibleModel(v, { collapsed });
      const children = new Map();
      if (inMenu && stage.clientWidth < 500 && v.layout?.mode === 'layered' && !v.groups?.length) {
        for (const edge of visible.edges) {
          if (!children.has(edge.from)) children.set(edge.from, new Set());
          children.get(edge.from).add(edge.to);
        }
      }
      const siblings = new Set([...children.values()].flatMap(ids => ids.size > 1 ? [...ids] : []));
      for (const n of v.nodes) {
        const card = nodeCard(n);
        if (siblings.has(n.id)) card.style.maxInlineSize = Math.min(270, Math.max(180, branchWidth)) + 'px';
        measureRows(nodes, n.id, card);
      }
      for (const g of visible.groups) {
        if (g.collapsed) measureRows(nodes, g.id, groupTab(g));
        else add(titles, g.id, groupTab(g));
      }
      for (const e of visible.edges) measureRows(labels, e.key, edgePlate(e));
    }
    stage.append(bin);
    const measured = measure.read(nodes, labels);
    const headers = measure.read(titles, new Map()).nodes;
    bin.remove();
    function maxima(values) {
      const result = new Map();
      for (const [serial, size] of values) {
        const id = entries[serial], old = result.get(id);
        // offsetWidth rounds fractional advances, so reserve the pixel that
        // can otherwise push the last word or flex item onto another line.
        result.set(id, { width: Math.max(old?.width ?? 0, size.width + 1), height: Math.max(old?.height ?? 0, size.height + 1) });
      }
      return result;
    }
    sizes = { nodes: maxima(measured.nodes), titles: maxima(headers), edgeLabels: maxima(measured.edgeLabels) };
  }

  function rankSpacing() {
    if (!inMenu || combined.layout?.spacing !== 'normal' || combined.groups?.length) return;
    if (stage.clientWidth < 500) return 16;
    if (stage.clientHeight < 540 && (cursor?.pos ?? -1) < 0) return 24;
    return combined.nodes.length <= 5 ? 80 : 64;
  }

  function geometry(set) {
    layoutWidth = stage.clientWidth;
    const narrow = layoutWidth <= 800 || (inMenu && combined.nodes.length <= 5 && !combined.layout?.dir);
    rankGap = rankSpacing();
    const nodeGap = rankGap && layoutWidth < 500 ? 16 :
      rankGap && layoutWidth >= 600 && combined.nodes.length <= 5 ? 88 : 40;
    const cacheKey = JSON.stringify(['graph', combined.id, narrow, rankGap, nodeGap, [...set].sort(), [...expandedRows].sort(),
      ...[...sizes.nodes, ...sizes.titles, ...sizes.edgeLabels].map(([id, v]) => [id, v.width, v.height])]);
    if (!cache.has(cacheKey)) {
      const source = visibleModel(combined, { collapsed: set });
      if (narrow && [undefined, 'layered', 'lanes'].includes(source.layout.mode)) {
        source.layout = { ...source.layout, dir: 'TB' };
      }
      source.layout = { ...source.layout, rankGap, nodeGap };
      const result = layout(source, sizes);
      cache.set(cacheKey, result);
    }
    const result = cache.get(cacheKey);
    if (result.fallback) fallback();
    return combined === view ? result : project(visibleModel(view, { collapsed: set }), result.boxes, sizes);
  }

  function addObject(item, group) {
    const { id } = item, box = graph.boxes.get(id);
    const wrap = h('div', { class: 'vg-object', dataset: { element: id, expanded: box.expanded, depth: item.depth ?? 0 } });
    position(wrap, box);
    const control = group ? groupTab(item) : nodeCard(item);
    let row = wrap;
    if (box.expanded) {
      row = h('div', { class: 'vg-header', dir: context.dir });
      const title = titleBox(box);
      position(row, { ...title, x: title.x - box.x, y: title.y - box.y });
      wrap.append(row);
    }
    row.append(control);
    if (group) {
      row.append(button('graph-group-info', { class: 'vg-extra', tabindex: -1,
        'aria-label': t('item.details'), title: t('item.details') }, icon('info')));
    }
    if (item.drill) {
      wrap.append(button('graph-drill', { class: 'vg-extra', tabindex: -1,
        'aria-label': t('item.open'), title: t('item.open') }, icon('external-link')));
    }
    if (item.rows?.length > 12 && !expandedRows.has(id)) {
      wrap.append(button('graph-rows', { class: 'vg-more', tabindex: -1 },
        sentence('item.more', { n: item.rows.length - 12 }, context)));
    }
    wrappers.set(id, wrap);
    controls.set(id, control);
    if (!box.expanded) marks.set(id, control.querySelector('.vg-marks'));
    world.append(wrap);
  }

  function addEdge(edge) {
    const path = graph.paths.get(edge.key);
    if (!path) return;
    const { group } = strokeFor(path, edge);
    layer.append(group);
    lines.set(edge.key, group);
    const control = edgePlate(edge);
    const wrap = h('div', { class: 'vg-edge', dataset: { element: edge.key } });
    position(wrap, edgeBox(path));
    wrap.append(control);
    controls.set(edge.key, control);
    wrappers.set(edge.key, wrap);
    marks.set(edge.key, control.querySelector('.vg-marks'));
    world.append(wrap);
    if (edge.kind === 'relation') {
      edge.card?.forEach((value, i) => {
        const p = pointAt(path, i ? 0.85 : 0.15);
        const el = label(value, 'vg-cardinality');
        position(el, p);
        world.append(el);
      });
    }
  }

  function rank(id) {
    const box = graph.boxes.get(id);
    if (box) return { rank: box.rank, x: box.x };
    const point = pointAt(graph.paths.get(id), 0.5);
    return { rank: graph.boxes.get(model.byKey.get(id).from).rank + 0.5, x: point.x };
  }

  function rove(id, move = false) {
    focused = controls.has(id) ? id : order[0];
    for (const [key, el] of controls) el.tabIndex = key === focused ? 0 : -1;
    if (move) controls.get(focused)?.focus({ preventScroll: true });
  }

  function render(restore = false, animate = false) {
    motion.cancel(travel);
    motion.cancel(movement);
    hideTip();
    controls.clear();
    lines.clear();
    marks.clear();
    wrappers.clear();
    clear(world);
    tooltip.dir = context.dir;
    model = viewModel();
    world.dataset.band = band;
    for (const g of model.groups) addObject(g, true);
    layer = svg('svg', { class: 'vg-lines', 'aria-hidden': true });
    overlay = svg('g', { class: 'vg-active' });
    world.append(layer);
    for (const e of model.edges) addEdge(e);
    layer.append(overlay);
    for (const n of model.nodes) addObject(n, false);
    decoration = h('div', { class: 'vg-decorations' });
    world.append(decoration);
    order = [...controls.keys()].sort((a, b) => rank(a).rank - rank(b).rank || rank(a).x - rank(b).x);
    rove(idFor(focused), restore);
    return draw(animate);
  }

  function neighbourhood(id) {
    const set = new Set([id]);
    for (const edge of model.edges) {
      if (edge.key === id || edge.from === id || edge.to === id) {
        set.add(edge.from).add(edge.to).add(edge.key);
      }
    }
    return set;
  }

  function emphasis(state) {
    const selected = !selection?.viewId || selection.viewId === view.id ? idFor(selection?.id) : null;
    let owner, focus;
    if (spotlight.length) {
      owner = 'tour';
      focus = new Set(spotlight.map(idFor));
    } else if (selected) {
      owner = 'selection';
      focus = neighbourhood(selected);
    } else if (cursor?.pos >= 0 && !suppressStep) {
      owner = 'step';
      focus = state.participants;
    } else if (filters.size) {
      owner = 'filter';
      focus = model.matches;
    }
    for (const [id, el] of controls) {
      const mark = state.marks.get(id);
      const dim = !!focus && !focus.has(id) && selected !== id && !mark?.active && !mark?.sender;
      for (const target of [wrappers.get(id), lines.get(id)]) {
        if (!target) continue;
        target.dataset.dim = String(dim && !graph.boxes.get(id)?.expanded);
        target.dataset.selected = String(id === selected);
      }
      el.setAttribute('aria-pressed', String(id === selected));
    }
    showTools(owner);
  }

  function passMarks(value) {
    const parts = [];
    if (value.failure) parts.push(h('span', { class: 'vg-failure' }, icon('failure-pin'),
      t(value.failure === 'confirmed' ? 'failure.point' : 'failure.suspected')));
    if (value.count) {
      const last = value.last === 'error' ? 'error' : ['retry', 'wait'].includes(value.last) ? 'wait' : 'ok';
      parts.push(h('span', { class: 'vg-pass', dataset: { last: value.last } },
        icon(last), value.count > 1 && h('bdi', { dir: 'ltr' }, '×' + value.count)));
    }
    for (const id of value.work ?? []) {
      parts.push(h('span', { dataset: { vxStep: id }, title: local('compute') }, icon('compute')));
    }
    for (const input of value.inputs ?? []) {
      const text = input.option ? renderLabel(input.option, context) :
        typeof input.value === 'boolean' ? t(input.value ? 'input.on' : 'input.off') : dataText(String(input.value), context);
      parts.push(h('span', { class: 'vg-badge' }, renderLabel(input.label, context), ' · ', text));
    }
    for (const s of value.outcomes) {
      if (s.outcome !== 'ok' && !value.packets?.some(p => p.id === s.id)) parts.push(h('span', { dataset: { outcome: s.outcome } },
        icon(s.outcome), s.outcome === 'retry' && s.attempt && h('bdi', { dir: 'ltr' }, s.attempt)));
    }
    for (const text of value.badges) parts.push(label(text, 'vg-badge'));
    for (const step of value.packets ?? []) parts.push(packetBadge(step, context));
    return parts;
  }

  function draw(animate) {
    motion.cancel(travel);
    clear(overlay);
    clear(decoration);
    const state = marksAt(model, cursor, flow);
    for (const [id, el] of controls) {
      const value = state.marks.get(id);
      const active = String(!!value?.active);
      el.dataset.vxActive = active;
      el.dataset.visited = String(value?.count ?? 0);
      el.dataset.sender = String(!!value?.sender);
      wrappers.get(id).dataset.affected = String(!!value?.affected);
      marks.get(id)?.replaceChildren(...(value ? passMarks(value) : []));
      const line = lines.get(id);
      if (line) {
        line.dataset.vxActive = active;
        line.dataset.visited = el.dataset.visited;
        line.dataset.affected = wrappers.get(id).dataset.affected;
      }
    }
    for (const link of state.current) {
      const path = travelPath(link, graph);
      const { group, stroke } = strokeFor(path, model.byKey.get(link.edge), link.step, link.reverse);
      group.dataset.vxStep = link.step.id;
      overlay.append(group);
      if (link.temporary) {
        const question = h('span', { class: 'vg-unknown', title: t('status.unknown') }, icon('unknown'));
        position(question, pointAt(path, 0.5));
        decoration.append(question);
      }
      if (animate) {
        const dock = [...(marks.get(link.edge ?? link.to)?.querySelectorAll('[data-vx-docked]') ?? [])]
          .find(el => el.dataset.vxDocked === link.step.id);
        if (dock) packet(decoration, link, stroke, context, dock, travel);
      }
    }
    const outside = stage.querySelector('[data-vx-outside]');
    outside.hidden = !state.outside.length;
    outside.textContent = state.outside.length ? t('caption.outside') : '';
    outside.dataset.vxOutside = state.outside.join(' ');
    emphasis(state);
    return state;
  }

  function showTools(owner) {
    const before = stage.ownerDocument.activeElement;
    const restore = toolbar.contains(before) && before.dataset.vxAction;
    clear(toolbar);
    toolbar.dir = context.dir;
    navigation.dir = context.dir;
    if (host.mode === 'figure') return;
    if (navigation.lang !== context.lang) {
      navigation.lang = context.lang;
      clear(navigation);
      for (const name of ['zoomout', 'zoomin', 'fit']) {
        const text = name === 'fit' ? local('fitAll') : t('tool.' + name);
        navigation.append(button('graph-' + name, { class: inMenu ? 'vx-button' : '',
          'aria-label': text, title: text }, icon(name), inMenu && name === 'fit' && text));
      }
    }
    if (owner && (!actions.clearFocus || owner === 'filter')) {
      const word = t('focus.' + owner, { n: (cursor?.pos ?? 0) + 1 });
      toolbar.append(button('graph-clear', { class: inMenu ? 'vx-button' : '', 'aria-label': t('focus.clear'), title: t('focus.clear'),
        dataset: { owner } }, sentence('focus.chip', { owner: word }, context), icon('close')));
    }
    if (!inMenu) toolbar.append(button('graph-legend', { 'aria-expanded': legendOpen, 'aria-label': t('legend'),
      title: t('legend') }, icon('legend')));
    if (inMenu || legendOpen) {
      const menu = h('div', { class: inMenu ? 'vx-choices' : 'vg-legend' });
      const entries = new Set(view.nodes.flatMap(n => filtersOf(n, doc.entities)));
      for (const value of entries) {
        const k = value.slice(value.indexOf(':') + 1);
        const kind = value.startsWith('kind:'), status = value.startsWith('status:');
        menu.append(button('graph-filter', { class: inMenu ? 'vx-button' : '', dataset: { filter: value }, 'aria-pressed': filters.has(value) },
          (kind || status) && icon(k), renderLabel(kind ? kindName(k) : status ? t('status.' + k) : k, context)));
      }
      toolbar.append(menu);
    }
    if (restore) {
      const buttons = [...toolbar.querySelectorAll('button')];
      const next = buttons.find(el => el.dataset.vxAction === restore && el.dataset.filter === before.dataset.filter);
      (next ?? buttons[0])?.focus({ preventScroll: true });
    }
  }

  // A distant plate may not fit even at the minimum readable zoom. Use
  // the routed box so panning can reveal it again without remeasuring.
  function frameLabels({ x, y, k }) {
    const { width, height } = viewport();
    for (const [id, { label }] of graph.paths) {
      if (!label) continue;
      const left = x + label.x * k, top = y + label.y * k;
      const clipped = left < 0 || top < 0 || left + label.width * k > width || top + label.height * k > height;
      wrappers.get(id).style.visibility = clipped ? 'hidden' : '';
    }
  }

  function applyTransform(next) {
    transform = next;
    frameLabels(next);
    const { x, y, k } = next;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    const out = navigation.querySelector('[data-vx-action="graph-zoomout"]');
    const into = navigation.querySelector('[data-vx-action="graph-zoomin"]');
    if (out) out.disabled = k <= minZoom;
    if (into) into.disabled = k >= 1;
  }

  // An explicit overview may be smaller than the pan controller's floor.
  function placeViewport(next) {
    if (next.k !== pan.transform.k) {
      const { width, height } = viewport();
      const k = Math.max(0.25, Math.min(1, next.k));
      syncing = true;
      pan.fit({ x: 0, y: 0, width: width / k, height: height / k }, 0);
      syncing = false;
    }
    const raw = pan.transform;
    adjustment = { x: (next.x - raw.x) / raw.k, y: (next.y - raw.y) / raw.k, k: next.k / raw.k };
    applyTransform(next);
  }

  function change(raw) {
    if (syncing) return;
    motion.cancel(camera);
    manual = true;
    paused();
    fitted = false;
    const requested = raw.k * adjustment.k;
    const k = Math.min(1, Math.max(Math.min(minZoom, transform.k), requested));
    const next = { x: raw.x + raw.k * adjustment.x, y: raw.y + raw.k * adjustment.y, k };
    if (requested !== k) {
      // Clamp the pointer-centred translation by the same fraction as zoom.
      const fraction = (k - transform.k) / (requested - transform.k);
      next.x = transform.x + (next.x - transform.x) * fraction;
      next.y = transform.y + (next.y - transform.y) * fraction;
    }
    if (requested !== k || adjustment.k !== 1 && k <= 1) placeViewport(next);
    else applyTransform(next);
  }

  function availableArea(bounds) {
    const rect = stage.getBoundingClientRect();
    if (inMenu) {
      const pad = rect.width < 500 || rect.height < 400 ? 12 : 24;
      return { x: pad, y: pad, width: Math.max(1, rect.width - 2 * pad), height: Math.max(1, rect.height - 2 * pad) };
    }
    const insets = { left: 0, right: 0, top: 0, bottom: 0 };
    for (const el of [toolbar, navigation]) {
      const control = el.getBoundingClientRect();
      if (!control.width || !control.height) continue;
      if (el === toolbar) insets.top = control.bottom - rect.top;
      else insets.bottom = rect.bottom - control.top;
      if (control.left - rect.left < rect.right - control.right) {
        insets.left = Math.max(insets.left, control.right - rect.left);
      } else insets.right = Math.max(insets.right, rect.right - control.left);
    }
    return stageArea(bounds, rect, insets);
  }

  function frameStep(state, area) {
    const active = new Set(), neighbours = new Set();
    for (const [id, value] of state.marks) {
      if (value.active && graph.boxes.has(id)) active.add(id);
    }
    for (const [id, value] of state.marks) if (value.sender) active.add(id);
    const r = cursor?.resolution;
    for (const i of r?.beats[cursor.pos] ?? []) {
      for (const id of r.steps[i].focus ?? []) if (idFor(id)) active.add(idFor(id));
    }
    for (const link of state.current) if (link.edge) active.add(link.edge);
    if (!active.size) {
      const entry = r?.steps[0];
      active.add(idFor(entry?.from ?? entry?.at) ?? idFor(view.nodes[0]?.id));
    }
    if (!world.contains(stage.ownerDocument.activeElement)) rove(active.values().next().value);
    for (const id of active) {
      for (const peer of neighbourhood(id)) neighbours.add(peer);
      for (const group of model.index.ancestors.get(id) ?? []) neighbours.add(group);
    }
    return storyFrame(graph, active, neighbours, area, minZoom, inMenu ? viewport() : area);
  }

  function fitGraph(state, animate = false) {
    motion.cancel(camera);
    fitted = false;
    if (!hasSize()) {
      fittedArea = undefined;
      return;
    }
    hideTip();
    const area = availableArea(graph.bounds);
    fittedArea = area;
    const whole = fitBounds(graph.bounds, area, 1);
    const fits = overview || whole.k >= minZoom;
    const next = fits ? whole : frameStep(state, area);
    const start = transform;
    if (!animate || start.k < minZoom || (start.x === next.x && start.y === next.y && start.k === next.k)) {
      placeViewport(next);
      fitted = fits;
      return;
    }
    motion.tween({ scope: camera, ms: 360, ease: t => t * t * (3 - 2 * t),
      update(t) {
        if (t === 1) return placeViewport(next);
        placeViewport({ x: start.x + (next.x - start.x) * t, y: start.y + (next.y - start.y) * t,
          k: start.k + (next.k - start.k) * t });
      },
      done() { fitted = fits; }
    });
  }

  function fit() {
    paused();
    overview = true;
    manual = false;
    fitGraph();
  }

  function zoom(direction) {
    motion.cancel(camera);
    manual = true;
    paused();
    fitted = false;
    const factor = direction < 0 ? Math.max(1 / 1.2, minZoom / transform.k) : Math.min(1.2, 1 / transform.k);
    if (factor === 1) return;
    if (direction < 0 && factor >= 1) return;
    const { width, height } = viewport();
    placeViewport(zoomAbout(transform, { x: width / 2, y: height / 2 }, factor));
  }

  function relayout(id, restore) {
    motion.cancel(camera);
    const old = graph, anchor = old.boxes.get(id);
    readSizes();
    graph = geometry(collapsed);
    const target = graph.boxes.get(id);
    const state = render(restore);
    fitted = false;
    if (overview || !anchor || !target) {
      overview = manual = false;
      fitGraph(state);
      bringIntoView(id);
      return;
    }
    const dx = anchor.x - target.x, dy = anchor.y - target.y;
    placeViewport({ x: transform.x + dx * transform.k, y: transform.y + dy * transform.k, k: transform.k });
    const tween = t => {
      layer.style.opacity = String(Math.abs(2 * t - 1));
      for (const [key, box] of graph.boxes) {
        const prior = old.boxes.get(key);
        if (!prior) continue;
        position(wrappers.get(key), { x: box.x + (prior.x - dx - box.x) * (1 - t),
          y: box.y + (prior.y - dy - box.y) * (1 - t) });
      }
    };
    tween(0);
    motion.tween({ ms: 400, scope: movement, update: tween });
  }

  function toggle(id) {
    paused();
    focused = id;
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    relayout(id, true);
  }

  function bringIntoView(id) {
    const el = controls.get(id);
    if (!el || !hasSize()) return null;
    motion.cancel(camera);
    const rect = el.getBoundingClientRect(), area = stage.getBoundingClientRect();
    const dx = Math.max(0, area.left + 16 - rect.left) - Math.max(0, rect.right - area.right + 16);
    const dy = Math.max(0, area.top + 16 - rect.top) - Math.max(0, rect.bottom - area.bottom + 16);
    if (dx || dy) {
      fitted = false;
      placeViewport({ ...transform, x: transform.x + dx, y: transform.y + dy });
    }
    return el.getBoundingClientRect();
  }

  function reveal(id) {
    const source = initial.index.covers.get(id) ?? id;
    const edge = keyedEdges(view).find(e => e.key === source);
    let changed = false;
    for (const end of edge ? [edge.from, edge.to] : [source]) {
      for (const group of initial.index.ancestors.get(end) ?? []) if (collapsed.delete(group)) changed = true;
    }
    if (changed || overview) {
      overview = manual = false;
      resizeLabels();
    }
    return bringIntoView(idFor(source));
  }

  function select(id) {
    paused();
    const type = model.byKey.has(id) ? 'edge' : model.index.groups.has(id) ? 'group' : 'entity';
    selection = id ? { type, id } : null;
    if (selection && type !== 'entity') selection.viewId = view.id;
    if (id) actions.select(selection, 'reader');
    else actions.select(null, 'reader');
    draw(false);
    if (id) bringIntoView(id);
  }

  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.code === 'KeyF' && !event.shiftKey) {
      event.preventDefault();
      fit();
      return;
    }
    if (event.code === 'Escape') {
      if (!hovered && !legendOpen) return;
      hideTip();
      legendOpen = false;
      draw(false);
      event.preventDefault();
      return;
    }
    const id = targetId(event.target);
    if (!id) return;
    const node = model.index.nodes.get(id);
    if (event.shiftKey && event.code === 'Enter') {
      if (node?.drill) actions.go(node.drill);
      else if (node?.rows?.length > 12) showRows(id);
      else select(id);
      event.preventDefault();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    const start = center(controls.get(id).getBoundingClientRect());
    let best = Infinity, next;
    for (const [key, el] of controls) {
      const c = center(el.getBoundingClientRect());
      const dx = c.x - start.x, dy = c.y - start.y;
      const forward = { ArrowUp: -dy, ArrowDown: dy, ArrowRight: dx, ArrowLeft: -dx }[event.code];
      if (!(forward > 1)) continue;
      const score = (dx * dx + dy * dy) / forward;
      if (score < best) { next = key; best = score; }
    }
    if (event.code === 'Home') next = order[0];
    if (event.code === 'End') next = order.at(-1);
    if (next) {
      bringIntoView(next);
      rove(next, true);
    }
  }

  function targetId(el) {
    if (!el?.closest) return;
    return el.closest('[data-element]')?.dataset.element ?? el.closest('[data-vx-edge-line]')?.dataset.vxEdgeLine;
  }

  function hideTip() {
    clearTimeout(timer);
    hovered = null;
    tooltip.hidden = true;
    for (const el of [...wrappers.values(), ...lines.values()]) delete el.dataset.neighbour;
  }

  function showTip(id) {
    hideTip();
    const target = controls.get(id);
    if (!target) return;
    hovered = id;
    for (const key of neighbourhood(id)) {
      for (const el of [wrappers.get(key), lines.get(key)]) if (el) el.dataset.neighbour = 'true';
    }
    const item = model.index.nodes.get(id) ?? model.index.groups.get(id) ?? model.byKey.get(id);
    tooltip.replaceChildren(label(item.name ?? item.label ?? edgeName(item), 'vg-name'));
    const summary = item.summary ?? item.text;
    if (summary) tooltip.append(host.renderRich(summary));
    tooltip.hidden = false;
    const box = target.getBoundingClientRect(), area = stage.getBoundingClientRect();
    position(tooltip, {
      x: Math.max(0, Math.min(box.left - area.left, area.width - tooltip.offsetWidth)),
      y: Math.max(0, Math.min(box.bottom - area.top + 8, area.height - tooltip.offsetHeight))
    });
  }

  function showRows(id) {
    paused();
    expandedRows.add(id);
    relayout(id, true);
  }

  function click(event) {
    const action = event.target.closest('[data-vx-action]');
    const id = targetId(event.target);
    if (id) rove(id, true);
    switch (action?.dataset.vxAction) {
      case 'graph-fit': fit(); return;
      case 'graph-zoomin':
      case 'graph-zoomout':
        zoom(action.dataset.vxAction === 'graph-zoomin' ? 1 : -1);
        return;
      case 'graph-toggle': if (event.detail < 2) toggle(id); return;
      case 'graph-drill': actions.go(model.index.nodes.get(id).drill); return;
      case 'graph-rows': showRows(id); return;
      case 'graph-legend': paused(); legendOpen = !legendOpen; draw(false); return;
      case 'graph-filter': {
        paused();
        const value = action.dataset.filter;
        if (filters.has(value)) filters.delete(value);
        else filters.add(value);
        model = viewModel();
        draw(false);
        return;
      }
      case 'graph-clear':
        paused();
        if (action.dataset.owner === 'selection') { select(null); return; }
        if (action.dataset.owner === 'tour') spotlight = [];
        if (action.dataset.owner === 'step') suppressStep = true;
        if (action.dataset.owner === 'filter') { filters.clear(); model = viewModel(); }
        draw(false);
        return;
      case 'graph-group-info': select(id); return;
    }
    if (!id && (toolbar.contains(event.target) || tooltip.contains(event.target))) return;
    hideTip();
    select(id);
  }

  function describe(sel) {
    if (!sel || (sel.viewId && sel.viewId !== view.id)) return null;
    const { id, type } = sel;
    const edge = type === 'edge' && keyedEdges(view).find(e => e.key === id);
    const group = type === 'group' && model.index.groups.get(id);
    if (!edge && !group) return null;
    const ids = edge ? [edge.from, edge.to] : [...model.index.nodes.keys()]
      .filter(key => model.index.ancestors.get(key).includes(id));
    const chips = ids.map(key => ({ label: nameOf(key), action() { reveal(key); select(key); } }));
    return {
      title: group ? group.label : edge.label ?? edgeName(edge),
      kind: (group || edge).kind, kindLabel: local((group || edge).kind),
      status: edge?.status, refs: edge?.refs, note: group ? group.summary : edge.text,
      sections: [{ title: t('item.details'), chips }]
    };
  }

  function selfCheck() {
    const findings = [...host.checkDom(stage, fitted ? null : world)];
    const add = (type, ids, note) => findings.push({ type, view: view.id, ids, note });
    const nodes = [], plates = [];
    if (!hasSize() || !controls.size) add('empty', [], 'Empty graph stage');
    if (!graph) return findings;
    for (const [id, box] of graph.boxes) {
      const rect = box.expanded ? titleBox(box) : box;
      for (const [other, b] of nodes) {
        if (intersects(rect, b, -2)) add('overlap', [id, other], 'Cards or group titles overlap');
      }
      nodes.push([id, rect]);
    }
    for (const [id, path] of graph.paths) {
      const edge = model.byKey.get(id);
      for (const [key, box] of nodes) {
        if (!path.exhausted && key !== edge.from && key !== edge.to && crossesBox(path.points, box)) {
          add('edge-through-node', [id, key], 'Edge crosses a card or group title');
        }
      }
      if (!path.label) continue;
      for (const [key, box] of plates) {
        if (intersects(path.label, box)) add('label-collision', [id, key], 'Edge plates intersect');
      }
      plates.push([id, path.label]);
    }
    // Compare with the area that produced the transform, even before a pending resize.
    const stageRect = stage.getBoundingClientRect(), area = fittedArea;
    const outside = (x, y, width, height) => x < area.x - 1 || y < area.y - 1 ||
      x + width > Math.min(stageRect.width, area.x + area.width) + 1 ||
      y + height > Math.min(stageRect.height, area.y + area.height) + 1;
    if (fitted) {
      const { x, y, width, height } = graph.bounds;
      const left = transform.x + x * transform.k, top = transform.y + y * transform.k;
      if (outside(left, top, width * transform.k, height * transform.k)) {
        add('offstage', [], 'Graph extends beyond fitted stage');
      }
    }
    for (const [id, el] of controls) {
      const box = (graph.boxes.get(id)?.expanded ? wrappers.get(id) : el).getBoundingClientRect();
      if (fitted && outside(box.left - stageRect.left, box.top - stageRect.top, box.width, box.height)) {
        add('offstage', [id], 'Outside fitted bounds');
      }
      for (const label of el.querySelectorAll('bdi[lang]')) {
        const style = getComputedStyle(label);
        if (!label.getClientRects().length || style.visibility === 'hidden') continue;
        if (style.direction !== label.dir) add('direction', [id], 'Label direction changed');
        const font = parseFloat(style.fontSize), arabic = dirOf(label.textContent) === 'rtl';
        if (font < (arabic ? 13 : 11) || !overview && font * transform.k < (arabic ? 13 : 12) - 0.01) {
          add('tiny', [id], 'Label below minimum readable size');
        }
        if (label.clientWidth && (label.scrollWidth > label.clientWidth + 1 ||
            label.scrollHeight > label.clientHeight + 1) && style.textOverflow !== 'ellipsis' &&
            !(parseInt(style.webkitLineClamp, 10) > 0)) add('clipped', [id], 'Label exceeds its box');
      }
    }
    return findings;
  }

  function resizeLabels(animate = false) {
    if (!hasSize()) {
      fittedArea = undefined;
      return;
    }
    readSizes();
    graph = geometry(collapsed);
    const state = render(world.contains(stage.ownerDocument.activeElement), animate);
    if (manual) applyTransform(transform);
    else fitGraph(state);
  }

  function mount(el) {
    cursor = getCursor();
    refresh();
    model = viewModel();
    world = h('div', { class: 'vg-world' });
    toolbar = h('div', { class: inMenu ? 'vx-choices' : 'vg-tools' });
    navigation = h('div', { class: inMenu ? 'vx-choices' : 'vg-navigation' });
    if (inMenu) {
      host.toolMenu.append(navigation, toolbar);
      cleanups.push(on(host.toolMenu, 'click', event => {
        if (event.target.closest('button')) click(event);
      }));
    }
    tooltip = h('div', { class: 'vg-tooltip', role: 'tooltip', hidden: true });
    const outside = h('span', { class: 'vg-outside', dataset: { vxOutside: '' }, hidden: true });
    stage = h('div', { class: 'vg-stage', dir: 'ltr', role: 'group', 'aria-label': tx(view.title).s,
      dataset: { vxView: view.id } }, world, !inMenu && toolbar, !inMenu && navigation, tooltip, outside);
    el.append(stage);
    let dragged = false;
    cleanups.push(
      on(stage, 'pointerdown', () => {
        motion.cancel(camera);
        dragged = false;
      }),
      on(stage, 'pointermove', e => { if (stage.hasPointerCapture(e.pointerId)) dragged = true; }),
      on(stage, 'click', e => { if (!dragged || !e.detail) click(e); }),
      on(stage, 'keydown', keydown),
      on(stage, 'focusin', e => {
        const id = targetId(e.target);
        if (id && id !== focused) rove(id);
      }),
      on(stage, 'pointerover', e => {
        const id = targetId(e.target);
        if (e.pointerType === 'touch' || !id || id === targetId(e.relatedTarget)) return;
        clearTimeout(timer);
        timer = setTimeout(() => showTip(id), 300);
      }),
      on(stage, 'pointerout', e => {
        if (e.pointerType !== 'touch' && targetId(e.target) !== targetId(e.relatedTarget)) hideTip();
      }),
      on(stage, 'dblclick', e => {
        const node = model.index.nodes.get(targetId(e.target));
        if (node?.drill) actions.go(node.drill);
      })
    );
    pan = createPanZoom(stage, { onChange: change });
    measure = createMeasure(resizeLabels);
    resizeLabels();
    document.fonts.ready.then(() => {
      if (stage.isConnected) resizeLabels();
    });
    // The shell can finish laying out the caption and player after mount,
    // without a window resize. Preserve a reader's manual viewport.
    const observer = new ResizeObserver(() => {
      if (!stage.isConnected || !hasSize()) return;
      if (manual && fittedArea) return frameLabels(transform);
      if (!fittedArea || stage.clientWidth !== layoutWidth || rankGap !== rankSpacing()) {
        resizeLabels();
        return;
      }
      const area = availableArea(graph.bounds);
      if (area.width !== fittedArea.width || area.height !== fittedArea.height ||
          area.x !== fittedArea.x || area.y !== fittedArea.y) {
        // Scrolling the introduction changes the viewport height, not the
        // measured graph. Preserve the travelling packet and the live controls.
        fitGraph(marksAt(model, cursor, flow));
      }
    });
    observer.observe(stage);
    if (!inMenu) {
      observer.observe(toolbar);
      observer.observe(navigation);
    }
    cleanups.push(() => observer.disconnect());
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function update(changed) {
    cursor = getCursor();
    const prior = context.status;
    refresh();
    if (changed.has('selection') && 'selection' in host) selection = host.selection;
    const moved = changed.has('reset') || cursor?.pos !== lastPos || cursor?.resolution !== lastResolution;
    if (moved) {
      suppressStep = false;
      manual = overview = false;
    }
    const advance = changed.has('pos') && cursor?.resolution === lastResolution && cursor?.pos === lastPos + 1;
    const remeasure = inMenu && moved && (cursor?.pos < 0 || lastPos < 0 || stage.clientWidth < 500);
    if (!graph || !hasSize() || remeasure || prior !== context.status || cursor?.resolution !== lastResolution ||
        changed.has('lang') || changed.has('size')) {
      stage.setAttribute('aria-label', tx(view.title).s);
      resizeLabels(advance);
    } else {
      const state = changed.has('theme') ? render(world.contains(stage.ownerDocument.activeElement)) : draw(advance);
      if (moved) fitGraph(state, true);
      else if (changed.has('theme')) frameLabels(transform);
    }
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function unmount() {
    for (const off of cleanups) off();
    for (const scope of [travel, movement, camera]) motion.cancel(scope);
    clearTimeout(timer);
    measure.destroy();
    pan.destroy();
    stage.remove();
  }

  return {
    mount, update, reveal, selfCheck, describe, unmount,
    focus(ids = [], hops = null) {
      if (hops === reach && ids.length === spotlight.length && ids.every((id, i) => id === spotlight[i])) return;
      spotlight = ids;
      if (hops !== reach) {
        reach = hops;
        resizeLabels();
        if (selection) bringIntoView(idFor(selection.id));
      } else if (graph) draw(false);
    },
    focusOrder: () => [...order],
    player: () => beatPlayer(cursor, host),
    zoomIn: () => zoom(1), zoomOut: () => zoom(-1), fit
  };
}

export const view = { type: 'graph', create };
