import { diffJson, walkJson } from '../../shared/jsondiff.js';
import { getPath } from '../../shared/jsonpath.js';
import { jsonModel } from '../../ui/json-view.js';
import { lineageEnd, payloadSlot } from './schema.js';

// The JSON component already handles identity-matched arrays and type changes.
// Keep deletion paths in the old coordinates and marks on both sides separately.
function changes(value, before, explicit) {
  const marks = before === undefined ? Object.create(null) : diffJson(before, value);
  if (before === undefined && !explicit) return marks;
  const expanded = new Map(), limits = new Map();
  walkJson(value, (v, path) => {
    if (v && typeof v === 'object') expanded.set(path, true);
    if (Array.isArray(v)) limits.set(path, v.length);
  });
  const { rows } = jsonModel(value, { before, marks: explicit, expanded, limits });
  for (const row of rows) if (row.mark) marks[row.path] = row.mark;
  for (const [path, detail] of Object.entries(explicit ?? {})) {
    if (getPath(value, path) !== undefined || getPath(before, path) !== undefined) {
      marks[path] = typeof detail === 'string' ? detail : detail.mark;
    }
  }
  return marks;
}

/** @param {object} view @param {object} [resolution] */
export function dataModel(view, resolution) {
  const stages = [];
  const byId = new Map(), byBeat = new Map();
  const steps = new Map(resolution?.steps.map(step => [step.id, step]));
  const source = resolution?.steps ?? view.stages;
  source.forEach((item, i) => {
    const slot = resolution ? payloadSlot(item) : 'value';
    if (!slot || (view.channel && item.channel !== view.channel)) return;
    const value = item[slot], beat = resolution ? resolution.beatOf[i] : i;
    const paired = slot === 'out' && Object.hasOwn(item, 'in');
    let before = stages.at(-1)?.value;
    if (paired) before = item.in;
    else if (item.against !== undefined) {
      const base = item.base[slot];
      before = base ? steps.get(base.stepId)?.[base.slot] : undefined;
    }
    const compare = before !== undefined && (!paired || !!item.base.out);
    const stage = {
      id: item.id, label: item.label, at: item.at ?? item.to, op: item.op, text: item.text,
      format: item.format ?? 'json', status: item.status, refs: item.refs, outcome: item.outcome,
      value, before, compare, paired, beat, index: stages.length, explicit: item.marks,
      marks: changes(value, compare ? before : undefined, item.marks)
    };
    stages.push(stage);
    byId.set(stage.id, stage);
    if (!byBeat.has(beat)) byBeat.set(beat, []);
    byBeat.get(beat).push(stage);
  });
  const lineage = (view.lineage ?? []).map(link => ({
    from: lineageEnd(link.from), to: lineageEnd(link.to), op: link.op
  })).filter(link => [link.from, link.to].every(end => getPath(byId.get(end.id)?.value, end.path) !== undefined));
  return { stages, byBeat, byId, lineage, positions: Array.from(byBeat.keys()) };
}

/** @param {object} model @param {number} pos */
export function dataPosition(model, pos) {
  const active = model.byBeat.get(pos) ?? [];
  const states = model.stages.map(stage => stage.beat === pos ? 'active' : stage.beat < pos ? 'visited' : 'upcoming');
  const next = model.positions.find(n => n > pos);
  const previous = model.positions.filter(n => n < pos).at(-1);
  return { active, states, next: next ?? pos, previous: previous ?? -1 };
}
