import { MAX_LINK, MAX_QUERY_FRAGMENT, MAX_SCENARIO_ID, MAX_VIEW_ID } from './caps.js';
import { isId } from './ids.js';
import { parseRef } from './refs.js';

function own(value, key) {
  return value != null && Object.hasOwn(value, key) ? value[key] : undefined;
}

/** @param {string} str @returns {'rtl'|'ltr'} */
export function dirOf(str) {
  return typeof str === 'string' && /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/.test(str)
    ? 'rtl' : 'ltr';
}

/** @param {string|{ar?:string,en?:string}} text @param {'ar'|'en'} lang
 * @returns {{s:string,lang:string,dir:string,fallback:boolean}}
 */
export function pickText(text, lang) {
  if (lang !== 'en') lang = 'ar';
  if (typeof text === 'string') return { s: text, lang, dir: dirOf(text), fallback: false };
  let s = own(text, lang);
  const fallback = typeof s !== 'string' || !s;
  if (fallback) {
    lang = lang === 'ar' ? 'en' : 'ar';
    s = own(text, lang);
  }
  return { s: typeof s === 'string' ? s : '', lang, dir: lang === 'ar' ? 'rtl' : 'ltr', fallback };
}

/** @param {object} doc @returns {string[]} */
export function langsOf(doc) {
  const meta = own(doc, 'meta');
  const explicit = own(meta, 'langs');
  if (Array.isArray(explicit)) return explicit.filter(lang => lang === 'ar' || lang === 'en');
  const first = own(meta, 'lang') === 'en' ? 'en' : 'ar';
  const other = first === 'ar' ? 'en' : 'ar';
  const pending = [doc];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object') continue;
    const keys = Object.keys(item);
    if (typeof own(item, other) === 'string' && keys.every(k => k === 'ar' || k === 'en')) {
      return [first, other];
    }
    for (const key of keys) pending.push(item[key]);
  }
  return [first];
}

function internal(kind, target) {
  if (kind === 'src') return parseRef(target) && { kind, ref: target };
  if (kind === 'scenario' || kind === 'step') {
    const parts = target.split('/');
    if (parts.length !== (kind === 'step' ? 3 : 2) || !parts.every(isId)) return null;
    const [flow, scenario, step] = parts;
    if (scenario.length > MAX_SCENARIO_ID || step === 'first' || step === 'none') return null;
    return step ? { kind, flow, scenario, step } : { kind, flow, scenario };
  }
  if (!isId(target) || (kind === 'view' && target.length > MAX_VIEW_ID)) return null;
  return { kind, id: target };
}

/** Syntax only. The caller resolves internal targets against its own ids.
 * @param {string} href @returns {{kind:string,id?:string,ref?:string,flow?:string,scenario?:string,step?:string,href?:string}}
 */
export function classifyLink(href) {
  const invalid = { kind: 'invalid' };
  if (typeof href !== 'string') return invalid;
  const match = /^#(view|entity|src|scenario|step|term):([A-Za-z0-9_./:-]+)$/.exec(href);
  if (match) return internal(match[1], match[2]) ?? invalid;
  if (href.length > MAX_LINK || !/^https:\/\//i.test(href) || /[\s\\\x00-\x1f]/.test(href)) return invalid;
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/\.+$/, '');
    if (url.protocol !== 'https:' || url.username || url.password ||
        !host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) ||
        /\.(?:local|internal|lan|corp|ts\.net)$/.test(host) ||
        url.search.length + url.hash.length > MAX_QUERY_FRAGMENT) return invalid;
    return { kind: 'external', href };
  } catch {
    return invalid;
  }
}

// Only inline children can appear inside emphasis and link labels. A code
// span consumes its entire contents before looking for more delimiters.
function inline(line) {
  const tokens = [];
  const markup = /`([^`]+)`|\*\*((?:`[^`]*`|[^`*]|\*(?!\*))+)\*\*|\*((?:`[^`]*`|[^`*])+)\*|\[([^\]]+)\]\(([^)]+)\)/g;
  let start = 0;
  for (const match of line.matchAll(markup)) {
    if (match.index > start) tokens.push({ type: 'text', text: line.slice(start, match.index) });
    const [, code, bold, italic, label, href] = match;
    if (code) tokens.push({ type: 'code', text: code });
    else if (href) tokens.push({ type: 'link', href, children: inline(label) });
    else tokens.push({ type: bold ? 'bold' : 'italic', children: inline(bold ?? italic) });
    start = match.index + match[0].length;
  }
  if (start < line.length) tokens.push({ type: 'text', text: line.slice(start) });
  return tokens;
}

/** @param {string} str
 * @returns {Array<{type:string,children?:object[],ordered?:boolean,items?:object[][]}>}
 */
export function parseRich(str) {
  const blocks = [];
  if (typeof str !== 'string') return blocks;
  let block;
  for (const line of str.split(/\r?\n/)) {
    const list = /^(-|\d+\.) (.*)$/.exec(line);
    if (!line) {
      block = null;
    } else if (list) {
      const ordered = list[1] !== '-';
      if (block?.type !== 'list' || block.ordered !== ordered) {
        block = { type: 'list', ordered, items: [] };
        blocks.push(block);
      }
      block.items.push(inline(list[2]));
    } else {
      if (block?.type !== 'paragraph') {
        block = { type: 'paragraph', children: [] };
        blocks.push(block);
      } else block.children.push({ type: 'break' });
      for (const token of inline(line)) block.children.push(token);
    }
  }
  return blocks;
}
