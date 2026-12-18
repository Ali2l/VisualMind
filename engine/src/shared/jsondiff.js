import { MAX_JSON_DEPTH } from './caps.js';

function container(value) {
  return value !== null && typeof value === 'object';
}

function child(path, key, array) {
  if (array) return path + '[' + key + ']';
  return /^[A-Za-z_$][\w$]*$/.test(key)
    ? path + (path ? '.' : '') + key
    : path + '[' + JSON.stringify(key) + ']';
}

/** Preorder, including the root at the empty path.
 * @param {unknown} value @param {(value:unknown,path:string)=>void} visit @returns {void}
 */
export function walkJson(value, visit) {
  function walk(item, path, depth) {
    visit(item, path);
    if (!container(item) || depth >= MAX_JSON_DEPTH) return;
    for (const key of Object.keys(item)) {
      walk(item[key], child(path, key, Array.isArray(item)), depth + 1);
    }
  }
  walk(value, '', 0);
}

// Match duplicate identities in occurrence order. New paths address the new
// array, but removed entries still need their original indices.
function matchArray(before, after, oldKeys, keys) {
  const key = ['id', 'key', 'name'].find(field => {
    const hasKey = item => container(item) && Object.hasOwn(item, field) &&
      (typeof item[field] === 'string' || typeof item[field] === 'number');
    return oldKeys.every(k => hasKey(before[k])) && keys.every(k => hasKey(after[k]));
  });
  if (!key) return null;
  const positions = new Map();
  for (let i = oldKeys.length - 1; i >= 0; i--) {
    const k = oldKeys[i];
    const id = before[k][key];
    if (!positions.has(id)) positions.set(id, []);
    positions.get(id).push(k);
  }
  const matches = new Map();
  for (const k of keys) matches.set(k, positions.get(after[k][key])?.pop());
  return matches;
}

/** @param {unknown} before @param {unknown} after @returns {Record<string,string>} */
export function diffJson(before, after) {
  const marks = Object.create(null);
  function compare(a, b, oldPath, path, depth) {
    if (a === b) return;
    const array = Array.isArray(a);
    if (!container(a) || !container(b) || array !== Array.isArray(b) || depth >= MAX_JSON_DEPTH) {
      marks[path] = 'modified';
      return;
    }

    const oldKeys = Object.keys(a);
    const keys = Object.keys(b);
    const matches = array && matchArray(a, b, oldKeys, keys);
    const kept = matches && new Set(matches.values());
    for (const k of oldKeys) {
      if (kept ? !kept.has(k) : !Object.hasOwn(b, k)) {
        marks[child(oldPath, k, array)] = 'removed';
      }
    }
    for (const k of keys) {
      const next = child(path, k, array);
      const old = matches ? matches.get(k) : k;
      if (old === undefined || !Object.hasOwn(a, old)) marks[next] = 'added';
      else compare(a[old], b[k], child(oldPath, old, array), next, depth + 1);
    }
  }
  compare(before, after, '', '', 0);
  return marks;
}
