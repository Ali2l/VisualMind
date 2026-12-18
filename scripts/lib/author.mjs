import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODES } from '../../engine/src/shared/codes.js';
import { getPath } from '../../engine/src/shared/jsonpath.js';
import { normalize } from '../../engine/src/shared/normalize.js';
import { outline as digest } from '../../engine/src/shared/outline.js';
import { array, describe, enumeration, object, own, record, SHAPES } from '../../engine/src/shared/shapes.js';
import { validate } from '../../engine/src/shared/validate.js';
import { UsageError, VxError } from './errors.mjs';
import { validatePathspec, validateRev } from './git.mjs';
import { load } from './load.mjs';
import { writeAtomic } from './output.mjs';
import { redactText } from './redact.mjs';
import { SCHEMAS } from './schemas.mjs';

// This distribution registers notes only. Supply the disk-backed fields the
// CLI must validate until the corresponding view schemas ship in the registry.
const schemas = new Map(Object.entries(SCHEMAS));
function diskView(type, fields, required, check) {
  if (schemas.has(type)) return;
  const base = SHAPES.ViewBase;
  schemas.set(type, {
    type, shape: object({ ...base.fields, ...fields }, 'id type title' + required, base.aliases),
    normalize(view) { if (view.level === undefined) view.level = 1; },
    validate: check, modes: [type], figure: type !== 'custom'
  });
}
const codeFile = object({ file: 'Path' }, 'file');
const inputs = SHAPES.Flow.fields.inputs;
diskView('custom', { code: codeFile, data: 'Json', inputs, height: 'Number' }, ' code');
diskView('algorithm', { tracer: codeFile, inputs, values: SHAPES.Scenario.fields.given,
  code: { kind: 'union', items: [object({ code: 'String', lang: 'Lang' }, 'code'), 'Ref'] },
  lineMap: 'Json' }, ' tracer');
diskView('simulation', {
  model: codeFile, params: inputs,
  presets: array(object({ label: 'Label', values: SHAPES.Scenario.fields.given, text: 'Text' }, 'label values')),
  readouts: array(object({ id: 'Id', label: 'Label', unit: 'String', digits: 'Number', text: 'Text' }, 'id label')),
  plots: array(object({ id: 'Id', label: 'Label', y: 'Id', window: 'Number' }, 'id label y')),
  dt: 'Number', world: object({ width: 'Number', height: 'Number', unit: 'String' }, 'width height'),
  assumptions: array('Text')
}, ' model');
diskView('changes', {
  summary: 'Text', why: 'Text',
  git: object({ root: 'Path', mode: enumeration('working unstaged staged commit range'), base: 'String',
    head: 'String', mergeBase: 'Boolean', paths: array('String'),
    pr: object({ number: 'Number', title: 'String', url: 'External' }) }),
  files: array('FileDiff'), labels: object({ before: 'Label', after: 'Label' }, 'before after'),
  behavior: array(object({ topic: 'Label', before: 'Text', after: 'Text', status: 'Status' }, 'topic before after')),
  impacts: array(object({ entity: 'Id', text: 'Text', risk: enumeration('low medium high'), status: 'Status' }, 'text')),
  regressions: array('Text'), verify: array('Text')
}, '', (view, ctx) => {
  if (!view.git && !view.files) ctx.report('E061', '');
  const git = view.git;
  if (!record(git)) return;
  if ((git.mode === 'range' && !git.base) ||
      (git.mergeBase !== undefined && (git.mode !== 'range' || !git.head))) ctx.report('E064', 'git');
  for (const field of ['base', 'head']) {
    if (git[field] === undefined) continue;
    try { validateRev(git[field]); } catch { ctx.report('E064', 'git.' + field); }
  }
  if (Array.isArray(git.paths) && git.paths.length > 50) ctx.report('E064', 'git.paths');
  else if (Array.isArray(git.paths)) git.paths.forEach((path, i) => {
    try {
      validatePathspec(path);
      if (path.length > 400 || path.includes(':')) ctx.report('E064', 'git.paths[' + i + ']');
    } catch { ctx.report('E064', 'git.paths[' + i + ']'); }
  });
});

