import { cells, defineTracer, indices, numbers } from './frames.js';

export const tracer = defineTracer({
  id: 'bubble-sort',
  inputs: [numbers([5, 2, 9, 1, 6])],
  hint: 'bubble-sort | array: 2–16 integers [-999,999], [5,2,9,1,6]',
  structures: { array: 'bars' },
  counters: ['comparisons', 'swaps'],
  lines: {
    outer: 'for end = length(array) - 1 downto 1',
    inner: '  for i = 0 to end - 1',
    compare: '    if array[i] > array[i + 1]',
    swap: '      swap array[i], array[i + 1]',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  const last = array.length - 1;
  for (let end = last; end > 0; end--) {
    const sorted = indices(end + 1, last);
    emit('outer', 'info', { end }, { array: cells(array, { end }, {}, sorted) });
    for (let i = 0; i < end; i++) {
      const j = i + 1;
      const vars = { end, i, j, left: array[i], right: array[j] };
      function step(anchor, event) {
        emit(anchor, event, vars, { array: cells(array, { i, j }, { [i]: event, [j]: event }, sorted) });
      }
      step('inner', 'read');
      count.comparisons++;
      step('compare', 'compare');
      if (array[i] > array[j]) {
        [array[i], array[j]] = [array[j], array[i]];
        count.swaps++;
        step('swap', 'swap');
      }
    }
  }
  emit('done', 'done', {}, { array: cells(array, {}, {}, indices(0, last)) });
  return array;
});
