import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalize } from '../../engine/src/shared/normalize.js';
import { SCHEMAS } from '../../scripts/lib/schemas.mjs';

const control = name => '[data-vx-action="' + name + '"]';
const state = page => page.evaluate(() => VX.state());
const booted = 'Boolean(globalThis.VX)';
const settle = page => page.evaluate(async () => { await VX.ready; await VX.settled(); });

async function open(env, name, options = {}) {
  // The page assembler is delivered separately. Keep other suites discoverable
  // before it lands, but require it whenever a shell case actually runs.
  const { assemblePage } = await import('../../scripts/lib/page.mjs');
  const raw = JSON.parse(readFileSync(join(env.repoRoot, 'examples/flow-notes.vx.json'), 'utf8'));
  if (options.manual) delete raw.flows.booking.scenarios[2].given;
  const doc = normalize(raw, SCHEMAS);
  doc.rendered = { docId: '0123456789abcdef', created: '2026-01-01T00:00:00Z',
    generator: 'visual-explain 0.1.0', sources: {} };
  if (options.invalid) doc.views[0].level = 6;
  const { html } = await assemblePage({ doc, rootDir: env.repoRoot, embedFont: false });
  const path = join(env.outDir, 'shell-' + name + '.html');
  writeFileSync(path, html);
  const page = await env.newPage(options.mobile ? { width: 390, height: 844, mobile: true } : {});
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    globalThis.violations = [];
    document.addEventListener('securitypolicyviolation', event => violations.push(event.violatedDirective));
  ` });
  const url = pathToFileURL(path);
  url.hash = options.hash ?? '';
  await page.goto(url.href, { waitFor: options.invalid ? 'document.querySelector("[data-vx-error=document]")' : booted });
  if (!options.invalid) await settle(page);
  return page;
}

async function clean(page, assert) {
  assert.deepEqual(page.errors, []);
  assert.deepEqual(await page.evaluate(() => globalThis.violations), []);
  assert.deepEqual(await page.evaluate(() => globalThis.VX?.errors ?? []), []);
}

async function physicalRestart(page) {
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    code: 'KeyR', key: 'ق', bubbles: true, cancelable: true
  })));
}

export const tests = [
  {
    name: 'shell file boot, transport controls and physical keys',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'transport');
      assert.deepEqual(await page.evaluate(() => [
        location.protocol, Boolean(document.querySelector('#vx-root > p')), document.documentElement.dir
      ]), ['file:', false, 'rtl']);
      assert.equal((await state(page)).position, -1);
      await page.click(control('next'));
      assert.equal((await state(page)).position, 0);
      await page.click(control('prev'));
      assert.equal((await state(page)).position, -1);
      await page.click('[data-vx-playback] ' + control('steps'));
      await page.click('[data-vx-action="seek-step"][data-vx-step="2"]');
      assert.equal((await state(page)).position, 2);
      await page.click(control('restart'));
      assert.equal((await state(page)).position, -1);
      await page.click(control('play'));
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await page.click(control('pause'));
      assert.equal((await state(page)).playing, false);
      await page.evaluate(() => document.activeElement.blur());
      await page.press('ArrowRight');
      assert.equal((await state(page)).position, 1);
      await page.press('ArrowLeft');
      assert.equal((await state(page)).position, 0);
      await page.press('r');
      assert.equal((await state(page)).position, -1);
      await page.press('Space');
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await page.press('Space');
      assert.equal((await state(page)).playing, false);
      await physicalRestart(page);
      assert.equal((await state(page)).position, -1);
      await page.evaluate(() => document.querySelector('[data-vx-action="seek"]').focus());
      await page.press('ArrowRight');
      await page.waitFor('VX.state().position === 0');
      await page.click(control('inputs'));
      await page.click('[data-vx-input="seats"]');
      await physicalRestart(page);
      assert.equal((await state(page)).position, 0);
      await clean(page, assert);
    }
  },
  {
    name: 'shell exact seek, forward and backward state for every position',
    async run(env) {
      const page = await open(env, 'exact', { hash: 'motion=instant' });
      const { forward, backward, direct } = await page.evaluate(() => {
        VX.configure({ motion: 'instant' });
        const { count } = VX.state();
        const direct = Array.from({ length: count + 1 }, (_, i) => VX.seek(i - 1));
        const forward = [VX.restart()];
        for (let i = 0; i < count; i++) forward.push(VX.next());
        const backward = [VX.state()];
        for (let i = 0; i < count; i++) backward.unshift(VX.prev());
        return { forward, backward, direct };
      });
      env.assert.equal(direct.length, 5);
      env.assert.deepEqual(forward, direct);
      env.assert.deepEqual(backward, direct);
      await clean(page, env.assert);
    }
  },
  {
    name: 'shell input edit lands at the shared prefix, manual choice and Follow inputs',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'inputs', { manual: true, hash: 'lang=en' });
      await page.evaluate(() => VX.seek(3));
      await page.click(control('inputs'));
      await page.evaluate(() => {
        const field = document.querySelector('[data-vx-input="seats"]');
        field.focus();
        field.value = '0';
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitFor('VX.state().flow.scenario === "empty"');
      const edited = await state(page);
      assert.equal(edited.position, 1);
      assert.equal(edited.flow.fork, 2);
      assert.match(await page.evaluate(() => document.querySelector('[data-vx-why]').textContent), /Scenario: Empty request/);
      assert.match(await page.evaluate(() => document.querySelector('[data-vx-caption]').textContent), /after step 2/);
      await page.click(control('inputs'));
      await page.click('[data-vx-action="scenario"][data-vx-scenario="down"]');
      assert.equal((await state(page)).flow.pick, 'manual');
      assert.match(await page.evaluate(() => document.querySelector('[data-vx-why]').textContent), /Picked by hand/);
      await page.click(control('follow'));
      assert.equal((await state(page)).flow.scenario, 'ok');
      assert.equal((await state(page)).flow.pick, 'auto');
      await clean(page, assert);
    }
  },
  {
    name: 'shell language, theme storage and deep link restoration',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'preferences');
      await page.click(control('lang'));
      await page.click(control('more'));
      await page.click(control('theme'));
      const presentation = () => page.evaluate(() => [
        document.documentElement.lang, document.documentElement.dir, document.documentElement.dataset.theme,
        document.querySelector('[data-vx-view] h2 [lang="en"]:not([aria-hidden])').textContent
      ]);
      assert.deepEqual(await presentation(), ['en', 'ltr', 'light', 'How booking works']);
      await clean(page, assert);
      await page.waitFor('location.hash.includes("lang=en") && location.hash.includes("theme=light")');
      await page.evaluate(() => history.replaceState(null, '', location.href.split('#')[0]));
      await page.navigate('Page.reload', {}, 15000, booted);
      await settle(page);
      assert.deepEqual(await presentation(), ['en', 'ltr', 'light', 'How booking works']);
      await page.evaluate(() => {
        VX.go('errors');
        VX.input('seats', 5);
        VX.scenario('down');
        VX.seek(2);
      });
      await page.waitFor('location.hash.includes("sc=down") && location.hash.includes("i=2") && location.hash.includes("in=")');
      const link = await page.evaluate(() => location.hash);
      await page.navigate('Page.reload', {}, 15000, booted);
      await settle(page);
      const restored = await state(page);
      assert.equal(restored.view, 'errors');
      assert.equal(restored.position, 2);
      assert.deepEqual(restored.flow.inputs, { seats: 5, offline: true });
      assert.equal(restored.flow.scenario, 'down');
      assert.equal(await page.evaluate(() => location.hash), link);
      await clean(page, assert);
    }
  },
  {
    name: 'shell phone dock fits at 390 by 844',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'phone', { mobile: true });
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.body.scrollWidth <= innerWidth && innerWidth === 390 && innerHeight === 844);
      assert.ok(await fits());
      await page.click(control('next'));
      assert.equal((await state(page)).position, 0);
      await page.click(control('prev'));
      await page.click(control('play'));
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await page.click(control('options'));
      assert.equal((await state(page)).playing, true);
      await page.click(control('restart'));
      assert.equal((await state(page)).position, -1);
      assert.ok(await fits());
      await clean(page, assert);
    }
  },
  {
    name: 'shell invalid document lists the finding code and JSON path',
    async run(env) {
      const page = await open(env, 'invalid', { invalid: true });
      const message = await page.evaluate(() => document.querySelector('[data-vx-error="document"]').textContent);
      env.assert.match(message, /E005/);
      env.assert.match(message, /views\[0\]\.level/);
      env.assert.equal(await page.evaluate(() => Boolean(globalThis.VX)), false);
      await clean(page, env.assert);
    }
  }
];
