/** @returns {{send: Function, listen: Function, defer: Function}} */
export function harden() {
  const send = globalThis.postMessage.bind(globalThis);
  const listen = globalThis.addEventListener.bind(globalThis);
  const defer = globalThis.queueMicrotask.bind(globalThis);
  for (const name of [
    'indexedDB', 'BroadcastChannel', 'WebSocket', 'WebTransport', 'fetch', 'XMLHttpRequest',
    'EventSource', 'importScripts', 'Worker', 'SharedWorker', 'caches', 'navigator',
    'postMessage', 'onmessage', 'close', 'OffscreenCanvas', 'addEventListener',
    'setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask'
  ]) {
    Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
  }
  return { send, listen, defer };
}
