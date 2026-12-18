import { h, icon, on } from '../core/dom.js';
import { pickText } from '../shared/text.js';
import { dataText } from '../core/rich.js';
import { button } from './topbar.js';

// Keep offsets into the original spelling for highlights across removed marks.
function folded(text) {
  let value = '';
  const offsets = [];
  for (let i = 0; i < text.length;) {
    const ch = String.fromCodePoint(text.codePointAt(i));
    const part = ch.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه').replace(/[ـ\u064b-\u0652]/g, '');
    for (let j = 0; j < part.length; j++) offsets.push(i);
    value += part;
    i += ch.length;
  }
  offsets.push(text.length);
  return { value, offsets };
}

/** @param {object} doc @param {string} query @param {string} [lang] */
export function searchResults(doc, query, lang = doc.meta.lang) {
  const needle = folded(query.trim()).value;
  const results = [];
  function add(type, id, title, aliases = []) {
    const names = [lang, lang === 'en' ? 'ar' : 'en'].map(l => pickText(title, l).s.replace(/`([^`]+)`/g, '$1'));
    for (const name of new Set([...names, ...aliases])) {
      const { value, offsets } = folded(name);
      const at = value.indexOf(needle);
      if (at < 0) continue;
      results.push({ type, id, name: names[0], match: name, start: offsets[at], end: offsets[at + needle.length] });
      break;
    }
  }
  for (const [id, entity] of Object.entries(doc.entities ?? {})) add('entity', id, entity.name);
  for (const view of doc.views) if (!view.hidden) add('view', view.id, view.title);
  for (const entry of doc.glossary ?? []) add('term', entry.id ?? entry.term, entry.term, entry.aka);
  return results;
}

/** @param {object} ui */
export function search({ ctx, actions, close }) {
  const field = h('input', { type: 'search', dir: 'auto', 'aria-label': ctx.t('top.search'),
    dataset: { vxAction: 'query' } });
  field.placeholder = ctx.t('search.placeholder');
  const list = h('div', { class: 'vx-results' });
  function activate({ type, id }) {
    if (type === 'term') return ctx.actions.showTerm(id);
    close();
    if (type === 'entity') actions.showEntity({ id, origin: 'reader' });
    else actions.go(id);
  }
  function draw() {
    const results = searchResults(ctx.doc, field.value, ctx.lang);
    list.replaceChildren();
    if (!results.length) list.append(h('p', { role: 'status' }, ctx.t('empty.search')));
    for (const result of results) {
      const { type, name, match, start, end } = result;
      const label = h('bdi', { dir: ctx.tx(match).dir }, match.slice(0, start),
        end > start && h('mark', null, match.slice(start, end)), match.slice(end));
      list.append(button('result', name, () => activate(result),
        { dataset: { vxAction: 'result', vxType: type } }, icon(type),
        name !== match && dataText(name, ctx), label));
    }
  }
  on(field, 'input', draw);
  const section = h('section', { class: 'vx-search' }, h('h2', null, ctx.t('top.search')), field, list);
  on(section, 'keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const { code, target } = event;
    if (target === field && (code === 'Enter' || code === 'NumpadEnter')) {
      event.preventDefault();
      list.querySelector('button')?.click();
    } else if (code === 'ArrowDown' || code === 'ArrowUp') {
      event.preventDefault();
      const items = [field, ...list.querySelectorAll('button')];
      items[(items.indexOf(target) + (code === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  draw();
  return section;
}
