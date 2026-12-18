import { h, icon } from '../../core/dom.js';
import { dataText, plainText, renderLabel, renderLink, renderRich, sentence, visibleText } from '../../core/rich.js';
import { rovingTabindex } from '../../core/a11y.js';
import { GRAMMAR_BY_LANG, LANG_BY_EXT } from '../../shared/langmap.js';
import { diffModel, renderDiffModel } from '../../ui/diff-view.js';
import { renderBlock } from '../../ui/blocks.js';
import { statusBadge } from '../../ui/status.js';
import { button } from '../../ui/topbar.js';
import { createPanes } from '../compare/panes.js';
import { changesModel, diffPages } from './model.js';

const filesPerPage = 60;

function literal(value, ctx) {
  return h('bdi', { dir: 'ltr' }, ...visibleText(value, ctx));
}

function counts(stats) {
  return h('span', { class: 'vd-counts', dir: 'ltr' },
    h('bdi', { dir: 'ltr' }, '+' + stats.added), h('bdi', { dir: 'ltr' }, '−' + stats.removed));
}

function status(file, ctx) {
  const key = file.status;
  return ctx.t((key === 'deleted' || key === 'renamed' ? 'changes.' : 'mark.') + key);
}

function origin(model, view, ctx) {
  const { t } = ctx;
  const { mode, scope, base, head } = model;
  const info = h('header', { class: 'vd-origin' });
  if (!mode) {
    info.append(t(model.missing ? 'changes.missing' : 'changes.author'));
    return info;
  }
  const revision = (id, name) => id ? h('bdi', { dir: 'ltr', title: id }, id.slice(0, 12)) :
    h('bdi', { dir: ctx.dir }, t('changes.' + name));
  info.append(h('strong', { dataset: { vxGit: mode } }, t('changes.git'), ' · ', t('changes.' + mode)),
    h('span', { class: 'vd-range', dir: 'ltr' }, revision(base, mode === 'unstaged' ? 'index' : 'initial'),
      icon('arrow'), revision(head, mode === 'staged' ? 'index' : 'tree')));
  if (mode === 'range' && !head) info.append(t('changes.tracked'));
  const pr = view.git.pr;
  if (pr) {
    const label = h('span', null, t('changes.pr'), pr.number && ' #' + pr.number,
      pr.title && ' · ', pr.title && dataText(pr.title, ctx));
    info.append(pr.url ? renderLink(pr.url, label, ctx, true) : label);
  }
  info.append(sentence('changes.scope', { m: scope.shown, n: scope.changed }, ctx), counts(model.totals));
  return info;
}

function linkButton(link, open, ctx) {
  const title = ctx.t('changes.open') + ' · ' + plainText(link.path, true) + ':' + link.anchor;
  return button('hunk', title, () => open(link), {
    dataset: { vxAction: 'hunk', vxTarget: link.file, vxHunkIndex: link.hunk }
  }, icon('file'), literal(link.path + ':' + link.anchor, ctx));
}

function linkedNotes(notes, open, ctx) {
  const group = h('section', { class: 'vd-notes' }, h('strong', null, ctx.t('changes.notes')));
  for (const note of notes) {
    group.append(h('div', null, renderRich(note.text, ctx),
      ...note.links.map(link => linkButton(link, open, ctx))));
  }
  return group;
}

