import { createHash, randomUUID } from 'node:crypto';
import {
  linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync
} from 'node:fs';
import os from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { VxError } from './errors.mjs';
import { containsPath, inWorkTree } from './paths.mjs';

function unsafeOutput(message) {
  return new VxError('E058', message, {
    hint: 'Use a safe file name and an output folder outside Git work trees.'
  });
}

export function validateName(s) {
  if (typeof s !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,79}$/u.test(s)) {
    throw unsafeOutput('Invalid project or subject name.');
  }
  return s;
}

export function slugify(s) {
  const slug = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, '');
  return slug || 'explain-' + createHash('sha256').update(s).digest('hex').slice(0, 6);
}

export function libraryRoot({ out, env = process.env, config = {}, homedir = os.homedir() } = {}) {
  return resolve(out || env.VISUAL_EXPLAIN_HOME || config.home || join(homedir, 'VisualExplain'));
}

export function readEmbeddedDoc(htmlText) {
  const script = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  for (const [, attrs, body] of htmlText.matchAll(script)) {
    if (/\sid\s*=\s*(['"])vx-doc\1/i.test(attrs) &&
        /\stype\s*=\s*(['"])application\/json\1/i.test(attrs)) return body;
  }
  return null;
}

function sameDocument(html, docId) {
  if (typeof html !== 'string' || typeof docId !== 'string' || !docId) return false;
  const head = html.split(/<\/head\s*>|<script\b/i, 1)[0].replace(/<!--[\s\S]*?-->/g, '');
  let generator = false;
  let id;
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const name = tag.match(/\sname\s*=\s*(['"])(.*?)\1/i)?.[2];
    const content = tag.match(/\scontent\s*=\s*(['"])(.*?)\1/i)?.[2];
    if (name === 'generator' && /^visual-explain(?:[ /]v?[\d.]+)?$/i.test(content)) generator = true;
    if (name === 'vx-doc-id') id = content;
  }
  if (!generator) return false;
  if (id !== undefined) return id === docId;
  try {
    const doc = JSON.parse(readEmbeddedDoc(html));
    return (doc?.rendered?.docId ?? doc?.docId ?? doc?.meta?.docId) === docId;
  } catch {
    return false;
  }
}

// null means free. Links, directories and unreadable files occupy their name.
function existingHtml(file) {
  const entry = lstatSync(file, { throwIfNoEntry: false });
  if (!entry) return null;
  if (!entry.isFile()) return true;
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return true;
  }
}

function* available(file, docId, existing = existingHtml) {
  for (let n = 1; n <= 100; n++) {
    const candidate = n === 1 ? file : file.replace(/\.html$/i, '-' + n + '.html');
    const present = typeof existing === 'function' ? existing(candidate) : existing.get(candidate);
    const free = present == null || present === false;
    if (free || sameDocument(present, docId)) yield { path: candidate, replace: !free };
  }
  throw unsafeOutput('No available output name after 100 attempts: ' + file);
}

function projectFile({ root, project = 'general', subject, date }) {
  validateName(project);
  validateName(subject);
  const day = date instanceof Date ? date.toISOString().slice(0, 10) : date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw unsafeOutput('Invalid output date.');
  const dir = join(root, project);
  if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw unsafeOutput('Linked project folder.');
  }
  return join(dir, day + '-' + subject + '.html');
}

/** existing is a path-to-HTML lookup (function or Map), defaulting to disk. */
export function targetPath(options) {
  return available(projectFile(options), options.docId, options.existing).next().value.path;
}

export function writeAtomic(file, text, publish = renameSync) {
  const temp = join(dirname(file), '.vx-' + randomUUID() + '.tmp');
  try {
    writeFileSync(temp, text, { flag: 'wx', mode: 0o600 });
    return publish(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function publishHtml(file, html, docId, beforePublish) {
  return writeAtomic(file, html, temp => {
    for (const { path, replace } of available(file, docId)) {
      beforePublish?.(path);
      if (replace) {
        if (!sameDocument(existingHtml(path), docId)) continue;
        renameSync(temp, path);
      } else {
        try {
          linkSync(temp, path);
        } catch (error) {
          if (error.code === 'EEXIST') continue;
          throw error;
        }
      }
      return path;
    }
  });
}

// Check before creating any directories, including when a parent is a symlink.
function directory(dir, explicit = false) {
  let ancestor = resolve(dir);
  while (!lstatSync(ancestor, { throwIfNoEntry: false })) ancestor = dirname(ancestor);
  if (!explicit && inWorkTree(realpathSync(ancestor))) throw unsafeOutput('Output inside a Git work tree.');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const real = realpathSync(dir);
  if (!explicit && inWorkTree(real)) throw unsafeOutput('Output inside a Git work tree.');
  return real;
}

function childDirectory(parent, name, explicit = false) {
  const dir = join(parent, name);
  if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw unsafeOutput('Linked output folder.');
  }
  const real = directory(dir, explicit);
  if (!containsPath(parent, real)) throw unsafeOutput('Output leaves the configured folder.');
  return real;
}

// Inspect each predictable component before following it or creating children.
function temporaryChild(parent, name) {
  const dir = join(parent, name);
  try {
    mkdirSync(dir, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') return null;
  }
  let entry;
  try {
    entry = lstatSync(dir);
  } catch {
    return null;
  }
  if (!entry.isDirectory() || (entry.mode & 0o022) ||
      (typeof process.getuid === 'function' && entry.uid !== process.getuid())) return null;
  if (inWorkTree(dir)) throw unsafeOutput('Output inside a Git work tree.');
  return dir;
}

function temporaryDirectory(tmpdir, forWork = false) {
  const parent = directory(tmpdir);
  const root = temporaryChild(parent, 'visual-explain');
  const dir = forWork && root ? temporaryChild(root, 'work') : root;
  if (dir) return { dir, note: 'The library is not writable. Saved in temporary storage.' };
  return {
    dir: mkdtempSync(join(parent, 'visual-explain-')),
    note: 'The library is not writable. The shared folder was unsafe or unavailable. Saved in a private temporary folder.'
  };
}

/** Pass out for an explicit file or directory, root for the configured library. */
export function saveHtml({ html, out, root, temp = false, tmpdir = os.tmpdir(), project = 'general',
  subject, date = new Date(), docId, env, config, homedir, beforePublish }) {
  function save(dir, saved, note = null) {
    const explicit = saved === 'custom';
    let file;
    if (explicit && /\.html$/i.test(dir)) {
      const parent = directory(dirname(dir), true);
      file = join(parent, basename(dir));
    } else {
      validateName(project);
      validateName(subject);
      const parent = directory(dir, explicit);
      childDirectory(parent, project, explicit);
      file = projectFile({ root: parent, project, subject, date });
    }
    const path = publishHtml(file, html, docId, beforePublish);
    return { path, saved, note };
  }

  if (out) return save(out, 'custom');
  if (temp) return save(temporaryDirectory(tmpdir).dir, 'temp');
  try {
    return save(root ?? libraryRoot({ env, config, homedir }), 'library');
  } catch (error) {
    if (!['EACCES', 'EPERM', 'EROFS', 'ENOTDIR', 'EEXIST', 'ENOSPC', 'EDQUOT'].includes(error.code)) {
      throw error;
    }
    const { dir, note } = temporaryDirectory(tmpdir);
    return save(dir, 'temp', note);
  }
}

export function newWorkdir(slug, { tmpdir = os.tmpdir() } = {}) {
  validateName(slug);
  const { dir: work } = temporaryDirectory(tmpdir, true);
  return mkdtempSync(join(work, slug + '-'));
}
