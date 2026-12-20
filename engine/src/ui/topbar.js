import { h, icon, svg } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { langsOf } from '../shared/text.js';

/** @param {string} action @param {string} name @param {Function} onclick @param {object} [props] */
export function button(action, name, onclick, props = {}, ...children) {
  return h('button', { type: 'button', class: 'vx-button', 'aria-label': name, title: name,
    dataset: { vxAction: action }, onclick, ...props }, ...(children.length ? children : [name]));
}

function mark() {
  const el = svg('svg', { class: 'vx-mark', 'aria-hidden': true });
  el.setAttribute('viewBox', '0 0 28 28');
  const path = svg('path');
  path.setAttribute('d', 'M6 7v5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7m-8 8v7');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.5');
  el.append(path);
  for (const [x, y] of [[1, 1], [17, 1], [9, 17]]) {
    const tile = svg('rect');
    for (const [attr, value] of Object.entries({ width: 10, height: 10, x, y, rx: 3 })) tile.setAttribute(attr, value);
    tile.setAttribute('fill', x === 17 ? 'var(--highlight)' : 'currentColor');
    el.append(tile);
  }
  return el;
}

export function chapters(state, { ctx, actions, close, finished }, sheet = false) {
  const nav = h('nav', { class: 'vx-chapters', 'aria-label': ctx.t('story.chapters') });
  for (const [i, view] of state.doc.views.filter(v => !v.hidden).entries()) {
    const done = finished.has(view.id);
    const name = (i + 1) + ' · ' + ctx.tx(view.title).s + (done ? ' · ' + ctx.t('story.complete') : '');
    nav.append(button('view', name, () => {
      if (sheet) close();
      actions.go(view.id);
    }, {
      'aria-current': view.id === state.viewId ? 'page' : 'false',
      dataset: { vxAction: 'view', vxTarget: view.id, vxDone: done }
    }, h('bdi', { class: 'vx-index', dir: 'ltr' }, done ? icon('check') : String(i + 1).padStart(2, '0')),
    h('span', { class: 'vx-chapter-name' }, renderLabel(view.title, ctx))));
  }
  return h('section', { class: 'vx-contents' }, h('h2', null, ctx.t('story.contents')), nav);
}

export function frameChapter(root) {
  const current = root.querySelector('.vx-chapters [aria-current="page"]');
  if (!current) return;
  const nav = current.parentElement;
  const dy = current.getBoundingClientRect().top - nav.getBoundingClientRect().top;
  if (dy < 0 || dy + current.offsetHeight > nav.clientHeight) {
    nav.scrollTop += dy - Math.max(0, (nav.clientHeight - current.offsetHeight) / 2);
  }
}

/** @param {object} state @param {object} ui */
export function topbar(state, ui) {
  const { ctx, actions, language, theme, more, phone, startTour, openOverlay } = ui;
  const { meta, views } = state.doc;
  const { t } = ctx;
  const visible = views.filter(v => !v.hidden);
  const view = views.find(v => v.id === state.viewId);
  const i = visible.indexOf(view) + 1;
  const chapter = visible.length > 1 && button('chapters', t('story.chapters') + ' · ' + ctx.tx(view.title).s,
    () => openOverlay('chapters'), { class: 'vx-button vx-chapter-toggle', 'aria-haspopup': 'dialog' },
    icon('steps'), h('span', null, i ? t('story.chapter', { i, n: visible.length }) + ' · ' : '', ctx.tx(view.title).s), icon('down'));
  const lang = langsOf(state.doc).length > 1 && button('lang', t('top.lang'), language,
    { class: 'vx-button vx-language', dir: 'ltr' },
    h(ctx.lang === 'ar' ? 'b' : 'span', { lang: 'ar' }, 'ع'), '/',
    h(ctx.lang === 'en' ? 'b' : 'span', { lang: 'en' }, 'EN'));
  const name = t('top.theme') + ' · ' + t('theme.' + state.theme);
  const appearance = button('theme', name, theme, {}, icon(state.theme === 'dark' ? 'sun' : 'moon'), phone && name);
  const search = button('search', t('top.search'), () => openOverlay('search'),
    { class: 'vx-button vx-search-open', 'aria-haspopup': 'dialog' }, icon('search'),
    h('span', null, t('top.search')), !phone && h('kbd', null, '/'));
  const tour = state.stops.length > 0 && button('tour', t('top.tour'), startTour,
    { 'aria-pressed': !!state.tour }, icon('tour'), t('top.tour'));
  const menu = h('div', { class: 'vx-menu', hidden: !more },
    phone && search, phone && appearance, phone && button('intro', t('start.title'), () => openOverlay('intro'),
      { 'aria-haspopup': 'dialog' }, icon('info'), t('start.title')), tour, ...ui.startActions(state, ui));
  if (document.fullscreenEnabled) menu.append(button('fullscreen', t('top.fullscreen'), () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => { menu.querySelector('[data-vx-action="fullscreen"]')?.remove(); });
  }, {}, icon('fullscreen'), t('top.fullscreen')));
  for (const key of ['help', 'export']) menu.append(button(key, t('top.' + key), () => openOverlay(key),
    { 'aria-haspopup': 'dialog' }, icon(key), t('top.' + key)));
  return h('header', { class: 'vx-top' },
    h('div', { class: 'vx-brand' }, mark(), h('div', { class: 'vx-title', title: ctx.tx(meta.title).s },
      h('span', null, renderLabel(meta.title, ctx)))),
    chapter, !phone && search, lang, !phone && appearance,
    button('more', t('top.more'), actions.more, { 'aria-expanded': more }, icon('more')), menu);
}
