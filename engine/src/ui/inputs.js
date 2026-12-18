import { h, on } from '../core/dom.js';
import { dataText, plainText, renderLabel, renderRich } from '../core/rich.js';
import { coerceInput, overlay } from '../shared/inputs.js';
import { evalExpr, parseExpr } from '../shared/expr.js';
import { DEFAULT_NUMBER_STEP, DEFAULT_RANGE_STEPS, DEFAULT_TEXT_LENGTH } from '../shared/caps.js';

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */
/** @typedef {{ok:boolean,value:unknown,error:string|null}} Result */

function optionText(label, ctx) {
  return plainText(ctx.tx(label).s.replace(/`([^`]+)`/g, '$1'));
}

function numeric(input, el) {
  if (input.min != null) el.min = String(input.min);
  if (input.max != null) el.max = String(input.max);
  const step = input.type === 'range'
    ? (input.max - input.min) / DEFAULT_RANGE_STEPS : DEFAULT_NUMBER_STEP;
  el.step = String(input.step ?? (step || DEFAULT_NUMBER_STEP));
}

function buildControl(input, ctx, edit) {
  const { type, options } = input;
  const name = optionText(input.label, ctx);
  const dataset = { vxAction: 'input', vxInput: input.id };
  const props = { dataset, 'aria-label': name };
  if (type === 'select' && options.length <= 4) {
    const buttons = options.map(option => h('button', {
      type: 'button', dataset, onclick: () => edit(option.value)
    }, renderLabel(option.label, ctx)));
    return {
      el: h('div', { class: 'vx-segments', role: 'group', 'aria-label': name }, ...buttons),
      controls: buttons,
      write(raw) {
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(raw === options[i].value)));
      }
    };
  }
  if (type === 'select') {
    const el = h('select', props, ...options.map((option, i) => {
      const { dir, lang } = ctx.tx(option.label);
      return h('option', { dir, lang, value: i }, optionText(option.label, ctx));
    }));
    on(el, 'change', () => edit(options[el.selectedIndex]?.value));
    return { el, controls: [el], write(raw) { el.selectedIndex = options.findIndex(o => o.value === raw); } };
  }
  if (type === 'toggle') {
    const el = h('input', { ...props, type: 'checkbox', role: 'switch' });
    on(el, 'change', () => edit(el.checked));
    return { el, controls: [el], write(raw) { el.checked = raw === true; } };
  }
  const el = h('input', {
    ...props, type: type === 'list' ? 'text' : type, dir: type === 'text' ? 'auto' : 'ltr'
  });
  if (type === 'text') el.maxLength = input.maxLength ?? DEFAULT_TEXT_LENGTH;
  if (type === 'range' || type === 'number') numeric(input, el);
  on(el, 'input', () => edit(el.value));
  return {
    el, controls: [el],
    write(raw) { el.value = Array.isArray(raw) ? raw.join(', ') : String(raw); }
  };
}

function field(input, value, ctx, onChange, getValues) {
  const { id, type, unit, validate } = input;
  const rule = validate && parseExpr(validate);
  const control = buildControl(input, ctx, raw => update(raw, true));
  const readout = h('output', { dir: 'ltr' });
  const error = h('div', { class: 'vx-validation', role: 'status', dataset: { vxError: id } });
  const reset = h('button', {
    type: 'button', dataset: { vxAction: 'input-reset' },
    onclick() {
      update(input.value, true, true);
      control.controls[0].focus();
    }
  }, ctx.t('inputs.resetone'));
  const el = h('div', { class: 'vx-input', dir: ctx.dir, dataset: { vxField: id } },
    h('div', { class: 'vx-label' }, renderLabel(input.label, ctx)),
    h('div', { class: 'vx-toolbar' }, control.el, readout, reset),
    input.help && renderRich(input.help, ctx), error);

  function update(raw, report, write = false) {
    // Retain the native draft and caret on input. In particular a partial
    // decimal can have an empty .value while the user is still typing.
    if (write || type === 'select') control.write(raw);
    const result = coerceInput(input, raw);
    const scope = overlay(getValues(), null);
    scope[id] = result.ok ? result.value : raw;
    if (result.ok && rule && (rule.error || !evalExpr(rule.ast, scope).value)) {
      result.ok = false;
      result.value = null;
      result.error = 'input.invalid';
    }
    for (const item of control.controls) item.setAttribute('aria-invalid', String(!result.ok));
    error.replaceChildren();
    if (!result.ok) error.append(input.error ? renderRich(input.error, ctx, scope) : ctx.t(result.error));
    error.hidden = result.ok;
    readout.replaceChildren();
    if (type === 'range') readout.append(String(raw));
    if (unit) readout.append(' ', dataText(unit, ctx));
    readout.hidden = !unit && type !== 'range';
    reset.hidden = result.ok && JSON.stringify(result.value) === JSON.stringify(input.value);
    if (report) onChange(raw, result);
  }
  update(value, false, true);
  return { el, reset, restore: () => update(input.value, true, true) };
}

/** The caller supplies current applied values for cross-field validation.
 * @param {object} input @param {unknown} value @param {ComponentContext} ctx
 * @param {(raw:unknown,result:Result)=>void} onChange @param {()=>object} [getValues]
 * @returns {HTMLElement}
 */
export function renderInput(input, value, ctx, onChange, getValues = () => null) {
  return field(input, value, ctx, onChange, getValues).el;
}

/** @param {object[]} inputs @param {()=>object} getValues @param {ComponentContext} ctx
 * @param {(id:string,raw:unknown,result:Result)=>void} onChange @returns {HTMLElement}
 */
export function renderInputs(inputs, getValues, ctx, onChange) {
  const reset = h('button', {
    type: 'button', dataset: { vxAction: 'inputs-reset' },
    onclick() {
      for (const entry of fields) if (!entry.reset.hidden) entry.restore();
    }
  }, ctx.t('inputs.reset'));
  const refresh = () => { reset.hidden = fields.every(entry => entry.reset.hidden); };
  const fields = inputs.map(input => {
    const values = getValues();
    const current = Object.hasOwn(values, input.id) ? values[input.id] : input.value;
    return field(input, current, ctx, (raw, result) => {
      refresh();
      onChange(input.id, raw, result);
    }, getValues);
  });
  refresh();
  return h('div', { class: 'vx-inputs' }, ...fields.map(entry => entry.el), reset);
}
