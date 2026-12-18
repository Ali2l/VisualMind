import { on } from '../core/dom.js';
import { inputCursors } from '../core/cursors.js';
import { renderInputs } from './inputs.js';

// Use the same validated draft and debounce for a control in either location.
// A timer may only apply the exact draft it was created for.
export function createWhatIf(get, actions) {
  const timers = new Map();
  function clear() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }
  function draft(id) {
    return inputCursors(get()).find(c => c.drafts[id])?.drafts[id];
  }
  function edit(id, raw, result) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const flow = inputCursors(get()).some(c => c.flow);
    actions.input({ id, raw, draft: flow });
    const pending = draft(id);
    if (!flow || !result.ok || !pending || pending.error) return;
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      if (draft(id) === pending) actions.input({ id, raw: pending.raw });
    }, 150));
  }
  function bindReset(root, target) {
    // renderInputs owns per-field resets. Batch its group reset into one reflow.
    const reset = root.querySelector('[data-vx-action="inputs-reset"]');
    if (reset) on(reset, 'click', event => {
      event.stopImmediatePropagation();
      actions.resetInputs(target);
    }, true);
  }
  return { edit, clear, bindReset };
}

/** @param {string} target @param {object} ui */
export function targetInputs(target, { ctx, edit, get, whatif }) {
  const list = new Map();
  for (const cursor of inputCursors(get())) {
    for (const input of cursor.list) {
      if (input.target === target && !Object.hasOwn(cursor.locked ?? {}, input.id)) list.set(input.id, input);
    }
  }
  if (!list.size) return null;
  const values = () => {
    const data = Object.create(null);
    for (const cursor of inputCursors(get())) {
      // A target's validate expression may reference inputs on other entities.
      for (const input of cursor.list) {
        if (Object.hasOwn(cursor.locked ?? {}, input.id)) continue;
        data[input.id] = cursor.drafts[input.id]?.raw ?? cursor.inputs[input.id];
      }
    }
    return data;
  };
  const fields = renderInputs([...list.values()], values, ctx, edit);
  whatif.bindReset(fields, target);
  return fields;
}
