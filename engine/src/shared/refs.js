import { FIRST_LINE, DEFAULT_SOURCE_LINES } from './caps.js';
import { isId } from './ids.js';

function range(lines) {
  if (typeof lines === 'number') lines = [lines, lines];
  if (!Array.isArray(lines) || lines.length !== 2 ||
      !Object.hasOwn(lines, 0) || !Object.hasOwn(lines, 1)) return null;
  const [start, end] = lines;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
    start >= FIRST_LINE && end >= start ? [start, end] : null;
}

/** @param {unknown} ref @returns {{src:string,lines:[number,number]|null}|null} */
export function parseRef(ref) {
  let src, lines;
  if (typeof ref === 'string') {
    const match = /^([^:]+)(?::(\d+)(?:-(\d+))?)?$/.exec(ref);
    if (!match) return null;
    src = match[1];
    if (match[2]) lines = [Number(match[2]), Number(match[3] ?? match[2])];
  } else {
    if (!ref || Array.isArray(ref) || !Object.hasOwn(ref, 'src') ||
        Object.keys(ref).some(k => k !== 'src' && k !== 'lines')) return null;
    src = ref.src;
    if (Object.hasOwn(ref, 'lines')) lines = ref.lines;
  }
  if (!isId(src)) return null;
  if (lines === undefined) return { src, lines: null };
  const pair = range(lines);
  return pair ? { src, lines: pair } : null;
}

/** Inclusive requested range, before context or clipping.
 * @param {unknown} ref @param {object} source @returns {[number,number]|null}
 */
export function refLines(ref, source) {
  const parsed = parseRef(ref);
  if (!parsed || !source || Object.hasOwn(source, 'cite')) return null;
  if (parsed.lines) return parsed.lines;
  if (Object.hasOwn(source, 'lines')) return range(source.lines);
  if (Object.hasOwn(source, 'code')) {
    if (typeof source.code !== 'string') return null;
    return [FIRST_LINE, source.code.replace(/\n$/, '').split('\n').length];
  }
  return Object.hasOwn(source, 'path') ? [FIRST_LINE, DEFAULT_SOURCE_LINES] : null;
}
