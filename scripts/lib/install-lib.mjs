import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  realpathSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync
} from 'node:fs';
import os from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { isDeepStrictEqual, promisify } from 'node:util';
import { build, isDistFresh, runtimeFile } from './build-lib.mjs';
import { VxError } from './errors.mjs';
import { resolveRev } from './git.mjs';
import { writeAtomic } from './output.mjs';
import { containsPath } from './paths.mjs';

const name = 'visual-explain';
const markerName = '.vx-install.json';
const payload = [
  'SKILL.md', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'package.json',
  'agents', 'references', 'schemas', 'examples', 'scripts', 'engine', 'docs'
];

function entry(path) {
  return lstatSync(path, { throwIfNoEntry: false });
}

function scanPayload(sourceRoot) {
  const files = [];
  const links = [];
  function visit(rel) {
    const abs = resolve(sourceRoot, rel);
    const stat = entry(abs);
    if (!stat) return;
    if (stat.isSymbolicLink()) {
      links.push(rel);
    } else if (stat.isDirectory()) {
      for (const child of readdirSync(abs).sort()) {
        if (rel === 'docs' && child !== 'decisions.md') continue;
        if (!child.startsWith('.') && child !== 'node_modules') visit(rel + '/' + child);
      }
    } else if (stat.isFile()) {
      files.push({ rel, abs, mode: stat.mode & 0o7777, size: stat.size });
    }
  }
  for (const rel of payload) visit(rel);
  files.sort((a, b) => a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0);
  return { files, links };
}

function linkWarnings(links) {
  return links.map(rel => 'Skipping symbolic link: ' + rel);
}

/** @returns {{files: {rel: string, abs: string, mode: number, size: number}[], warnings: string[]}} */
export function payloadFiles(sourceRoot) {
  const { files, links } = scanPayload(sourceRoot);
  return { files: files.filter(file => runtimeFile(file.rel)), warnings: linkWarnings(links) };
}

