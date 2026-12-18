import { cells, defineTracer, indices, numbers } from './frames.js';

export const tracer = defineTracer({
  id: 'insertion-sort',
  inputs: [numbers([5, 2, 9, 1, 6])],
  hint: 'insertion-sort | array: 2–16 integers [-999,999], [5,2,9,1,6]',
  structures: { array: 'bars' },
  counters: ['comparisons', 'writes'],
  lines: {
    outer: 'for i = 1 to length(array) - 1',
    pick: '  key = array[i], j = i',
    compare: '  while j > 0 and array[j - 1] > key',
    shift: '    array[j] = array[j - 1], j = j - 1',
    insert: '  array[j] = key',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  for (let i = 1; i < array.length; i++) {
    const prefix = indices(0, i - 1);
    emit('outer', 'info', { i }, { array: cells(array, { i }, { [i]: 'active' }, prefix) });
    const key = array[i];
    let j = i;
    emit('pick', 'read', { i, key, j }, { array: cells(array, { i }, { [i]: 'read' }, prefix) });
    while (j > 0) {
      const value = array[j - 1];
      count.comparisons++;
      emit('compare', 'compare', { i, j, key, value }, {
        array: cells(array, { j }, { [j - 1]: 'compare', [j]: 'active' })
      });
      if (value <= key) break;
      array[j] = value;
      count.writes++;
      j--;
      emit('shift', 'write', { i, j, key, value }, {
        array: cells(array, { j }, { [j]: 'active', [j + 1]: 'write' })
      });
    }
    array[j] = key;
    count.writes++;
    emit('insert', 'write', { i, j, key }, {
      array: cells(array, { j }, { [j]: 'write' }, indices(0, i))
    });
  }
  emit('done', 'done', {}, { array: cells(array, {}, {}, indices(0, array.length - 1)) });
  return array;
});