/** @param {object} raw @param {boolean} [resolved] */
export function inspect(raw, resolved = false) {
  const doc = normalize(raw, schemas);
  const findings = validate(doc, schemas, { schema: resolved ? 'resolved' : 'authoring' })
    .filter(item => {
      // The shipped RenderedDiff enumeration predates the fifth Git mode.
      return !(resolved && item.code === 'E003' &&
        /^rendered\.diffs(?:\.\w+|\["[\w.-]+"\])\.mode$/.test(item.path) && getPath(doc, item.path) === 'unstaged');
    })
    .map(({ code, path, message, hint }) => ({
      code, path: redactText(path).text, message: redactText(message).text, hint
    }));
  if (!resolved && Array.isArray(doc?.views)) {
    for (const [i, view] of doc.views.entries()) {
      if (view?.type !== 'changes' || !Array.isArray(view.files)) continue;
      for (const [j, file] of view.files.entries()) {
        for (const field of ['withheld', 'skipped', 'untracked']) {
          if (own(file, field) === undefined) continue;
          findings.push({ code: 'E057', path: 'views[' + i + '].files[' + j + '].' + field,
            message: 'The field is reserved for the renderer.', hint: CODES.get('E057').hint });
        }
      }
    }
  }
  return { doc, findings };
}

/** @param {object[]} findings @param {boolean} [strict] */
export function requireValid(findings, strict = false) {
  const item = findings.find(f => f.code.startsWith('E')) ?? (strict && findings[0]);
  if (item) throw new VxError(item.code, item.message, item);
}

/** @param {string} path @param {string} key */
export function childPath(path, key) {
  return path + (/^[A-Za-z_$][\w$]*$/.test(key) ? '.' + key : '[' + JSON.stringify(key) + ']');
}

// Traverse the declared shapes only. JSON payloads are opaque, even if their
// keys resemble a reference, a formula, an input or a translation.
function walk(value, spec, visit, order, path, parent, key) {
  if (spec === 'Block' && (typeof value === 'string' || (record(value) && !Object.hasOwn(value, 't')))) spec = 'Text';
  if (spec === 'StepOrUse') spec = own(value, 'use') === undefined ? 'Step' : 'Use';
  let shape = describe(spec, value, schemas);
  while (typeof shape === 'string') {
    spec = shape;
    shape = describe(spec, value, schemas);
  }
  visit?.(spec, value, path, parent, key);
  if (!value || typeof value !== 'object' || !shape || shape.kind === 'json') return value;
  if (Array.isArray(value)) {
    if (!['array', 'tuple'].includes(shape.kind)) return value;
    return value.map((item, i) => walk(item, shape.kind === 'tuple' ? shape.items[i] : shape.items,
      visit, order, path + '[' + i + ']', value, i));
  }
  const keys = Object.keys(value);
  const fields = shape.fields ?? (shape.kind === 'text' ? { ar: 'String', en: 'String' } : {});
  const canonical = name => own(shape.aliases, name) ?? (name === 'ref' && own(fields, 'refs') ? 'refs' : name);
  if (order && shape.kind !== 'dict') {
    const rank = new Map(Object.keys(fields).map((field, i) => [field, i]));
    keys.sort((a, b) => (rank.get(canonical(a)) ?? Infinity) - (rank.get(canonical(b)) ?? Infinity));
  }
  const result = order ? Object.create(null) : value;
  for (const name of keys) {
    const next = shape.kind === 'dict' ? shape.items : own(fields, canonical(name));
    const item = next ? walk(value[name], next, visit, order, childPath(path, name), value, name) : value[name];
    if (order) result[name] = item;
  }
  return result;
}

/** @param {object} doc @param {Function} visit */
export function fieldsOf(doc, visit) {
  walk(doc, 'Document', visit, false, '$');
}

function formatted(doc) {
  return JSON.stringify(walk(doc, 'Document', null, true, '$'), null, 2) + '\n';
}

