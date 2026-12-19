vx.simulation({
  init() { return { angle: 0.65, velocity: 0 }; },
  step(s, p, dt) {
    s.velocity -= 9.81 * Math.sin(s.angle) * dt / p.length;
    s.angle += s.velocity * dt;
  },
  readouts(s) { return { angle: s.angle, velocity: s.velocity }; },
  draw(g, s, p) {
    const x = 200 + 95 * p.length * Math.sin(s.angle);
    const y = 32 + 95 * p.length * Math.cos(s.angle);
    g.stroke('muted', 2);
    g.line(140, 32, 260, 32);
    g.stroke('text', 3);
    g.line(200, 32, x, y);
    g.fill('text');
    g.circle(200, 32, 5);
    g.fill('blue');
    g.circle(x, y, 14);
  }
});
