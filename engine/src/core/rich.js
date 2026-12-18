import { h, icon } from './dom.js';
import { classifyLink, dirOf, parseRich, pickText } from '../shared/text.js';
import { parseRef, refLines } from '../shared/refs.js';
import { renderTemplates } from '../shared/expr.js';
import { stepId } from '../shared/ids.js';
import { MAX_STEPS } from '../shared/caps.js';

/** @typedef {import('../ui/blocks.js').ComponentContext} ComponentContext */

const controls = /[\u202a-\u202e\u2066-\u2069\u200b-\u200f\u2060\u00ad\ufeff\u{e0000}-\u{e007f}]/gu;
const rejected = /[\u202a-\u202e\u2066-\u2069]/gu;
const codePoint = c => '‹U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '›';

/** For native controls and accessible names that cannot contain child elements.
 * @param {string} s @param {boolean} [data] @returns {string}
 */
export function plainText(s, data = false) {
  return s.replace(data ? controls : rejected, codePoint);
}

function marker(c, ctx) {
  const n = c.codePointAt(0);
  const name = n === 0xe0001 ? 'language' : n === 0xe007f ? 'cancel' : n >= 0xe0000 ? 'tag' : n.toString(16);
  const tag = n >= 0xe0020 && n <= 0xe007e ? ' ' + String.fromCharCode(n - 0xe0000) : '';
  return h('bdi', { class: 'vx-invisible', dir: 'ltr', title: ctx.t('unicode.' + name) + tag }, codePoint(c));
}

// Split on controls before isolating runs, so a marker can never affect text direction.
function pieces(s, ctx, pattern, emit) {
  const result = [];
  let start = 0;
  for (const match of s.matchAll(pattern)) {
    if (match.index > start) emit(s.slice(start, match.index), result);
    result.push(marker(match[0], ctx));
    start = match.index + match[0].length;
  }
  if (start < s.length) emit(s.slice(start), result);
  return result;
}

/** A literal code, log or diff string, including visible Unicode markers.
 * @param {string} s @param {ComponentContext} ctx @returns {Array<string|Element>}
 */
export function visibleText(s, ctx) {
  return pieces(s, ctx, controls, (text, out) => out.push(text));
}

const opening = '([{';
const closing = ')]}';
const prefix = './\\-+$@#*~_<^([{';
const suffix = '%+*/\\_>$=&|^~@#×°()[]{}';

