vx.simulation({
  init() { return { x: 0 }; },
  step(state, params, dt) { state.x += dt * params.speed; },
  readouts(state) { return { distance: state.x }; },
  draw(g, state) {
    g.fill('blue');
    g.circle(10 + state.x, 20, 5);
    g.text('x', 10, 50);
  }
});
