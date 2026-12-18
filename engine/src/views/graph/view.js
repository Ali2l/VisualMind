import { h, svg, icon, on, clear } from '../../core/dom.js';
import { createMeasure } from '../../core/measure.js';
import { createPanZoom, fit, zoomStep } from '../../core/panzoom.js';
import { renderLabel, sentence } from '../../core/rich.js';
import { statusBadge } from '../../ui/status.js';
import { defaultStatus, effectiveBasis } from '../../shared/evidence.js';
import { own } from '../../shared/shapes.js';
import { dirOf } from '../../shared/text.js';
import { schema } from './schema.js';
import { strings } from './strings.js';
import { visibleModel, keyedEdges, filtersOf, zoomBand } from './model.js';
import { layout, project } from './layout.js';
import { center, pointAt, intersects, crossesBox } from './route.js';
import { marksAt, beatPlayer, packet, travelPath } from './packets.js';

function hue(kind) {
  switch (kind) {
    case 'actor': case 'ui': case 'client': return 'blue';
    case 'decision': return 'orange';
    case 'store': case 'data': case 'cache': case 'queue': case 'file': case 'event': return 'cyan';
    case 'external': case 'network': case 'note': return 'gray';
    case 'concept': case 'state': return 'teal';
    case 'success': case 'start': return 'green';
    case 'end': case 'error': return 'red';
    default: return 'purple';
  }
}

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

