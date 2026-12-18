import { object, list, record, own } from '../../shared/shapes.js';
import { coerceInput, defaultsOf, overlay } from '../../shared/inputs.js';
import { parseExpr, namesOf, evalExpr } from '../../shared/expr.js';
import { MAX_PATH } from '../../shared/caps.js';

export const codeFile = object({ file: 'Path' }, 'file');

/** Disk checks and the code scan remain the renderer's responsibility.
 * @param {object} entry @param {string} field @param {object} ctx */
export function checkFile(entry, field, ctx) {
  const file = entry?.file;
  if (typeof file === 'string' && (file.length > MAX_PATH || !file.endsWith('.js') ||
      /[\\:\x00-\x1f]/.test(file) || file.split('/').some(s => !s || s === '.' || s === '..'))) {
    ctx.report('E100', field + '.file', file);
  }
}

/** @param {object[]} items @param {string} path @param {object} ctx */
export function uniqueIds(items, path, ctx) {
  const ids = new Set();
  list(items).forEach((item, i) => {
    if (typeof item?.id !== 'string') return;
    if (ids.has(item.id)) ctx.report('E010', path + '[' + i + '].id', item.id);
    ids.add(item.id);
  });
  return ids;
}

/** @param {string} source @param {Set<string>} names @param {string} path @param {object} ctx */
export function expression(source, names, path, ctx) {
  const { ast, error } = parseExpr(source);
  if (error) ctx.report(error.code, path, error.message);
  else for (const id of namesOf(ast)) if (!names.has(id)) ctx.report('E044', path, id);
  return ast;
}

/** Check defaults and each complete overlay, including predicates across inputs.
 * @param {object[]} items @param {string} field @param {object} ctx */
export function checkInputs(items, field, ctx) {
  const ids = uniqueIds(items, field, ctx);
  const defaults = defaultsOf(items);
  const rules = new Map();
  for (const [i, item] of list(items).entries()) {
    if (typeof item?.validate === 'string') {
      rules.set(item.id, expression(item.validate, ids, field + '[' + i + '].validate', ctx));
    }
  }
  function check(values, path, code = 'E046') {
    const scope = overlay(defaults, values);
    for (const key of Object.keys(values ?? {})) if (!ids.has(key)) ctx.report(code, path + '.' + key, key);
    for (const [i, input] of list(items).entries()) {
      if (!record(input)) continue;
      const value = own(scope, input.id);
      const where = path ? path + '.' + input.id : field + '[' + i + '].value';
      const ast = rules.get(input.id);
      const result = ast && evalExpr(ast, scope);
      if (result?.error) ctx.report('E044', field + '[' + i + '].validate', result.error.message);
      if (!coerceInput(input, value).ok || (input.type === 'list' && !Array.isArray(value)) ||
          (['range', 'number'].includes(input.type) && !Number.isFinite(value)) ||
          (result && !result.value)) ctx.report(code, where, input.id);
    }
  }
  check();
  return check;
}
