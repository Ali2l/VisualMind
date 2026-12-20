import { h, icon, on } from '../../core/dom.js';
import { hasSize } from '../../core/measure.js';
import { zoomAbout } from '../../core/panzoom.js';
import { renderLabel, sentence } from '../../core/rich.js';
import { rovingTabindex } from '../../core/a11y.js';
import { itemBadge, statusBadge, rendererChecked } from '../../ui/status.js';
import { effectiveBasis, effectiveStatus, evidenceLabel } from '../../shared/evidence.js';
import { own } from '../../shared/shapes.js';
import { schema } from './schema.js';
import { beatPlayer, sequenceModel, sequencePosition } from './model.js';

/** Adapt the view host to the existing component renderers.
 * @param {object} host @param {object} cursor
 */
export function context(host, cursor) {
  const { doc, viewDef: view, actions, t, tx, fmt } = host;
  const lang = tx({ ar: 'ع', en: 'E' }).lang;
  const flow = own(doc.flows, view.flow);
  const scenario = flow?.scenarios.find(item => item.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { view, flow, scenario });
  return { doc, actions, t, tx, fmt, lang, dir: lang === 'ar' ? 'rtl' : 'ltr', basis, evidence: host.ctx?.evidence };
}

/** @param {object} item @param {object} ctx */
export function statusOf(item, ctx) {
  return effectiveStatus(item, ctx.doc, ctx.basis);
}

/** @param {object} item @param {object} ctx @param {boolean} [always] */
export function evidence(item, ctx, always = false) {
  return always ? statusBadge(statusOf(item, ctx), ctx, item?.refs) : itemBadge(item?.status, ctx, item?.refs);
}

