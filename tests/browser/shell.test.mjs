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
  const raw = options.doc ?? JSON.parse(readFileSync(join(env.repoRoot, options.demo ?? 'examples/flow-notes.vx.json'), 'utf8'));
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
  const page = await env.newPage(options.mobile ? { width: 390, height: options.height ?? 844, mobile: true } : {});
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
async function pressPinned(page, name, selector = '[data-vx-playback] ' + control(name)) {
  const point = await page.evaluate(selector => {
    const target = document.querySelector(selector);
    const box = target.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (!box.width || box.top < 0 || box.bottom > innerHeight || !target.contains(document.elementFromPoint(x, y))) {
      throw new Error('Unreachable ' + selector);
    }
    return { x, y };
  }, selector);
  await page.click(point);
}

async function physicalRestart(page) {
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    code: 'KeyR', key: 'ق', bubbles: true, cancelable: true
  })));
}

async function closeInputs(page) {
  const sheet = await page.evaluate(() => !!document.querySelector('dialog.vx-setup[open]'));
  if (sheet) await page.click('dialog.vx-setup[open] ' + control('close'));
  else await pressPinned(page, 'inputs', '.vx-setup ' + control('inputs'));
}

function guidedCase(mobile, lang) {
  const size = mobile ? '390x844' : '1440x900';
  return {
    name: 'shell introduction, item details, search, help, tour and what-if ' + lang + ' ' + size,
    async run(env) {
      const { assert } = env;
      const page = await open(env, lang + '-' + size, { mobile, hash: 'motion=instant&lang=' + lang, guided: true });
      const visible = selector => page.evaluate(s => !!document.querySelector(s)?.getClientRects().length, selector);
      assert.equal((await state(page)).tour, null);
      assert.equal(await visible('[data-vx-prediction]'), false);
      if (mobile) {
        await page.click(control('more'));
        await page.click(control('intro'));
        assert.ok(await visible('dialog[open] [data-vx-landing]'));
        await page.press('Escape');
      } else assert.ok(await visible('[data-vx-landing]'));
      await page.click(control('more'));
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
      if (mobile) {
        const unreachable = await page.evaluate(() => {
          const sheet = document.querySelector('dialog.vx-setup[open]');
          const controls = sheet.querySelectorAll('button, input, select, textarea, a[href], summary');
          return [...controls].filter(el => !el.hidden).flatMap(el => {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return r.width && r.height && el.contains(hit) ? [] : [el.dataset.vxInput ?? el.dataset.vxAction];
          });
        });
        assert.deepEqual(unreachable, []);
      }
      await page.click('.vx-setup ' + control('inputs-reset'));
      await page.waitFor('VX.state().flow.scenario === "ok"');
      await closeInputs(page);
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
    name: 'shell 390x844 comparison measures a hidden timeline when its tab opens',
    async run(env) {
      const { assert } = env;
      const doc = { vx: 1, meta: { title: 'Compare', lang: 'en', basis: 'illustrative' }, views: [
        { type: 'notes', id: 'notes', title: 'Notes', hidden: true, blocks: ['Details'] },
        { type: 'data', id: 'data', title: 'Data', hidden: true,
          stages: [{ id: 'input', label: 'Input', value: 1 }] },
        { type: 'timeline', id: 'times', title: 'Times', hidden: true, spans: [
          { id: 'read', lane: 'worker', start: 0, end: 1, label: 'Read' },
          { id: 'write', lane: 'worker', start: 2, end: 3, label: 'Write', after: ['read'] }
        ] },
        { type: 'compare', id: 'compare', title: 'Compare', panes: [
          { view: 'data', title: 'Data' }, { view: 'times', title: 'Times' }, { view: 'notes', title: 'Notes' }
        ] }
      ] };
      const page = await open(env, 'timeline-tabs', { doc, mobile: true, hash: 'motion=instant' });
      const visible = () => page.evaluate(() => [...document.querySelectorAll('[data-vx-pane]')]
        .filter(el => el.offsetWidth).map(el => el.dataset.vxPane));
      await clean(page, assert);
      assert.deepEqual(await visible(), ['0']);
      assert.equal((await state(page)).count, 2);
      await page.evaluate(() => VX.seek(1));
      await settle(page);
      await pressPinned(page, 'pane-tab', '.vc-tabs > button:nth-child(2)');
      await settle(page);
      assert.deepEqual(await visible(), ['1']);
      assert.ok(await page.evaluate(() => {
        const span = document.querySelector('[data-vx-span="write"][data-vx-active="true"]');
        const path = document.querySelector('.vx-time-links path');
        return span?.offsetWidth > 0 && path?.getBBox().height > 0;
      }));
      await clean(page, assert);
      await pressPinned(page, 'pane-tab', '.vc-tabs > button:first-child');
      await settle(page);
      assert.deepEqual(await visible(), ['0']);
      assert.ok(await page.evaluate(() => document.querySelector('[data-vx-stage="input"]').offsetWidth > 0));
      await clean(page, assert);
    }
  },
  {
    name: 'shell keeps an illustrative chart separate from an unrelated verified item',
    async run(env) {
      const { assert } = env;
      const doc = { vx: 1, meta: { title: 'Samples', lang: 'en', basis: 'illustrative' },
        sources: { manual: { cite: { title: 'Service manual' } } },
        entities: { service: { name: 'Service', status: 'verified', refs: ['manual'] } },
        views: [{ type: 'chart', id: 'samples', title: 'Samples', kind: 'line',
          series: [{ name: 'Example', points: [[1, 2], [2, 3]] }] }] };
      const page = await open(env, 'chart-evidence', { doc });
      assert.deepEqual(await page.evaluate(() => {
        const label = document.querySelector('.vx-evidence .vx-badge');
        const chart = document.querySelector('.vx-chart');
        return [label.dataset.vxStatus, label.innerText.trim(), !!chart.querySelector('.vx-chart-svg'),
          !!chart.querySelector('[data-vx-status="verified"]'), chart.innerText.includes('Verified')];
      }), ['illustrative', 'Illustrative', true, false, false]);
      await clean(page, assert);
    }
  },
  {
    name: 'shell file boot, transport controls and physical keys',
    async run(env) {
      const { assert } = env;
      const page = await open(env, 'transport');
      assert.deepEqual(await page.evaluate(() => [
        location.protocol, Boolean(document.querySelector('#vx-root > p')), document.documentElement.dir
      ]), ['file:', false, 'rtl']);
      assert.equal((await state(page)).position, -1);
      await page.click(control('more'));
      await page.click(control('start-pick'));
      await pressPinned(page, 'next');
      assert.equal((await state(page)).position, 0);
      await pressPinned(page, 'prev');
      assert.equal((await state(page)).position, -1);
      await pressPinned(page, 'steps');
      await page.click('[data-vx-action="seek-step"][data-vx-step="2"]');
      assert.equal((await state(page)).position, 2);
      await pressPinned(page, 'options');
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
      await pressPinned(page, 'inputs', '.vx-setup ' + control('inputs'));
      await pressPinned(page, 'seats', '.vx-setup [data-vx-input="seats"]');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.vxInput), 'seats');
      await physicalRestart(page);
      assert.equal((await state(page)).position, 0);
      await clean(page, assert);
    }
  },
  {
    name: 'shell document scroll and VX.seek follow the same card',
    async run(env) {
      const page = await open(env, 'scroll', { hash: 'lang=en&motion=instant' });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight - innerHeight - 144));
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
        const card = document.querySelector('[data-vx-card="1"][aria-current="step"]');
        const box = card.getBoundingClientRect();
        const rail = card.closest('.vx-rail').getBoundingClientRect();
        if (box.top < rail.top || box.bottom > rail.bottom) throw new Error('Active step outside story');
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      });
      env.assert.ok(point.y > 56 && point.y < 900);
      await page.wheel(point, { deltaY: 48 });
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
      await page.evaluate(() => window.scrollBy(0, 144));
      await page.waitFor('VX.state().position === 1');
      const second = await geometry();
      env.assert.ok(second.y > first.y && Math.abs(first.top - second.top) < 2);
      env.assert.ok(second.top >= 96 && second.top <= 108 && second.height >= 286 && second.height < 420);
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
      await pressPinned(page, 'inputs', '.vx-setup ' + control('inputs'));
      await page.evaluate(() => {
        const field = document.querySelector('[data-vx-input="seats"]');
        field.focus({ preventScroll: true });
        field.value = '0';
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitFor('VX.state().flow.scenario === "empty"');
      const edited = await state(page);
      assert.equal(edited.position, 1);
      assert.equal(edited.flow.fork, 2);
      await settle(page);
      assert.match(await page.evaluate(() => document.querySelector('.vx-caption-note').textContent), /after step 2/);
      await closeInputs(page);
      await pressPinned(page, 'scenarios', '.vx-setup ' + control('scenarios'));
      const why = () => page.evaluate(() => document.querySelector('.vx-scenarios:not([hidden]) [data-vx-why]').textContent);
      assert.match(await why(), /Scenario: Empty request/);
      await page.click('[data-vx-action="scenario"][data-vx-scenario="down"]');
      assert.equal((await state(page)).flow.pick, 'manual');
      await settle(page);
      await pressPinned(page, 'scenarios', '.vx-setup ' + control('scenarios'));
      assert.match(await why(), /Picked by hand/);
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
      await page.click(control('theme'));
      const presentation = () => page.evaluate(() => [
        document.documentElement.lang, document.documentElement.dir, document.documentElement.dataset.theme,
        document.querySelector('.vx-chapters [aria-current="page"] .vx-chapter-name [lang="en"]:not([aria-hidden])')?.textContent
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
      await page.click(control('more'));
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
    name: 'shell request overview fits and centres before playback and after restart at 1440 by 900',
    async run(env) {
      const page = await open(env, 'overview-fit', {
        demo: 'examples/demos/3-request-lifecycle.vx.json', hash: 'motion=instant'
      });
      for (const lang of ['ar', 'en']) {
        const result = await page.evaluate(async lang => {
          VX.lang(lang);
          window.scrollTo(0, 0);
          await document.fonts.ready;
          const stage = document.querySelector('.vg-stage');
          const checks = [];
          async function check() {
            await VX.settled();
            const r = stage.getBoundingClientRect();
            const nodes = [...stage.querySelectorAll('.vg-object')];
            const boxes = [...nodes, ...stage.querySelectorAll('.vg-edge')].map(el => el.getBoundingClientRect());
            const left = Math.min(...boxes.map(b => b.left)) - r.left;
            const right = r.right - Math.max(...boxes.map(b => b.right));
            const top = Math.min(...boxes.map(b => b.top)) - r.top;
            const bottom = r.bottom - Math.max(...boxes.map(b => b.bottom));
            checks.push({ pos: VX.state().position, nodes: nodes.length, height: r.height,
              inside: boxes.every(b => b.width && b.height) && Math.min(left, right, top, bottom) >= -1,
              centered: Math.abs(left - right) < 2 && Math.abs(top - bottom) < 2 });
          }
          await check();
          VX.next();
          await check();
          VX.restart();
          await check();
          return { width: innerWidth, height: innerHeight, checks };
        }, lang);
        env.assert.deepEqual([result.width, result.height], [1440, 900]);
        env.assert.deepEqual(result.checks.map(c => c.pos), [-1, 0, -1]);
        env.assert.ok(result.checks[0].height < result.checks[2].height);
        for (const c of result.checks) env.assert.ok(c.nodes === 4 && c.inside && c.centered, lang + JSON.stringify(c));
      }
      await clean(page, env.assert);
    }
  },
  {
    name: 'shell request cards and endpoints remain reachable above the phone player',
    async run(env) {
      const page = await open(env, 'phone-cards', {
        mobile: true, demo: 'examples/demos/3-request-lifecycle.vx.json', hash: 'motion=instant'
      });
      const issues = await page.evaluate(async () => {
        const issues = [];
        for (const lang of ['ar', 'en']) {
          VX.lang(lang);
          for (let i = 0; i < VX.state().count; i++) {
            VX.seek(i);
            await VX.settled();
            const card = document.querySelector('.vx-step-card[aria-current="step"]');
            const rail = card.closest('.vx-rail');
            const r = rail.getBoundingClientRect();
            const player = document.querySelector('[data-vx-playback]').getBoundingClientRect();
            const stage = document.querySelector('.vx-figure').getBoundingClientRect();
            const start = card.getBoundingClientRect();
            if (start.height > rail.clientHeight - 8) rail.scrollTop += start.bottom - r.bottom + 4;
            const end = card.getBoundingClientRect();
            const endpoints = [...card.querySelectorAll('.vx-endpoints')];
            if (!start.height || r.top < stage.bottom - 1 || r.bottom > player.top + 1 ||
                start.top < r.top - 1 || end.bottom > r.bottom + 1 || !endpoints.length ||
                endpoints.some(el => el.getBoundingClientRect().bottom > player.top + 1)) issues.push([lang, i]);
          }
        }
        return issues;
      });
      env.assert.deepEqual(issues, []);
      await clean(page, env.assert);
    }
  },
  {
    name: 'shell phone viewport expansion preserves the last step and scroll range',
    async run(env) {
      const page = await open(env, 'resize', { mobile: true, height: 724, hash: 'motion=instant' });
      const end = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const last = (await state(page)).count - 1;
      await end();
      await page.waitFor('VX.state().position === VX.state().count - 1');
      const before = await page.evaluate(() => [innerWidth, innerHeight, scrollY]);
      env.assert.deepEqual(before.slice(0, 2), [390, 724]);
      await page.setViewport({ width: 390, height: 804, mobile: true });
      await page.waitFor('innerHeight === 804');
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await settle(page);
      const atEnd = () => page.evaluate(() => {
        const title = document.querySelector('[aria-current="step"] h2').getBoundingClientRect();
        const player = document.querySelector('[data-vx-playback]').getBoundingClientRect();
        return [VX.state().position, scrollY, Math.abs(document.documentElement.scrollHeight - scrollY - innerHeight) <= 1,
          title.top >= document.querySelector('.vx-figure').getBoundingClientRect().bottom &&
          title.bottom <= player.top && Math.abs(player.bottom - innerHeight) <= 1];
      });
      env.assert.deepEqual(await atEnd(), [last, before[2], true, true]);
      await page.evaluate(() => window.scrollBy(0, -144));
      await page.waitFor('VX.state().position === VX.state().count - 2');
      await end();
      await page.waitFor('VX.state().position === VX.state().count - 1');
      env.assert.deepEqual(await atEnd(), [last, before[2], true, true]);
      await clean(page, env.assert);
    }
  },
  ...[false, true].map(mobile => ({
    name: 'shell English and Arabic type scale ' + (mobile ? 'phone' : 'desktop'),
    async run(env) {
      const page = await open(env, mobile ? 'sizes-phone' : 'sizes-desktop', {
        mobile, demo: 'examples/demos/3-request-lifecycle.vx.json', hash: 'motion=instant'
      });
      for (const lang of ['ar', 'en']) {
        const allowed = lang === 'ar' ? [13, 15, 17, 19, 24, mobile ? 28 : 34] :
          [12, 14, 16, 18, 22, mobile ? 26 : 32];
        const result = await page.evaluate(async ({ allowed, lang }) => {
          VX.lang(lang);
          const doc = JSON.parse(document.getElementById('vx-doc').textContent);
          const invalid = new Set();
          const sizes = new Set();
          for (const view of doc.views.filter(v => !v.hidden)) {
            VX.go(view.id);
            await VX.settled();
            if (VX.state().view !== view.id || VX.state().lang !== lang) throw new Error('Unexpected page state');
            if (VX.state().count) VX.seek(0);
            await VX.settled();
            await document.fonts.ready;
            for (const el of document.querySelectorAll('.vx-shell *')) {
              if (!el.getClientRects().length) continue;
              if (!el.matches('input:not([type=range]), select, textarea') &&
                  ![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.data.trim())) continue;
              const style = getComputedStyle(el);
              if (style.visibility !== 'visible') continue;
              const size = parseFloat(style.fontSize);
              sizes.add(size);
              if (!allowed.includes(size)) invalid.add([view.id, el.tagName, el.className, size].join(' '));
            }
            if (view.id === 'overview' && /Down|متوقف/.test(document.querySelector('.vg-stage').innerText)) {
              throw new Error('Success path reported an outage');
            }
          }
          return { invalid: [...invalid], sizes: [...sizes] };
        }, { allowed, lang });
        env.assert.deepEqual(result.invalid, []);
        env.assert.ok(result.sizes.includes(allowed[1]) && result.sizes.includes(allowed[2]));
      }
      await clean(page, env.assert);
    }
  })),
  {
    name: 'shell chapter names wrap in full at 1440 pixels',
    async run(env) {
      const page = await open(env, 'chapters', { demo: 'examples/demos/3-request-lifecycle.vx.json' });
      for (const lang of ['ar', 'en']) {
        const result = await page.evaluate(async lang => {
          VX.lang(lang);
          await VX.settled();
          await document.fonts.ready;
          const views = JSON.parse(document.getElementById('vx-doc').textContent).views.filter(v => !v.hidden);
          const names = [...document.querySelectorAll('.vx-sidebar .vx-chapter-name')];
          const clipped = names.filter(name => {
            const label = name.querySelector('bdi[lang]:not([aria-hidden])');
            const button = name.closest('button');
            return !label || !label.textContent.trim() || [button, name, label].some(el => {
              const style = getComputedStyle(el);
              return !el.getClientRects().length || style.textOverflow === 'ellipsis' ||
                parseInt(style.webkitLineClamp, 10) > 0 || el.scrollWidth > el.clientWidth + 1 ||
                el.scrollHeight > el.clientHeight + 1;
            });
          });
          return [innerWidth, views.length, names.length, clipped.map(el => el.textContent)];
        }, lang);
        env.assert.ok(result[1] > 1);
        env.assert.deepEqual(result, [1440, result[1], result[1], []]);
      }
      await clean(page, env.assert);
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