function validSkill(root) {
  const path = join(root, 'SKILL.md');
  if (!entry(path)?.isFile()) return false;
  const lines = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines[0].trimEnd() !== '---') return false;
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  if (end < 0) return false;
  const names = lines.slice(1, end).filter(line => /^name\s*:/.test(line));
  return names.length === 1 && /^name\s*:\s*(['"]?)visual-explain\1(?:\s+#.*)?\s*$/.test(names[0]);
}

function readMarker(dir) {
  const path = join(dir, markerName);
  try {
    if (!entry(dir)?.isDirectory() || !entry(path)?.isFile()) return null;
    const marker = JSON.parse(readFileSync(path, 'utf8'));
    return marker?.name === name ? marker : null;
  } catch {
    return null;
  }
}

function linksTo(link, target) {
  try {
    return entry(link)?.isSymbolicLink() && entry(target)?.isDirectory() &&
      realpathSync(link) === realpathSync(target);
  } catch {
    return false;
  }
}

// Resolve aliases in the existing part of a root before creating any directories.
function location(dir) {
  if (entry(dir) || dir === dirname(dir)) return realpathSync.native(dir);
  return join(location(dirname(dir)), basename(dir));
}

export function underCodex(dir, homedir = os.homedir()) {
  const codex = resolve(homedir, '.codex');
  return containsPath(codex, dir) || containsPath(location(codex), location(dir));
}

function targets({ homedir = os.homedir(), agentsRoot, claudeRoot }) {
  const defaultAgents = resolve(homedir, '.agents/skills');
  const canonical = resolve(agentsRoot ?? defaultAgents, name);
  const claudeEntry = resolve(claudeRoot ?? join(homedir, '.claude/skills'), name);
  const codex = resolve(homedir, '.codex');
  const duplicate = join(codex, 'skills', name);
  const warnings = entry(duplicate) ? [
    'Duplicate at ' + duplicate + ' makes $visual-explain ambiguous.'
  ] : [];
  return { canonical, claudeEntry, defaultAgents, homedir, warnings };
}

function validateTargets({ canonical, claudeEntry, homedir }) {
  const first = join(location(dirname(canonical)), name);
  const second = join(location(dirname(claudeEntry)), name);
  for (const [path, code] of [[canonical, 'E111'], [claudeEntry, 'E112']]) {
    if (underCodex(dirname(path), homedir)) {
      throw new VxError(code, 'Cannot modify a skill under .codex: ' + path, { path });
    }
  }
  if (containsPath(first, second) || containsPath(second, first)) {
    throw new VxError('E112', 'Overlapping Claude entry: ' + claudeEntry, { path: claudeEntry });
  }
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function replaceCopy(target, files, makeMarker, code, warnings) {
  const root = dirname(target);
  const temp = join(root, '.visual-explain.tmp-' + process.pid);
  const old = join(root, '.visual-explain.old-' + process.pid);
  mkdirSync(temp);
  let moved = false;
  let marker;
  try {
    for (const { rel, abs, mode } of files) {
      const path = join(temp, rel);
      mkdirSync(dirname(path), { recursive: true });
      copyFileSync(abs, path);
      chmodSync(path, mode);
    }
    marker = makeMarker(temp);
    writeFileSync(join(temp, markerName), marker);
    if (entry(target)) {
      if (!readMarker(target)) throw new VxError(code, 'Foreign entry: ' + target, { path: target });
      if (entry(old)) throw new VxError(code, 'Backup path already exists: ' + old, { path: old });
      renameSync(target, old);
      moved = true;
    }
    renameSync(temp, target);
  } catch (error) {
    if (moved) renameSync(old, target);
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  // The rename committed the new copy. Cleanup can leave a partial backup.
  if (moved) {
    try {
      rmSync(old, { recursive: true });
    } catch {
      warnings.push('Could not remove previous installation: ' + old);
    }
  }
  return marker;
}

export async function install(options) {
  const { sourceRoot, dryRun, platform = process.platform, now = new Date() } = options;
  if (!validSkill(sourceRoot)) {
    throw new VxError('E110', 'Missing SKILL.md or invalid front matter. Expected name: visual-explain.',
      { path: join(sourceRoot, 'SKILL.md') });
  }
  const sourceCommit = dryRun ? null : await resolveRev(sourceRoot, 'HEAD').catch(() => null);
  const paths = targets(options);
  const { canonical, claudeEntry, warnings } = paths;
  validateTargets(paths);
  const exists = !!entry(canonical);
  if (exists && !readMarker(canonical)) {
    throw new VxError('E111', 'Not created by this installer: ' + canonical, { path: canonical });
  }
  const linked = linksTo(claudeEntry, canonical);
  const copy = !!readMarker(claudeEntry);
  if (entry(claudeEntry) && !linked && !copy) {
    throw new VxError('E112', 'Foreign Claude entry: ' + claudeEntry, { path: claudeEntry });
  }
  const inPlace = exists && realpathSync(sourceRoot) === realpathSync(canonical);
  const windows = platform === 'win32';
  const inventory = scanPayload(sourceRoot);
  warnings.push(...linkWarnings(inventory.links));
  const pkg = inventory.files.find(file => file.rel === 'package.json');
  const version = pkg ? JSON.parse(readFileSync(pkg.abs, 'utf8')).version ?? null : null;
  if (version !== null && (typeof version !== 'string' || /[/\\]/.test(version))) {
    throw new VxError('E110', 'Invalid package version.');
  }
  const hasEngine = inventory.files.some(file => file.rel === 'engine/styles/tokens.css');
  // The builder opens fixed paths. If any of them could be links, run it
  // only on the filtered staging tree, never through a link in the source.
  const isolated = hasEngine && (inventory.links.some(rel =>
    rel.startsWith('engine/') || rel === 'package.json') || underCodex(resolve(sourceRoot), paths.homedir));
  let files = inventory.files.filter(file => runtimeFile(file.rel));
  if (hasEngine && !isolated && !isDistFresh(sourceRoot)) {
    if (dryRun) warnings.push('Engine needs rebuilding. Totals describe the current source files.');
    else {
      build(sourceRoot);
      files = payloadFiles(sourceRoot).files;
    }
  }

  let claudeMode = copy ? 'copy' : windows ? 'junction' : 'symlink';
  function result() {
    return {
      canonical, claudeEntry, claudeMode, version,
      fileCount: files.length, bytes: files.reduce((sum, file) => sum + file.size, 0),
      replaced: exists && !inPlace, warnings
    };
  }
  if (dryRun) return { ...result(), dryRun: true };

  function makeMarker(root) {
    if (isolated && !inPlace) {
      if (!isDistFresh(root)) build(root);
      // Only this private staging copy ever received the build inputs.
      for (const { rel } of inventory.files) {
        if (!runtimeFile(rel)) unlinkSync(join(root, rel));
      }
      files = payloadFiles(root).files;
    }
    const hashes = files.map(({ rel }) => [rel, sha256(join(root, rel))]);
    return JSON.stringify({
      name, version, installedAt: new Date(typeof now === 'function' ? now() : now).toISOString(),
      sourceCommit, files: Object.fromEntries(hashes)
    }, null, 2) + '\n';
  }
  mkdirSync(dirname(canonical), { recursive: true });
  mkdirSync(dirname(claudeEntry), { recursive: true });

  function setupClaude(marker) {
    if (linked) return;
    if (!copy) {
      if (!windows) {
        const target = relative(realpathSync(dirname(claudeEntry)), realpathSync(canonical));
        symlinkSync(target, claudeEntry);
        return;
      }
      try {
        symlinkSync(canonical, claudeEntry, 'junction');
        return;
      } catch (error) {
        if (entry(claudeEntry)) throw error;
        claudeMode = 'copy';
      }
    }
    replaceCopy(claudeEntry, payloadFiles(canonical).files, () => marker, 'E112', warnings);
  }

  if (inPlace) {
    const marker = makeMarker(canonical);
    setupClaude(marker);
    writeAtomic(join(canonical, markerName), marker);
  } else {
    const marker = replaceCopy(canonical, isolated ? inventory.files : files, makeMarker, 'E111', warnings);
    setupClaude(marker);
  }
  return result();
}

function checkFiles(root, expected, problems, warnings) {
  // Only read paths discovered in the tree. Marker keys are untrusted.
  const { files, warnings: skipped } = payloadFiles(root);
  warnings.push(...skipped);
  const missing = new Set(Object.keys(expected));
  for (const { abs, rel } of files) {
    if (!missing.delete(rel)) problems.push('Unlisted file: ' + abs);
    else if (sha256(abs) !== expected[rel]) problems.push('Changed file: ' + abs);
  }
  for (const rel of missing) problems.push('Missing file in ' + root + ': ' + rel);
  if (!validSkill(root)) problems.push('Invalid front matter in ' + join(root, 'SKILL.md'));
}

async function probeCodex({ canonical, defaultAgents }, options) {
  const { env = process.env, platform = process.platform, probeHosts = true } = options;
  const skipped = detail => ({ status: 'skipped', detail });
  if (!probeHosts) return skipped('Host probes disabled.');
  if (dirname(canonical) !== defaultAgents) return skipped('Custom agents directory.');
  if (env.CODEX_SANDBOX !== undefined) return skipped('CODEX_SANDBOX is set.');
  if (!env.PATH && !(platform === 'win32' && env.Path)) return skipped('codex is not on PATH.');
  const home = mkdtempSync(join(os.tmpdir(), 'vx-codex-'));
  try {
    const { stdout } = await promisify(execFile)('codex', ['debug', 'prompt-input', 'hi'], {
      cwd: home, env: { ...env, CODEX_HOME: home }, timeout: 30000, killSignal: 'SIGKILL',
      maxBuffer: 16 * 1024 * 1024
    });
    const path = join(canonical, 'SKILL.md');
    // Codex may abbreviate a skill root to r0, r1, etc. Match the listing
    // by name and path suffix, including escaped Windows separators.
    const text = stdout.replace(/\\+/g, '/');
    const found = /(?:^|\s)visual-explain:.*?\(file: .*?\/visual-explain\/SKILL\.md\)/m.test(text);
    return found ? { status: 'ok', detail: 'Found ' + path } :
      { status: 'failed', detail: 'Codex did not list ' + path };
  } catch (error) {
    if (error.code === 'ENOENT') return skipped('codex is not on PATH.');
    return { status: 'failed', detail: 'Codex prompt inspection failed.' };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

export async function checkInstall(options = {}) {
  const paths = targets(options);
  const { canonical, claudeEntry, warnings } = paths;
  const problems = [];
  const marker = readMarker(canonical);
  const files = marker?.files;
  const valid = files && typeof files === 'object' && !Array.isArray(files);
  if (!entry(canonical)?.isDirectory()) problems.push('Missing canonical directory: ' + canonical);
  else if (!valid) problems.push('Missing or invalid marker: ' + join(canonical, markerName));
  else checkFiles(canonical, files, problems, warnings);

  if (!linksTo(claudeEntry, canonical)) {
    const copy = readMarker(claudeEntry);
    if (!copy) problems.push('Missing or incorrect Claude entry: ' + claudeEntry);
    else if (valid) {
      checkFiles(claudeEntry, files, problems, warnings);
      if (!isDeepStrictEqual(copy.files, files)) {
        problems.push('Claude marker differs: ' + join(claudeEntry, markerName));
      }
    }
  }
  const hosts = {
    codex: await probeCodex(paths, options),
    claude: { status: 'skipped', detail: 'no probe without a model call; type /visual-explain in Claude Code' }
  };
  return { ok: !problems.length && hosts.codex.status !== 'failed', problems, warnings, hosts };
}

export function uninstall(options = {}) {
  const paths = targets(options);
  validateTargets(paths);
  const { canonical, claudeEntry, warnings } = paths;
  const removed = [];
  const kept = ['Generated explanations', 'Configuration file'];
  for (const path of [claudeEntry, canonical]) {
    if (!entry(path)) continue;
    const link = path === claudeEntry && linksTo(path, canonical);
    if (!link && !readMarker(path)) {
      kept.push(path);
      warnings.push('Keeping foreign entry: ' + path);
      continue;
    }
    if (!options.dryRun) {
      if (link) unlinkSync(path);
      else rmSync(path, { recursive: true });
    }
    removed.push(path);
  }
  return { removed, kept, warnings };
}
