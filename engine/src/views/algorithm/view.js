import { h } from '../../core/dom.js';
import { rovingTabindex } from '../../core/a11y.js';
import { dataText, plainText } from '../../core/rich.js';
import { renderCode } from '../../ui/code-view.js';
import { strings } from '../../tracers/strings.js';
import { componentContext, errorCard } from '../custom/stage.js';
import { algorithmModel, controls, frameAt } from './model.js';
import { structureBlock, display } from './structures.js';

function frameDetails(el, host, model, current) {
  const { t, viewDef: def } = host;
  const ctx = componentContext(host);
  const literal = value => dataText(display(value), ctx);
  const section = (key, items) => {
    if (items.length) el.append(h('section', null, h('h3', null, t('algorithm.' + key)),
      h('div', { class: 'vx-algo-values' }, ...items)));
  };
  el.replaceChildren();
  section('variables', current.variables.map(({ key, value, changed, before }) =>
    h('span', { dir: 'ltr', dataset: { vxVariable: key, vxChanged: changed } }, literal(key), ' = ',
      changed && h('s', null, literal(before), ' '), literal(value))));
  section('counters', Object.entries(current.counters).map(([key, value]) =>
    h('span', { dataset: { vxCounter: key } }, literal(strings[ctx.lang]['counter.' + key] ?? key), ' ', literal(value))));
  section('calc', current.calc.map(c => h('span', { dir: 'ltr' },
    c.label && h('strong', null, literal(host.tx(c.label).s), h('br')),
    c.expr && literal(c.expr), c.expr && h('br'), literal(c.show), h('br'),
    c.failed ? t('template.failed') : literal(c.value), c.unit && ' ', c.unit && literal(c.unit))));
  const block = def.code ?? (model.pseudocode && { code: model.pseudocode, lang: 'pseudo' });
  if (!block) return;
  const code = renderCode({ ...block, highlight: current.lines }, ctx, { reference: !!def.algo });
  el.append(code);
  const active = new Set(current.lines);
  for (const row of code.querySelectorAll('[data-vx-line]')) row.dataset.vxActive = active.has(Number(row.dataset.vxLine));
  const line = code.querySelector('[data-vx-active="true"]');
  const body = code.querySelector('.vx-scroll');
  if (line && body?.clientHeight) body.scrollTop = line.offsetTop - body.clientHeight / 2;
}

function swap(host, cells) {
  const pair = [...cells.values()].filter(({ item }) => item.mark === 'swap');
  if (pair.length !== 2) return;
  const [a, b] = pair.map(x => x.button);
  const dx = b.offsetLeft - a.offsetLeft;
  host.motion.tween({ scope: host, ms: 400, update(t) {
    a.style.transform = t === 1 ? '' : 'translateX(' + dx * (1 - t) + 'px)';
    b.style.transform = t === 1 ? '' : 'translateX(' + -dx * (1 - t) + 'px)';
  } });
}

