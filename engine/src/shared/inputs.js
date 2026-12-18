import {
  MIN_ITEMS, MAX_ITEMS, DEFAULT_ITEMS, MIN_INPUT_LENGTH, MAX_INPUT_LENGTH,
  DEFAULT_TEXT_LENGTH, DEFAULT_ITEM_LENGTH, MIN_OPTIONS, MAX_OPTIONS, MIN_STEP_EXCLUSIVE
} from './caps.js';

function own(obj, key, fallback) {
  return obj != null && Object.hasOwn(obj, key) ? obj[key] : fallback;
}

function decimal(raw) {
  if (typeof raw !== 'string') return raw;
  const s = raw.trim();
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) ? Number(s) : null;
}

function validNumber(input, value) {
  const min = own(input, 'min', -Infinity);
  const max = own(input, 'max', Infinity);
  return Number.isFinite(value) && typeof min === 'number' && typeof max === 'number' &&
    value >= min && value <= max;
}

function validString(input, value, fallback) {
  const max = own(input, 'maxLength', fallback);
  return typeof value === 'string' && Number.isInteger(max) &&
    max >= MIN_INPUT_LENGTH && max <= MAX_INPUT_LENGTH && value.length <= max;
}

function list(input, raw) {
  const type = own(input, 'itemType', 'number');
  const max = own(input, 'maxItems', DEFAULT_ITEMS);
  if (!Number.isInteger(max) || max < MIN_ITEMS || max > MAX_ITEMS) return null;
  if (typeof raw === 'string') {
    raw = raw.trim() ? raw.split(',').map(s => s.trim()) : [];
    if (type === 'number') raw = raw.map(decimal);
  }
  if (!Array.isArray(raw) || raw.length > max) return null;
  if (type === 'number' && raw.every(v => validNumber(input, v))) return raw;
  if (type === 'string' && raw.every(v => validString(input, v, DEFAULT_ITEM_LENGTH))) return raw;
  return null;
}

/** Coerce a control's draft. The caller checks validate with all inputs in scope.
 * @param {object} input @param {unknown} raw
 * @returns {{ok:boolean,value:unknown,error:string|null}}
 */
export function coerceInput(input, raw) {
  const type = own(input, 'type');
  let value = raw;
  let ok = false;
  switch (type) {
    case 'range':
    case 'number': {
      const step = own(input, 'step');
      value = decimal(raw);
      ok = validNumber(input, value) &&
        (step === undefined || (Number.isFinite(step) && step > MIN_STEP_EXCLUSIVE)) &&
        (type !== 'range' || (Number.isFinite(own(input, 'min')) && Number.isFinite(own(input, 'max'))));
      break;
    }
    case 'text':
      ok = validString(input, value, DEFAULT_TEXT_LENGTH);
      break;
    case 'toggle':
      ok = typeof value === 'boolean';
      break;
    case 'select': {
      const options = own(input, 'options');
      ok = (typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)) &&
        Array.isArray(options) && options.length >= MIN_OPTIONS && options.length <= MAX_OPTIONS &&
        options.some(option => own(option, 'value') === value);
      break;
    }
    case 'list':
      value = list(input, raw);
      ok = value !== null;
      break;
  }
  return ok ? { ok, value, error: null } : { ok, value: null, error: 'input.invalid' };
}

/** @param {object[]} inputs @returns {Record<string,unknown>} */
export function defaultsOf(inputs) {
  const values = Object.create(null);
  if (Array.isArray(inputs)) {
    for (const input of inputs) {
      const id = own(input, 'id');
      if (typeof id === 'string' && Object.hasOwn(input, 'value')) values[id] = input.value;
    }
  }
  return values;
}

/** @param {object} base @param {object} values @returns {Record<string,unknown>} */
export function overlay(base, values) {
  const result = Object.create(null);
  for (const source of [base, values]) {
    if (source && typeof source === 'object') {
      for (const key of Object.keys(source)) result[key] = source[key];
    }
  }
  return result;
}