// The two-line clamp reserves the height during measurement. For Arabic, make
// the visible end of an overflowing name a word boundary, even for a long token.
function shortenArabic(text, width, font, pen, words) {
  pen.font = font;
  const fits = s => pen.measureText(s).width <= width + 0.5;
  if (fits(text)) return text;
  let line = '', start = 0, row = 1, end = 0;
  for (const part of words.segment(text)) {
    if (!fits(line + part.segment)) {
      if (row === 2 || !fits(part.segment)) return text.slice(0, end).trimEnd() + '…';
      row++;
      start = part.index;
      line = '';
    }
    line += part.segment;
    if (fits(line + '…')) end = start + line.length;
  }
  return text;
}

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
  const names = new Map();
  const travel = {}, movement = {}, fading = {};
  const cleanups = [];
  let stage, world, layer, overlay, decoration, toolbar, navigation, tooltip, pan, measure, outgoing;
  let sizes, model, graph, base, cursor, context, lastPos, lastResolution, band = 'full';
  let order = [], focused, selection = host.selection, spotlight = [], hovered, timer, tapped;
  let legendOpen = false, suppressStep = false, fitting = false, fitted = false, reported = false;
  let transform = { x: 0, y: 0, k: 1 }, adjustment = { x: 0, y: 0, k: 1 };
  let firstScale = 1;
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
      speed: host.speed, basis, status: defaultStatus(basis, false) };
  }

  function badge(item, refs) {
    return context.basis && item.status !== context.status ? statusBadge(item.status, context, refs) : null;
  }

  function label(value, className) {
    return h('span', { class: className, dir: context.dir }, renderLabel(value, context));
  }

  function nodeCard(n) {
    const custom = declarations.get(n.kind);
    const name = tx(n.name).s;
    const kind = n.icon ?? custom?.icon ?? n.kind;
    const kindIcon = icon(kind === 'store' ? 'database' : kind);
    const copy = h('span', { class: 'vg-copy' }, label(names.get(n.id) ?? n.name, 'vg-name'),
      n.sub && label(n.sub, 'vg-sub'), badge(n, own(doc.entities, n.id)?.refs));
    const el = button('graph-select', { class: 'vg-node', dir: context.dir, tabindex: -1, title: name,
      'aria-label': name + ' · ' + kindName(n.kind), dataset: { vxNode: n.id, kind: n.kind,
        hue: custom?.hue ?? hue(n.kind), emphasis: n.emphasis ?? '', vxStatus: n.status ?? '' }
    }, h('span', { class: 'vg-icon' }, kindIcon), copy);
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
    g.collapsed && sentence('item.members', { n: g.count }, context));
  }

  function edgePlate(e) {
    const count = e.count > 1;
    const glyph = ['data', 'event'].includes(e.kind) && icon(e.kind);
    const status = badge(e, e.refs);
    const visible = count || e.label || status || glyph;
    return button('graph-select', { class: 'vg-plate', dir: context.dir, tabindex: -1,
      'aria-label': [edgeName(e), tx(e.label).s, count ? e.count : null].filter(Boolean).join(' · '),
      dataset: { vxEdge: e.key, vxStatus: e.status ?? '', blank: !visible, merged: count }
    }, count ? h('bdi', { dir: 'ltr' }, '×' + e.count) : h('span', { class: 'vg-edge-copy' },
      glyph, e.label && label(e.label, 'vg-edge-label'), status));
  }

  function readSizes() {
    const bin = h('div', { class: 'vg-sizing', 'aria-hidden': true });
    names.clear();
    const cards = new Map();
    const nodes = new Map(), labels = new Map(), entries = [];
    function add(table, key, el) {
      const serial = entries.length;
      table.set(serial, el);
      entries.push(key);
      bin.append(el);
    }
    for (const v of familyViews) {
      const index = visibleModel(v).index;
      for (const n of v.nodes) {
        const card = nodeCard(n);
        if (v === view) cards.set(n, card);
        add(nodes, n.id, card);
      }
      for (const g of v.groups ?? []) add(nodes, g.id, groupTab({ ...g, collapsed: true, count: index.members.get(g.id) }));
      for (const e of keyedEdges(v)) {
        const plate = edgePlate(e);
        if (plate.dataset.blank !== 'true') add(labels, e.key, plate);
      }
    }
    stage.append(bin);
    const measured = measure.read(nodes, labels);
    const pen = h('canvas', null).getContext('2d');
    const words = new Intl.Segmenter('ar', { granularity: 'word' });
    for (const [n, card] of cards) {
      const text = typeof n.name === 'string' ? n.name : n.name.ar;
      if (dirOf(text) !== 'rtl') continue;
      const el = card.querySelector('.vg-name bdi[dir="rtl"]');
      if (!el) continue;
      const short = shortenArabic(text, el.clientWidth, getComputedStyle(el).font, pen, words);
      if (short !== text) names.set(n.id, typeof n.name === 'string' ? short : { ...n.name, ar: short });
    }
    bin.remove();
    function maxima(values) {
      const result = new Map();
      for (const [serial, size] of values) {
        const id = entries[serial], old = result.get(id);
        // offsetWidth rounds fractional advances, so reserve the pixel that
        // can otherwise push the last word or flex item onto another line.
        result.set(id, { width: Math.max(old?.width ?? 0, size.width + 1), height: Math.max(old?.height ?? 0, size.height) });
      }
      return result;
    }
    sizes = { nodes: maxima(measured.nodes), edgeLabels: maxima(measured.edgeLabels) };
  }

  function geometry(set) {
    const cacheKey = JSON.stringify(['graph', combined.id, [...set].sort(), [...expandedRows].sort(),
      ...[...sizes.nodes, ...sizes.edgeLabels].map(([id, v]) => [id, v.width, v.height])]);
    if (!cache.has(cacheKey)) {
      const result = layout(visibleModel(combined, { collapsed: set }), sizes);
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
    const badges = h('span', { class: 'vg-marks', dir: context.dir });
    wrap.append(control, badges);
    if (group) {
      wrap.append(button('graph-group-info', { class: 'vg-extra', tabindex: -1,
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
    marks.set(id, badges);
    world.append(wrap);
  }

  function addEdge(edge) {
    const path = graph.paths.get(edge.key);
    if (!path) return;
    const { group } = strokeFor(path, edge);
    layer.append(group);
    lines.set(edge.key, group);
    const control = edgePlate(edge);
    const middle = pointAt(path, 0.5);
    const box = path.label ?? { x: middle.x - 16, y: middle.y - 16, width: 32, height: 32 };
    const wrap = h('div', { class: 'vg-edge', dataset: { element: edge.key } });
    const badges = h('span', { class: 'vg-marks', dir: context.dir });
    position(wrap, box);
    wrap.append(control, badges);
    controls.set(edge.key, control);
    wrappers.set(edge.key, wrap);
    marks.set(edge.key, badges);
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

  function endFade() {
    motion.cancel(fading);
    outgoing?.remove();
    outgoing = null;
    world.style.opacity = '1';
  }

  function render(restore = false) {
    motion.cancel(travel);
    motion.cancel(movement);
    endFade();
    hideTip();
    controls.clear();
    lines.clear();
    marks.clear();
    wrappers.clear();
    clear(world);
    tooltip.dir = context.dir;
    model = viewModel();
    graph = band === 'blocks' ? project(model, base.boxes, sizes) : base;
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
    draw(false);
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
    if (value.up) parts.push(icon('ok'));
    for (const s of value.outcomes) {
      if (s.outcome !== 'ok') parts.push(h('span', { dataset: { outcome: s.outcome } },
        icon(s.outcome), s.outcome === 'retry' && s.attempt && h('bdi', { dir: 'ltr' }, s.attempt)));
    }
    for (const text of value.badges) parts.push(label(text, 'vg-badge'));
    if (value.down) parts.push(h('span', { class: 'vg-down' }, t('input.down')));
    return parts;
  }

  function draw(animate) {
    if (outgoing) endFade();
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
      el.dataset.down = String(!!value?.down);
      wrappers.get(id).dataset.affected = String(!!value?.affected);
      marks.get(id).replaceChildren(...(value ? passMarks(value) : []));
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
      packet(decoration, link, path, stroke, context, cursor, animate, travel);
    }
    const outside = stage.querySelector('[data-vx-outside]');
    outside.hidden = !state.outside.length;
    outside.textContent = state.outside.length ? t('caption.outside') : '';
    outside.dataset.vxOutside = state.outside.join(' ');
    emphasis(state);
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
        const text = t('tool.' + name);
        navigation.append(button('graph-' + name, { 'aria-label': text, title: text }, icon(name)));
      }
    }
    if (owner) {
      const word = t('focus.' + owner, { n: (cursor?.pos ?? 0) + 1 });
      toolbar.append(button('graph-clear', { 'aria-label': t('focus.clear'), title: t('focus.clear'),
        dataset: { owner } }, sentence('focus.chip', { owner: word }, context), icon('close')));
    }
    toolbar.append(button('graph-legend', { 'aria-expanded': legendOpen, 'aria-label': t('legend'),
      title: t('legend') }, icon('legend')));
    if (legendOpen) {
      const menu = h('div', { class: 'vg-legend' });
      const entries = new Set(view.nodes.flatMap(n => filtersOf(n, doc.entities)));
      for (const value of entries) {
        const k = value.slice(value.indexOf(':') + 1);
        const kind = value.startsWith('kind:'), status = value.startsWith('status:');
        menu.append(button('graph-filter', { dataset: { filter: value }, 'aria-pressed': filters.has(value) },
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

  function applyTransform(next) {
    transform = next;
    const { x, y, k } = next;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    stage.style.backgroundPosition = `${x}px ${y}px`;
    stage.style.backgroundSize = `${24 * k}px ${24 * k}px`;
    stage.style.setProperty('--vg-min', 11 / k + 'px');
    stage.style.setProperty('--vg-ar-min', 13 / k + 'px');
    const tier = host.mode !== 'full' && k >= 0.85 ? 'compact' : zoomBand(k);
    if (tier !== band) {
      const restore = world.contains(stage.ownerDocument.activeElement);
      const prior = world;
      if (!fitting) {
        prior.inert = true;
        world = h('div', { class: 'vg-world' });
        world.style.transform = prior.style.transform;
        prior.after(world);
      }
      band = tier;
      render(restore);
      if (prior !== world) {
        outgoing = prior;
        world.style.opacity = '0';
        motion.tween({ scope: fading, ms: 120, update(t) {
          prior.style.opacity = String(1 - t);
          world.style.opacity = String(t);
        }, done: endFade });
      }
    }
    if (outgoing) outgoing.style.transform = world.style.transform;
  }

  // PanZoom owns pointer-space deltas. Apply a world-space correction after
  // a reveal or toggle, keeping pointer-centred zoom invariant.
  function placeViewport(next) {
    const raw = pan.transform;
    if (next.k !== transform.k && next.k <= 1) {
      const prior = fitting;
      fitting = true;
      adjustment = { x: 0, y: 0, k: 1 };
      const { x, y, k } = next;
      const { width, height } = viewport();
      if (!pan.fit({ x: -x / k, y: -y / k, width: width / k, height: height / k }, 0)) change(raw);
      fitting = prior;
      return;
    }
    adjustment = { x: (next.x - raw.x) / raw.k, y: (next.y - raw.y) / raw.k, k: next.k / raw.k };
    applyTransform(next);
  }

  function change(raw) {
    if (!fitting) {
      paused();
      fitted = false;
    }
    applyTransform({ x: raw.x + raw.k * adjustment.x, y: raw.y + raw.k * adjustment.y,
      k: Math.min(2.5, Math.max(0.25, raw.k * adjustment.k)) });
  }

  function fitGraph(first = false) {
    fitting = true;
    adjustment = { x: 0, y: 0, k: 1 };
    const size = viewport();
    if (first && fit(base.bounds, size).k < 0.5) {
      for (const g of view.groups ?? []) if (!g.parent) collapsed.add(g.id);
      base = geometry(collapsed);
      render();
    }
    if (!pan.fit(base.bounds)) change(pan.transform);
    const centered = first && transform.k < 0.5;
    if (centered) {
      const id = model.representative.get(view.nodes[0]?.id);
      const p = center(base.boxes.get(id) ?? base.bounds);
      placeViewport({ k: 0.5, x: size.width / 2 - p.x / 2, y: size.height / 2 - p.y / 2 });
    }
    if (first) firstScale = transform.k;
    fitted = !centered;
    fitting = false;
  }

  function relayout(id, restore) {
    const old = graph, anchor = old.boxes.get(id);
    base = geometry(collapsed);
    const target = base.boxes.get(id);
    render(restore);
    fitted = false;
    if (!anchor || !target) return;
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
    if (band === 'blocks') {
      fitted = false;
      collapsed.delete(id);
      base = geometry(collapsed);
      const rect = base.boxes.get(id);
      const k = Math.max(0.5, fit(rect, viewport()).k);
      const p = center(rect);
      placeViewport({ k, x: stage.clientWidth / 2 - k * p.x, y: stage.clientHeight / 2 - k * p.y });
      rove(id, true);
      return;
    }
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    relayout(id, true);
  }

  function bringIntoView(id) {
    const el = controls.get(id);
    if (!el) return null;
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
    if (changed) base = geometry(collapsed);
    if (band === 'blocks') placeViewport({ ...transform, k: 0.85 });
    else if (changed) render();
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
      paused();
      fitGraph();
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
      rove(next, true);
      bringIntoView(next);
    }
  }

  function targetId(el) {
    if (!el?.closest) return;
    return el.closest('[data-element]')?.dataset.element ?? el.closest('[data-vx-edge-line]')?.dataset.vxEdgeLine;
  }

  function hideTip() {
    clearTimeout(timer);
    hovered = tapped = null;
    tooltip.hidden = true;
    for (const el of [...wrappers.values(), ...lines.values()]) delete el.dataset.neighbour;
  }

  function showTip(id, touch) {
    hideTip();
    const target = controls.get(id);
    if (!target) return;
    hovered = id;
    if (touch) tapped = id;
    for (const key of neighbourhood(id)) {
      for (const el of [wrappers.get(key), lines.get(key)]) if (el) el.dataset.neighbour = 'true';
    }
    const item = model.index.nodes.get(id) ?? model.index.groups.get(id) ?? model.byKey.get(id);
    tooltip.replaceChildren(label(item.name ?? item.label ?? edgeName(item), 'vg-name'));
    const summary = item.summary ?? item.text;
    if (summary) tooltip.append(host.renderRich(summary));
    if (touch) tooltip.append(button('graph-details', {}, t('item.details')));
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
    readSizes();
    relayout(id, true);
  }

  function click(event) {
    const action = event.target.closest('[data-vx-action]');
    const id = targetId(event.target);
    if (id) rove(id, true);
    switch (action?.dataset.vxAction) {
      case 'graph-fit': paused(); fitGraph(); return;
      case 'graph-zoomin':
      case 'graph-zoomout':
        paused();
        fitted = false;
        placeViewport(zoomStep(transform, viewport(), action.dataset.vxAction === 'graph-zoomin' ? 1 : -1));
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
      case 'graph-details': {
        const key = tapped;
        hideTip();
        select(key);
        return;
      }
      case 'graph-group-info': select(id); return;
    }
    if (!id && (toolbar.contains(event.target) || tooltip.contains(event.target))) return;
    if (id && event.pointerType === 'touch' && tapped !== id) {
      hideTip();
      tapped = id;
      timer = setTimeout(() => showTip(id, true), 300);
      return;
    }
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
    const findings = [...host.checkDom(stage)];
    const add = (type, ids, note) => findings.push({ type, view: view.id, ids, note });
    const nodes = [], plates = [];
    if (!stage.clientWidth || !stage.clientHeight || !controls.size) add('empty', [], 'Empty graph stage');
    for (const [id, box] of graph.boxes) {
      const rect = box.expanded ? { ...box, height: box.title } : box;
      for (const [other, b] of nodes) {
        if (intersects(rect, b, -2)) add('overlap', [id, other], 'Cards or group titles overlap');
      }
      nodes.push([id, rect]);
    }
    for (const [id, path] of graph.paths) {
      const edge = model.byKey.get(id);
      for (const [key, box] of nodes) {
        if (key !== edge.from && key !== edge.to && !box.expanded && crossesBox(path.points, box)) {
          add('edge-through-node', [id, key], 'Edge crosses a card');
        }
      }
      if (!path.label) continue;
      for (const [key, box] of plates) {
        if (intersects(path.label, box)) add('label-collision', [id, key], 'Edge plates intersect');
      }
      plates.push([id, path.label]);
    }
    const area = stage.getBoundingClientRect();
    if (fitted) {
      const { x, y, width, height } = graph.bounds;
      const left = transform.x + x * transform.k, top = transform.y + y * transform.k;
      if (left < -1 || top < -1 || left + width * transform.k > area.width + 1 ||
          top + height * transform.k > area.height + 1) add('offstage', [], 'Graph extends beyond fitted stage');
    }
    for (const [id, el] of controls) {
      const box = el.getBoundingClientRect();
      if (fitted && (box.left < area.left - 1 || box.top < area.top - 1 ||
          box.right > area.right + 1 || box.bottom > area.bottom + 1)) {
        add('offstage', [id], 'Outside fitted bounds');
      }
      for (const label of el.querySelectorAll('bdi[lang]')) {
        const style = getComputedStyle(label);
        if (!label.getClientRects().length || style.visibility === 'hidden') continue;
        if (style.direction !== label.dir) add('direction', [id], 'Label direction changed');
        const font = parseFloat(style.fontSize), arabic = dirOf(label.textContent) === 'rtl';
        if (font < (arabic ? 13 : 11) || font * firstScale < (arabic ? 11 : 10) - 0.01) {
          add('tiny', [id], 'Label below minimum readable size');
        }
        if (label.clientWidth && (label.scrollWidth > label.clientWidth + 1 ||
            label.scrollHeight > label.clientHeight + 1) && style.textOverflow !== 'ellipsis' &&
            !(parseInt(style.webkitLineClamp, 10) > 0)) add('clipped', [id], 'Label exceeds its box');
      }
    }
    const all = collapsed.size ? geometry(new Set()) : base;
    if (fit(all.bounds, { width: 1440, height: 900 }).k < 0.5) {
      add('fit-scale', [], 'Expanded graph fits below half scale');
    }
    return findings;
  }

  function resizeLabels() {
    readSizes();
    base = geometry(collapsed);
    render(world.contains(stage.ownerDocument.activeElement));
    fitGraph();
  }

  function mount(el) {
    cursor = getCursor();
    refresh();
    model = viewModel();
    world = h('div', { class: 'vg-world' });
    toolbar = h('div', { class: 'vg-tools' });
    navigation = h('div', { class: 'vg-navigation' });
    tooltip = h('div', { class: 'vg-tooltip', role: 'tooltip', hidden: true });
    const outside = h('span', { class: 'vg-outside', dataset: { vxOutside: '' }, hidden: true });
    stage = h('div', { class: 'vg-stage', dir: 'ltr', role: 'group', 'aria-label': tx(view.title).s,
      dataset: { vxView: view.id } }, world, toolbar, navigation, tooltip, outside);
    el.append(stage);
    let dragged = false;
    cleanups.push(
      on(stage, 'pointerdown', () => { dragged = false; }),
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
        timer = setTimeout(() => showTip(id, false), 300);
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
    readSizes();
    base = geometry(collapsed);
    render();
    fitGraph(true);
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function update(changed) {
    cursor = getCursor();
    const prior = context.status;
    refresh();
    if (changed.has('selection') && 'selection' in host) selection = host.selection;
    if (changed.has('cursor') || changed.has('pos')) suppressStep = false;
    const advance = changed.has('pos') && cursor?.resolution === lastResolution && cursor?.pos === lastPos + 1;
    if (prior !== context.status) resizeLabels();
    else if (changed.has('lang') || changed.has('theme')) {
      stage.setAttribute('aria-label', tx(view.title).s);
      render(world.contains(stage.ownerDocument.activeElement));
    } else draw(advance);
    if (changed.has('size')) fitGraph();
    lastPos = cursor?.pos;
    lastResolution = cursor?.resolution;
  }

  function unmount() {
    for (const off of cleanups) off();
    for (const scope of [travel, movement, fading]) motion.cancel(scope);
    clearTimeout(timer);
    measure.destroy();
    pan.destroy();
    stage.remove();
  }

  return {
    mount, update, reveal, selfCheck, describe, unmount,
    focus(ids) { spotlight = ids ?? []; draw(false); },
    focusOrder: () => [...order],
    player: () => beatPlayer(cursor, host),
    fit() { paused(); fitGraph(); }
  };
}

export const view = { type: 'graph', create };
