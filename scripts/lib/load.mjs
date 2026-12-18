import { isUtf8 } from 'node:buffer';
import { closeSync, constants, fstatSync, openSync, readSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { CODE_BYTES_EXCLUSIVE, MAX_CODE_FILES, MAX_SOURCE_BYTES, MAX_SPEC_BYTES } from '../../engine/src/shared/caps.js';
import { scanCodeFile } from './codescan.mjs';
import { VxError } from './errors.mjs';
import { readEmbeddedDoc } from './output.mjs';
import { inWorkTree, resolveInside, validateCodeFile } from './paths.mjs';

// Bound the read even if the file grows after fstat. Never open a FIFO for a blocking read.
function bytes(file, limit, code, name) {
  let fd;
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
    const stat = fstatSync(fd);
    if (stat.isFile() && stat.size <= limit) {
      const buffer = Buffer.alloc(stat.size + 1);
      let n = 0;
      while (n < buffer.length) {
        const count = readSync(fd, buffer, n, buffer.length - n);
        if (!count) break;
        n += count;
      }
      const data = buffer.subarray(0, n);
      if (n <= stat.size && !data.subarray(0, 8192).includes(0) && isUtf8(data)) return data;
    }
  } catch {
    // Avoid exposing real paths or content in operating system diagnostics.
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  throw new VxError(code, 'Cannot read a regular UTF-8 file.', {
    path: name, hint: 'Use a readable text file of at most ' + limit + ' bytes.'
  });
}

function errorPosition(json, message) {
  const offset = message.match(/\bposition (\d+)/);
  if (offset) return Number(offset[1]);
  if (/end of JSON|unterminated string/i.test(message)) return json.length;
  // Some V8 versions quote a preview for an unexpected token instead of
  // reporting the offset. Locate the first invalid token without echoing it.
  const token = /\s+|[{}\[\]:,]|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?|"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[a-fA-F0-9]{4}))*"/y;
  let position = 0;
  while (position < json.length && token.test(json)) position = token.lastIndex;
  return position;
}

/** @param {string} file @param {{html?:boolean}} [options] */
export function load(file, { html = false } = {}) {
  let real;
  try {
    real = realpathSync(file);
  } catch {
    throw new VxError('E_DOCUMENT', 'Cannot read the input file.', { path: file });
  }
  const text = bytes(real, MAX_SPEC_BYTES, 'E006', file).toString().replace(/^\uFEFF/, '');
  const embedded = html && /^\s*</.test(text);
  const json = embedded ? readEmbeddedDoc(text) : text;
  if (json === null) throw new VxError('E_DOCUMENT', 'No embedded document.', { path: file });
  try {
    return { doc: JSON.parse(json), real, text, embedded };
  } catch (error) {
    // V8 diagnostics may quote a secret. Only keep the numeric offset.
    const pos = errorPosition(json, error.message);
    const lines = json.slice(0, pos).split(/\r\n?|\n/);
    throw new VxError('E_JSON', 'Invalid JSON at line ' + lines.length + ', column ' + (lines.at(-1).length + 1) + '.', {
      path: file, hint: 'Check the JSON syntax at this position.'
    });
  }
}

/** @param {object} doc @param {string} spec @param {string[]} roots @param {boolean} snapshot */
export function loadCode(doc, spec, roots, snapshot) {
  const code = Object.create(null);
  const fields = new Map([['algorithm', 'tracer'], ['simulation', 'model'], ['custom', 'code']]);
  for (const view of doc.views) {
    const file = view[fields.get(view.type)]?.file;
    if (!file || Object.hasOwn(code, file)) continue;
    if (Object.keys(code).length >= MAX_CODE_FILES) throw new VxError('E006', 'Too many code files.');
    const text = snapshot ? doc.rendered.code?.[file] :
      bytes(validateCodeFile(path.dirname(spec), file, { roots }), CODE_BYTES_EXCLUSIVE - 1, 'E100', file).toString();
    if (typeof text !== 'string' || Buffer.byteLength(text) >= CODE_BYTES_EXCLUSIVE) {
      throw new VxError('E100', 'Missing or oversized embedded code file.', { path: file });
    }
    const [hit] = scanCodeFile(text);
    if (hit) throw new VxError('E101', 'Code scan failed at line ' + hit.line + ' (' + hit.kind + ').', {
      path: file, hint: 'Remove the disallowed operation or literal.'
    });
    code[file] = text;
  }
  return code;
}


function matchesGlob(name, pattern) {
  if (path.matchesGlob) return path.matchesGlob(name, pattern);
  // Node 20 lacks path.matchesGlob. Match whole path segments and ** directories.
  const segments = name.split('/');
  let positions = new Set([0]);
  for (const part of pattern.split('/')) {
    if (part === '**') {
      if (!positions.size) return false;
      for (let i = Math.min(...positions); i <= segments.length; i++) positions.add(i);
    } else {
      const regex = new RegExp('^' + part.replace(/[.*+?^$(){}|[\]\\]/g, ch =>
        ch === '*' ? '.*' : ch === '?' ? '.' : '\\' + ch) + '$');
      const next = new Set();
      for (const i of positions) {
        if (i < segments.length && regex.test(segments[i])) next.add(i + 1);
      }
      positions = next;
    }
  }
  return positions.has(segments.length);
}

/** Share the same path, ignore and text checks for excerpts and Git working-tree sides.
 * @param {string} real @param {string} relPath @param {Function} checkIgnored @param {string[]} [allowIgnored]
 */
export async function readWorkingFile(real, relPath, checkIgnored, allowIgnored = []) {
  const file = resolveInside(real, relPath);
  if (inWorkTree(real)) {
    const canonical = path.relative(real, file).split(path.sep).join('/');
    const ignored = await checkIgnored(real, [...new Set([relPath, canonical])]);
    if (ignored.some(name => !allowIgnored.some(glob => matchesGlob(name, glob)))) {
      throw new VxError('E056', 'Source is ignored by Git.', {
        path: relPath, hint: 'Choose a tracked file or explicitly allow this path with --allow-ignored.'
      });
    }
  }
  return bytes(file, MAX_SOURCE_BYTES, 'E055', relPath);
}
