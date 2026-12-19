import { execFile, spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { findBrowser } from './chrome.mjs';

export class BrowserUnavailableError extends Error {
  constructor(reason, message) {
    super(message);
    this.name = 'BrowserUnavailableError';
    this.reason = reason;
  }
}

export class PageError extends Error {
  constructor(message, stack) {
    super(message);
    this.name = 'PageError';
    if (stack) this.stack = stack;
  }
}

const flags = [
  '--remote-debugging-pipe',
  '--no-first-run',
  '--no-default-browser-check',
  '--no-startup-window',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-default-apps',
  '--disable-extensions',
  '--disable-sync',
  '--disable-client-side-phishing-detection',
  '--disable-domain-reliability',
  '--disable-breakpad',
  '--disable-crash-reporter',
  '--metrics-recording-only',
  '--no-pings',
  '--no-service-autorun',
  '--password-store=basic',
  '--use-mock-keychain',
  '--disable-search-engine-choice-screen',
  '--disable-features=Translate,MediaRouter,OptimizationHints,DialMediaRouteProvider,' +
    'InterestFeedContentSuggestions,CalculateNativeWinOcclusion,AutofillServerCommunication,NetworkTimeServiceQuerying',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
  '--disable-ipc-flooding-protection',
  '--hide-scrollbars',
  '--mute-audio',
  '--force-color-profile=srgb',
  '--font-render-hinting=none',
  '--window-size=1440,900',
  '--lang=en-US',
  '--host-resolver-rules=MAP * ~NOTFOUND'
];

// A single pipe carries both browser commands and flattened target sessions.
class Pipe extends EventEmitter {
  pending = new Map();
  nextId = 0;

  constructor(child) {
    super();
    this.input = child.stdio[3];
    const output = child.stdio[4];
    const disconnect = error => {
      this.closed = error || new Error('Browser connection closed');
      for (const { reject } of this.pending.values()) reject(this.closed);
      this.pending.clear();
    };
    this.disconnect = disconnect;
    child.on('error', disconnect);
    this.input.on('error', disconnect);
    output.on('error', disconnect);
    output.on('close', () => disconnect());

    // Decode only whole messages. A chunk can split even a single UTF-8 character.
    let chunks = [];
    let bytes = 0;
    output.on('data', data => {
      if (this.closed) return;
      let start = 0;
      const append = end => {
        bytes += end - start;
        if (this.limit && bytes > this.limit) {
          disconnect(new Error('Browser message too large'));
          output.destroy();
          return false;
        }
        chunks.push(data.subarray(start, end));
        return true;
      };
      for (let end = data.indexOf(0); end !== -1; end = data.indexOf(0, start)) {
        if (!append(end)) return;
        const raw = Buffer.concat(chunks).toString('utf8');
        chunks = [];
        bytes = 0;
        start = end + 1;
        let message;
        try {
          message = JSON.parse(raw);
        } catch (error) {
          disconnect(error);
          return;
        }
        this.receive(message);
      }
      if (start < data.length) append(data.length);
    });
  }

  receive({ id, sessionId, method, params, error, result }) {
    if (id === undefined) {
      this.emit(sessionId ?? 'browser', method, params);
      return;
    }
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    if (error) pending.reject(Object.assign(
      new Error(`${pending.method}: ${error.message} ${error.data ?? ''}`.trim()), { code: error.code }));
    else pending.resolve(result);
  }

  send(method, params = {}, sessionId, timeoutMs = 15000) {
    if (this.closed) return Promise.reject(this.closed);
    if (this.limit && this.pending.size >= 256) {
      this.disconnect(new Error('Too many pending browser requests'));
      return Promise.reject(this.closed);
    }
    const id = ++this.nextId;
    const message = JSON.stringify({ id, method, params, sessionId });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method}: timeout after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, {
        method,
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); }
      });
      this.input.write(message + '\0');
    });
  }
}

