import { h } from '../../core/dom.js';
import { renderLabel } from '../../core/rich.js';
import { renderBlocks } from '../../ui/blocks.js';

function create(host) {
  const { doc, viewDef } = host;
  const path = 'views[' + doc.views.indexOf(viewDef) + '].blocks';
  let column;
  function render() {
    column.setAttribute('aria-label', host.t('notes.notes'));
    column.replaceChildren();
    if (host.mode !== 'full') column.append(h('h2', null, renderLabel(viewDef.title, host.ctx)));
    if (viewDef.intro) column.append(host.renderRich(viewDef.intro));
    if (viewDef.blocks.length) column.append(renderBlocks(viewDef.blocks, host.ctx, path));
    else if (!viewDef.intro) column.append(h('p', null, host.t('empty.view')));
  }
  return {
    mount(el) {
      column = h('article', { class: 'vx-notes' });
      el.replaceChildren(column);
      render();
    },
    update(changed) {
      if (changed.has('lang')) render();
    },
    player() { return null; },
    reveal(id) {
      const item = [...column.querySelectorAll('[data-vx-node]')].find(el => el.dataset.vxNode === id);
      item?.scrollIntoView({ block: 'nearest' });
      return item?.getBoundingClientRect() ?? null;
    },
    focus(ids) {
      for (const el of column.querySelectorAll('[data-vx-node]')) {
        el.classList.toggle('vx-highlight', ids.includes(el.dataset.vxNode));
      }
    },
    selfCheck() { return host.checkDom(column); },
    unmount() { column?.remove(); }
  };
}

export const view = { create };
