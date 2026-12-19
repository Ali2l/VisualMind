import { h, icon } from '../core/dom.js';
import { dataText, renderLabel, renderLink, sentence, visibleText } from '../core/rich.js';
import { GRAMMAR_BY_LANG, LANG_BY_EXT } from '../shared/langmap.js';
import { MAX_SOURCE_LINE } from '../shared/caps.js';
import { parseRef, refLines } from '../shared/refs.js';

/** @typedef {import('./blocks.js').ComponentContext} ComponentContext */

const pseudo = {
  comment: /(?:\/\/|#).*/,
  string: /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/,
  keyword: /\b(?:if|then|else|elif|end|for|each|in|to|downto|step|while|do|repeat|until|return|function|procedure|algorithm|input|output|let|set|swap|and|or|not|break|continue)\b/i,
  boolean: /\b(?:true|false|null|nil|none)\b/i,
  number: /\b\d+(?:\.\d+)?\b/,
  function: /\b[A-Za-z_]\w*(?=\s*\()/,
  operator: /<-|:=|==|!=|<=|>=|[-+*\/%=<>]/,
  punctuation: /[()[\]{},;:.]/
};

const classes = new Map();
for (const group of [
  'comment prolog doctype cdata shebang hashbang',
  'string char template-string triple-quoted-string raw-string attr-value url regex',
  'number', 'keyword atrule directive important', 'literal boolean null constant symbol',
  'function function-definition function-name macro decorator annotation',
  'type class-name builtin tag namespace type-definition',
  'property attr-name key variable parameter selector', 'punctuation operator'
]) {
  const [name, ...types] = group.split(' ');
  if (name !== 'literal' && name !== 'type') classes.set(name, name);
  for (const type of types) classes.set(type, name);
}

function grammarName(lang, path) {
  const language = lang ?? LANG_BY_EXT.get(path?.match(/\.[^./]+$/)?.[0].toLowerCase());
  return GRAMMAR_BY_LANG.get(language);
}

// Split after tokenization so multiline comments and nested tokens retain their scopes.
function tokenLines(stream, ctx) {
  const lines = [[]];
  for (const token of stream) {
    if (typeof token === 'string') {
      token.split('\n').forEach((s, i) => {
        if (i) lines.push([]);
        lines.at(-1).push(...visibleText(s, ctx));
      });
      continue;
    }
    const aliases = Array.isArray(token.alias) ? token.alias : [token.alias];
    const color = classes.get(token.type) ?? classes.get(aliases.find(name => classes.has(name)));
    const props = { dataset: { vxToken: color ?? token.type } };
    if (color) props.class = 'vx-tok-' + color;
    if (color === 'comment' || color === 'string') props.dir = 'ltr';
    const children = tokenLines(Array.isArray(token.content) ? token.content : [token.content], ctx);
    children.forEach((line, i) => {
      if (i) lines.push([]);
      lines.at(-1).push(h('span', props, ...line));
    });
  }
  return lines;
}

/** Tokenize contiguous lines from an excerpt or a diff hunk.
 * @param {string[]} lines @param {string} lang @param {string} path
 * @param {ComponentContext} ctx @returns {Array<Array<Node|string>>}
 */
export function colorLines(lines, lang, path, ctx) {
  const prism = globalThis.Prism;
  const name = grammarName(lang, path);
  if (prism) prism.manual = true;
  const grammar = name === 'pseudo' ? pseudo : name && prism?.languages?.[name];
  if (grammar && prism?.tokenize && lines.length && lines.every(s => s.length <= MAX_SOURCE_LINE)) {
    try {
      const rows = tokenLines(prism.tokenize(lines.join('\n'), grammar), ctx);
      if (rows.length === lines.length) return rows;
    } catch {
      // A failed tokenizer must never take the underlying excerpt away.
    }
  }
  return lines.map(s => visibleText(s, ctx));
}

function excerpt(block, ctx) {
  const ref = parseRef(block.ref);
  const { sources, rendered } = ctx.doc;
  const source = ref && sources && Object.hasOwn(sources, ref.src) ? sources[ref.src] : block;
  const { path, cite } = source;
  const record = ref && path && Object.hasOwn(rendered.sources, ref.src) ? rendered.sources[ref.src] : null;
  let origin, lines = [];
  if (cite) origin = 'cite';
  else if (path || (ref && source === block)) {
    origin = record?.origin ?? 'missing';
    if (origin === 'disk' || origin === 'snapshot') lines = record.lines;
  } else {
    origin = 'inline';
    lines = source.code.replace(/\r?\n$/, '').split(/\r?\n/).map((s, i) => ({ n: i + 1, s }));
  }
  const range = ref && (ref.lines || source.lines) && refLines(block.ref, source);
  const highlights = new Set(block.highlight);
  return {
    lines, origin, path, cite, lang: source.lang, truncated: record?.truncated,
    highlight: n => highlights.has(n) || Boolean(range && n >= range[0] && n <= range[1])
  };
}

function header(data, ctx) {
  const { path, origin, cite, lang } = data;
  const el = h('header', { class: 'vx-toolbar', dir: ctx.dir });
  if (path) {
    const copy = h('button', {
      type: 'button', dataset: { vxAction: 'copy-path' }, 'aria-live': 'polite',
      async onclick() {
        // Selection also works when the browser leaves a permission prompt pending.
        copy.ownerDocument.getSelection()?.selectAllChildren(label);
        copy.textContent = ctx.t('code.copyManually');
        try {
          await copy.ownerDocument.defaultView.navigator.clipboard.writeText(path);
          copy.textContent = ctx.t('code.copied');
        } catch {
          // Keep the selected path and the manual copy instruction.
        }
      }
    }, ctx.t('code.copy'));
    const label = h('bdi', { dir: 'ltr' }, ...visibleText(path, ctx));
    el.append(label, copy);
  }
  const sha = ctx.doc.rendered?.repo?.commit;
  el.append(origin === 'disk' && sha
    ? sentence('origin.disk.commit', { sha: sha.slice(0, 7) }, ctx)
    : h('span', null, ctx.t('origin.' + origin)));
  if (cite) {
    const title = dataText(cite.title, ctx);
    el.append(cite.url ? renderLink(cite.url, title, ctx, true) : title);
    for (const field of [cite.author, cite.year, cite.section]) {
      if (field != null) el.append(dataText(String(field), ctx));
    }
  } else if (grammarName(lang, path) === 'clike' && lang !== 'clike') {
    el.append(h('span', null, ctx.t('origin.approx')));
  }
  return el;
}

function gap() {
  return h('div', { class: 'vx-gap', dataset: { vxGap: '' } }, icon('more'));
}

/** @param {object} block Inline code or a source reference
 * @param {ComponentContext} ctx @param {{compact?:boolean,reference?:boolean}} [options]
 * @returns {HTMLElement}
 */
export function renderCode(block, ctx, { compact = false, reference = false } = {}) {
  const data = excerpt(block, ctx);
  const { lines, path, highlight } = data;
  const root = h('section', { class: 'vx-code', dir: 'ltr', dataset: { vxCode: data.origin } });
  if (reference) root.append(h('h3', { dir: ctx.dir }, ctx.t('origin.reference')));
  else {
    if (block.title) root.append(h('h3', { dir: ctx.dir }, renderLabel(block.title, ctx)));
    root.append(header(data, ctx));
  }
  if (!lines.length) return root;
  const body = h('div', { class: 'vx-scroll', dir: 'ltr' });
  root.append(body);
  const lang = lines.some(line => line.s.length > MAX_SOURCE_LINE) ? 'text' : data.lang;
  const diff = grammarName(data.lang, path) === 'diff';
  function draw(rows) {
    const pre = h('pre', { dir: 'ltr' });
    let i = 0;
    while (i < rows.length) {
      const first = i++;
      while (i < rows.length && rows[i].n === rows[i - 1].n + 1) i++;
      if (first) pre.append(gap());
      const group = rows.slice(first, i);
      const texts = group.map(({ n, s }) => n === 1 ? s.replace(/^\ufeff/, '') : s);
      const colored = colorLines(texts, lang, path, ctx);
      group.forEach(({ n }, index) => {
        const change = diff && !/^(\+\+\+|---)(\s|$)/.test(texts[index]) ? texts[index][0] : '';
        const mark = change === '+' ? 'added' : change === '-' ? 'removed' : '';
        pre.append(h('div', {
          class: 'vx-code-line', dataset: { vxLine: n, vxActive: highlight(n), vxChange: mark }
        }, h('bdi', { dir: 'ltr', class: 'vx-gutter' }, n, mark && icon(mark)),
        h('bdi', { dir: 'ltr' }, ...colored[index])));
      });
    }
    if (data.truncated) pre.append(gap());
    body.replaceChildren(pre);
  }
  const short = compact ? lines.filter(({ n }) => [-2, -1, 0, 1, 2].some(d => highlight(n + d))) : [];
  if (short.length && short.length < lines.length) {
    const expand = h('button', {
      type: 'button', dataset: { vxAction: 'code-expand' },
      onclick() {
        draw(lines);
        expand.remove();
        body.tabIndex = -1;
        body.focus();
      }
    }, ctx.t('code.expand'));
    root.append(expand);
    draw(short);
  } else draw(lines);
  return root;
}
