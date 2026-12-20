import { lstatSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { isId } from '../../engine/src/shared/ids.js';
import { BrowserUnavailableError, launchBrowser } from './cdp.mjs';
import { UsageError } from './errors.mjs';
import { writeAtomic } from './output.mjs';
import { redactText } from './redact.mjs';

const desktop = { width: 1440, height: 900, mobile: false };
const phone = { width: 390, height: 844, mobile: true };
const maxFindings = 256;

function clean(text) {
  if (typeof text !== 'string') throw new Error('Invalid browser text');
  return redactText(text.slice(0, 512)).text.replace(/[\p{Cc}\u2028\u2029]/gu, ' ').slice(0, 256);
}

// Chrome itself also makes requests that do not belong to a page target.
async function proxy(notes) {
  const server = createServer({ maxHeaderSize: 16384 });
  const sockets = new Set();
  function record(url) {
    if (notes.length < 64) notes.push('Browser request refused: ' + clean(url.split(/[?#]/, 1)[0]));
  }
  server.maxConnections = 64;
  server.on('connection', socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    socket.setTimeout(2000, () => socket.destroy());
  });
  server.on('request', (req, res) => {
    record(req.url);
    res.writeHead(502, { Connection: 'close' });
    res.end();
  });
  function rejectTunnel(req, socket) {
    record(req.url);
    socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
  }
  server.on('connect', rejectTunnel);
  server.on('upgrade', rejectTunnel);
  const address = await new Promise(resolveAddress => {
    server.on('error', () => resolveAddress(null));
    server.listen(0, '127.0.0.1', () => resolveAddress(server.address()));
  });
  if (!address) notes.push('Loopback proxy unavailable. DNS and request interception remain active.');
  return {
    args: ['--proxy-server=http://127.0.0.1:' + (address?.port ?? 0), '--proxy-bypass-list=<-loopback>',
      '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    close() {
      server.close();
      for (const socket of sockets) socket.destroy();
    }
  };
}

// The following functions run in the renderer. Only short JSON strings cross
// back to Node. No state, author code or arbitrary page object is returned.
async function catalog() {
  const vx = window.VX;
  vx.configure({ motion: 'instant' });
  await vx.settled();
  const source = document.getElementById('vx-doc')?.textContent;
  if (source?.length > 16000000) throw new Error('Oversize document');
  const doc = source ? JSON.parse(source) : {};
  const views = doc.views ?? vx.views();
  const flows = doc.flows ? Object.keys(doc.flows) : vx.flows();
  const langs = doc.meta?.langs ?? [doc.meta?.lang ?? vx.state().lang];
  // Resolved documents normally supply langs. For an implicit language list,
  // look for object-form text in the second language as langsOf does.
  if (source && !doc.meta?.langs) {
    const other = langs[0] === 'ar' ? 'en' : 'ar';
    const pending = [doc];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== 'object') continue;
      const keys = Object.keys(item);
      if (typeof item[other] === 'string' && keys.every(key => key === 'ar' || key === 'en')) {
        langs.push(other);
        break;
      }
      for (const key of keys) pending.push(item[key]);
    }
  }
  if (views.length > 60 || flows.length > 40 || langs.length > 2) throw new Error('Oversize inventory');
  const id = item => typeof item === 'string' ? item : item.id;
  return JSON.stringify({
    views: views.filter(view => !view.hidden).map(id), flows: flows.map(id), langs
  });
}

async function show({ view, lang, theme, scenario, pos, layout, expanded }) {
  const vx = window.VX;
  if (lang !== undefined) vx.lang(lang);
  if (theme !== undefined) vx.theme(theme);
  if (view !== undefined && !expanded) vx.go(view);
  await vx.settled();
  // Navigation may mount a new player. Pause it before the measurement pass.
  const player = typeof vx.player === 'function' ? vx.player() : vx.player;
  if (player?.running) player.pause();
  if (scenario !== undefined) vx.scenario(scenario);
  if (pos !== undefined) vx.seek(pos);
  await vx.settled();
  const state = vx.state();
  const match = (view === undefined || state.view === view) && (lang === undefined || state.lang === lang) &&
    (theme === undefined || state.theme === theme) && (pos === undefined || state.position === pos) &&
    (scenario === undefined || state.flow?.scenario === scenario);
  const findings = match && layout ? await vx.selfCheck() : [];
  const shell = document.querySelector('.vx-shell');
  if (shell && match && layout) {
    // The document scrolls vertically. Chapter navigation and view surfaces
    // can scroll independently, but the page and its controls must fit.
    const clipped = [...shell.querySelectorAll('.vx-top, .vx-setup, .vx-rail, .vx-tools, .vx-settings, .vx-chapters, .vx-meter, .vx-transport')]
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1);
    if (document.documentElement.scrollWidth > innerWidth + 1 || clipped.length) {
      findings.push({ type: 'clipped', view, ids: clipped.map(el => el.className), note: 'Story exceeds its column.' });
    }
  }
  return JSON.stringify({ match, findings, errors: vx.errors.length });
}

async function expandGroups(view) {
  const vx = window.VX;
  const source = document.getElementById('vx-doc')?.textContent;
  const definition = source && JSON.parse(source).views?.find(item => item.id === view);
  const groups = definition?.groups ?? [];
  const pending = new Set(groups.filter(group => group.collapsed).map(group => group.id));
  const opened = new Set();
  // Re-query after each toggle. A collapsed parent may hide its children.
  for (let i = 0; i <= 60; i++) {
    let target;
    for (const group of document.querySelectorAll('[data-vx-group]')) {
      const id = group.dataset.vxGroup;
      const toggle = group.querySelector('[aria-expanded], [data-vx-action]') ?? group;
      const expanded = toggle.getAttribute('aria-expanded') ?? group.getAttribute('aria-expanded');
      if (expanded === 'true') pending.delete(id);
      if (expanded === 'false' || pending.has(id)) {
        if (opened.has(id)) throw new Error('Group stayed collapsed');
        opened.add(id);
        pending.delete(id);
        target = toggle;
        break;
      }
    }
    if (!target) return JSON.stringify({ graph: definition?.type === 'graph' || opened.size > 0, missing: pending.size });
    if (target.click) target.click();
    else target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await vx.settled();
  }
  throw new Error('Too many groups');
}

async function exercise(view) {
  const vx = window.VX;
  const playerOf = () => typeof vx.player === 'function' ? vx.player() : vx.player;
  class StepTimeout extends Error {}
  async function bounded(operation, name) {
    let timer;
    try {
      return await Promise.race([operation, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new StepTimeout(name + ' exceeded 5 seconds.')), 5000);
      })]);
    } finally {
      clearTimeout(timer);
    }
  }
  function settle() {
    const player = playerOf();
    if (player?.running) player.pause?.();
    return bounded(vx.settled(), 'Settling the view');
  }
  const source = document.getElementById('vx-doc')?.textContent;
  const doc = source ? JSON.parse(source) : {};
  const definition = doc.views?.find(item => item.id === view) ?? {};
  const findings = [];
  const tested = new Set();
  function issue(type, note, ids = []) {
    if (findings.length < 128) findings.push({ type, view, ids, note });
  }
  function snapshot(state = vx.state()) {
    if (state.view !== view || (state.count != null &&
        (!Number.isInteger(state.count) || state.count < 0 || state.count > 5000 ||
         !Number.isInteger(state.position) || state.position < -1 || state.position >= state.count))) {
      throw new Error('Invalid state');
    }
    // Compare complete snapshots independently of property insertion order.
    const value = JSON.stringify(state, (_, item) => {
      if (typeof item === 'number' && !Number.isFinite(item)) throw new Error('Invalid number');
      if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
    });
    if (value.length > 2000000) throw new Error('Oversize state');
    return value;
  }
  function setInputs(inputs, values = {}) {
    for (const input of inputs) {
      vx.input(input.id, Object.hasOwn(values, input.id) ? values[input.id] : input.value);
    }
  }
  function playback() {
    const count = vx.state().count;
    if (!Number.isInteger(count) || count < 0 || count > 5000) throw new Error('Invalid beat count');
    const states = [];
    let size = 0;
    function verify(i) {
      if (vx.state().position !== i || snapshot() !== states[i + 1]) {
        issue('playback', 'Playback differs from seek at position ' + i);
      }
    }
    for (let i = -1; i < count; i++) {
      vx.seek(i);
      if (vx.state().position !== i) issue('playback', 'Seek did not reach position ' + i);
      // Inspect the camera chosen by the story before probing manual controls
      // such as Fit all. Instant motion has already reached its destination.
      if (definition.type === 'graph' && i >= 0) {
        for (const finding of vx.selfCheck()) {
          if (finding.type === 'tiny') issue('tiny', finding.note + ' at position ' + i, finding.ids);
        }
      }
      const state = snapshot();
      size += state.length;
      if (size > 32000000) throw new Error('Oversize playback');
      states.push(state);
    }
    vx.seek(-1);
    verify(-1);
    for (let i = 0; i < count; i++) {
      vx.next();
      verify(i);
    }
    vx.seek(count - 1);
    verify(count - 1);
    for (let i = count - 2; i >= -1; i--) {
      vx.prev();
      verify(i);
    }
  }
  async function flowPass(cursor) {
    const flow = doc.flows?.[cursor.id] ?? vx.flows().find(item => item.id === cursor.id);
    const inputs = flow?.inputs ?? [];
    const scenarios = flow?.scenarios ?? [{ id: cursor.scenario }];
    const current = () => [vx.state().flow, ...vx.state().panes ?? []].find(item => item?.key === cursor.key);
    setInputs(inputs);
    await settle();
    if (vx.state().count > 300) issue('long-flow', 'Default inputs produce more than 300 positions.', [cursor.id]);
    playback();
    if (cursor.pick === 'fixed') {
      const selected = scenarios.find(scenario => scenario.id === cursor.scenario);
      if (selected?.given) {
        setInputs(inputs, selected.given);
        await settle();
        playback();
      }
      if (scenarios.length === 1) tested.add(cursor.id);
      return;
    }
    const initial = current().scenario;
    for (const scenario of scenarios) {
      setInputs(inputs, scenario.given);
      vx.scenario(scenario.id);
      await settle();
      if (current().scenario !== scenario.id) issue('scenario', 'Could not select scenario.', [scenario.id]);
      playback();
    }
    vx.scenario(initial);
    const middle = Math.floor((vx.state().count - 1) / 2);
    vx.seek(middle);
    for (const scenario of scenarios) vx.scenario(scenario.id);
    vx.scenario(initial);
    await settle();
    if (current().scenario !== initial) issue('scenario', 'Could not restore scenario.', [initial]);
    const start = snapshot();
    const n = vx.state().count - 1 - vx.state().position;
    for (let i = 0; i < n; i++) vx.next();
    for (let i = 0; i < n; i++) vx.prev();
    if (snapshot() !== start) issue('playback', 'Forward and reverse playback did not restore the state.');
    tested.add(cursor.id);
  }
  async function inputPass(input) {
    const values = [];
    if (input.type === 'toggle') values.push(false, true);
    if (input.type === 'text') values.push('', 'x'.repeat(Math.min(input.maxLength ?? 200, 2000)));
    if (input.type === 'list') values.push([], Array(Math.min(input.maxItems ?? 24, 200)).fill(
      input.itemType === 'string' ? 'x' : input.min ?? input.max ?? 0));
    for (const bound of [input.min, input.max]) {
      if (bound !== undefined) values.push(input.type === 'list' ? [bound] : bound);
    }
    for (const option of input.options ?? []) values.push(option.value);
    for (const value of values) {
      vx.input(input.id, value);
      await settle();
      snapshot();
    }
    const before = snapshot();
    vx.input(input.id, null);
    await settle();
    if (snapshot() !== before) issue('input', 'An invalid draft changed the state.', [input.id]);
    vx.input(input.id, input.value);
    await settle();
  }
  async function simulation() {
    for (const preset of [null, ...definition.presets ?? []]) {
      setInputs(definition.params ?? [], preset?.values);
      await settle();
      const player = playerOf();
      if (player?.reset) await bounded(player.reset(), 'Simulation reset');
      else vx.restart();
      await settle();
      const step = player?.step?.bind(player) ?? vx.step?.bind(vx);
      if (!step) {
        issue('simulation', 'The continuous player does not expose step().');
        return;
      }
      for (let i = 0; i < 60; i++) {
        // The promise resolves after the validated reply has been drawn.
        const frame = await bounded(step(), 'Simulation step ' + (i + 1));
        if (!frame) await settle();
        const state = vx.state();
        const values = frame?.readouts ?? player?.value?.readouts ?? player?.readouts ??
          state.readouts ?? state.simulation?.readouts ?? {};
        for (const readout of definition.readouts ?? []) {
          if (!Number.isFinite(values[readout.id])) {
            issue('simulation', 'Missing or non-finite readout.', [readout.id]);
            return;
          }
        }
        snapshot(state);
      }
    }
  }
  async function controls() {
    const enabled = el => el.getClientRects().length && getComputedStyle(el).visibility === 'visible' &&
      !el.matches(':disabled') && !el.closest('[inert], [aria-disabled="true"]');
    const actions = () => [...document.querySelectorAll('[data-vx-action]')];
    // Include disabled siblings in the ordinal. Rebuilding a chapter or disabling
    // a neighbour must not redirect a probe to a different control.
    const initial = actions();
    const probes = initial.filter(enabled);
    const inCard = el => !!el.closest('[data-vx-card]');
    if (probes.length > 20000 || probes.filter(el => !inCard(el)).length > 1000) throw new Error('Too many controls');
    // Previous is initially enabled on a started path. Restart disables it.
    const previous = el => el.dataset.vxAction === 'prev';
    probes.sort((a, b) => Number(previous(b)) - Number(previous(a)) || Number(inCard(a)) - Number(inCard(b)));

    function live(original) {
      if (original.isConnected) return original;
      const { vxAction, vxScenario, vxInput, vxKey, vxTarget } = original.dataset;
      const card = original.closest('[data-vx-card]')?.dataset.vxCard;
      const same = el => el.localName === original.localName && el.dataset.vxAction === vxAction &&
        el.dataset.vxScenario === vxScenario && el.dataset.vxInput === vxInput && el.dataset.vxKey === vxKey &&
        el.dataset.vxTarget === vxTarget && el.closest('[data-vx-card]')?.dataset.vxCard === card;
      const index = initial.filter(same).indexOf(original);
      return actions().filter(same)[index];
    }

    // These actions only pause at their current target. Still activate them
    // and check for errors, even when a paused page should stay unchanged.
    function pauseOnly(el, state) {
      const { vxAction, vxScenario } = el.dataset;
      if (state.playing) return false;
      if (vxAction === 'read') return state.position === Number(el.dataset.vxBeat);
      if (vxAction === 'scenario') {
        if (state.flow && vxScenario !== undefined) return vxScenario === state.flow.scenario;
        return el.getAttribute('aria-pressed') === 'true';
      }
      if (vxAction === 'prev' || vxAction === 'restart') {
        const min = state.flow || state.panes ? -1 : 0;
        return state.position === min;
      }
      return false;
    }

    // Set the native value before observing the application's response. A
    // synthetic click alone cannot pick an option or drag the scrubber.
    function prepare(el) {
      if (el.matches('select')) {
        const option = [...el.options].find(item => item.value !== el.value &&
          !item.matches(':disabled') && !item.closest('[hidden]'));
        if (!option) return false;
        el.selectedIndex = option.index;
      } else if (el.matches('input[type="number"]')) {
        const value = el.value;
        el.stepUp();
        if (el.value === value) el.stepDown();
        if (el.value === value) return false;
      } else if (el.matches('input[type="text"]')) {
        el.value = el.value === '1' ? '2' : '1';
      } else if (el.matches('input[type="range"]')) {
        const value = el.value;
        el.value = el.max || '100';
        if (el.value === value) el.value = el.min || '0';
        if (el.value === value) return false;
      }
      return true;
    }

    for (const original of probes) {
      if (vx.state().view !== view) {
        vx.go(view);
        await settle();
      }
      // Progressive sequence rows disappear when an earlier row is sought.
      // Expose the target from a different beat, including parallel rows.
      const seek = original.dataset.vxAction === 'seek';
      // A scenario change can put a step with the same id on another beat.
      const current = live(original);
      const anchor = seek && (current ?? original).closest('.vx-seq-row[data-vx-beat], [data-vx-stage][data-vx-beat]');
      const beat = anchor ? Number(anchor.dataset.vxBeat) : null;
      const row = anchor && anchor.matches('.vx-seq-row');
      if (current ? !enabled(current) : !row) continue;
      if (row) {
        const { position, count } = vx.state();
        const start = beat < count - 1 ? beat + 1 : definition.reveal === 'all' ? beat - 1 : beat;
        if (position <= beat && position !== start) {
          vx.seek(start);
          await settle();
        }
      } else if (anchor && vx.state().position === beat) {
        // Parallel payloads share a beat. Start each probe one beat earlier.
        vx.seek(beat - 1);
        await settle();
      }
      const el = live(original);
      if (!el || !enabled(el)) continue;
      const name = el.dataset.vxAction;
      // Give Fit some displacement to undo even on a freshly mounted graph.
      const graph = (name === 'fit' || name === 'graph-fit') &&
        (el.closest('.vg-stage') ?? document.querySelector('.vx-stage .vg-stage'));
      const transform = () => graph.querySelector('.vg-world:not([inert])')?.style.transform;
      if (graph) graph.dispatchEvent(new WheelEvent('wheel', { deltaY: 37, cancelable: true }));
      const displaced = graph && transform();
      const state = vx.state();
      const expectChange = !pauseOnly(el, state) && !(row && state.position === beat && !state.playing);
      const before = snapshot(state);
      const errors = vx.errors.length;
      if (!prepare(el)) continue;
      const target = name === 'read' ? Number(el.dataset.vxBeat) :
        seek && el.matches('input[type="range"]') ? el.valueAsNumber : beat;
      const focus = document.activeElement, offset = scrollY;
      let changed = false;
      let failed = false;
      const failure = () => { failed = true; };
      const observer = new MutationObserver(() => { changed = true; });
      observer.observe(document, { childList: true, attributes: true, characterData: true, subtree: true });
      window.addEventListener('error', failure, true);
      window.addEventListener('unhandledrejection', failure);
      try {
        if (el.matches('select, input[type="range"], input[type="number"], input[type="text"]')) {
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (el.click) el.click();
        else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        if (name === 'play' && definition.type === 'simulation' && !playerOf()?.running) failed = true;
        // Card seeks and endpoint selections commit synchronously. Flush the
        // mutation observer without waiting two display frames per card.
        if (name === 'read' || name === 'endpoint') await Promise.resolve();
        else await settle();
      } catch (error) {
        if (error instanceof StepTimeout) throw error;
        failed = true;
      } finally {
        observer.disconnect();
        window.removeEventListener('error', failure, true);
        window.removeEventListener('unhandledrejection', failure);
      }
      const after = vx.state();
      const picked = name === 'start-pick' && (document.activeElement !== focus || scrollY !== offset);
      const selected = name === 'copy-path' && document.getSelection()?.toString() === el.previousElementSibling?.textContent;
      const chapter = name === 'view' && el.closest('.vx-chapters') && el.dataset.vxTarget;
      if (failed || vx.errors.length !== errors || (target !== null && after.position !== target) ||
          (chapter && after.view !== chapter) ||
          (seek && el.matches('.vx-time-axis') && after.position === state.position) ||
          (graph && transform() === displaced) ||
          (expectChange && !changed && !selected && !picked && after.view === view && snapshot(after) === before)) {
        issue('dead-control', 'Action failed or had no effect.', [name]);
      }
      if (after.tour && !state.tour) vx.tour(false);
      if (after.playing && !state.playing) vx.pause();
      document.querySelector('.vx-dialog[open] [data-vx-action="close"]')?.click();
      document.querySelector('.vx-details:not([hidden]) [data-vx-action="close-details"]')?.click();
      // A prediction pauses Next before a decision but never pauses Seek.
      // Restore the preference after probing it, before testing another view.
      if (name === 'predict' && after.predict?.on !== state.predict?.on) {
        live(original)?.click();
        await settle();
      }
    }
  }

  async function run() {
    vx.go(view);
    await settle();
    const initial = vx.state();
    snapshot();
    if (!initial.flow && !initial.panes?.length && initial.count > 300) {
      issue('long-flow', 'Default inputs produce more than 300 positions.');
    }
    const inputs = new Map();
    for (const input of definition.params ?? definition.inputs ?? []) inputs.set(input.id, input);
    if (definition.type === 'simulation') await simulation();
    if (definition.type === 'algorithm' && definition.tracer) {
      setInputs(definition.inputs ?? []);
      await settle();
      if (!(vx.state().count > 0)) issue('tracer', 'No frames from the default tracer inputs.');
    }
    for (const cursor of [initial.flow, ...initial.panes ?? []]) {
      if (!cursor) continue;
      await flowPass(cursor);
      for (const input of doc.flows?.[cursor.id]?.inputs ?? []) inputs.set(input.id, input);
    }
    for (const input of inputs.values()) await inputPass(input);
    await controls();
  }
  try {
    await run();
  } catch (error) {
    if (!(error instanceof StepTimeout)) throw error;
    issue('timeout', error.message);
  }
  return JSON.stringify({ findings, tested: [...tested], errors: vx.errors.length });
}

