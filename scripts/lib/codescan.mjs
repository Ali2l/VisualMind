import { scan } from './bundle.mjs';
import { VxError } from './errors.mjs';

const forbidden = new Set([
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport',
  'RTCPeerConnection', 'importScripts', 'Worker', 'eval', 'Function', 'location',
  'document', 'window', 'globalThis', 'localStorage', 'indexedDB',
  'self', 'top', 'parent', 'frames', 'navigator', 'postMessage', 'onmessage',
  'BroadcastChannel', 'SharedWorker', 'ServiceWorker', 'caches'
]);

const simpleEscapes = {
  b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0',
  '\n': '', '\r': '', '\r\n': '', '\u2028': '', '\u2029': ''
};

function decodeLiteral(value) {
  const escape = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]+)\}|(\r\n|[\s\S]))/g;
  return value.replace(escape, (raw, hex, unicode, braced, simple) => {
    if (simple !== undefined) return simpleEscapes[simple] ?? simple;
    const point = Number.parseInt(hex ?? unicode ?? braced, 16);
    return point <= 0x10ffff ? String.fromCodePoint(point) : raw;
  });
}

function literalKind(value) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return 'url';
  if (/^(?:0x)?[\da-f]{201,}$/i.test(value)) return 'hex';
  if (value.length > 200 && /^[a-z0-9+/_-]+={0,2}$/i.test(value)) return 'base64';
}

/** @returns {Array<{line: number, kind: string, token: string}>} */
export function scanCodeFile(text) {
  const hits = [];
  let line = 1;
  let cursor = 0;
  function visit(tokens) {
    for (const [index, token] of tokens.entries()) {
      const word = token.text;
      let kind;
      if (word === '\\') kind = 'escape';
      if (token.word && forbidden.has(word)) kind = 'identifier';
      if (word === 'import' && tokens[index + 1]?.text === '(') kind = 'dynamic-import';
      if (token.string || word.startsWith('\x60')) kind = literalKind(decodeLiteral(word.slice(1, -1)));
      if (/^0x[\da-f]{201,}n?$/i.test(word)) kind = 'hex';
      if (kind) {
        line += text.slice(cursor, token.start).match(/\r\n|[\r\n\u2028\u2029]/g)?.length ?? 0;
        cursor = token.start;
        // Do not echo URLs or encoded payloads into diagnostics.
        hits.push({ line, kind, token: token.word ? word : kind });
      }
      for (const inner of token.substitutions ?? []) visit(inner);
    }
  }
  // The shared tokenizer ends line comments on CR or LF. JavaScript also
  // ends them on these two separators, each one UTF-16 code unit wide.
  visit(scan(text.replace(/[\u2028\u2029]/g, '\n'), (offset, hint) => {
    throw new VxError('E101', 'Cannot scan the code file.', { hint });
  }));
  return hits;
}
