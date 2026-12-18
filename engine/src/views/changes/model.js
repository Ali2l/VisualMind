import { list, own } from '../../shared/shapes.js';
import { MAX_DIFF_LINES, MAX_DIFF_BYTES, MAX_SOURCE_LINE } from '../../shared/caps.js';

/** @param {number} index */
export function fileId(index) {
  return 'file.' + (index + 1);
}

/** An absent Git result must never turn an authored patch into Git evidence.
 * @param {object} view @param {object} rendered
 */
export function filesFor(view, rendered) {
  return list(view.git ? own(rendered?.diffs, view.id)?.files : view.files);
}

function notesOf(view) {
  const notes = [view.summary, view.why];
  for (const block of view.notes ?? []) {
    if (typeof block === 'string' || !block.t) notes.push(block);
    if (block.t === 'p' || block.t === 'callout') notes.push(block.text);
    if (block.t === 'list' || block.t === 'steps') notes.push(...block.items);
  }
  for (const row of view.behavior ?? []) notes.push(row.before, row.after);
  for (const impact of view.impacts ?? []) notes.push(impact.text);
  return notes.filter(Boolean);
}

// Backticked path:line references use the new side (the old side for
// deletions and old names). An explicit minus always requests the old side.
function noteLinks(notes, files) {
  const paths = new Map();
  for (const file of files) {
    for (const key of new Set([file.path, file.oldPath])) {
      if (key) paths.set(key, paths.has(key) ? null : file);
    }
  }
  const result = [];
  for (const text of notes) {
    const refs = new Map();
    for (const s of typeof text === 'string' ? [text] : Object.values(text)) {
      for (const [, path, sign, n] of s.matchAll(/`([^`\n]+?)(?::|#L)([+-]?)(\d+)`/g)) {
        const file = paths.get(path);
        if (!file) continue;
        const old = sign === '-' || !sign && (path === file.oldPath || file.status === 'deleted');
        const anchor = (old ? '-' : '+') + Number(n);
        const hunk = file.lines.get(anchor);
        if (hunk != null) refs.set(file.id + anchor, { file: file.id, hunk, path, anchor });
      }
    }
    if (refs.size) result.push({ text, links: [...refs.values()] });
  }
  return result;
}

/** Only index lines that can actually be displayed. Keep recorded statistics
 * (including those for withheld and cut patches) separate from visible rows.
 * @param {object} view @param {object} rendered @param {object} [entities]
 */
export function changesModel(view, rendered, entities = {}) {
  const diff = view.git && own(rendered?.diffs, view.id);
  const encoder = new TextEncoder();
  const byPath = new Map();
  for (const id of new Set([...(view.before?.nodes ?? []), ...(view.after?.nodes ?? [])].map(n => n.id ?? n))) {
    for (const path of own(entities, id)?.files ?? []) {
      if (!byPath.has(path)) byPath.set(path, new Set());
      byPath.get(path).add(id);
    }
  }
  let bytes = MAX_DIFF_BYTES;
  const files = filesFor(view, rendered).map((file, i) => {
    const withheld = !!file.withheld || file.skipped === 'denied';
    const lines = new Map(), hunks = [];
    const nodes = new Set([...(byPath.get(file.path) ?? []), ...(byPath.get(file.oldPath) ?? [])]);
    let added = 0, removed = 0, count = 0, truncated = !!file.truncated, plain = false;
    if (!withheld && !file.skipped && !file.binary) {
      outer: for (const hunk of file.hunks ?? []) {
        bytes -= encoder.encode(hunk.header).length + 1;
        if (bytes < 0) { truncated = true; break; }
        const index = hunks.length, body = [];
        hunks.push({ header: hunk.header, lines: body });
        for (const line of hunk.lines) {
          bytes -= encoder.encode(line.s).length + 2;
          if (bytes < 0 || ++count > MAX_DIFF_LINES) { truncated = true; break outer; }
          if (line.t === '+') added++;
          if (line.t === '-') removed++;
          if (line.s.length > MAX_SOURCE_LINE) plain = true;
          if (line.old != null && line.t !== '+') lines.set('-' + line.old, index);
          if (line.new != null && line.t !== '-') lines.set('+' + line.new, index);
          body.push(line);
        }
      }
    }
    const stats = file.stats ?? { added, removed };
    return { ...file, id: fileId(i), nodes, lines, stats, withheld, truncated, hunks, lang: plain ? 'text' : file.lang };
  });
  const totals = { added: 0, removed: 0 };
  for (const { stats } of files) {
    totals.added += stats.added;
    totals.removed += stats.removed;
  }
  return { files, totals, mode: diff?.mode, base: diff?.base, head: diff?.head,
    scope: diff?.scope, missing: !!view.git && !diff, notes: noteLinks(notesOf(view), files) };
}

/** Bound the DOM and tokenizer cost even for a single very long hunk.
 * Each page starts with the original header, including continuations.
 * @param {object[]} rows @param {number} [limit]
 */
export function diffPages(rows, limit = 80) {
  const pages = [];
  let page, header, hunk = -1;
  for (const row of rows) {
    if (row.header !== undefined) {
      header = row;
      hunk++;
    }
    if (!page || page.rows.length >= limit || row.header !== undefined && page.rows.length === limit - 1) {
      page = { rows: [], first: hunk, last: hunk };
      pages.push(page);
      if (row !== header) page.rows.push(header);
    }
    page.last = hunk;
    page.rows.push(row);
  }
  return pages;
}
