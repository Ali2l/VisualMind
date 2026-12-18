import { SHAPES, array, object, enumeration, list, own, record } from '../../shared/shapes.js';
import {
  MAX_STRUCTURES, MAX_FRAMES, MAX_INLINE_LINES, MAX_INLINE_CHARS, MAX_WATCH,
  MAX_ITEMS, DEFAULT_ITEMS, FIRST_LINE
} from '../../shared/caps.js';
import { effectiveBasis } from '../../shared/evidence.js';
import { parseRef } from '../../shared/refs.js';
import { defaultsOf, overlay } from '../../shared/inputs.js';
import { checkFrames } from '../../shared/protocol.js';
import { createFrameValidator } from '../../tracers/frames.js';
import { TRACERS } from '../../tracers/index.js';
import { codeFile, checkFile, checkInputs, uniqueIds, expression } from '../custom/inputs.js';
import { lastLine, cellId } from './model.js';

const base = SHAPES.ViewBase;
const line = { kind: 'number', integer: true, min: FIRST_LINE };
const lines = { kind: 'union', items: [line, array(line)] };
const structure = object({
  id: 'Id', label: 'Label', type: enumeration('array bars matrix list tree graph stack queue map callstack')
}, 'id type');
const frame = object({
  line: lines, text: 'Text', event: enumeration('compare swap write read visit push pop call return found not-found done info'),
  vars: { kind: 'dict', items: 'Json', max: MAX_WATCH }, s: { kind: 'dict', keys: 'Id', items: 'Json' },
  counters: { kind: 'dict', items: 'Number' }, calc: array('Calc')
});
const snippet = object({ code: { kind: 'string', max: MAX_INLINE_CHARS, code: 'E006' }, lang: 'Lang', ref: 'Ref' });

function validate(view, ctx) {
  const tracer = own(TRACERS, view.algo);
  const basis = effectiveBasis(ctx.doc, { view });
  const supplied = key => view[key] !== undefined;
  if (['algo', 'tracer', 'frames'].filter(supplied).length !== 1 || supplied('structures') !== supplied('frames') ||
      (supplied('frames') && (supplied('inputs') || supplied('values') || !list(view.structures).length ||
        !list(view.frames).length)) || (basis === 'code-derived' && (tracer || !parseRef(view.code?.ref)))) {
    ctx.report('E070', '', view.type);
  }
  if (view.tracer) checkFile(view.tracer, 'tracer', ctx);
  if (view.frames && ['runtime', 'recorded'].includes(basis) && !view.origin) ctx.report('E059', 'origin');
  const code = view.code;
  if (record(code) && (Object.hasOwn(code, 'code') === Object.hasOwn(code, 'ref'))) ctx.report('E070', 'code');
  const last = lastLine(view, ctx.doc);
  if (code?.code && last > MAX_INLINE_LINES) ctx.report('E006', 'code.code', last);
  if ((view.lineMap !== undefined && !tracer) || (tracer && code && !view.lineMap)) ctx.report('E072', 'lineMap');
  if (record(view.lineMap)) for (const [key, value] of Object.entries(view.lineMap)) {
    const numbers = Array.isArray(value) ? value : [value];
    if (!tracer?.anchors.includes(key) || !numbers.length || numbers.some(n => !Number.isInteger(n) || n < 1 || n > last)) {
      ctx.report('E072', 'lineMap.' + key, key);
    }
  }
  uniqueIds(view.structures, 'structures', ctx);
  if (Array.isArray(view.frames) && view.frames.length <= MAX_FRAMES) {
    let index = 0;
    const valid = createFrameValidator(view.structures, last);
    const result = checkFrames(view.frames, { checkFrame(item) {
      if (!valid(item)) return false;
      for (const [i, calc] of list(item.calc).entries()) {
        if (calc.expr) expression(calc.expr, new Set(Object.keys(item.vars ?? {})),
          'frames[' + index + '].calc[' + i + '].expr', ctx);
      }
      index++;
      return true;
    } });
    if (!result.ok) ctx.report('E071', 'frames[' + index + ']', result.error);
  }
  const check = checkInputs(view.inputs, 'inputs', ctx);
  if (!tracer) {
    if (view.tracer && view.values) check(view.values, 'values', 'E070');
    return;
  }
  const overrides = defaultsOf(view.inputs);
  const run = tracer.trace(overlay(overrides, view.values));
  if (!run.ok) {
    ctx.report(run.finding.code, run.finding.path, view.algo, run.finding.hint);
    return;
  }
  for (const [i, input] of list(view.inputs).entries()) {
    if (!input || input.type !== own(tracer.kinds, input.id) || ['graph', 'tree'].includes(input.type)) {
      ctx.report('E070', 'inputs[' + i + ']', input?.id);
    }
  }
  const values = Object.create(null);
  for (const id of Object.keys(overrides)) if (own(view.values, id) !== undefined) values[id] = view.values[id];
  check(values, 'values', 'E070');
}

