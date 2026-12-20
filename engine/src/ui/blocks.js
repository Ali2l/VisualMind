import { h, icon, mml } from '../core/dom.js';
import { plainText, renderLabel, renderLink, renderRich, visibleText } from '../core/rich.js';
import { DEFAULT_FIGURE_HEIGHT } from '../shared/caps.js';
import { parseRef } from '../shared/refs.js';
import { itemBadge, localBasisBadge } from './status.js';
import { renderCode } from './code-view.js';
import { renderJson } from './json-view.js';

/**
 * @typedef {object} ComponentContext
 * @property {object} doc Resolved document
 * @property {string|null} [basis] Basis used for inherited item statuses
 * @property {string|null} [evidence] Label displayed by the enclosing page or pane
 * @property {'ar'|'en'} lang
 * @property {'rtl'|'ltr'} dir
 * @property {(key:string,params?:object)=>string} t
 * @property {(text:unknown)=>{s:string,lang:string,dir:string}} tx
 * @property {(number:number,opts?:Intl.NumberFormatOptions)=>string} fmt
 * @property {{openView:(id:string)=>void,select:(sel:{type:string,id:string})=>void,
 *   openSource:(ref:unknown)=>void,pickScenario:(flow:string,scenario:string)=>void,
 *   seekStep:(flow:string,scenario:string,step:string)=>void,showTerm:(id:string)=>void}} actions
 * @property {boolean} externalLinks
 * @property {(el:HTMLElement,viewId:string,ctx:ComponentContext)=>void} mountFigure
 * @property {{get:(id:string)=>number[]|undefined,set:(id:string,value:number[])=>void}} checks
 */

function heading(title, ctx) {
  return title ? h('h3', null, renderLabel(title, ctx)) : null;
}

function list(items, ctx, ordered = false) {
  return h(ordered ? 'ol' : 'ul', null, ...items.map(item =>
    h('li', { dir: ctx.tx(item).dir }, renderRich(item, ctx))));
}

function disclosure(ref, content, ctx) {
  const region = h('div', { hidden: true, dir: ctx.dir });
  const button = h('button', {
    type: 'button', 'aria-expanded': false, dataset: { vxAction: 'excerpt' },
    onclick() {
      if (!region.hasChildNodes()) region.append(renderCode({ ref }, ctx));
      region.hidden = !region.hidden;
      button.setAttribute('aria-expanded', String(!region.hidden));
    }
  }, content);
  return h('div', null, button, region);
}

function references(refs, ctx, expand) {
  const el = h('div', { class: 'vx-refs' });
  for (const ref of Array.isArray(refs) ? refs : refs ? [refs] : []) {
    const parsed = parseRef(ref);
    if (!parsed) continue;
    const { src, lines } = parsed;
    const source = Object.hasOwn(ctx.doc.sources ?? {}, src) && ctx.doc.sources[src];
    const name = source?.path ?? source?.symbol ?? source?.cite?.title ?? src;
    const range = lines ? ':' + lines[0] + (lines[1] === lines[0] ? '' : '-' + lines[1]) : '';
    const label = h('bdi', { dir: 'ltr' }, ...visibleText(name + range.replace('-', '–'), ctx));
    el.append(expand ? disclosure(ref, label, ctx) : renderLink('#src:' + src + range, label, ctx));
  }
  return el;
}

function callout(block, ctx) {
  const { tone, title, text, limits, refs } = block;
  return h('aside', { class: 'vx-callout', dataset: { vxTone: tone } },
    h('header', { class: 'vx-toolbar' }, icon(tone), ctx.t('tone.' + tone), heading(title, ctx)),
    renderRich(text, ctx),
    limits && h('strong', null, ctx.t('analogy.limits')), limits && renderRich(limits, ctx),
    refs && references(refs, ctx, false));
}

function table(block, ctx) {
  const head = h('tr', null, ...block.head.map(cell => h('th', null, renderLabel(cell, ctx))));
  const body = h('tbody');
  for (const row of block.rows) {
    body.append(h('tr', null, ...row.map(cell => {
      const { dir } = ctx.tx(cell);
      return h('td', null, h('bdi', { dir }, renderRich(cell, ctx)));
    })));
  }
  return h('div', { class: 'vx-scroll' }, h('table', { dir: ctx.dir }, h('thead', null, head), body));
}

