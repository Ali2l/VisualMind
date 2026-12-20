import { h, on, svg } from '../../core/dom.js';
import { createKeys } from '../../core/keys.js';
import { speeds } from '../../core/playback.js';
import { dataText, renderLabel } from '../../core/rich.js';
import { replay, worldTransform } from '../../core/replay.js';
import { defaultsOf } from '../../shared/inputs.js';
import { localBasisBadge } from '../../ui/status.js';
import { componentContext, environment, errorCard, observeStage } from '../custom/stage.js';
import { advance, samples, stripPath } from './model.js';

function readouts(el, host) {
  const { viewDef: def } = host;
  const ctx = componentContext(host);
  const time = h('bdi', { dir: 'ltr', dataset: { vxTime: '' } });
  const warning = h('strong', { hidden: true, role: 'status' }, host.t('sim.slow'));
  const list = h('dl', { class: 'vx-sim-values' },
    h('div', null, h('dt', null, host.t('simulation.time')), h('dd', null, time, warning)));
  const fields = (def.readouts ?? []).map(r => {
    const value = h('bdi', { dir: 'ltr', dataset: { vxReadout: r.id } });
    list.append(h('div', null, h('dt', null, renderLabel(r.label, ctx)),
      h('dd', null, value, ' ', r.unit && dataText(r.unit, ctx)), r.text && h('dd', null, host.renderRich(r.text))));
    return { r, value };
  });
  el.replaceChildren(list);
  const plots = (def.plots ?? []).map(plot => {
    const path = svg('path');
    const graph = svg('svg', { role: 'img', 'aria-label': host.tx(plot.label).s, dir: 'ltr' }, path);
    graph.setAttribute('viewBox', '0 0 240 60');
    el.append(h('figure', { class: 'vx-sim-plot' }, h('figcaption', null, renderLabel(plot.label, ctx)), graph));
    return { plot, path };
  });
  return (frame, history, slow) => {
    warning.hidden = !slow;
    time.textContent = frame.time.toFixed(3) + ' s';
    for (const { r, value } of fields) value.textContent = frame.readouts[r.id].toFixed(r.digits);
    for (const { plot, path } of plots) path.setAttribute('d', stripPath(history, plot));
  };
}

