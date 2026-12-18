import { MAX_STRUCTURES, MAX_TEXT } from '../shared/caps.js';
import { messages as msg } from '../shared/protocol.js';
import { harden } from './harden.js';
import { runTracer } from './tracer.js';
import { createModel } from './model.js';
import { createView } from './tree.js';
import { diamond, measureText } from './recorder.js';

function start() {
  const { send, listen, defer } = harden();
  const files = new Map();
  const sessions = new Map();
  let loading = true;

  function define(id, load) {
    if (!loading || files.has(id)) throw new Error('Unexpected file registration.');
    let calls = 0;
    let entry;
    function register(surface, code) {
      calls++;
      if (surface === 'tracer' && (!Array.isArray(code.structures) ||
          !code.structures.length || code.structures.length > MAX_STRUCTURES || typeof code.run !== 'function')) return;
      if (surface === 'model' && !['init', 'step', 'draw'].every(k => typeof code[k] === 'function')) return;
      if (surface === 'view' && typeof code.render !== 'function') return;
      entry = { surface, code };
    }
    try {
      load(Object.freeze({
        tracer: code => register('tracer', code),
        simulation: code => register('model', code),
        view: code => register('view', code),
        kit: Object.freeze({ diamond, measureText })
      }));
    } catch {
      entry = null;
    }
    files.set(id, calls === 1 && entry ? entry : { surface: null });
  }

  function receive({ data: request }) {
    const { t, s, n } = request;
    const file = request.file ?? sessions.get(s)?.file;
    try {
      const entry = files.get(file);
      let session = sessions.get(s)?.instance;
      switch (t) {
        case msg.close:
          sessions.delete(s);
          break;
        case msg.trace: {
          const { frames, overflow } = runTracer(entry.code, request.inputs);
          send({ t: msg.frames, s, n, frames, overflow });
          break;
        }
        case msg.init:
        case msg.tick: {
          if (t === msg.init) {
            session = createModel(entry.code, request.params, request.view);
            sessions.set(s, { file, instance: session });
          }
          const { time, readouts, list } = t === msg.init ? session.frame() : session.tick(request.steps, request.dt);
          send({ t: msg.frame, s, n, time, readouts, list });
          break;
        }
        case msg.pointer:
          session.pointer({ type: request.type, x: request.x, y: request.y });
          break;
        case msg.params:
          session.params(request.params);
          break;
        case msg.env:
          session.env(request.view);
          break;
        case msg.render:
        case msg.event: {
          if (!session) {
            session = createView(entry.code, request.env, id => send({ t: msg.select, s, id }));
            sessions.set(s, { file, instance: session });
          }
          const tree = t === msg.event ? session.event(request.event) : session.render(request.env);
          send({ t: msg.tree, s, n, tree });
          break;
        }
      }
    } catch (error) {
      const message = typeof error?.message === 'string' ? error.message.slice(0, MAX_TEXT) : 'Author code failed.';
      send({ t: msg.error, s, n, file, message });
    }
  }

  Object.defineProperty(globalThis, '__vx', { value: Object.freeze({ define }) });
  listen('message', receive);
  // All appended definitions run in the same classic script, before this microtask.
  defer(() => {
    loading = false;
    send({ t: msg.ready, files: Array.from(files, ([id, entry]) => ({ id, surface: entry.surface })) });
  });
}

start();