function removeProfile(dir) {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

function manageProcess(child, pipe, dir, signal) {
  const exited = new Promise(resolve => child.once('close', () => resolve(true)));
  const waitForExit = () => Promise.race([exited, sleep(2000, false, { ref: false })]);
  let closing;
  let killed = false;

  function killGroup() {
    if (killed || !child.pid) return;
    killed = true;
    pipe.disconnect(new Error('Browser terminated'));
    if (process.platform === 'win32') {
      execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => child.kill());
    } else {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }
  }

  async function shutdown() {
    try {
      // Closing the pipe before the reply arrives is also a normal browser exit.
      if (!killed) await pipe.send('Browser.close', {}, undefined, 2000).catch(() => {});
      if (!await waitForExit()) {
        killGroup();
        await waitForExit();
      }
    } finally {
      pipe.input.end();
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', terminate);
      process.off('exit', emergency);
      signal?.removeEventListener('abort', killGroup);
      removeProfile(dir);
    }
  }

  const close = () => closing ??= shutdown();
  function stop(code) {
    killGroup();
    close().finally(() => process.exit(code));
  }
  const interrupt = () => stop(130);
  const terminate = () => stop(143);
  const emergency = () => {
    // Node's exit hook can only do synchronous work.
    killGroup();
    removeProfile(dir);
  };
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', terminate);
  process.once('exit', emergency);
  signal?.addEventListener('abort', killGroup, { once: true });
  if (signal?.aborted) killGroup();
  return close;
}

/**
 * @param {{browserPath?: string, extraArgs?: string[], timeoutMs?: number, env?: NodeJS.ProcessEnv, signal?: AbortSignal}} [options]
 */
export async function launchBrowser({ browserPath, extraArgs = [], timeoutMs = 30000, env = process.env, signal } = {}) {
  if (process.env.CODEX_SANDBOX !== undefined || env.CODEX_SANDBOX !== undefined) {
    throw new BrowserUnavailableError('sandboxed', 'CODEX_SANDBOX is set. Run browser checks outside the sandbox.');
  }
  let userDataDir;
  let close;
  let stderr = '';
  try {
    const browser = findBrowser({ env: browserPath === undefined ? env : { ...env, VX_CHROME: browserPath } });
    if (!browser) {
      throw new BrowserUnavailableError('not-found', 'No browser found. Set VX_CHROME to a browser executable.');
    }
    userDataDir = mkdtempSync(join(tmpdir(), 'vx-chrome-'));
    const args = browser.headlessArg ? [browser.headlessArg] : [];
    args.push(...flags, ...extraArgs, `--user-data-dir=${userDataDir}`);
    const child = spawn(browser.path, args, {
      env, detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe']
    });
    const spawned = once(child, 'spawn');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', text => { stderr = (stderr + text).slice(-4096); });
    const pipe = new Pipe(child);
    close = manageProcess(child, pipe, userDataDir, signal);
    await spawned;
    const { product, userAgent } = await pipe.send('Browser.getVersion', {}, undefined, timeoutMs);
    return {
      info: { path: browser.path, kind: browser.kind, product, userAgent },
      userDataDir,
      newPage: options => newPage(pipe, options),
      close
    };
  } catch (error) {
    if (error instanceof BrowserUnavailableError) throw error;
    if (close) await close();
    else if (userDataDir) removeProfile(userDataDir);
    const sandboxed = /mach[_ -](?:port[_ -])?rendezvous|sandbox/i.test(stderr);
    const reason = sandboxed ? 'sandboxed' : 'launch-failed';
    throw new BrowserUnavailableError(reason, `${error.message}\n${stderr.trim()}`.trim());
  }
}

const local = /^(file|data|blob|about):/i;

