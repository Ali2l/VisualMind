import { h, icon } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { langsOf } from '../shared/text.js';

/** @param {string} action @param {string} name @param {Function} onclick @param {object} [props] */
export function button(action, name, onclick, props = {}, ...children) {
  return h('button', { type: 'button', class: 'vx-button', 'aria-label': name, title: name,
    dataset: { vxAction: action }, onclick, ...props }, ...(children.length ? children : [name]));
}

/** @param {object} state @param {object} ui */
export function topbar(state, { ctx, actions, language, theme, phone, more, startTour, openOverlay }) {
  const { meta, views } = state.doc;
  const { t } = ctx;
  const level = views.find(v => v.id === state.viewId).level;
  const levels = h('nav', { class: 'vx-levels' });
  for (let n = 1; n <= 5; n++) {
    if (!views.some(v => v.level === n && !v.hidden)) continue;
    const name = t('level.' + n);
    levels.append(button('level', n + ' ' + name, () => actions.level(n), {
      'aria-pressed': n === level, dataset: { vxAction: 'level', vxLevel: n }
    }, h('bdi', { dir: 'ltr' }, n), h('span', null, name)));
  }
  const lang = langsOf(state.doc).length > 1 && button('lang', t('top.lang'), language,
    { lang: ctx.lang === 'ar' ? 'en' : 'ar' }, icon('lang'), t('top.lang'));
  const name = t('top.theme') + ' · ' + t('theme.' + state.theme);
  const search = button('search', t('top.search'), () => openOverlay('search'),
    { 'aria-haspopup': 'dialog' }, icon('search'), phone && t('top.search'));
  const tour = state.stops.length > 0 && button('tour', t('top.tour'), startTour,
    { 'aria-pressed': !!state.tour }, icon('tour'), t('top.tour'));
  const menu = h('div', { class: 'vx-menu', hidden: !more },
    phone && search, phone && tour, phone && lang, button('theme', name, theme, {}, icon('theme'), name));
  if (document.fullscreenEnabled) menu.append(button('fullscreen', t('top.fullscreen'), () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => { menu.querySelector('[data-vx-action="fullscreen"]')?.remove(); });
  }));
  for (const key of ['help', 'export']) menu.append(button(key, t('top.' + key), () => openOverlay(key),
    { 'aria-haspopup': 'dialog' }, icon(key), t('top.' + key)));
  return h('header', { class: 'vx-top' }, h('div', { class: 'vx-title' },
    h('h1', null, renderLabel(meta.title, ctx)), meta.subtitle && h('div', null, renderLabel(meta.subtitle, ctx))),
  levels, !phone && search, !phone && tour, !phone && lang,
  button('more', t('top.more'), actions.more, { 'aria-expanded': more }, icon('more')), menu);
}
