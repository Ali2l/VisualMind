import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MAX_DIFF_BYTES, MAX_DIFF_LINES, MAX_EXCERPT_BYTES, MAX_SOURCE_LINE } from '../../engine/src/shared/caps.js';
import { CODES } from '../../engine/src/shared/codes.js';
import { getPath } from '../../engine/src/shared/jsonpath.js';
import { parseRef } from '../../engine/src/shared/refs.js';
import { classifyLink, parseRich } from '../../engine/src/shared/text.js';
import { VERSION } from '../../engine/src/version.js';
import { childPath, fieldsOf, inspect, requireValid } from './author.mjs';
import { runCheck } from './check.mjs';
import { UsageError, VxError } from './errors.mjs';
import { readDiff, repoFacts } from './git.mjs';
import { excerptHash, index, sourceExcerpt } from './library.mjs';
import { load, loadCode } from './load.mjs';
import { texToMathTree } from './math.mjs';
import { openInBrowser } from './open.mjs';
import { saveHtml, validateName } from './output.mjs';
import { assemblePage } from './page.mjs';
import { inWorkTree, isDenied, resolveInside, validateRoot } from './paths.mjs';
import { redactDiff, redactJson, redactText, scanInvisible } from './redact.mjs';

const personal = new Set(['email', 'phone', 'card', 'iban']);
const hash = text => createHash('sha256').update(text).digest('hex');
const own = (item, key) => Object.hasOwn(item, key);
const pathOf = path => path.replace(/^\$\.?/, '');
const safe = text => redactText(text).text;
const commitId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

function checkPaths(doc) {
  fieldsOf(doc, (type, value, path) => {
    if (type !== 'Path') return;
    const code = path.endsWith('.file') ? 'E100' : path.endsWith('.git.root') ? 'E054' : 'E052';
    if (!value || /^[/~]|[\\:\0]/.test(value) || value.split('/').some(part => part === '..' || part === '~') ||
        (code === 'E100' && !value.endsWith('.js')) ||
        (isDenied(value) && (path.startsWith('$.sources') || code !== 'E052'))) {
      throw new VxError(code, 'Invalid or denied relative path.', { path: safe(pathOf(path)),
        hint: 'Use a non-sensitive path relative to the approved folder.' });
    }
  });
}

function diagnostics() {
  const warnings = [];
  const counts = new Map();
  const masked = new Set();
  const seen = new Set();
  function warn(code, path, detail = '') {
    const def = CODES.get(code);
    const key = JSON.stringify([code, path, detail]);
    if (seen.has(key)) return;
    seen.add(key);
    const message = def.message.split('{found}. ')[1] + (detail ? ' ' + detail : '');
    warnings.push({ code, path: safe(pathOf(path)), message, hint: def.hint });
  }
  function hit(root, prefix = '$') {
    return (kind, path, length) => {
      const rule = kind === 'sensitive-key' ? 'key' : kind;
      counts.set(rule, (counts.get(rule) ?? 0) + 1);
      const location = root + path.slice(prefix.length);
      masked.add(location);
      if (!personal.has(rule) && rule !== 'denied-file') {
        warn('W270', location, rule + (length ? ' (' + length + ' characters)' : ''));
      }
    };
  }
  function invisible(text, path, line = 1) {
    for (const item of scanInvisible(text)) warn('W330', path, item.codePoint + ' at line ' + (line + item.line - 1));
  }
  function finish() {
    const rules = [];
    for (const [rule, count] of counts) {
      if (personal.has(rule)) warn('W271', '$', rule + ' (' + count + ')');
      rules.push({ rule, count });
    }
    return rules;
  }
  return { warnings, masked, warn, hit, invisible, finish };
}

// References and links come from typed fields only, never from example data.
function references(doc) {
  const requests = new Map();
  const hosts = new Set();
  function add(ref) {
    if (!ref) return;
    if (!requests.has(ref.src)) requests.set(ref.src, []);
    requests.get(ref.src).push(ref.lines ?? doc.sources?.[ref.src]?.lines);
  }
  function link(href) {
    const parsed = classifyLink(href);
    if (parsed.kind === 'external') hosts.add(new URL(href).hostname);
    if (parsed.kind === 'src') add(parsed.ref);
  }
  function tokens(items) {
    for (const token of items) {
      if (token.href) link(token.href);
      if (token.children) tokens(token.children);
      for (const row of token.items ?? []) tokens(row);
    }
  }
  fieldsOf(doc, (type, value) => {
    if (type === 'Ref') add(parseRef(value));
    if (type === 'Text') {
      for (const s of typeof value === 'string' ? [value] : Object.values(value)) tokens(parseRich(s));
    }
    if (type === 'External' || type === 'Link') link(value);
  });
  return { requests, hosts: [...hosts] };
}

