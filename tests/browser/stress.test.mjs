import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { MAX_NODES, MAX_STEPS } from '../../engine/src/shared/caps.js';
import { render } from '../../scripts/lib/render.mjs';
import { arabicGraph, graph, hostileText, largeDiff, largeJson, rejectedText, sequence, shell }
  from '../fixtures/stress/documents.mjs';
import { workers } from '../fixtures/stress/workers.mjs';

const readyMs = 10_000;
const action = name => '[data-vx-action="' + name + '"]';

async function build(dir, doc, { worker, refusals, context }, assert) {
  const spec = join(dir, 'stress.vx.json');
  const out = join(dir, 'stress.html');
  const root = join(dir, 'repo');
  mkdirSync(root);
  if (context) {
    writeFileSync(join(root, 'context.txt'), 'private context ' + homedir() + ' login ' + userInfo().username);
  }
  for (const [bad, code] of refusals?.() ?? []) {
    writeFileSync(spec, JSON.stringify(bad));
    await assert.rejects(render(spec, { out }), { code });
  }
  writeFileSync(spec, JSON.stringify(doc));
  if (worker) {
    const file = join(dir, 'author.js');
    if (worker.probe) {
      writeFileSync(file, worker.probe + '\n' + worker.code);
      await assert.rejects(render(spec, { out }), { code: 'E101' });
    }
    writeFileSync(file, worker.code);
  }
  return render(spec, { out, root });
}

// Runs before either executable page script. Observe messages before the host
// can discard replies with an unknown type or session.
function observe({ hostile, worker, probe, policyProbe }) {
  globalThis.violations = [];
  addEventListener('securitypolicyviolation', event => violations.push(event.violatedDirective), true);
  if (hostile) {
    // Catch even an injected node removed again during boot or a view change.
    globalThis.injected = [];
    globalThis.scriptNodes = new Set();
    const selector = 'vx-payload,img,iframe,embed,object,a,area,script[src],[data-pwned],[onmouseover],[onerror]';
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches('script')) scriptNodes.add(node);
          for (const script of node.querySelectorAll('script')) scriptNodes.add(script);
          const found = node.matches(selector) ? node : node.querySelector(selector);
          if (found) injected.push(found.tagName);
        }
        if (/^(on|data-pwned)/i.test(record.attributeName)) injected.push(record.attributeName);
      }
    }).observe(document, { subtree: true, attributes: true, childList: true });
  }
  if (!worker) return;
  globalThis.replies = [];
  globalThis.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({ data }) => {
        if (replies.length < 10) replies.push(data?.t ?? 'unexpected');
      });
    }
  };
  // The CLI refuses these operations by identifier (E101). Supply the test
  // function in the Worker's script only, leaving its hardening and CSP intact.
  globalThis.Blob = class extends Blob {
    constructor(parts, options) {
      // Guarded CDP sessions report console errors in the Worker. Its CSP
      // events need a listener there, before harden() removes addEventListener.
      // Only the two string-compilation probes expect a CSP refusal. Keep
      // reporting script loads, network attempts and unrelated violations.
      const listen = `addEventListener('securitypolicyviolation', e => {
        if (${policyProbe} && (
          e.effectiveDirective === 'script-src' && e.blockedURI === 'eval' ||
          e.effectiveDirective === 'require-trusted-types-for' && e.blockedURI === 'trusted-types-sink'
        )) return;
        console.error(e.violatedDirective);
      });\n`;
      super(options?.type === 'text/javascript' ? [listen, ...parts, '\n', probe ?? ''] : parts, options);
    }
  };
}

function stress(name, generate, exercise, options = {}) {
  const { viewport, hash = 'motion=instant', worker } = options;
  return {
    name: 'stress ' + name,
    async run({ newPage, assert, repoRoot }) {
      const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-stress-')));
      try {
        const doc = generate();
        const receipt = await build(dir, doc, options, assert);
        // Guarded sessions also intercept requests and exceptions in child Workers.
        const page = await newPage({ ...viewport, guarded: Boolean(worker) });
        const watch = { hostile: generate === hostileText, worker: Boolean(worker), probe: worker?.probe,
          policyProbe: worker?.name === 'eval' || worker?.name === 'Function' };
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observe + ')(' + JSON.stringify(watch) + ')' });
        const url = new URL(receipt.url);
        url.hash = hash;
        const start = performance.now();
        await page.goto(url.href, { timeoutMs: readyMs, waitFor: 'globalThis.VX?.ready.then(() => true)' });
        const elapsed = performance.now() - start;
        assert.ok(elapsed <= readyMs, 'VX.ready took ' + elapsed + ' ms');

        const findings = [];
        async function settle() {
          const issues = await page.evaluate(async () => {
            await VX.settled();
            return VX.selfCheck();
          });
          findings.push(...issues);
        }
        await settle();
        let failure;
        try {
          await exercise({ page, assert, settle, receipt, dir, repoRoot, doc, worker });
        } catch (error) {
          failure = error;
        }
        await settle();
        assert.deepEqual(page.errors, []);
        assert.deepEqual(page.externalRequests, []);
        assert.deepEqual([...(page.guards?.incidents ?? [])], []);
        assert.deepEqual(await page.evaluate(() => violations), []);
        const errors = await page.evaluate(() => VX.errors);
        assert.deepEqual(errors.filter(e => !worker || e.source !== 'worker' || e.path !== 'author.js'), []);
        if (failure) throw failure;
        assert.deepEqual(findings, []);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  };
}

