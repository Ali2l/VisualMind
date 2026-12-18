import { h, icon, on } from '../core/dom.js';
import { createI18n } from '../core/i18n.js';
import { renderRich, dataText } from '../core/rich.js';
import { applyTheme } from '../core/theme.js';
import { createKeys } from '../core/keys.js';
import { createHistory } from '../core/hash.js';
import { themes } from '../core/prefs.js';
import { cursorAt, inputCursors, beatItems } from '../core/cursors.js';
import { createActions } from '../core/actions.js';
import { createPlayback } from '../core/playback.js';
import { liveRegion, saveFocus } from '../core/a11y.js';
import { strings } from './strings.js';
import { button, topbar } from './topbar.js';
import { viewbar } from './viewbar.js';
import { createStage } from './stage.js';
import { legend } from './legend.js';
import { caption } from './caption.js';
import { scenarioStrip } from './scenario-strip.js';
import { createTransport, stepsList } from './playback.js';
import { renderCode } from './code-view.js';
import { createInspector } from './inspector.js';
import { describeItem } from './tab-item.js';
import { search } from './search.js';
import { help } from './help.js';
import { exportMenu } from './export.js';
import { tourCard, resumeTour, predictionCard } from './tour.js';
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
    language: ui.language, theme: ui.theme, closeOverlay: ui.close, closeDrawer: ui.closeDrawer,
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
  const phone = matchMedia('(width < 700px)');
  const wide = matchMedia('(width >= 1100px)');
  const header = h('div', { class: 'vx-header' });
  const work = h('main', { class: 'vx-work' });
  const stageEl = h('div', { class: 'vx-stage' });
  const inspector = h('aside', { class: 'vx-inspector', hidden: true });
  const peek = h('div', { class: 'vx-peek', hidden: true });
  const panel = h('div', { class: 'vx-strip-panel' });
  const tools = h('div');
  const zoom = h('div', { class: 'vx-zoom' });
  const hud = h('div', { class: 'vx-hud' }, panel, tools);
  const narration = h('div', { class: 'vx-narration-slot' });
  const live = h('div', { class: 'vx-live' });
  const announce = liveRegion(live);
  const bar = h('footer', { class: 'vx-player', dir: 'ltr', dataset: { vxPlayback: '' } });
  const modal = h('dialog', { class: 'vx-dialog' });
  const canvas = h('div', { class: 'vx-canvas' }, hud, stageEl, zoom);
  work.append(canvas, inspector);
  root.className = 'vx-shell';
  root.dataset.vxSide = get().lang === 'ar' ? 'left' : 'right';
  root.replaceChildren(header, work, peek, narration, bar, live, modal);
  const clock = createPlayback(key => actions.advance(key));
  const history = createHistory(store, hash => actions.applyHash(hash));
  const actions = createActions(store, commit);
  let booting = true;
  const whatif = createWhatIf(get, actions);
  const ctx = {
    doc, externalLinks: doc.rendered.externalLinks !== false, checks: prefs.checks,
    get lang() { return get().lang; }, get dir() { return get().lang === 'ar' ? 'rtl' : 'ltr'; },
    ...createI18n({ strings: dictionary(runtime.views), getLang: () => get().lang }),
    mountFigure: (el, id) => stage.mountFigure(el, id),
    actions: {
      openView(id) { leavePopup(); closeDrawer(); actions.go(id); },
      select(sel) { leavePopup(); actions.showEntity({ id: sel.id, origin: 'auto' }); },
      pickScenario: (flow, scenario) => ctx.actions.seekStep(flow, scenario),
      seekStep(flow, scenario, step) { leavePopup(); closeDrawer(); actions.seekStep({ flow, scenario, step }); },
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
    if (!player || !get().pending) return player;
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
    actions, get, ctx, stage, header, panel, whatif, edit: whatif.edit, close,
    startTour, openOverlay, closeDrawer, toggleDrawer,
    get phone() { return phone.matches; },
    more: false, options: false, legendOpen: false,
    get inputsOpen() {
      return get().disclosures[get().viewId] ?? ['algorithm', 'simulation', 'chart'].includes(cursorAt(get())?.kind);
    },
    theme: () => actions.setTheme(themes[(themes.indexOf(get().theme) + 1) % themes.length]),
    language: () => actions.setLang(get().lang === 'ar' ? 'en' : 'ar')
  };
  function refresh() {
    preserveFocus(root, () => draw(get(), get(), 'ui'));
  }
  Object.assign(actions, {
    more() { ui.more = !ui.more; actions.interrupt(); refresh(); },
    options() { closeDrawer(); ui.options = !ui.options; refresh(); },
    legend() { ui.legendOpen = !ui.legendOpen; actions.interrupt(); refresh(); },
    disclose() { actions.setInputsOpen(!ui.inputsOpen); },
    openInputs() { closeDrawer(); ui.options = ui.phone; actions.setInputsOpen(true); },
    steps() { openOverlay('steps'); },
    playPause() { return get().playing ? actions.pause() : actions.play(); }
  });
  const transport = createTransport(bar, { actions, ctx, panel, get, stage: { player: playerForTransport },
    get phone() { return phone.matches; }, get options() { return ui.options; } });
  const inspect = createInspector(inspector, peek, ui);
  const keys = shortcuts(ui);
  let restoreFocus, drawerOpener;

  function closeDrawer() {
    if (get().docked || !get().inspector.open) return false;
    toggleDrawer();
    return true;
  }

  function toggleDrawer(tab) {
    const opening = !get().inspector.open;
    const trigger = () => header.querySelector('[data-vx-action="inspector"]');
    if (opening) {
      drawerOpener = document.activeElement;
      if (ui.options) { ui.options = false; refresh(); }
      if (tab) actions.setTab(tab);
    }
    actions.toggleInspector();
    if (opening) inspector.querySelector('[aria-selected="true"]')?.focus();
    else {
      const key = drawerOpener?.dataset.vxAction;
      const opener = key === 'details' ? peek.firstElementChild : key === 'sheet' ? narration.firstElementChild : trigger();
      (opener?.getClientRects().length ? opener : trigger())?.focus();
    }
  }

  function openOverlay(name) {
    if (ui.more) {
      ui.more = false;
      refresh();
      header.querySelector('[data-vx-action="more"]').focus();
    }
    actions.setOverlay(name);
  }

  function startTour(fromStart) {
    if (ui.more) { ui.more = false; refresh(); }
    closeDrawer();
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
    else if (ui.legendOpen) ui.legendOpen = false;
    else if (panel.querySelector('.vx-menu:not([hidden])')) {
      for (const menu of panel.querySelectorAll('.vx-menu')) menu.hidden = true;
    } else if (ui.options) ui.options = false;
    else if (!ui.phone && ui.inputsOpen && panel.querySelector('.vx-input-panel')) return actions.setInputsOpen(false);
    else return false;
    refresh();
    return true;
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
    const rebuild = viewChanged || language || theme || name === 'ui' || name === 'input' || name === 'resetInputs' ||
      Boolean(state.tour) !== Boolean(old?.tour) || state.disclosures !== old.disclosures ||
      old.pending !== state.pending ||
      inputCursors(state).some(c => {
        const before = old.cursors.get(c.key);
        return c.resolution !== before?.resolution || c.items !== before?.items || c.inputs !== before?.inputs;
      });
    if (viewChanged) {
      ui.options = false;
      ui.legendOpen = false;
      ui.more = false;
    }
    if (name === 'setLang') ui.more = false;
    if (rebuild) {
      const views = viewbar(state, ui);
      views.append(button('inspector', ctx.t('top.inspector'), () => toggleDrawer(), {}, icon('inspector')));
      header.replaceChildren(topbar(state, ui), views);
      panel.querySelector('.vx-strip')?.remove();
      panel.append(scenarioStrip(state, ui));
      if (cursor?.kind !== 'algorithm') whatif.bindReset(panel);
      panel.hidden = ui.phone && !ui.options;
      hud.classList.toggle('vx-options-open', ui.phone && ui.options);
    }
    inspector.hidden = !state.inspector.open;
    canvas.inert = !state.docked && state.inspector.open;
    root.dataset.vxGuided = String(Boolean(state.tour));
    stage.update(state, old, name === 'showEntity' ? 'select' : name);
    if (!viewChanged && state.docked && state.inspector.open !== old.inspector.open) stage.resize();
    if (Boolean(state.pending) !== Boolean(old?.pending) && !viewChanged) {
      for (const pane of stage.panes()) pane.invoke('update', new Set(['focus']));
    }
    if (state.selection && name === 'seekStep') {
      for (const pane of stage.panes()) pane.invoke('reveal', state.selection.id);
    }
    tools.replaceChildren(legend(state, ui));
    if (rebuild) {
      zoom.replaceChildren();
      for (const method of ui.phone ? ['fit'] : ['zoomOut', 'zoomIn', 'fit']) {
        if (stage.supports(method)) zoom.append(button(method, ctx.t('tool.' + method.toLowerCase()), () => {
          actions.interrupt();
          stage.invoke(method);
        }, {}, icon(method.toLowerCase())));
      }
    }
    const player = playerForTransport();
    transport(state, player, rebuild);
    if (state.pending) {
      for (const pin of bar.querySelectorAll('.vx-marker')) pin.hidden = true;
    }
    inspect(state, old, player);
    if (state.tour) {
      if (old?.tour !== state.tour || language || theme || old?.pending !== state.pending) {
        narration.replaceChildren(tourCard(state, ui));
        narration.scrollTop = 0;
      }
      for (const pane of stage.panes()) pane.caption.replaceChildren();
    } else if (player && !state.paneKeys.length) {
      const question = state.pending || state.feedback;
      const line = state.pending ? h('section', { class: 'vx-caption', dataset: { vxCaption: '' } }) :
        caption(question ? { ...state, feedback: null } : state, cursor, ui);
      if (question) line.prepend(predictionCard(state, cursor, ui));
      if (ui.phone) {
        line.tabIndex = 0;
        line.setAttribute('aria-label', ctx.t('tab.step'));
        line.dataset.vxAction = 'sheet';
        const activate = event => {
          if (event.target.closest('button, a, input, select')) return;
          if (event.type === 'keydown' && !['Enter', 'Space'].includes(event.code)) return;
          event.preventDefault();
          toggleDrawer('step');
        };
        on(line, 'click', activate);
        on(line, 'keydown', activate);
      }
      narration.replaceChildren(line);
      if (cursor.pos !== (old && cursorAt(old)?.pos) && name !== 'advance') {
        const label = beatItems(cursor).map(item => ctx.tx(item.label ?? item.title ?? item.text).s).join(' · ');
        announce((cursor.pos + 1) + ' / ' + player.count + ' ' + label, { playing: !!state.playing });
      }
    } else {
      narration.replaceChildren();
      if (state.split) for (const pane of stage.panes()) {
        pane.caption.replaceChildren(caption(state, cursorAt(state, pane.key), ui));
      }
    }
    if (state.overlay !== old?.overlay) {
      switch (state.overlay) {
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
  }

  function commit(state, old, name) {
    if (booting) return;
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
    if (!modal.open) { modal.replaceChildren(); restoreFocus?.(); }
  });
  on(phone, 'change', refresh);
  on(wide, 'change', () => actions.setDocked(wide.matches));
  function sizeTour() {
    const height = root.clientHeight - header.offsetHeight - peek.offsetHeight - bar.offsetHeight;
    root.style.setProperty('--tour-height', Math.max(0, height * 0.45) + 'px');
  }
  const sizes = new ResizeObserver(sizeTour);
  for (const region of [root, header, bar, peek]) sizes.observe(region);
  on(globalThis, 'resize', () => stage.resize());
  if (!wide.matches) actions.setDocked(false);
  booting = false;
  commit(get(), null, 'boot');
  return { actions, stage, inspector, ctx, describe: () => describeItem(get(), stage) };
}
