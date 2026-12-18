import { SHAPES, object, array, list, record } from '../../shared/shapes.js';
import * as caps from '../../shared/caps.js';
import { codeFile, checkFile, checkInputs, uniqueIds } from '../custom/inputs.js';

const base = SHAPES.ViewBase;
const size = { kind: 'number', min: caps.MIN_WORLD_SIZE, max: caps.MAX_WORLD_SIZE };
const preset = object({ label: 'Label', values: SHAPES.Scenario.fields.given, text: 'Text' }, 'label values');
const readout = object({
  id: 'Id', label: 'Label', unit: 'String', text: 'Text',
  digits: { kind: 'number', integer: true, min: caps.MIN_DIGITS, max: caps.MAX_DIGITS }
}, 'id label');
const plot = object({
  id: 'Id', label: 'Label', y: 'Id',
  window: { kind: 'number', integer: true, min: caps.MIN_PLOT_WINDOW, max: caps.MAX_PLOT_WINDOW }
}, 'id label y');

export const schema = {
  type: 'simulation', figure: true,
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'simulation' }, model: codeFile,
    params: SHAPES.Flow.fields.inputs, presets: array(preset), readouts: array(readout), plots: array(plot),
    dt: { kind: 'number', min: caps.MIN_DT, max: caps.MAX_DT },
    world: object({ width: size, height: size, unit: 'String' }, 'width height'), assumptions: array('Text')
  }, 'id type title model', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    if (view.dt === undefined) view.dt = caps.DEFAULT_DT;
    for (const r of list(view.readouts)) if (record(r) && r.digits === undefined) r.digits = caps.DEFAULT_READOUT_DIGITS;
    for (const p of list(view.plots)) if (record(p) && p.window === undefined) p.window = caps.DEFAULT_PLOT_WINDOW;
  },
  validate(view, ctx) {
    checkFile(view.model, 'model', ctx);
    const check = checkInputs(view.params, 'params', ctx);
    list(view.presets).forEach((p, i) => check(p?.values, 'presets[' + i + '].values'));
    const ids = uniqueIds(view.readouts, 'readouts', ctx);
    list(view.plots).forEach((p, i) => {
      if (!ids.has(p?.y)) ctx.report('E034', 'plots[' + i + '].y', p?.y);
    });
  },
  refs() { return []; },
  addressables() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};
