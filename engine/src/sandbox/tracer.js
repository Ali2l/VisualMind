import { MAX_FRAMES } from '../shared/caps.js';

/** @param {{run:Function}} tracer @param {object} inputs @returns {{frames:object[],overflow:boolean}} */
export function runTracer(tracer, inputs) {
  const frames = [];
  let overflow = false;
  tracer.run(inputs, {
    frame(value) {
      if (frames.length === MAX_FRAMES) overflow = true;
      else frames.push(structuredClone(value));
    }
  });
  return { frames, overflow };
}