function filesView(host, model, state, open) {
  const { doc, ctx, t, actions, viewDef: view } = host;
  const { files } = model;
  const root = h('section', { class: 'vd-files', dataset: { vxFiles: '' } });
  const list = h('nav', { class: 'vd-list', 'aria-label': t('changes.files') });
  const detail = h('article', { class: 'vd-detail' });
  const items = new Map();
  let stop, current;
  const selected = () => host.selection?.type === 'file' ? host.selection.id : null;

  function choose(id) {
    state.page = 0;
    state.anchor = null;
    actions.select({ type: 'file', id });
  }

  function renderList(offset) {
    stop?.();
    items.clear();
    list.replaceChildren();
    const entity = host.selection?.type === 'entity' ? host.selection.id : null;
    if (entity) {
      list.append(button('clear-files', t('changes.clear'), () => actions.select(null), {}, icon('close'),
        renderLabel(doc.entities?.[entity]?.name ?? entity, ctx), t('changes.clear')));
    }
    const shown = entity ? files.filter(f => f.nodes.has(entity)) : files;
    current = shown.find(f => f.id === selected()) ?? shown[0];
    const index = shown.indexOf(current);
    const start = offset ?? Math.max(0, index - index % filesPerPage);
    const end = start + filesPerPage;
    function jump(n) {
      renderList(n);
      items.get(shown[n].id)?.focus();
    }
    if (start) list.append(button('previous-files', t('changes.prevFiles'), () => jump(start - filesPerPage)));
    for (const file of shown.slice(start, end)) {
      const mark = file.status === 'deleted' ? 'removed' : file.status === 'renamed' ? 'transformed' : file.status;
      const label = status(file, ctx);
      const flags = ['withheld', 'untracked', 'binary', 'truncated'].filter(key => file[key]);
      if (file.skipped && !file.withheld) flags.push('skipped');
      const control = button('file', label + ' · ' + plainText(file.path, true), () => choose(file.id), {
        class: 'vx-button vd-file', 'aria-pressed': current === file,
        dataset: { vxAction: 'file', vxFile: file.id, vxFileStatus: file.status }
      }, h('span', { class: 'vd-path', dir: 'ltr' }, file.oldPath && literal(file.oldPath, ctx),
        file.oldPath && icon('arrow'), literal(file.path, ctx)),
      h('span', { class: 'vd-status' }, icon(mark), label), counts(file.stats),
      ...flags.map(key => h('span', { class: 'vx-chip', dataset: { vxFlag: key } }, t('changes.' + key))));
      list.append(control);
      items.set(file.id, control);
    }
    if (end < shown.length) list.append(button('more-files', t('changes.nextFiles'), () => jump(end)));
    if (items.size) stop = rovingTabindex([...items.values()], index - start);
  }

  function drawDiff() {
    detail.replaceChildren();
    if (!current) {
      detail.append(h('p', null, t('changes.empty')));
      return;
    }
    const patch = diffModel(current, state.layout);
    const pages = diffPages(patch.rows);
    const anchor = state.anchor?.file === current.id ? state.anchor : null;
    if (anchor) {
      const n = Number(anchor.anchor.slice(1));
      const old = anchor.anchor.startsWith('-');
      const page = pages.findIndex(p => p.first <= anchor.hunk && p.last >= anchor.hunk &&
        p.rows.some(r => old ? (r.left ?? r).old === n : (r.right ?? r).new === n));
      if (page >= 0) state.page = page;
    }
    const index = Math.min(state.page, Math.max(0, pages.length - 1));
    const page = pages[index];
    const toolbar = h('div', { class: 'vx-choices' });
    function switchDiff(layout, number, action) {
      if (layout === state.layout) state.anchor = null;
      state.layout = layout;
      state.page = number;
      drawDiff();
      const next = detail.querySelector('[data-vx-action="' + action + '"]:enabled');
      (next ?? detail.querySelector('button'))?.focus({ preventScroll: true });
    }
    if (page) {
      for (const key of ['unified', 'side-by-side']) {
        const action = 'diff-' + key;
        toolbar.append(button(action, t(key === 'unified' ? 'changes.unified' : 'changes.side'),
          () => { if (key !== state.layout) switchDiff(key, 0, action); }, { 'aria-pressed': state.layout === key }));
      }
      if (pages.length > 1) toolbar.append(
        button('diff-prev', t('changes.previous'), () => switchDiff(state.layout, index - 1, 'diff-prev'),
          { disabled: !index }, icon('prev')),
        sentence('changes.page', { i: index + 1, n: pages.length }, ctx),
        button('diff-next', t('changes.next'), () => switchDiff(state.layout, index + 1, 'diff-next'),
          { disabled: index === pages.length - 1 }, icon('next')));
    }
    for (const id of current.nodes) {
      const name = doc.entities[id].name;
      toolbar.append(button('file-node', ctx.tx(name).s, () => actions.select({ type: 'entity', id }),
        { dataset: { vxAction: 'file-node', vxNode: id }, 'aria-pressed': selected() === current.id },
        renderLabel(name, ctx)));
    }
    const rendered = renderDiffModel({ ...patch, rows: page?.rows ?? [] }, ctx);
    const lang = patch.lang ?? LANG_BY_EXT.get(patch.path.match(/\.[^./]+$/)?.[0].toLowerCase());
    if (page && lang !== 'clike' && GRAMMAR_BY_LANG.get(lang) === 'clike') toolbar.append(t('origin.approx'));
    let hunk = page?.first;
    for (const header of rendered.querySelectorAll('.vx-hunk')) {
      header.dataset.vxHunk = String(hunk);
      header.tabIndex = -1;
      header.dataset.vxActive = String(hunk++ === anchor?.hunk);
    }
    const scroll = rendered.querySelector('.vx-scroll');
    if (scroll) scroll.tabIndex = 0;
    detail.append(toolbar, rendered);
    if (!page && !current.withheld && !current.binary) {
      detail.append(h('p', null, t(current.skipped ? 'changes.skipped' : 'changes.none')));
    }
    if (model.notes.length) detail.append(linkedNotes(model.notes, open, ctx));
    detail.scrollTop = 0;
  }

  function update(changed) {
    if (!changed.has('selection')) return;
    if (selected() !== state.anchor?.file) state.anchor = null;
    if (selected() !== current?.id) state.page = 0;
    renderList();
    drawDiff();
  }

  return {
    mount(el) {
      root.append(origin(model, view, ctx), h('div', { class: 'vd-browser' }, list, detail));
      el.append(root);
      renderList();
      drawDiff();
    },
    update,
    reveal(id) {
      const item = items.get(id);
      const hunk = detail.querySelector('[data-vx-hunk][data-vx-active="true"]');
      const target = hunk ?? item;
      target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      target?.focus({ preventScroll: true });
      return target?.getBoundingClientRect();
    },
    focus(ids) {
      for (const [id, el] of items) el.classList.toggle('vx-highlight', ids.includes(id));
    },
    focusOrder: () => [...items.keys()],
    unmount() { stop?.(); root.remove(); }
  };
}

