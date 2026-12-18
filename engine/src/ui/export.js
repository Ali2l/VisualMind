import { h } from '../core/dom.js';
import { copyLink, download, downloadDocument } from '../core/export.js';
import { button } from './topbar.js';

/** @param {object} ui */
export function exportMenu({ ctx, stage, get }) {
  const { doc, t } = ctx;
  const view = doc.views.find(v => v.id === get().viewId);
  const subject = doc.meta.subject ?? 'document';
  const menu = h('section', { class: 'vx-exports' }, h('h2', null, t('top.export')));
  function entry(kind, run) {
    const control = button('export-' + kind, t('export.' + kind), async () => {
      try {
        await run();
        if (kind === 'link') control.replaceChildren(t('code.copied'));
      } catch { control.remove(); }
    });
    menu.append(control);
  }
  const canvas = view.type === 'simulation' && stage.el.querySelector('canvas');
  if (canvas?.toBlob || (canvas && stage.supports('exportImage'))) entry('png', async () => {
    const blob = stage.supports('exportImage') ? await stage.invoke('exportImage') :
      await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (blob) download(blob, subject + '.png');
  });
  const chart = view.type === 'chart' && stage.el.querySelector('svg:not(.vx-icon, .vx-arrow)');
  if (chart && globalThis.XMLSerializer) entry('svg', () => {
    const text = new XMLSerializer().serializeToString(chart);
    download(new Blob([text], { type: 'image/svg+xml' }), subject + '.svg');
  });
  if (navigator.clipboard?.writeText) entry('link', () => copyLink(get()));
  entry('doc', () => downloadDocument(subject));
  return menu;
}
