import { h, icon, on } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { beatItems, cursorAt, inputCursors } from '../core/cursors.js';
import { button } from './topbar.js';
import { caption, narration, note, stepTitles } from './caption.js';
import { predictionCard, tourCard } from './tour.js';

function stepCard(ui, sources, pos, count) {
  const { ctx, actions } = ui;
  const kind = sources.length === 1 && sources[0].cursor.kind;
  const unit = kind === 'timeline' ? 'moment' : kind === 'data' ? 'stage' : 'step';
  const counter = ctx.t('counter.' + unit, { i: pos + 1, n: count });
  const names = h('span', { class: 'vx-step-name' });
  const titles = new Set();
  const dot = h('span', { class: 'vx-dot', dir: 'ltr' });
  let failure = false;
  for (const { cursor, source } of sources) {
    const items = beatItems(cursor, pos);
    if (!items.length) continue;
    if (items.some(item => item.outcome === 'error' ||
        (item.id && item.id === source.scenario?.failure?.step))) failure = true;
    for (const title of stepTitles({ ...cursor, pos }, source, ctx)) {
      const text = title.querySelector('bdi[lang]:not([aria-hidden])')?.textContent ?? title.textContent;
      if (titles.has(text)) continue;
      if (titles.size) names.append(' + ');
      titles.add(text);
      names.append(title);
    }
  }
  const name = [counter, ...titles].join(' · ');
  const seek = () => actions.seek(pos);
  const head = button('read', name, seek, {
    class: 'vx-step-head', dataset: { vxAction: 'read', vxBeat: pos }
  }, dot, names);
  const card = h('article', { class: 'vx-step-card', dataset: { vxCard: pos },
    onclick(event) {
      if (event.target.closest('button, a, input, select, summary') || document.getSelection()?.toString()) return;
      seek();
    }
  }, h('h2', null, head));

  function set(active) {
    const failed = failure && pos <= active;
    const done = pos < active;
    card.classList.toggle('vx-past', done);
    card.classList.toggle('vx-adjacent', Math.abs(pos - active) === 1 || active === -1 && pos === 1);
    card.dataset.vxFailure = String(failed);
    head.setAttribute('aria-expanded', String(active === pos));
    head.setAttribute('aria-label', name + (failed ? ' · ' + ctx.t('failure.point') : done ? ' · ' + ctx.t('story.complete') : ''));
    dot.replaceChildren(failed ? icon('cross') : done ? icon('check') : String(pos + 1));
    if (active !== pos) {
      card.removeAttribute('aria-current');
      card.querySelector('.vx-step-body')?.remove();
      return;
    }
    card.setAttribute('aria-current', 'step');
    const body = h('div', { class: 'vx-step-body' });
    for (const { cursor, source } of sources) {
      if (!beatItems(cursor, pos).length) continue;
      if (sources.length > 1) body.append(h('strong', null, renderLabel(source.scenario?.title ?? cursor.view.title, ctx)));
      body.append(caption(ui.get(), { ...cursor, pos }, ui, source, true));
    }
    card.append(body);
  }
  return { card, set };
}

