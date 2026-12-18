import { h } from '../../core/dom.js';
import { createTreeRenderer } from '../../core/tree.js';
import { componentContext, inputToggle, environment, observeStage, errorCard } from './stage.js';

function create(host) {
  const { viewDef: def, sandbox } = host;
  const ctx = componentContext(host);
  const cursor = host.cursor(def.id);
  let root, stage, tree, session, stop, sent;
  let disposed = false, failed = false;

  function env() {
    return { ...environment(stage, ctx), inputs: cursor.inputs, data: def.data };
  }

  function fail(error) {
    if (disposed || failed) return;
    failed = true;
    tree.destroy();
    stage.replaceChildren(errorCard(host, error));
    if (session) sandbox.close(session);
    session = null;
  }

  function refresh() {
    if (disposed || !session || failed) return;
    const next = env();
    if (Object.keys(next).every(k => next[k] === sent[k])) return;
    sent = next;
    session.render(next).catch(fail);
  }

  async function open() {
    try {
      sent = env();
      const handle = await sandbox.openView(def.code.file, {
        env: sent, entities: Object.keys(host.doc.entities ?? {}),
        select(id) {
          if (!disposed && !failed) host.actions.select({ type: 'entity', id }, 'reader');
        },
        onTree(value) {
          if (disposed || failed) return;
          const result = tree.render(value);
          if (!result.ok) fail(result.error);
        }
      });
      if (disposed || failed) return sandbox.close(handle);
      session = handle;
      refresh();
    } catch (error) {
      fail(error);
    }
  }

  function mount(el) {
    stage = h('div', {
      class: 'vx-custom-tree', dataset: { vxTree: '' }, role: 'group', 'aria-label': host.tx(def.title).s,
      style: def.height ? { blockSize: def.height + 'px', flex: 'none' } : {}
    }, host.t('custom.loading'));
    root = h('section', { class: 'vx-scroll-stage vx-code-stage vx-custom' },
      inputToggle(host, def.inputs), stage);
    el.replaceChildren(root);
    tree = createTreeRenderer(stage, event => session?.event(event).catch(fail));
    stop = observeStage(host, stage, refresh);
    open();
  }

  return {
    mount,
    update(changed) {
      if (changed.has('lang')) {
        stage.setAttribute('aria-label', host.tx(def.title).s);
        root.querySelector('.vx-code-inputs')?.replaceWith(inputToggle(host, def.inputs));
      }
      refresh();
    },
    player: () => null,
    inputs: () => ({ list: def.inputs ?? [], apply: 'live' }),
    reveal: () => null, focus() {},
    selfCheck: () => host.checkDom(root),
    unmount() {
      disposed = true;
      stop();
      tree.destroy();
      if (session) sandbox.close(session);
    }
  };
}

export const view = { type: 'custom', create };
