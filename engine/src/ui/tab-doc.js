import { h } from '../core/dom.js';
import { renderLabel, renderRich, sentence, dataText } from '../core/rich.js';
import { evidenceCounts } from '../shared/evidence.js';
import { basisBadge, statusBadge } from './status.js';
import { renderBlocks } from './blocks.js';
import { landing } from './landing.js';
import { button } from './topbar.js';

function embedded(doc, ctx) {
  const { rendered, sources } = doc;
  const rows = [];
  for (const [id, source] of Object.entries(rendered.sources)) {
    const path = sources?.[id]?.path;
    if (!path) continue;
    const name = dataText(path, ctx);
    if (source.origin === 'missing') {
      rows.push(h('li', null, name, ' · ', ctx.t('origin.missing')));
      continue;
    }
    const bytes = new TextEncoder().encode(source.lines.map(line => line.s).join('\n')).length;
    rows.push(h('li', null, name, ' ', h('bdi', { dir: 'ltr' }, source.startLine, '–', source.endLine),
      ' · ', sentence('doc.bytes', { n: bytes }, ctx), ' · ', ctx.t('origin.' + source.origin)));
  }
  for (const diff of Object.values(rendered.diffs ?? {})) {
    for (const file of diff.files) rows.push(h('li', null, dataText(file.path, ctx)));
  }
  const n = Object.keys(rendered.code ?? {}).length;
  if (n || rows.length) rows.push(h('li', null, sentence('doc.files', { n }, ctx)));
  return rows;
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {Function} panels */
export function tabDoc(el, state, ui, panels) {
  const { doc } = state;
  const { ctx, view, basis } = ui;
  const { meta, rendered } = doc;
  el.append(landing(state, ui), h('section', null, h('h2', null, renderLabel(view.title, ctx)),
    basisBadge(basis, ctx), view.intro && renderRich(view.intro, ctx),
    view.notes && renderBlocks(view.notes, ctx, 'views[' + doc.views.indexOf(view) + '].notes')));
  panels();
  function section(key, rows) {
    if (!rows?.length) return;
    el.append(h('details', null, h('summary', { dataset: { vxAction: key } }, ctx.t('doc.' + key)),
      h('ul', null, ...rows)));
  }
  for (const key of ['objectives', 'caveats']) {
    section(key, meta[key]?.map(text => h('li', null, renderRich(text, ctx))));
  }
  section('evidence', Object.entries(evidenceCounts(doc)).map(([status, count]) =>
    h('li', null, statusBadge(status, ctx), ' ', h('bdi', { dir: 'ltr' }, count))));
  section('glossary', doc.glossary?.map(entry => h('li', null,
    button('term', entry.term, () => ctx.actions.showTerm(entry.id ?? entry.term),
      { class: 'vx-link' }, dataText(entry.term, ctx)), renderRich(entry.def, ctx))));
  section('embedded', embedded(doc, ctx));
  section('facts', [rendered.created, rendered.repo?.commit, rendered.generator].filter(Boolean)
    .map(value => h('li', null, dataText(value, ctx))));
}