async function checkScripts({ page, assert }) {
  const result = await page.evaluate(() => {
    const scripts = [...document.scripts];
    const executable = scripts.filter(el => {
      const type = el.type.trim().toLowerCase();
      return !type || type === 'module' || /^(application|text)\/(x-)?(java|ecma)script$/.test(type);
    });
    return {
      total: scripts.length, observed: scriptNodes.size, executable: executable.length,
      data: Object.fromEntries(scripts.filter(el => !executable.includes(el)).map(el => [el.id, el.type])),
      injected, pwned: typeof globalThis.__pwned
    };
  });
  assert.deepEqual(result, {
    total: 4, observed: 4, executable: 2, data: { 'vx-doc': 'application/json', 'vx-worker': 'text/plain' },
    injected: [], pwned: 'undefined'
  });
}

// Centering a sticky player control scrolls the document and seeks a
// different beat. Use its physical hit target, including inside the menu.
async function pressPlayer(page, name) {
  const point = await page.evaluate(selector => {
    const el = document.querySelector(selector);
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    if (!rect.width || !el.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable ' + selector);
    return { x, y };
  }, '[data-vx-playback] ' + action(name));
  await page.click(point);
}

async function inert({ page, assert, settle }) {
  async function inspect() {
    await settle();
    await checkScripts({ page, assert });
    assert.deepEqual(await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('*')) {
        for (const { name, value } of el.attributes) {
          if (/^on/i.test(name) || /^(?:href|src|xlink:href|action|formaction)$/i.test(name) &&
              /^\s*(?:javascript|data):/i.test(value)) bad.push(name);
        }
      }
      return bad;
    }), []);
  }
  await inspect();
  assert.ok(await page.evaluate(() => document.title.includes('<img') &&
    document.querySelector('.vx-notes')?.textContent.includes('w'.repeat(20_000)) &&
    document.querySelector('.vx-json')?.textContent.includes('__pwned')));
  await page.click(action('more'));
  await page.click(action('overview'));
  await page.click(action('glossary'));
  await page.click(action('term'));
  await inspect();
  assert.ok(await page.evaluate(() => document.querySelector('dialog[open]')?.textContent.includes('__pwned')));
  await page.press('Escape');
  await page.evaluate(() => { VX.go('exchange'); VX.next(); });
  await settle();
  await pressPlayer(page, 'options');
  await pressPlayer(page, 'step-details');
  assert.equal(await page.evaluate(() => VX.state().position), 0);
  await inspect();
  assert.ok(await page.evaluate(() => document.querySelector('.vx-details[data-vx-details="step"]:not([hidden])')?.textContent.includes('__pwned')));
  await page.evaluate(() => VX.select('n0'));
  await inspect();
  // Entity selections survive navigation and filter the files in a changes view.
  await page.evaluate(() => { VX.select(null); VX.go('diff'); });
  await inspect();
  await page.waitFor('document.querySelector(".vd-path") && document.querySelector("[data-vx-diff] .vx-code-line")');
  assert.ok(await page.evaluate(() => document.querySelector('.vd-path')?.textContent.includes('<img') &&
    document.querySelector('[data-vx-diff] .vx-code-line')?.textContent.includes('__pwned')));
}

const traceText = '[outside](https://example.org/) [inside](#view:exchange) <b>HTML</b> **bold** `code` {{1 + 1}}';

function hostileTracer() {
  const doc = sequence(2);
  doc.views.unshift({ id: 'hostile', title: 'Trace', type: 'algorithm', level: 1, tracer: { file: 'author.js' } });
  return doc;
}

