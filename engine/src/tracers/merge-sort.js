import { cells, defineTracer, indices, numbers } from './frames.js';

export const tracer = defineTracer({
  id: 'merge-sort',
  inputs: [numbers([6, 3, 8, 1, 7, 2])],
  hint: 'merge-sort | array: 2–16 integers [-999,999], [6,3,8,1,7,2]',
  structures: { array: 'bars', aux: 'array', calls: 'callstack' },
  counters: ['comparisons', 'writes'],
  lines: {
    split: 'mergeSort(lo, hi): if lo >= hi return, else mid = floor((lo + hi) / 2)',
    'recurse-left': '  mergeSort(lo, mid)',
    'recurse-right': '  mergeSort(mid + 1, hi)',
    merge: '  copy array[lo..hi] into aux, i = lo, j = mid + 1',
    compare: '  for k = lo to hi choose the smaller remaining head (left on ties)',
    write: '    array[k] = aux[head], advance head',
    done: 'return array'
  }
}, ({ array }, emit, count) => {
  const calls = [];
  const aux = array.map(() => null);
  function sort(lo, hi) {
    const mid = Math.floor((lo + hi) / 2);
    const vars = { lo, mid, hi };
    calls.push({ fn: 'mergeSort', vars: { lo, hi } });
    function step(anchor, event, extra = {}, hl = {}, auxHl = {}) {
      emit(anchor, event, { ...vars, ...extra }, {
        array: cells(array, {}, hl, [], [lo, hi]),
        aux: cells(aux, {}, auxHl, [], [lo, hi]),
        calls: { frames: calls }
      });
    }
    step('split', 'call', {}, { [mid]: 'active' });
    if (lo < hi) {
      step('recurse-left', 'call', {}, { [lo]: 'active' });
      sort(lo, mid);
      step('recurse-right', 'call', {}, { [mid + 1]: 'active' });
      sort(mid + 1, hi);
      for (let k = lo; k <= hi; k++) aux[k] = array[k];
      let i = lo;
      let j = mid + 1;
      step('merge', 'read', { i, j }, {}, { [i]: 'read', [j]: 'read' });
      for (let k = lo; k <= hi; k++) {
        if (i <= mid && j <= hi) {
          count.comparisons++;
          step('compare', 'compare', { i, j, k, left: aux[i], right: aux[j] },
            { [k]: 'active' }, { [i]: 'compare', [j]: 'compare' });
        }
        const head = j > hi || (i <= mid && aux[i] <= aux[j]) ? i++ : j++;
        array[k] = aux[head];
        count.writes++;
        step('write', 'write', { i, j, k, value: array[k] }, { [k]: 'write' }, { [head]: 'read' });
      }
    }
    calls.pop();
  }
  sort(0, array.length - 1);
  emit('done', 'done', {}, {
    array: cells(array, {}, {}, indices(0, array.length - 1)),
    aux: cells(aux), calls: { frames: calls }
  });
  return array;
});
