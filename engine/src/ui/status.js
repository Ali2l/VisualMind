import { h, icon } from '../core/dom.js';
import { defaultStatus } from '../shared/evidence.js';
import { parseRef } from '../shared/refs.js';

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const scenarios = new Set(['success', 'failure', 'partial', 'neutral']);

function badge(group, value, ctx) {
  if (!value) return null;
  return h('span', {
    class: 'vx-badge', dir: ctx.dir, dataset: { vxStatus: value }
  }, icon(value), h('bdi', { dir: ctx.dir }, ctx.t(group + '.' + value)));
}

export function rendererChecked(status, ctx, refs) {
  const list = Array.isArray(refs) ? refs : refs ? [refs] : [];
  return status === 'verified' && list.length > 0 && list.every(ref => {
    const id = parseRef(ref)?.src;
    const records = ctx.doc.rendered?.sources;
    const source = id && records && Object.hasOwn(records, id) && records[id];
    return source?.origin === 'disk' && source.checked === true;
  });
}

/** @param {string} status @param {ComponentContext} ctx @param {unknown} [refs]
 * @returns {HTMLElement|null}
 */
export function statusBadge(status, ctx, refs) {
  const el = badge('status', status, ctx);
  if (rendererChecked(status, ctx, refs)) el.append(badge('status', 'checked', ctx));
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

// The page names the current default. Keep exceptions and independently
// checked references on the item, including in a different comparison pane.
export function itemBadge(status, ctx, refs, basis = ctx.basis) {
  if (!status) return null;
  const common = ctx.evidence ?? defaultStatus(basis, false);
  if (status !== common) return statusBadge(status, ctx, refs);
  if (status !== 'verified') return null;
  return statusBadge(status, ctx, refs).querySelector('[data-vx-status="checked"]');
}

// A shared status alone cannot justify a shared renderer check.
export function paneBadge(items, ctx, refs = item => item.refs) {
  const first = items[0];
  if (!first) return null;
  const checked = rendererChecked(first.status, ctx, refs(first));
  if (items.some(item => item.status !== first.status ||
      rendererChecked(item.status, ctx, refs(item)) !== checked)) return null;
  return itemBadge(first.status, ctx, refs(first));
}