// Keep native scroll offsets for sticky headers, focus and virtual windows.
// A one-finger drag pans the stage, a pinch magnifies around its midpoint.
function touchScroll(el, actions, onZoom) {
  const touches = new Map();
  let scale = 1, dragging = false;
  function point() {
    const [a, b = a] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  function down(e) {
    if (e.pointerType !== 'touch' || touches.size === 2 || el.ownerDocument.documentElement.clientWidth >= 760) return;
    if (!touches.size) dragging = false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  function move(e) {
    if (!touches.has(e.pointerId)) return;
    const prev = point();
    if (!dragging && touches.size === 1 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 6) return;
    if (!dragging) actions.pause?.();
    dragging = true;
    // Let the finger move freely between snap points. Snap only on release
    // at the original scale, when the cards fit the viewport again.
    el.classList.add('vx-panning');
    el.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const next = point();
    const rect = el.getBoundingClientRect();
    const factor = prev.span ? Math.max(1 / scale, next.span / prev.span) : 1;
    const t = zoomAbout({ k: scale, x: -el.scrollLeft, y: -el.scrollTop },
      { x: prev.x - rect.left, y: prev.y - rect.top }, factor);
    scale = t.k;
    if (scale > 1) el.style.setProperty('--vx-magnification', scale);
    else el.style.removeProperty('--vx-magnification');
    onZoom(scale);
    el.scrollTo(-t.x + prev.x - next.x, -t.y + prev.y - next.y);
  }
  function up(e) {
    touches.delete(e.pointerId);
    if (!touches.size && scale === 1) el.classList.remove('vx-panning');
  }
  const off = [on(el, 'pointerdown', down), on(el, 'pointermove', move), on(el, 'pointerup', up),
    on(el, 'pointercancel', up), on(el, 'click', e => {
      if (dragging && e.detail) { e.preventDefault(); e.stopPropagation(); }
      dragging = false;
    }, true)];
  return {
    get scale() { return scale; },
    fit() {
      scale = 1;
      el.classList.remove('vx-panning');
      el.style.removeProperty('--vx-magnification');
      el.scrollTo(0, 0);
      onZoom(scale);
    },
    destroy() { for (const remove of off) remove(); touches.clear(); }
  };
}

/** Controls shared by the three scrolling stages. No state escapes this instance.
 * @param {object} host @param {object} cursor
 */
export function createStage(host, cursor) {
  const { viewDef: def } = host;
  const scroll = h('div', { class: 'vx-flow-scroll', dir: 'ltr', tabindex: -1 });
  const tools = h('div', { class: 'vx-flow-tools' });
  const root = h('section', { class: 'vx-flow-view vx-' + def.type, dataset: { vxView: def.id },
    'aria-label': host.tx(def.title).s }, tools, scroll);
  const scope = {};
  // These boards use native scrolling. Leave the optional instance.fit
  // unset for the shell and offer a local reset only after a pinch.
  let reset;
  const touch = touchScroll(scroll, host.actions, scale => {
    if (host.mode === 'figure' || Boolean(reset) === (scale > 1)) return;
    if (scale > 1) {
      reset = h('button', { type: 'button', dataset: { vxAction: 'fit' },
        'aria-label': host.t('tool.fit'), onclick() { host.actions.pause?.(); touch.fit(); } }, icon('fit'));
      tools.append(reset);
    } else {
      reset.remove();
      reset = null;
    }
    rove();
  });
  // Read the scroller itself. A comparison can stack after a child has
  // mounted, and a scrollbar can also change the usable width.
  let resize;
  const visible = () => hasSize(scroll);
  function edges() {
    if (!visible()) return;
    scroll.classList.toggle('vx-more-left', scroll.scrollLeft > 1);
    scroll.classList.toggle('vx-more-right', scroll.scrollLeft + scroll.clientWidth < scroll.scrollWidth - 1);
    scroll.classList.toggle('vx-more-below', scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 1);
    scroll.classList.toggle('vx-more-above', scroll.scrollTop > 1);
  }
  const offEdges = on(scroll, 'scroll', edges, { passive: true });
  function watchWidth(update, onHeight) {
    let width = visible() ? scroll.clientWidth : 0;
    let height = scroll.clientHeight;
    resize = new ResizeObserver(() => {
      if (!root.isConnected || !visible()) {
        // Rebuild even when the pane returns at its previous width.
        width = 0;
        return;
      }
      if (width !== scroll.clientWidth) {
        width = scroll.clientWidth;
        update(new Set(['size']));
      } else if (height !== scroll.clientHeight) onHeight?.();
      height = scroll.clientHeight;
      edges();
    });
    resize.observe(scroll);
    edges();
  }
  let stopRoving, selection, focus = [], clearAt, remembered, owner, chip;
  let controlsChanged = false;
  let neighbors = () => [];
  const nodes = new Map();
  const controls = () => [...scroll.querySelectorAll('button[data-vx-key]'),
    ...scroll.querySelectorAll('button:not([data-vx-key])'), ...tools.querySelectorAll('button')];

  function clearFocus() {
    host.actions.pause?.();
    if (owner === 'step') clearAt = cursor.pos;
    if (owner === 'tour') focus = [];
    if (owner === 'selection') { selection = null; host.actions.select(null, 'reader'); }
    emphasis();
  }
  function emphasis() {
    if (clearAt !== cursor.pos) clearAt = undefined;
    const selected = host.selection === undefined ? selection : host.selection;
    const id = !selected?.viewId || selected.viewId === def.id ? selected?.id : undefined;
    owner = focus.length ? 'tour' : nodes.has(id) ? 'selection' :
      cursor.resolution && cursor.pos >= 0 && clearAt !== cursor.pos ? 'step' : null;
    const keep = new Set(owner === 'tour' ? focus : owner === 'selection' ? [id, ...neighbors(id)] : []);
    if (owner === 'step') {
      const { steps, beats } = cursor.resolution;
      for (const step of steps) for (const key of [step.at, step.from, step.to, step.id]) keep.add(key);
      for (const i of beats[cursor.pos] ?? []) for (const key of steps[i].focus ?? []) keep.add(key);
    }
    for (const [key, el] of nodes) {
      el.dataset.vxSelected = String(key === id);
      el.dataset.vxDim = String(!!owner && !keep.has(key) && key !== id && el.dataset.vxActive !== 'true');
    }
    if (owner && host.mode !== 'figure' && !host.actions.clearFocus) {
      const label = host.t('focus.chip', { owner: host.t('focus.' + owner, { n: cursor.pos + 1 }) });
      if (!chip) {
        chip = h('button', { type: 'button', dataset: { vxAction: 'focus-clear' }, onclick: clearFocus },
          h('span'), icon('close'));
        tools.prepend(chip);
        controlsChanged = true;
      }
      chip.firstChild.textContent = label;
      chip.setAttribute('aria-label', label + ' · ' + host.t('focus.clear'));
    } else if (chip) {
      chip.remove();
      chip = null;
      controlsChanged = true;
    }
    if (controlsChanged) rove();
  }
  function register(id, button, type, beforeSelect) {
    nodes.set(id, button);
    if (!type) {
      on(button, 'click', beforeSelect);
      return beforeSelect;
    }
    function select() {
      beforeSelect?.();
      selection = type === 'entity' ? { type, id } : { type, id, viewId: def.id };
      host.actions.select(selection, 'reader');
      emphasis();
      reveal(id);
    }
    on(button, 'click', select);
    return select;
  }
  function begin() {
    host.motion.cancel(scope);
    const active = root.ownerDocument.activeElement;
    remembered = scroll.contains(active) ? active.dataset.vxKey : undefined;
    stopRoving?.();
    stopRoving = null;
    nodes.clear();
    if (clearAt !== cursor.pos) clearAt = undefined;
    root.setAttribute('aria-label', host.tx(def.title).s);
  }
  function rove() {
    controlsChanged = false;
    stopRoving?.();
    const items = controls();
    const index = remembered === undefined ? items.indexOf(root.ownerDocument.activeElement) :
      items.findIndex(el => el.dataset.vxKey === remembered);
    stopRoving = rovingTabindex(items, Math.max(0, index));
    if (remembered && index >= 0) items[index].focus({ preventScroll: true });
    remembered = undefined;
  }
  function finish(related) {
    neighbors = related ?? (() => []);
    controlsChanged = true;
    emphasis();
  }
  function reveal(id) {
    const el = nodes.get(id);
    if (!el || !visible()) return null;
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return el.getBoundingClientRect();
  }
  function selfCheck() {
    const findings = [...host.checkDom(root)];
    for (const node of scroll.querySelectorAll('bdi[dir], [data-vx-format], [data-vx-code]')) {
      if (getComputedStyle(node).direction !== (node.dir || 'ltr')) {
        findings.push({ type: 'direction', view: def.id, ids: [], note: 'Incorrect reading direction.' });
      }
    }
    const boxes = Array.from(scroll.querySelectorAll('[data-vx-box], [data-vx-plate]'), el =>
      ({ id: el.dataset.vxBox ?? el.dataset.vxPlate, plate: el.hasAttribute('data-vx-plate'),
        rect: el.getBoundingClientRect() })).sort((a, b) => a.rect.top - b.rect.top);
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].rect;
      for (let j = i + 1; j < boxes.length && boxes[j].rect.top < a.bottom - 2; j++) {
        const b = boxes[j].rect;
        if (boxes[i].plate === boxes[j].plate && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2) {
          const type = boxes[i].plate ? 'label-collision' : 'overlap';
          findings.push({ type, view: def.id, ids: [boxes[i].id, boxes[j].id], note: 'Stage boxes intersect.' });
        }
      }
    }
    return findings;
  }
  return {
    root, scroll, scope, register, begin, finish, emphasis, rove, touch, watchWidth, edges, visible,
    instance: {
      reveal, selfCheck,
      focus(ids) { focus = ids ?? []; emphasis(); },
      focusOrder() { return Array.from(nodes.keys()); },
      unmount() {
        host.motion.cancel(scope);
        stopRoving?.();
        resize?.disconnect();
        offEdges();
        touch.destroy();
        nodes.clear();
        root.remove();
      }
    }
  };
}