/** @param {string} file @param {{check?:boolean}} [options] */
export function fmt(file, { check = false } = {}) {
  const { doc, real, text } = load(file);
  const result = formatted(doc);
  const changed = result !== text;
  if (changed && !check) writeAtomic(real, result);
  return { data: { changed }, lines: [changed ? (check ? 'Would change' : 'Formatted') : 'Unchanged'],
    exit: changed && check ? 1 : 0 };
}

/** @param {string} file @param {{strict?:boolean,all?:boolean}} [options] */
export function validateSpec(file, { strict, all } = {}) {
  const { findings } = inspect(load(file).doc);
  const groups = new Map();
  for (const item of findings) {
    if (!groups.has(item.code)) groups.set(item.code, []);
    groups.get(item.code).push(item);
  }
  const lines = [];
  for (const item of findings) {
    const group = groups.get(item.code);
    if (!all && item.code.startsWith('W') && group.length > 1) {
      if (item === group[0]) lines.push(item.code + ' (' + group.length + ') ' +
        group.slice(0, 3).map(f => f.path).join(', ') + ': ' + CODES.get(item.code).message.split('{found}. ')[1] +
        ' (' + item.hint + ')');
    } else lines.push(item.code + ' ' + (item.path || '$') + ': ' + item.message + ' (' + item.hint + ')');
  }
  const failed = findings.some(item => strict || item.code.startsWith('E'));
  return { data: { findings }, lines: lines.length ? lines : ['Valid'], exit: failed ? 1 : 0 };
}

/** @param {object} options */
export function i18n({ _: [action, file, translations], to }) {
  if (!['extract', 'merge'].includes(action) || (action === 'merge') !== Boolean(translations)) {
    throw new UsageError('Use i18n extract <spec> or i18n merge <spec> <file>.');
  }
  const { doc, real } = load(file);
  const checked = inspect(doc);
  requireValid(checked.findings);
  const source = checked.doc.meta.lang;
  const strings = Object.create(null);
  const entries = new Map();
  fieldsOf(doc, (spec, value, path, parent, key) => {
    if (!['Label', 'Text'].includes(spec)) return;
    const pair = typeof value === 'string' ? { [source]: value } : value;
    if (pair[to]) return;
    const number = String(entries.size + 1);
    entries.set(number, { parent, key, pair });
    strings[number] = pair.ar || pair.en;
  });
  if (action === 'extract') return { data: { strings }, lines: [JSON.stringify(strings, null, 2)] };
  const values = load(translations).doc;
  if (!record(values)) throw new VxError('E020', 'Expected a numbered translation object.');
  for (const [number, value] of Object.entries(values)) {
    const entry = entries.get(number);
    if (!entry || typeof value !== 'string' || !value.trim()) {
      throw new VxError('E020', 'Unknown translation number or empty translation.');
    }
    entry.parent[entry.key] = { ...entry.pair, [to]: value };
  }
  doc.meta.langs = [...new Set([...checked.doc.meta.langs, to])];
  requireValid(inspect(doc).findings);
  writeAtomic(real, formatted(doc));
  return { data: { merged: Object.keys(values).length }, lines: ['Merged ' + Object.keys(values).length] };
}

/** @param {string} file @param {{lang?:string,view?:string}} [options] */
export function outline(file, options = {}) {
  const raw = load(file, { html: true }).doc;
  const { doc, findings } = inspect(raw, own(raw, 'rendered') !== undefined);
  requireValid(findings);
  if (options.view && !doc.views.some(view => view.id === options.view)) throw new VxError('E034', 'Unknown view.');
  const lines = digest(doc, options).split('\n');
  return { data: { lines }, lines };
}

/** @param {string} [name] */
export function examples(name) {
  const root = fileURLToPath(new URL('../../examples/', import.meta.url));
  const names = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isFile() && entry.name.endsWith('.vx.json'))
    .map(entry => entry.name.slice(0, -8)).sort();
  if (!name) return { data: { examples: names }, lines: names };
  if (!names.includes(name)) throw new VxError('E_EXAMPLE', 'Unknown example.', { hint: 'Use vx examples to list names.' });
  const { doc, text } = load(join(root, name + '.vx.json'));
  return { data: { doc }, lines: [text.trimEnd()] };
}
