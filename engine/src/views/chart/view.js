import { h, on } from '../../core/dom.js';
import { dataText, renderLabel, plainText } from '../../core/rich.js';
import { effectiveBasis, evidenceLabel } from '../../shared/evidence.js';
import { parseRef } from '../../shared/refs.js';
import { basisBadge, itemBadge } from '../../ui/status.js';
import { componentContext } from '../custom/stage.js';
import { chartModel, tickLabel } from './model.js';
import { legendKey, plot } from './plot.js';

function axis(label, fallback, ctx) {
  return h('span', null, label?.label ? renderLabel(label.label, ctx) : fallback,
    label?.unit && ' · ', label?.unit && dataText(label.unit, ctx));
}

function provenance(host) {
  const { doc, viewDef: def } = host;
  const ctx = componentContext(host);
  const basis = effectiveBasis(doc, { view: def }) ?? 'illustrative';
  const label = evidenceLabel({ basis, enclosing: ctx.evidence });
  const row = h('header', null, basisBadge(label, ctx));
  const src = def.source;
  if (src) {
    row.append(host.t('chart.source'));
    const badge = itemBadge(src.status, { ...ctx, evidence: label ?? ctx.evidence }, src.refs, basis);
    if (badge) row.append(badge);
    for (const ref of [src.refs ?? []].flat()) {
      const id = parseRef(ref)?.src;
      const source = doc.sources?.[id];
      if (id) row.append(dataText(source?.cite?.title ?? source?.path ?? id, ctx));
    }
    if (src.note) row.append(host.renderRich(src.note));
  }
  return row;
}

function table(model, host) {
  const { viewDef: def, t } = host;
  const ctx = componentContext(host);
  const header = [axis(def.x, 'x', ctx), axis(def.y, 'y', ctx)];
  if (model.rows) header.push(model.unit ?? t('chart.value'));
  else header.unshift(t('chart.series'));
  const details = h('details', null, h('summary', { dataset: { vxAction: 'chart-table' } }, t('chart.table')));
  on(details, 'toggle', () => {
    if (!details.open || details.querySelector('table')) return;
    const body = h('tbody');
    const data = h('table', { dir: 'ltr' }, h('caption', null, renderLabel(def.title, ctx)),
      h('thead', null, h('tr', null, ...header.map(title => h('th', null, title)))), body);
    for (const p of model.all ?? model.points) {
      const row = model.rows ? [p.x, p.y, p.value] : [host.tx(model.series[p.series].name).s, p.x, p.y ?? '–'];
      body.append(h('tr', null, ...row.map(value => h('td', null, dataText(String(value), ctx)))));
    }
    details.append(data);
  });
  return details;
}

