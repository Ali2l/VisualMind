/**
 * Actions supply shallow patches. Each flush observes one snapshot, even if
 * a listener dispatches another action during notification.
 * @template {object} T
 * @param {T} state
 */
export function createStore(state) {
  const listeners = new Set();
  let queued = false;

  function flush() {
    queued = false;
    const snapshot = state;
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      try {
        const value = listener.selector(snapshot);
        const previous = listener.value;
        if (Object.is(value, previous)) continue;
        listener.value = value;
        listener.fn(value, previous);
      } catch (error) {
        globalThis.reportError?.(error);
      }
    }
  }

  /** @param {Partial<T> | ((state: T) => Partial<T>)} patch */
  function set(patch) {
    const changes = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...changes };
    if (queued) return;
    queued = true;
    queueMicrotask(flush);
  }

  /**
   * @template V
   * @param {(state: T) => V} selector
   * @param {(value: V, previous: V) => void} fn
   */
  function subscribe(selector, fn) {
    const listener = { selector, fn, value: selector(state) };
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { get: () => state, set, subscribe };
}