// Runs before document scripts. The binding is only a notification channel.
// The browser-side download policy and CDP interception operate independently.
function installGuards() {
  const report = window.vxBlocked;
  addEventListener('securitypolicyviolation', () => report('securitypolicyviolation'), true);
  Object.defineProperty(window, 'open', {
    value() { report('new-window'); return null; }, configurable: false, writable: false
  });
  const refuse = (event, type) => {
    event.preventDefault();
    report(type);
  };
  window.navigation?.addEventListener('navigate', event => {
    if (event.downloadRequest != null) refuse(event, 'download');
    else if (!event.destination.sameDocument) refuse(event, 'navigation');
  });
  function link(event) {
    const target = event.target.closest?.('a,area,form');
    if (!target) return;
    if (target.hasAttribute('download')) refuse(event, 'download');
    else if (target.target && target.target !== '_self') refuse(event, 'new-window');
    else if (target.href && target.href.split('#')[0] !== location.href.split('#')[0]) {
      refuse(event, 'navigation');
    }
  }
  addEventListener('click', link, true);
  addEventListener('auxclick', link, true);
  addEventListener('submit', link, true);
}

const blockedEvents = new Set(['download', 'new-window', 'navigation', 'securitypolicyviolation']);

// Only check/shot pages use this policy. The browser test driver can still
// navigate between fixtures and inspect raw console and network events.
class Guards {
  incidents = new Set();
  workers = new Set();

  constructor(page) {
    this.page = page;
    this.browserEvent = (method, params) => {
      if (method === 'Browser.downloadWillBegin') this.incidents.add('download');
      if (method !== 'Target.attachedToTarget' || params.targetInfo.type !== 'page') return;
      if (params.targetInfo.targetId !== page.targetId) this.blockWindow(params.targetInfo.targetId);
      else if (params.waitingForDebugger) {
        page.pipe.send('Runtime.runIfWaitingForDebugger', {}, params.sessionId)
          .catch(() => this.incidents.add('page-error'));
      }
    };
    page.pipe.on('browser', this.browserEvent);
  }