function create(host) {
  const { viewDef: def, t } = host;
  const ctx = componentContext(host);
  const cursor = host.mode === 'figure' ? {} : host.cursor(def.id);
  let root, model, chart, area, tip, explore;
  let index = 0;

  function pointTitle(p) {
    const prefix = model.rows ? '' : host.tx(model.series[p.series].name).s;
    return [prefix, p.group, p.label, p.x, def.x?.unit, '·', p.y, def.y?.unit, p.value, model.unit]
      .filter(v => v !== undefined && v !== '').join(' ');
  }

  function show(n, { scroll = false, expanded = true } = {}) {
    if (!chart.coords[n]) return;
    index = n;
    const { x, y, point: p } = chart.coords[n];
    chart.highlight(index);
    const title = pointTitle(p);
    explore.dataset.vxPoint = p.id;
    explore.setAttribute('aria-label', t('chart.point') + ' · ' + plainText(title, true));
    // Only annotated points have item details. For a numeric sample
    // the explorer button discloses its value without changing selection.
    tip.hidden = !p.text && !expanded;
    if (p.text) explore.removeAttribute('aria-expanded');
    else explore.setAttribute('aria-expanded', String(expanded));
    tip.replaceChildren(dataText(title, ctx));
    if (p.text) tip.append(' · ', host.renderRich(p.text), ' ', h('button', {
      type: 'button', class: 'vx-button', dataset: { vxAction: 'details' }, onclick: select
    }, t('item.details')));
    if (scroll) {
      if (x < area.scrollLeft + 10 || x > area.scrollLeft + area.clientWidth - 10) area.scrollLeft = x - area.clientWidth / 2;
      if (y < area.scrollTop + 10 || y > area.scrollTop + area.clientHeight - 10) area.scrollTop = y - area.clientHeight / 2;
    }
  }

  function select() {
    const point = chart.coords[index]?.point;
    if (point?.text) host.actions.select({ type: 'point', id: point.id }, 'reader');
  }

  function activate() {
    if (chart.coords[index]?.point.text) select();
    else show(index, { expanded: tip.hidden, scroll: tip.hidden });
  }

  function pointer(event) {
    const box = chart.el.getBoundingClientRect();
    let nearest = -1, min = Infinity;
    chart.coords.forEach(({ x, y }, i) => {
      const d = (event.clientX - box.x - x) ** 2 + (event.clientY - box.y - y) ** 2;
      if (d < min) { min = d; nearest = i; }
    });
    if (nearest !== index || tip.hidden) show(nearest);
    if (event.type === 'click') select();
  }

  function key(event) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing) return;
    const last = chart.coords.length - 1;
    const stride = model.cols?.length ?? 1;
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - stride,
      ArrowDown: index + stride, Home: 0, End: last };
    if (!Object.hasOwn(target, event.code)) return;
    event.preventDefault();
    show(Math.max(0, Math.min(last, target[event.code])), { scroll: true });
  }

  function resize() {
    if (!area.clientWidth) return;
    chart = plot(model, host, Math.max(0, area.clientWidth - 2));
    area.replaceChildren(chart.el);
    on(chart.el, 'pointermove', pointer);
    on(chart.el, 'click', pointer);
    explore.disabled = !chart.coords.length;
    if (explore.disabled) {
      tip.hidden = false;
      tip.textContent = t('empty.view');
    } else show(Math.min(index, chart.coords.length - 1), { expanded: !tip.hidden });
  }

  function draw() {
    const focused = explore && root.ownerDocument.activeElement === explore;
    model = chartModel(def, cursor.inputs);
    const legend = h('div', { class: 'vx-chart-legend' });
    if (model.series) model.series.forEach((s, i) => {
      legend.append(h('span', null, legendKey(s, i), renderLabel(s.name, ctx)));
    });
    else {
      legend.append(dataText(tickLabel(model.scale.min), ctx), h('span', { class: 'vx-chart-scale' }),
        dataText(tickLabel(model.scale.max), ctx));
      if (model.unit) legend.append(dataText(model.unit, ctx));
    }
    area = h('div', { class: 'vx-chart-area', dir: 'ltr' });
    tip = h('div', { role: 'status', class: 'vx-chart-tip', hidden: true });
    explore = h('button', { type: 'button', disabled: true, dir: 'ltr', dataset: { vxAction: 'chart-point' },
      onclick: activate, onkeydown: key }, '← ', t('chart.point'), ' →');
    const notes = (def.annotations ?? []).map((a, i) => h('p', null, i + 1, ' · ',
      renderLabel(a.label, ctx), ' ', a.text && host.renderRich(a.text)));
    root.replaceChildren(provenance(host), legend, h('div', { class: 'vx-chart-axes', dir: 'ltr' },
      axis(def.y, 'y', ctx), area, axis(def.x, 'x', ctx)),
    h('div', { class: 'vx-chart-explore' }, explore, tip), ...notes, table(model, host));
    resize();
    if (focused) explore.focus({ preventScroll: true });
  }

  function reveal(id) {
    if (!chart || !area.clientWidth) return null;
    const n = chart.coords.findIndex(c => c.point.id === id);
    if (n < 0) return null;
    show(n, { scroll: true });
    return chart.ring.getBoundingClientRect();
  }

  return {
    mount(el) {
      root = h('section', { class: 'vx-code-stage vx-scroll-stage vx-chart' });
      el.replaceChildren(root);
      draw();
    },
    update(changed) {
      if (changed.has('inputs')) index = 0;
      if (changed.has('inputs') || changed.has('lang')) draw();
      else if (changed.has('size') || changed.has('local')) resize();
    },
    player: () => null,
    inputs: () => ({ list: def.params ?? [], apply: 'live' }),
    reveal,
    focus(ids) { if (ids.length) reveal(ids[0]); },
    focusOrder: () => model.points.filter(p => p.text).map(p => p.id),
    describe({ id }) {
      const p = model.points.find(p => p.id === id);
      if (p?.text) return { title: pointTitle(p), sections: [{ title: t('chart.value'), blocks: [p.text] }] };
    },
    selfCheck: () => host.checkDom(root),
    unmount() { host.motion.cancel(host); }
  };
}

export const view = { type: 'chart', create };