function create(host) {
  const { viewDef: def, sandbox, t } = host;
  const ctx = componentContext(host);
  const figure = host.mode === 'figure';
  const cursor = figure ? { inputs: defaultsOf(def.params) } : host.cursor(def.id);
  const limit = Math.max(1, ...(def.plots ?? []).map(p => p.window));
  let root, canvas, top, controls, assumptions, panel, refresh, errors, play, step, reset, clock;
  let frame, session, opening, observer, unsubscribe, off, keys, sent, sentParams, fault;
  let speed = host.speed ?? 1, acc = 0, last, raf, slow = false, pending = false, revision = 0;
  let history = [];

  function buttons() {
    play.textContent = t(raf ? 'play.pause' : 'play.play');
    play.dataset.vxAction = raf ? 'pause' : 'play';
    play.disabled = step.disabled = !session || !!fault;
    reset.disabled = !session && !fault;
  }

  function pause() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    acc = 0;
    buttons();
  }

  function fail(error, run) {
    if (run !== revision || fault) return;
    fault = error;
    pause();
    errors.replaceChildren(errorCard(host, error));
  }

  function request(promise) {
    const run = revision;
    return promise.catch(error => fail(error, run));
  }

  // Use the session's explicit tick so a rejected step can show its finding.
  // The Worker owns all model state, including the simulation clock.
  function animate(now) {
    if (canvas.ownerDocument.hidden || !sandbox.state().running) return pause();
    raf = requestAnimationFrame(animate);
    const batch = advance(acc, now - last, speed, def.dt, pending);
    last = now;
    acc = batch.acc;
    if (batch.slow) slow = true;
    if (!batch.steps) return;
    pending = true;
    const run = revision;
    request(session.tick(batch.steps)).finally(() => { if (revision === run) pending = false; });
  }

  function start() {
    if (raf || fault || !session || figure || canvas.ownerDocument.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(animate);
    buttons();
  }

  const continuous = {
    kind: 'continuous',
    get running() { return !!raf; },
    get time() { return frame?.time ?? 0; },
    play: start, pause,
    step() {
      pause();
      if (session && !fault) return request(session.step());
    },
    reset() {
      if (session || fault) return open(false);
    }
  };

  function labels() {
    top.replaceChildren();
    const label = localBasisBadge('illustrative', ctx);
    if (label) top.append(label);
    const action = (name, fn) => h('button', {
      type: 'button', dataset: { vxAction: name }, onclick: fn
    }, t('sim.' + name));
    play = action('play', () => raf ? pause() : start());
    step = action('step', continuous.step);
    reset = action('reset', continuous.reset);
    const select = h('select', {
      'aria-label': t('play.speed'), dataset: { vxAction: 'speed' }, value: speed,
      onchange: event => {
        speed = Number(event.target.value);
        host.actions.setSpeed?.(speed);
      }
    }, ...speeds.map(value => h('option', { value }, value + '×')));
    clock = h('bdi', { dir: 'ltr' });
    controls.replaceChildren(play, step, reset, select, clock);
    buttons();
    canvas.setAttribute('aria-label', host.tx(def.title).s);
    const [first, ...rest] = def.assumptions ?? [];
    assumptions.replaceChildren(h('summary', { dataset: { vxAction: 'assumptions' } },
      h('strong', null, t('sim.assumptions')), ' · ', first ? host.renderRich(first) : t('simulation.none')),
    ...rest.map(item => h('p', null, host.renderRich(item))));
    const update = readouts(panel, host);
    refresh = (next, values, late) => {
      clock.textContent = 't = ' + next.time.toFixed(2) + ' s';
      update(next, values, late);
    };
    if (frame) refresh(frame, history, slow);
    if (fault) errors.replaceChildren(errorCard(host, fault));
  }

  function draw() {
    if (!frame || !canvas.clientWidth || !canvas.clientHeight) return;
    const result = replay(canvas, frame.list, { world: def.world });
    if (!result.ok) fail(result.error, revision);
  }

  function accept(next, run) {
    if (run !== revision || fault) return;
    if (!next.time && frame?.time) {
      slow = false;
      pause();
    }
    frame = next;
    history = samples(history, frame, limit);
    draw();
    refresh(frame, history, slow);
  }

  function sync() {
    if (!session || fault || !canvas.clientWidth || !canvas.clientHeight) return;
    const next = environment(canvas, ctx, def.world);
    if (Object.keys(next).some(k => next[k] !== sent[k])) {
      sent = next;
      request(session.env(sent));
    }
    if (sentParams !== cursor.inputs) {
      sentParams = cursor.inputs;
      request(session.params(sentParams));
    }
    draw();
  }

  async function open(resume) {
    const run = ++revision;
    opening?.abort();
    opening = new AbortController();
    if (session) sandbox.close(session);
    session = null;
    fault = null;
    slow = pending = false;
    history = [];
    pause();
    errors.replaceChildren();
    sent = environment(canvas, ctx, def.world);
    sentParams = cursor.inputs;
    try {
      const handle = await sandbox.openModel(def.model.file, {
        view: sent, params: sentParams, readouts: (def.readouts ?? []).map(r => r.id),
        dt: def.dt, signal: opening.signal, onFrame: next => accept(next, run)
      });
      if (run !== revision) return sandbox.close(handle);
      session = handle;
      sync();
      buttons();
      if (resume) start();
    } catch (error) { fail(error, run); }
  }

  function pointer(event) {
    if (!session || fault || figure) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const { x, y, scale } = worldTransform(rect.width, rect.height, def.world);
    if (event.type === 'pointerdown' && event.isTrusted) canvas.setPointerCapture(event.pointerId);
    const type = event.type === 'pointercancel' ? 'up' : event.type.slice(7);
    request(session.pointer({ type, x: (event.clientX - rect.left - x) / scale,
      y: (event.clientY - rect.top - y) / scale }));
  }

  function mount(el) {
    canvas = h('canvas', { role: 'img', dir: 'ltr', onpointerdown: pointer,
      onpointermove: pointer, onpointerup: pointer, onpointercancel: pointer });
    top = h('header');
    panel = h('aside');
    controls = h('div', { class: 'vx-sim-controls', hidden: figure });
    assumptions = h('details');
    errors = h('div', { class: 'vx-sim-errors' });
    root = h('section', { class: 'vx-scroll-stage vx-code-stage vx-sim' }, top,
      h('div', { class: 'vx-sim-body' }, h('div', { class: 'vx-sim-world' }, canvas, errors), panel),
      controls, assumptions);
    el.replaceChildren(root);
    labels();
    observer = observeStage(host, canvas, sync);
    off = on(canvas.ownerDocument, 'visibilitychange', () => { if (canvas.ownerDocument.hidden) pause(); });
    if (!figure) keys = on(el, 'keydown', createKeys({
      playPause: () => raf ? pause() : start(), next: continuous.step
    }, { single: false }).dispatch);
    unsubscribe = cursor.subscribe?.((next, old) => {
      if ((next.generation ?? 0) !== (old?.generation ?? 0)) open(!!raf);
      else sync();
    });
    open(false);
  }

  return {
    mount,
    update(changed) {
      if (changed.has('lang')) labels();
      if ((!unsubscribe && changed.has('inputs')) || changed.has('lang') || changed.has('theme') || changed.has('size')) sync();
    },
    // The current shell's transport accepts only cursors with beats.
    player: () => figure || host.actions.setAlgorithmValues ? null : continuous,
    continuous: () => figure ? null : continuous,
    inputs: () => ({ list: def.params ?? [], presets: def.presets, apply: 'live' }),
    panels: () => [{ id: 'readouts', tab: 'step', order: 10, title: t('simulation.readouts'),
      render(el) { const update = readouts(el, host); if (frame) update(frame, history, slow); } }],
    exportImage: () => new Promise(resolve => canvas.toBlob(resolve)),
    reveal: () => null, focus() {},
    selfCheck: () => host.checkDom(root),
    unmount() {
      revision++;
      opening?.abort();
      pause();
      unsubscribe?.();
      observer();
      off();
      keys?.();
      if (session) sandbox.close(session);
      session = null;
      fault = null;
    }
  };
}

export const view = { type: 'simulation', create };
