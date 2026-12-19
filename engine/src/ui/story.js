import { h, icon, on } from '../core/dom.js';
import { renderLabel, renderRich } from '../core/rich.js';
import { beatItems, cursorAt, inputCursors } from '../core/cursors.js';
import { button } from './topbar.js';
import { caption, narration, note } from './caption.js';
import { predictionCard, tourCard } from './tour.js';

function stepCard(state, ui, sources, pos, count) {
  const { ctx, actions } = ui;
  const index = pos + 1;
  const seek = () => actions.seek(pos);
  const kind = sources.length === 1 && sources[0].cursor.kind;
  const unit = kind === 'timeline' ? 'moment' : kind === 'data' ? 'stage' : 'step';
  const counter = ctx.t('counter.' + unit, { i: index, n: count });
  const dot = button('read', counter, seek, {
    class: 'vx-dot', dir: 'ltr', dataset: { vxAction: 'read', vxBeat: pos }
  }, String(index).padStart(2, '0'));
  const card = h('article', { class: 'vx-step-card', dataset: { vxCard: pos },
    onclick(event) {
      if (event.target.closest('button, a, input, select, summary') || document.getSelection()?.toString()) return;
      seek();
    }
  }, dot);
  let failure = false;
  for (const { cursor, source } of sources) {
    const items = beatItems(cursor, pos);
    if (!items.length) continue;
    if (items.some(item => item.outcome === 'error' ||
        (item.id && item.id === source.scenario?.failure?.step))) failure = true;
    if (sources.length > 1) card.append(h('strong', null,
      renderLabel(source.scenario?.title ?? cursor.view.title, ctx)));
    card.append(caption(state, { ...cursor, pos }, ui, source, true));
  }
  if (failure) {
    card.dataset.vxFailure = 'true';
    dot.append(icon('failure-pin'));
    dot.setAttribute('aria-label', counter + ' · ' + ctx.t('failure.point'));
  }
  return card;
}

// The document is the scroll container. A seek can change the playhead even
// if the stage itself is scrolled or zoomed independently.
export function createStory(root, work, figure, list, ui) {
  const { ctx, actions, get, header } = ui;
  let cards = [], active = -1, ownScroll, savedScroll, guided, question;
  const hint = h('div', { class: 'vx-caption-note' });
  function offset() {
    return header.offsetHeight + (ui.phone && work.classList.contains('vx-reading') ? figure.offsetHeight : 0);
  }
  function show(el = work) {
    const inset = el === work ? header.offsetHeight : offset();
    const top = scrollY + el.getBoundingClientRect().top - inset;
    scrollToOffset(top);
  }
  function scrollToOffset(top) {
    window.scrollTo({ top, behavior: 'instant' });
    // Read the actual clamped and pixel-rounded result. A subsequent scroll
    // to any other offset belongs to the reader, even within the same frame.
    ownScroll = scrollY;
  }
  function read() {
    const expected = ownScroll;
    ownScroll = undefined;
    if (scrollY === expected || tabbing || savedScroll != null) return;
    const state = get();
    if (state.overlay) return;
    if (!cards.length || state.tour || state.pending) {
      if (state.playing) actions.interrupt();
      return;
    }
    const start = offset();
    const zone = start + Math.max(0, innerHeight - start) * .35;
    let lo = 0, hi = cards.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cards[mid].getBoundingClientRect().top <= zone) lo = mid + 1;
      else hi = mid;
    }
    if (lo && lo - 1 !== active) actions.read(lo - 1);
    else if (state.playing) actions.interrupt();
  }
  // Native focus scrolling must not move the playhead or replace the
  // controls a keyboard reader is moving through.
  let tabbing = false;
  on(document, 'keydown', event => {
    if (event.code !== 'Tab') return;
    tabbing = true;
    requestAnimationFrame(() => { tabbing = false; });
  }, true);
  on(window, 'scroll', read, { passive: true });
  function size() {
    root.style.setProperty('--header-height', header.offsetHeight + 'px');
  }
  const sizes = new ResizeObserver(size);
  sizes.observe(header);

  function render(state, player) {
    cards = [];
    active = -1;
    guided = question = null;
    list.replaceChildren();
    if (player && !state.tour) {
      const sources = inputCursors(state).map(cursor => ({ cursor, source: narration(state, cursor) }));
      const count = state.pending ? player.pos + 1 : player.count;
      for (let pos = 0; pos < count; pos++) cards.push(stepCard(state, ui, sources, pos, player.count));
      list.append(...cards);
    }
    if (state.doc.meta.summary && !state.tour && !state.pending) {
      list.append(h('section', { class: 'vx-ending' }, h('strong', { class: 'vx-eyebrow' },
        icon('model'), ctx.t('tone.model')), renderRich(state.doc.meta.summary, ctx)));
    }
  }

  function update(state, old, name, player, rebuild) {
    const cursor = cursorAt(state);
    const pos = player?.pos ?? -1;
    if (rebuild) {
      size();
      render(state, player);
    }
    if (state.tour) {
      if (!guided || state.tour !== old?.tour || old.pending !== state.pending) {
        guided = tourCard(state, ui);
        list.replaceChildren(guided);
      }
    } else {
      if (pos !== active) {
        const start = Math.max(0, Math.min(active, pos));
        const end = Math.min(cards.length - 1, Math.max(active, pos));
        for (let i = start; i <= end; i++) {
          const card = cards[i];
          card.classList.toggle('vx-past', i < pos);
          if (i === pos) card.setAttribute('aria-current', 'step');
          else card.removeAttribute('aria-current');
        }
        active = pos;
      }
      const message = cursor && !state.paneKeys.length && note(state, cursor, beatItems(cursor), ctx);
      hint.textContent = message || '';
      if (message) (cards[pos] ?? list).prepend(hint);
      else hint.remove();
      if (rebuild || old.feedback !== state.feedback) {
        question?.remove();
        question = null;
        if (state.pending || state.feedback) {
          question = predictionCard(state, cursor, ui);
          if (state.pending) list.append(question);
          else cards[pos]?.prepend(question);
        }
      }
    }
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
        (name === 'pickScenario' && cursor?.scenarioId !== cursorAt(old)?.scenarioId)) {
      show(guided ?? (state.pending ? question : cards[pos]) ?? work);
    } else if (rebuild) {
      // A shorter scenario can clamp the document offset during layout.
      ownScroll = scrollY;
    }
  }
  return { update, show, saveScroll() { savedScroll ??= scrollY; } };
}