async function literalTrace({ page, assert }) {
  await page.waitFor('document.querySelector(".vx-step-card[aria-current] .vx-caption p")');
  const result = await page.evaluate(() => {
    const card = document.querySelector('.vx-step-card[aria-current]');
    const caption = card.querySelector('.vx-caption');
    const title = card.querySelector('.vx-step-name');
    const stage = document.querySelector('.vx-algo-body');
    const markup = 'a, button, [data-vx-action], [role=link], [role=button], b, strong, code, mark';
    return {
      title: title.innerText, text: caption.querySelector('p').innerText, stage: stage.innerText,
      markup: [title, caption, stage].some(el => el.querySelector(markup))
    };
  });
  assert.deepEqual(result, { title: traceText, text: traceText, stage: traceText, markup: false });
  await pressPlayer(page, 'steps');
  await page.waitFor('document.querySelector("dialog[open] .vx-step-label")');
  assert.equal(await page.evaluate(() => document.querySelector('dialog[open] .vx-step-label').textContent), traceText);
}

async function exerciseWorker({ page, assert, worker, settle }) {
  const result = await page.evaluate(() => {
    const card = document.querySelector('[data-vx-view="hostile"] [data-vx-error="view"]');
    return { visible: Boolean(card?.getClientRects().length && card.innerText.trim()), errors: VX.errors, replies };
  });
  // Hostile views need not have a player. Exercise an actual next beat on the
  // same page, even if an accepted allocation produced no error card.
  await page.evaluate(() => VX.go('exchange'));
  assert.equal(await page.evaluate(() => VX.state().position), -1);
  assert.equal(await page.evaluate(() => VX.next().position), 0);
  await settle();
  assert.equal(await page.evaluate(() => VX.state().position), 0);
  if (worker.expected === null) return;
  assert.equal(result.visible, true, JSON.stringify(result));
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0].message, worker.expected);
  if (worker.name === 'eval' || worker.name === 'Function') {
    const request = { custom: 'view.render', algorithm: 'trace', simulation: 'sim.init' }[worker.type];
    assert.equal(result.errors[0].code, request + ' WorkerError');
    assert.equal(result.errors[0].view, 'hostile');
    assert.deepEqual(await page.evaluate(() => VX.errors), result.errors);
  }
  const timedOut = /time budget/.test(result.errors[0].message);
  assert.deepEqual(await page.evaluate(() => replies), timedOut ? ['ready'] : ['ready', 'error']);
}