function refuseChange(path) {
  throw new VxError('E068', 'Redaction would change the value at ' + pathOf(path) + '.', {
    path: pathOf(path), hint: 'Replace the value with a synthetic one.'
  });
}

function protect(doc, rendered, report) {
  const exemptPaths = new Map();
  const expressions = new Set();
  const revisions = new Set();
  const bases = new Map();
  const payloads = new Map();
  fieldsOf(doc, (type, value, path) => {
    if (['View', 'Flow', 'Scenario', 'Block'].includes(type) && value.basis) bases.set(path, value.basis);
    if (type === 'Flow') {
      // The free-text assignment heuristic also catches token == "expired".
      // Recognize a comparison only when its literal is itself an input
      // value scanned below. Other expression strings retain the usual masks.
      function comparison(rule, field) {
        const match = rule.when?.match(/^\s*(\w+)\s*==\s*(["'])([^"'\\]*)\2\s*$/);
        if (!match) return;
        const [, name, , literal] = match;
        const input = value.inputs?.find(item => item.id === name);
        if (input && (input.value === literal || input.options?.some(option => option.value === literal) ||
            value.scenarios.some(item => item.given?.[name] === literal))) {
          expressions.add(field + '.when');
        }
      }
      for (const [i, rule] of (value.select ?? []).entries()) comparison(rule, path + '.select[' + i + ']');
      for (const [i, scenario] of value.scenarios.entries()) {
        for (const [j, step] of scenario.steps.entries()) {
          comparison(step, path + '.scenarios[' + i + '].steps[' + j + ']');
        }
      }
    }
    if (type === 'Scenario') {
      exemptPaths.set(path + '.given', '');
      exemptPaths.set(path + '.init.set', '');
    }
    if (type === 'Step') {
      exemptPaths.set(path + '.set', '');
      exemptPaths.set(path + '.unset', '');
      const key = value.at ? (own(value, 'out') ? 'out' : 'in') : 'data';
      payloads.set(path + '.' + key, path);
    }
    if (type === 'Stop') exemptPaths.set(path + '.at.values', '');
    if (type === 'View') {
      if (value.type === 'changes' && value.git) {
        const diff = rendered.diffs?.[value.id];
        for (const name of ['base', 'head']) {
          // Only a full id already present in the resolved comparison is a
          // digest. Arbitrary revision strings still get the encoded-line rule.
          const id = value.git[name];
          if (id && (id === diff?.base || id === diff?.head)) revisions.add(path + '.git.' + name);
        }
      }
      for (const [i] of (value.presets ?? []).entries()) exemptPaths.set(path + '.presets[' + i + '].values', '');
      for (const [i] of (value.stages ?? []).entries()) {
        const stage = path + '.stages[' + i + ']';
        payloads.set(stage + '.value', stage);
      }
    }
    if (type === 'Input') {
      for (const key of ['value', 'min', 'max']) exemptPaths.set(path + '.' + key, value.id);
      for (const [i] of (value.options ?? []).entries()) exemptPaths.set(path + '.options[' + i + '].value', value.id);
    }
    if (type === 'Block' && ['json', 'diff'].includes(value.t)) {
      payloads.set(path + (value.t === 'json' ? '.value' : '.after'), path);
    }
  });
  const result = redactJson(doc, {
    basis: doc.meta.basis, bases, expressions, revisions, exemptPaths,
    onHit: report.hit('$'), onTemplateHit: refuseChange
  });
  for (const path of result.masked) {
    report.masked.add(path);
    // Only the specific model fields above are exempt. A nested "given" in
    // an ordinary payload cannot opt out of the structural key rule.
    let prefix = path;
    while (prefix) {
      if (exemptPaths.has(prefix)) refuseChange(path);
      const owner = payloads.get(prefix);
      if (owner) {
        const item = getPath(result.value, pathOf(owner));
        if (!item) break;
        const field = path.slice(prefix.length).replace(/^\./, '');
        if (!item.marks || Object.getPrototypeOf(item.marks) !== null) {
          item.marks = Object.assign(Object.create(null), item.marks);
        }
        item.marks[field] = 'masked';
        break;
      }
      prefix = prefix.slice(0, Math.max(0, prefix.lastIndexOf('.'), prefix.lastIndexOf('[')));
    }
  }
  return result.value;
}

function snapshotExcerpt(entry, source, onHit) {
  if (entry.origin === 'missing') return { origin: 'missing' };
  const clean = redactText(entry.lines.map(line => line.s).join('\n'), {
    path: source.path, preserveLines: true, onHit
  }).text.split('\n');
  const lines = entry.lines.map(({ n }, i) => ({ n, s: clean[i] ?? '«redacted»' }));
  return { ...entry, lines, origin: 'snapshot', checked: false };
}

async function sources(doc, previous, root, allowIgnored, report) {
  const { requests } = references(doc);
  const output = Object.create(null);
  let remaining = MAX_EXCERPT_BYTES;
  for (const [id, source] of Object.entries(doc.sources ?? {})) {
    const ranges = requests.get(id);
    if (!ranges) {
      delete doc.sources[id];
      continue;
    }
    if (!source.path) continue;
    const path = childPath('$.rendered.sources', id);
    const onHit = report.hit(path);
    const entry = previous ? snapshotExcerpt(previous.sources[id], source, onHit) :
      await sourceExcerpt(root, source, {
        ranges: ranges.some(Boolean) ? ranges.map(range => range ?? [1, 60]) : [],
        allowIgnored, onHit
      });
    output[id] = entry;
    if (entry.origin === 'missing') {
      report.warn('W275', childPath('$.sources', id));
      continue;
    }
    for (const [i, line] of entry.lines.entries()) {
      if (line.s.length > MAX_SOURCE_LINE) {
        line.s = line.s.slice(0, MAX_SOURCE_LINE - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
        entry.truncated = true;
      }
      const size = Buffer.byteLength(line.s);
      if (size > remaining) {
        entry.lines.length = i;
        entry.truncated = true;
        break;
      }
      remaining -= size;
      report.invisible(line.s, path, line.n);
    }
    entry.startLine = entry.lines[0]?.n ?? 0;
    entry.endLine = entry.lines.at(-1)?.n ?? 0;
    entry.excerptSha256 = excerptHash(entry.lines);
    if (entry.truncated) report.warn('W274', path);
  }
  return output;
}

function repository(root, subdir) {
  if (!subdir || subdir === '.') return root;
  try {
    return validateRoot(resolveInside(root, subdir));
  } catch {
    throw new VxError('E054', 'Invalid Git work tree root.', { hint: 'Choose a repository under --root.' });
  }
}

function diffBytes(file) {
  let size = 0;
  for (const hunk of file.hunks ?? []) {
    size += Buffer.byteLength(hunk.header) + 1;
    for (const line of hunk.lines) size += Buffer.byteLength(line.s) + 2;
  }
  return size;
}

function cleanFiles(path, report, basis) {
  let budget = MAX_DIFF_BYTES;
  return (file, sides, index) => {
    const location = path + '[' + index + ']';
    const result = redactDiff([file], { basis, onHit: report.hit(location, '$[0]') },
      sides && new Map([[file.path, sides]]));
    for (const key of result.masked) report.masked.add(location + key.slice(4));
    const [clean] = result.value;
    let count = 0;
    for (const [i, hunk] of (clean.hunks ?? []).entries()) {
      budget -= Buffer.byteLength(hunk.header) + 1;
      if (budget < 0) {
        clean.truncated = true;
        clean.hunks.length = i;
        break;
      }
      for (const [j, line] of hunk.lines.entries()) {
        budget -= Buffer.byteLength(line.s) + 2;
        if (budget < 0 || ++count > MAX_DIFF_LINES) {
          clean.truncated = true;
          hunk.lines.length = j;
          clean.hunks.length = i + 1;
          break;
        }
        report.invisible(line.s, location, line.new ?? line.old);
      }
    }
    if (clean.truncated) report.warn('W274', location);
    return clean;
  };
}

async function changes(doc, previous, root, trustRepoConfig, rendered, report, rootFacts) {
  const repos = new Map();
  if (rootFacts) repos.set(root, rootFacts);
  async function facts(dir) {
    if (!repos.has(dir)) repos.set(dir, await repoFacts(dir, { trustRepoConfig }));
    return repos.get(dir);
  }
  const diffs = Object.create(null);
  for (const [index, view] of doc.views.entries()) {
    if (view.type !== 'changes') continue;
    if (view.files) {
      const clean = cleanFiles('$.views[' + index + '].files', report, view.basis);
      view.files = view.files.map((file, i) => clean(file, null, i));
    }
    if (!view.git) continue;
    const path = childPath('$.rendered.diffs', view.id);
    const clean = cleanFiles(path + '.files', report);
    if (previous) {
      const diff = previous.diffs?.[view.id];
      if (!diff) throw new VxError('E004', 'Missing embedded diff.', { path });
      for (const id of [diff.base, diff.head]) {
        if (id !== undefined && !commitId.test(id)) throw new VxError('E064', 'Invalid snapshot revision.', { path });
      }
      const { files, ...metadata } = diff;
      diffs[view.id] = { ...metadata, files: files.map((file, i) => clean(file, null, i)) };
    } else {
      const dir = repository(root, view.git.root);
      const info = await facts(dir);
      if (!info.isRepo || info.toplevel !== dir) throw new VxError('E054', 'Choose a Git work tree root.');
      const { mode, base, head, mergeBase, paths } = view.git;
      diffs[view.id] = await readDiff(dir, { mode, base, head, mergeBase, paths, trustRepoConfig }, clean);
    }
  }
  if (Object.keys(diffs).length) rendered.diffs = diffs;
  const repo = previous ? previous.repo : repos.values().next().value;
  if (repo?.isRepo || previous?.repo) {
    const { branch, commit, dirty } = repo;
    if (commit !== null && !commitId.test(commit)) throw new VxError('E064', 'Invalid snapshot commit.');
    rendered.repo = { branch: branch === null ? null : redactText(branch, {
      onHit: report.hit('$.rendered.repo.branch')
    }).text, commit, dirty };
  }
}

function missingFiles(doc, root, rendered, report) {
  const included = new Set();
  for (const diff of Object.values(rendered.diffs ?? {})) {
    for (const file of diff.files) {
      included.add(file.path);
      if (file.oldPath) included.add(file.oldPath);
    }
  }
  const missing = new Set();
  function check(paths, location) {
    for (const [i, path] of (paths ?? []).entries()) {
      if (included.has(path)) continue;
      try {
        if (root && statSync(resolveInside(root, path)).isFile()) continue;
      } catch { /* An inaccessible entry is not evidence. */ }
      missing.add(path);
      report.warn('W278', location + '[' + i + ']');
    }
  }
  check(doc.meta.consulted, 'meta.consulted');
  for (const [id, entity] of Object.entries(doc.entities ?? {})) check(entity.files, childPath('entities', id) + '.files');
  if (missing.size) rendered.missingFiles = [...missing];
}

function convert(doc, report) {
  let formulas = 0;
  fieldsOf(doc, (type, value, path) => {
    if (type === 'Block' && value.t === 'formula') {
      formulas++;
      delete value.mml;
      const result = texToMathTree(value.tex);
      if (result.ok) value.mml = result.mml;
      else report.warn('W276', path + '.tex');
    }
    if ((type === 'Source' || type === 'Block') && value.code) report.invisible(value.code, path + '.code');
    if (type === 'Block' && value.t === 'log') {
      value.lines.forEach((line, i) => report.invisible(line.text ?? line, path + '.lines', i + 1));
    }
    if (type === 'Json') {
      function scan(item, location) {
        if (typeof item === 'string') report.invisible(item, location);
        if (item && typeof item === 'object') {
          for (const [key, child] of Object.entries(item)) {
            scan(child, Array.isArray(item) ? location + '[' + key + ']' : childPath(location, key));
          }
        }
      }
      scan(value, path);
    }
  });
  return formulas;
}

function embedded(doc, formulas, font) {
  const sources = [];
  for (const [id, entry] of Object.entries(doc.rendered.sources)) {
    const intervals = [];
    let bytes = 0;
    for (const { n, s } of entry.lines ?? []) {
      if (intervals.at(-1)?.[1] === n - 1) intervals.at(-1)[1] = n;
      else intervals.push([n, n]);
      bytes += Buffer.byteLength(s);
    }
    const lines = intervals.map(([a, b]) => a === b ? String(a) : a + '-' + b).join(',');
    sources.push({ id, path: doc.sources[id].path, lines, bytes, origin: entry.origin });
  }
  const diffs = Object.values(doc.rendered.diffs ?? {}).flatMap(diff => diff.files.map(file => ({
    path: file.path, status: file.status, bytes: diffBytes(file), withheld: Boolean(file.withheld)
  })));
  return { sources, diffs, codeFiles: Object.keys(doc.rendered.code ?? {}).length, formulas, font };
}

/** @param {string} file @param {object} [options] @returns {Promise<object>} */
export async function render(file, options = {}) {
  const { temp, out, fromResolved, trustRepoConfig, allowIgnored, strict, config = {} } = options;
  if (out && temp) throw new UsageError('Choose either --temp or --out.');
  const input = load(file, { html: fromResolved });
  const checked = inspect(input.doc, Boolean(fromResolved));
  requireValid(checked.findings);
  const original = checked.doc;
  const previous = original.rendered;
  const subject = basename(file).replace(/^\d{4}-\d\d-\d\d-(?=.*\.html$)/i, '').replace(/(?:\.vx)?\.json$|\.html$/i, '');
  original.meta.project = validateName(original.meta.project ?? 'general');
  original.meta.subject = validateName(original.meta.subject ?? subject);
  const needsRoot = Object.values(original.sources ?? {}).some(item => item.path !== undefined) ||
    original.views.some(view => view.type === 'changes' && view.git);
  if (!fromResolved && needsRoot && !options.root) {
    throw new UsageError('Provide --root DIR for path sources and Git changes.');
  }
  const root = !fromResolved && options.root ? validateRoot(options.root) : undefined;
  checkPaths(original);
  const code = loadCode(original, input.real, root ? [root] : [], fromResolved);
  delete original.rendered;
  const report = diagnostics();
  const rendered = {
    docId: previous?.docId ?? hash(input.real).slice(0, 16),
    created: new Date().toISOString(), generator: 'visual-explain ' + VERSION
  };
  const rootFacts = root && inWorkTree(root) ? await repoFacts(root, { trustRepoConfig }) : undefined;
  rendered.sources = await sources(original, previous, root, allowIgnored, report);
  await changes(original, previous, root, trustRepoConfig, rendered, report, rootFacts);
  const doc = protect(original, rendered, report);
  if (!previous) missingFiles(doc, root, rendered, report);
  else if (previous.missingFiles) rendered.missingFiles = redactJson(previous.missingFiles, {
    onHit: report.hit('$.rendered.missingFiles')
  }).value;
  if (Object.keys(code).length) {
    rendered.code = Object.create(null);
    for (const [name, text] of Object.entries(code)) {
      const file = safe(name);
      const path = childPath('$.rendered.code', file);
      rendered.code[file] = redactText(text, { path: name, onHit: report.hit(path) }).text;
      report.invisible(rendered.code[file], path);
    }
  }
  const formulas = convert(doc, report);
  const links = { hosts: references(doc).hosts, shown: !options.noExternalLinks };
  if (!links.shown) rendered.externalLinks = false;
  const redactions = report.finish();
  if (redactions.length) rendered.redactions = redactions;
  doc.rendered = rendered;
  const resolved = inspect(doc, true);
  requireValid(resolved.findings);
  for (const { code, path } of [...checked.findings, ...resolved.findings]) report.warn(code, path);
  const { warnings } = report;
  requireValid(warnings, strict);
  const font = Boolean(options.embedFont || config.embedFont);
  const { html } = assemblePage({ doc, embedFont: font, arabicFont: config['font.arabic'] });
  const contents = embedded(doc, formulas, font);
  const saved = saveHtml({ html, out, temp, config, docId: rendered.docId, date: rendered.created.slice(0, 10),
    project: doc.meta.project, subject: doc.meta.subject });
  const notes = [];
  if (saved.saved === 'library') {
    try {
      index(config);
      notes.push('Library index updated.');
    } catch {
      notes.push('Page saved. Could not refresh the library index.');
    }
  }
  const { notes: checkNotes = [], ...check } = options.check ? await runCheck(saved.path) :
    { status: 'not-requested', reason: null, findings: [], screenshots: [] };
  notes.push(...checkNotes);
  const { opened, reason } = options.open ? await openInBrowser(saved.path) : { opened: false };
  if (reason) notes.push('Could not open the page (' + reason + ').');
  return {
    ok: check.status !== 'failed', html: saved.path, url: pathToFileURL(saved.path).href, bytes: Buffer.byteLength(html),
    sha256: hash(html), docId: rendered.docId, saved: saved.saved, note: saved.note,
    warnings, redactions, masked: [...report.masked], embedded: contents, links,
    repo: rendered.repo ?? null, check, opened, notes
  };
}
