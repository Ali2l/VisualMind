import { graphTracer } from './bfs.js';

export const tracer = graphTracer('dfs', {
  init: 'stack = [start]',
  loop: 'while stack is not empty, node = top(stack)',
  visit: '  on first arrival visit(node)',
  pop: '  if all neighbors checked then pop() and continue',
  neighbor: '  next = next unchecked neighbor of node',
  push: '  if next is unvisited then push(next)',
  done: 'return order'
}, (stack, neighbors, step) => {
  const cursor = new Map();
  step('init', 'push', stack[0]);
  while (stack.length) {
    const node = stack.at(-1);
    step('loop', 'info', node);
    if (!cursor.has(node)) {
      cursor.set(node, 0);
      step('visit', 'visit', node);
    }
    const i = cursor.get(node);
    if (i === neighbors.get(node).length) {
      stack.pop();
      step('pop', 'pop', node);
      continue;
    }
    const next = neighbors.get(node)[i];
    cursor.set(node, i + 1);
    step('neighbor', 'read', node, next);
    if (!cursor.has(next)) {
      stack.push(next);
      step('push', 'push', node, next);
    }
  }
});