function overLimit(name, generate, path) {
  return {
    name: 'stress refuses ' + name,
    async run({ assert }) {
      const dir = realpathSync(mkdtempSync(join(tmpdir(), 'vx-stress-')));
      try {
        await assert.rejects(build(dir, generate(), {}, assert), { code: 'E006', path });
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  };
}

async function roundTrip({ page, assert, settle }, count) {
  const initial = await page.evaluate(() => VX.state());
  assert.equal(initial.count, count);
  // Flows start before beat zero. Check both the first beat and that initial state.
  const first = await page.evaluate(() => VX.seek(0));
  assert.equal(first.position, 0);
  await settle();
  assert.equal(await page.evaluate(last => VX.seek(last).position, count - 1), count - 1);
  await settle();
  assert.equal(await page.evaluate(() => VX.state().position), count - 1);
  await page.evaluate(pos => VX.seek(pos), first.position);
  await settle();
  assert.deepEqual(await page.evaluate(() => VX.state()), first);
  if (initial.position === -1) {
    await page.evaluate(() => VX.seek(-1));
    await settle();
    assert.deepEqual(await page.evaluate(() => VX.state()), initial);
  }
}

async function longSequence(ctx) {
  const { assert, doc, page, settle } = ctx;
  for (const { id, steps } of doc.flows.requests.scenarios) {
    await page.evaluate(id => { VX.scenario(id); VX.seek(-1); }, id);
    await settle();
    assert.equal(await page.evaluate(() => VX.state().flow.scenario), id);
    await roundTrip(ctx, steps.length);
  }
}

async function nestedGraph(ctx) {
  const { page, doc, assert, settle } = ctx;
  await roundTrip(ctx, 2);
  // The viewer collapses oversized graphs on first fit. Inspect expanded labels too.
  const collapsed = '[data-vx-group][aria-expanded="false"]';
  for (const group of doc.views[0].groups) {
    const toggled = await page.evaluate((selector, id) => {
      const button = [...document.querySelectorAll(selector)].find(el => el.dataset.vxGroup === id);
      button?.click();
      return Boolean(button);
    }, collapsed, group.id);
    if (toggled) await settle();
  }
  assert.equal(await page.evaluate(selector => document.querySelectorAll(selector).length, collapsed), 0);
}

async function diff(ctx) {
  await roundTrip(ctx, 2);
  const { page, assert, settle } = ctx;
  await page.click(action('mode-files'));
  await settle();
  const lines = await page.evaluate(() => {
    const lines = new Set();
    for (let i = 1; i <= 5; i++) {
      document.querySelector('[data-vx-file="file.' + i + '"]').click();
      for (let p = 0; p < 1000; p++) {
        for (const line of document.querySelectorAll('[data-vx-diff] .vx-code-line')) {
          lines.add(line.lastElementChild.textContent);
        }
        const next = document.querySelector('[data-vx-action="diff-next"]:enabled');
        if (!next) break;
        next.click();
      }
    }
    return lines.size;
  });
  assert.equal(lines, 5000);
}

async function motion({ page, assert, settle }) {
  assert.equal(await page.evaluate(() => document.querySelector('#vx-root').dataset.vxMotion), 'instant');
  for (const pos of [0, 1]) {
    assert.equal(await page.evaluate(() => VX.next().position), pos);
    await settle();
    assert.deepEqual(await page.evaluate(() => document.getAnimations()
      .filter(a => a.pending || a.playState === 'running')
      .map(a => a.effect?.target?.outerHTML.slice(0, 120) ?? a.playState)), []);
  }
}

function privatePage() {
  const doc = shell();
  doc.sources.local = { path: 'context.txt' };
  doc.views[0].blocks.push({ t: 'code', ref: 'local' });
  return doc;
}

async function offline({ page, assert, doc, receipt, dir, repoRoot, settle }) {
  assert.equal(await page.evaluate(() => location.protocol), 'file:');
  await page.evaluate(() => { VX.next(); VX.select('api'); });
  await settle();
  // Network reports the file navigation itself. Count even local subresources
  // and repeated navigations, which externalRequests alone would miss.
  assert.deepEqual(page.requests, [{ type: 'Document', url: receipt.url }]);
  const bytes = readFileSync(receipt.html);
  assert.ok(bytes.includes('private context'));
  for (const value of [homedir(), userInfo().username, dir, repoRoot]) {
    assert.equal(bytes.includes(value), false, 'machine identity or path in HTML');
  }

  const allowed = [doc.sources.http.cite.url];
  // Scan the actual file as well as live attributes. Script text can contain
  // literal markup (including SVG namespace strings) and is not an HTML tag.
  const tags = /(<script\b[^>]*>)[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<[^>]+>/gi;
  for (const [tag, script] of bytes.toString().matchAll(tags)) {
    assert.doesNotMatch(script ?? tag, /https?:\/\//i);
  }
  const urls = await page.evaluate(() => [...document.querySelectorAll('*')].flatMap(el =>
    [...el.attributes].filter(a => /https?:\/\//i.test(a.value)).map(a => [el.tagName, a.name, a.value])));
  assert.deepEqual(urls.filter(([tag, name, url]) =>
    tag !== 'A' || name !== 'href' || !allowed.includes(url)), []);
}

const controls = [
  'button', 'a[href]', 'input', 'select', 'textarea', 'summary', '[contenteditable=true]',
  '[data-vx-action]', '[role=button]', '[role=link]', '[role=checkbox]', '[role=radio]', '[role=tab]',
  '[role=switch]', '[role=menuitem]', '[role=slider]', '[role=combobox]', '[role=textbox]', '[role=option]'
].join(',');

async function keyboard({ page, assert }) {
  // Use the browser's computed accessible name, including native labels,
  // aria-labelledby, and controls which are erroneously hidden from the AX tree.
  await page.send('Accessibility.enable');
  const { root } = await page.send('DOM.getDocument');
  // A modal makes the rest of the document inert. Walk the same controls
  // and place both Tab boundaries inside the active focus scope.
  const modal = await page.evaluate(() => !!document.querySelector('dialog[open]'));
  const selector = modal ? 'dialog[open] :is(' + controls + ')' : controls;
  const { nodeIds } = await page.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
  const { nodes } = await page.send('Accessibility.getFullAXTree');
  const named = new Set(nodes.filter(n => !n.ignored && n.name?.value?.trim()).map(n => n.backendDOMNodeId));
  const visible = await page.evaluate(selector => {
    const items = [...document.querySelectorAll(selector)];
    const shown = items.flatMap((el, i) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return [];
      return [{ i, label: (el.dataset.vxAction ?? el.tagName) + ' #' + i, disabled: el.matches(':disabled') }];
    });
    // Boundaries make the end of Tab order observable independently of
    // whether the headless browser wraps or gives focus to browser chrome.
    const dialog = document.querySelector('dialog[open]');
    const boundary = () => {
      const marker = document.createElement(dialog ? 'button' : 'span');
      marker.tabIndex = 0;
      marker.style.position = 'fixed';
      return marker;
    };
    const start = boundary(), end = boundary();
    const scope = dialog ?? document.body;
    scope.prepend(start);
    scope.append(end);
    start.focus();
    globalThis.walk = {
      active() {
        const el = document.activeElement;
        return { end: el === end, index: items.indexOf(el), tab: el.matches('[role=tab]') };
      },
      finish() { start.remove(); end.remove(); }
    };
    return shown;
  }, selector);
  assert.ok(visible.length > 0);
  const unnamed = [];
  for (const { i, label } of visible) {
    const { node } = await page.send('DOM.describeNode', { nodeId: nodeIds[i] });
    if (!named.has(node.backendNodeId)) unnamed.push(label);
  }
  const seen = new Set();
  const limit = await page.evaluate(() => [...document.querySelectorAll('*')].filter(el => el.tabIndex >= 0).length);
  let ended = false;
  for (let i = 0; i <= limit; i++) {
    await page.press('Tab');
    let current = await page.evaluate(() => walk.active());
    if (current.end) { ended = true; break; }
    // Tab groups use roving tabindex. Reach the siblings with actual
    // arrow keys and return to the original tab before moving on.
    const first = current.index;
    seen.add(first);
    for (let j = 0; current.tab && j < visible.length; j++) {
      await page.press('ArrowRight');
      current = await page.evaluate(() => walk.active());
      if (current.index === first) break;
      seen.add(current.index);
    }
  }
  await page.evaluate(() => walk.finish());
  const missed = visible.filter(item => !item.disabled && !seen.has(item.i)).map(item => item.label);
  assert.deepEqual({ ended, unnamed, missed }, { ended: true, unnamed: [], missed: [] });
}

function accessible(lang, width, height) {
  const mobile = width < 700;
  return stress('keyboard and names ' + lang + ' ' + width + 'x' + height, shell, async ctx => {
    const { page, assert, settle } = ctx;
    assert.deepEqual(await page.evaluate(() => [VX.state().lang, innerWidth, innerHeight]), [lang, width, height]);
    await keyboard(ctx);
    await page.evaluate(() => VX.next());
    await page.click('.vx-setup ' + action('inputs'));
    await settle();
    await keyboard(ctx);
  }, { viewport: { width, height, mobile }, hash: 'motion=instant&lang=' + lang });
}

export const tests = [
  stress('hostile text remains inert', hostileText, inert, { refusals: rejectedText }),
  stress('hostile document has exactly two executable scripts', hostileText, checkScripts),
  stress('hostile tracer text stays literal', hostileTracer, literalTrace, { worker: {
    code: `vx.tracer({
      structures: [{ id: 'items', type: 'array' }],
      run(input, t) { t.frame({ event: 'info', text: ${JSON.stringify(traceText)} }); }
    });`
  } }),
  ...Array.from(workers(), worker => stress(worker.type + ' ' + worker.name, () => worker.doc, exerciseWorker, { worker })),
  overLimit('more than ' + MAX_NODES + ' graph nodes', () => graph(MAX_NODES + 1), 'views[0].nodes'),
  stress(MAX_NODES + ' nodes, 500 edges and nested groups', () => graph(MAX_NODES), nestedGraph),
  overLimit('more than ' + MAX_STEPS + ' steps in a scenario', () => sequence(MAX_STEPS + 1),
    'flows.requests.scenarios[0].steps'),
  stress('four ' + MAX_STEPS + '-step scenarios', () => sequence(MAX_STEPS, 4), longSequence),
  stress('5,000 line diff', largeDiff, diff),
  stress('20,000 JSON rows', largeJson, ctx => roundTrip(ctx, 2)),
  stress('Arabic graph with long mixed-direction labels', arabicGraph, async ctx => {
    ctx.assert.ok(ctx.receipt.warnings.some(w => w.code === 'W222' && w.path === 'views[0].nodes'));
    await roundTrip(ctx, 2);
  }),
  stress('offline requests and HTML privacy', privatePage, offline, { hash: '', context: true }),
  stress('reduced motion', () => sequence(3), motion, { viewport: { reducedMotion: true }, hash: '' }),
  stress('instant motion', () => sequence(3), motion),
  ...['ar', 'en'].flatMap(lang => [accessible(lang, 1440, 900), accessible(lang, 390, 844)])
];