  async install() {
    const { pipe } = this.page;
    pipe.limit = 8 * 1024 * 1024;
    await pipe.send('Browser.setDownloadBehavior', { behavior: 'deny', eventsEnabled: true });
    // Pause new windows before their scripts can run. The existing about:blank
    // target is already attached and will be driven by this Page's session.
    await pipe.send('Target.setAutoAttach', {
      autoAttach: true, waitForDebuggerOnStart: true, flatten: true,
      filter: [{ type: 'page' }, { exclude: true }]
    });
    await this.page.send('Runtime.addBinding', { name: 'vxBlocked' });
    await this.page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + installGuards + ')()' });
    await this.page.send('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] });
    await this.page.send('Target.setAutoAttach', {
      autoAttach: true, waitForDebuggerOnStart: true, flatten: true
    });
  }

  dispose() {
    this.page.pipe.off('browser', this.browserEvent);
    for (const id of this.workers) this.page.pipe.removeAllListeners(id);
    this.workers.clear();
  }

  external(url, type) {
    this.incidents.add('external-request');
    if (this.page.externalRequests.length < 128) {
      this.page.externalRequests.push({ url: url.slice(0, 2048), type });
    }
  }

  blockWindow(targetId) {
    this.incidents.add('new-window');
    this.page.pipe.send('Target.closeTarget', { targetId }).catch(() => {});
  }

  async attached({ sessionId, targetInfo }) {
    if (targetInfo.type === 'page') return this.blockWindow(targetInfo.targetId);
    // Only the generated page's local workers may run. Leave other targets paused.
    if (targetInfo.type !== 'worker' || !local.test(targetInfo.url) || this.workers.size >= 32) {
      if (targetInfo.type === 'iframe') this.incidents.add('navigation');
      else this.external(targetInfo.url, targetInfo.type);
      return;
    }
    const { pipe } = this.page;
    this.workers.add(sessionId);
    pipe.on(sessionId, (name, params) => this.collect(name, params, sessionId));
    let command;
    const send = (method, params) => {
      if (!this.workers.has(sessionId)) return;
      command = method;
      return pipe.send(method, params, sessionId);
    };
    try {
      await send('Network.enable');
      try {
        await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      } catch (error) {
        // Some dedicated worker targets lack Fetch. These self-contained
        // workers need no subrequests. Block all before releasing the debugger.
        if (error.code !== -32601 && error.code !== -32000) throw error;
        await send('Network.setBlockedURLs', { urls: ['*'] });
      }
      await send('Runtime.enable');
      await send('Runtime.runIfWaitingForDebugger');
    } catch (error) {
      // A view can dispose its worker while a command is in flight.
      if (!this.workers.has(sessionId)) return;
      if (error.code === -32001) {
        this.detach(sessionId);
        return;
      }
      const reason = error.code ? 'ProtocolError ' + error.code :
        error.message.includes('timeout after') ? 'TimeoutError' : error.name;
      this.workerError(command, reason);
    }
  }

  detach(sessionId) {
    if (this.workers.delete(sessionId)) this.page.pipe.removeAllListeners(sessionId);
  }

  workerError(command, reason) {
    if (this.incidents.size < 256) {
      this.incidents.add({ type: 'worker-error', view: this.view, note: command + ' ' + reason });
    }
  }

  collect(method, params, session = this.page.sessionId) {
    const { pipe } = this.page;
    const flag = type => this.incidents.add(type);
    const send = (name, data) => pipe.send(name, data, session).catch(() => {});
    if (method === 'Target.attachedToTarget') {
      this.attached(params).catch(() => this.workerError(method, 'AttachmentError'));
    } else if (method === 'Target.detachedFromTarget') {
      this.detach(params.sessionId);
    } else if (method === 'Runtime.bindingCalled' && params.name === 'vxBlocked') {
      if (blockedEvents.has(params.payload)) flag(params.payload);
    } else if (method === 'Runtime.exceptionThrown' || method === 'Inspector.targetCrashed' ||
        (method === 'Runtime.consoleAPICalled' && params.type === 'error')) {
      if (this.workers.has(session)) this.workerError(method, 'WorkerError');
      else flag('page-error');
    } else if (method === 'Page.javascriptDialogOpening') {
      flag('dialog');
      send('Page.handleJavaScriptDialog', { accept: false });
    } else if (method === 'Page.windowOpen') {
      flag('new-window');
    } else if (method === 'Page.downloadWillBegin') {
      flag('download');
    } else if (method === 'Page.frameRequestedNavigation' || method === 'Page.frameNavigated') {
      const url = params.frame?.url ?? params.url;
      if (this.url && (url.split('#')[0] !== this.url || params.frame?.parentId || (params.frame && this.committed))) {
        flag('navigation');
        if (!local.test(url)) this.external(url, 'Document');
        send('Page.stopLoading');
      }
      if (this.url && method === 'Page.frameNavigated') this.committed = true;
    } else if (method === 'Network.webSocketCreated' || method === 'Network.webTransportCreated') {
      this.external(params.url, method);
    } else if (method === 'Network.requestWillBeSent' || method === 'Fetch.requestPaused') {
      const { requestId, request, resourceType } = params;
      const allowed = local.test(request.url);
      if (!allowed || /^about:/i.test(request.url)) {
        if (method === 'Network.requestWillBeSent' || !params.networkId) {
          this.external(request.url, resourceType ?? params.type);
        } else flag('external-request');
      }
      if (method !== 'Fetch.requestPaused') return;
      let refuse = !allowed;
      if (resourceType === 'Document') {
        if (this.loaded || this.committed || request.url.split('#')[0] !== this.url || session !== this.page.sessionId) {
          flag('navigation');
          refuse = true;
        }
        this.loaded = true;
      }
      if (refuse) send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      else send('Fetch.continueRequest', { requestId });
    }
  }
}

function exceptionText(details) {
  return String(details.exception?.description ?? details.exception?.value ?? details.text);
}

function pageError(details) {
  const description = exceptionText(details);
  const [message] = description.split('\n');
  const frames = details.stackTrace?.callFrames ?? [];
  const stack = frames.map(frame =>
    `    at ${frame.functionName || '<anonymous>'} (${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`);
  return new PageError(message, description.includes('\n') ? description : [message, ...stack].join('\n'));
}

