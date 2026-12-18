import { SHAPES, object, array, enumeration, list, record } from '../../shared/shapes.js';
import { MAX_PARTICIPANTS } from '../../shared/caps.js';
import { expandedPaths, ORIGIN } from '../../shared/normalize.js';
import { participants } from './model.js';

const base = SHAPES.ViewBase;
const participant = object({ id: 'Id', name: 'Label', kind: 'Kind' }, 'id', { label: 'name', title: 'name' });
const frame = object({
  kind: enumeration('loop alt opt par critical'), label: 'Label', from: 'Id', to: 'Id', scenario: 'Id'
}, 'kind label from to');

export const schema = {
  type: 'sequence',
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'sequence' }, flow: 'Id', scenario: 'Id',
    participants: array({ kind: 'union', items: ['Id', participant] }, MAX_PARTICIPANTS),
    frames: array(frame), reveal: enumeration('progressive all')
  }, 'id type title flow', base.aliases),
  normalize(view, ctx) {
    if (view.level === undefined) view.level = 3;
    if (view.reveal === undefined) view.reveal = 'progressive';
    if (record(view.flow)) view.flow = ctx.addFlow(view.id + '.flow', view.flow);
  },
  validate(view, ctx) {
    const flow = ctx.flow(view.flow);
    const lanes = participants(view, flow);
    if (view.participants === undefined && lanes.length > MAX_PARTICIPANTS) ctx.report('E006', 'participants', lanes.length);
    const ids = new Set();
    for (const [i, lane] of lanes.entries()) {
      if (ids.has(lane.id)) ctx.report('E010', 'participants[' + i + ']', lane.id);
      ids.add(lane.id);
    }
    if (!flow) return;
    const paths = expandedPaths(flow);
    for (const [i, box] of list(view.frames).entries()) {
      if (!record(box)) continue;
      const field = 'frames[' + i + ']';
      const path = [...paths.values()].find(p => (!box.scenario || box.scenario === p.scenario.id) &&
        p.indices.has(box.from) && p.indices.has(box.to));
      if (!path) ctx.report('E075', field, box.from);
      else for (const end of ['from', 'to']) {
        if (path.steps[path.indices.get(box[end])][ORIGIN]?.generated) ctx.report('W235', field + '.' + end, box[end]);
      }
    }
  },
  refs(view) {
    const refs = [{ space: 'flow', path: 'flow', id: view.flow }];
    if (view.scenario) refs.push({ space: 'scenario', path: 'scenario', id: view.scenario });
    list(view.frames).forEach((box, i) => {
      if (box?.scenario) refs.push({ space: 'scenario', path: 'frames[' + i + '].scenario', id: box.scenario });
    });
    return refs;
  },
  addressables(view, ctx) {
    return participants(view, ctx.flow(view.flow), ctx.doc.entities).map(({ id, name }) =>
      ({ id, label: name, type: 'entity', entity: ctx.entity(id) ? id : undefined }));
  },
  cursors(view) {
    return [{ key: view.scenario ? view.flow + '@' + view.id : view.flow, flowId: view.flow, scenario: view.scenario }];
  },
  endpoint(view, id, ctx) {
    // Every inherited endpoint also occurs in a defining scenario. Checking
    // membership here does not require re-expanding all the paths per step.
    const found = view.participants === undefined
      ? list(ctx.flow(view.flow)?.scenarios).some(s => list(s?.steps).some(step => step && !step.use &&
        (step.from === id || step.to === id || step.at === id)))
      : list(view.participants).some(p => (typeof p === 'string' ? p : p?.id) === id);
    return found ? { how: 'node', id } : { how: 'off', id: null };
  }
};
