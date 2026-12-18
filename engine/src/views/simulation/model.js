import { MAX_FRAME_DELTA_MS, MAX_TICK_STEPS } from '../../shared/caps.js';

/** Seconds waiting for the Worker, never more than one batch behind.
 * @param {number} acc @param {number} deltaMs @param {number} speed
 * @param {number} dt @param {boolean} pending */
export function advance(acc, deltaMs, speed, dt, pending) {
  acc += Math.min(MAX_FRAME_DELTA_MS, Math.max(0, deltaMs)) * speed / 1000;
  let steps = 0;
  while (acc >= dt && steps < MAX_TICK_STEPS) {
    steps++;
    acc -= dt;
  }
  const slow = acc >= dt;
  if (slow) acc = 0;
  if (steps && pending) {
    acc = Math.min(acc + steps * dt, MAX_TICK_STEPS * dt);
    steps = 0;
  }
  return { acc, steps, slow };
}

/** Replace a same-time redraw, clear on restart and retain the last window.
 * @param {object[]} history @param {object} frame @param {number} limit */
export function samples(history, frame, limit) {
  const last = history.at(-1);
  const next = !last || frame.time < last.time ? [] :
    history.slice(frame.time === last.time ? 0 : Math.max(0, history.length + 1 - limit));
  if (next.at(-1)?.time === frame.time) next.pop();
  next.push({ time: frame.time, readouts: frame.readouts });
  return next;
}

/** @param {object[]} history @param {object} plot */
export function stripPath(history, plot) {
  const values = history.slice(-plot.window).map(sample => sample.readouts[plot.y]);
  const magnitude = Math.max(...values.map(Math.abs), Number.MIN_VALUE);
  const scaled = values.map(n => n / magnitude);
  const min = Math.min(...scaled), max = Math.max(...scaled);
  return scaled.map((n, i) => (i ? 'L' : 'M') + i * 240 / (plot.window - 1) + ' ' +
    (max === min ? 30 : 58 - (n - min) / (max - min) * 56)).join('');
}