function panels(host, model, open) {
  const { viewDef: view, t, doc } = host;
  const section = (id, order, render) => ({ id, tab: 'doc', title: t('changes.' + id), order, render });
  return [
    section('summary', 10, (el, ctx) => {
      if (view.summary) el.append(renderRich(view.summary, ctx));
      if (view.why) el.append(h('h4', null, t('changes.why')), renderRich(view.why, ctx));
      for (const row of view.behavior ?? []) {
        const block = h('article', { class: 'vx-card' }, h('strong', null, renderLabel(row.topic, ctx)),
          statusBadge(row.status, ctx));
        for (const key of ['before', 'after']) block.append(h('h4', null,
          renderLabel(view.labels?.[key] ?? t('diff.' + key), ctx)), renderRich(row[key], ctx));
        el.append(block);
      }
      for (const note of model.notes) for (const link of note.links) el.append(linkButton(link, open, ctx));
    }),
    section('impact', 20, (el, ctx) => {
      for (const item of view.impacts ?? []) {
        const id = item.entity;
        if (id) {
          const name = doc.entities?.[id]?.name ?? id;
          el.append(button('impact', ctx.tx(name).s, () => host.actions.select({ type: 'entity', id }),
            {}, renderLabel(name, ctx)));
        }
        if (item.risk) el.append(h('span', { class: 'vx-chip' }, t('changes.' + item.risk)));
        el.append(h('div', null, statusBadge(item.status, ctx), renderRich(item.text, ctx)));
      }
      if (view.regressions?.length) el.append(h('h4', null, t('changes.regressions')),
        renderBlock({ t: 'list', items: view.regressions }, ctx));
    }),
    section('verify', 30, (el, ctx) => {
      if (view.verify?.length) el.append(renderBlock({ t: 'steps', items: view.verify }, ctx,
        'views[' + doc.views.indexOf(view) + '].verify'));
    })
  ];
}

function create(host) {
  const { doc, viewDef: view, t, ctx } = host;
  const model = changesModel(view, doc.rendered, doc.entities);
  const index = new Map(model.files.map(f => [f.id, f]));
  const state = { layout: 'unified', page: 0, anchor: null };
  const open = link => {
    state.anchor = link;
    host.actions.select({ type: 'file', id: link.file });
  };
  const panes = view.before && view.after ? ['before', 'after'].map(name => ({
    def: { ...view[name], type: 'graph', id: view.id + '.' + name, layout: view.layout, basis: view.basis },
    title: () => view.labels?.[name] ?? t('diff.' + name), key: view.id + '#' + name
  })) : [];
  const stage = createPanes(host, panes, {
    files: (view.files || view.git) && (() => filesView(host, model, state, open)),
    related: id => index.get(id)?.nodes,
    describe(sel) {
      const file = sel.type === 'file' && index.get(sel.id);
      if (!file) return null;
      const chips = [...file.nodes].map(id => ({ label: doc.entities[id].name, action: { type: 'entity', id } }));
      return { title: plainText(file.path, true), kind: 'file', kindLabel: status(file, ctx),
        sections: chips.length ? [{ title: t('changes.nodes'), chips }] : [] };
    }
  });
  return { ...stage, panels: () => panels(host, model, open) };
}

export const view = { type: 'changes', create };