function comparison({ before, after, marks, labels, title }, ctx) {
  return h('div', null, heading(title, ctx), h('div', { class: 'vx-comparison' },
    renderJson({ value: before, before: after, marks, title: labels?.[0] ?? ctx.t('diff.before') }, ctx, { original: true }),
    renderJson({ value: after, before, marks, title: labels?.[1] ?? ctx.t('diff.after') }, ctx)));
}

function evidence(block, ctx) {
  const { title, basis } = block;
  const header = h('header', { class: 'vx-toolbar', dir: ctx.dir },
    heading(title, ctx), localBasisBadge(basis, ctx),
    basis === 'illustrative' && h('span', null, ctx.t('log.illustrative')));
  const body = h('div', { class: 'vx-scroll', dir: 'ltr' });
  if (block.t === 'log') {
    const pre = h('pre', { dir: 'ltr' });
    for (const item of block.lines) {
      const { level = 'info', highlight, text } = typeof item === 'string' ? { text: item } : item;
      pre.append(h('div', {
        class: 'vx-code-line', dataset: { vxStatus: level, vxActive: Boolean(highlight) }
      }, icon(level === 'info' ? 'dot' : level), h('bdi', { dir: 'ltr' }, ...visibleText(text, ctx))));
    }
    body.append(pre);
  } else {
    header.prepend(h('code', { dir: 'ltr' }, ...visibleText(block.error, ctx)));
    for (const frame of block.frames) {
      const line = h('span', { class: 'vx-frame', dir: 'ltr', dataset: { vxOurs: Boolean(frame.ours) } },
        frame.ours && icon('dot'), h('code', { dir: 'ltr' }, ...visibleText(frame.fn, ctx)),
        frame.at && h('code', { dir: 'ltr' }, ...visibleText(frame.at, ctx)),
        frame.ours && h('bdi', { dir: ctx.dir }, ctx.t('trace.ours')));
      body.append(frame.ref ? disclosure(frame.ref, line, ctx) : line);
    }
  }
  return h('section', { class: 'vx-code', dir: 'ltr' }, header, body);
}

// The enclosing details card can pass its path directly. For a block rendered on
// its own, locate the very same object, including duplicate-looking checklists.
function pathTo(value, target, path = '') {
  if (value === target) return path;
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const next = Array.isArray(value) ? '[' + key + ']' : /^[A-Za-z_$][\w$]*$/.test(key)
        ? (path ? '.' : '') + key : '[' + JSON.stringify(key) + ']';
      const result = pathTo(value[key], target, path + next);
      if (result !== undefined) return result;
    }
  }
}

function checklist(block, ctx, path) {
  const id = path ?? pathTo(ctx.doc, block);
  const saved = id == null ? [] : ctx.checks.get(id) ?? [];
  const root = h('section', null, heading(block.title, ctx));
  const boxes = [];
  function save() {
    if (id != null) ctx.checks.set(id, boxes.flatMap((box, i) => box.checked ? [i] : []));
  }
  block.items.forEach((item, i) => {
    const box = h('input', {
      type: 'checkbox', checked: saved.includes(i), 'aria-label': plainText(ctx.tx(item).s),
      dataset: { vxAction: 'check', vxStep: i }, onchange: save
    });
    boxes.push(box);
    root.append(h('div', { class: 'vx-check' }, box, h('div', null, renderRich(item, ctx))));
  });
  root.append(h('button', {
    type: 'button', dataset: { vxAction: 'clear-checks' },
    onclick() {
      for (const box of boxes) box.checked = false;
      save();
    }
  }, ctx.t('steps.clear')));
  return root;
}

const hues = new Map();
for (const names of [
  'blue actor ui client', 'purple service process function worker model agent tool auth',
  'orange decision', 'cyan store data cache queue file event', 'gray external network note start end',
  'teal concept state', 'green success', 'red error'
]) {
  const [hue, ...kinds] = names.split(' ');
  for (const kind of kinds) hues.set(kind, hue);
}

function card(item, ctx) {
  const kind = item.kind ?? 'process';
  const custom = ctx.doc.legend?.find(entry => entry.key === kind);
  const glyph = h('span', { dataset: { vxHue: custom?.hue ?? hues.get(kind) } },
    icon(custom ? custom.icon ?? 'process' : kind));
  const title = renderLabel(item.title, ctx);
  // Stretch only the title link, leaving links in the body independently operable.
  return h('article', { class: 'vx-card' },
    h('h3', null, glyph, item.link ? renderLink(item.link, title, ctx) : title),
    item.text && renderRich(item.text, ctx), itemBadge(item.status, ctx));
}

