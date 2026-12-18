import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { devNull, homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { VxError } from './errors.mjs';
import { readWorkingFile } from './load.mjs';
import { inWorkTree, isDenied, validateRoot } from './paths.mjs';
import { redactText } from './redact.mjs';

const run = promisify(execFile);
const prefix = [
  '--no-pager', '--no-optional-locks', '-c', 'core.fsmonitor=false',
  '-c', 'safe.bareRepository=explicit', '-c', 'core.hooksPath=/dev/null',
  '-c', 'diff.external=', '-c', 'color.ui=never',
  '-c', 'log.showSignature=false', '-c', 'core.pager=cat',
  '-c', 'core.attributesFile=' + devNull, '-c', 'core.askPass=',
  // git diff can write refreshed stat data even with --no-optional-locks.
  '-c', 'diff.autoRefreshIndex=false'
];

function badArgument() {
  return new VxError('E064', 'Invalid Git revision or path.', {
    hint: 'Use one existing revision per argument and literal repository-relative paths.'
  });
}

export function validateRev(rev) {
  if (typeof rev !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._/@^~-]{0,199}$/.test(rev) ||
      rev.includes('..')) throw badArgument();
  return rev;
}

export function validatePathspec(p) {
  if (typeof p !== 'string' || !p || /^[-:/~]|^[a-z]:|[\\\0]/i.test(p) ||
      p.split('/').includes('..')) throw badArgument();
  return p;
}

function gitHint(cwd, args, stderr = '') {
  const command = args.find(arg => !arg.startsWith('-'));
  // Apple's launcher can print a sandbox warning before Git's own diagnostic.
  const first = stderr.replace(/^(?:git: warning: confstr\(\) failed [^\n]*\n)+/, '')
    .split(/[\r\n\u2028\u2029]/, 1)[0];
  const line = first.replaceAll(cwd, '<root>').replaceAll(homedir(), '~')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    // Git sometimes quotes a bad config value or revision directly in stderr.
    .replace(/(\b(?:config value|invalid value|unknown value|bad revision|invalid object name)) .*/i, '$1 «redacted»')
    .replace(/(\b(?:bad|invalid|unknown|unsupported)\b[^'"]*)['"].*/i, '$1«redacted»');
  // Scrub credentials before truncating. A user named "root" must not change <root>.
  const detail = redactText(line.slice(0, 400), { username: null, hostname: null, homedir: null }).text.slice(0, 200);
  return 'Check the repository and narrow the requested paths or revision range. git ' +
    command + (detail ? ': ' + detail : '');
}

// Never forward the child error, argv or stdout. They can contain revisions and patches.
async function git(root, args, allowedExit = [], input) {
  const cwd = realpathSync(root);
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
    LC_ALL: 'C', GIT_LITERAL_PATHSPECS: '1', GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull,
    GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1'
  };
  try {
    const pending = run('git', [...prefix, '-C', cwd, ...args], {
      cwd, env, shell: false, timeout: 20000, maxBuffer: 16 * 1024 * 1024, killSignal: 'SIGKILL'
    });
    if (input !== undefined) {
      pending.child.stdin?.on('error', () => {}); // Early exit is reported by execFile.
      pending.child.stdin?.end(input);
    }
    return (await pending).stdout;
  } catch (error) {
    if (allowedExit.includes(error.code)) return null;
    throw new VxError('E_GIT', 'Git could not complete the read.', {
      hint: gitHint(cwd, args, error.stderr)
    });
  }
}

function splitZero(output) {
  return output ? output.split('\0').filter(Boolean) : [];
}

const riskyConfig = [
  /^include/i, // Includes both include.* and includeIf.* directives.
  /^(?:filter|alias|gpg|pager|credential)\./i,
  /^core\.(?:fsmonitor|sshcommand|pager|editor|hookspath|worktree|attributesfile|gitproxy|askpass)$/i,
  /^diff\.(?:external|.+\.(?:textconv|command))$/i,
  /^(?:extensions\.worktreeconfig|log\.showsignature|interactive\.difffilter|sequence\.editor)$/i
];

export async function localConfigRisks(root) {
  const keys = [];
  let worktreeConfig = false;
  // --null separates records with NUL and a key from its value with the first LF.
  // Keep only names and the effective extension switch, never arbitrary values.
  for (const entry of splitZero(await git(root, ['config', '--local', '--list', '--null']))) {
    const newline = entry.indexOf('\n');
    const key = newline < 0 ? entry : entry.slice(0, newline);
    keys.push(key);
    if (/^extensions\.worktreeconfig$/i.test(key)) {
      worktreeConfig = newline < 0 || /^(?:true|yes|on|1)$/i.test(entry.slice(newline + 1));
    }
  }
  // Without this extension Git refuses --worktree in a multi-worktree repo.
  // A missing config.worktree still leaves the extension itself on the risk list.
  if (worktreeConfig) {
    const worktree = await git(root, ['config', '--worktree', '--list', '--null', '--name-only'], [128, 129]);
    for (const key of splitZero(worktree)) keys.push(key);
  }
  return [...new Set(keys.filter(key => riskyConfig.some(re => re.test(key))))];
}

async function requireSafeConfig(root, trustRepoConfig) {
  if (trustRepoConfig !== true && (await localConfigRisks(root)).length) {
    throw new VxError('E062', 'Risky local Git configuration.', {
      hint: 'Review the local configuration before using --trust-repo-config.'
    });
  }
}

async function revision(root, rev) {
  const result = await git(root, [
    'rev-parse', '--verify', '--quiet', '--end-of-options', rev + '^{commit}'
  ], [1]);
  if (result === null) return null;
  const id = result.trim();
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id)) throw badArgument();
  return id;
}

