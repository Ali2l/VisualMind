import { createSandbox, createSandboxPolicy } from '../../engine/src/core/sandbox.js';
import { replay } from '../../engine/src/core/replay.js';
import { createTreeRenderer } from '../../engine/src/core/tree.js';
import { h } from '../../engine/src/core/dom.js';

function mount() {
  const violations = [];
  document.addEventListener('securitypolicyviolation', event => {
    violations.push({ directive: event.effectiveDirective, source: event.sourceFile });
  });
  const doc = JSON.parse(document.getElementById('vx-doc').textContent);
  const errors = [];
  const selected = [];
  const policy = createSandboxPolicy();
  const files = doc.files.map(({ id, surface }) => ({
    id, surface, code: doc.rendered.code[id],
    checkFrame: frame => Number.isInteger(frame.line) && Array.isArray(frame.s?.items?.values)
  }));
  const sandbox = createSandbox({ files, policy, onError: error => errors.push(error) });
  const stage = h('div', { dataset: { vxStage: '' } }, 'previous');
  const canvas = h('canvas', { style: { width: '320px', height: '180px' } });
  document.getElementById('vx-root').replaceChildren(stage, canvas);
  const env = { width: 320, height: 180, lang: 'en', dark: false };
  let view;
  const renderer = createTreeRenderer(stage, event => {
    view.event(event).catch(() => {});
  });
  let draws = 0;
  const fixture = {
    errors, selected, violations, policy, sandbox,
    async trace() {
      const result = await sandbox.trace('tracer.js', { start: 3 });
      return result.frames.map(frame => frame.s.items.values);
    },
    async model() {
      const session = await sandbox.openModel('model.js', {
        view: env, params: { speed: 20 }, readouts: ['distance'],
        onFrame(frame) {
          if (!replay(canvas, frame.list).ok) throw new Error('Replay failed.');
          draws++;
        }
      });
      fixture.sim = session;
      for (let i = 0; i < 60; i++) await session.step();
      return { draws, distance: session.value.readouts.distance, time: session.value.time };
    },
    async view(id) {
      view = await sandbox.openView(id, {
        env, entities: ['item'], select: key => selected.push(key), onTree: tree => renderer.render(tree)
      });
    }
  };
  globalThis.fixture = fixture;
}

mount();