async function newPage(pipe, options = {}) {
  const { targetId } = await pipe.send('Target.createTarget', { url: 'about:blank' });
  let sessionId;
  let page;
  try {
    ({ sessionId } = await pipe.send('Target.attachToTarget', { targetId, flatten: true }));
    page = new Page(pipe, sessionId, targetId);
    await page.initialize(options);
    return page;
  } catch (error) {
    page?.guards?.dispose();
    if (sessionId) pipe.removeAllListeners(sessionId);
    await pipe.send('Target.closeTarget', { targetId }).catch(() => {});
    throw error;
  }
}

class Page {
  errors = [];
  console = [];
  requests = [];
  externalRequests = [];

  constructor(pipe, sessionId, targetId) {
    this.pipe = pipe;
    this.sessionId = sessionId;
    this.targetId = targetId;
    pipe.on(sessionId, (method, params) => this.collect(method, params));
  }

  send(method, params, timeoutMs) {
    return this.pipe.send(method, params, this.sessionId, timeoutMs);
  }

  async initialize({ blockNetwork = true, guarded = false, ...options }) {
    if (guarded) {
      this.guards = new Guards(this);
      this.evaluationTimeoutMs = options.evaluationTimeoutMs;
    }
    const domains = ['Page', 'Runtime', 'Network'];
    if (!guarded) domains.push('Log', 'DOM', 'CSS');
    for (const domain of domains) {
      await this.send(domain + '.enable');
    }
    if (blockNetwork || guarded) await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    if (guarded) await this.guards.install();
    await this.setViewport(options);
    await this.emulate(options);
  }

  recordRequest(url, type) {
    const request = { url, type };
    this.requests.push(request);
    if (!local.test(url)) this.externalRequests.push(request);
  }

  collect(method, params) {
    if (this.guards) return this.guards.collect(method, params);
    if (method === 'Runtime.consoleAPICalled') {
      const text = params.args.map(arg => arg.value ?? arg.description ?? arg.type).join(' ');
      this.console.push({ level: params.type, text });
      if (params.type === 'error') {
        const frame = params.stackTrace?.callFrames[0];
        this.errors.push({
          type: 'console-error', text, url: frame?.url ?? '', line: (frame?.lineNumber ?? 0) + 1
        });
      }
    } else if (method === 'Runtime.exceptionThrown') {
      const details = params.exceptionDetails;
      this.errors.push({
        type: 'exception', text: exceptionText(details), url: details.url ?? '', line: details.lineNumber + 1
      });
    } else if (method === 'Log.entryAdded') {
      const { level, text } = params.entry;
      this.console.push({ level, text });
    } else if (method === 'Network.requestWillBeSent') {
      this.recordRequest(params.request.url, params.type);
    } else if (method === 'Fetch.requestPaused') {
      const { requestId, networkId, request, resourceType } = params;
      // When networkId is present, Network reports this request separately.
      if (!networkId) this.recordRequest(request.url, resourceType);
      const action = local.test(request.url)
        ? this.send('Fetch.continueRequest', { requestId })
        : this.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      // A navigation or target close may have already cancelled the request.
      action.catch(() => {});
    }
  }

