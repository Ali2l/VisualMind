import { h } from '../../core/dom.js';
import { viewError } from '../../ui/errors.js';

/** The full shell supplies a component context. A pane can supply just
 * the view contract, with language selected by the live translator.
 * @param {object} host */
export function componentContext(host) {
  const { doc, actions, t, tx, fmt } = host;
  return host.ctx ?? {
    doc, actions, t, tx, fmt,
    get lang() { return tx({ ar: 'ع', en: 'E' }).lang; },
    get dir() { return this.lang === 'ar' ? 'rtl' : 'ltr'; }
  };
}

/** The shell owns input editing, including drafts and presets. Views without
 * a beat transport need their own way to reach that strip on phones.
 * @param {object} host @param {object[]} list */
export function inputToggle(host, list) {
  if (!list?.length || host.mode !== 'full' || !host.actions.options) return null;
  const label = host.t('inputs.open', { n: list.length });
  return h('button', {
    class: 'vx-code-inputs', type: 'button', dataset: { vxAction: 'toggle-inputs' },
    onclick: () => host.actions.options()
  }, h('span', null, label), h('span', null, host.t('custom.hide')));
}

/** @param {HTMLElement} el @param {object} ctx @param {object} [world] */
export function environment(el, ctx, world) {
  return {
    width: world?.width ?? Math.max(1, el.clientWidth),
    height: world?.height ?? Math.max(1, el.clientHeight),
    lang: ctx.lang, dark: getComputedStyle(el).colorScheme === 'dark'
  };
}

/** @param {object} host @param {object} error */
export function errorCard(host, error) {
  const message = String(error?.message ?? error);
  const key = /time budget/.test(message) ? 'error.budget' :
    /Worker.*(start|support)|Missing Worker|create the author-code Worker/.test(message) ? 'error.worker' :
    message === 'Model diverged.' ? 'sim.diverged' : null;
  return viewError(host.viewDef.id, key ? host.t(key) : message, host.t);
}

/** @param {object} host @param {HTMLElement} root @param {Function} update */
export function observeStage(host, root, update) {
  const observer = new ResizeObserver(update);
  observer.observe(root);
  const media = matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', update);
  return () => {
    media.removeEventListener('change', update);
    observer.disconnect();
    host.motion.cancel(host);
  };
}
