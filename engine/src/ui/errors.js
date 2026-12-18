import { h } from '../core/dom.js';
import { plainText } from '../core/rich.js';
import { strings } from './strings.js';

/** @param {HTMLElement} root @param {object[]} findings */
export function documentError(root, findings) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
  const list = h('ol');
  for (const finding of findings) {
    list.append(h('li', null, h('code', { dir: 'ltr' }, finding.code + ' ' + plainText(finding.path || '$')),
      h('p', { dir: 'auto' }, plainText(finding.message))));
  }
  root.replaceChildren(h('main', { class: 'vx-error', role: 'alert', dataset: { vxError: 'document' } },
    h('h1', null, strings[lang]['error.document']), list));
}

/** @param {string} id @param {Error} error @param {Function} t */
export function viewError(id, error, t) {
  return h('section', { class: 'vx-error', role: 'alert', dataset: { vxError: 'view' } },
    h('h2', null, t('error.view')), h('code', { dir: 'ltr' }, id),
    h('p', { dir: 'auto' }, plainText(String(error.message ?? error))));
}
