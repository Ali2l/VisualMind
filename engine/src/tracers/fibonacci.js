import { cells, defineTracer, numberInput, select } from './frames.js';

export const tracer = defineTracer({
  id: 'fibonacci',
  inputs: [numberInput('n', 6, 0, 12), select('method', ['recursive', 'memo', 'iterative'])],
  hint: 'fibonacci | n: integer 0–12, 6 | method: recursive (default), memo or iterative',
  structures: { calls: 'callstack', memo: 'map', values: 'array' },
  counters: ['calls', 'additions'],
  lines: {
    'memo-hit': 'if memo contains k then return memo[k]',
    base: 'if k < 2 then value = k',
    recurse: 'else if recursive or memo then find fib(k - 1) and fib(k - 2)',
    add: 'if k >= 2 then value = values[k - 1] + values[k - 2]',
    'memo-store': 'if memoizing then memo[k] = value',
    return: 'return value',
    done: 'return fib(n), or values[n] after iterating k = 0 to n'
  }
}, ({ n, method }, emit, count) => {
  const calls = [];
  const memo = new Map();
  const values = Array(n + 1).fill(null);
  function step(anchor, event, k, extra = {}) {
    const role = event === 'done' ? 'found' : event === 'call' ? 'active' : event === 'return' ? 'read' : event;
    emit(anchor, event, { n, method, k, ...extra }, {
      calls: { frames: calls },
      memo: { entries: Array.from(memo), hl: anchor.startsWith('memo-') ? { [k]: role } : {} },
      values: cells(values, { k }, { [k]: role })
    });
  }
  function base(k) {
    values[k] = k;
    step('base', 'write', k, { value: k });
  }
  function add(k, previous, beforePrevious) {
    values[k] = previous + beforePrevious;
    count.additions++;
    step('add', 'write', k, { previous, beforePrevious, value: values[k] });
  }
  function fib(k) {
    count.calls++;
    const frame = { fn: 'fib', vars: { k } };
    calls.push(frame);
    const key = String(k);
    if (memo.has(key)) {
      values[k] = memo.get(key);
      step('memo-hit', 'read', k, { value: values[k] });
    } else {
      if (k < 2) base(k);
      else {
        step('recurse', 'call', k);
        add(k, fib(k - 1), fib(k - 2));
      }
      if (method === 'memo') {
        memo.set(key, values[k]);
        step('memo-store', 'write', k, { value: values[k] });
      }
    }
    frame.ret = values[k];
    step('return', 'return', k, { value: frame.ret });
    calls.pop();
    return frame.ret;
  }
  if (method === 'iterative') {
    for (let k = 0; k <= n; k++) {
      if (k < 2) base(k);
      else add(k, values[k - 1], values[k - 2]);
    }
  } else fib(n);
  step('done', 'done', n, { value: values[n] });
  return values[n];
});
