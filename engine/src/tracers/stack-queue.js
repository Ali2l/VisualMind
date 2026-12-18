import { defineTracer } from './frames.js';
import { caption } from './strings.js';

const ops = ['push 3', 'push 7', 'pop', 'enqueue 4', 'enqueue 9', 'dequeue'];

function validOp(op) {
  return op === 'pop' || op === 'dequeue' ||
    (/^(push|enqueue) -?\d+$/.test(op) && Math.abs(Number(op.split(' ')[1])) <= 999);
}

export const tracer = defineTracer({
  id: 'stack-queue',
  inputs: [{ id: 'ops', type: 'list', itemType: 'string', minItems: 1, maxItems: 20, value: ops, label: caption({ key: 'input.ops' }) }],
  checks: { ops: list => list.every(validOp) },
  hint: 'stack-queue | ops: 1–20 of push N, pop, enqueue N, dequeue, integer N in [-999,999], ' + JSON.stringify(ops),
  structures: { stack: 'stack', queue: 'queue' },
  counters: ['pushes', 'pops'],
  lines: {
    push: 'push N: append N to stack',
    pop: 'pop: remove last item of stack if present',
    enqueue: 'enqueue N: append N to queue',
    dequeue: 'dequeue: remove first item of queue if present',
    underflow: 'if removal failed then report underflow and continue',
    done: 'return stack, queue'
  }
}, ({ ops }, emit, count) => {
  const stack = [];
  const queue = [];
  for (const [i, op] of ops.entries()) {
    const [name, arg] = op.split(' ');
    const items = name === 'push' || name === 'pop' ? stack : queue;
    const vars = { i, op };
    const state = { stack: { items: stack, hl: {} }, queue: { items: queue, hl: {} } };
    const hl = items === stack ? state.stack.hl : state.queue.hl;
    if (arg !== undefined) {
      vars.value = Number(arg);
      items.push(vars.value);
      count.pushes++;
      hl[items.length - 1] = 'write';
      emit(name, 'push', vars, state);
    } else if (items.length) {
      vars.value = items === stack ? items.pop() : items.shift();
      count.pops++;
      if (items.length) hl[items === stack ? items.length - 1 : 0] = 'active';
      emit(name, 'pop', vars, state);
    } else {
      emit('underflow', 'info', vars, state);
    }
  }
  emit('done', 'done', { operations: ops.length }, {
    stack: { items: stack, hl: {} }, queue: { items: queue, hl: {} }
  });
  return { stack, queue };
});
