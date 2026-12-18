const shortcuts = new Map([
  ['Space', 'playPause'], ['ArrowRight', 'next'], ['ArrowLeft', 'prev'],
  ['KeyR', 'restart'], ['KeyF', 'fit'], ['Equal', 'zoomIn'], ['NumpadAdd', 'zoomIn'],
  ['Minus', 'zoomOut'], ['NumpadSubtract', 'zoomOut'],
  ['BracketLeft', 'prevView'], ['BracketRight', 'nextView'], ['Slash', 'search'],
  ['KeyG', 'tour'], ['KeyL', 'language'], ['KeyT', 'theme'],
  ['Enter', 'nextStop'], ['NumpadEnter', 'nextStop'], ['PageDown', 'nextStop'],
  ['PageUp', 'prevStop'], ['Escape', 'escape']
]);
const shifted = new Map([
  ['Equal', 'zoomIn'], ['NumpadAdd', 'zoomIn'], ['Slash', 'help'],
  ['Enter', 'prevStop'], ['NumpadEnter', 'prevStop']
]);
const always = new Set(['Space', 'ArrowRight', 'ArrowLeft', 'Escape']);
const controlKeys = new Set(['Space', 'Enter', 'NumpadEnter', 'ArrowRight', 'ArrowLeft']);
const controls = 'button, a[href], summary, [role="tab"], [role="slider"], [role="menuitem"], [role="option"], [role="switch"]';

function shortcut(event, single) {
  const { code, key, target, ctrlKey, metaKey, shiftKey } = event;
  if (event.defaultPrevented || event.isComposing || event.altKey) return;
  if (target?.isContentEditable || /^(input|textarea|select)$/i.test(target?.tagName)) return;
  if (ctrlKey || metaKey) {
    if (code === 'KeyK' && !shiftKey && !(ctrlKey && metaKey)) return 'search';
    return;
  }
  if (!single && !always.has(code)) return;
  if (controlKeys.has(code) && target?.closest?.(controls)) return;
  if (single && (key === '?' || key === '؟')) return 'help';
  if (shiftKey) return shifted.get(code);
  if (/^Digit[1-5]$/.test(code)) return 'level';
  return shortcuts.get(code);
}

/**
 * Handlers dispatch actions. Return false to leave the key to the browser.
 * Tab and native control activation always stay with the focused element.
 * @param {Record<string, Function>} actions
 * @param {{single?: boolean, guided?: () => boolean}} [options]
 */
export function createKeys(actions, { single = true, guided = () => false } = {}) {
  function dispatch(event) {
    const action = shortcut(event, single);
    if (!action) return false;
    if ((action === 'nextStop' || action === 'prevStop') && !guided()) return false;
    if (action === 'escape') {
      // Each layer returns false when there is nothing to close.
      for (const name of ['closeOverlay', 'closeDrawer', 'closeSplit', 'clearSelection', 'tourExit']) {
        if (actions[name] && actions[name]() !== false) {
          event.preventDefault();
          return true;
        }
      }
    }
    const handler = actions[action];
    if (!handler) return false;
    const handled = action === 'level' ? handler(Number(event.code.at(-1))) : handler();
    if (handled === false) return false;
    event.preventDefault();
    return true;
  }

  return { dispatch, setSingle(value) { single = value; } };
}
