import { on } from './dom.js';

/**
 * Announce manual position changes independently of the scrolling story.
 * @param {HTMLElement} el
 */
export function liveRegion(el) {
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  return function announce(text, { playing = false, manual = false } = {}) {
    if (!playing || manual) el.textContent = text;
  };
}

/** @param {HTMLElement} [fallback] @returns {() => void} */
export function saveFocus(fallback) {
  const previous = document.activeElement;
  return () => {
    const target = previous?.isConnected && previous !== document.body ? previous : fallback;
    target?.focus({ preventScroll: true });
  };
}

/**
 * Supply the controls in reading order. Stage nodes use native Tab order.
 * @param {HTMLElement[]} items
 * @param {number} [initial]
 * @returns {() => void} Remove listeners and restore the original tab stops.
 */
export function rovingTabindex(items, initial = 0) {
  const original = items.map(el => el.getAttribute('tabindex'));
  const enabled = el => !el.hidden && !el.disabled && el.getAttribute('aria-disabled') !== 'true';

  function activate(item) {
    for (const el of items) el.tabIndex = el === item ? 0 : -1;
  }
  activate(items[initial] && enabled(items[initial]) ? items[initial] : items.find(enabled));

  function move(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey) return;
    const active = event.currentTarget;
    const choices = items.filter(enabled);
    if (!choices.length) return;
    let index = choices.indexOf(active);
    switch (event.code) {
      case 'Home': index = 0; break;
      case 'End': index = choices.length - 1; break;
      case 'ArrowUp': index--; break;
      case 'ArrowDown': index++; break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const rtl = getComputedStyle(active).direction === 'rtl';
        index += (event.code === 'ArrowLeft') === rtl ? 1 : -1;
        break;
      }
      default: return;
    }
    event.preventDefault();
    choices[(index + choices.length) % choices.length].focus();
  }

  const remove = items.flatMap(el => [
    on(el, 'focus', () => activate(el)),
    on(el, 'keydown', move)
  ]);
  return () => {
    for (const off of remove) off();
    items.forEach((el, i) => {
      if (original[i] === null) el.removeAttribute('tabindex');
      else el.setAttribute('tabindex', original[i]);
    });
  };
}
