import { checkTree, visibleText } from '../shared/protocol.js';
import { typeScale } from './theme.js';
import { on } from './dom.js';

/**
 * @param {HTMLElement} root
 * @param {(event:object)=>void} send
 * @returns {{render:(tree:object)=>{ok:boolean,error:string|null},destroy:()=>void}}
 */
export function createTreeRenderer(root, send) {
  const data = new WeakMap();
  const keys = new WeakMap();
  let frame = null;
  let move;

  function emit(el, name, type, event) {
    const message = { name, type };
    if (data.has(el)) message.data = data.get(el);
    if (type === 'keydown') message.key = event.code;
    else {
      const box = root.getBoundingClientRect();
      message.x = event.clientX - box.left;
      message.y = event.clientY - box.top;
    }
    if (type !== 'pointermove') return send(message);
    move = message;
    if (frame === null) {
      frame = requestAnimationFrame(() => {
        frame = null;
        send(move);
      });
    }
  }

  function build(node, keyed, scaled) {
    if (typeof node === 'string') return document.createTextNode(visibleText(node));
    const el = node.ns === 'html' ? document.createElement(node.tag)
      : document.createElementNS('http://www.w3.org/2000/svg', node.tag);
    if (node.tag === 'button') el.type = 'button';
    for (const [name, value] of Object.entries(node.attrs)) {
      switch (name) {
        case 'key':
          keys.set(el, value);
          keyed.set(value, el);
          break;
        case 'data': data.set(el, value); break;
        case 'on':
          for (const [type, handler] of Object.entries(value)) {
            on(el, type, event => emit(el, handler, type, event));
          }
          break;
        case 'font-size': el.style.fontSize = scaled(value) + 'px'; break;
        case 'style':
          for (const [prop, css] of Object.entries(value)) {
            el.style.setProperty(prop, prop === 'font-size' ? scaled(css) + 'px' : css);
          }
          break;
        case 'class':
          for (const token of value.split(/\s+/)) el.classList.add('vxc-' + token);
          break;
        case 'disabled': el.disabled = value; break;
        default: el.setAttribute(name, visibleText(String(value)));
      }
    }
    for (const child of node.children) el.appendChild(build(child, keyed, scaled));
    return el;
  }

  function cancelMove() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    move = null;
  }

  function render(tree) {
    const result = checkTree(tree);
    if (!result.ok) return result;
    const keyed = new Map();
    const next = build(tree, keyed, typeScale(getComputedStyle(document.documentElement)));
    const active = document.activeElement;
    const restore = active !== root && root.contains(active);
    const path = [];
    if (restore && !keys.has(active)) {
      for (let el = active; el !== root; el = el.parentNode) {
        path.unshift(Array.prototype.indexOf.call(el.parentNode.childNodes, el));
      }
    }
    cancelMove();
    root.replaceChildren(next);
    if (restore) {
      const target = keys.has(active) ? keyed.get(keys.get(active)) :
        path.reduce((el, index) => el?.childNodes[index], root);
      target?.focus?.({ preventScroll: true });
    }
    return result;
  }

  return { render, destroy() { cancelMove(); root.replaceChildren(); } };
}
