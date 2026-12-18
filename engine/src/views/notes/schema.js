import { SHAPES, object, array } from '../../shared/shapes.js';
import { MAX_BLOCKS, MIN_LEVEL } from '../../shared/caps.js';

const base = SHAPES.ViewBase;
export const schema = {
  type: 'notes',
  shape: object({ ...base.fields, type: { kind: 'const', value: 'notes' }, blocks: array('Block', MAX_BLOCKS) },
    'id type title blocks', base.aliases),
  figure: false,
  normalize(view) {
    if (!Object.hasOwn(view, 'level')) view.level = MIN_LEVEL;
  },
  validate() {},
  refs() { return []; },
  addressables() { return []; },
  cursors() { return []; }
};
