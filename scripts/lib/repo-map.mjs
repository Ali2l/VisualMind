import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { listRepoFiles } from './git.mjs';
import { inWorkTree, isDenied, validateRoot } from './paths.mjs';

const skip = new Set([
  'node_modules', '.git', 'dist', 'build', '__pycache__', '.venv', 'coverage',
  '.next', '.nuxt', 'target', 'vendor'
]);

function* walk(root, prefix = '') {
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isFile()) yield name;
    if (entry.isDirectory() && !skip.has(entry.name)) yield* walk(root, name + '/');
  }
}

function directory(name) {
  return { name, files: 0, bytes: 0, counts: new Map(), dirs: new Map(), children: [] };
}

function count(dir, size, extension) {
  dir.files++;
  dir.bytes += size;
  if (extension) dir.counts.set(extension, (dir.counts.get(extension) ?? 0) + 1);
}

/** Directory totals include descendants, even below the display depth. */
export async function repoMap(root, { depth = 3, maxEntries = 400, homedir } = {}) {
  const real = validateRoot(root, { homedir });
  const top = directory(basename(real));
  const git = inWorkTree(real);
  const names = git ? new Set(await listRepoFiles(real)) : walk(real);
  let truncated = false;
  let denied = 0;
  for (const rel of names) {
    const file = join(real, rel);
    let stat;
    try {
      // A tracked parent directory may have been replaced by a link on disk.
      if (git && realpathSync(dirname(file)) !== dirname(file)) continue;
      stat = lstatSync(file);
    } catch (error) {
      if (['ENOENT', 'ENOTDIR'].includes(error.code)) continue;
      throw error;
    }
    if (!stat.isFile()) continue;
    const hidden = isDenied(rel);
    if (hidden) denied++;
    const extension = hidden ? '' : extname(rel).slice(1).toLowerCase();
    count(top, stat.size, extension);
    const parts = rel.split('/');
    let dir = top;
    for (const [i, name] of parts.entries()) {
      if (hidden && isDenied(name)) break;
      if (i >= depth) {
        truncated = true;
        break;
      }
      if (i === parts.length - 1) {
        dir.children.push({ name, type: 'file', bytes: stat.size });
        break;
      }
      if (!dir.dirs.has(name)) dir.dirs.set(name, directory(name));
      dir = dir.dirs.get(name);
      count(dir, stat.size, extension);
    }
  }
  let remaining = maxEntries;
  function tree(dir) {
    const result = [];
    const entries = [...dir.dirs.values(), ...dir.children].sort((a, b) => a.name.localeCompare(b.name));
    for (const child of entries) {
      if (remaining-- <= 0) {
        truncated = true;
        break;
      }
      if (child.type === 'file') result.push(child);
      else {
        const extensions = [...child.counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
          .slice(0, 3).map(([ext]) => ext);
        result.push({ name: child.name, type: 'dir', files: child.files, bytes: child.bytes,
          extensions, children: tree(child) });
      }
    }
    return result;
  }
  const totals = { files: top.files, bytes: top.bytes, denied };
  return { root: top.name, tree: tree(top), totals, truncated };
}

export function formatRepoMap(map) {
  const { files, bytes, denied } = map.totals;
  const lines = [map.root + '/ (' + files + ' files, ' + bytes + ' B, ' + denied + ' denied)'];
  function append(entries, indent) {
    for (const entry of entries) {
      if (entry.type === 'file') lines.push(indent + entry.name + ' ' + entry.bytes + ' B');
      else {
        const types = entry.extensions.length ? ', ' + entry.extensions.join('/') : '';
        lines.push(indent + entry.name + '/ (' + entry.files + ' files, ' + entry.bytes + ' B' + types + ')');
        append(entry.children, indent + '  ');
      }
    }
  }
  append(map.tree, '  ');
  if (map.truncated) lines.push('…');
  return lines.join('\n');
}
