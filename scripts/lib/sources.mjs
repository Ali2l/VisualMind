import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { VxError } from './errors.mjs';
import { checkIgnored } from './git.mjs';
import { inWorkTree, resolveInside, validateRoot } from './paths.mjs';

const maxBytes = 2000000;

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

async function readBytes(file, relPath) {
  const invalid = new VxError('E055', 'Not a supported text file.', {
    path: relPath, hint: 'Use a regular UTF-8 file of at most 2 MB without binary data.'
  });
  let handle;
  try {
    handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maxBytes) throw invalid;
    // Bound the read even if the file grows after fstat.
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const { bytesRead } = await handle.read(buffer, size, buffer.length - size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    const bytes = buffer.subarray(0, size);
    if (size > stat.size || bytes.subarray(0, 8192).includes(0) || !isUtf8(bytes)) throw invalid;
    return bytes;
  } catch {
    throw invalid;
  } finally {
    await handle?.close();
  }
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

function intervals(ranges, context, total) {
  const expanded = ranges.map(([from, to]) => [Math.max(1, from - context), Math.min(total, to + context)])
    .filter(([from, to]) => from <= to).sort(([a], [b]) => a - b);
  const merged = [];
  for (const [from, to] of expanded) {
    const last = merged.at(-1);
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

/** Ranges and gaps use one-based inclusive line numbers. */
export async function readExcerpt(root, relPath, {
  ranges, context = 3, maxLines = 400, maxLineChars = 1000, allowIgnored = [], homedir
} = {}) {
  const real = validateRoot(root, { homedir });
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
  const bytes = await readBytes(file, relPath);
  const source = bytes.toString().split(/\r\n?|\n/);
  if (source.at(-1) === '') source.pop();
  const totalLines = source.length;
  const selected = ranges?.length ? intervals(ranges, context, totalLines) : [[1, Math.min(totalLines, 60)]];
  let truncated = !ranges?.length && totalLines > 60;
  const lines = [];
  const gaps = [];
  outer: for (const [from, to] of selected) {
    for (let n = from; n <= to; n++) {
      if (lines.length >= maxLines) {
        truncated = true;
        break outer;
      }
      if (lines.length && n > lines.at(-1).n + 1) gaps.push([lines.at(-1).n + 1, n - 1]);
      let s = source[n - 1];
      if (s.length > maxLineChars) {
        s = s.slice(0, Math.max(0, maxLineChars - 1)).replace(/[\uD800-\uDBFF]$/, '') + '…';
        truncated = true;
      }
      lines.push({ n, s });
    }
  }
  return {
    path: relPath, lines, startLine: lines[0]?.n ?? 0, endLine: lines.at(-1)?.n ?? 0, totalLines,
    fileSha256: sha256(bytes), excerptSha256: sha256(lines.map(line => line.s).join('\n')),
    truncated, gaps
  };
}

export function checkExpect(excerpt, range, expect) {
  if (!expect) return true;
  const [from, to] = range ?? [excerpt.startLine, excerpt.endLine];
  const run = [];
  let previous;
  for (const { n, s } of excerpt.lines) {
    if (n < from || n > to) continue;
    if (previous !== undefined && n !== previous + 1) {
      if (run.join('\n').includes(expect)) return true;
      run.length = 0;
    }
    run.push(s);
    previous = n;
  }
  return run.join('\n').includes(expect);
}