function message(row, ctx, width, seek) {
  const { step, state, start, end, missing, local } = row;
  const left = (Math.min(start, end) + 0.5) * width;
  const span = Math.abs(end - start) * width;
  const plate = h('span', { class: 'vx-seq-plate', dir: ctx.dir, dataset: { vxPlate: step.id } },
    h('span', { class: 'vx-seq-title' }, icon(step.kind), renderLabel(step.label, ctx), local && icon(step.outcome)),
    step.attempt ? sentence('caption.attempt', { n: step.attempt }, ctx) : null,
    evidence(step, ctx));
  if (step.decision) plate.append(renderLabel(step.decision.a, ctx));
  if (missing.length) plate.append(h('span', { class: 'vx-chip' }, ctx.t('caption.outside'),
    h('bdi', { dir: 'ltr' }, missing.join(' · '))));
  const name = [ctx.t('sequence.' + state), row.from, row.to !== row.from ? row.to : '',
    ctx.t('sequence.' + step.kind), ctx.tx(step.label).s, ctx.t('outcome.' + step.outcome)];
  if (step.attempt) name.push(ctx.t('caption.attempt', { n: step.attempt }));
  if (row.parallel) name.push(ctx.t('sequence.parallel'));
  const rowEl = h('button', {
    type: 'button', class: 'vx-seq-message', dir: 'ltr', 'aria-label': name.filter(Boolean).join(' · '),
    dataset: { vxStep: step.id, vxAction: 'seek', vxKey: 'row.' + step.id, vxKind: step.kind,
      vxOutcome: step.outcome, vxState: state, vxActive: state === 'active', vxParallel: row.parallel,
      vxLocal: local, vxDashed: row.dashed, vxOpen: row.open },
    onclick: () => seek(row.beat)
  }, h('span', { class: 'vx-seq-number', dir: 'ltr' }, row.index + 1));
  const wrap = h('span', { class: 'vx-seq-path', style: {
    '--center': left + span / 2 + 'px',
    marginInlineStart: Math.max(4, left - (span ? 0 : width / 2 - 8)) + 'px',
    inlineSize: (span || width - 16) + 'px'
  } }, plate);
  if (!local) {
    wrap.append(h('span', { class: 'vx-seq-line', dataset: { vxEdge: step.id, vxReverse: end < start } },
      h('span', { class: 'vx-seq-head' }), h('span', { class: 'vx-seq-outcome' }, icon(step.outcome))));
  }
  rowEl.append(wrap);
  return rowEl;
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(schema.cursors(def)[0].key);
  const stage = createStage(host, cursor);
  const { root, scroll, scope } = stage;
  let model, resolution, player, last, current, header, offScroll, range, laneBadges, framePlates;
  let rowHeight = 160;
  // Lanes with a shared header badge need no extra width for evidence.
  const minimumWidth = () => host.mode === 'pane' && laneBadges ? 112 : 96;
  const columns = () => Math.max(1, model.lanes.length + Number(model.outside));
  const gutter = () => model.rows.length >= 100 ? 40 : 32;
  const margins = () => gutter() + 8;

  function update(changed = new Set(), center) {
    const ctx = context(host, cursor);
    const rebuild = resolution !== cursor.resolution;
    if (!rebuild && changed.size === 1 && changed.has('selection')) {
      stage.emphasis();
      return;
    }
    if (rebuild) {
      resolution = cursor.resolution;
      model = sequenceModel(def, own(host.doc.flows, def.flow), resolution, host.doc.entities);
    }
    if (rebuild || changed.has('lang')) {
      player = beatPlayer(cursor, host, resolution.steps, model.beats);
      laneBadges = model.lanes.some(({ entity }) => {
        const status = statusOf(entity, ctx);
        return evidenceLabel({ status, enclosing: ctx.evidence }) || rendererChecked(status, ctx, entity?.refs);
      });
    }
    if (!stage.visible()) return;
    const animate = !rebuild && player.moved(last, changed);
    last = cursor.pos;
    stage.begin();
    const preview = host.mode === 'pane' && last < 0;
    range = sequencePosition(preview ? { ...model, reveal: 'all' } : model, last,
      !!(cursor.pendingPrediction ?? host.pendingPrediction), center);
    const minimum = minimumWidth();
    const available = Math.max(minimum, scroll.clientWidth - margins());
    const visible = Math.min(columns(), Math.floor(available / minimum));
    const width = available / visible;
    const board = h('div', { class: 'vx-seq-board', style: {
      inlineSize: width * columns() + margins() + 'px',
      '--seq-gutter': gutter() + 'px',
      '--available-width': available + 'px'
    } });
    header = h('div', { class: 'vx-seq-header', role: 'group', 'aria-label': ctx.t('sequence.lanes') });
    const lines = h('div', { class: 'vx-seq-lines', 'aria-hidden': true });
    const badges = (resolution.states[last] ?? resolution.initial).badges;
    for (const lane of model.lanes) {
      const state = range.lanes[lane.index];
      const button = h('button', { type: 'button', dir: 'ltr',
        class: 'vx-seq-lane', style: { inlineSize: width - 8 + 'px' },
        'aria-label': ctx.tx(lane.name).s + ' · ' + ctx.t('sequence.' + state),
        dataset: { vxNode: lane.id, vxKey: lane.id, vxBox: lane.id, vxState: state,
          vxActive: state === 'active', vxAction: 'select' }
      }, icon(lane.kind), h('span', { dir: ctx.dir }, renderLabel(lane.name, ctx)),
      evidence(lane.entity, ctx));
      if (own(badges, lane.id) != null) button.append(renderLabel(badges[lane.id], ctx));
      header.append(button);
      lines.append(h('span', { style: { insetInlineStart: (lane.index + 0.5) * width + 'px' } }));
      stage.register(lane.id, button, 'entity');
    }
    board.append(header, lines);
    const body = h('div', { class: 'vx-seq-body' });
    const spacer = n => h('div', { style: { blockSize: 'calc(' + n + ' * var(--row-height, 0px))' } });
    body.append(spacer(range.first));
    const starts = new Map(), ends = new Map();
    for (const frame of range.frames) {
      const at = Math.max(frame.first, range.first);
      if (!starts.has(at)) starts.set(at, []);
      starts.get(at).push(frame);
      const end = Math.min(frame.last, range.end - 1);
      ends.set(end, (ends.get(end) ?? 0) + 1);
    }
    let depth = 0;
    current = null;
    const dots = [], plates = [];
    for (const row of range.rows) {
      const line = h('div', { class: 'vx-seq-row', dataset: { vxBeat: row.beat } });
      for (const box of starts.get(row.index) ?? []) {
        line.append(h('div', { class: 'vx-seq-frame', dataset: { vxFrame: box.kind } },
          h('bdi', { dir: 'ltr' }, box.kind), renderLabel(box.label, ctx)));
        depth++;
      }
      const button = message(row, ctx, width, player.seek);
      if (visible < columns()) plates.push(button.querySelector('.vx-seq-plate'));
      line.append(button);
      if (depth) line.classList.add('vx-seq-framed');
      if (ends.has(row.index)) {
        line.classList.add('vx-seq-end');
        depth -= ends.get(row.index);
      }
      if (row.parallel) {
        line.dataset.vxFirst = model.beats[row.beat][0] === row.index;
        line.dataset.vxLast = model.beats[row.beat].at(-1) === row.index;
      }
      if (row.state === 'active') {
        current ??= line;
        const path = button.querySelector('[data-vx-edge]');
        if (animate && path && row.step.outcome !== 'skip') {
          const dot = h('span', { class: 'vx-seq-dot' });
          path.append(dot);
          dots.push(dot);
        }
      }
      body.append(line);
    }
    body.append(spacer(range.count - range.end));
    board.append(body);
    const anchor = scroll.scrollTop / rowHeight;
    scroll.replaceChildren(board);
    if (model.rows.length > 200) {
      // Read natural heights together before fixing the stride of this window.
      const heights = Array.from(body.querySelectorAll('.vx-seq-row'), line => line.offsetHeight);
      rowHeight = Math.max(160, ...heights);
      body.style.setProperty('--row-height', rowHeight + 'px');
      scroll.scrollTop = anchor * rowHeight;
    }
    stage.finish(id => model.rows.filter(r => r.from === id || r.to === id).flatMap(r => [r.from, r.to]));
    if (center === undefined && (rebuild || changed.has('pos') || changed.has('size') || changed.has('lang'))) {
      scroll.scrollTop = current ? Math.max(0, current.offsetTop - 16) * stage.touch.scale : 0;
      if (current) {
        const lanes = range.current.flatMap(i => [model.rows[i].start, model.rows[i].end]);
        const first = Math.min(...lanes), last = Math.max(...lanes);
        const start = last - first < visible ? Math.floor((first + last + 1 - visible) / 2) :
          model.rows[range.current[0]].end - Math.floor(visible / 2);
        scroll.scrollLeft = Math.max(0, Math.min(columns() - visible, start)) * width * stage.touch.scale;
      } else scroll.scrollLeft = 0;
    }
    // Clamp to the visible lanes, including in a scrolled comparison pane.
    // Leave the line and its arrowhead anchored to the original endpoints.
    let firstLane;
    framePlates = () => {
      if (!plates.length) return;
      const first = Math.max(0, Math.min(columns() - visible, Math.round(scroll.scrollLeft / stage.touch.scale / width)));
      if (first === firstLane) return;
      firstLane = first;
      board.style.setProperty('--lane-start', first * width + 'px');
      for (const [i, { start, end }] of range.rows.entries()) {
        const outside = Math.max(start, end) < first || Math.min(start, end) >= first + visible;
        plates[i].style.visibility = outside ? 'hidden' : '';
      }
    };
    framePlates();
    stage.edges();
    const travel = dots.map(dot => [dot, dot.parentElement.clientWidth]);
    if (dots.length) host.motion.tween({
      scope, ms: 360,
      ease: t => t * t * (3 - 2 * t),
      update(t) {
        for (const [dot, width] of travel) dot.style.transform = 'translate(calc(' + width * t + 'px - 50%), -50%)';
      },
      done() { for (const dot of dots) dot.remove(); }
    });
  }
  return {
    ...stage.instance,
    mount(el) {
      el.append(root);
      update();
      stage.watchWidth(update);
      offScroll = on(scroll, 'scroll', () => {
        if (!stage.visible() || !framePlates) return;
        framePlates();
        if (model.rows.length <= 200) return;
        const center = Math.floor(scroll.scrollTop / rowHeight / stage.touch.scale);
        if ((range.first && center < range.first + 10) ||
            (range.end < range.count && center > range.end - 10)) update(new Set(), center);
      });
    },
    minimumWidth: () => columns() * minimumWidth() + margins(),
    focusOrder: () => model.lanes.map(lane => lane.id),
    player: () => player,
    update,
    unmount() { offScroll?.(); stage.instance.unmount(); }
  };
}

export const view = { type: 'sequence', create };
