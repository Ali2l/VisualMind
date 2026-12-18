import { cells, defineTracer, numberInput, numbers } from './frames.js';

export const tracer = defineTracer({
  id: 'linear-search',
  inputs: [numbers([7, 3, 9, 4, 12, 5], true), numberInput('target', 4)],
  hint: 'linear-search | array: 1–24 integers [-999,999], [7,3,9,4,12,5] | target: integer [-999,999], 4',
  structures: { array: 'array' },
  counters: ['comparisons'],
  lines: {
    loop: 'for i = 0 to length(array) - 1',
    compare: '  if array[i] == target',
    found: '    return i',
    'not-found': 'return -1'
  }
}, ({ array, target }, emit, count) => {
  for (let i = 0; i < array.length; i++) {
    const vars = { i, target, value: array[i] };
    function step(anchor, event, role) {
      emit(anchor, event, vars, { array: cells(array, { i }, { [i]: role }) });
    }
    step('loop', 'read', 'read');
    count.comparisons++;
    step('compare', 'compare', 'compare');
    if (array[i] === target) {
      step('found', 'found', 'found');
      return i;
    }
  }
  emit('not-found', 'not-found', { target }, { array: cells(array) });
  return -1;
});
