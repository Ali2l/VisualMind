import { h, icon, on } from '../core/dom.js';
import { cursorAt, inputCursors, beatItems } from '../core/cursors.js';
import { speeds } from '../core/playback.js';
import { beatOfStep, expandScenario } from '../shared/flow.js';
import { defaultStatus, effectiveBasis } from '../shared/evidence.js';
import { dataText, renderLabel } from '../core/rich.js';
import { statusBadge } from './status.js';
import { button } from './topbar.js';

function marks(player, cursor, pending, ctx) {
  const ticks = h('div', { class: 'vx-ticks', 'aria-hidden': true });
  const scenario = cursor.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const failure = scenario?.failure?.step;
  const pin = failure && beatOfStep(cursor.resolution, expandScenario(cursor.flow, scenario.id), failure);
  const fork = player.fork ?? player.diverge;
  let last, run, size;
  for (const [n, mark] of player.marks.entries()) {
    const outcome = pending && n > player.pos ? 'neutral' :
      fork !== null ? n < fork ? 'neutral' : scenario?.outcome ?? mark.outcome : mark.outcome;
    if (player.count > 60 && outcome === last) {
      run.style.flexGrow = String(++size);
    } else {
      run = h('span', { class: player.count > 60 ? 'vx-run' : 'vx-tick', dataset: { vxOutcome: outcome } },
        outcome === 'retry' && player.count <= 60 && icon('retry'));
      size = 1;
      last = outcome;
      ticks.append(run);
    }
  }
  function marker(index, name, title) {
    if (index == null || index < 0) return;
    const percent = Math.min(100, (index + 0.5) * 100 / player.count);
    ticks.append(h('span', { class: 'vx-marker', title, style: { insetInlineStart: percent + '%' },
      dataset: { vxMark: name } }, icon(name)));
  }
  marker(pin, 'failure-pin', ctx.t('failure.point'));
  marker(fork, 'fork', ctx.t(player.fork === null ? 'strip.diverge' : 'caption.fork', { k: fork }));
  return ticks;
}

function scrubber(ui) {
  let frame, hold;
  const slider = h('input', { type: 'range', dir: 'ltr', dataset: { vxAction: 'seek' } });
  const bubble = h('output', { class: 'vx-bubble', hidden: true });
  const track = h('div', { class: 'vx-track' }, slider, bubble);
  function preview() {
    const player = ui.stage.player();
    const pos = slider.valueAsNumber;
    const label = player.marks[pos]?.label ?? '';
    const sample = [...label].slice(0, 18).join('');
    bubble.replaceChildren((pos + 1) + ' · ', cursorAt(ui.get())?.untrusted ? dataText(sample, ui.ctx) : sample);
  }
  on(slider, 'input', () => {
    if (!bubble.hidden) preview();
    if (!frame) frame = requestAnimationFrame(() => {
      frame = null;
      if (slider.isConnected) ui.actions.seek(slider.valueAsNumber);
    });
  });
  on(slider, 'pointerdown', () => {
    if (!ui.phone) return;
    hold = setTimeout(() => {
      track.classList.add('vx-holding');
      bubble.hidden = false;
      preview();
    }, 300);
  });
  function release() {
    clearTimeout(hold);
    track.classList.remove('vx-holding');
    bubble.hidden = true;
  }
  on(slider, 'pointerup', release);
  on(slider, 'pointercancel', release);
  on(slider, 'blur', release);
  return {
    track,
    sync(player, state, rebuild) {
      slider.min = String(player.minPos);
      slider.max = String(player.count - 1);
      slider.disabled = player.count - 1 <= player.minPos;
      if (!frame) slider.value = String(player.pos);
      slider.setAttribute('aria-label', ui.ctx.t('play.steps'));
      slider.setAttribute('aria-valuetext', player.pos + 1 + ' / ' + player.count);
      track.style.setProperty('--progress', (player.pos + 1) * 100 / player.count + '%');
      if (rebuild || state.pending) {
        track.querySelector('.vx-ticks')?.remove();
        track.prepend(marks(player, cursorAt(state), state.pending, ui.ctx));
      }
    }
  };
}

/** Preserve the native range control and its pointer capture across seeks.
 * @param {HTMLElement} bar @param {object} ui */
