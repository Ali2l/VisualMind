import { h, icon } from '../core/dom.js';
import { sentence, visibleText } from '../core/rich.js';
import { colorLines } from './code-view.js';

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

function lineModel(line) {
  return {
    old: line.old ?? null, new: line.new ?? null, text: line.s,
    mark: line.t === '+' ? 'added' : line.t === '-' ? 'removed' : ''
  };
}

// Pair only within a single contiguous run of edits. Never shift a context line.
function paired(lines, rows) {
  let left = [], right = [];
  function flush() {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      rows.push({ left: left[i] ?? null, right: right[i] ?? null });
    }
    left = [];
    right = [];
  }
  for (const line of lines) {
    const item = lineModel(line);
    if (line.t === '-') left.push(item);
    else if (line.t === '+') right.push(item);
    else {
      flush();
      rows.push({ left: item, right: item });
    }
  }
  flush();
}

/** @param {object} file A FileDiff or RenderedFileDiff
 * @param {'unified'|'side-by-side'} [mode]
 * @returns {{path:string,oldPath?:string,status:string,lang?:string,flags:string[],stats:object,mode:string,rows:object[]}}
 */
export function diffModel(file, mode = 'unified') {
  const flags = ['withheld', 'untracked', 'binary', 'truncated'].filter(flag => file[flag] === true);
  const rows = [];
  let added = 0, removed = 0;
  if (!file.withheld && !file.binary) {
    for (const hunk of file.hunks ?? []) {
      rows.push({ header: hunk.header });
      for (const line of hunk.lines) {
        if (line.t === '+') added++;
        if (line.t === '-') removed++;
        if (mode === 'unified') rows.push(lineModel(line));
      }
      if (mode === 'side-by-side') paired(hunk.lines, rows);
    }
  }
  return {
    path: file.path, oldPath: file.oldPath, status: file.status, lang: file.lang,
    stats: file.stats ?? { added, removed }, flags, mode, rows
  };
}

function gutter(number) {
  return h('bdi', { class: 'vx-gutter', dir: 'ltr' }, number);
}

function column(rows, side, model, ctx) {
  const cell = row => side ? row[side] : row;
  const lines = rows.map(cell).filter(Boolean);
  const colored = colorLines(lines.map(line => line.text), model.lang, model.path, ctx);
  let i = 0;
  return rows.map(row => {
    const line = cell(row);
    if (!line) return h('div', { class: 'vx-gap' });
    const el = h('div', { class: 'vx-code-line', dataset: { vxChange: line.mark } });
    if (side !== 'right') el.append(gutter(line.old));
    if (side !== 'left') el.append(gutter(line.new));
    el.append(h('span', { class: 'vx-sign' }, line.mark && icon(line.mark)),
      h('bdi', { dir: 'ltr' }, ...colored[i++]));
    return el;
  });
}

/** @param {ReturnType<typeof diffModel>} model @param {ComponentContext} ctx @returns {HTMLElement} */
export function renderDiffModel(model, ctx) {
  const { path, oldPath, stats, status, flags, rows, mode } = model;
  const name = s => h('bdi', { dir: 'ltr' }, ...visibleText(s, ctx));
  const summary = h('header', { class: 'vx-toolbar' },
    icon(status === 'deleted' ? 'removed' : status === 'renamed' ? 'transformed' : status),
    oldPath && name(oldPath), oldPath && icon('arrow'), name(path),
    name('+' + stats.added), name('−' + stats.removed),
    ...flags.map(flag => h('span', { dataset: { vxStatus: flag } }, ctx.t('changes.' + flag))));
  const root = h('section', { class: 'vx-code', dir: ctx.dir, dataset: { vxDiff: mode } }, summary);
  if (!rows.length) return root;
  const split = mode === 'side-by-side';
  const body = h('pre', { dir: 'ltr' });
  for (let i = 0; i < rows.length;) {
    const row = rows[i++];
    body.append(h('bdi', { dir: 'ltr', class: 'vx-hunk' }, ...visibleText(row.header, ctx)));
    const start = i;
    while (i < rows.length && rows[i].header === undefined) i++;
    const slice = rows.slice(start, i);
    if (split) {
      const left = column(slice, 'left', model, ctx);
      const right = column(slice, 'right', model, ctx);
      const grid = h('div', { class: 'vx-diff-grid' });
      left.forEach((cell, index) => grid.append(cell, right[index]));
      body.append(grid);
    } else body.append(...column(slice, null, model, ctx));
  }
  root.append(h('div', { class: 'vx-scroll', dir: 'ltr' }, body));
  return root;
}

/** @param {{files:object[],scope?:{shown:number,changed:number}}} diff Resolved or authored files
 * @param {ComponentContext} ctx @param {'unified'|'side-by-side'} [mode] @returns {HTMLElement}
 */
export function renderDiff(diff, ctx, mode = 'unified') {
  const root = h('div', { dir: ctx.dir, class: 'vx-files' });
  if (diff.scope) root.append(sentence('changes.scope', { m: diff.scope.shown, n: diff.scope.changed }, ctx));
  for (const file of diff.files) root.append(renderDiffModel(diffModel(file, mode), ctx));
  return root;
}
