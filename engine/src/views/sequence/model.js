import { expandedPaths } from '../../shared/normalize.js';
import { list, own } from '../../shared/shapes.js';
import { parseRich } from '../../shared/text.js';

/** @param {object} view @param {object} flow @param {object} [entities] */
export function participants(view, flow, entities) {
  let items = list(view.participants);
  if (view.participants === undefined) {
    const paths = expandedPaths(flow);
    const ids = new Set();
    // Expansion may visit a parent before its child. Keep document order here.
    for (const scenario of list(flow?.scenarios)) {
      for (const step of paths.get(scenario?.id)?.steps ?? []) {
        for (const id of [step.from, step.to, step.at]) if (typeof id === 'string') ids.add(id);
      }
    }
    items = Array.from(ids);
  }
  return items.map((item, index) => {
    const id = typeof item === 'string' ? item : item?.id;
    const entity = own(entities, id);
    return { id, index, name: item?.name ?? entity?.name ?? id, kind: item?.kind ?? entity?.kind ?? 'process', entity };
  });
}

/** @param {object} view @param {object} flow @param {object} resolution @param {object} [entities] */
export function sequenceModel(view, flow, resolution, entities) {
  const lanes = participants(view, flow, entities);
  const columns = new Map(lanes.map(lane => [lane.id, lane.index]));
  const byId = new Map();
  const firstVisit = new Map();
  let outside = false;
  const rows = resolution.steps.map((step, index) => {
    byId.set(step.id, index);
    const beat = resolution.beatOf[index];
    const from = step.at ?? step.from, to = step.at ?? step.to;
    const start = columns.get(from) ?? lanes.length, end = columns.get(to) ?? lanes.length;
    const missing = [...new Set([from, to])].filter(id => !columns.has(id));
    if (missing.length) outside = true;
    if (step.outcome !== 'skip') {
      for (const id of [from, to]) if (!firstVisit.has(id)) firstVisit.set(id, beat);
    }
    return {
      index, beat, step, from, to, start, end, missing, local: from === to,
      open: step.async || step.kind === 'response' || step.kind === 'event',
      dashed: step.kind === 'response' || step.outcome === 'skip',
      parallel: resolution.beats[beat].length > 1
    };
  });
  const frames = [];
  for (const box of view.frames ?? []) {
    if (box.scenario && box.scenario !== resolution.scenarioId) continue;
    const first = byId.get(box.from), last = byId.get(box.to);
    if (first <= last) frames.push({ first, last, kind: box.kind, label: box.label });
  }
  return { lanes, rows, frames, outside, firstVisit, beats: resolution.beats, reveal: view.reveal };
}

/** Window by row, extending either end to avoid splitting a parallel beat.
 * @param {object} model @param {number} pos @param {boolean} [masked] @param {number} [center]
 */
export function sequencePosition(model, pos, masked = false, center) {
  const { beats, rows, frames } = model;
  const current = beats[pos] ?? [];
  const count = masked || model.reveal !== 'all' ? (current.at(-1) ?? -1) + 1 : rows.length;
  const anchor = Math.max(0, Math.min(count - 1, center ?? current[0] ?? 0));
  let first = 0, end = count;
  if (rows.length > 200 && count) {
    first = beats[rows[Math.max(0, anchor - 40)].beat][0];
    end = beats[rows[Math.min(count - 1, anchor + 40)].beat].at(-1) + 1;
  }
  const visible = rows.slice(first, end).map(row => ({
    ...row, state: row.beat === pos ? 'active' : row.beat < pos ? 'visited' : 'upcoming'
  }));
  const boxes = frames.filter(f => f.first < end && f.last >= first && f.last < count);
  const active = new Set();
  for (const i of current) {
    if (rows[i].step.outcome === 'skip') continue;
    active.add(rows[i].from);
    active.add(rows[i].to);
  }
  const lanes = model.lanes.map(({ id }) =>
    active.has(id) ? 'active' : model.firstVisit.get(id) < pos ? 'visited' : 'upcoming');
  return { rows: visible, lanes, frames: boxes, first, end, count, current };
}

/** @param {object[]} steps */
export function travelMs(steps) {
  let sync = 0, all = 0;
  for (const step of steps) {
    all = Math.max(all, step.dur ?? 1);
    if (!step.async) sync = Math.max(sync, step.dur ?? 1);
  }
  return 900 * Math.min(4, Math.max(0.5, sync || all || 1));
}

function length(item, tx) {
  const label = value => Array.from(tx(value).s.replace(/`([^`]+)`/g, '$1')).length;
  let n = label(item.label ?? item.title);
  if (item.op) n += label(item.op);
  for (const block of parseRich(tx(item.text).s)) {
    const lines = block.type === 'list' ? block.items : [block.children];
    for (const line of lines) for (const token of line) n += Array.from(token.text ?? '').length;
  }
  return n;
}

/** Shared beat semantics for flow, stage and moment players.
 * @param {object} cursor @param {object} host @param {object[]} items @param {number[][]} beats
 */
export function beatPlayer(cursor, host, items, beats) {
  const flow = !!cursor.resolution;
  let seekTarget;
  const marks = beats.map(indices => {
    const group = indices.map(i => items[i]);
    const outcome = ['error', 'warn', 'retry', 'wait', 'info', 'ok', 'skip'].find(k => group.some(x => x.outcome === k));
    return { outcome: outcome ?? 'ok', label: group.map(x => host.tx(x.label ?? x.title).s).join(' · ') };
  });
  return {
    kind: 'beats', key: cursor.key, minPos: flow ? -1 : 0, count: beats.length, beats, marks,
    get pos() { return cursor.pos; },
    get fork() { return cursor.fork?.pos ?? null; },
    diverge: null,
    ms(b) {
      const group = beats[b].map(i => items[i]);
      const chars = group.reduce((sum, item) => sum + length(item, host.tx), 0);
      return (flow ? travelMs(group) : 900) + Math.max(1200, Math.min(12000, chars * 60));
    },
    // A one-beat seek (including a row click) is still instantaneous.
    moved(last, changed) {
      if (!changed.has('pos')) return false;
      const seek = seekTarget === cursor.pos;
      seekTarget = undefined;
      return !seek && last + 1 === cursor.pos;
    },
    seek(b) {
      seekTarget = b;
      host.actions.seek(b);
    }
  };
}
