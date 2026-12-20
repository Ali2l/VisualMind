import { h, icon, on } from '../core/dom.js';
import { createI18n } from '../core/i18n.js';
import { renderRich, dataText, plainText } from '../core/rich.js';
import { applyTheme } from '../core/theme.js';
import { createKeys } from '../core/keys.js';
import { createHistory } from '../core/hash.js';
import { themes } from '../core/prefs.js';
import { cursorAt, inputCursors, beatItems, playerFor } from '../core/cursors.js';
import { createActions } from '../core/actions.js';
import { createPlayback } from '../core/playback.js';
import { liveRegion, saveFocus } from '../core/a11y.js';
import { strings } from './strings.js';
import { button, topbar, chapters, frameChapter } from './topbar.js';
import { effectiveBasis, defaultStatus, evidenceCounts } from '../shared/evidence.js';
import { statusBadge } from './status.js';
import { landing, startActions } from './landing.js';
import { createStory } from './story.js';
import { createStage } from './stage.js';
import { legend } from './legend.js';
import { caption } from './caption.js';
import { storySetup } from './story-setup.js';
import { createTransport, stepsList } from './playback.js';
import { renderCode } from './code-view.js';
import { createDetails } from './details.js';
import { describeItem } from './tab-item.js';
import { search } from './search.js';
import { help } from './help.js';
import { exportMenu } from './export.js';
import { resumeTour } from './tour.js';
import { createWhatIf } from './whatif.js';

function dictionary(views) {
  const tables = { ar: Object.create(null), en: Object.create(null) };
  for (const lang of ['ar', 'en']) {
    Object.assign(tables[lang], strings[lang]);
    for (const [name, entry] of Object.entries(views)) {
      for (const [key, value] of Object.entries(entry.strings?.[lang] ?? {})) tables[lang][name + '.' + key] = value;
    }
  }
  return tables;
}

function preserveFocus(root, render) {
  const active = document.activeElement;
  const action = active?.dataset.vxAction;
  const controls = () => [...root.querySelectorAll('[data-vx-action]')].filter(el => el.dataset.vxAction === action);
  const index = action ? controls().indexOf(active) : -1;
  render();
  if (index < 0 || active.isConnected || document.activeElement !== document.body) return;
  const replacement = controls()[index];
  replacement?.focus({ preventScroll: true });
  if (active.selectionStart != null && replacement?.setSelectionRange) {
    replacement.setSelectionRange(active.selectionStart, active.selectionEnd);
  }
}

function shortcuts(ui) {
  const { actions, get } = ui;
  function walk(offset) {
    const state = get();
    const views = state.doc.views.filter(v => !v.hidden);
    const index = views.findIndex(v => v.id === state.viewId);
    return actions.go(views[index + offset]?.id);
  }
  const keymap = {
    playPause: actions.playPause, next: actions.next, prev: actions.prev, restart: actions.restart,
    level: actions.level, prevView: () => walk(-1), nextView: () => walk(1),
    language: ui.language, theme: ui.theme, closeOverlay: ui.close,
    search: () => ui.openOverlay('search'), help: () => ui.openOverlay('help'),
    closeSplit: actions.closeSplit, clearSelection: () => get().selection ? actions.clearSelection() : false,
    tourExit: () => get().tour ? actions.tourExit() : false,
    nextStop: actions.tourNext, prevStop: () => actions.tourGo(get().tour.stop - 1),
    tour: ui.startTour
  };
  for (const name of ['fit', 'zoomIn', 'zoomOut']) keymap[name] = () => {
    if (!ui.stage.supports(name)) return false;
    actions.interrupt();
    ui.stage.invoke(name);
  };
  return createKeys(keymap, { single: get().keys, guided: () => Boolean(get().tour) });
}

// View instances read these live values when drawing selection, sequence
// masks and playback effects. The registry itself is shared with figures.
function shellViews(views, get, ctx, errors) {
  const result = Object.create(null);
  for (const [type, entry] of Object.entries(views)) {
    result[type] = { ...entry, view: { create(host) {
      return entry.view.create({ ...host, fmt: ctx.fmt, errors,
        actions: { ...host.actions, openView: ctx.actions.openView, showTerm: ctx.actions.showTerm,
          openSource: ctx.actions.openSource, seekStep: ctx.actions.seekStep },
        get speed() { return get().speed; },
        get selection() { return get().selection; },
        get pendingPrediction() { return Boolean(get().pending); }
      });
    } } };
  }
  return result;
}