function finding(report, type, view = '', note = '', ids = []) {
  if (type === 'worker-error') note = note.slice(0, 200) || 'error WorkerError';
  report.status = 'failed';
  report.reason ??= type;
  if (report.findings.length < maxFindings) report.findings.push({ type, view, ids, note });
}

async function read(page, fn, ...args) {
  const raw = await page.evaluate(fn, ...args);
  if (typeof raw !== 'string' || raw.length > 262144) throw new Error('Invalid page response');
  const result = JSON.parse(raw);
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid page response');
  return result;
}

function inventory({ views, flows, langs }) {
  function valid(list, max, check) {
    return Array.isArray(list) && list.length <= max && list.every(check) && new Set(list).size === list.length;
  }
  if (!valid(views, 60, isId) || !views.length || !valid(flows, 40, isId) ||
      !valid(langs, 2, lang => lang === 'ar' || lang === 'en') || !langs.length) {
    throw new Error('Invalid inventory');
  }
  return { views, flows, langs };
}

async function collect(page, report, result, view, playback = false) {
  if (result.errors !== 0) {
    const { workers, other } = await read(page, () => {
      const errors = window.VX.errors;
      const workers = errors.filter(e => e?.source === 'worker');
      return JSON.stringify({ other: errors.length !== workers.length,
        workers: workers.slice(0, 128).map(e => ({
          view: String(e.view ?? '').slice(0, 128), note: String(e.code ?? '').slice(0, 200)
        })) });
    });
    for (const item of workers) {
      const owner = isId(item.view) ? item.view : view;
      const note = clean(item.note) || 'error WorkerError';
      if (!report.findings.some(f => f.type === 'worker-error' && f.view === owner && f.note === note)) {
        finding(report, 'worker-error', owner, note);
      }
    }
    if (other || !workers.length) finding(report, 'vx-error', view, 'VX.errors is not empty.');
  }
  if (!playback && result.match !== true) finding(report, 'state', view, 'Requested state was not reached.');
  if (!Array.isArray(result.findings) || result.findings.length > maxFindings) throw new Error('Invalid findings');
  for (const item of result.findings) {
    if (typeof item?.type !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(item.type) ||
        !Array.isArray(item.ids) || item.ids.length > 200) throw new Error('Invalid finding');
    if (playback && item.type === 'long-flow') {
      const warning = 'Warning in ' + view + ': ' + clean(item.note);
      if (report.notes.length < maxFindings && !report.notes.includes(warning)) report.notes.push(warning);
    } else {
      finding(report, item.type, view, clean(item.note), item.ids.map(clean));
    }
  }
}