function addressables(view) {
  const tracer = own(TRACERS, view.algo);
  const structures = tracer?.structures ?? list(view.structures);
  const elements = [];
  // A Worker trace is absent from the static document. Reserve positional
  // addresses up to the input list limit without reading any author code.
  if (view.tracer) {
    for (let i = 0; i < MAX_STRUCTURES; i++) for (let j = 0; j < MAX_ITEMS; j++) {
      elements.push({ type: 'cell', id: cellId(i, j), label: view.title });
    }
    return elements;
  }
  for (const [i, s] of structures.entries()) {
    if (!s?.id) continue;
    // Built-in controls can change the length without changing the document.
    let size = tracer ? Math.max(DEFAULT_ITEMS, ...tracer.inputs.map(input => input.maxItems ?? 0)) : 0;
    for (const f of list(view.frames)) {
      const state = own(f?.s, s.id);
      if (!record(state)) continue;
      const n = list(state.rows).reduce((k, row) => k + list(row).length, 0);
      size = Math.max(size, n, list(state.values ?? state.nodes ?? state.items ?? state.entries ?? state.frames).length);
    }
    for (let j = 0; j < size; j++) elements.push({ type: 'cell', id: cellId(i, j), label: s.label ?? s.id });
  }
  return elements;
}

export const schema = {
  type: 'algorithm', figure: true, modes: ['algorithm'],
  shape: object({
    ...base.fields, type: { kind: 'const', value: 'algorithm' }, algo: enumeration(Object.keys(TRACERS).join(' ')),
    tracer: codeFile, frames: array(frame, MAX_FRAMES), origin: 'Origin', structures: array(structure, MAX_STRUCTURES),
    inputs: SHAPES.Flow.fields.inputs, values: { kind: 'dict', keys: 'Id', items: 'Json' },
    code: { kind: 'union', items: [snippet, 'Ref'] }, lineMap: { kind: 'dict', items: lines }
  }, 'id type title', base.aliases),
  normalize(view) {
    if (view.level === undefined) view.level = 3;
    for (const f of list(view.frames)) if (record(f) && f.event === undefined) f.event = 'info';
    if (['bfs', 'dfs'].includes(view.algo) && view.values?.start === undefined &&
        typeof view.values?.graph?.nodes?.[0] === 'string') view.values.start = view.values.graph.nodes[0];
    // Keep a named Ref in the normalized code block for source collection.
    const ref = parseRef(view.code);
    if (ref) view.code = { ref: view.code };
    if (record(view.code) && view.code.code !== undefined && view.code.lang === undefined) view.code.lang = 'text';
    if (view.algo && own(TRACERS, view.algo) && Array.isArray(view.inputs)) {
      const tracer = TRACERS[view.algo];
      for (const input of view.inputs) {
        if (!record(input)) continue;
        const base = tracer.inputs.find(i => i.id === input.id);
        if (base) for (const [key, value] of Object.entries(base)) {
          if (!Object.hasOwn(input, key)) input[key] = structuredClone(value);
        }
      }
    }
  },
  validate, addressables,
  refs() { return []; },
  cursors(view) { return [{ key: view.id }]; }
};
