import { h, on } from '../../core/dom.js';
import { createKeys } from '../../core/keys.js';
import { rovingTabindex } from '../../core/a11y.js';
import { createPlayback, speeds } from '../../core/playback.js';
import { dataText, plainText } from '../../core/rich.js';
import { renderCode } from '../../ui/code-view.js';
import { strings } from '../../tracers/strings.js';
import { componentContext, errorCard, inputToggle } from '../custom/stage.js';
import { algorithmModel, controls, frameAt } from './model.js';
import { structureBlock, display } from './structures.js';

function inspector(el, host, model, current) {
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
  if (line && body) body.scrollTop = line.offsetTop - body.clientHeight / 2;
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
  let root, body, panel, status, strip, frame, model, session, rove, transport, tip, off;
  let draws = [], order = [], generation = 0, pos = 0, playing = false, speed = 1;
  const clock = createPlayback(() => seek(pos + 1, true));

  function player() {
    if (!model?.frames.length || figure) return null;
    return {
      kind: 'beats', key: cursor.key, minPos: 0, pos: local ? pos : cursor.pos,
      count: model.frames.length, beats: model.frames.map((_, i) => [i]),
      marks: model.frames.map(({ frame: f }) => ({
        outcome: 'ok', label: t('event.' + (f.event ?? 'info')) + ' ' + plainText(host.tx(f.text ?? '').s, true)
      })),
      fork: null, diverge: null, ms: () => 450, seek: local ? seek : b => host.actions.seek(b)
    };
  }

  function seek(value, auto = false) {
    pos = Math.max(0, Math.min(model.frames.length - 1, Math.trunc(value)));
    playing = auto && pos < model.frames.length - 1;
    draw();
    clock.sync(player(), { playing: playing ? cursor.key : null, speed });
  }

  function playPause() {
    if (model) seek(pos === model.frames.length - 1 ? 0 : pos, !playing);
  }

  function activate(event, id, name) {
    const select = () => {
      if (playing) seek(pos);
      host.actions.select({ type: 'cell', id }, 'reader');
    };
    if (event.pointerType === 'touch' && tip.dataset.vxPreview !== id) {
      tip.dataset.vxPreview = id;
      tip.replaceChildren(dataText(name, ctx), h('button', {
        class: 'vx-button', type: 'button', dataset: { vxAction: 'details' }, onclick: select
      }, t('item.details')));
    } else select();
  }

  function localControls() {
    const action = (name, fn) => h('button', { type: 'button', dataset: { vxAction: name }, onclick: fn },
      t('play.' + name));
    const prev = action('prev', () => seek(pos - 1));
    const next = action('next', () => seek(pos + 1));
    const play = action('play', playPause);
    const slider = h('input', { type: 'range', dataset: { vxAction: 'seek' },
      'aria-label': t('algorithm.position'), oninput: e => seek(Number(e.target.value)) });
    const count = h('bdi', { dir: 'ltr' });
    const caption = h('div', { role: 'status', dir: ctx.dir });
    slider.min = '0';
    const rate = h('select', { value: speed, 'aria-label': t('play.speed'), dataset: { vxAction: 'speed' },
      onchange(e) { speed = Number(e.target.value); seek(pos, playing); }
    }, ...speeds.map(value => h('option', { value }, value + '×')));
    strip.replaceChildren(caption, prev, play, next, slider, count, rate);
    strip.hidden = !model;
    return () => {
      strip.hidden = false;
      const last = model.frames.length - 1;
      prev.disabled = !pos;
      next.disabled = pos === last;
      play.disabled = !last;
      play.dataset.vxAction = playing ? 'pause' : 'play';
      play.textContent = t(playing ? 'play.pause' : 'play.play');
      slider.max = String(last);
      slider.value = String(pos);
      count.textContent = pos + 1 + ' / ' + (last + 1);
      caption.replaceChildren(h('strong', null, t('event.' + (frame.event ?? 'info'))), ' ',
        dataText(host.tx(frame.text ?? '').s, ctx));
    };
  }

  function draw() {
    if (!model?.frames.length) return;
    const index = local ? pos : cursor.pos;
    const animate = frame && frame.index + 1 === index;
    frame = frameAt(model, index);
    const active = body.ownerDocument.activeElement?.dataset.vxCell;
    rove?.();
    host.motion.cancel(host);
    cells.clear();
    draws = [];
    tip.replaceChildren();
    delete tip.dataset.vxPreview;
    body.replaceChildren(...frame.structures.map(s => structureBlock(s, ctx, cells, draws, activate)));
    if (!frame.structures.length) body.append(dataText(host.tx(frame.text ?? def.title).s, ctx));
    inspector(panel, host, model, frame);
    const positions = [...cells.values()].map(({ button }) => ({ button, rect: button.getBoundingClientRect() }));
    positions.sort((a, b) => a.rect.bottom - b.rect.bottom || a.rect.x - b.rect.x);
    const buttons = positions.map(p => p.button);
    order = buttons.map(b => b.dataset.vxCell);
    rove = rovingTabindex(buttons, buttons.findIndex(b => b.dataset.vxCell === active));
    if (active) cells.get(active)?.button.focus({ preventScroll: true });
    for (const render of draws) render();
    if (animate && frame.event === 'swap') swap(host, cells);
    transport?.();
  }

  async function trace() {
    const run = ++generation;
    playing = false;
    clock.stop();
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
      pos = 0;
      frame = null;
      status.replaceChildren();
      draw();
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
    tip = h('div', { class: 'vx-algo-tip' });
    strip = h('div', { class: 'vx-algo-strip', dir: 'ltr' });
    root = h('section', { class: 'vx-code-stage vx-scroll-stage vx-algorithm' },
      local && inputToggle(host, list), status, tip, h('div', { class: 'vx-algo-main' }, body, panel), strip);
    el.replaceChildren(root);
    if (local && !figure) {
      transport = localControls();
      off = on(el, 'keydown', createKeys({
        playPause, next: () => model && seek(pos + 1), prev: () => model && seek(pos - 1)
      }, { single: false }).dispatch);
    }
    trace();
  }

  return {
    mount,
    update(changed) {
      if (changed.has('lang') && local && !figure) {
        root.querySelector('.vx-code-inputs')?.replaceWith(inputToggle(host, list));
        transport = localControls();
      }
      if (!figure && changed.has('inputs')) trace();
      else if (changed.has('pos') || changed.has('lang')) draw();
      else if (changed.has('size') || changed.has('local')) for (const render of draws) render();
    },
    // Worker frames have no backing beats in the current shell cursor.
    player: () => local && host.actions.setAlgorithmValues ? null : player(),
    tracePlayer: player,
    inputs: () => ({ list, apply: 'manual' }),
    panels: () => [{ id: 'trace', tab: 'step', title: t('algorithm.trace'), order: 10,
      render(el) { if (frame) inspector(el, host, model, frame); } }],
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
      clock.stop();
      off?.();
      rove?.();
      host.motion.cancel(host);
      if (session) sandbox.close(session);
    }
  };
}

export const view = { type: 'algorithm', create };
