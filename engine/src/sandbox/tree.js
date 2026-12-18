import { checkTree } from '../shared/protocol.js';
import { pickText } from '../shared/text.js';

function element(ns, tag, attrs, ...children) {
  return {
    ns, tag, attrs: attrs ?? Object.create(null),
    children: children.filter(child => child !== null)
      .map(child => typeof child === 'number' ? String(child) : child)
  };
}

/** @param {string} tag @param {object|null} [attrs] @param {...unknown} children */
export function h(tag, attrs, ...children) {
  return element('html', tag, attrs, ...children);
}

/** @param {string} tag @param {object|null} [attrs] @param {...unknown} children */
export function svg(tag, attrs, ...children) {
  return element('svg', tag, attrs, ...children);
}

/** @param {object} view @param {object} env @param {(id:string) => void} select */
export function createView(view, env, select) {
  let state = view.init ? view.init(env.data, env.inputs) : null;
  const handlers = new Map(Object.entries(view.on ?? {}));
  for (const fn of handlers.values()) {
    if (typeof fn !== 'function') throw new Error('Invalid view handler.');
  }

  function render(next = env, event) {
    env = next;
    const { data, inputs, lang, dark, width, height } = env;
    const api = { h, svg, data, inputs, lang, dark, width, height, select, t: text => pickText(text, lang).s };
    if (event) {
      const handle = handlers.get(event.name);
      if (!handle) throw new Error('Unknown view handler.');
      const result = handle(state, event, api);
      if (result !== undefined) state = result;
    }
    const tree = view.render(state, api);
    const check = checkTree(tree, handlers);
    if (!check.ok) throw new Error(check.error);
    return tree;
  }

  return { render, event: event => render(env, event) };
}
