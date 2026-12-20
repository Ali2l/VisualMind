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

/** Resolve a claim independently of which badges happen to be visible.
 * @param {object} item @param {object} doc @param {string|null} basis
 * @returns {string|null}
 */
export function effectiveStatus(item, doc, basis) {
  const status = own(item, 'status');
  if (status != null) return status;
  if (basis !== 'code-derived') return defaultStatus(basis, false);
  const refs = own(item, 'refs');
  const sources = own(own(doc, 'rendered'), 'sources');
  const disk = (Array.isArray(refs) ? refs : [refs]).some(ref => {
    const src = typeof ref === 'string' ? parseRef(ref)?.src : own(ref, 'src');
    return typeof src === 'string' && own(own(sources, src), 'origin') === 'disk';
  });
  return defaultStatus(basis, disk);
}

// Counts describe authored items once. Story steps and sequence lanes can
// additionally inherit a different status in each bound view.
function documentStatuses(doc) {
  const statuses = new Set(Object.keys(evidenceCounts(doc)));
  for (const view of list(doc, 'views')) {
    const basis = effectiveBasis(doc, { view });
    const type = own(view, 'type');
    if (basis && (type === 'algorithm' || type === 'timeline' && list(view, 'events').length)) {
      statuses.add(defaultStatus(basis, false));
    }
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      const id = own(side, 'flow');
      const flow = id && own(own(doc, 'flows'), id);
      for (const scenario of list(flow, 'scenarios')) {
        const current = effectiveBasis(doc, { view, flow, scenario });
        if (!current) continue;
        const lanes = new Set(list(view, 'participants').map(p => typeof p === 'string' ? p : own(p, 'id')));
        for (const step of list(scenario, 'steps')) {
          if (own(step, 'use') !== undefined) continue;
          if (type === 'sequence' && !own(view, 'participants')) {
            for (const key of ['from', 'to', 'at']) if (own(step, key)) lanes.add(own(step, key));
          }
          statuses.add(effectiveStatus(step, doc, current));
          for (const block of list(step, 'blocks')) {
            if (own(block, 't') !== 'cards') continue;
            for (const card of list(block, 'items')) statuses.add(effectiveStatus(card, doc, current));
          }
        }
        for (const lane of lanes) statuses.add(effectiveStatus(own(own(doc, 'entities'), lane), doc, current));
      }
    }
  }
  return [...statuses];
}

/** A declared basis takes precedence over any consensus among its items.
 * Only a label actually displayed by the parent can stand in for this one.
 * @param {{doc?:object,basis?:string|null,status?:string|null,statuses?:(string|null)[],enclosing?:string|null}} options
 * @returns {string|null} The label to render here, or null for no badge.
 */
export function evidenceLabel({ doc, basis, status, statuses, enclosing }) {
  let value = doc ? effectiveBasis(doc) : basis ?? status;
  if (!value) {
    const items = doc ? documentStatuses(doc) : statuses;
    if (!items?.length || !items.every(s => s === items[0])) return null;
    value = items[0];
  }
  return value && value !== enclosing ? value : null;
}

/** Count status-bearing elements once where written, excluding arbitrary payloads.
 * @param {object} doc @returns {Record<string,number>}
 */
export function evidenceCounts(doc) {
  const counts = Object.create(null);
  const entities = own(doc, 'entities');
  const basis = effectiveBasis(doc);

  function count(item, inherited) {
    if (!item || typeof item !== 'object') return;
    const status = effectiveStatus(item, doc, inherited);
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
    if (own(view, 'type') === 'chart') count(own(view, 'source'), current);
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
