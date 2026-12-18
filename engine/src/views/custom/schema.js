import { SHAPES, object } from '../../shared/shapes.js';
import { MIN_HEIGHT, MAX_HEIGHT } from '../../shared/caps.js';
import { codeFile, checkFile, checkInputs } from './inputs.js';

const base = SHAPES.ViewBase;
export const schema = {
  type: 'custom', figure: false,
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'custom' },
    code: codeFile, data: 'Json', inputs: SHAPES.Flow.fields.inputs,
    height: { kind: 'number', min: MIN_HEIGHT, max: MAX_HEIGHT }
  }, 'id type title code', base.aliases),
  normalize(view) { if (view.level === undefined) view.level = 3; },
  validate(view, ctx) {
    checkFile(view.code, 'code', ctx);
    checkInputs(view.inputs, 'inputs', ctx);
  },
  refs() { return []; },
  addressables() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};