function hypothesis(item, ctx) {
  const state = h('span', { class: 'vx-badge', dataset: { vxStatus: item.state } },
    icon(item.state), ctx.t('hyp.' + item.state));
  return h('article', { class: 'vx-card' }, state, renderRich(item.claim, ctx),
    item.for && h('strong', null, ctx.t('hyp.for')), item.for && list(item.for, ctx),
    item.against && h('strong', null, ctx.t('hyp.against')), item.against && list(item.against, ctx),
    item.refs && references(item.refs, ctx, true));
}

function quiz(block, ctx) {
  const root = h('section', null, renderRich(block.q, ctx));
  const why = h('div', { role: 'status' });
  block.options.forEach((option, i) => {
    const button = h('button', {
      type: 'button', 'aria-label': plainText(ctx.tx(option).s), dataset: { vxAction: 'quiz', vxOption: i },
      onclick() {
        const right = i === block.answer;
        button.dataset.vxStatus = right ? 'ok' : 'error';
        const word = ctx.t(right ? 'quiz.right' : 'quiz.wrong');
        button.replaceChildren(icon(right ? 'check' : 'cross'), word);
        button.setAttribute('aria-label', plainText(ctx.tx(option).s) + ' ' + word);
        why.replaceChildren(h('strong', null, word));
        if (block.why) why.append(renderRich(block.why, ctx));
      }
    }, icon('question'));
    root.append(h('div', { class: 'vx-option' }, button, h('div', null, renderRich(option, ctx))));
  });
  root.append(why);
  return root;
}

function content(block, ctx, path) {
  switch (block.t) {
    case 'p': return renderRich(block.text, ctx);
    case 'h': return heading(block.text, ctx);
    case 'list': return list(block.items, ctx, block.ordered);
    case 'callout': return callout(block, ctx);
    case 'kv': return h('dl', { class: 'vx-kv' }, ...block.rows.flatMap(([key, value]) =>
      [h('dt', null, renderLabel(key, ctx)), h('dd', null, renderRich(value, ctx))]));
    case 'table': return table(block, ctx);
    case 'code': return renderCode(block, ctx);
    case 'json': return renderJson(block, ctx);
    case 'diff': return comparison(block, ctx);
    case 'log':
    case 'trace': return evidence(block, ctx);
    case 'steps': return checklist(block, ctx, path);
    case 'proscons': return h('section', null, heading(block.title, ctx),
      h('div', { class: 'vx-proscons' }, ...['pros', 'cons'].map((key, i) =>
        h('div', null, ...block[key].map(text => h('div', { class: 'vx-check' },
          icon(i ? 'minus' : 'plus'), h('div', null, renderRich(text, ctx))))))));
    case 'cards': return h('div', { class: 'vx-cards' }, ...block.items.map(item => card(item, ctx)));
    case 'hypotheses': return h('div', { class: 'vx-cards' }, ...block.items.map(item => hypothesis(item, ctx)));
    case 'quiz': return quiz(block, ctx);
    case 'formula': {
      const math = block.mml && mml(block.mml);
      return h('div', null, h('div', { dir: 'ltr', class: 'vx-scroll' },
        math ?? h('code', { dir: 'ltr' }, ...visibleText(block.tex, ctx))),
      !math && h('p', null, ctx.t('formula.failed')), block.text && renderRich(block.text, ctx));
    }
    case 'figure': {
      const el = h('div', {
        style: { blockSize: (block.height ?? DEFAULT_FIGURE_HEIGHT) + 'px' },
        dataset: { vxView: block.view }
      });
      ctx.mountFigure(el, block.view, ctx);
      return h('figure', null, el, h('button', {
        type: 'button', dataset: { vxAction: 'open-figure' }, onclick: () => ctx.actions.openView(block.view)
      }, ctx.t('figure.open')));
    }
    default: return renderRich(block, ctx);
  }
}

/** @param {string|object} block @param {ComponentContext} ctx @param {string} [path] @returns {HTMLElement} */
export function renderBlock(block, ctx, path) {
  return h('div', {
    dir: ctx.dir, class: 'vx-block', dataset: { vxBlock: block.t ?? 'p' }
  }, content(block, ctx, path));
}

/** @param {Array<string|object>} blocks @param {ComponentContext} ctx
 * @param {string} [path] Document path of the block list. @returns {DocumentFragment}
 */
export function renderBlocks(blocks, ctx, path) {
  const result = document.createDocumentFragment();
  blocks.forEach((block, i) => result.append(renderBlock(block, ctx, path == null ? undefined : path + '[' + i + ']')));
  return result;
}