function create(host) {
  const { viewDef: def, t, sandbox } = host;
  const ctx = componentContext(host);
  const figure = host.mode === 'figure';
  const cursor = figure ? { key: def.id, pos: 0 } : host.cursor(def.id);
  const local = !!def.tracer;
  const list = controls(def);
  const cells = new Map();
  let root, body, panel, status, frame, model, session, rove;
  let draws = [], order = [], generation = 0;

  function activate(event, id) {
    host.actions.select({ type: 'cell', id }, 'reader');
  }

  function draw() {
    if (!model?.frames.length) return;
    const index = cursor.pos;
    const animate = frame && frame.index + 1 === index;
    frame = frameAt(model, index);
    const active = body.ownerDocument.activeElement?.dataset.vxCell;
    rove?.();
    host.motion.cancel(host);
    cells.clear();
    draws = [];
    body.replaceChildren(...frame.structures.map(s => structureBlock(s, ctx, cells, draws, activate)));
    if (!frame.structures.length) body.append(dataText(host.tx(frame.text ?? def.title).s, ctx));
    frameDetails(panel, host, model, frame);
    const positions = [...cells.values()].map(({ button }) => ({ button, rect: button.getBoundingClientRect() }));
    positions.sort((a, b) => a.rect.bottom - b.rect.bottom || a.rect.x - b.rect.x);
    const buttons = positions.map(p => p.button);
    order = buttons.map(b => b.dataset.vxCell);
    rove = rovingTabindex(buttons, buttons.findIndex(b => b.dataset.vxCell === active));
    if (active) cells.get(active)?.button.focus({ preventScroll: true });
    for (const render of draws) render();
    if (animate && frame.event === 'swap') swap(host, cells);
  }

  async function trace() {
    const run = ++generation;
    const inputs = cursor.inputs;
    let reply;
    try {
      if (local) {
        root.dataset.vxBusy = 'true';
        root.setAttribute('aria-busy', 'true');
        status.replaceChildren(t('algorithm.busy'));
        reply = await sandbox.trace(def.tracer.file, cursor.inputs ?? def.values ?? {});
        if (generation !== run) return sandbox.close(reply);
      }
      const result = algorithmModel(def, cursor.inputs, reply, host.doc);
      if (result.error) throw result.error;
      if (session) sandbox.close(session);
      session = reply;
      model = result;
      frame = null;
      status.replaceChildren();
      if (local && !figure) host.actions.traceReady({ key: cursor.key, inputs, items: reply.frames });
      if (!frame) draw();
    } catch (error) {
      if (generation !== run) return;
      if (reply && reply !== session) sandbox.close(reply);
      // On invalid built-in inputs the shell cursor also has zero beats.
      if (!local) {
        model = frame = null;
        rove?.();
        cells.clear();
        order = [];
        draws = [];
        body.replaceChildren();
        panel.replaceChildren();
      }
      status.replaceChildren(errorCard(host, error));
    } finally {
      if (generation === run) {
        root.dataset.vxBusy = 'false';
        root.setAttribute('aria-busy', 'false');
      }
    }
  }

  function mount(el) {
    body = h('div', { class: 'vx-algo-body' });
    panel = h('aside', { class: 'vx-algo-panel' });
    status = h('div', { role: 'status' });
    root = h('section', { class: 'vx-code-stage vx-scroll-stage vx-algorithm' },
      status, h('div', { class: 'vx-algo-main' }, body, panel));
    el.replaceChildren(root);
    trace();
  }

  return {
    mount,
    update(changed) {
      if (!figure && changed.has('inputs')) trace();
      else if (changed.has('pos') || changed.has('lang')) draw();
      else if (changed.has('size') || changed.has('local')) for (const render of draws) render();
    },
    inputs: () => ({ list, apply: 'manual' }),
    panels: () => [{ id: 'trace', tab: 'step', title: t('algorithm.trace'), order: 10,
      render(el) { if (frame) frameDetails(el, host, model, frame); } }],
    reveal(id) {
      const el = cells.get(id)?.button;
      el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return el?.getBoundingClientRect() ?? null;
    },
    describe({ id }) {
      const entry = cells.get(id);
      if (!entry) return;
      const { item, structure } = entry;
      return { title: structure, kindLabel: item.mark && t('algorithm.' + item.mark),
        sections: [], data: [{ title: plainText(item.key, true), value: item.value }] };
    },
    focusOrder: () => order.slice(),
    focus(ids) {
      for (const [id, { button }] of cells) button.classList.toggle('vx-spotlight', ids.includes(id));
    },
    selfCheck() {
      const findings = host.checkDom(root);
      for (const row of body.children) {
        const boxes = [...row.querySelectorAll('[data-vx-cell]')].map(el => [el.dataset.vxCell, el.getBoundingClientRect()]);
        boxes.sort((a, b) => a[1].x - b[1].x);
        for (let i = 0; i < boxes.length; i++) {
          const [id, a] = boxes[i];
          for (let j = i + 1; j < boxes.length && boxes[j][1].x < a.right - 2; j++) {
            const [other, b] = boxes[j];
            if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) {
              findings.push({ type: 'overlap', ids: [id, other], view: def.id, note: row.textContent.slice(0, 40) });
              return findings;
            }
          }
        }
      }
      return findings;
    },
    unmount() {
      generation++;
      rove?.();
      host.motion.cancel(host);
      if (session) sandbox.close(session);
    }
  };
}

export const view = { type: 'algorithm', create };
