// Re-evaluate the same instant for each set of launch conditions.
function trajectory({ angle, speed, gravity }, elapsed) {
  const radians = angle * Math.PI / 180;
  const vx0 = speed * Math.cos(radians);
  const vy0 = speed * Math.sin(radians);
  const flight = 2 * vy0 / gravity;
  const time = Math.min(elapsed, flight);
  const height = t => Math.max(0, t * (vy0 - gravity * t / 2));
  return {
    vx0, flight, time, height, x: vx0 * time, y: height(time),
    range: vx0 * flight, peak: height(flight / 2)
  };
}

vx.simulation({
  init() { return 0; },
  step(elapsed, params, dt) { return elapsed + dt; },
  readouts(elapsed, params) {
    const { x, y, range, peak, flight } = trajectory(params, elapsed);
    return { x, y, range, peak, flight };
  },
  draw(g, elapsed, params, view) {
    const path = trajectory(params, elapsed);
    const X = metres => 50 + 10 * metres;
    const Y = metres => 290 - 10 * metres;
    const point = t => [X(path.vx0 * t), Y(path.height(t))];
    const arc = until => Array.from({ length: 81 }, (_, i) => point(until * i / 80));

    g.font(15, { mono: true });
    g.fill('muted');
    g.stroke('line', 1);
    for (let x = 0; x <= 50; x += 10) {
      g.line(X(x), Y(0), X(x), Y(25));
      g.text(String(x), X(x), 312, { align: 'center' });
    }
    for (let y = 5; y <= 25; y += 5) {
      g.line(X(0), Y(y), X(50), Y(y));
      g.text(String(y), 38, Y(y), { align: 'end', baseline: 'middle' });
    }
    g.stroke('muted', 2);
    g.line(X(0), Y(0), X(50), Y(0));
    g.line(X(0), Y(0), X(0), Y(25));
    g.text('y (m)', 30, 22);
    g.text('x (m)', 500, 335);

    g.fill(null);
    g.stroke('blue', 2);
    g.dash(6, 5);
    g.poly(arc(path.flight));
    g.dash(0, 0);
    g.stroke('blue', 4);
    g.poly(arc(path.time));
    // Equal time intervals show how the horizontal speed stays constant.
    g.stroke(null);
    g.fill('blue');
    for (let i = 1; i < 8; i++) {
      const t = path.flight * i / 8;
      if (t <= path.time) g.circle(...point(t), 4);
    }
    g.fill(null);
    g.stroke('muted', 1);
    g.line(X(path.x), Y(0), X(path.x), Y(path.y));
    g.stroke('green', 3);
    g.circle(X(path.range), Y(0), 9);
    g.stroke('surface', 2);
    g.fill('orange');
    g.circle(X(path.x), Y(path.y), 7);
    g.fill('text');
    g.font(16, { bold: true });
    g.text(view.lang === 'ar' ? 'مسار توضيحي' : 'Illustrative trajectory', 548, 22,
      { align: view.lang === 'ar' ? 'start' : 'end' });
  }
});
