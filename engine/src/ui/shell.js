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
import { usageIndex } from '../shared/index.js';
import { strings } from './strings.js';
import { button, topbar } from './topbar.js';
import { viewbar } from './viewbar.js';
import { createStage } from './stage.js';
import { legend } from './legend.js';
import { caption } from './caption.js';
import { scenarioStrip } from './scenario-strip.js';
import { createTransport, stepsList } from './playback.js';
import { renderCode } from './code-view.js';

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
  if (index < 0 || active.isConnected) return;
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
    closeSplit: actions.closeSplit, clearSelection: () => get().selection ? actions.clearSelection() : false,
    tourExit: () => get().tour ? actions.tourExit() : false,
    nextStop: () => actions.tourGo(get().tour.stop + 1), prevStop: () => actions.tourGo(get().tour.stop - 1),
    tour: () => get().tour ? actions.tourExit() : actions.tourStart()
  };
  for (const name of ['fit', 'zoomIn', 'zoomOut']) keymap[name] = () => {
    if (!ui.stage.supports(name)) return false;
    actions.interrupt();
    ui.stage.invoke(name);
  };
  return createKeys(keymap, { single: get().keys, guided: () => Boolean(get().tour) });
}

/** @param {HTMLElement} root @param {object} store @param {object} runtime */
export function mountShell(root, store, runtime) {
  const { get } = store;
  const { doc } = get();
  const { prefs, errors, motion } = runtime;
  const phone = matchMedia('(width < 700px)');
  const header = h('div', { class: 'vx-header' });
  const work = h('main', { class: 'vx-work' });
  const stageEl = h('div', { class: 'vx-stage' });
  const inspector = h('aside', { class: 'vx-inspector', hidden: true });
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
  root.replaceChildren(header, work, narration, bar, live, modal);
  const clock = createPlayback(key => actions.advance(key));
  const draftTimers = new Map();
  const history = createHistory(store, hash => actions.applyHash(hash));
  const actions = createActions(store, commit);
  const ctx = {
    doc, externalLinks: doc.rendered.externalLinks !== false, checks: prefs.checks,
    get lang() { return get().lang; }, get dir() { return get().lang === 'ar' ? 'rtl' : 'ltr'; },
    ...createI18n({ strings: dictionary(runtime.views), getLang: () => get().lang }),
    mountFigure: (el, id) => stage.mountFigure(el, id),
    actions: {
      openView: actions.go,
      select(sel) {
        const views = usageIndex(doc).get(sel.id)?.views ?? [];
        if (views.length && !views.includes(get().viewId)) actions.go(views[0]);
        actions.select({ sel, origin: 'auto' });
      },
      pickScenario: (flow, scenario) => actions.seekStep({ flow, scenario }),
      seekStep: (flow, scenario, step) => actions.seekStep({ flow, scenario, step }),
      openSource: ref => popup(renderCode({ ref }, ctx), ctx.t('item.code')),
      showTerm(id) {
        const term = doc.glossary?.find(g => (g.id ?? g.term) === id);
        if (term) popup(h('section', null, h('h2', null, dataText(term.term, ctx)),
          term.aka && dataText(term.aka.join(' · '), ctx), renderRich(term.def, ctx)), term.term);
      }
    }
  };
  const stage = createStage(stageEl, store, { ...runtime, actions, ctx });
  const ui = {
    actions, get, ctx, stage, panel, edit, close,
    get phone() { return phone.matches; },
    more: false, options: false, legendOpen: false, inputsOpen: false,
    theme: () => actions.setTheme(themes[(themes.indexOf(get().theme) + 1) % themes.length]),
    language: () => actions.setLang(get().lang === 'ar' ? 'en' : 'ar')
  };
  function refresh() {
    preserveFocus(root, () => draw(get(), get(), 'ui'));
  }
  Object.assign(actions, {
    more() { ui.more = !ui.more; actions.interrupt(); refresh(); },
    options() { ui.options = !ui.options; refresh(); },
    legend() { ui.legendOpen = !ui.legendOpen; actions.interrupt(); refresh(); },
    disclose() { ui.inputsOpen = !ui.inputsOpen; actions.interrupt(); refresh(); },
    openInputs() { ui.inputsOpen = true; ui.options = true; actions.interrupt(); refresh(); },
    steps() { actions.setOverlay('steps'); },
    playPause() { return get().playing ? actions.pause() : actions.play(); }
  });
  const transport = createTransport(bar, ui);
  const keys = shortcuts(ui);
  let restoreFocus;

  function popup(content, label) {
    actions.interrupt();
    if (!modal.open) restoreFocus = saveFocus(stageEl.firstElementChild);
    modal.setAttribute('aria-label', label);
    modal.replaceChildren(button('close', ctx.t('data.collapse'), close, {}, icon('close')), content);
    if (!modal.open) modal.showModal();
  }
  function close() {
    if (modal.open) {
      if (get().overlay) actions.setOverlay(null);
      else modal.close();
    } else if (ui.more) ui.more = false;
    else if (ui.legendOpen) ui.legendOpen = false;
    else if (panel.querySelector('.vx-menu:not([hidden])')) {
      for (const menu of panel.querySelectorAll('.vx-menu')) menu.hidden = true;
    } else if (ui.options) ui.options = false;
    else return false;
    refresh();
    return true;
  }

  function edit(id, raw, result) {
    clearTimeout(draftTimers.get(id));
    draftTimers.delete(id);
    const flow = inputCursors(get()).some(c => c.flow);
    actions.input({ id, raw, draft: flow });
    if (!flow || !result.ok) return;
    const key = get().cursorKey;
    const pending = inputCursors(get()).find(c => c.drafts[id])?.drafts[id];
    draftTimers.set(id, setTimeout(() => {
      draftTimers.delete(id);
      const draft = inputCursors(get()).find(c => c.drafts[id])?.drafts[id];
      if (get().cursorKey === key && draft && draft === pending && !draft.error) actions.input({ id, raw: draft.raw });
    }, 150));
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
    const rebuild = viewChanged || language || theme || name === 'ui' || name === 'input' ||
      old.pending !== state.pending ||
      inputCursors(state).some(c => {
        const before = old.cursors.get(c.key);
        return c.resolution !== before?.resolution || c.items !== before?.items || c.inputs !== before?.inputs;
      });
    if (viewChanged) {
      ui.inputsOpen = ['algorithm', 'simulation', 'chart'].includes(cursor?.kind);
      ui.options = false;
      ui.legendOpen = false;
      ui.more = false;
    }
    if (name === 'setLang') ui.more = false;
    if (rebuild) {
      header.replaceChildren(topbar(state, ui), viewbar(state, ui));
      panel.querySelector('.vx-strip')?.remove();
      panel.append(scenarioStrip(state, ui));
      panel.hidden = ui.phone && !ui.options;
      hud.classList.toggle('vx-options-open', ui.phone && ui.options);
    }
    stage.update(state, old, name);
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
    const player = stage.player();
    transport(state, player, rebuild);
    if (player && !state.paneKeys.length) {
      narration.replaceChildren(caption(state, cursor, ui));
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
    if (state.overlay === 'steps' && player && old?.overlay !== 'steps') {
      popup(stepsList(state, player, ui), ctx.t('play.steps'));
    } else if (!state.overlay && old?.overlay && modal.open) modal.close();
    keys.setSingle(state.keys);
    clock.sync(player, state);
  }

  function commit(state, old, name) {
    const field = { setLang: 'lang', setTheme: 'theme', setPredict: 'predict', setKeys: 'keys' }[name];
    if (field) prefs.persist(field, state[field]);
    if (state.motion !== old?.motion) {
      root.dataset.vxMotion = state.motion;
      motion.setInstant(state.motion === 'instant');
    }
    if (state.cursorKey !== old?.cursorKey || name === 'applyHash' || name === 'restore') {
      for (const timer of draftTimers.values()) clearTimeout(timer);
      draftTimers.clear();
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

  on(document, 'keydown', event => keys.dispatch(event));
  on(stageEl, 'click', event => {
    const control = event.target.closest('[data-vx-action]');
    if (control && !['entity', 'view', 'scenario', 'step', 'input'].includes(control.dataset.vxAction)) {
      actions.interrupt();
    }
  });
  on(document, 'visibilitychange', () => { if (document.hidden) actions.interrupt(); });
  on(modal, 'cancel', event => { event.preventDefault(); close(); });
  on(modal, 'close', () => restoreFocus?.());
  on(phone, 'change', refresh);
  on(globalThis, 'resize', () => stage.resize());
  commit(get(), null, 'boot');
  return { actions, stage, inspector, ctx };
}
