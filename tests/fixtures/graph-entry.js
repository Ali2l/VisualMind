import { createI18n } from '../../engine/src/core/i18n.js';
import { createMotion } from '../../engine/src/core/motion.js';
import { renderRich } from '../../engine/src/core/rich.js';
import { normalize } from '../../engine/src/shared/normalize.js';
import { resolve } from '../../engine/src/shared/flow.js';
import { strings } from '../../engine/src/ui/strings.js';
import { schema } from '../../engine/src/views/graph/schema.js';
import { view } from '../../engine/src/views/graph/view.js';

function mount() {
  const raw = JSON.parse(document.querySelector('[data-vx-document]').textContent);
  const doc = normalize(raw, { graph: schema });
  const viewDef = doc.views[0];
  const [binding] = schema.cursors(viewDef);
  const resolution = resolve(doc.flows[binding.flowId], binding.scenario, {});
  const cursor = { key: binding.key, mode: 'fixed', pos: -1, scenarioId: binding.scenario,
    inputs: resolution.inputs, resolution, drafts: {}, fork: null };
  const { lang, dir } = document.documentElement;
  const motion = createMotion();
  motion.setInstant(true);
  const host = {
    doc, viewDef, lang, dir, motion, mode: 'full', selection: null, layoutCache: new Map(), errors: [],
    ...createI18n({ strings, getLang: () => lang }),
    cursor: key => key === binding.key ? cursor : null,
    renderRich: text => renderRich(text, host),
    actions: {
      pause() {},
      select(sel) {
        host.selection = sel;
        instance.update(new Set(['selection']));
      },
      seek(pos) {
        cursor.pos = pos;
        instance.update(new Set(['pos']));
      }
    },
    checkDom(el) {
      const findings = [...host.errors];
      if (!el.clientWidth || !el.clientHeight || !el.querySelector('[data-vx-node], [data-vx-group]')) {
        findings.push({ type: 'empty', view: viewDef.id, ids: [], note: 'No visible graph' });
      }
      for (const control of el.querySelectorAll('[data-vx-node], [data-vx-group]')) {
        if (control.scrollHeight > control.clientHeight + 1 || control.scrollWidth > control.clientWidth + 1) {
          findings.push({ type: 'clipped', view: viewDef.id, ids: [control.dataset.vxNode ?? control.dataset.vxGroup],
            note: 'Content overflowed the control' });
        }
      }
      return findings;
    }
  };
  const instance = view.create(host);
  instance.mount(document.querySelector('main'));
  globalThis.fixture = {
    fit: instance.fit, check: instance.selfCheck,
    selected: () => host.selection, instant: motion.setInstant,
    count: instance.player().count,
    seek: pos => instance.player().seek(pos)
  };
}

document.fonts.ready.then(mount);
