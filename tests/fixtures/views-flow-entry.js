import { h, clear } from '../../engine/src/core/dom.js';
import { createI18n } from '../../engine/src/core/i18n.js';
import { createMotion } from '../../engine/src/core/motion.js';
import { renderRich } from '../../engine/src/core/rich.js';
import { normalize } from '../../engine/src/shared/normalize.js';
import { resolve } from '../../engine/src/shared/flow.js';
import { strings } from '../../engine/src/ui/strings.js';
import { basisBadge } from '../../engine/src/ui/status.js';
import { schema as sequence } from '../../engine/src/views/sequence/schema.js';
import { schema as timeline } from '../../engine/src/views/timeline/schema.js';
import { schema as data } from '../../engine/src/views/data/schema.js';
import { view as sequenceView } from '../../engine/src/views/sequence/view.js';
import { view as timelineView } from '../../engine/src/views/timeline/view.js';
import { view as dataView } from '../../engine/src/views/data/view.js';
import { strings as sequenceStrings } from '../../engine/src/views/sequence/strings.js';
import { strings as timelineStrings } from '../../engine/src/views/timeline/strings.js';
import { strings as dataStrings } from '../../engine/src/views/data/strings.js';

function checkDom(el) {
  const findings = [];
  const report = (type, node) => findings.push({
    type, view: el.dataset.vxView, ids: [node.dataset.vxKey ?? node.localName], note: node.textContent.slice(0, 50)
  });
  if (!el.clientWidth || !el.clientHeight || !el.textContent.trim()) report('empty', el);
  if (document.documentElement.scrollWidth > innerWidth || el.scrollWidth > el.clientWidth + 2) report('offstage', el);
  for (const node of el.querySelectorAll('button, bdi, [data-vx-format], [data-vx-box]')) {
    const style = getComputedStyle(node);
    if (node.dir && node.dir !== style.direction) report('direction', node);
    if (node.matches('[data-vx-format]') && style.direction !== 'ltr') report('direction', node);
    if (node.textContent.trim() && parseFloat(style.fontSize) < (/[\u0600-\u06ff]/.test(node.textContent) ? 13 : 11)) {
      report('tiny', node);
    }
    if (node.clientWidth && node.scrollWidth > node.clientWidth + 2 && style.overflowX !== 'auto') report('clipped', node);
    if (node.clientHeight && node.scrollHeight > node.clientHeight + 2 && style.overflowY !== 'auto') report('clipped', node);
  }
  return findings;
}

function start() {
  const schemas = { sequence, timeline, data };
  const views = new Map([sequenceView, timelineView, dataView].map(v => [v.type, v]));
  const doc = normalize(JSON.parse(document.querySelector('[data-vx-document]').textContent), schemas);
  const words = { en: { ...strings.en }, ar: { ...strings.ar } };
  for (const [name, table] of [['sequence', sequenceStrings], ['timeline', timelineStrings], ['data', dataStrings]]) {
    for (const lang of ['ar', 'en']) {
      for (const [key, text] of Object.entries(table[lang])) words[lang][name + '.' + key] = text;
    }
  }
  const main = document.querySelector('main'), panels = document.querySelector('aside');
  let instance;
  function mount(id, lang, theme) {
    instance?.unmount();
    clear(main);
    clear(panels);
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.documentElement.dataset.theme = theme;
    const def = doc.views.find(view => view.id === id);
    const handle = schemas[def.type].cursors(def)[0];
    const flow = doc.flows[handle.flowId];
    const scenarioId = handle.scenario ?? flow?.scenarios[0].id;
    const cursor = {
      key: handle.key, scenarioId, inputs: {}, pos: flow ? -1 : 0,
      resolution: flow ? resolve(flow, scenarioId, {}) : null, fork: null
    };
    const log = [];
    function renderPanels() {
      clear(panels);
      for (const panel of instance.panels?.() ?? []) {
        const el = h('section', { dataset: { vxPanel: panel.id } });
        panels.append(el);
        panel.render(el, host);
      }
    }
    function seek(b) {
      log.push(['seek', b]);
      cursor.pos = b;
      instance.update(new Set(['pos']));
      renderPanels();
    }
    const host = {
      doc, viewDef: def, mode: 'full', lang, dir, layoutCache: new Map(), motion: createMotion(), checkDom,
      ...createI18n({ strings: words, getLang: () => lang }),
      renderRich: text => renderRich(text, host),
      cursor(key) {
        if (key !== cursor.key) throw new Error('Unknown cursor');
        return cursor;
      },
      actions: {
        seek,
        select(sel, origin) {
          host.selection = sel;
          log.push(['select', sel?.type, sel?.id, origin]);
          instance.update(new Set(['selection']));
        }
      }
    };
    host.motion.setInstant(true);
    document.querySelector('header').replaceChildren(basisBadge(def.basis, host));
    instance = views.get(def.type).create(host);
    instance.mount(main);
    renderPanels();
    globalThis.fixture = {
      mount, log, seek: pos => instance.player().seek(pos), check: () => instance.selfCheck(),
      snapshot() {
        return {
          pos: instance.player().pos,
          labels: main.textContent,
          states: Array.from(main.querySelectorAll('[data-vx-key]'), node =>
            [node.dataset.vxKey, node.dataset.vxState, node.dataset.vxActive, node.getAttribute('aria-label')]),
          changes: Array.from(document.querySelectorAll('[data-vx-change]'), node => node.dataset.vxChange),
          panels: panels.textContent
        };
      }
    };
  }
  globalThis.fixture = { mount };
}

start();