// The document is the track. Opening a card changes only the list's internal
// scroll offset. A flow's initial position (-1) has its own stop.
const stride = 144;
export function createStory(root, run, list, ui) {
  const { ctx, actions, get, header, intro, evidence } = ui;
  let rows = [], active, player, question, guided, invitation;
  let ownScroll, savedScroll, tabbing, resizeFrame;
  let width, height, introHeight = 0;
  const hint = h('div', { class: 'vx-caption-note' });
  const viewportChanged = () => width !== innerWidth || height !== innerHeight;
  const target = () => introHeight + (player ? (player.pos - player.minPos) * stride : 0);
  function placeEvidence() {
    // Keep a single label in sight after the heading scrolls under the bar.
    const heading = intro.querySelector('.vx-heading');
    const pinned = ui.phone || scrollY > heading.offsetHeight + 16;
    const slot = pinned ? header.querySelector('.vx-title') : heading;
    if (slot === evidence.parentElement) return;
    if (evidence.parentElement === heading && pinned && !ui.phone) {
      heading.style.minHeight = heading.offsetHeight + 'px';
    } else heading.style.minHeight = '';
    slot.append(evidence);
  }
  function visibleIntro() {
    placeEvidence();
    const visible = Math.max(0, introHeight - Math.max(0, scrollY));
    root.style.setProperty('--intro-visible', visible + 'px');
  }
  function measure() {
    width = innerWidth;
    height = innerHeight;
    root.style.setProperty('--screen', height + 'px');
    root.style.setProperty('--stage-height', Math.round(height * .4) + 'px');
    placeEvidence();
    introHeight = intro.offsetHeight;
    run.style.height = player ? height - header.offsetHeight + (player.count - 1 - player.minPos) * stride + 'px' : '';
    visibleIntro();
  }
  function fit(reset = false) {
    const row = guided || (get().pending && question) || rows[active]?.card || invitation;
    if (!row?.offsetHeight || !list.clientHeight || !list.clientWidth) return;
    if (ui.phone && height > 520) {
      // Keep short beats spacious. Borrow height from the figure for a
      // longer card, leaving the rail scrollable beyond that limit.
      const figure = run.querySelector('.vx-figure');
      const body = row.querySelector(':scope > .vx-action-body');
      const available = figure.offsetHeight + list.clientHeight - 8;
      const room = available - row.offsetHeight - (body ? body.scrollHeight - body.clientHeight : 0);
      // On short screens reserve the footer and at least one line of text.
      const minimum = body ? Math.min(height * .34, available - (row.offsetHeight - body.clientHeight) - 36) : height * .34;
      const desired = Math.round(Math.max(0, minimum, Math.min(height * .4, room)));
      if (figure.offsetHeight !== desired) root.style.setProperty('--stage-height', desired + 'px');
    }
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    const spare = list.clientHeight - row.offsetHeight;
    list.style.overflowY = ui.phone || spare < 0 || guided || question ? 'auto' : 'hidden';
    if (reset || !ui.phone) list.scrollTop = Math.max(0, top - Math.max(4, spare / 2));
  }
  function reachedEnd() {
    if (!player && !get().tour && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) ui.complete();
  }
  function scrollToOffset(top) {
    window.scrollTo({ top, behavior: 'instant' });
    ownScroll = scrollY;
    visibleIntro();
    fit(true);
  }
  function show() {
    scrollToOffset(target());
    reachedEnd();
  }

  function resize() {
    if (resizeFrame != null) return;
    resizeFrame = requestAnimationFrame(() => {
      const y = scrollY;
      const inIntro = player && player.pos === player.minPos && y < introHeight;
      measure();
      if (player) scrollToOffset(inIntro ? Math.min(y, introHeight) : target());
      resizeFrame = null;
    });
  }
  function read() {
    // Some engines clamp scrollY on the old track before firing resize.
    if (viewportChanged() || intro.offsetHeight !== introHeight) resize();
    if (resizeFrame != null) return;
    visibleIntro();
    const expected = ownScroll;
    ownScroll = undefined;
    if (scrollY === expected || tabbing || savedScroll != null) return;
    const state = get();
    if (state.overlay) return;
    reachedEnd();
    if (player && !state.tour && !state.pending) {
      const index = player.minPos + Math.round((scrollY - introHeight) / stride);
      const pos = Math.max(player.minPos, Math.min(player.count - 1, index));
      if (pos !== player.pos) return actions.read(pos);
    }
    if (state.playing) actions.interrupt();
  }
  on(document, 'keydown', event => {
    if (event.code !== 'Tab') return;
    tabbing = true;
    requestAnimationFrame(() => { tabbing = false; });
  }, true);
  on(window, 'scroll', read, { passive: true });
  on(window, 'resize', () => { if (viewportChanged()) resize(); });
  new ResizeObserver(() => { if (intro.offsetHeight !== introHeight) resize(); }).observe(intro);
  let fitFrame;
  const listObserver = new ResizeObserver(() => {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => fit(true));
  });
  listObserver.observe(list);

  function render(state) {
    rows = [];
    active = undefined;
    guided = question = invitation = null;
    list.replaceChildren();
    if (!player || state.tour) return;
    const sources = inputCursors(state).map(cursor => ({ cursor, source: narration(state, cursor) }));
    const count = state.pending ? player.pos + 1 : player.count;
    if (player.minPos < 0 && sources[0]?.source.scenario) {
      invitation = caption(state, { ...sources[0].cursor, pos: -1 }, ui, sources[0].source);
      invitation.classList.add('vx-invite');
      list.append(invitation);
    }
    for (let pos = 0; pos < count; pos++) {
      const row = stepCard(ui, sources, pos, player.count);
      row.set(player.pos);
      rows.push(row);
      list.append(row.card);
    }
  }

  function update(state, old, name, nextPlayer, rebuild) {
    const cursor = cursorAt(state);
    const wasIntro = scrollY < introHeight;
    player = nextPlayer;
    const pos = player?.pos ?? -1;
    if (rebuild) render(state);
    const moved = active !== pos;
    if (state.tour) {
      if (!guided || state.tour !== old?.tour || old.pending !== state.pending) {
        guided = tourCard(state, ui);
        list.replaceChildren(guided);
        list.scrollTop = 0;
      }
    } else if (player) {
      if (moved && !rebuild) {
        for (let i = Math.max(0, Math.min(active, pos) - 1); i <= Math.min(rows.length - 1, Math.max(active, pos) + 1); i++) {
          rows[i].set(pos);
        }
      }
      if (invitation) invitation.hidden = pos >= 0 || !!state.pending;
      const message = cursor && !state.paneKeys.length && note(state, cursor, beatItems(cursor), ctx);
      hint.textContent = message || '';
      if (message) (rows[pos]?.card ?? invitation ?? list).prepend(hint);
      else hint.remove();
      if (rebuild || old.feedback !== state.feedback) {
        question?.remove();
        question = null;
        if (state.pending || state.feedback) {
          question = predictionCard(state, cursor, ui);
          if (state.pending) list.append(question);
          else rows[pos]?.card.querySelector('.vx-step-body')?.prepend(question);
        }
      }
      if (pos === player.count - 1 && name !== 'visit') ui.complete();
    }
    if (moved || rebuild) ui.motion.cancel(list);
    const body = moved && !rebuild && rows[pos]?.card.querySelector('.vx-step-body');
    if (body) {
      const update = t => {
        body.style.opacity = t === 1 ? '' : String(.5 + .5 * t);
        body.style.transform = t === 1 ? '' : 'translateY(' + (1 - t) * 6 + 'px)';
      };
      update(0);
      ui.motion.tween({ scope: list, ms: 360, update });
    }
    active = pos;
    if (rebuild || viewportChanged()) measure();
    else placeEvidence();
    if (name === 'restore' && savedScroll != null) {
      scrollToOffset(savedScroll);
      savedScroll = undefined;
      return;
    }
    const bootLink = name === 'boot' && (state.tour || state.selection || /(?:#|&)(?:v|i|sc)=/.test(location.hash));
    const navigation = (name === 'showEntity' && old.viewId !== state.viewId) ||
      ['go', 'level', 'applyHash', 'compareWith', 'closeSplit', 'tourGo', 'tourStart',
        'tourNext', 'tourExit', 'startPlayback', 'seekStep'].includes(name);
    const follow = ['seek', 'prev', 'next', 'play', 'advance', 'restart', 'answerPrediction'].includes(name);
    if (bootLink || navigation || follow || (name === 'traceReady' && cursorAt(old)?.requested != null) ||
        (name === 'pickScenario' && cursor?.scenarioId !== cursorAt(old)?.scenarioId) ||
        (rebuild && player && old && !wasIntro && name !== 'visit')) show();
    else {
      if (rebuild) ownScroll = scrollY;
      if (moved || rebuild || old?.paused !== state.paused) fit(true);
    }
  }
  return { update, show, saveScroll() { savedScroll ??= scrollY; } };
}
