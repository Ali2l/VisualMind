vx.tracer({
  structures: [{ id: 'items', type: 'array' }],
  run(input, t) {
    const values = [input.start];
    t.frame({ line: 1, s: { items: { values } } });
    values.push(input.start + 1);
    t.frame({ line: 2, s: { items: { values } } });
  }
});
