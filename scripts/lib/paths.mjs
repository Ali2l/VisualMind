import { lstatSync, realpathSync, statSync } from 'node:fs';
import os from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { VxError } from './errors.mjs';

const deniedNames = new Set([
  '.npmrc', '.netrc', '.git-credentials', '.pypirc', '.dockercfg', '.pgpass',
  '.my.cnf', '.htpasswd', '.vault-token', 'key.properties', 'local.properties',
  'auth.json', 'hosts.yml', '.git', '.ssh', '.aws', '.azure', '.gnupg', '.kube',
  '.docker', '.claude', '.codex', 'gcloud'
]);

export function isDenied(relPath) {
  return relPath.toLowerCase().split(/[/\\]/).some(part =>
    deniedNames.has(part) ||
    /^(?:\.env|id_(?:rsa|ed25519|ecdsa|dsa)|credentials|secrets|\.yarnrc|kubeconfig)/.test(part) ||
    /\.(?:pem|key|p12|keystore|ppk|pfx|jks|p8|kdbx|asc|gpg|ovpn|mobileprovision|tfvars|env)$/.test(part) ||
    part.includes('.tfstate') || part.endsWith('_history') ||
    (part.endsWith('.json') && /service-account|adminsdk/.test(part)));
}

/** Both arguments must be canonical absolute paths. Includes equality. */
export function containsPath(parent, target) {
  const rel = relative(parent, target);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

/** Also handles linked worktrees, where .git is a file. Fail closed on broken markers. */
export function inWorkTree(dir) {
  for (let current = dir; ; current = dirname(current)) {
    if (lstatSync(join(current, '.git'), { throwIfNoEntry: false })) return true;
    if (current === dirname(current)) return false;
  }
}

export function validateRoot(root, { homedir = os.homedir() } = {}) {
  try {
    const real = realpathSync(root);
    let home = resolve(homedir);
    if (statSync(home, { throwIfNoEntry: false })) home = realpathSync(home);
    if (!isDenied(real) && statSync(real).isDirectory() &&
        dirname(real) !== real && !containsPath(real, home)) return real;
  } catch {
    // Report the same refusal for missing and inaccessible directories.
  }
  throw new VxError('E054', 'Unsafe read root.', {
    path: root, hint: 'Choose a project directory below or outside your home folder.'
  });
}

function relativeFile(file) {
  return typeof file === 'string' && file.length > 0 && !isAbsolute(file) &&
    !/[\\\0:]/.test(file) && !file.startsWith('~') &&
    !file.split('/').some(segment => segment === '..' || segment === '~');
}

export function resolveInside(root, relPath) {
  if (relativeFile(relPath) && !isDenied(relPath)) {
    try {
      const real = realpathSync(root);
      const target = realpathSync(join(real, relPath));
      if (target !== real && containsPath(real, target) && !isDenied(relative(real, target))) {
        return target;
      }
    } catch {
      // Do not disclose the target of a broken or inaccessible link.
    }
  }
  throw new VxError('E052', 'Source path is missing, denied or outside the root.', {
    path: relPath, hint: 'Choose an existing non-sensitive file relative to the read root.'
  });
}

// Compare canonical spec and code paths with this installation's examples.
// Resolve the parent so a replaced examples symlink cannot extend the exception.
const examples = join(realpathSync(new URL('../../', import.meta.url)), 'examples');

export function validateCodeFile(specDir, relFile, { roots = [] } = {}) {
  try {
    const dir = realpathSync(specDir);
    const file = resolveInside(dir, relFile);
    const entry = lstatSync(join(dir, relFile));
    if (relFile.endsWith('.js') && file.endsWith('.js') && entry.isFile() && entry.size < 200000 &&
        !roots.some(root => containsPath(realpathSync(root), dir) || containsPath(realpathSync(root), file)) &&
        ((containsPath(examples, dir) && containsPath(examples, file)) ||
         (!inWorkTree(dir) && !inWorkTree(dirname(file))))) return file;
  } catch {
    // Code-file violations all use E100, including a failed realpath.
  }
  throw new VxError('E100', 'Unsafe code file or spec folder.', {
    path: relFile, hint: 'Use a regular .js file under 200 KB in a separate, non-repository spec folder.'
  });
}
