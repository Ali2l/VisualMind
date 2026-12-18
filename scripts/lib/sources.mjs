import { createHash } from 'node:crypto';
import { checkIgnored } from './git.mjs';
import { readWorkingFile } from './load.mjs';
import { validateRoot } from './paths.mjs';

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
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
  ranges, context = 3, maxLines = 400, maxLineChars = 1000, allowIgnored = [], homedir, transform
} = {}) {
  const real = validateRoot(root, { homedir });
  const bytes = await readWorkingFile(real, relPath, checkIgnored, allowIgnored);
  const text = bytes.toString();
  const source = (transform ? transform(text) : text).split(/\r\n?|\n/);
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
    ...(transform ? {} : { fileSha256: sha256(bytes) }),
    excerptSha256: sha256(lines.map(line => line.s).join('\n')),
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