  async runExpression(expression, timeoutMs) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true
    }, timeoutMs);
    if (exceptionDetails && this.guards) throw new PageError('Page evaluation failed');
    if (exceptionDetails) throw pageError(exceptionDetails);
    return result.value;
  }

  async evaluate(fnOrExpression, ...args) {
    const expression = typeof fnOrExpression === 'function'
      ? `(${fnOrExpression})(...${JSON.stringify(args)})` : fnOrExpression;
    return this.runExpression(expression, this.evaluationTimeoutMs);
  }

  async waitFor(expression, { timeoutMs = 5000, pollMs = 50 } = {}) {
    const end = performance.now() + timeoutMs;
    const condition = `Promise.resolve((${expression})).then(Boolean)`;
    while (performance.now() < end) {
      try {
        if (await this.runExpression(condition, end - performance.now())) return;
      } catch (error) {
        if (error instanceof PageError) throw error;
        if (!error.message.startsWith('Runtime.evaluate: timeout')) throw error;
        break;
      }
      await sleep(Math.min(pollMs, end - performance.now()));
    }
    throw new PageError(`Timed out after ${timeoutMs}ms waiting for ${expression}`);
  }

  async goto(pathOrFileUrl, { waitFor, timeoutMs = 15000 } = {}) {
    const path = String(pathOrFileUrl);
    const url = /^file:/i.test(path) ? new URL(path).href : pathToFileURL(path).href;
    if (this.guards) this.guards.url = url.split('#')[0];
    await this.navigate('Page.navigate', { url }, timeoutMs, waitFor);
  }

  async navigate(method, params, timeoutMs, waitFor) {
    const end = performance.now() + timeoutMs;
    const remaining = () => Math.max(1, end - performance.now());
    let onEvent;
    let timer;
    const loaded = new Promise(resolve => {
      onEvent = event => { if (event === 'Page.loadEventFired') resolve(); };
      this.pipe.on(this.sessionId, onEvent);
    });
    try {
      const result = await this.send(method, params, remaining());
      if (result.errorText) throw new PageError(`${method}: ${result.errorText}`);
      // Same-document navigations have no new loader or load event.
      if (method === 'Page.reload' || result.loaderId) {
        const timeout = new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new PageError(`${method}: timed out waiting for load`)), remaining());
          timer.unref();
        });
        await Promise.race([loaded, timeout]);
      }
    } finally {
      clearTimeout(timer);
      this.pipe.off(this.sessionId, onEvent);
    }
    await this.runExpression(`(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`, remaining());
    if (waitFor) await this.waitFor(waitFor, { timeoutMs: remaining() });
  }

  async setViewport({
    width = this.viewport?.width ?? 1440,
    height = this.viewport?.height ?? 900,
    deviceScaleFactor = this.viewport?.deviceScaleFactor ?? 1,
    mobile = this.viewport?.mobile ?? false
  }) {
    const metrics = { width, height, deviceScaleFactor, mobile };
    if (mobile) {
      metrics.screenWidth = width;
      metrics.screenHeight = height;
      metrics.screenOrientation = { type: 'portraitPrimary', angle: 0 };
    }
    await this.send('Emulation.setDeviceMetricsOverride', metrics);
    const changed = this.viewport && this.viewport.mobile !== mobile;
    if (mobile || changed) {
      await this.send('Emulation.setTouchEmulationEnabled', mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
      const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 ' +
        '(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
      await this.send('Emulation.setUserAgentOverride', mobile ? { userAgent, platform: 'iPhone' } : { userAgent: '' });
    }
    this.viewport = metrics;
    if (changed) await this.navigate('Page.reload', {}, 15000);
  }

  async emulate({ colorScheme = this.colorScheme ?? 'light', reducedMotion = this.reducedMotion ?? false }) {
    await this.send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-color-scheme', value: colorScheme },
      { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }
    ] });
    this.colorScheme = colorScheme;
    this.reducedMotion = reducedMotion;
  }

  async center(target) {
    if (typeof target !== 'string') return target;
    return this.evaluate(selector => {
      const element = document.querySelector(selector);
      if (!element) throw new Error('No element matches ' + selector);
      element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const bounds = element.getBoundingClientRect();
      return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    }, target);
  }

  mouse(type, { x, y }, params) {
    return this.send('Input.dispatchMouseEvent', { type, x, y, ...params });
  }

  async hover(target) {
    await this.mouse('mouseMoved', await this.center(target));
  }

  async click(target) {
    const point = await this.center(target);
    await this.hover(point);
    await this.mouse('mousePressed', point, { button: 'left', buttons: 1, clickCount: 1 });
    await this.mouse('mouseReleased', point, { button: 'left', buttons: 0, clickCount: 1 });
  }

  async drag(from, to, { steps = 8 } = {}) {
    const start = await this.center(from);
    const end = await this.center(to);
    await this.hover(start);
    await this.mouse('mousePressed', start, { button: 'left', buttons: 1, clickCount: 1 });
    try {
      for (let i = 1; i <= steps; i++) {
        const point = {
          x: start.x + (end.x - start.x) * i / steps,
          y: start.y + (end.y - start.y) * i / steps
        };
        await this.mouse('mouseMoved', point, { button: 'left', buttons: 1 });
      }
    } finally {
      await this.mouse('mouseReleased', end, { button: 'left', buttons: 0, clickCount: 1 });
    }
  }

  async wheel(target, { deltaX = 0, deltaY = 0, ctrl = false } = {}) {
    await this.mouse('mouseWheel', await this.center(target), { deltaX, deltaY, modifiers: ctrl ? 2 : 0 });
  }

  async tap(selector) {
    const point = await this.center(selector);
    await this.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await this.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  async type(selector, text) {
    await this.evaluate(query => document.querySelector(query).focus(), selector);
    await this.send('Input.insertText', { text });
  }

  async press(key, { shift, ctrl, alt, meta } = {}) {
    const modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (meta ? 4 : 0) | (shift ? 8 : 0);
    const { code, vk, text } = keyInfo(key);
    const base = {
      key: key === 'Space' ? ' ' : key, code, modifiers,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk
    };
    const input = text && !ctrl && !alt && !meta
      ? { type: 'keyDown', text, unmodifiedText: text } : { type: 'rawKeyDown' };
    await this.send('Input.dispatchKeyEvent', { ...base, ...input });
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  }

  async screenshot({ path, fullPage = false, clip }) {
    if (fullPage && !clip) {
      const { cssContentSize } = await this.send('Page.getLayoutMetrics');
      clip = { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height };
    }
    const params = { format: 'png', fromSurface: true, captureBeyondViewport: fullPage || !!clip };
    if (clip) params.clip = { scale: 1, ...clip };
    const limit = this.pipe.limit;
    let png;
    try {
      if (this.guards) this.pipe.limit = 96 * 1024 * 1024;
      const { data } = await this.send('Page.captureScreenshot', params, 30000);
      png = Buffer.from(data, 'base64');
    } finally {
      this.pipe.limit = limit;
    }
    if (!path) return png;
    writeFileSync(path, png);
    return { path, width: png.readUInt32BE(16), height: png.readUInt32BE(20), bytes: png.length };
  }

  async close() {
    if (this.closing) return this.closing;
    this.closing = this.pipe.send('Target.closeTarget', { targetId: this.targetId }).finally(async () => {
      this.pipe.removeAllListeners(this.sessionId);
      if (this.guards) {
        this.guards.dispose();
        await this.pipe.send('Target.setAutoAttach', { autoAttach: false, waitForDebuggerOnStart: false, flatten: true });
      }
    });
    await this.closing;
  }
}

