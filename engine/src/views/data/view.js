import { h, icon, clear, on } from '../../core/dom.js';
import { dataText, renderLabel, renderRich } from '../../core/rich.js';
import { getPath } from '../../shared/jsonpath.js';
import { renderJson } from '../../ui/json-view.js';
import { renderCode } from '../../ui/code-view.js';
import { beatPlayer } from '../sequence/model.js';
import { context, createStage, evidence, statusOf } from '../sequence/view.js';
import { schema } from './schema.js';
import { dataModel, dataPosition } from './model.js';

// A collapsed field still has a visible anchor for lineage. The JSON viewer
// below the anchor owns the full value and all expansion controls.
function preview(value) {
  if (Array.isArray(value)) return '[' + value.length + ']';
  if (value && typeof value === 'object') return '{…}';
  if (typeof value === 'string' && value.length > 200) return JSON.stringify(Array.from(value).slice(0, 200).join('') + '…');
  return JSON.stringify(value);
}

function values(item, ctx, showBase) {
  const el = h('div', { class: 'vx-stage-values' });
  if (showBase && item.before !== undefined) {
    el.append(renderJson({
      title: ctx.t(item.paired ? 'data.input' : 'data.before'), value: item.before,
      before: item.compare ? item.value : undefined, marks: item.explicit
    }, ctx, { original: true }));
  }
  el.append(renderJson({
    title: showBase && item.before !== undefined ? ctx.t(item.paired ? 'data.output' : 'data.after') : undefined,
    value: item.value, before: item.compare ? item.before : undefined, marks: item.explicit, format: item.format
  }, ctx));
  return el;
}