export async function resolveRev(root, rev) {
  const id = await revision(root, validateRev(rev));
  if (!id) throw badArgument();
  return id;
}

async function topLevel(root) {
  const name = await git(root, ['rev-parse', '--show-toplevel']);
  return realpathSync(name.replace(/\r?\n$/, ''));
}

/** @param {string} root @param {{trustRepoConfig?: boolean}} [options] */
export async function repoFacts(root, { trustRepoConfig } = {}) {
  if (!inWorkTree(realpathSync(root))) {
    return { isRepo: false, toplevel: null, branch: null, commit: null, dirty: false };
  }
  await requireSafeConfig(root, trustRepoConfig);
  const toplevel = await topLevel(root);
  const commit = await revision(root, 'HEAD');
  const status = await git(root, ['status', '--porcelain', '--branch', '-z', '--ignore-submodules=dirty']);
  const [header, ...changes] = splitZero(status);
  const branch = header.replace(/^## (?:No commits yet on |Initial commit on )?/, '').split('...')[0];
  return { isRepo: true, toplevel, branch: branch.startsWith('HEAD ') ? null : branch, commit, dirty: !!changes.length };
}

export async function checkIgnored(root, relPaths) {
  if (!relPaths.length || !inWorkTree(realpathSync(root))) return [];
  // check-ignore rejects even Git's implicit 'literal' magic. It takes filenames,
  // not globs. Reject magic prefixes and send only NUL-framed names on stdin.
  const input = relPaths.map(validatePathspec).join('\0') + '\0';
  return splitZero(await git(root, [
    '--no-literal-pathspecs', 'check-ignore', '-z', '--stdin'
  ], [1], input));
}

export async function listRepoFiles(root) {
  return splitZero(await git(root, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--']));
}

async function emptyTree(root) {
  // Git knows this tree even in a new repository. Never write an object.
  const format = (await git(root, ['rev-parse', '--show-object-format'])).trim();
  if (format !== 'sha1' && format !== 'sha256') throw badArgument();
  return createHash(format).update('tree 0\0').digest('hex');
}

async function diffCommand(root, { mode = 'working', base, head, mergeBase = false,
  paths = [], trustRepoConfig, homedir }) {
  if (mergeBase && (mode !== 'range' || head === undefined)) throw badArgument();
  if (base !== undefined) validateRev(base);
  if (head !== undefined) validateRev(head);
  if (!Array.isArray(paths)) throw badArgument();
  paths.forEach(validatePathspec);
  const real = validateRoot(root, { homedir });
  if (!lstatSync(join(real, '.git'), { throwIfNoEntry: false })) {
    throw new VxError('E054', 'Missing Git work tree root.', { hint: 'Choose the top-level project directory.' });
  }
  await requireSafeConfig(real, trustRepoConfig);
  if (await topLevel(real) !== real) {
    throw new VxError('E054', 'Not the Git top level.', { hint: 'Choose the top-level project directory.' });
  }
  const args = mode === 'commit' ? ['diff-tree', '-r', '--root', '--no-commit-id'] : ['diff'];
  const ids = [];
  let workingBase;
  if (mode === 'working') {
    workingBase = await revision(real, 'HEAD');
    ids.push(workingBase ?? await emptyTree(real));
  } else if (mode === 'staged') {
    // With no explicit commit, --cached uses HEAD or the empty tree on an unborn branch.
    args.push('--cached');
  } else if (mode === 'range') {
    const left = await resolveRev(real, base);
    const right = head === undefined ? null : await resolveRev(real, head);
    if (mergeBase) {
      const common = await git(real, ['merge-base', left, right], [1]);
      if (!common) throw badArgument();
      ids.push(validateRev(common.trim()));
    } else ids.push(left);
    if (right) ids.push(right);
  } else if (mode === 'commit') {
    const commit = await resolveRev(real, head ?? base ?? 'HEAD');
    const parent = await revision(real, commit + '^1');
    if (parent) ids.push(parent);
    ids.push(commit);
  } else if (mode !== 'unstaged') throw badArgument();
  args.push('--no-ext-diff', '--no-textconv', '--no-color', '--submodule=short', '--find-renames',
    '--ignore-submodules=dirty', '--raw', '--numstat', '-z');
  return { real, args, ids, paths, mode, workingBase };
}

// --raw -z and --numstat -z supply literal paths (including tabs and newlines).
// With index refresh disabled, raw can include stat-only changes. Only emit
// files actually present in numstat, in its order, followed by patch bodies.
function parseChanges(output) {
  let offset = 0;
  function field() {
    const end = output.indexOf('\0', offset);
    if (end === -1) throw badArgument();
    const value = output.slice(offset, end);
    offset = end + 1;
    return value;
  }
  const raw = new Map();
  while (output[offset] === ':') {
    const code = field().split(' ').at(-1)[0];
    const oldPath = code === 'R' ? field() : undefined;
    const path = field();
    const status = ({ A: 'added', D: 'deleted', R: 'renamed' })[code] ?? 'modified';
    raw.set(path, { path, oldPath, status });
  }
  const files = [];
  while (offset < output.length && output[offset] !== '\0') {
    const stat = field();
    const [plus, minus] = stat.split('\t', 2);
    let path = stat.slice(plus.length + minus.length + 2);
    if (!path) {
      field();
      path = field();
    }
    const file = raw.get(path);
    if (!file) throw badArgument();
    file.binary = plus === '-';
    file.added = file.binary ? 0 : Number(plus);
    file.removed = file.binary ? 0 : Number(minus);
    files.push(file);
  }
  return { files, patch: output.slice(offset).replace(/^\0/, '') };
}

function denied(file) {
  return isDenied(file.path) || (file.oldPath && isDenied(file.oldPath));
}

function asDiff({ path, oldPath, status, added, removed, binary }) {
  const stats = { added, removed };
  if (denied({ path, oldPath })) return { path, status, stats, withheld: true, skipped: 'denied' };
  const file = { path, status, stats };
  if (oldPath) file.oldPath = oldPath;
  if (binary) file.binary = true;
  else file.hunks = [];
  return file;
}

function readPatch(file, patch, budget) {
  if (!file.hunks) return;
  let old;
  let next;
  let count = 0;
  let hunk;
  for (const line of patch.split('\n')) {
    const match = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (!match && (!hunk || !/^[ +\-]/.test(line))) continue;
    const size = Buffer.byteLength(line) + 1;
    if (count >= budget.lines || size > budget.bytes) {
      file.truncated = true;
      break;
    }
    budget.bytes -= size;
    if (match) {
      old = Number(match[1]);
      next = Number(match[2]);
      hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
    } else {
      const item = { t: line[0], s: line.slice(1).replace(/\r$/, '') };
      if (item.t !== '+') item.old = old++;
      if (item.t !== '-') item.new = next++;
      hunk.lines.push(item);
      count++;
    }
  }
}

async function untrackedFile(root, path, budget) {
  const file = { path, oldPath: undefined, status: 'added', added: 0, removed: 0, binary: false };
  if (isDenied(path)) return budget ? asDiff(file) : file;
  try {
    const text = (await readWorkingFile(root, path, checkIgnored)).toString();
    const lines = text.split(/\r\n?|\n/);
    if (lines.at(-1) === '') lines.pop();
    file.added = lines.length;
    if (!budget) return file;
    const diff = asDiff(file);
    if (file.added) {
      const header = '@@ -0,0 +1,' + file.added + ' @@';
      if (lines.length > budget.lines) diff.truncated = true;
      const patch = lines.slice(0, budget.lines).map(s => {
        if (budget.onFile || s.length <= 1000) return '+' + s;
        diff.truncated = true;
        return '+' + s.slice(0, 999).replace(/[\uD800-\uDBFF]$/, '') + '…';
      });
      readPatch(diff, [header, ...patch].join('\n'), budget);
    }
    return diff;
  } catch (error) {
    if (!['E052', 'E055', 'E056'].includes(error.code)) throw error;
    file.binary = error.code === 'E055';
    if (!budget) return file;
    const diff = asDiff(file);
    if (!file.binary) diff.skipped = error.code;
    return diff;
  }
}

async function changes(root, options, budget) {
  const { real, args, ids, paths, mode, workingBase } = await diffCommand(root, options);
  if (budget) args.push('--patch', '--unified=3');
  const result = await git(real, [...args, '--end-of-options', ...ids, '--', ...paths]);
  const { files, patch } = parseChanges(result);
  const output = budget ? files.map(asDiff) : files;
  if (budget && patch) {
    const patches = patch.split(/(?<=\n)(?=diff --git )/);
    // Never attach another file's body (possibly withheld) on an ambiguous split.
    if (patches.length !== files.length || !patch.startsWith('diff --git ')) {
      throw new VxError('E_GIT', 'Could not associate Git patches with their files.', {
        hint: 'Narrow the diff to a single file and check for unresolved changes.'
      });
    }
    for (const [index, file] of output.entries()) readPatch(file, patches[index], budget);
  }
  if (mode === 'working') {
    const others = await git(real, ['ls-files', '-z', '--others', '--exclude-standard', '--', ...paths]);
    for (const path of splitZero(others)) {
      const file = await untrackedFile(real, path, budget);
      file.untracked = true;
      output.push(file);
    }
  }
  if (budget?.onFile) {
    const commit = mode === 'commit';
    const base = mode === 'working' ? workingBase : mode === 'staged' ? await revision(real, 'HEAD') :
      commit && ids.length === 1 ? null : ids[0];
    const head = commit ? ids.at(-1) : ids[1];
    const oldSide = mode === 'unstaged' ? ':' : base && base + ':';
    const newSide = mode === 'staged' ? ':' : head && head + ':';
    // Release both full texts after each file. Only the sanitized hunks leave this call.
    for (const [index, file] of output.entries()) {
      const sides = {};
      if (file.hunks?.length && !file.withheld && !file.skipped) {
        if (file.status !== 'added' && oldSide) {
          sides.old = await blob(real, oldSide, file.oldPath ?? file.path);
        }
        if (file.status !== 'deleted') {
          if (newSide) sides.new = await blob(real, newSide, file.path);
          else {
            try {
              sides.new = (await readWorkingFile(real, file.path, checkIgnored)).toString();
            } catch (error) {
              if (!['E052', 'E055', 'E056'].includes(error.code)) throw error;
              if (error.code !== 'E055') {
                file.skipped = error.code;
                file.withheld = true;
                delete file.hunks;
              }
            }
          }
        }
      }
      output[index] = budget.onFile(file, sides, index);
    }
    const changed = paths.length ? (await listChanges(real, { ...options, paths: [] })).length : output.length;
    const diff = { mode, scope: { changed, shown: output.length }, files: output };
    if (base) diff.base = base;
    if (head) diff.head = head;
    return diff;
  }
  return output;
}

async function blob(root, side, path) {
  if (isDenied(path)) return null;
  return git(root, ['show', '--no-ext-diff', '--no-textconv', '--end-of-options', side + path, '--'],
    [128, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER']);
}

export function listChanges(root, options = {}) {
  return changes(root, options);
}

export function diffFiles(root, options = {}, { maxLinesPerFile = 2000, maxTotalBytes = 600000 } = {}) {
  return changes(root, options, { lines: maxLinesPerFile, bytes: maxTotalBytes });
}

/** @param {string} root @param {object} options @param {Function} onFile */
export function readDiff(root, options, onFile) {
  return changes(root, options, { lines: 2000, bytes: 600000, onFile });
}
