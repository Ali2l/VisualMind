import { detached, expandedPaths, viewInfo } from './normalize.js';
import { list, own, record } from './shapes.js';
import { MAX_VIEWS, MAX_FLOWS } from './caps.js';

function entries(value) {
  return record(value) ? Object.entries(value) : [];
}

function sides(view) {
  return [view, view?.before, view?.after].filter(record);
}

/** One entry per entity. Step locations refer to expanded paths, including
 * steps currently hidden by a condition.
 * @param {object} doc @returns {Map<string,{views:string[],steps:object[],failures:object[],files:string[]}>}
 */
export function usageIndex(doc) {
  doc = detached(doc);
  const result = new Map();
  const files = new Map();
  for (const [id, entity] of entries(doc?.entities)) {
    result.set(id, { views: [], steps: [], failures: [], files: [] });
    for (const file of list(entity?.files)) {
      if (!files.has(file)) files.set(file, new Set());
      files.get(file).add(id);
    }
  }
  for (const view of list(doc?.views).slice(0, MAX_VIEWS)) {
    if (!record(view)) continue;
    const contained = new Set();
    for (const target of viewInfo(doc, view).elements) if (target.entity) contained.add(target.entity);
    for (const side of sides(view)) {
      for (const item of [...list(side.nodes), ...list(side.participants)]) {
        contained.add(typeof item === 'string' ? item : item?.id);
      }
    }
    for (const id of contained) result.get(id)?.views.push(view.id);
    const diff = own(doc.rendered?.diffs, view.id);
    for (const file of list(diff?.files ?? view.files)) {
      if (typeof file?.path !== 'string') continue;
      const ids = new Set([...(files.get(file.path) ?? []), ...(files.get(file.oldPath) ?? [])]);
      for (const id of ids) result.get(id).files.push(file.path);
    }
  }
  for (const [flowId, flow] of entries(doc?.flows).slice(0, MAX_FLOWS)) {
    const paths = expandedPaths(flow);
    for (const scenario of list(flow?.scenarios)) {
      const scenarioId = scenario?.id;
      const failed = new Set();
      for (const step of paths.get(scenarioId)?.steps ?? []) {
        for (const id of new Set([step.at, step.from, step.to])) {
          const item = result.get(id);
          if (!item) continue;
          item.steps.push({ flowId, scenarioId, stepId: step.id });
          if (step.outcome === 'error' && !failed.has(id)) {
            failed.add(id);
            item.failures.push({ flowId, scenarioId });
          }
        }
      }
    }
  }
  return result;
}

function closure(doc, start, reverse) {
  const edges = new Map();
  function connect(from, to) {
    if (typeof from !== 'string' || typeof to !== 'string') return;
    if (reverse) [from, to] = [to, from];
    if (!edges.has(from)) edges.set(from, new Set());
    edges.get(from).add(to);
  }
  for (const [id, entry] of entries(own(doc, 'entities'))) {
    for (const dep of list(own(entry, 'dependsOn'))) connect(id, dep);
  }
  for (const view of list(own(doc, 'views'))) {
    for (const side of [view, own(view, 'before'), own(view, 'after')]) {
      for (const edge of list(own(side, 'edges'))) {
        connect(own(edge, 'from'), own(edge, 'to'));
        if (own(edge, 'bidir')) connect(own(edge, 'to'), own(edge, 'from'));
      }
    }
  }
  const hops = new Map([[start, 0]]);
  for (const [id, count] of hops) {
    for (const next of edges.get(id) ?? []) if (!hops.has(next)) hops.set(next, count + 1);
  }
  hops.delete(start);
  return hops;
}

/** @param {object} doc @param {string} id @returns {Map<string,number>} */
export function dependencies(doc, id) {
  return closure(doc, id, false);
}

/** @param {object} doc @param {string} id @returns {Map<string,number>} */
export function dependents(doc, id) {
  return closure(doc, id, true);
}
