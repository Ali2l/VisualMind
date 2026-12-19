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
  const { assemblePage } = await import('../../scripts/lib/page.mjs');
  const raw = JSON.parse(readFileSync(join(env.repoRoot, 'examples/flow-notes.vx.json'), 'utf8'));
  if (options.manual) delete raw.flows.booking.scenarios[2].given;
  if (options.guided) {
    raw.flows.booking.inputs[1].target = 'db';
    raw.tour.stops[1].predict = { q: 'Available?', options: ['Yes', 'No'], answer: 1, why: 'Offline' };
  }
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

// The driver normally centres its target by scrolling the document. Click
// the control at its pinned position so this does not imitate a reader scroll.
async function pressPinned(page, name) {
  const point = await page.evaluate(selector => {
    const box = document.querySelector('[data-vx-playback] ' + selector).getBoundingClientRect();
    if (!box.width || box.top < 0 || box.bottom > innerHeight) throw new Error('Unreachable ' + selector);
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }, control(name));
  await page.click(point);
}

async function physicalRestart(page) {
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    code: 'KeyR', key: 'ق', bubbles: true, cancelable: true
  })));
}

function guidedCase(mobile, lang) {
  const size = mobile ? '390x844' : '1440x900';
  return {
    name: 'shell hero, item details, search, help, tour and what-if ' + lang + ' ' + size,
    async run(env) {
      const { assert } = env;
      const page = await open(env, lang + '-' + size, { mobile, hash: 'motion=instant&lang=' + lang, guided: true });
      const visible = selector => page.evaluate(s => !!document.querySelector(s)?.getClientRects().length, selector);
      assert.equal((await state(page)).tour, null);
      assert.equal(await visible('[data-vx-prediction]'), false);
      assert.ok(await visible('[data-vx-landing]'));
      await page.click(control('start-play'));
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await page.click('.vx-notes ' + control('entity'));
      assert.equal((await state(page)).selection.id, 'api');
      assert.equal((await state(page)).tab, 'item');
      assert.ok(await visible('.vx-details[data-vx-details="item"]'));
      assert.ok(await visible('.vx-details [data-vx-code="inline"] [data-vx-line="2"]'));
      assert.match(await page.evaluate(() => document.querySelector('.vx-details').innerText),
        lang === 'ar' ? /خدمة الحجز/ : /Booking service/);
      await page.press('Escape');
      assert.equal(await visible('.vx-details'), false);
      await page.press('?', { shift: true });
      assert.ok(await visible('dialog[open] ' + control('keys')));
      await page.press('Escape');
      assert.equal(await visible('dialog[open]'), false);
      await page.press('/');
      await page.type(control('query'), 'سجل الحجوزات');
      assert.ok(await visible('dialog mark'));
      await page.press('Enter');
      assert.equal((await state(page)).selection.id, 'db');
      await page.click('.vx-details [data-vx-input="offline"]');
      await page.waitFor('VX.state().flow.scenario === "down"');
      assert.equal((await state(page)).flow.inputs.offline, true);
      await page.click('.vx-details ' + control('inputs-reset'));
      await page.waitFor('VX.state().flow.scenario === "ok"');
      await page.click(control('close-details'));
      await page.click('.vx-setup ' + control('inputs'));
      await page.click('.vx-setup [data-vx-input="offline"]');
      await page.waitFor('VX.state().flow.scenario === "down"');
      await page.click('.vx-setup ' + control('inputs-reset'));
      await page.waitFor('VX.state().flow.scenario === "ok"');
      await page.click('.vx-setup ' + control('inputs'));
      await page.press('k', { ctrl: true });
      await page.type(control('query'), 'Failure cases');
      await page.click('dialog [data-vx-type="view"]');
      assert.equal((await state(page)).view, 'errors');
      await page.click(control('more'));
      await page.click(control('help'));
      await page.press('Escape');
      await page.waitFor('document.activeElement.dataset.vxAction === "more"');
      const before = await state(page);
      await page.press('g');
      assert.deepEqual((await state(page)).tour, { stop: 1, count: 2 });
      assert.ok(await visible('[data-vx-tour="1"]'));
      await page.click(control('tour-next'));
      assert.equal((await state(page)).tour.stop, 2);
      assert.equal((await state(page)).predict.pending, true);
      await page.click('[data-vx-option="0"]');
      assert.ok(await visible('[data-vx-prediction="answered"]'));
      await page.press('PageUp');
      assert.equal((await state(page)).tour.stop, 1);
      await page.press('PageDown');
      assert.equal((await state(page)).predict.pending, false);
      await page.click(control('tour-exit'));
      // §2.6.1 preserves the current view and cursor. The final stop is
      // deliberately in the same view as the pre-tour state.
      assert.deepEqual(await state(page), before);
      assert.ok(await visible('[data-vx-card]'));
      assert.equal(await visible('[data-vx-tour]'), false);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await clean(page, assert);
    }
  };
}

