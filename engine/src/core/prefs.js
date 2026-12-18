import { langsOf } from '../shared/text.js';
import { getPath } from '../shared/jsonpath.js';
import { record } from '../shared/shapes.js';

export const themes = ['auto', 'light', 'dark'];

/** Validate before merging so a bad higher-priority field never masks a valid one.
 * @param {object} doc @param {object} data */
export function preferences(doc, data) {
  const result = {};
  if (!record(data)) return result;
  if (langsOf(doc).includes(data.lang)) result.lang = data.lang;
  if (themes.includes(data.theme)) result.theme = data.theme;
  if (['instant', 'full'].includes(data.motion)) result.motion = data.motion;
  for (const key of ['keys', 'predict']) if (typeof data[key] === 'boolean') result[key] = data[key];
  return result;
}

/** @param {object} doc @param {object} stored @param {object} hash @param {boolean} reduced */
export function resolvePrefs(doc, stored, hash, reduced = false) {
  return { lang: doc.meta.lang, theme: 'auto', keys: true, predict: false, motion: reduced ? 'instant' : 'full',
    ...preferences(doc, stored), ...preferences(doc, hash) };
}

function read(key) {
  try {
    const value = JSON.parse(globalThis.localStorage.getItem(key));
    if (record(value)) return value;
  } catch { /* File origins may deny storage. */ }
  return {};
}

function save(key, data) {
  try { globalThis.localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* The in-memory state remains usable. */ }
}

/** @param {object} doc */
export function createPrefs(doc) {
  const key = 'vx:doc:' + doc.rendered.docId;
  const stored = read('vx:prefs');
  const saved = read(key).checks;
  const checks = Object.create(null);
  for (const [path, indices] of Object.entries(record(saved) ? saved : {})) {
    const block = getPath(doc, path);
    if (block?.t !== 'steps' || !Array.isArray(indices) || !Array.isArray(block.items)) continue;
    checks[path] = indices.filter(i => Number.isInteger(i) && i >= 0 && i < block.items.length);
  }
  return {
    stored,
    persist(field, value) {
      if (!['lang', 'theme', 'keys', 'predict'].includes(field)) return;
      // Retain a global language unused by this document and any read-only motion setting.
      const data = read('vx:prefs');
      const next = preferences(doc, data);
      if (['ar', 'en'].includes(data.lang)) next.lang = data.lang;
      save('vx:prefs', { ...next, [field]: value });
    },
    checks: {
      get all() { return checks; },
      get: path => checks[path] ?? [],
      set(path, indices) {
        checks[path] = indices;
        save(key, { checks });
      }
    }
  };
}
