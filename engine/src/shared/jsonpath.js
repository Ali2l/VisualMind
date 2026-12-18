const reserved = new Set(['__proto__', 'constructor', 'prototype']);

/** Undefined distinguishes an unresolved path from a JSON null.
 * @param {unknown} value @param {string} path @returns {unknown}
 */
export function getPath(value, path) {
  if (typeof path !== 'string') return undefined;
  const segment = /(\.?)([A-Za-z_$][\w$]*)|\[(?:(\d+)|("(?:[^"\\]|\\.)*"))\]/y;
  for (let at = 0; at < path.length; at = segment.lastIndex) {
    if (!value || typeof value !== 'object') return undefined;
    const part = segment.exec(path);
    if (!part || Array.isArray(value) !== (part[3] !== undefined)) return undefined;
    let key = part[2];
    if (key !== undefined) {
      if (part[1] !== (at ? '.' : '')) return undefined;
    } else if (part[3] !== undefined) {
      key = Number(part[3]);
    } else {
      try {
        key = JSON.parse(part[4]);
      } catch {
        return undefined;
      }
    }
    if (reserved.has(key) || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}
