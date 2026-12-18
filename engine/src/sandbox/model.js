import { MAX_TICK_STEPS, MIN_DT, MAX_DT } from '../shared/caps.js';
import { createRecorder } from './recorder.js';

/** @param {object} model @param {object} params @param {object} view */
export function createModel(model, params, view) {
  let state = model.init(params);
  let time = 0;
  const pointers = [];

  function update(next) {
    if (next !== undefined) state = next;
  }

  function frame() {
    const readouts = model.readouts ? model.readouts(state, params) : Object.create(null);
    const { g, list } = createRecorder();
    model.draw(g, state, params, view);
    return { time, readouts, list };
  }

  return {
    frame,
    params(value) { params = value; },
    env(value) { view = value; },
    pointer(event) { pointers.push(event); },
    tick(steps, dt) {
      if (!Number.isInteger(steps) || steps < 0 || steps > MAX_TICK_STEPS ||
          !Number.isFinite(dt) || dt < MIN_DT || dt > MAX_DT) throw new Error('Invalid tick.');
      if (model.pointer) {
        for (const event of pointers) update(model.pointer(state, event, params));
      }
      pointers.length = 0;
      for (let i = 0; i < steps; i++) {
        update(model.step(state, params, dt, time));
        time += dt;
      }
      return frame();
    }
  };
}