function captureIncidents(page, report) {
  for (const { url } of page.externalRequests) {
    finding(report, 'external-request', '', clean(url.split(/[?#]/, 1)[0]));
  }
  if (page.externalRequests.length) page.guards.incidents.delete('external-request');
  page.externalRequests.length = 0;
  for (const incident of page.guards.incidents) {
    if (incident.type === 'worker-error') {
      finding(report, incident.type, incident.view ?? page.guards.view, clean(incident.note));
    } else finding(report, incident);
  }
  page.guards.incidents.clear();
}

async function savePng(page, path, report, signal) {
  const png = await page.screenshot({});
  signal.throwIfAborted();
  const blocked = page.guards.incidents.size > 0;
  captureIncidents(page, report);
  if (blocked) return;
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Invalid screenshot');
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (entry && !entry.isFile()) throw new Error('Unsafe PNG destination');
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeAtomic(path, png);
  report.screenshots.push(path);
}

async function checkViews(page, report, shots, signal) {
  const { views, flows, langs } = inventory(await read(page, catalog));
  const pending = new Set(flows);
  for (const view of views) {
    page.guards.view = view;
    async function layouts(expanded) {
      for (const lang of langs) {
        for (const theme of ['light', 'dark']) {
          const result = await read(page, show, { view, lang, theme, layout: true, expanded });
          await collect(page, report, result, view);
          if (shots && !expanded && theme === 'light' && result.match) {
            await savePng(page, join(shots, view + '-' + lang + '.png'), report, signal);
          }
        }
      }
    }
    await layouts(false);
    const { graph, missing } = await read(page, expandGroups, view);
    if (typeof graph !== 'boolean' || missing !== 0) finding(report, 'group', view, 'Not all groups could be expanded.');
    if (graph) await layouts(true);
  }
  for (const view of views) {
    page.guards.view = view;
    const result = await read(page, exercise, view);
    await collect(page, report, result, view, true);
    if (!Array.isArray(result.tested) || result.tested.length > 40 || !result.tested.every(isId)) {
      throw new Error('Invalid flows');
    }
    for (const id of result.tested) pending.delete(id);
  }
  for (const id of pending) finding(report, 'flow', '', 'Flow could not be exercised fully.', [id]);
}

async function visit(browser, file, viewport, options, report, signal) {
  const page = await browser.newPage({
    ...viewport, guarded: true, reducedMotion: true, colorScheme: options.theme ?? 'light',
    evaluationTimeoutMs: Math.min(15, options.timeout ?? 120) * 1000
  });
  try {
    await page.goto(file);
    let ready = true;
    try {
      await page.waitFor(`(async () => {
        if (typeof window.VX?.ready?.then !== 'function') return false;
        await window.VX.ready;
        return true;
      })()`, { timeoutMs: 10000 });
    } catch {
      ready = false;
    }
    // The first worker can attach during mount, before VX is published.
    const initial = await page.evaluate(() => window.VX?.state?.()?.view ??
      document.querySelector('[data-vx-view]')?.dataset.vxView);
    if (isId(initial)) page.guards.view = initial;
    if (!ready) {
      captureIncidents(page, report);
      finding(report, 'ready', '', 'VX.ready did not resolve within 10 seconds.');
      return;
    }
    if (page.guards.incidents.size) return;
    if (options.out) {
      const { view, lang, theme, scenario, pos } = options;
      if (view) page.guards.view = view;
      await page.evaluate(() => { window.VX.configure({ motion: 'instant' }); });
      await collect(page, report, await read(page, show, { view, lang, theme, scenario, pos }), page.guards.view);
      if (report.status === 'passed') await savePng(page, resolve(options.out), report, signal);
    } else {
      await checkViews(page, report, viewport.mobile ? null : options.shots, signal);
    }
  } catch (error) {
    if (!error.message.startsWith('Runtime.evaluate: timeout')) throw error;
    finding(report, 'timeout', page.guards.view, 'View evaluation exceeded its time limit.');
  } finally {
    await page.close().catch(() => {
      if (!signal.aborted) finding(report, 'page-error', '', 'Browser disconnected while closing the page.');
    });
    captureIncidents(page, report);
  }
}

function shotViewport({ size, mobile = false }) {
  if (size === undefined) return mobile ? phone : desktop;
  const match = /^(\d+)x(\d+)$/i.exec(size);
  const width = Number(match?.[1]);
  const height = Number(match?.[2]);
  if (!width || !height || width > 8192 || height > 8192 || width * height > 16000000) {
    throw new UsageError('Invalid --size.', 'Use WxH up to 8192 per side and 16 million pixels.');
  }
  return { width, height, mobile };
}

async function run(file, options, viewports) {
  const { timeout = 120 } = options;
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 600) {
    throw new UsageError('Invalid --timeout.', 'Use 1 to 600 seconds.');
  }
  const report = { status: 'passed', reason: null, findings: [], screenshots: [], notes: [] };
  if (process.env.CODEX_SANDBOX !== undefined) return { ...report, status: 'skipped', reason: 'sandboxed' };
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(), timeout * 1000);
  let listener;
  let browser;
  try {
    listener = await proxy(report.notes);
    signal.throwIfAborted();
    browser = await launchBrowser({ extraArgs: listener.args, signal });
    const path = resolve(file);
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
      finding(report, 'file', '', 'Choose an existing HTML file.');
    } else {
      const expired = new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      for (const viewport of viewports) {
        signal.throwIfAborted();
        await Promise.race([visit(browser, path, viewport, options, report, signal), expired]);
      }
    }
  } catch (error) {
    if (error instanceof BrowserUnavailableError && !signal.aborted) {
      report.status = 'skipped';
      report.reason = error.reason;
    } else if (!signal.aborted) {
      // A CDP exception may contain arbitrary text supplied by the page.
      finding(report, 'page-error', '', 'Could not complete the browser operation.');
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      listener?.close();
      clearTimeout(timer);
    }
  }
  if (signal.aborted) {
    report.reason = 'timeout';
    finding(report, 'timeout', '', 'Browser time limit exceeded.');
  }
  return report;
}

/** @param {string} file @param {{shots?:string, mobile?:boolean, timeout?:number}} [options] */
export async function runCheck(file, { shots, mobile, timeout } = {}) {
  return run(file, { shots: shots && resolve(shots), timeout }, mobile ? [desktop, phone] : [desktop]);
}

/**
 * @param {string} file
 * @param {{out:string, view?:string, scenario?:string, pos?:number, lang?:string, theme?:string,
 *          size?:string, mobile?:boolean, timeout?:number}} options
 */
export async function runShot(file, options = {}) {
  const { out, view, scenario, pos, lang, theme } = options;
  if (typeof out !== 'string' || !/\.png$/i.test(out)) throw new UsageError('Use --out with a PNG file name.');
  if ((view !== undefined && !isId(view)) || (scenario !== undefined && !isId(scenario)) ||
      (pos !== undefined && (!Number.isSafeInteger(pos) || pos < -1)) ||
      (lang !== undefined && !['ar', 'en'].includes(lang)) ||
      (theme !== undefined && !['light', 'dark'].includes(theme))) throw new UsageError('Invalid screenshot state.');
  return run(file, options, [shotViewport(options)]);
}