// viewer.md §5.5.2. Work in code points so supplementary letters are anchors too.
function technicalRuns(s, out) {
  const chars = Array.from(s);
  const stack = [];
  const pairs = new Map();
  const cuts = new Set();
  for (const [i, c] of chars.entries()) {
    if (dirOf(c) === 'rtl') stack.length = 0;
    else if (opening.includes(c)) stack.push(i);
    else if (closing.includes(c)) {
      // An unmatched closing bracket cuts the stretch. No subsequent
      // extension may reach back across that boundary.
      if (chars[stack.at(-1)] !== opening[closing.indexOf(c)]) stack.length = 0;
      else {
        const partner = stack.pop();
        pairs.set(i, partner);
        pairs.set(partner, i);
      }
    }
  }
  for (const [i, c] of chars.entries()) {
    if (dirOf(c) === 'rtl' || ((opening + closing).includes(c) && !pairs.has(i))) cuts.add(i);
  }
  cuts.add(chars.length);
  let start = 0, emitted = 0;
  for (const end of cuts) {
    let a = start, b = end;
    start = end + 1;
    while (a < b && !/[\p{L}\p{N}]/u.test(chars[a])) a++;
    if (a === b) continue;
    while (!/[\p{L}\p{N}]/u.test(chars[b - 1])) b--;
    for (let i = a - 1; i >= 0 && !cuts.has(i) && prefix.includes(chars[i]); i--) {
      if (!i || /[\s"'(\[{\p{Pi}\p{Pf}]/u.test(chars[i - 1])) a = i;
    }
    while (b < end && suffix.includes(chars[b])) b++;
    for (let i = a; i < b; i++) {
      const partner = pairs.get(i);
      if (partner < a) a = partner;
      if (partner >= b) b = partner + 1;
    }
    if (emitted < a) out.push(chars.slice(emitted, a).join(''));
    out.push(h('bdi', { dir: 'ltr' }, chars.slice(a, b).join('')));
    emitted = b;
  }
  if (emitted < chars.length) out.push(chars.slice(emitted).join(''));
}

function mixed(s, out) {
  let start = 0;
  const letters = s.matchAll(/\p{L}/gu);
  let prev, next = letters.next().value;
  for (const arrow of s.matchAll(/→|->|=>/g)) {
    while (next && next.index < arrow.index) {
      prev = next;
      next = letters.next().value;
    }
    if (prev && next && dirOf(prev[0]) === 'ltr' && dirOf(next[0]) === 'ltr') continue;
    technicalRuns(s.slice(start, arrow.index), out);
    out.push(icon('arrow'));
    start = arrow.index + arrow[0].length;
  }
  technicalRuns(s.slice(start), out);
}

function textParts(s, dir, ctx, pattern = rejected) {
  return pieces(s, ctx, pattern, dir === 'rtl' ? mixed : (text, out) => out.push(text));
}

/** One literal JSON value, key, cell or chip. No markdown.
 * @param {string} s @param {ComponentContext} ctx @returns {HTMLElement}
 */
export function dataText(s, ctx) {
  const dir = dirOf(s);
  if (dir === 'ltr' && s.search(controls) < 0) return h('bdi', { dir }, s);
  const el = h('bdi', { dir });
  for (const piece of textParts(s, dir, ctx, controls)) el.append(piece);
  return el;
}

/** Chrome sentence with isolated placeholders.
 * @param {string} key @param {object} params @param {ComponentContext} ctx @returns {HTMLElement}
 */
export function sentence(key, params, ctx) {
  const parts = ctx.t(key).split(/(\{\w+\})/).map(part => {
    const name = part.slice(1, -1);
    if (!part.startsWith('{') || !Object.hasOwn(params, name)) return part;
    return dataText(String(params[name]), ctx);
  });
  return h('span', { dir: ctx.dir }, ...parts);
}

/** @param {unknown} text @param {ComponentContext} ctx @param {object} [scope] @returns {HTMLElement} */
export function renderLabel(text, ctx, scope) {
  function label({ s, dir, lang }, hidden) {
    const el = h('bdi', { dir, lang });
    if (hidden) el.setAttribute('aria-hidden', 'true');
    const { source, parts } = templates(s, scope, ctx);
    source.split(/`([^`]+)`/).forEach((part, i) => {
      if (i % 2) el.append(h('bdi', { dir: 'ltr' }, ...parts(part, str => [plainText(str)])));
      else el.append(...parts(part, str => textParts(str, dir, ctx)));
    });
    return el;
  }
  const current = label(ctx.tx(text), false);
  if (!text?.ar || !text?.en) return current;
  return h('span', { class: 'vx-bilingual' }, current,
    label(pickText(text, ctx.lang === 'ar' ? 'en' : 'ar'), true));
}

function own(table, id) {
  return table && Object.hasOwn(table, id) ? table[id] : undefined;
}

// Only identities are needed to check a step link, including inherited and sliced steps.
function scenarioSteps(scenarios, id, memo = new Map()) {
  if (memo.has(id)) return memo.get(id);
  memo.set(id, []);
  const scenario = scenarios.find(s => s.id === id);
  if (!scenario) return [];
  const ids = [];
  function copy(source, from, upto) {
    const steps = scenarioSteps(scenarios, source, memo);
    const first = from ? steps.indexOf(from) : 0;
    const end = upto ? steps.indexOf(upto) + 1 : steps.length;
    if (first >= 0) ids.push(...steps.slice(first, end));
  }
  if (scenario.extends) copy(scenario.extends, null, scenario.upto);
  let n = 0;
  for (const step of scenario.steps) {
    if (step.use) copy(step.use, step.from, step.upto);
    else {
      n++;
      ids.push(step.id ?? stepId(id, n));
    }
    if (ids.length > MAX_STEPS) return [];
  }
  memo.set(id, ids);
  return ids;
}

function internal(link, { doc, actions }) {
  const { kind, id, flow, scenario, step, ref } = link;
  switch (kind) {
    case 'entity':
      if (own(doc.entities, id)) return () => actions.select({ type: 'entity', id });
      break;
    case 'view':
      if (doc.views?.some(v => v.id === id)) return () => actions.openView(id);
      break;
    case 'term':
      if (doc.glossary?.some(g => (g.id ?? g.term) === id)) return () => actions.showTerm(id);
      break;
    case 'src': {
      const { src, lines } = parseRef(ref);
      const source = own(doc.sources, src);
      if (!source) break;
      if (lines) {
        const range = source.path && !source.lines
          ? [1, own(doc.rendered?.sources, src)?.totalLines ?? Infinity] : refLines(src, source);
        if (!range || lines[0] < range[0] || lines[1] > range[1]) break;
      }
      return () => actions.openSource(ref);
    }
    case 'scenario':
    case 'step': {
      const scenarios = own(doc.flows, flow)?.scenarios;
      if (!scenarios?.some(s => s.id === scenario)) break;
      if (!step) return () => actions.pickScenario(flow, scenario);
      if (scenarioSteps(scenarios, scenario).includes(step)) return () => actions.seekStep(flow, scenario, step);
    }
  }
  return null;
}

/** @param {string} href @param {Node|string} content @param {ComponentContext} ctx
 * @param {boolean} [externalOnly] @returns {Node|string}
 */
export function renderLink(href, content, ctx, externalOnly = false) {
  const link = classifyLink(href);
  if (link.kind === 'external' && ctx.externalLinks === true && ctx.doc.rendered?.externalLinks !== false) {
    return h('a', { href: link, class: 'vx-link', dataset: { vxAction: 'external' } },
      content, ' ', icon('external-link'), ' ', h('bdi', { dir: 'ltr' }, new URL(href).host));
  }
  const action = !externalOnly && internal(link, ctx);
  return action ? h('button', {
    class: 'vx-link', type: 'button', onclick: action, dataset: { vxAction: link.kind }
  }, content) : content;
}

// Optional scope is only supplied by callers rendering a template-enabled field.
// Protect expression syntax from markup, then insert results into parsed text nodes.
function templates(s, scope, ctx) {
  if (!scope || !s.includes('{{')) return { source: s, parts: (text, emit) => emit(text) };
  let point = 0xe000;
  while (s.includes(String.fromCodePoint(point))) point++;
  const sentinel = String.fromCodePoint(point);
  const slots = [];
  const source = s.replace(/\\\{\{|\{\{(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"'}]|\}(?!\}))*\}\}/g,
    match => {
      slots.push(match);
      return sentinel + (slots.length - 1) + sentinel;
    });
  function parts(text, emit) {
    return text.split(sentinel).flatMap((part, i) => {
      if (!(i % 2)) return emit(part);
      const expression = slots[Number(part)];
      if (expression === '\\{{') return ['{{'];
      const { value, errors } = renderTemplates(expression, scope);
      if (errors.length) return [h('mark', null, ctx.t('template.failed'))];
      const result = typeof value === 'string' ? value : JSON.stringify(value);
      return [h('bdi', { dir: dirOf(result) }, plainText(result))];
    });
  }
  return { source, parts };
}

/** @param {unknown} text @param {ComponentContext} ctx @param {object} [scope]
 * @returns {DocumentFragment}
 */
export function renderRich(text, ctx, scope) {
  const { s, dir, lang } = ctx.tx(text);
  const { source, parts } = templates(s, scope, ctx);
  function inline(tokens, linked = false) {
    const nodes = document.createDocumentFragment();
    for (const token of tokens) {
      if (token.type === 'break') nodes.append(h('br'));
      else if (token.type === 'text') nodes.append(...parts(token.text, str => textParts(str, dir, ctx)));
      else if (token.type === 'code') {
        const code = h('code', { dir: 'ltr' }, ...parts(token.text, str => [plainText(str)]));
        const term = !linked && ctx.doc.glossary?.find(g => g.term === token.text || g.aka?.includes(token.text));
        nodes.append(term ? renderLink('#term:' + (term.id ?? term.term), code, ctx) : code);
      } else if (token.type === 'link') {
        const content = inline(token.children, true);
        nodes.append(linked ? content : renderLink(token.href, content, ctx));
      } else {
        nodes.append(h(token.type === 'bold' ? 'strong' : 'em', null, inline(token.children, linked)));
      }
    }
    return nodes;
  }
  const fragment = document.createDocumentFragment();
  for (const block of parseRich(source)) {
    if (block.type === 'list') {
      fragment.append(h(block.ordered ? 'ol' : 'ul', { dir, lang },
        ...block.items.map(item => h('li', { dir }, inline(item)))));
    } else fragment.append(h('p', { dir, lang }, inline(block.children)));
  }
  return fragment;
}