/** @param {HTMLElement} root @param {object} store @param {object} runtime */
export function mountShell(root, store, runtime) {
  const { get } = store;
  const { doc } = get();
  const { prefs, errors, motion } = runtime;
  const phone = matchMedia('(width < 760px)');
  const wide = matchMedia('(width >= 1200px)');
  const multiple = doc.views.filter(v => !v.hidden).length > 1;
  const sidebar = h('aside', { class: 'vx-sidebar' });
  const finished = new Set();
  const header = h('div', { class: 'vx-header' });
  const intro = h('div', { class: 'vx-introduction' });
  const panel = h('div', { class: 'vx-settings' });
  const cards = h('div', { class: 'vx-rail' });
  const article = h('div', { class: 'vx-story' }, panel, cards);
  const stageEl = h('div', { class: 'vx-stage' });
  const evidence = h('div', { class: 'vx-evidence' });
  const step = button('step-details', '', () => {
    close();
    actions.openDetails('step');
  }, { 'aria-haspopup': 'dialog' });
  const bar = h('div', { class: 'vx-controls', dir: 'ltr', dataset: { vxPlayback: '' } });
  const figure = h('section', { class: 'vx-figure' }, stageEl, bar);
  const work = h('section', { class: 'vx-work' }, article, figure);
  const run = h('div', { class: 'vx-run' }, work);
  const details = h('aside', { class: 'vx-details', role: 'dialog', hidden: true });
  const live = h('div', { class: 'vx-live' });
  const announce = liveRegion(live);
  const modal = h('dialog', { class: 'vx-dialog' });
  root.className = 'vx-shell';
  root.classList.toggle('vx-multiple', multiple);
  root.replaceChildren(header, ...(multiple ? [sidebar] : []), h('main', null, intro, run), details, live, modal);
  function navigation(state) {
    if (!multiple || !wide.matches) return sidebar.replaceChildren();
    const scroll = sidebar.querySelector('nav')?.scrollTop ?? 0;
    sidebar.replaceChildren(chapters(state, ui));
    sidebar.querySelector('nav').scrollTop = scroll;
    frameChapter(sidebar);
  }
  function complete() {
    const state = get();
    if (finished.has(state.viewId) || state.tour) return;
    finished.add(state.viewId);
    navigation(state);
  }
  const clock = createPlayback(key => actions.advance(key));
  const history = createHistory(store, hash => actions.applyHash(hash));
  const actions = createActions(store, commit);
  let booting = true;
  const whatif = createWhatIf(get, actions);
  const statuses = Object.keys(evidenceCounts(doc));
  const ctx = {
    get evidence() {
      const basis = this.basis;
      if (statuses.length === 1 && basis === effectiveBasis(doc)) return statuses[0];
      return defaultStatus(basis, false);
    },
    get basis() {
      const state = get();
      const view = doc.views.find(v => v.id === state.viewId);
      const cursor = cursorAt(state);
      const scenario = cursor?.flow?.scenarios.find(s => s.id === cursor.scenarioId);
      return effectiveBasis(doc, { view, flow: cursor?.flow, scenario });
    },
    doc, externalLinks: doc.rendered.externalLinks !== false, checks: prefs.checks,
    get lang() { return get().lang; }, get dir() { return get().lang === 'ar' ? 'rtl' : 'ltr'; },
    ...createI18n({ strings: dictionary(runtime.views), getLang: () => get().lang }),
    mountFigure: (el, id) => stage.mountFigure(el, id),
    actions: {
      openView(id) { leavePopup(); closeDetails(); actions.go(id); },
      select(sel) { leavePopup(); actions.showEntity({ id: sel.id, origin: 'auto' }); },
      pickScenario: (flow, scenario) => ctx.actions.seekStep(flow, scenario),
      seekStep(flow, scenario, step) { leavePopup(); closeDetails(); actions.seekStep({ flow, scenario, step }); },
      openSource: ref => popup(renderCode({ ref }, ctx), ctx.t('item.code')),
      showTerm(id) {
        const term = doc.glossary?.find(g => (g.id ?? g.term) === id);
        if (term) popup(h('section', null, h('h2', null, dataText(term.term, ctx)),
          term.aka && dataText(term.aka.join(' · '), ctx), renderRich(term.def, ctx)), term.term);
      }
    }
  };
  const stage = createStage(stageEl, store, { ...runtime, actions, ctx,
    views: shellViews(runtime.views, get, ctx, errors) });
  function playerForTransport() {
    const player = stage.player();
    if (!player?.count) return null;
    if (!get().pending) return player;
    return { ...player, marks: player.marks.map((mark, i) =>
      i > player.pos ? { label: '', outcome: 'neutral' } : mark) };
  }
  function stepsForOverlay(state, player) {
    // Conditional omissions after the playhead would reveal future conditions.
    if (!state.pending) return stepsList(state, player, ui);
    const cursors = new Map(state.cursors);
    for (const key of state.paneKeys.length ? state.paneKeys : [state.cursorKey]) {
      const cursor = cursors.get(key);
      const r = cursor.resolution;
      if (!r?.off.length) continue;
      const off = r.off.filter(step => (r.beatOf[step.after] ?? -1) < player.pos);
      cursors.set(key, { ...cursor, resolution: { ...r, off } });
    }
    return stepsList({ ...state, cursors }, player, ui);
  }
  const ui = {
    actions, get, ctx, stage, header, motion, panel, whatif, edit: whatif.edit, close,
    openPicker, closePicker, startTour, startActions, openOverlay, closeDetails, finished, complete, intro, evidence, showChapter: () => story.show(),
    get phone() { return phone.matches; },
    more: false, options: false,
    get inputsOpen() {
      const state = get();
      return state.overlay === 'inputs' || (state.disclosures[state.viewId] ??
        ['algorithm', 'simulation', 'chart'].includes(cursorAt(state)?.kind));
    },
    theme: () => actions.setTheme(themes[(themes.indexOf(get().theme) + 1) % themes.length]),
    language: () => actions.setLang(get().lang === 'ar' ? 'en' : 'ar')
  };
  function refresh() {
    preserveFocus(root, () => draw(get(), get(), 'ui'));
  }
  Object.assign(actions, {
    more() { ui.more = !ui.more; actions.interrupt(); refresh(); },
    options() { closeDetails(); ui.options = !ui.options; refresh(); },
    disclose(event) {
      if (event.currentTarget.getAttribute('aria-expanded') === 'true') actions.setInputsOpen(false);
      else showInputs();
    },
    openInputs() { story.show(); showInputs(); },
    steps() { openOverlay('steps'); },
    playPause() { return get().playing ? actions.pause() : actions.play(); }
  });
  const transport = createTransport(bar, { actions, ctx, panel, get, stage: { player: playerForTransport },
    get phone() { return phone.matches; }, get options() { return ui.options; } });
  const inspect = createDetails(details, ui);
  const story = createStory(root, run, cards, ui);
  const keys = shortcuts(ui);
  let restoreFocus;

  function showInputs() {
    if (ui.phone) return openOverlay('inputs');
    closeDetails();
    actions.setInputsOpen(true);
  }

  // A reset button, validation message or smaller viewport can make an
  // initially inline form too tall. Never open a modal just by loading a view.
  function fitInputs(requested, wasInline) {
    const fields = panel.querySelector('.vx-input-panel');
    if (!fields || fields.hidden || get().overlay) return;
    const rect = fields.getBoundingClientRect();
    // In a non-sticky view a reader can scroll past the form. Only check
    // its viewport position when opening it, not on an unrelated redraw.
    const inView = requested ? rect.top >= header.offsetHeight && rect.bottom <= innerHeight :
      rect.height <= innerHeight - header.offsetHeight;
    if (!ui.phone && panel.scrollHeight <= panel.clientHeight && panel.scrollWidth <= panel.clientWidth &&
        inView) return;
    if (requested || wasInline) return openOverlay('inputs');
    inputSize.disconnect();
    fields.hidden = true;
    panel.querySelector('[data-vx-action="inputs"]').setAttribute('aria-expanded', 'false');
  }
  const inputSize = new ResizeObserver(() => fitInputs(false, true));

  let picker;
  function openPicker(anchor, menu) {
    closePicker();
    picker = { anchor, menu };
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(innerWidth - 24, Math.max(rect.width, 320));
    menu.style.width = width + 'px';
    menu.style.left = Math.max(12, Math.min(innerWidth - width - 12,
      ctx.dir === 'rtl' ? rect.right - width : rect.left)) + 'px';
    menu.hidden = false;
    const above = rect.top - 20;
    const below = innerHeight - rect.bottom - 20;
    const flip = below < menu.scrollHeight && above > below;
    menu.style.maxHeight = Math.max(144, flip ? above : below) + 'px';
    menu.style.top = Math.max(12, Math.min(innerHeight - menu.offsetHeight - 12,
      flip ? rect.top - menu.offsetHeight - 8 : rect.bottom + 8)) + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    const selected = menu.querySelector('[aria-pressed="true"]');
    selected?.focus({ preventScroll: true });
    if (selected) menu.scrollTop = selected.offsetTop - menu.clientHeight / 2;
  }
  function closePicker(restore = false) {
    if (!picker) return false;
    const { anchor, menu } = picker;
    picker = null;
    menu.hidden = true;
    anchor.setAttribute('aria-expanded', 'false');
    if (restore) anchor.focus({ preventScroll: true });
    return true;
  }
  function outsidePicker(event) {
    if (picker && !picker.menu.contains(event.target) && !picker.anchor.contains(event.target)) closePicker();
  }
  on(document, 'click', outsidePicker, true);
  on(document, 'focusin', outsidePicker);
  on(window, 'scroll', () => closePicker(), { passive: true });
  on(window, 'resize', () => closePicker());

  function closeDetails() {
    return actions.closeDetails();
  }

  function openOverlay(name) {
    if (ui.more) {
      ui.more = false;
      refresh();
      header.querySelector('[data-vx-action="more"]').focus();
    }
    closeDetails();
    actions.setOverlay(name);
  }

  function startTour(fromStart) {
    if (ui.more) { ui.more = false; refresh(); }
    closeDetails();
    if (fromStart !== true && get().tour) return actions.tourExit();
    if (!get().stops.length) return false;
    if (fromStart !== true && get().lastTour?.stop > 1) return openOverlay('resume');
    return actions.tourStart();
  }

  function popup(content, label) {
    if (!modal.open) {
      restoreFocus = saveFocus(stageEl.firstElementChild);
      actions.interrupt();
    }
    const inputs = get().overlay === 'inputs';
    modal.classList.toggle('vx-sheet', inputs || ['chapters', 'intro'].includes(get().overlay));
    modal.classList.toggle('vx-setup', inputs);
    if (inputs) {
      const recap = document.activeElement?.matches('[data-vx-action="change-inputs"]');
      restoreFocus = () => {
        const source = recap && cards.querySelector('[data-vx-action="change-inputs"]');
        (source || panel.querySelector('[data-vx-action="inputs"]'))?.focus({ preventScroll: true });
      };
    }
    modal.setAttribute('aria-label', label);
    modal.replaceChildren(button('close', ctx.t('help.close'), close, {}, icon('close')), content);
    if (!modal.open) modal.showModal();
    (modal.querySelector('[type="search"]') ?? modal.firstElementChild).focus();
  }
  function leavePopup() {
    if (!modal.open) return;
    if (get().overlay) actions.setOverlay(null);
    else modal.close();
  }
  function close() {
    if (modal.open) {
      leavePopup();
      return true;
    } else if (ui.more) {
      ui.more = false;
      refresh();
      header.querySelector('[data-vx-action="more"]').focus();
      return true;
    }
    else if (closePicker(true)) return true;
    else if (ui.options) {
      ui.options = false;
      refresh();
      bar.querySelector('[data-vx-action="options"]').focus({ preventScroll: true });
      return true;
    }
    return get().details.open ? closeDetails() : false;
  }

  function draw(state, old, name) {
    const viewChanged = !old || old.viewId !== state.viewId || old.split !== state.split;
    const language = !old || old.lang !== state.lang;
    const theme = !old || old.theme !== state.theme;
    if (language) {
      document.documentElement.lang = state.lang;
      document.documentElement.dir = ctx.dir;
      document.title = ctx.tx(doc.meta.title).s;
    }
    if (theme) applyTheme(state.theme);
    const cursor = cursorAt(state);
    const playerChanged = viewChanged || Boolean(playerFor(state)) !== Boolean(playerFor(old));
    const path = playerChanged || language || name === 'restore' || inputCursors(state).some(c => {
      const before = old.cursors.get(c.key);
      return c.resolution !== before?.resolution || c.items !== before?.items || c.inputs !== before?.inputs;
    });
    const content = path || Boolean(state.tour) !== Boolean(old.tour) || old.pending !== state.pending;
    const inputSheet = state.overlay === 'inputs';
    const rebuild = content || theme || name === 'ui' || name === 'input' || name === 'resetInputs' ||
      inputSheet !== (old?.overlay === 'inputs') ||
      state.disclosures !== old.disclosures;
    const wasInline = rebuild && !viewChanged && !!panel.querySelector('.vx-input-panel:not([hidden])');
    if (viewChanged) {
      ui.options = false;
      ui.more = false;
    }
    if (language || theme) ui.more = false;
    if (language) {
      const open = intro.querySelector('details')?.open;
      intro.replaceChildren(landing(state, ui));
      if (open) intro.querySelector('details').open = true;
    }
    if (viewChanged || language || theme || name === 'ui' || Boolean(state.tour) !== Boolean(old.tour)) {
      header.replaceChildren(topbar(state, ui));
      navigation(state);
    }
    if (rebuild) {
      const badge = statusBadge(ctx.evidence, ctx);
      if (badge && ctx.basis) badge.title = ctx.t('basis.' + ctx.basis);
      evidence.replaceChildren(...(badge ? [badge] : []));
      closePicker();
      const panelScroll = panel.scrollTop;
      inputSize.disconnect();
      panel.replaceChildren(storySetup(state, ui));
      if (cursor?.kind !== 'algorithm') whatif.bindReset(panel);
      const fields = panel.querySelector('.vx-input-panel');
      if (fields && inputSheet) {
        // Keep the same dialog, scroll position and focus trap across edits.
        const previous = modal.querySelector('.vx-input-panel');
        if (old?.overlay === 'inputs' && previous) {
          const top = previous.querySelector('.vx-action-body').scrollTop;
          previous.replaceWith(fields);
          fields.querySelector('.vx-action-body').scrollTop = top;
        } else popup(h('section', null, h('h2', null, ctx.t('inputs.label')), fields), ctx.t('inputs.label'));
      } else if (fields) {
        inputSize.observe(panel);
        inputSize.observe(fields);
      }
      panel.scrollTop = name === 'setInputsOpen' || viewChanged ? 0 : panelScroll;
      step.title = ctx.t('story.step');
      step.setAttribute('aria-label', step.title);
      step.replaceChildren(icon('info'), step.title);
    }
    root.dataset.vxGuided = String(Boolean(state.tour));
    const reading = Boolean(playerFor(state));
    work.classList.toggle('vx-reading', reading);
    work.classList.toggle('vx-graph', doc.views.find(v => v.id === state.viewId).type === 'graph');
    work.classList.toggle('vx-prose', !playerFor(state) && doc.views.find(v => v.id === state.viewId).type === 'notes');
    stage.update(state, old, name === 'showEntity' ? 'select' : name);
    if (Boolean(state.pending) !== Boolean(old?.pending) && !viewChanged) {
      for (const pane of stage.panes()) pane.invoke('update', new Set(['focus']));
    }
    if (state.selection && name === 'seekStep') {
      for (const pane of stage.panes()) pane.invoke('reveal', state.selection.id);
    }
    const player = playerForTransport();
    transport(state, player, rebuild);
    const options = bar.querySelector('.vx-options');
    const tools = legend(state, ui);
    root.querySelector('.vx-view-options')?.remove();
    if (player) {
      options.dir = ctx.dir;
      if (step.parentElement !== options) options.append(step);
    }
    if (tools.childElementCount) (player ? options : header.querySelector('.vx-menu')).append(tools);
    if (state.pending) {
      for (const pin of bar.querySelectorAll('.vx-marker')) pin.hidden = true;
    }
    story.update(state, old, name, player, content);
    if (state.split) for (const pane of stage.panes()) {
      pane.caption.replaceChildren();
      if (!state.tour) pane.caption.append(caption(state, cursorAt(state, pane.key), ui));
    }
    if (player && !state.paneKeys.length && cursor.pos !== (old && cursorAt(old)?.pos) && name !== 'advance') {
      const label = beatItems(cursor).map(item => ctx.tx(item.label ?? item.title ?? item.text).s).join(' · ');
      const announcement = cursor.untrusted ? plainText(label, true) : label;
      announce((cursor.pos + 1) + ' / ' + player.count + ' ' + announcement, { playing: !!state.playing });
    }
    inspect(state, old, player);
    if (state.overlay !== old?.overlay) {
      switch (state.overlay) {
        case 'inputs': break;
        case 'chapters':
          popup(chapters(state, ui, true), ctx.t('story.chapters'));
          frameChapter(modal);
          modal.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
          break;
        case 'intro': popup(landing(state, ui), ctx.t('start.title')); break;
        case 'steps': if (player) popup(stepsForOverlay(state, player), ctx.t('play.steps')); break;
        case 'search': popup(search(ui), ctx.t('top.search')); break;
        case 'help': popup(help(ui), ctx.t('help.title')); break;
        case 'export': popup(exportMenu(ui), ctx.t('top.export')); break;
        case 'resume': popup(resumeTour(ui), ctx.t('top.tour')); break;
        default: if (modal.open) modal.close();
      }
    }
    keys.setSingle(state.keys);
    clock.sync(player, state);
    if (rebuild && !inputSheet) fitInputs(name === 'setInputsOpen', wasInline);
  }

  function commit(state, old, name) {
    if (booting) return;
    if (name === 'visit') story.saveScroll();
    const field = { setLang: 'lang', setTheme: 'theme', setPredict: 'predict', setKeys: 'keys' }[name];
    if (field) prefs.persist(field, state[field]);
    if (state.motion !== old?.motion) {
      root.dataset.vxMotion = state.motion;
      motion.setInstant(state.motion === 'instant');
    }
    if (state.cursorKey !== old?.cursorKey || name === 'applyHash' || name === 'restore') {
      whatif.clear();
    }
    for (const cursor of inputCursors(state)) {
      if (!cursor.resolution || cursor.resolution === old?.cursors.get(cursor.key)?.resolution) continue;
      for (const { code, path, message } of cursor.resolution.errors) errors.push({ source: 'template', code, path, message });
    }
    const draft = name === 'input' && inputCursors(state).every(c => c.inputs === old.cursors.get(c.key)?.inputs);
    if (draft && cursorAt(state)?.kind === 'flow' && document.activeElement?.dataset.vxInput) return;
    preserveFocus(root, () => draw(state, old, name));
    if (old && !draft && name !== 'restore') history(state, old, name);
  }

  on(document, 'keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    if (modal.open) {
      if (event.code === 'Escape') { event.preventDefault(); close(); }
      if (event.code === 'Tab') {
        const controls = [...modal.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href], summary')]
          .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
      return;
    }
    const menu = event.target.closest?.('.vx-menu');
    if (menu && ['ArrowDown', 'ArrowUp'].includes(event.code) && !event.target.matches('select,input')) {
      const items = [...menu.querySelectorAll('button:enabled')].filter(el => el.getClientRects().length);
      const next = items.indexOf(document.activeElement) + (event.code === 'ArrowDown' ? 1 : -1);
      items[(next + items.length) % items.length]?.focus();
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape' && get().details.open) {
      event.preventDefault();
      closeDetails();
      return;
    }
    keys.dispatch(event);
  });
  on(stageEl, 'click', event => {
    const control = event.target.closest('[data-vx-action]');
    if (control && !['entity', 'view', 'scenario', 'step', 'input'].includes(control.dataset.vxAction)) {
      actions.interrupt();
    }
  });
  on(document, 'visibilitychange', () => { if (document.hidden) actions.interrupt(); });
  on(modal, 'cancel', event => { event.preventDefault(); close(); });
  on(modal, 'close', () => {
    if (!modal.open) {
      modal.classList.remove('vx-setup');
      modal.replaceChildren();
      restoreFocus?.();
    }
  });
  on(document, 'click', event => {
    if (modal.open) return;
    if (get().details.open && !details.contains(event.target)) closeDetails();
    if (ui.more && !header.contains(event.target)) {
      ui.more = false;
      header.querySelector('.vx-menu').hidden = true;
      header.querySelector('[data-vx-action="more"]').setAttribute('aria-expanded', 'false');
    }
    if (ui.options && !event.target.closest('.vx-options, [data-vx-action="options"]')) {
      ui.options = false;
      bar.querySelector('.vx-options').hidden = true;
      bar.querySelector('[data-vx-action="options"]').setAttribute('aria-expanded', 'false');
    }
  }, true);
  on(root, 'click', event => {
    if (event.target.closest('[data-vx-action="graph-fit"]')) close();
  });
  on(phone, 'change', refresh);
  on(wide, 'change', () => {
    if (get().overlay === 'chapters') close();
    navigation(get());
  });
  on(globalThis, 'resize', () => {
    frameChapter(sidebar);
    stage.resize();
  });
  on(modal, 'click', event => {
    if (event.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
  });
  window.history.scrollRestoration = 'manual';
  booting = false;
  commit(get(), null, 'boot');
  return { actions, stage, ctx, describe: () => describeItem(get(), stage) };
}
