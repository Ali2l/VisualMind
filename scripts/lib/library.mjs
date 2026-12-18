import { createHash } from 'node:crypto';
import {
  closeSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readSync,
  readdirSync, realpathSync, renameSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';
import { inspect, requireValid } from './author.mjs';
import { VxError } from './errors.mjs';
import { repoFacts } from './git.mjs';
import { load } from './load.mjs';
import { libraryRoot, readEmbeddedDoc, saveHtml, targetPath, writeAtomic } from './output.mjs';
import { inWorkTree, isDenied, validateRoot } from './paths.mjs';
import { redactText } from './redact.mjs';
import { checkExpect, readExcerpt } from './sources.mjs';

function failure(message, hint) {
  return new VxError('E058', message, { hint });
}

/** @param {object} config @returns {string} Canonical library directory, also used by doctor. */
export function ensureLibrary(config) {
  const root = libraryRoot({ config });
  let parent = root;
  while (!lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
  if (inWorkTree(realpathSync(parent))) {
    throw failure('Library inside a Git work tree.', 'Choose a library outside the repository.');
  }
  mkdirSync(root, { recursive: true, mode: 0o700 });
  return realpathSync(root);
}

function embedded(html) {
  const json = readEmbeddedDoc(html);
  if (json !== null) {
    try {
      const doc = JSON.parse(json);
      if (doc && typeof doc === 'object' && !Array.isArray(doc)) return doc;
    } catch {
      // A parser diagnostic can contain document text.
    }
  }
  throw new VxError('E_DOCUMENT', 'No valid embedded document.', { hint: 'Choose a generated explanation page.' });
}

/** @param {string} file @returns {object} */
export function extract(file) {
  return embedded(readFileSync(file, 'utf8'));
}

function attributes(text) {
  const attrs = new Map();
  const attribute = /\s+([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/gy;
  for (const [, key, double, single, bare] of text.matchAll(attribute)) {
    const name = key.toLowerCase();
    if (!attrs.has(name)) attrs.set(name, double ?? single ?? bare ?? '');
  }
  return attrs;
}

// Read only the generated head shape. A marker inside a comment, title,
// attribute, script or body must never authorize replacement of a file.
function metadata(text) {
  const tag = /\s*(?:<!--[\s\S]*?-->|<!doctype\s+html\s*>|<([a-z][\w-]*)(?=[\s/>])((?:[^"'<>]|"[^"]*"|'[^']*')*)>)/iy;
  const meta = new Map();
  let lang;
  let title;
  while (tag.lastIndex < text.length) {
    const match = text.match(tag);
    if (!match) break;
    const name = match[1]?.toLowerCase();
    if (!name || name === 'head' || name === 'link') continue;
    if (name === 'html') lang = attributes(match[2]).get('lang');
    else if (name === 'meta') {
      const attrs = attributes(match[2]);
      meta.set(attrs.get('name'), attrs.get('content'));
    } else if (name === 'title') {
      const body = text.slice(tag.lastIndex);
      const end = body.match(/<\/title\s*>/i);
      if (!end) break;
      title = body.slice(0, end.index);
      tag.lastIndex += end.index + end[0].length;
    } else break;
  }
  return {
    generated: /^visual-explain(?:[ /]v?[\d.]+)?$/i.test(meta.get('generator')),
    index: meta.get('vx-index') === '1', docId: meta.get('vx-doc-id'), title, lang
  };
}

function temporaryFile(file) {
  const temp = realpathSync(tmpdir());
  const path = realpathSync(file);
  const [folder, child] = relative(temp, path).split(sep);
  // saveHtml uses a private sibling when the predictable directory is unsafe.
  if (child && /^visual-explain(?:-[A-Za-z0-9]{6})?$/.test(folder) && lstatSync(path).isFile()) {
    const dir = lstatSync(join(temp, folder));
    if (dir.isDirectory() && !(dir.mode & 0o022) &&
        (typeof process.getuid !== 'function' || dir.uid === process.getuid())) return path;
  }
  throw failure('Not a temporary explanation.', 'Choose a page in the CLI temporary directory.');
}

function fileDate(name) {
  return name.match(/^(\d{4}-\d{2}-\d{2})-/)?.[1];
}

/** @param {string} file @param {object} config @returns {string} */
export function keep(file, config) {
  const path = temporaryFile(file);
  const html = readFileSync(path, 'utf8');
  const head = metadata(html.slice(0, 65536));
  if (!head.generated) throw failure('Missing generator marker.', 'Choose a visual-explain page.');
  const { meta, rendered } = embedded(html);
  if (head.docId && rendered?.docId && head.docId !== rendered.docId) {
    throw failure('Document identifiers disagree.', 'Choose an unmodified page.');
  }
  const date = typeof rendered?.created === 'string' ? rendered.created.slice(0, 10) :
    fileDate(basename(path)) ?? new Date();
  const options = { project: meta?.project, subject: meta?.subject, date, docId: head.docId ?? rendered?.docId };
  const root = ensureLibrary(config);
  const destination = targetPath({ root, ...options });
  // saveHtml rechecks collisions at publication time. A fallback into temp
  // would just copy the source back into temporary storage.
  return saveHtml({ root, html, ...options, beforePublish(candidate) {
    if (dirname(candidate) !== dirname(destination)) {
      throw failure('Cannot save to the library.', 'Check library permissions.');
    }
  } }).path;
}

function header(file) {
  const fd = openSync(file, 'r');
  try {
    const { size, mtime } = fstatSync(fd);
    const bytes = Buffer.alloc(Math.min(size, 65536));
    const count = readSync(fd, bytes);
    return { ...metadata(bytes.toString('utf8', 0, count)), size, mtime };
  } finally {
    closeSync(fd);
  }
}

function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function projects(root) {
  const groups = [];
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const folder = join(root, dir.name);
    const pages = [];
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (!file.isFile() || !/\.html$/i.test(file.name)) continue;
      const head = header(join(folder, file.name));
      if (!head.generated || head.index) continue;
      const date = fileDate(file.name) ?? head.mtime.toISOString().slice(0, 10);
      const href = './' + encodeURIComponent(dir.name) + '/' + encodeURIComponent(file.name);
      pages.push({ ...head, href, date, title: head.title || head.docId || file.name });
    }
    if (pages.length) groups.push({ name: dir.name, pages: pages.sort(newest) });
  }
  return groups.sort((a, b) => newest(a.pages[0], b.pages[0]));
}

function newest(a, b) {
  return b.date.localeCompare(a.date) || b.mtime - a.mtime || a.href.localeCompare(b.href);
}

const labels = new Map([
  ['ar', { dir: 'rtl', title: 'مكتبة الشروحات', bytes: 'بايت', empty: 'لا توجد شروحات بعد.' }],
  ['en', { dir: 'ltr', title: 'Explanation library', bytes: 'bytes', empty: 'No explanations yet.' }]
]);

function page(groups, lang = 'ar') {
  const words = labels.get(lang);
  const lines = [
    '<!doctype html>', '<html lang="' + lang + '" dir="' + words.dir + '">', '<head>',
    '<meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
    '<meta name="generator" content="visual-explain">', '<meta name="vx-index" content="1">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + words.title + '</title>',
    '<style>body{font:1rem/1.6 system-ui;max-width:52rem;margin:auto;padding:2rem;color-scheme:light dark}' +
      'ul{padding:0;list-style:none}a{display:flex;gap:1em;flex-wrap:wrap;padding:.6em 0}' +
      'small{margin-inline-start:auto}</style>',
    '</head>', '<body>', '<h1>' + words.title + '</h1>'
  ];
  if (!groups.length) lines.push('<p>' + words.empty + '</p>');
  for (const { name, pages } of groups) {
    lines.push('<h2><bdi>' + escape(name) + '</bdi></h2>', '<ul>');
    for (const item of pages) {
      // Preserve character references already escaped by the original renderer.
      const title = escape(item.title).replace(/&amp;(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, '&$1;');
      lines.push('<li><a href="' + item.href + '"><bdi>' + title + '</bdi><small><time>' + item.date +
        '</time> · <bdi>' + escape(item.lang || '—') + '</bdi> · ' + item.size + ' ' + words.bytes + '</small></a></li>');
    }
    lines.push('</ul>');
  }
  return [...lines, '</body>', '</html>', ''].join('\n');
}

function ownedIndex(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return false;
  if (stat.isFile() && header(file).index) return true;
  throw failure('Refusing to replace a foreign index.html.', 'Move it or choose another library.');
}

/** @param {object} config @returns {string} */
export function index(config) {
  const root = ensureLibrary(config);
  const file = join(root, 'index.html');
  ownedIndex(file);
  writeAtomic(file, page(projects(root), config.lang), temp => {
    if (ownedIndex(file)) renameSync(temp, file);
    else linkSync(temp, file);
  });
  return file;
}

/** @param {object[]} lines */
export function excerptHash(lines) {
  return createHash('sha256').update(lines.map(line => line.s).join('\n')).digest('hex');
}

/** @param {string} root @param {object} source @param {object} options */
export async function sourceExcerpt(root, source, { ranges, context, allowIgnored, onHit, verify = true }) {
  const { path, expect } = source;
  try {
    const { lines, startLine, endLine, totalLines, truncated, excerptSha256 } = await readExcerpt(root, path, {
      ranges, context, allowIgnored,
      transform(text) {
        if (verify && expect) {
          const raw = text.split(/\r\n?|\n/);
          if (raw.at(-1) === '') raw.pop();
          const [from, to] = source.lines ?? [1, raw.length];
          const selected = raw.slice(from - 1, to).map((s, i) => ({ n: i + from, s }));
          if (!checkExpect({ lines: selected }, [from, to], expect)) {
            throw new VxError('E053', 'The expected text is missing from the source range.', {
              path, hint: 'Check the file and update the cited range or expect.'
            });
          }
        }
        return redactText(text, { path, preserveLines: true, onHit }).text;
      }
    });
    return { origin: 'disk', lines, startLine, endLine, totalLines, truncated, excerptSha256,
      checked: Boolean(verify && expect) };
  } catch (error) {
    if (error.code === 'E052' && source.optional && !isDenied(path) && !/^[/~]|[\\:\0]/.test(path) &&
        !path.split('/').some(part => part === '..' || part === '~')) {
      // A missing leaf is optional. A symlink, including a broken one, must
      // never turn a confinement error into a successful read.
      let current = root;
      for (const part of path.split('/')) {
        current = join(current, part);
        const entry = lstatSync(current, { throwIfNoEntry: false });
        if (!entry) return { origin: 'missing' };
        if (entry.isSymbolicLink()) break;
      }
    }
    throw error;
  }
}

/** @param {string} file @param {string} root */
export async function evidence(file, root) {
  const raw = load(file, { html: true }).doc;
  const { doc, findings } = inspect(raw, true);
  requireValid(findings);
  const real = validateRoot(root);
  if (inWorkTree(real)) await repoFacts(real);
  const sources = [];
  for (const [id, entry] of Object.entries(doc.rendered.sources)) {
    const source = doc.sources[id];
    const ranges = entry.lines?.map(({ n }) => [n, n]);
    const current = await sourceExcerpt(real, source, { ranges, context: 0, verify: false });
    const drift = entry.origin === 'missing' ? current.origin !== 'missing' :
      current.origin === 'missing' || excerptHash(ranges.length ? current.lines : []) !== entry.excerptSha256;
    sources.push({ id, path: source.path, drift });
  }
  return { data: { sources }, lines: sources.length ? sources.map(s => s.id + (s.drift ? ' drift' : ' unchanged')) :
    ['No disk sources'], exit: sources.some(s => s.drift) ? 1 : 0 };
}
