import { createI18n } from '../../engine/src/core/i18n.js';
import { defaultsOf } from '../../engine/src/shared/inputs.js';
import { renderBlocks } from '../../engine/src/ui/blocks.js';
import { renderDiff } from '../../engine/src/ui/diff-view.js';
import { renderInputs } from '../../engine/src/ui/inputs.js';
import { strings } from '../../engine/src/ui/strings.js';

function mount(lang, externalLinks) {
  const doc = JSON.parse(document.querySelector('[data-vx-document]').textContent);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  doc.rendered.externalLinks = externalLinks;
  const actions = [], edits = [];
  const record = name => (...args) => actions.push([name, ...args]);
  const ctx = {
    doc, lang, dir, externalLinks, checks: new Map(),
    ...createI18n({ strings, getLang: () => lang }),
    actions: {
      openView: record('view'), select: record('entity'), openSource: record('src'),
      pickScenario: record('scenario'), seekStep: record('step'), showTerm: record('term')
    },
    mountFigure(el, id) { el.textContent = id; }
  };
  const { inputs } = doc.flows.order;
  const values = defaultsOf(inputs);
  const controls = renderInputs(inputs, () => values, ctx, (id, raw, result) => {
    edits.push({ id, raw, ok: result.ok });
    if (result.ok) values[id] = result.value;
  });
  const { blocks } = doc.views[0];
  document.querySelector('main').replaceChildren(renderBlocks(blocks, ctx, 'views[0].blocks'),
    renderDiff(doc.rendered.diffs.patch, ctx), controls);
  globalThis.fixture = { mount, actions, edits };
}

mount('ar', true);
