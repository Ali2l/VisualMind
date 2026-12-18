// Git quotes unusual path bytes with C escapes, including UTF-8 in octal.
function pathOf(field, prefix = '') {
  let path = field.split('\t', 1)[0];
  if (path.startsWith('"') && path.endsWith('"')) {
    const escapes = new Map([['a', '\x07'], ['v', '\v'], ['b', '\b'], ['f', '\f'],
      ['n', '\n'], ['r', '\r'], ['t', '\t']]);
    path = path.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\./g, part => {
      if (part.length === 2) return escapes.get(part[1]) ?? part[1];
      const bytes = part.split('\\').slice(1).map(oct => parseInt(oct, 8));
      return new TextDecoder().decode(Uint8Array.from(bytes));
    });
  }
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

function gitPaths(line) {
  const paths = line.slice('diff --git '.length);
  // Unquoted names can contain spaces, including a literal " b/".
  const middle = (paths.length - 1) / 2;
  if (paths.startsWith('a/') && paths.slice(middle, middle + 3) === ' b/' &&
      paths.slice(2, middle) === paths.slice(middle + 3)) {
    const path = paths.slice(2, middle);
    return [path, path];
  }
  const quoted = /^"(?:\\.|[^"\\])*" /.exec(paths);
  const split = quoted ? quoted[0].length - 1 : paths.search(/ "?b\//);
  if (split < 0) return [];
  return [pathOf(paths.slice(0, split), 'a/'), pathOf(paths.slice(split + 1), 'b/')];
}

/** @typedef {{t:string,s:string,old?:number,new?:number}} DiffLine */
/** @typedef {{path:string,oldPath?:string,status:string,binary?:boolean,
 * stats:{added:number,removed:number},hunks?:Array<{header:string,lines:DiffLine[]}>}} FileDiff */

/** @param {string} text @returns {FileDiff[]} */
export function parseUnifiedDiff(text) {
  if (typeof text !== 'string') return [];
  const files = [];
  let file, hunk, old, next, oldLeft, newLeft;
  function start(before, after) {
    if (!before || !after) {
      file = hunk = null;
      return;
    }
    let status = 'modified';
    if (before === '/dev/null') status = 'added';
    else if (after === '/dev/null') status = 'deleted';
    else if (before !== after) status = 'renamed';
    const path = status === 'deleted' ? before : after;
    file = { path, status, stats: { added: 0, removed: 0 }, hunks: [] };
    if (status === 'renamed') file.oldPath = before;
    hunk = null;
    files.push(file);
  }

  const lines = text.split(/\r?\n/);
  let gitHeader = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('diff --git ')) {
      start(...gitPaths(line));
      gitHeader = !!file;
      continue;
    }
    if (line.startsWith('\\ No newline at end of file')) continue;
    if (hunk && (oldLeft > 0 || newLeft > 0) && /^[ +-]/.test(line)) {
      const t = line[0];
      const item = { t, s: line.slice(1) };
      if (t !== '+') {
        item.old = old++;
        oldLeft--;
      }
      if (t !== '-') {
        item.new = next++;
        newLeft--;
      }
      if (t === '+') file.stats.added++;
      if (t === '-') file.stats.removed++;
      hunk.lines.push(item);
      continue;
    }
    if (line.startsWith('--- ') && lines[i + 1]?.startsWith('+++ ')) {
      const before = pathOf(line.slice(4), 'a/');
      const after = pathOf(lines[++i].slice(4), 'b/');
      if (!gitHeader) start(before, after);
      else if (before === '/dev/null') file.status = 'added';
      else if (after === '/dev/null') file.status = 'deleted';
      gitHeader = false;
      continue;
    }
    if (!file) continue;
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (match && !file.binary) {
      gitHeader = false;
      old = Number(match[1]);
      oldLeft = Number(match[2] ?? 1);
      next = Number(match[3]);
      newLeft = Number(match[4] ?? 1);
      hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
    } else if (line.startsWith('new file mode ')) file.status = 'added';
    else if (line.startsWith('deleted file mode ')) file.status = 'deleted';
    else if (line.startsWith('rename from ')) {
      file.status = 'renamed';
      file.oldPath = pathOf(line.slice('rename from '.length));
    } else if (line.startsWith('rename to ')) file.path = pathOf(line.slice('rename to '.length));
    else if (line.startsWith('Binary files ') || line === 'GIT binary patch') {
      gitHeader = false;
      file.binary = true;
      delete file.hunks;
    }
  }
  return files;
}
