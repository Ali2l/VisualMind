import { cells, defineTracer, numberInput, numbers } from './frames.js';

export const tracer = defineTracer({
  id: 'binary-search',
  inputs: [numbers([2, 5, 8, 12, 16, 23, 38, 56], true), numberInput('target', 23)],
  checks: { array: a => a.every((v, i) => !i || a[i - 1] <= v) },
  hint: 'binary-search | array: 1–24 ascending integers [-999,999], [2,5,8,12,16,23,38,56] | target: integer [-999,999], 23',
  structures: { array: 'array' },
  counters: ['comparisons'],
  lines: {
    init: 'lo = 0, hi = length(array) - 1',
    loop: 'while lo <= hi',
    mid: '  mid = floor((lo + hi) / 2)',
    compare: '  compare array[mid] with target',
    'go-left': '  if greater then hi = mid - 1',
    'go-right': '  if smaller then lo = mid + 1',
    found: '  if equal then return mid',
    'not-found': 'return -1'
  }
}, ({ array, target }, emit, count) => {
  let lo = 0;
  let hi = array.length - 1;
  function step(anchor, event = 'info', mid) {
    const vars = { lo, hi, target };
    const ptr = lo <= hi ? { lo, hi } : {};
    const hl = {};
    if (mid !== undefined) {
      vars.mid = mid;
      vars.value = array[mid];
      ptr.mid = mid;
      hl[mid] = event;
    }
    if (lo > hi) array.forEach((_, i) => { hl[i] = 'dim'; });
    emit(anchor, event, vars, { array: cells(array, ptr, hl, [], lo <= hi ? [lo, hi] : undefined) });
  }

  step('init');
  while (lo <= hi) {
    step('loop');
    const mid = Math.floor((lo + hi) / 2);
    step('mid', 'read', mid);
    count.comparisons++;
    step('compare', 'compare', mid);
    if (array[mid] === target) {
      step('found', 'found', mid);
      return mid;
    }
    if (array[mid] > target) {
      hi = mid - 1;
      step('go-left');
    } else {
      lo = mid + 1;
      step('go-right');
    }
  }
  step('not-found', 'not-found');
  return -1;
});
