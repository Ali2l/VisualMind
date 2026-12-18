import { parseRich, pickText } from '../shared/text.js';

export const speeds = [0.5, 1, 1.5, 2, 4];

function length(tokens) {
  let count = 0;
  for (const token of tokens) {
    if (token.text) count += [...token.text].length;
    if (token.children) count += length(token.children);
    if (token.items) for (const row of token.items) count += length(row);
  }
  return count;
}

/** Position duration in milliseconds. Steps already contain evaluated text.
 * @param {object[]} steps @param {string} lang @param {number} [speed] @param {string} [kind] */
export function beatDuration(steps, lang, speed = 1, kind = 'flow') {
  if (kind === 'algorithm') return 450 / speed;
  const sync = steps.filter(step => !step.async);
  const durations = (sync.length ? sync : steps).map(step => step.dur ?? 1);
  const travel = kind === 'flow' ? Math.min(4, Math.max(0.5, ...durations)) : 1;
  let count = 0;
  for (const step of steps) {
    for (const field of [step.label ?? step.title, step.text, kind === 'data' && step.op]) {
      if (field) count += length(parseRich(pickText(field, lang).s));
    }
  }
  return (900 * travel + Math.min(12000, Math.max(1200, 60 * count))) / speed;
}

/** One timer for the active player. Remaining time is measured at speed one,
 * independently of decorative animation and reduced motion.
 * @param {Function} advance */
export function createPlayback(advance) {
  let timer, started, remaining, speed, key, pos;

  function stop() {
    clearTimeout(timer);
    timer = undefined;
  }

  function sync(player, state) {
    if (!state.playing || player?.key !== state.playing) return stop();
    const now = performance.now();
    if (timer !== undefined && key === player.key && pos === player.pos) {
      if (speed === state.speed) return;
      remaining = Math.max(0, remaining - (now - started) * speed);
    } else {
      key = player.key;
      pos = player.pos;
      remaining = pos < 0 || state.tour?.playInto ? 0 : player.ms(pos);
    }
    stop();
    started = now;
    speed = state.speed;
    timer = setTimeout(() => {
      timer = undefined;
      advance(key);
    }, remaining / speed);
  }
  return { sync, stop };
}