export const tests = [
  ...[false, true].flatMap(mobile => ['ar', 'en'].map(lang => guidedCase(mobile, lang))),
  {
    name: 'shell file boot, transport controls and physical keys',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'transport');
      assert.deepEqual(await page.evaluate(() => [
        location.protocol, Boolean(document.querySelector('#vx-root > p')), document.documentElement.dir
      ]), ['file:', false, 'rtl']);
      assert.equal((await state(page)).position, -1);
      await page.click(control('start-pick'));
      await pressPinned(page, 'next');
      assert.equal((await state(page)).position, 0);
      await pressPinned(page, 'prev');
      assert.equal((await state(page)).position, -1);
      await pressPinned(page, 'steps');
      await page.click('[data-vx-action="seek-step"][data-vx-step="2"]');
      assert.equal((await state(page)).position, 2);
      await pressPinned(page, 'restart');
      assert.equal((await state(page)).position, -1);
      await pressPinned(page, 'play');
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await pressPinned(page, 'pause');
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
    name: 'shell document scroll and VX.seek follow the same card',
    async run(env) {
      const page = await open(env, 'scroll', { hash: 'lang=en&motion=instant' });
      await page.evaluate(() => document.querySelector('[data-vx-card="2"]').scrollIntoView({ block: 'start' }));
      await page.waitFor('VX.state().position === 2');
      env.assert.equal((await state(page)).flow.position, 2);
      await page.evaluate(() => VX.seek(0));
      await settle(page);
      env.assert.ok(await page.evaluate(() => {
        const card = document.querySelector('[data-vx-card="0"][aria-current="step"]');
        const { top, bottom } = card.querySelector('h2').getBoundingClientRect();
        return top >= document.querySelector('.vx-header').getBoundingClientRect().bottom && bottom <= innerHeight;
      }));
      await clean(page, env.assert);
    }
  },
  {
    name: 'shell playback follows cards until a reader scrolls',
    async run(env) {
      const page = await open(env, 'play-scroll', { hash: 'motion=instant' });
      await page.evaluate(() => {
        const speed = document.querySelector('[data-vx-action="speed"]');
        speed.value = '4';
        speed.dispatchEvent(new Event('change'));
        VX.play();
      });
      await page.waitFor('VX.state().position === 1 && VX.state().playing');
      const point = await page.evaluate(() => {
        const box = document.querySelector('[data-vx-card="1"]').getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + 100 };
      });
      env.assert.ok(point.y > 0 && point.y < 300);
      await page.wheel(point, { deltaY: 90 });
      await page.waitFor('!VX.state().playing');
      env.assert.equal((await state(page)).position, 1);
      await clean(page, env.assert);
    }
  },
  {
    name: 'shell phone figure stays above the scrolling cards',
    async run(env) {
      const page = await open(env, 'pin', { mobile: true, hash: 'motion=instant' });
      const geometry = () => page.evaluate(() => {
        const figure = document.querySelector('.vx-figure').getBoundingClientRect();
        const card = document.querySelector('[data-vx-card="1"] h2').getBoundingClientRect();
        return { top: figure.top, height: figure.height, bottom: figure.bottom, title: card.top, y: scrollY };
      });
      await page.evaluate(() => VX.seek(0));
      await settle(page);
      const first = await geometry();
      await page.evaluate(() => document.querySelector('[data-vx-card="1"]').scrollIntoView({ block: 'start' }));
      await page.waitFor('VX.state().position === 1');
      const second = await geometry();
      env.assert.ok(second.y > first.y && Math.abs(first.top - second.top) < 2);
      env.assert.ok(second.top >= 0 && second.top < 100 && second.height > 330 && second.height < 420);
      env.assert.ok(second.title >= second.bottom && second.title < 844);
      await clean(page, env.assert);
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
      assert.match(await page.evaluate(() => document.querySelector('.vx-caption-note').textContent), /after step 2/);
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
      await page.click(control('more'));
      await page.click(control('lang'));
      await page.click(control('more'));
      await page.click(control('theme'));
      const presentation = () => page.evaluate(() => [
        document.documentElement.lang, document.documentElement.dir, document.documentElement.dataset.theme,
        document.querySelector('.vx-figure-title h2 [lang="en"]:not([aria-hidden])')?.textContent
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
    name: 'shell phone figure controls fit at 390 by 844',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'phone', { mobile: true });
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.body.scrollWidth <= innerWidth && innerWidth === 390 && innerHeight === 844);
      assert.ok(await fits());
      await page.click(control('start-pick'));
      await pressPinned(page, 'next');
      assert.equal((await state(page)).position, 0);
      await pressPinned(page, 'prev');
      await pressPinned(page, 'play');
      await page.waitFor('VX.state().playing && VX.state().position === 0');
      await pressPinned(page, 'options');
      assert.equal((await state(page)).playing, true);
      await pressPinned(page, 'restart');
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
