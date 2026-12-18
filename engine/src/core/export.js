import { encodeHash } from './hash.js';

/** @param {Blob} blob @param {string} name */
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}

/** Download the exact embedded document. @param {string} [subject] */
export function downloadDocument(subject = 'document') {
  const text = document.getElementById('vx-doc').textContent;
  download(new Blob([text], { type: 'application/json' }), subject + '.vx.json');
}

/** Use the current state even inside the history debounce interval. @param {object} state */
export function copyLink(state) {
  return navigator.clipboard.writeText(location.href.split('#')[0] + encodeHash(state));
}