const namedKeys = {
  ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40,
  Enter: 13, Escape: 27, Tab: 9, Space: 32, Backspace: 8, Delete: 46,
  Home: 36, End: 35, PageUp: 33, PageDown: 34
};

const punctuation = [
  [';:', 'Semicolon', 186], ['=+', 'Equal', 187], [',<', 'Comma', 188],
  ['-_', 'Minus', 189], ['.>', 'Period', 190], ['/?', 'Slash', 191],
  ['`~', 'Backquote', 192], ['[{', 'BracketLeft', 219], ['\\|', 'Backslash', 220],
  [']}', 'BracketRight', 221], ['\'"', 'Quote', 222]
];

function keyInfo(key) {
  if (key === ' ') key = 'Space';
  if (Object.hasOwn(namedKeys, key)) {
    const text = key === 'Space' ? ' ' : key === 'Enter' ? '\r' : '';
    return { code: key, vk: namedKeys[key], text };
  }
  if (!/^[^\p{Cc}]$/u.test(key)) throw new TypeError(`Unsupported key: ${key}`);
  if (/[a-z]/i.test(key)) {
    const letter = key.toUpperCase();
    return { code: 'Key' + letter, vk: letter.charCodeAt(0), text: key };
  }
  const digit = /[0-9]/.test(key) ? Number(key) : ')!@#$%^&*('.indexOf(key);
  if (digit >= 0) return { code: 'Digit' + digit, vk: 48 + digit, text: key };
  for (const [keys, code, vk] of punctuation) {
    if (keys.includes(key)) return { code, vk, text: key };
  }
  return { code: '', vk: 0, text: key };
}
