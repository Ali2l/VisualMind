import { parseRef } from './refs.js';

function own(obj, key) {
  return obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function list(obj, key) {
  const value = own(obj, key);
  return Array.isArray(value) ? value : [];
}

/** @param {object} doc @param {{scenario?:object,flow?:object,view?:object}} [context]
 * @returns {string|null}
 */
export function effectiveBasis(doc, context = {}) {
  const view = own(context, 'view');
  const algorithm = own(view, 'type') === 'algorithm' && own(view, 'algo') != null;
  return own(own(context, 'scenario'), 'basis') ?? own(own(context, 'flow'), 'basis') ??
    own(view, 'basis') ?? (algorithm ? 'conceptual' : own(own(doc, 'meta'), 'basis')) ?? null;
}

/** @param {string|null} basis @param {boolean} hasDiskRef @returns {string|null} */
export function defaultStatus(basis, hasDiskRef) {
  switch (basis) {
    case 'code-derived': return hasDiskRef ? 'verified' : 'inferred';
    case 'runtime': case 'recorded': return 'verified';
    case 'illustrative': case 'conceptual': case 'hypothetical': case 'proposed': return basis;
    default: return null;
  }
}

/** Count status-bearing elements once where written, excluding arbitrary payloads.
 * @param {object} doc @returns {Record<string,number>}
 */
export function evidenceCounts(doc) {
  const counts = Object.create(null);
  const sources = own(own(doc, 'rendered'), 'sources');
  const entities = own(doc, 'entities');
  const basis = effectiveBasis(doc);

  function diskRef(ref) {
    const src = typeof ref === 'string' ? parseRef(ref)?.src : own(ref, 'src');
    return typeof src === 'string' && own(own(sources, src), 'origin') === 'disk';
  }

  function count(item, inherited) {
    if (!item || typeof item !== 'object') return;
    const refs = own(item, 'refs');
    const status = own(item, 'status') ?? defaultStatus(inherited,
      Array.isArray(refs) ? refs.some(diskRef) : diskRef(refs));
    if (typeof status === 'string') counts[status] = (counts[status] ?? 0) + 1;
  }

  function cards(blocks, inherited) {
    for (const block of blocks) {
      if (own(block, 't') !== 'cards') continue;
      for (const card of list(block, 'items')) count(card, inherited);
    }
  }

  for (const entity of Object.values(entities ?? {})) {
    count(entity, basis);
    cards(list(entity, 'details'), basis);
    cards(list(entity, 'advanced'), basis);
  }
  for (const flow of Object.values(own(doc, 'flows') ?? {})) {
    for (const scenario of list(flow, 'scenarios')) {
      const current = effectiveBasis(doc, { flow, scenario });
      for (const step of list(scenario, 'steps')) {
        if (own(step, 'use') !== undefined) continue;
        count(step, current);
        cards(list(step, 'blocks'), current);
      }
    }
  }
  for (const view of list(doc, 'views')) {
    const current = effectiveBasis(doc, { view });
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      for (const nodeItem of list(side, 'nodes')) {
        const id = typeof nodeItem === 'string' ? nodeItem : own(nodeItem, 'id');
        const entity = typeof id === 'string' && own(entities, id);
        count(typeof nodeItem === 'string' ? entity : nodeItem, current);
      }
      for (const edge of list(side, 'edges')) count(edge, current);
    }
    for (const field of ['spans', 'stages', 'criteria', 'behavior', 'impacts']) {
      for (const item of list(view, field)) count(item, current);
    }
    cards(list(view, 'notes'), current);
    cards(list(view, 'blocks'), current);
  }
  for (const stop of list(own(doc, 'tour'), 'stops')) cards([own(stop, 'example')], basis);
  return counts;
}
