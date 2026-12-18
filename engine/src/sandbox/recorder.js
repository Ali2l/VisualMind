import { DEFAULT_FONT, MAX_COMMANDS, MAX_DRAW_POINTS } from '../shared/caps.js';
import { operations } from '../shared/protocol.js';

const optionalLast = new Set(['stroke', 'font', 'rect', 'poly', 'text']);

/** @returns {{g: Record<string, Function>, list: Array<unknown[]>}} */
export function createRecorder() {
  const g = Object.create(null);
  const list = [];
  let points = 0;
  for (const [name, checks] of operations) {
    g[name] = (...args) => {
      if (list.length >= MAX_COMMANDS) throw new Error('Too many drawing commands.');
      if (optionalLast.has(name) && args.length >= checks.length - 1 && args[checks.length - 1] === undefined) {
        args[checks.length - 1] = null;
      }
      if (args.length !== checks.length || !checks.every((check, i) => check(args[i]))) {
        throw new Error('Invalid drawing arguments.');
      }
      if (name === 'poly') {
        const count = args[0].length;
        if (points + count > MAX_DRAW_POINTS) throw new Error('Too many points.');
        points += count;
      }
      // Snapshot points and options before the next author call can change them.
      list.push([name, ...args.map(arg => arg && typeof arg === 'object' ? structuredClone(arg) : arg)]);
    };
  }
  return { g: Object.freeze(g), list };
}

/** @param {string} text @param {number} [size] @returns {{width:number}} */
export function measureText(text, size = DEFAULT_FONT) {
  return { width: 0.6 * size * text.length };
}

/** @param {Record<string,Function>} g @param {number} x @param {number} y @param {number} size */
export function diamond(g, x, y, size) {
  g.poly([[x, y - size], [x + size, y], [x, y + size], [x - size, y]], true);
}