function create(host) {
  const def = host.viewDef;
  const cursor = host.cursor(schema.cursors(def)[0].key);
  const stage = createStage(host, cursor);
  const { root, scroll } = stage;
  const cards = new Map(), fields = new Map();
  let ctx, model, resolution, player, state, track, offClick, offScroll;
  let first, end, stride, visible;
  function highlight(link) {
    for (const map of fields.values()) for (const el of map.values()) el.removeAttribute('data-vx-linked');
    if (!link) return;
    for (const { id, path } of [link.from, link.to]) {
      const field = fields.get(id)?.get(path);
      if (field) field.dataset.vxLinked = 'true';
    }
  }
  function lineage(links) {
    const list = h('div', { class: 'vx-lineage', dir: ctx.dir });
    function endpoint(end) {
      return h('span', null, renderLabel(model.byId.get(end.id).label, ctx),
        end.path ? h('bdi', { dir: 'ltr' }, dataText(end.path, ctx)) : null);
    }
    for (const link of links) {
      list.append(h('button', { type: 'button', dataset: { vxAction: 'lineage' },
        onpointerenter: () => highlight(link), onpointerleave: () => highlight(null),
        onfocus: () => highlight(link), onblur: () => highlight(null), onclick: () => highlight(link)
      }, endpoint(link.from), icon('arrow'), endpoint(link.to), link.op ? renderLabel(link.op, ctx) : null));
    }
    return list;
  }

  function card(item) {
    const action = resolution ? 'seek' : 'select';
    const button = h('button', {
      type: 'button', class: 'vx-stage-title', dir: 'ltr',
      dataset: { vxKey: item.id, vxStage: item.id, vxNode: item.id, vxAction: action,
        vxStep: resolution ? item.id : undefined, vxBeat: item.beat },
      'aria-label': ctx.tx(item.label).s
    }, h('bdi', { dir: 'ltr' }, item.index + 1),
    h('span', { dir: ctx.dir }, renderLabel(item.label, ctx)), evidence(item, ctx),
    item.outcome ? icon(item.outcome) : null);
    const activate = stage.register(item.id, button, resolution ? null : 'stage', () => player.seek(item.beat));
    const body = h('article', { class: 'vx-stage-card', dataset: { vxBox: item.id },
      onclick(event) { if (!event.target.closest('button,a') && !root.ownerDocument.getSelection()?.toString()) activate(event); }
    }, button);
    cards.set(item.id, { body, button });
    const related = model.lineage.filter(link => link.from.id === item.id || link.to.id === item.id);
    const paths = new Map();
    for (const link of related) {
      for (const { id, path } of [link.from, link.to]) {
        if (id !== item.id || paths.has(path)) continue;
        const value = getPath(item.value, path);
        const field = path ? h('div', { class: 'vx-stage-field', dir: 'ltr', dataset: { vxField: path, vxCell: path } },
          dataText(path, ctx), h('span', null, dataText(preview(value), ctx))) : body;
        if (path) body.append(field);
        paths.set(path, field);
      }
    }
    fields.set(item.id, paths);
    if (resolution && related.length) body.append(lineage(related.filter(link => link.to.id === item.id)));
    const removed = Object.values(item.marks).some(mark => mark === 'removed' || mark === 'rejected');
    body.append(values(item, ctx, item.paired || removed));
    return body;
  }

  function draw(center) {
    stage.begin();
    cards.clear();
    fields.clear();
    const count = model.stages.length;
    const gap = 112, padding = 16;
    const available = scroll.clientWidth - 2 * padding;
    visible = count > 1 && available >= 2 * 240 + gap ? 2 : 1;
    const width = Math.max(1, (available - (visible - 1) * gap) / visible);
    stride = width + gap;
    first = count > 200 ? Math.max(0, center - 40) : 0;
    end = count > 200 ? Math.min(count, center + 41) : count;
    while (first > 0 && model.stages[first - 1].beat === model.stages[first].beat) first--;
    while (end < count && model.stages[end - 1].beat === model.stages[end].beat) end++;
    track = h('div', { class: 'vx-stage-track', style: {
      '--card': width + 'px', paddingInlineStart: padding + first * stride - (first ? gap : 0) + 'px',
      paddingInlineEnd: padding + (count - end) * stride + 'px'
    } });
    for (const item of model.stages.slice(first, end)) {
      if (item.index) track.append(h('div', { class: 'vx-stage-op' },
        item.op ? renderLabel(item.op, ctx) : null, icon('arrow')));
      track.append(card(item));
    }
    scroll.replaceChildren(count ? track : h('p', { dir: ctx.dir }, ctx.t('empty.view')));
    stage.finish(id => {
      const index = model.byId.get(id)?.index;
      return [model.stages[index - 1]?.id, model.stages[index + 1]?.id];
    });
  }

  function mark() {
    for (const [id, { body, button }] of cards) {
      const item = model.byId.get(id);
      const phase = state.states[item.index];
      body.dataset.vxState = phase;
      button.dataset.vxState = phase;
      button.dataset.vxActive = String(phase === 'active');
      button.setAttribute('aria-label', ctx.tx(item.label).s + ' · ' + ctx.t('sequence.' + phase));
    }
    stage.emphasis();
  }

  function update(changed = new Set()) {
    const rebuild = !model || resolution !== cursor.resolution || changed.has('lang');
    if (rebuild) {
      ctx = context(host, cursor);
      resolution = cursor.resolution;
      model = dataModel(def, resolution);
      player = beatPlayer(cursor, host, resolution?.steps ?? model.stages,
        resolution?.beats ?? model.stages.map(stage => [stage.index]));
      if (resolution) {
        player.next = () => player.seek(state.next);
        player.prev = () => player.seek(state.previous);
      }
    }
    state = dataPosition(model, cursor.pos);
    if (!stage.visible()) return;
    const current = state.active[0] ?? model.byBeat.get(state.previous)?.at(-1);
    const index = current?.index ?? 0;
    if (rebuild || changed.has('size') || index < first || index >= end) draw(index);
    mark();
    if (rebuild || changed.has('size') || changed.has('pos')) {
      const start = Math.max(0, Math.min(index, model.stages.length - visible));
      scroll.scrollLeft = start * stride * stage.touch.scale;
    }
    stage.edges();
  }

  function panels() {
    if (resolution) return [];
    const item = state.active[0];
    const list = [{
      id: 'stage', tab: 'step', order: 10, title: ctx.t('data.stage'),
      render(el) {
        clear(el);
        el.append(h('h3', { dir: ctx.dir }, renderLabel(item.label, ctx)), values(item, ctx, true));
        if (item.text) el.append(renderRich(item.text, ctx));
        for (const ref of item.refs ?? []) el.append(renderCode({ ref }, ctx));
      }
    }];
    if (model.lineage.length) list.push({
      id: 'lineage', tab: 'step', order: 20, title: ctx.t('data.lineage'),
      render(el) { el.replaceChildren(lineage(model.lineage)); }
    });
    return list;
  }

  function reveal(id) {
    const item = model.byId.get(id);
    if (!item || !stage.visible()) return null;
    if (!cards.has(id)) { draw(item.index); mark(); }
    return stage.instance.reveal(id);
  }

  function describe(selection) {
    const item = selection?.type === 'stage' && model.byId.get(selection.id);
    if (!item) return null;
    return {
      title: item.label, kindLabel: item.op, refs: item.refs, status: statusOf(item, ctx),
      sections: item.text ? [{ title: item.label, blocks: [{ t: 'p', text: item.text }] }] : [],
      data: [{ title: item.label, value: item.value, before: item.compare ? item.before : undefined,
        format: item.format, marks: item.explicit }]
    };
  }
  return {
    ...stage.instance, update, panels, describe, reveal, player: () => player,
    focusOrder: () => model.stages.map(item => item.id),
    mount(el) {
      el.append(root);
      update();
      stage.watchWidth(update);
      offClick = on(scroll, 'click', e => {
        if (e.target.closest('.vx-json')) stage.rove();
      });
      offScroll = on(scroll, 'scroll', () => {
        if (!stage.visible() || !track || model.stages.length <= 200) return;
        const center = Math.min(model.stages.length - 1, Math.max(0, Math.round(scroll.scrollLeft / stride / stage.touch.scale)));
        if ((first > 0 && center < first + 10) || (end < model.stages.length && center > end - 10)) {
          draw(center);
          mark();
        }
      });
    },
    unmount() { offClick?.(); offScroll?.(); stage.instance.unmount(); }
  };
}

export const view = { type: 'data', create };
