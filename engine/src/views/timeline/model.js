import { list, own, record } from '../../shared/shapes.js';

/** Unnamed spans and chronology cards need stable handles, never authored dependency ids.
 * @param {object} view
 */
export function timelineItems(view) {
  const events = Array.isArray(view.events);
  const source = list(events ? view.events : view.spans);
  const ids = new Set([...source.map(item => item?.id), ...source.map(item => item?.lane)]);
  for (const lane of list(view.lanes)) ids.add(typeof lane === 'string' ? lane : lane?.id);
  let next = 1;
  return source.filter(record).map((item, index) => {
    let id = item.id;
    if (!id) {
      do { id = (events ? 'event.' : 'span.') + next++; } while (ids.has(id));
    }
    return {
      id, index, item, label: events ? item.title : item.label, text: item.text,
      entity: item.entity, lane: events ? null : item.lane, outcome: item.outcome ?? 'ok',
      start: events ? item.at : item.start, end: events ? item.at : item.end
    };
  });
}

/** @param {object} view @param {object} [entities] */
export function timelineModel(view, entities) {
  const items = timelineItems(view);
  const events = Array.isArray(view.events);
  const byId = new Map(items.map(item => [item.id, item]));
  const lanes = events ? [{ id: null }] : (view.lanes ?? Array.from(new Set(items.map(item => item.lane))))
    .map(lane => typeof lane === 'string' ? { id: lane, label: own(entities, lane)?.name ?? lane } : lane);
  const groups = new Map();
  const dependencies = [];
  for (const item of items) {
    if (!groups.has(item.start)) groups.set(item.start, []);
    groups.get(item.start).push(item.index);
    for (const id of item.item.after ?? []) dependencies.push({ from: byId.get(id).index, to: item.index });
  }
  const moments = events ? items.map(item => item.start) : Array.from(groups.keys()).sort((a, b) => a - b);
  const beats = moments.map((time, i) => events ? [i] : groups.get(time));
  return { items, lanes, events, byId, dependencies, moments, beats };
}

/** @param {object} model @param {number} pos */
export function timelinePosition(model, pos) {
  const time = model.moments[pos];
  const active = [];
  const states = model.items.map(item => {
    if (model.events ? item.index === pos : item.start <= time && time <= item.end) {
      active.push(item);
      return 'active';
    }
    return (model.events ? item.index < pos : item.end < time) ? 'visited' : 'upcoming';
  });
  return { time, states, active };
}
