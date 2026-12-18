import { scan } from './bundle.mjs';
import { VxError } from './errors.mjs';

const forbidden = new Set([
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport',
  'RTCPeerConnection', 'importScripts', 'Worker', 'eval', 'Function', 'location',
  'document', 'window', 'globalThis', 'localStorage', 'indexedDB'
]);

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
      if (token.word && forbidden.has(word)) kind = 'identifier';
      if (word === 'import' && tokens[index + 1]?.text === '(') kind = 'dynamic-import';
      if (token.string || word.startsWith('\x60')) kind = literalKind(word.slice(1, -1));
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
  visit(scan(text, (offset, hint) => {
    throw new VxError('E101', 'Cannot scan the code file.', { hint });
  }));
  return hits;
}
