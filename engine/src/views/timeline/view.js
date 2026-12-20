import { h, svg, icon, clear } from '../../core/dom.js';
import { dataText, renderLabel, renderRich } from '../../core/rich.js';
import { own } from '../../shared/shapes.js';
import { renderCode } from '../../ui/code-view.js';
import { outcomeBadge } from '../../ui/status.js';
import { beatPlayer } from '../sequence/model.js';
import { context, createStage, evidence, statusOf } from '../sequence/view.js';
import { timelineModel, timelinePosition } from './model.js';
import { timelineLayout, nearestMoment, dependencyRoutes } from './layout.js';

function dependencies(board, model, layout, buttons) {
  if (!model.dependencies.length) return;
  // Read every anchor once before writing paths.
  const top = buttons.map(button => button.parentElement.offsetTop + button.offsetTop);
  const routes = dependencyRoutes(model, layout, top);
  const layer = svg('svg', { class: 'vx-time-links', 'aria-hidden': true });
  for (const { from, to, points } of routes) {
    const path = svg('path', { dataset: { vxEdge: model.items[from].id + '>' + model.items[to].id } });
    path.setAttribute('d', 'M' + points.join(' L') + ' m-4 -5 l4 5 4 -5');
    layer.append(path);
  }
  board.append(layer);
  return { layer, routes };
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(def.id);
  const stage = createStage(host, cursor);
  const { root, scroll, scope } = stage;
  const model = timelineModel(def, host.doc.entities);
  const chronology = def.variant === 'chronology' && model.events;
  // Numeric dates used to get their order from the axis. Keep the original
  // indices for the player, including ties. String dates are authored labels.
  const order = chronology && model.items.every(item => typeof item.start === 'number')
    ? [...model.items].sort((a, b) => a.start - b.start) : model.items;
  const legend = chronology && h('div', { class: 'vx-time-legend' });
  if (legend) root.insertBefore(legend, scroll);
  let player, layout, head, ctx, last, state, links;
  const buttons = [];

  function itemButton(item, style, ...children) {
    const button = h('button', {
      type: 'button', class: chronology ? 'vx-time-event' : 'vx-time-span', dir: chronology ? ctx.dir : 'ltr',
      dataset: { vxAction: 'select', vxKey: 'span.' + item.id, vxSpan: item.id, vxBox: item.id, vxNode: item.id,
        vxKind: item.item.kind, vxOutcome: item.outcome }, style
    }, ...children);
    buttons[item.index] = button;
    stage.register(item.id, button, 'span');
    return button;
  }

  function entityName(item) {
    return item.entity && (own(ctx.doc.entities, item.entity)?.name ?? item.entity);
  }

  function buildEvents(heading) {
    legend.replaceChildren(heading);
    const list = h('ol', { class: 'vx-time-events', 'aria-label': ctx.t('timeline.events') });
    for (const item of order) {
      const entity = entityName(item);
      const badge = evidence(item.item, ctx, true);
      const button = itemButton(item, {},
        h('span', { class: 'vx-time-at' }, dataText(String(item.start), ctx)),
        h('span', { class: 'vx-time-title' }, item.item.kind && icon(item.item.kind), renderLabel(item.label, ctx)),
        (badge || entity) && h('span', { class: 'vx-time-meta' }, badge, entity && renderLabel(entity, ctx)));
      list.append(h('li', null, button));
    }
    scroll.replaceChildren(h('div', { dir: ctx.dir }, list));
    stage.finish();
  }

  function build() {
    stage.begin();
    const heading = h('div', { class: 'vx-time-heading', dir: chronology ? ctx.dir : 'ltr' },
      def.unit ? h('bdi', { dir: 'ltr' }, def.unit) : null,
      def.measured ? icon('measured') : h('bdi', { dir: ctx.dir }, ctx.t('timeline.illustrative')));
    if (chronology) return buildEvents(heading);
    layout = timelineLayout(model, scroll.clientWidth);
    const board = h('div', { class: 'vx-time-board', style: {
      inlineSize: layout.total + 'px', '--lane': layout.gutter + 'px'
    } });
    const axis = h('button', {
      type: 'button', class: 'vx-time-axis', dataset: { vxKey: 'axis', vxAction: 'seek' },
      'aria-label': ctx.t('timeline.axis'), disabled: model.beats.length < 2,
      onclick(event) {
        const x = (event.clientX - axis.getBoundingClientRect().left) / stage.touch.scale;
        // Keyboard activation has no pointer coordinate. Visit the next moment.
        player.seek(event.detail ? nearestMoment(layout.positions, x) : (cursor.pos + 1) % player.count);
      }
    }, ...layout.ticks.map(tick => h('bdi', { dir: 'ltr', style: { insetInlineStart: tick.left + 'px' } }, tick.label)));
    board.append(h('div', { class: 'vx-time-top' }, heading, axis));
    const grid = h('div', { class: 'vx-time-grid' });
    for (const [row, track] of layout.tracks.entries()) {
      const line = h('div', { class: 'vx-time-track', style: { gridRow: row + 1 } });
      if (track.span && track.lane.label) {
        grid.append(h('div', { class: 'vx-time-lane', dir: 'ltr',
          style: { gridRow: row + 1 + ' / span ' + track.span } },
        h('div', { dir: ctx.dir }, renderLabel(track.lane.label, ctx))));
      }
      for (const box of track.boxes) {
        const item = model.items[box.index], span = item.item;
        const label = h('span', { class: 'vx-time-label', dir: ctx.dir },
          span.kind ? icon(span.kind) : null, renderLabel(item.label, ctx),
          model.events ? null : icon(item.outcome), evidence(span, ctx));
        const button = itemButton(item, { marginInlineStart: box.left + 'px', inlineSize: box.width + 'px' },
          model.events ? h('bdi', { dir: 'ltr' }, item.start) :
          h('span', { class: 'vx-time-bar', style: { inlineSize: box.bar + 'px' } }), label);
        line.append(button);
      }
      grid.append(line);
    }
    head = h('div', { class: 'vx-time-head', 'aria-hidden': true });
    grid.append(head);
    board.append(grid);
    scroll.replaceChildren(board);
    links = dependencies(grid, model, layout, buttons);
    stage.finish(id => {
      const index = model.byId.get(id)?.index;
      return model.dependencies.filter(dep => dep.from === index || dep.to === index)
        .map(dep => model.items[dep.from === index ? dep.to : dep.from].id);
    });
  }

  function showEvent(pos) {
    // Move just this scroller, leaving the story and other panes in place.
    const box = buttons[pos].getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    const top = box.top - viewport.top - 12;
    const bottom = box.bottom - viewport.top + 24 - scroll.clientHeight;
    if (top < 0) scroll.scrollTop += top;
    else if (bottom > 0) scroll.scrollTop += Math.min(top, bottom);
  }

  function selfCheck() {
    const findings = stage.instance.selfCheck();
    if (!links) return findings;
    const origin = links.layer.getBoundingClientRect();
    const boxes = buttons.map(button => button.getBoundingClientRect());
    const scale = stage.touch.scale;
    for (const { from, to, points } of links.routes) {
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i - 1], [u, v] = points[i];
        const left = origin.left + Math.min(x, u) * scale, right = origin.left + Math.max(x, u) * scale;
        const top = origin.top + Math.min(y, v) * scale, bottom = origin.top + Math.max(y, v) * scale;
        const hit = boxes.findIndex((box, j) => j !== from && j !== to &&
          right > box.left && left < box.right && bottom > box.top && top < box.bottom);
        if (hit >= 0) {
          findings.push({ type: 'edge-through-node', view: def.id,
            ids: [from, to, hit].map(j => model.items[j].id), note: 'Dependency crosses a span.' });
          break;
        }
      }
    }
    return findings;
  }

  function update(changed = new Set()) {
    // Hidden panes still contribute their beats to the comparison player.
    if (!player || changed.has('lang')) {
      ctx = context(host, cursor);
      player = beatPlayer(cursor, host, model.items, model.beats);
    }
    host.motion.cancel(scope);
    const pos = cursor.pos;
    state = timelinePosition(model, pos);
    if (!stage.visible()) return;
    const rebuild = !buttons.length || changed.has('lang') || changed.has('size');
    if (rebuild) build();
    for (const item of model.items) {
      const button = buttons[item.index];
      const phase = state.states[item.index];
      button.dataset.vxActive = String(phase === 'active');
      button.dataset.vxState = phase;
      const label = [ctx.t('sequence.' + phase), ctx.tx(item.label).s,
        item.start, model.events ? '' : item.end, def.unit, model.events ? '' : ctx.t('outcome.' + item.outcome)];
      if (chronology) {
        const entity = entityName(item), status = statusOf(item.item, ctx);
        if (status) label.push(ctx.t('status.' + status));
        if (entity) label.push(ctx.tx(entity).s);
      }
      button.setAttribute('aria-label', label.filter(v => v !== undefined && v !== '').join(' · '));
    }
    stage.emphasis();
    if (chronology) {
      if (rebuild || changed.has('pos')) showEvent(pos);
      stage.edges();
      return;
    }
    const x = layout.positions[pos];
    head.style.insetInlineStart = layout.gutter + x + 'px';
    head.style.transform = '';
    if (!rebuild && player.moved(last, changed)) {
      const delta = layout.positions[last] - x;
      const update = t => {
        head.style.transform = t === 1 ? '' : 'translateX(' + delta * (1 - t) + 'px)';
      };
      update(0);
      host.motion.tween({ scope, ms: 360, ease: t => t * t * (3 - 2 * t), update });
    }
    if (rebuild || changed.has('pos')) {
      const scale = stage.touch.scale;
      const active = model.beats[pos].map(i => buttons[i]);
      const start = Math.min(...active.map(el => el.parentElement.offsetTop));
      const bottom = Math.max(...active.map(el => el.parentElement.offsetTop + el.offsetTop + el.offsetHeight));
      const header = scroll.querySelector('.vx-time-top').offsetHeight;
      const room = scroll.clientHeight / scale - header;
      // Keep the unit and the lane names pinned. Only pan when the next
      // span no longer fits, aligning to the start of its track.
      if (!pos) scroll.scrollTo(0, 0);
      else {
        const left = scroll.scrollLeft / scale;
        const right = Math.max(...model.beats[pos].map(i => layout.boxes[i].left + layout.boxes[i].width));
        if (x < left || right > left + scroll.clientWidth / scale - layout.gutter) {
          scroll.scrollLeft = x * scale;
        }
        const top = scroll.scrollTop / scale;
        if (start < top || bottom > top + room) scroll.scrollTop = start * scale;
      }
    }
    stage.edges();
    last = pos;
  }

  function panels() {
    return [{ id: 'spans', tab: 'step', order: 10, title: ctx.t(model.events ? 'timeline.events' : 'timeline.spans'),
      render(el) {
        clear(el);
        for (const active of state.active) {
          const { item, lane, start, end, label, outcome } = active;
          const name = model.lanes.find(l => l.id === lane)?.label;
          const time = model.events ? String(start) : start + ' – ' + end;
          const card = h('article', { class: 'vx-time-detail', dir: ctx.dir },
            h('h3', null, renderLabel(label, ctx)), name ? renderLabel(name, ctx) : null,
            h('bdi', { dir: 'ltr' }, time + (def.unit ? ' ' + def.unit : '')),
            model.events ? null : outcomeBadge(outcome, ctx), evidence(item, ctx, true));
          if (item.after?.length) card.append(h('div', null, ctx.t('timeline.after'), ' ',
            ...item.after.map(id => renderLabel(model.byId.get(id).label, ctx))));
          if (item.text) card.append(renderRich(item.text, ctx));
          for (const ref of item.refs ?? []) card.append(renderCode({ ref }, ctx));
          el.append(card);
        }
      }
    }];
  }

  function describe(selection) {
    const active = selection?.type === 'span' && model.byId.get(selection.id);
    if (!active) return null;
    const { item, label, lane, start, end, outcome } = active;
    const name = model.lanes.find(l => l.id === lane)?.label;
    const unit = def.unit ? ' ' + def.unit : '';
    const rows = [];
    if (name) rows.push([ctx.t('timeline.lane'), name]);
    rows.push([ctx.t('timeline.start'), start + unit]);
    if (!model.events) {
      rows.push([ctx.t('timeline.end'), end + unit], [ctx.t('timeline.outcome'), ctx.t('outcome.' + outcome)]);
    }
    const blocks = [{ t: 'kv', rows }];
    if (item.text) blocks.push({ t: 'p', text: item.text });
    return {
      title: label, kind: item.kind, status: statusOf(item, ctx), refs: item.refs,
      sections: [{ title: ctx.t(model.events ? 'timeline.events' : 'timeline.spans'), blocks }],
      data: Object.hasOwn(item, 'data') ? [{ title: label, value: item.data }] : []
    };
  }
  return {
    ...stage.instance,
    mount(el) {
      el.append(root);
      update();
      stage.watchWidth(update, chronology ? () => showEvent(cursor.pos) : undefined);
    },
    focusOrder: () => order.map(item => item.id),
    update, panels, describe, selfCheck, player: () => player
  };
}

export const view = { type: 'timeline', create };
