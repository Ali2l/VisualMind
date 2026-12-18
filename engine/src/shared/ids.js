import { MAX_ID, MAX_SCENARIO_ID, FIRST_ORDINAL } from './caps.js';

export const ID_RE = new RegExp(`^[A-Za-z][A-Za-z0-9_.-]{0,${MAX_ID - 1}}$`);
const reserved = new Set(['constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
const types = new Set(['entity', 'edge', 'group', 'span', 'stage', 'cell', 'file', 'point']);

/** @param {unknown} s @returns {boolean} */
export function isId(s) {
  return typeof s === 'string' && ID_RE.test(s) && !reserved.has(s);
}

/** @param {string} s @returns {string|null} */
export function slug(s) {
  if (typeof s !== 'string') return null;
  const part = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!part) return null;
  const id = part.slice(0, MAX_ID).replace(/-$/, '');
  return isId(id) ? id : ('id-' + id).slice(0, MAX_ID).replace(/-$/, '');
}

/** @param {string} scenarioId @param {number} n @returns {string|null} */
export function stepId(scenarioId, n) {
  if (!isId(scenarioId) || scenarioId.length > MAX_SCENARIO_ID ||
      !Number.isSafeInteger(n) || n < FIRST_ORDINAL) return null;
  const id = `${scenarioId}.${n}`;
  return isId(id) ? id : null;
}

/** @param {string} from @param {string} to @param {number} [n] @returns {string|null} */
export function edgeKey(from, to, n = FIRST_ORDINAL) {
  if (!isId(from) || !isId(to) || !Number.isSafeInteger(n) || n < FIRST_ORDINAL) return null;
  return `${from}>${to}` + (n === FIRST_ORDINAL ? '' : '#' + n);
}

/** @param {string} key @returns {{id:string}|{from:string,to:string,n:number}|null} */
export function parseEdgeKey(key) {
  if (isId(key)) return { id: key };
  if (typeof key !== 'string') return null;
  const match = /^([^>]+)>([^#]+)(?:#(\d+))?$/.exec(key);
  if (!match) return null;
  const [, from, to, suffix] = match;
  const n = Number(suffix ?? FIRST_ORDINAL);
  return edgeKey(from, to, n) === key ? { from, to, n } : null;
}

/** @param {{type:string,id:string}} sel @returns {string|null} */
export function formatSel(sel) {
  if (!sel || !Object.hasOwn(sel, 'type') || !Object.hasOwn(sel, 'id')) return null;
  const { type, id } = sel;
  if (!types.has(type) || typeof id !== 'string') return null;
  if (type === 'edge' ? !parseEdgeKey(id) : !isId(id)) return null;
  return `${type}:${id}`;
}

/** @param {string} str @returns {{type:string,id:string}|null} */
export function parseSel(str) {
  if (typeof str !== 'string') return null;
  const split = str.indexOf(':');
  const type = split < 0 ? 'entity' : str.slice(0, split);
  const sel = { type, id: str.slice(split + 1) };
  return formatSel(sel) ? sel : null;
}
