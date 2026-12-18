import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { VxError } from './errors.mjs';

const block = 512;

function pathError(path) {
  return new VxError('E113', `Path does not fit a ustar header: ${path}`, { path });
}

// A prefix can end only at a component boundary. The field widths count bytes.
function writePath(header, path) {
  const bytes = Buffer.from(path);
  if (bytes.length <= 100) {
    bytes.copy(header);
    return;
  }
  if (bytes.length <= 255) {
    const split = bytes.lastIndexOf('/', 155);
    if (split > 0 && bytes.length - split - 1 <= 100) {
      bytes.copy(header, 0, split + 1);
      bytes.copy(header, 345, 0, split);
      return;
    }
  }
  throw pathError(path);
}

function header(path, mode, size, mtime, directory) {
  const data = Buffer.alloc(block);
  function octal(offset, width, value) {
    const digits = value.toString(8);
    if (!Number.isSafeInteger(value) || value < 0 || digits.length >= width) {
      throw new RangeError('Number does not fit a ustar header.');
    }
    data.write(digits.padStart(width - 1, '0'), offset);
  }
  writePath(data, path);
  octal(100, 8, mode);
  octal(108, 8, 0);
  octal(116, 8, 0);
  octal(124, 12, size);
  octal(136, 12, mtime);
  data.fill(32, 148, 156);
  data.write(directory ? '5' : '0', 156);
  data.write('ustar\0' + '00', 257);
  const checksum = data.reduce((sum, byte) => sum + byte, 0);
  data.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148);
  return data;
}

/** Write a sorted ustar archive. mtime is in seconds since the Unix epoch. */
export function createTarGz(entries, { rootName, mtime }) {
  const paths = new Map([[rootName, null]]);
  for (const entry of entries) {
    const path = rootName + '/' + entry.rel;
    for (let i = path.indexOf('/'); i !== -1; i = path.indexOf('/', i + 1)) {
      paths.set(path.slice(0, i), null);
    }
    paths.set(path, entry);
  }

  const chunks = [];
  for (const path of [...paths.keys()].sort()) {
    if (/[\\\0]/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) {
      throw pathError(path);
    }
    const file = paths.get(path);
    if (!file) {
      chunks.push(header(path, 0o755, 0, mtime, true));
      continue;
    }
    const body = readFileSync(file.abs);
    const mode = file.mode & 0o111 ? 0o755 : 0o644;
    chunks.push(header(path, mode, body.length, mtime, false), body);
    if (body.length % block) chunks.push(Buffer.alloc(block - body.length % block));
  }
  chunks.push(Buffer.alloc(2 * block));
  return gzipSync(Buffer.concat(chunks), { level: 9 });
}
