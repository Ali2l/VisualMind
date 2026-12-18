import { cells, defineTracer, indices, numbers, select } from './frames.js';

export const tracer = defineTracer({
  id: 'quick-sort',
  inputs: [numbers([6, 3, 8, 1, 7, 2]), select('pivot', ['last', 'first', 'middle'])],
  hint: 'quick-sort | array: 2–16 integers [-999,999], [6,3,8,1,7,2] | pivot: last (default), first or middle',
  structures: { array: 'bars', calls: 'callstack' },
  counters: ['comparisons', 'swaps'],
  lines: {
    partition: 'quickSort(lo, hi): if lo >= hi return',
    pivot: '  move chosen pivot to hi, i = lo',
    compare: '  for j = lo to hi - 1 if array[j] < pivot',
    swap: '    swap array[i], array[j] and advance i',
    'place-pivot': '  swap array[i], array[hi]',
    'recurse-left': '  quickSort(lo, i - 1)',
    'recurse-right': '  quickSort(i + 1, hi)',
    done: 'return array'
  }
}, ({ array, pivot }, emit, count) => {
  const calls = [];
  const sorted = [];
  function swap(i, j) {
    if (i === j) return;
    [array[i], array[j]] = [array[j], array[i]];
    count.swaps++;
  }
  function sort(lo, hi) {
    const vars = { lo, hi };
    calls.push({ fn: 'quickSort', vars: { lo, hi } });
    function step(anchor, event, hl, ptr = {}) {
      emit(anchor, event, vars, {
        array: cells(array, ptr, hl, sorted, [lo, hi]), calls: { frames: calls }
      });
    }
    if (lo === hi) sorted.push(lo);
    step('partition', 'call', { [lo]: 'active' });
    if (lo < hi) {
      const p = pivot === 'last' ? hi : pivot === 'first' ? lo : Math.floor((lo + hi) / 2);
      vars.pivot = array[p];
      swap(p, hi);
      let i = lo;
      vars.i = i;
      step('pivot', p === hi ? 'read' : 'swap', { [p]: 'swap', [hi]: 'pivot' }, { i });
      for (let j = lo; j < hi; j++) {
        vars.i = i;
        vars.j = j;
        vars.value = array[j];
        count.comparisons++;
        step('compare', 'compare', { [hi]: 'pivot', [j]: 'compare' }, { i, j });
        if (array[j] < vars.pivot) {
          if (i !== j) {
            swap(i, j);
            step('swap', 'swap', { [i]: 'swap', [j]: 'swap', [hi]: 'pivot' }, { i, j });
          }
          i++;
        }
      }
      delete vars.j;
      delete vars.value;
      vars.i = i;
      swap(i, hi);
      sorted.push(i);
      step('place-pivot', i === hi ? 'info' : 'swap', { [hi]: 'swap', [i]: 'pivot' }, { i });
      if (lo < i) {
        step('recurse-left', 'call', { [i]: 'sorted', [lo]: 'active' });
        sort(lo, i - 1);
      }
      if (i < hi) {
        step('recurse-right', 'call', { [i]: 'sorted', [hi]: 'active' });
        sort(i + 1, hi);
      }
    }
    calls.pop();
  }
  sort(0, array.length - 1);
  emit('done', 'done', {}, {
    array: cells(array, {}, {}, indices(0, array.length - 1)), calls: { frames: calls }
  });
  return array;
});
