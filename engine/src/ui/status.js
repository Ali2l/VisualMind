import { h, icon } from '../core/dom.js';
import { effectiveStatus, evidenceLabel } from '../shared/evidence.js';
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

// A renderer check belongs to the referenced item, even when the enclosing
// label already says "verified".
export function itemBadge(value, ctx, refs, basis = ctx.basis) {
  const status = effectiveStatus({ status: value, refs }, ctx.doc, basis);
  const label = evidenceLabel({ status, enclosing: ctx.evidence });
  if (label) return statusBadge(label, ctx, refs);
  return rendererChecked(status, ctx, refs) ? badge('status', 'checked', ctx) : null;
}

export function localBasisBadge(basis, ctx) {
  return basisBadge(evidenceLabel({ basis, enclosing: ctx.evidence }), ctx);
}

// Collapsed edges and overlaid graph controls can stand for several claims.
// Show distinct statuses together in a mixed group. A check on the combined
// control requires checked references for every member.
export function combinedEvidence(items, ctx, refs = item => item.refs) {
  const statuses = items.map(item => effectiveStatus(item, ctx.doc, ctx.basis));
  const status = evidenceLabel({ statuses });
  if (!status) {
    const badges = [...new Set(statuses)].map(value => statusBadge(value, ctx)).filter(Boolean);
    return { status, badges };
  }
  const checked = items.every(item => rendererChecked(status, ctx, refs(item)));
  return { status, badges: [itemBadge(status, ctx, checked ? refs(items[0]) : null)].filter(Boolean) };
}
