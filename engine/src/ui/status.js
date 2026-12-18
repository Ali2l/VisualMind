import { h, icon } from '../core/dom.js';
import { parseRef } from '../shared/refs.js';

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const scenarios = new Set(['success', 'failure', 'partial', 'neutral']);

function badge(group, value, ctx) {
  if (!value) return null;
  return h('span', {
    class: 'vx-badge', dir: ctx.dir, dataset: { vxStatus: value }
  }, icon(value), h('bdi', { dir: ctx.dir }, ctx.t(group + '.' + value)));
}

/** @param {string} status @param {ComponentContext} ctx @param {unknown} [refs]
 * @returns {HTMLElement|null}
 */
export function statusBadge(status, ctx, refs) {
  const el = badge('status', status, ctx);
  const list = Array.isArray(refs) ? refs : refs ? [refs] : [];
  if (status === 'verified' && list.length && list.every(ref => {
    const id = parseRef(ref)?.src;
    const records = ctx.doc.rendered?.sources;
    const source = id && records && Object.hasOwn(records, id) && records[id];
    return source?.origin === 'disk' && source.checked === true;
  })) el.append(badge('status', 'checked', ctx));
  return el;
}

/** @param {string} basis @param {ComponentContext} ctx @returns {HTMLElement|null} */
export function basisBadge(basis, ctx) {
  return badge('basis', basis, ctx);
}

/** @param {string} outcome @param {ComponentContext} ctx @returns {HTMLElement|null} */
export function outcomeBadge(outcome, ctx) {
  return badge(scenarios.has(outcome) ? 'scenario' : 'outcome', outcome, ctx);
}
