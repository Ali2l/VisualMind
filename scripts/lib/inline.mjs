import { createHash } from 'node:crypto';
import { scan } from './bundle.mjs';
import { VxError } from './errors.mjs';

function unicodeEscape(unit) {
  return '\\u' + unit.charCodeAt(0).toString(16).padStart(4, '0');
}

/** Escape the final JSON serialization, including object keys. */
export function escapeJsonForHtml(jsonText) {
  return jsonText.replace(/[<>&\u2028\u2029]/g, unicodeEscape);
}

/** Prevent the HTML tokenizer entering an end tag or escaped script state. */
export function escapeScriptText(code) {
  if (!/<(?:\/script|!--)/i.test(code)) return code;
  // A comparison followed by a regexp needs whitespace, not a string escape.
  const operators = new Set();
  function visit(tokens) {
    for (const token of tokens) {
      if (token.text === '<') operators.add(token.start);
      for (const inner of token.substitutions ?? []) visit(inner);
    }
  }
  visit(scan(code, (offset, hint) => {
    throw new VxError('E_SCRIPT', 'Cannot scan inline script.', { hint });
  }));
  return code.replace(/(\\*)<(?:!--|(?=\/script))/gi, (match, slashes, offset) => {
    if (operators.has(offset)) return match === '<!--' ? '//' : '< ';
    const prefix = slashes.slice(0, slashes.length - slashes.length % 2);
    return prefix + '\\x3c' + match.slice(slashes.length + 1);
  });
}

/** Match individual UTF-16 code units so astral characters produce two escapes. */
export function toAsciiScript(code) {
  return code.replace(/[^\x00-\x7f]/g, unicodeEscape);
}

export function cspHash(scriptText) {
  const digest = createHash('sha256').update(scriptText.replace(/\r\n?/g, '\n')).digest('base64');
  return '\'sha256-' + digest + '\'';
}

export function buildCsp({ scriptHashes }) {
  return [
    'default-src \'none\'', 'script-src ' + (scriptHashes.join(' ') || '\'none\''),
    'script-src-attr \'none\'', 'style-src \'unsafe-inline\'', 'img-src data: blob:',
    'font-src data:', 'worker-src blob:', 'connect-src \'none\'', 'frame-src \'none\'',
    'object-src \'none\'', 'base-uri \'none\'', 'form-action \'none\'',
    'require-trusted-types-for \'script\'', 'trusted-types vx'
  ].join('; ');
}

export function fillTemplate(template, parts) {
  const remaining = new Set(Object.keys(parts));
  const placeholder = /<!--vx:([\w.-]+)-->/g;
  function mismatch() {
    throw new VxError('E_TEMPLATE', 'Template placeholder mismatch.', {
      hint: 'Supply one replacement for each unique placeholder.'
    });
  }
  const result = template.replace(placeholder, (_, name) => {
    if (!remaining.delete(name)) mismatch();
    return parts[name];
  });
  if (remaining.size || result.includes('<!--vx:')) mismatch();
  return result;
}

export function embedFont(woff2Bytes, { family, unicodeRange }) {
  if (!/^[\p{L}\p{N} _-]+$/u.test(family) || !/^[U+\da-f?,\s-]+$/i.test(unicodeRange)) {
    throw new VxError('E_FONT', 'Invalid font metadata.', {
      hint: 'Use a plain family name and CSS unicode ranges.'
    });
  }
  const url = 'data:font/woff2;base64,' + Buffer.from(woff2Bytes).toString('base64');
  return '/* Copyright 2015 The Vazirmatn Project Authors, SIL Open Font License 1.1 */\n' +
    '@font-face{font-family:\'' + family + '\';src:url(' + url + ') format(\'woff2\');' +
    'font-weight:100 900;unicode-range:' + unicodeRange + ';}';
}
