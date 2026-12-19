import { h, icon } from '../core/dom.js';
import { renderLabel } from '../core/rich.js';
import { langsOf } from '../shared/text.js';

/** @param {string} action @param {string} name @param {Function} onclick @param {object} [props] */
export function button(action, name, onclick, props = {}, ...children) {
  return h('button', { type: 'button', class: 'vx-button', 'aria-label': name, title: name,
    dataset: { vxAction: action }, onclick, ...props }, ...(children.length ? children : [name]));
}

/** @param {object} state @param {object} ui */
export function topbar(state, { ctx, actions, language, theme, more, startTour, openOverlay }) {
  const { meta, views } = state.doc;
  const { t } = ctx;
  const chapters = h('nav', { class: 'vx-chapters', 'aria-label': t('story.chapters') });
  for (const [i, view] of views.filter(v => !v.hidden).entries()) {
    const current = view.id === state.viewId;
    const name = ctx.tx(view.title).s;
    chapters.append(button('view', (i + 1) + ' · ' + name, () => actions.go(view.id), {
      'aria-current': current ? 'page' : 'false', dataset: { vxAction: 'view', vxTarget: view.id }
    }, h('bdi', { dir: 'ltr' }, String(i + 1).padStart(2, '0')), renderLabel(view.title, ctx)));
  }
  const lang = langsOf(state.doc).length > 1 && button('lang', t('top.lang'), language,
    { lang: ctx.lang === 'ar' ? 'en' : 'ar' }, icon('lang'), t('top.lang'));
  const name = t('top.theme') + ' · ' + t('theme.' + state.theme);
  const search = button('search', t('top.search'), () => openOverlay('search'),
    { 'aria-haspopup': 'dialog' }, icon('search'), t('top.search'));
  const tour = state.stops.length > 0 && button('tour', t('top.tour'), startTour,
    { 'aria-pressed': !!state.tour }, icon('tour'), t('top.tour'));
  const menu = h('div', { class: 'vx-menu', hidden: !more },
    lang, button('theme', name, theme, {}, icon('theme'), name), search, tour);
  if (document.fullscreenEnabled) menu.append(button('fullscreen', t('top.fullscreen'), () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => { menu.querySelector('[data-vx-action="fullscreen"]')?.remove(); });
  }));
  for (const key of ['help', 'export']) menu.append(button(key, t('top.' + key), () => openOverlay(key),
    { 'aria-haspopup': 'dialog' }, icon(key), t('top.' + key)));
  return h('header', { class: 'vx-top' },
    h('h1', { class: 'vx-title', title: ctx.tx(meta.title).s }, icon('book'), renderLabel(meta.title, ctx)),
    chapters, button('more', t('top.more'), actions.more, { 'aria-expanded': more }, icon('more')), menu);
}
