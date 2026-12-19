import * as caps from '../shared/caps.js';
import { isId } from '../shared/ids.js';
import { messages as msg, eventTypes, plain, checkFrames, checkDisplayList, checkTree, visibleText } from '../shared/protocol.js';

const issued = new Set();
let vxPolicy;

/** Create once at boot. @returns {TrustedTypePolicy|null} */
export function createSandboxPolicy() {
  if (vxPolicy) return vxPolicy;
  try {
    vxPolicy = globalThis.trustedTypes.createPolicy('vx', {
      createScriptURL(url) {
        if (!issued.has(url)) throw new TypeError('vx: not an engine URL');
        return url;
      }
    });
    return vxPolicy;
  } catch {
    return null;
  }
}

function finding(message, path, code = 'ready WorkerError') {
  return { source: 'worker', message: visibleText(message), path, code };
}

function shape(value, keys) {
  return plain(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function validError(data) {
  return typeof data.file === 'string' && typeof data.message === 'string' && data.message.length <= caps.MAX_TEXT &&
    (data.line === undefined || (Number.isSafeInteger(data.line) && data.line > 0)) &&
    Object.keys(data).every(key => ['t', 's', 'n', 'file', 'message', 'line'].includes(key));
}

function checkReply(session, data) {
  if (data.t === msg.frames) {
    if (!shape(data, ['t', 's', 'n', 'frames', 'overflow']) || typeof data.overflow !== 'boolean') {
      throw new Error('Invalid frames reply.');
    }
    const result = checkFrames(data.frames, { overflow: data.overflow, checkFrame: session.file.checkFrame });
    if (!result.ok) throw new Error(result.error);
    return { frames: data.frames, overflow: false };
  }
  if (data.t === msg.frame) {
    if (!shape(data, ['t', 's', 'n', 'time', 'readouts', 'list']) ||
        !Number.isFinite(data.time) || data.time < 0 || !plain(data.readouts)) throw new Error('Invalid model reply.');
    const result = checkDisplayList(data.list);
    if (!result.ok) throw new Error(result.error);
    const readouts = Object.create(null);
    for (const id of session.readouts) {
      if (!Object.hasOwn(data.readouts, id) || !Number.isFinite(data.readouts[id])) throw new Error('Model diverged.');
      readouts[id] = data.readouts[id];
    }
    return { time: data.time, readouts, list: data.list };
  }
  if (!shape(data, ['t', 's', 'n', 'tree'])) throw new Error('Invalid view reply.');
  const result = checkTree(data.tree);
  if (!result.ok) throw new Error(result.error);
  return data.tree;
}

function environment({ width, height, lang, dark }) {
  return { width, height, lang, dark };
}

function viewEnv(env) {
  return { ...environment(env), data: env.data ?? null, inputs: env.inputs ?? Object.create(null) };
}

/**
 * @typedef {{source:'worker',message:string,path?:string,code:string}} Finding
 * @typedef {{id:string,surface:'tracer'|'model'|'view',code?:string,checkFrame?:(frame:object)=>boolean}} File
 * @typedef {{width:number,height:number,lang:'ar'|'en',dark:boolean}} Environment
 * @typedef {{time:number,readouts:Record<string,number>,list:unknown[][]}} Frame
 * @typedef {{ns:string,tag:string,attrs:object,children:Array<Tree|string>}} Tree
 * @typedef {{id:string,value:Frame,tick:(steps?:number)=>Promise<Frame>,step:()=>Promise<Frame>,
 *   params:(params:object)=>Promise<Frame>,env:(view:Environment)=>Promise<Frame>,
 *   pointer:(event:{type:string,x:number,y:number})=>Promise<Frame>,restart:()=>Promise<Frame>,
 *   play:(speed?:number)=>void,pause:()=>void,setCurrent:(current:boolean)=>void,playing:boolean}} ModelSession
 * @typedef {{id:string,value:Tree,render:(env:Environment & {data?:unknown,inputs?:object})=>Promise<Tree>,
 *   event:(event:object)=>Promise<Tree>}} ViewSession
 */

/**
 * One host per page. Files are in document order. All request failures reject
 * with a Finding. Keep the returned handle to read the latest validated value,
 * including replacement values after a Worker restart. close accepts the handle.
 * @param {{files:Iterable<File>,policy:TrustedTypePolicy|null,onError?:(finding:Finding)=>void}} options
 */
export function createSandbox({ files, policy, onError = () => {} }) {
  const registry = new Map();
  const sessions = new Map();
  const failed = new Map();
  const overruns = new Map();
  let worker;
  let url;
  let pending;
  let disabled;
  let disposed = false;
  let sequence = 0;
  let counter = 0;
  let queued = 0;
  let tail = Promise.resolve();

  function report(error) {
    try {
      onError(error);
    } catch (cause) {
      globalThis.reportError?.(cause);
    }
    return error;
  }

  function snapshot(value, fileId) {
    try {
      return structuredClone(value);
    } catch {
      throw report(finding('Worker input could not be cloned.', fileId));
    }
  }

  for (const file of files) {
    const { id, code, surface, checkFrame } = file;
    if (registry.has(id)) {
      if (registry.get(id).surface !== surface) failed.set(id, report(finding('Conflicting file registrations.', id)));
      continue;
    }
    registry.set(id, { id, code, surface, checkFrame });
    if (registry.size > caps.MAX_CODE_FILES || typeof code !== 'string' ||
        new TextEncoder().encode(code).length >= caps.CODE_BYTES_EXCLUSIVE) {
      failed.set(id, report(finding('Missing or oversized code file.', id)));
    }
  }

  function revoke() {
    if (!url) return;
    issued.delete(url);
    URL.revokeObjectURL(url);
    url = undefined;
  }

  function take() {
    const request = pending;
    pending = undefined;
    clearTimeout(request.timer);
    document.removeEventListener('visibilitychange', request.visibility);
    return request;
  }

  function terminate(error, owner) {
    worker?.terminate();
    worker = undefined;
    revoke();
    if (pending) take().reject(error);
    for (const session of sessions.values()) {
      session.pause?.();
      session.active = false;
      session.reopen = session.opened && session.file !== owner && !session.fault;
    }
  }

  function startupFailure(message, line, reason = 'WorkerError') {
    const file = [...registry.values()].find(f => !failed.has(f.id) && line >= f.first && line <= f.last);
    const error = finding(message, file?.id, msg.ready + ' ' + reason);
    if (file) failed.set(file.id, error);
    else for (const id of registry.keys()) failed.set(id, error);
    terminate(error);
    report(error);
  }

  function failure(session, message, name = 'WorkerError') {
    const file = session.file;
    if (!sessions.has(session.id)) {
      // A closed request may still be running. End it without penalising
      // the file or any replacement session that uses it.
      return terminate(finding('Closed Worker session.', file.id));
    }
    const timeout = name === 'TimeoutError';
    const reason = timeout ? name + ' (' + caps.WORKER_REQUEST_MS + ' ms)' : name;
    const error = finding(message, file.id, pending.kind + ' ' + reason);
    if (timeout) {
      const count = (overruns.get(file.id) ?? 0) + 1;
      overruns.set(file.id, count);
      if (count >= caps.MAX_OVERRUNS) failed.set(file.id, error);
    }
    session.fault = error;
    terminate(error, file);
    report(error);
    return error;
  }

  function timeout(request) {
    if (pending !== request || document.hidden) return;
    if (pending.session) failure(pending.session, 'Worker request exceeded its time budget.', 'TimeoutError');
    else startupFailure('Worker startup exceeded its time budget.', undefined,
      'TimeoutError (' + caps.WORKER_START_MS + ' ms)');
  }

  // Only one request is posted at a time. A queued request has no running timer.
  function wait(session, kind, expected, send) {
    const n = ++sequence;
    const budget = session ? caps.WORKER_REQUEST_MS : caps.WORKER_START_MS;
    return new Promise((resolve, reject) => {
      let remaining = budget;
      const request = { session, kind, expected, n, resolve, reject, deadline: Infinity, visibility };
      function visibility() {
        if (document.hidden && request.deadline !== Infinity) {
          clearTimeout(request.timer);
          remaining = Math.max(0, request.deadline - performance.now());
          request.deadline = Infinity;
        } else if (!document.hidden && request.deadline === Infinity) {
          request.deadline = performance.now() + remaining;
          request.timer = setTimeout(() => timeout(request), remaining);
        }
      }
      pending = request;
      document.addEventListener('visibilitychange', visibility);
      visibility();
      try {
        send(n);
      } catch {
        if (session) failure(session, 'Could not send the Worker request.', 'MessageError');
        else {
          disabled = finding('The author-code Worker could not start.');
          terminate(disabled);
          report(disabled);
        }
      }
    });
  }

  function ready(data, included) {
    if (!shape(data, ['t', 'files']) || !Array.isArray(data.files) || data.files.length !== included.length) {
      return startupFailure('Invalid Worker registration reply.');
    }
    for (let i = 0; i < included.length; i++) {
      const row = data.files[i];
      if (!shape(row, ['id', 'surface']) || row.id !== included[i].id ||
          ![null, 'tracer', 'model', 'view'].includes(row.surface)) {
        return startupFailure('Invalid Worker registration.');
      }
    }
    revoke();
    for (const [i, file] of included.entries()) {
      if (data.files[i].surface === null || data.files[i].surface !== file.surface) {
        failed.set(file.id, report(finding('Missing, duplicate or incorrect registration.', file.id)));
      }
    }
    take().resolve();
  }

  function receive(data, included) {
    if (!pending || !plain(data)) return;
    const { session, n, expected, deadline } = pending;
    if (!session) {
      if (!document.hidden && performance.now() > deadline) return timeout(pending);
      if (data.t === msg.ready) ready(data, included);
      else if (data.t === msg.error && data.s === undefined && data.n === undefined && validError(data)) {
        startupFailure(data.message, data.line);
      }
      return;
    }
    if (data.s !== session.id) return;
    // Closing a session cannot cancel code already running. Drain its reply
    // without committing it or charging the file for a spurious timeout.
    if (!sessions.has(data.s)) {
      if (data.n === n && (data.t === expected || data.t === msg.error)) {
        take().reject(finding('Closed Worker session.', session.file.id));
      }
      return;
    }
    if (data.t === msg.select) {
      if (expected === msg.tree && shape(data, ['t', 's', 'id']) && isId(data.id) && session.entities.has(data.id)) {
        pending.selection = data.id;
      }
      return;
    }
    if (data.n !== n) return;
    if (!document.hidden && performance.now() > deadline) return timeout(pending);
    if (data.t === msg.error) {
      const valid = data.file === session.file.id && validError(data);
      return valid ? failure(session, data.message) : failure(session, 'Invalid Worker error.', 'ProtocolError');
    }
    if (data.t !== expected) return;
    let value;
    try {
      value = checkReply(session, data);
    } catch (error) {
      return failure(session, error.message, 'ProtocolError');
    }
    const request = take();
    request.resolve({ value, selection: request.selection });
  }

  async function start() {
    if (worker) return;
    if (!policy || policy !== vxPolicy || !globalThis.trustedTypes ||
        typeof Worker !== 'function' || typeof Blob !== 'function') {
      disabled = report(finding('Author code requires Worker, Blob and Trusted Types support.'));
      throw disabled;
    }
    const runtime = document.getElementById('vx-worker')?.textContent;
    if (!runtime) {
      disabled = report(finding('Missing Worker runtime.'));
      throw disabled;
    }
    const parts = [runtime];
    const included = [];
    const lines = text => text.match(/\r\n?|\n|\u2028|\u2029/g)?.length ?? 0;
    let line = lines(runtime) + 1;
    for (const file of registry.values()) {
      if (failed.has(file.id)) continue;
      const part = '\n__vx.define(' + JSON.stringify(file.id) + ', function (vx) {\n"use strict";\n' + file.code + '\n});\n';
      file.first = line + 1;
      line += lines(part);
      file.last = line - 1;
      included.push(file);
      parts.push(part);
    }
    let trustedURL;
    try {
      url = URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }));
      issued.add(url);
      trustedURL = policy.createScriptURL(url);
    } catch {
      revoke();
      disabled = report(finding('Could not create the author-code Worker URL.'));
      throw disabled;
    }
    await wait(null, msg.ready, msg.ready, () => {
      const current = new Worker(trustedURL);
      worker = current;
      current.onmessage = event => {
        if (worker === current) receive(event.data, included);
      };
      current.onerror = event => {
        event.preventDefault();
        if (worker !== current) return;
        if (pending?.expected === msg.ready) startupFailure('Worker failed to load.', event.lineno);
        else if (pending) failure(pending.session, 'Worker execution failed.');
        else {
          const error = finding('Worker stopped unexpectedly.');
          terminate(error);
          report(error);
        }
      };
      current.onmessageerror = () => {
        if (worker !== current || !pending) return;
        if (pending.session) failure(pending.session, 'Unreadable Worker reply.', 'MessageError');
        else startupFailure('Unreadable Worker registration.');
      };
    });
  }

  function requireSession(session) {
    if (disposed || !sessions.has(session.id)) throw finding('Closed Worker session.', session.file.id);
    if (disabled) throw disabled;
    if (failed.has(session.file.id)) throw failed.get(session.file.id);
  }

  async function request(session, type, payload, expected) {
    requireSession(session);
    const { value, selection } = await wait(session, type, expected, n => {
      worker.postMessage({ t: type, s: session.id, n, ...payload });
    });
    requireSession(session);
    session.value = value;
    session.opened = session.active = true;
    session.fault = null;
    if (selection) session.select?.(selection);
    session.notify?.(value);
    return value;
  }

  function initialize(session) {
    const file = session.file.id;
    switch (session.file.surface) {
      case 'tracer': return request(session, msg.trace, { file, inputs: session.inputs }, msg.frames);
      case 'model': return request(session, msg.init, { file, params: session.params, view: session.view }, msg.frame);
      case 'view': return request(session, msg.render, { file, env: session.env }, msg.tree);
    }
  }

  function enqueue(session, action, shouldRun = () => true) {
    queued++;
    const result = tail.then(async () => {
      requireSession(session);
      if (!shouldRun()) return session.value;
      await start();
      requireSession(session);
      for (const other of sessions.values()) {
        if (!other.reopen || failed.has(other.file.id)) continue;
        other.reopen = false;
        if (other === session && !action) continue;
        try {
          await initialize(other);
        } catch (error) {
          if (!worker || sessions.has(other.id)) throw error;
        }
      }
      requireSession(session);
      if (!shouldRun()) return session.value;
      if (!session.active || !action) await initialize(session);
      return action ? action() : session.value;
    }).finally(() => { queued--; });
    tail = result.catch(() => {});
    return result;
  }

  function open(id, surface, options) {
    const file = registry.get(id);
    if (!file || file.surface !== surface) throw report(finding('Unknown file or wrong surface.', id));
    const session = { id: 's' + ++counter, file, opened: false, ...options };
    sessions.set(session.id, session);
    return session;
  }

  async function begin(session) {
    try {
      await enqueue(session);
      return { id: session.id, get value() { return session.value; } };
    } catch (error) {
      sessions.delete(session.id);
      throw error;
    }
  }

  /** @param {string} fileId @param {object} inputs @returns {Promise<{id:string,frames:object[],overflow:boolean}>} */
  async function trace(fileId, inputs) {
    const session = open(fileId, 'tracer', { inputs: snapshot(inputs, fileId) });
    const handle = await begin(session);
    return { id: handle.id, get frames() { return session.value.frames; }, overflow: false };
  }

  /**
   * @param {string} fileId
   * @param {{env:Environment & {data?:unknown,inputs?:object},entities?:Iterable<string>,
   *   select?:(id:string)=>void,onTree?:(tree:Tree)=>void}} opts
   * @returns {Promise<ViewSession>}
   */
  async function openView(fileId, { env, entities = [], select, onTree }) {
    const session = open(fileId, 'view', {
      env: snapshot(viewEnv(env), fileId), entities: new Set(entities), select, notify: onTree
    });
    const handle = await begin(session);
    handle.render = next => enqueue(session, () => {
      session.env = snapshot(viewEnv(next), fileId);
      return request(session, msg.render, { file: fileId, env: session.env }, msg.tree);
    });
    handle.event = ({ name, type, x, y, key, data }) => {
      if (!eventTypes.has(type) || typeof name !== 'string' ||
          (type === 'keydown' ? typeof key !== 'string' : !Number.isFinite(x) || !Number.isFinite(y))) {
        return Promise.reject(report(finding('Invalid custom view event.', fileId)));
      }
      const event = type === 'keydown' ? { name, type, key } : { name, type, x, y };
      if (data !== undefined) event.data = data;
      return enqueue(session, () => request(session, msg.event, { event }, msg.tree));
    };
    return handle;
  }

  /**
   * view dimensions and pointer coordinates are in world units, or CSS
   * pixels without a world. Paused updates redraw with zero simulation steps.
   * @param {string} fileId
   * @param {{view:Environment,params?:object,readouts?:string[],dt?:number,
   *   onFrame?:(frame:Frame)=>void,onSlow?:()=>void,signal?:AbortSignal}} opts
   * @returns {Promise<ModelSession>}
   */
  async function openModel(fileId, { view, params = {}, readouts = [], dt = caps.DEFAULT_DT, onFrame, onSlow, signal }) {
    signal?.throwIfAborted();
    if (!Number.isFinite(dt) || dt < caps.MIN_DT || dt > caps.MAX_DT) throw report(finding('Invalid model dt.', fileId));
    const session = open(fileId, 'model', {
      params: snapshot(params, fileId), view: environment(view), readouts: new Set(readouts), notify: onFrame
    });
    // Allow an unmount or restart to cancel even the first sim.init.
    const cancel = () => close(session);
    signal?.addEventListener('abort', cancel);
    const handle = await begin(session).finally(() => signal?.removeEventListener('abort', cancel));
    requireSession(session);
    let current = true;
    let animation = null;
    let last;
    let acc = 0;
    let speed = 1;
    let ticking = false;
    let generation = 0;
    const tick = steps => request(session, msg.tick, { steps, dt }, msg.frame);

    function update(type, payload) {
      return enqueue(session, () => {
        if (type === msg.params) session.params = payload.params;
        if (type === msg.env) session.view = payload.view;
        worker.postMessage({ t: type, s: session.id, ...payload });
        return animation === null ? tick(0) : session.value;
      });
    }

    function pause() {
      generation++;
      if (animation !== null) cancelAnimationFrame(animation);
      animation = null;
      acc = 0;
    }

    function animate(now) {
      if (!current || document.hidden || session.fault) return pause();
      animation = requestAnimationFrame(animate);
      acc += Math.max(0, Math.min(now - last, caps.MAX_FRAME_DELTA_MS)) * speed / 1000;
      last = now;
      let steps = 0;
      while (acc >= dt && steps < caps.MAX_TICK_STEPS) {
        acc -= dt;
        steps++;
      }
      if (acc >= dt) {
        acc = 0;
        onSlow?.();
      }
      if (!steps) return;
      if (ticking) {
        acc = Math.min(acc + steps * dt, caps.MAX_TICK_STEPS * dt);
        return;
      }
      ticking = true;
      const run = generation;
      enqueue(session, () => tick(steps), () => run === generation)
        .catch(pause).finally(() => { ticking = false; });
    }

    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    session.cleanup = () => document.removeEventListener('visibilitychange', visibility);
    session.pause = pause;
    handle.pause = pause;
    handle.play = (rate = 1) => {
      if (!current || document.hidden || !sessions.has(session.id) || session.fault) return;
      speed = rate;
      if (animation !== null) return;
      last = performance.now();
      animation = requestAnimationFrame(animate);
    };
    Object.defineProperty(handle, 'playing', { get: () => animation !== null });
    handle.setCurrent = value => {
      current = value;
      if (!current) pause();
    };
    handle.tick = (steps = 1) => {
      if (!Number.isInteger(steps) || steps < 0 || steps > caps.MAX_TICK_STEPS) {
        return Promise.reject(report(finding('Invalid model step count.', fileId)));
      }
      return enqueue(session, () => tick(steps));
    };
    handle.step = () => handle.tick(1);
    handle.params = async value => update(msg.params, { params: snapshot(value, fileId) });
    handle.env = value => update(msg.env, { view: environment(value) });
    handle.pointer = ({ type, x, y }) => {
      if (!['down', 'move', 'up'].includes(type) || !Number.isFinite(x) || !Number.isFinite(y)) {
        return Promise.reject(report(finding('Invalid pointer event.', fileId)));
      }
      return update(msg.pointer, { type, x, y });
    };
    handle.restart = () => {
      pause();
      return enqueue(session);
    };
    return handle;
  }

  /** @param {{id:string}} handle */
  function close(handle) {
    const session = sessions.get(handle.id);
    if (!session) return;
    session.pause?.();
    session.cleanup?.();
    sessions.delete(handle.id);
    if (!sessions.size && pending?.expected === msg.ready) {
      return terminate(finding('Closed Worker session.', session.file.id));
    }
    worker?.postMessage({ t: msg.close, s: handle.id });
  }

  function dispose() {
    disposed = true;
    terminate(finding('Worker disposed.'));
    for (const session of sessions.values()) close(session);
  }

  function state() {
    const counts = Object.create(null);
    for (const [id, count] of overruns) counts[id] = count;
    return {
      running: Boolean(worker), pending: queued, disposed, failed: Array.from(failed.keys()),
      overruns: counts, sessions: Array.from(sessions.keys())
    };
  }

  // A snapshot of the serial queue. A later animation tick has its own tail.
  return { trace, openModel, openView, close, dispose, state, settled: () => tail };
}