export function createTransport(bar, ui) {
  const { actions, ctx } = ui;
  const { t } = ctx;
  const track = scrubber(ui);
  const row = h('div', { class: 'vx-transport', dir: 'ltr' });
  const group = h('div', { class: 'vx-transport-group' });
  const options = h('div', { class: 'vx-menu vx-options' });
  const control = (name, fn) => button(name, t('play.' + name), fn, {}, icon(name));
  const prev = control('prev', actions.prev);
  const play = control('play', actions.playPause);
  const next = control('next', actions.next);
  const counter = button('steps', t('play.steps'), actions.steps, { class: 'vx-button vx-counter', dir: 'ltr' });
  const open = control('options', actions.options);
  const restart = control('restart', actions.restart);
  const speed = h('select', { dir: 'ltr', dataset: { vxAction: 'speed' },
    onchange: event => actions.setSpeed(Number(event.target.value)) },
  ...speeds.map(x => h('option', { value: x }, x + '×')));
  const predict = button('predict', t('play.predict'), () => actions.setPredict(!ui.get().predict));
  group.append(prev, play, next);
  row.append(open, group, track.track, counter, speed, options);
  bar.append(row);

  return function update(state, player, rebuild) {
    bar.hidden = !player;
    if (!player) return;
    if (rebuild) {
      if (ui.phone) {
        options.replaceChildren(restart, predict);
      } else {
        row.prepend(restart);
        group.after(predict);
      }
      for (const el of [prev, next, open, restart, counter, speed, predict]) {
        const label = t('play.' + el.dataset.vxAction);
        el.setAttribute('aria-label', label);
        el.title = label;
      }
      predict.textContent = t('play.predict');
      predict.hidden = state.paneKeys.length > 0 || !cursorAt(state)?.resolution?.steps.some(s =>
        s.predict || s.decision?.options?.length);
    }
    options.hidden = !ui.phone || !ui.options;
    open.hidden = !ui.phone;
    open.setAttribute('aria-expanded', String(ui.options));
    const single = player.count - 1 <= player.minPos;
    prev.disabled = player.pos === player.minPos;
    const end = player.pos === player.count - 1;
    next.disabled = end || Boolean(state.pending);
    play.disabled = single || Boolean(state.pending);
    restart.disabled = speed.disabled = single;
    const kind = state.playing ? 'pause' : end ? 'replay' : 'play';
    play.title = t('play.' + kind);
    play.setAttribute('aria-label', play.title);
    play.dataset.vxAction = kind;
    play.replaceChildren(icon(kind));
    predict.setAttribute('aria-pressed', String(state.predict));
    speed.value = String(state.speed);
    counter.textContent = player.pos + 1 + ' / ' + player.count;
    track.sync(player, state, rebuild);
  };
}

function rowContent(cursor, b, state, ctx) {
  const scenario = cursor.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const view = state.doc.views.find(v => v.id === state.viewId);
  const basis = effectiveBasis(state.doc, { view, flow: cursor.flow, scenario });
  return beatItems(cursor, b).map(item => h('span', { class: 'vx-step-label' },
    icon(item.outcome ?? 'ok'), dataText(ctx.tx(item.label ?? item.title ?? item.text ?? item.event ?? '').s, ctx),
    item.status && item.status !== defaultStatus(basis, true) && statusBadge(item.status, ctx, item.refs)));
}

/** @param {object} state @param {object} player @param {object} ui */
export function stepsList(state, player, { ctx, actions }) {
  const panes = inputCursors(state);
  const cursor = panes[0];
  const scenario = cursor.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const list = h('div', { class: 'vx-step-list' });
  const content = h('section', null, h('h2', null, cursor.flow?.title && renderLabel(cursor.flow.title, ctx),
    scenario && ' · ', scenario && renderLabel(scenario.title, ctx)), list);
  const off = new Map();
  if (cursor.resolution?.off.length) {
    const raw = expandScenario(cursor.flow, scenario.id).steps;
    for (const step of cursor.resolution.off) {
      const pos = cursor.resolution.beatOf[step.after] ?? -1;
      if (!off.has(pos)) off.set(pos, []);
      off.get(pos).push(raw.find(s => s.id === step.id));
    }
  }
  function omitted(b) {
    for (const step of off.get(b) ?? []) list.append(h('div', { class: 'vx-off' },
      ctx.t('stepslist.off'), ' ', h('code', { dir: 'ltr' }, step.when)));
  }
  const windowed = player.count > 200;
  const height = 52;
  let start;
  function draw(center) {
    const from = windowed ? Math.max(0, center - 40) : 0;
    if (start === from) return;
    start = from;
    const to = windowed ? Math.min(player.count, center + 41) : player.count;
    list.replaceChildren();
    list.style.paddingBlock = (from * height) + 'px ' + ((player.count - to) * height) + 'px';
    if (!from) omitted(-1);
    for (let b = from; b < to; b++) {
      const hidden = state.pending && b > player.pos;
      const cells = hidden ? ['—'] : panes.flatMap(c => rowContent(c, b, state, ctx));
      const labels = h('span', { class: 'vx-step-labels' }, ...cells);
      const row = button('seek-step', (b + 1) + ' ' + labels.textContent, () => {
        actions.setOverlay(null);
        player.seek(b);
      }, { 'aria-current': b === player.pos ? 'step' : 'false', disabled: hidden,
        dataset: { vxAction: 'seek-step', vxStep: b, vxActive: b === player.pos, vxDone: b < player.pos } },
      h('bdi', { dir: 'ltr' }, b + 1), labels);
      if (windowed) row.style.blockSize = height + 'px';
      list.append(row);
      omitted(b);
    }
  }
  draw(Math.max(0, player.pos));
  if (windowed) on(list, 'scroll', () => draw(Math.floor(list.scrollTop / height)));
  requestAnimationFrame(() => list.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'center' }));
  return content;
}
