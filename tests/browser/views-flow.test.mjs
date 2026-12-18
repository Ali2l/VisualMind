import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';
import { escapeJsonForHtml, escapeScriptText } from '../../scripts/lib/inline.mjs';

async function load({ newPage, outDir, repoRoot, fixture }, width, height) {
  const { code } = bundle({ entry: 'tests/fixtures/views-flow-entry.js', rootDir: repoRoot });
  const css = ['tokens', 'shell', 'components', 'views/data', 'views/sequence', 'views/timeline']
    .map(name => readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
  const source = escapeJsonForHtml(readFileSync(fixture('views-flow.doc.json'), 'utf8'));
  const path = join(outDir, 'views-flow-' + width + '.html');
  writeFileSync(path, [
    '<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1"><style>', css,
    'body { height:100dvh; display:grid; grid-template-rows:auto minmax(0,1fr) auto; grid-template-columns:minmax(0,1fr); }',
    'main,aside { min-width:0; min-height:0; } aside { max-height:22dvh; overflow:auto; }',
    '</style></head><body><header></header><main></main><aside></aside>',
    '<script type="application/json" data-vx-document>', source, '</script>',
    '<script>', escapeScriptText(code), '</script></body></html>'
  ].join('\n'));
  const page = await newPage();
  await page.setViewport({ width, height, mobile: width < 700 });
  await page.goto(path, { waitFor: 'Boolean(globalThis.fixture)' });
  return page;
}

function inspect(id, lang, theme) {
  globalThis.fixture.mount(id, lang, theme);
  const { seek, check, snapshot } = globalThis.fixture;
  const initial = check();
  seek(0);
  seek(1);
  const forward = snapshot();
  seek(2);
  seek(1);
  const backward = snapshot();
  const controls = Array.from(document.querySelectorAll('main button[data-vx-key]'));
  const focusable = controls.filter(button => button.tabIndex === 0);
  const targets = controls.filter(el => el.dataset.vxAction === 'select' || el.dataset.vxStage);
  const first = targets[0];
  first.focus();
  return {
    initial, findings: check(), forward, backward, tabs: focusable.length, key: first.dataset.vxKey,
    next: targets[1].dataset.vxKey,
    unnamed: controls.some(el => !el.getAttribute('aria-label')),
    overflow: document.documentElement.scrollWidth > innerWidth,
    rtl: document.documentElement.dir === 'rtl',
    order: targets.slice(0, 2).map(el => el.getBoundingClientRect().left)
  };
}

function scenario(width, height) {
  return {
    name: 'flow views seek, selection, layout and keyboard at ' + width + 'x' + height,
    async run(context) {
      const { assert } = context;
      const page = await load(context, width, height);
      for (const lang of ['ar', 'en']) for (const theme of ['light', 'dark']) {
        for (const [id, type, first, second] of [
          ['messages', 'entity', 'client', 'api'],
          ['timing', 'span', 'request', 'parse'],
          ['pipeline', 'stage', 'raw', 'parsed'],
          ['payloads', null, 0, 1]
        ]) {
          const label = [id, lang, theme].join(' ');
          const state = await page.evaluate(inspect, id, lang, theme);
          assert.deepEqual(state.initial, [], label);
          assert.deepEqual(state.findings, [], label);
          assert.equal(state.overflow, false, label);
          assert.equal(state.rtl, lang === 'ar');
          assert.equal(state.unnamed, false);
          assert.equal(state.tabs, 1);
          assert.deepEqual(state.backward, state.forward, label);
          assert.ok(state.forward.states.some(row => row[2] === 'true'));
          if (id !== 'timing') assert.ok(state.order[0] < state.order[1]);
          await page.press('ArrowRight');
          assert.equal(await page.evaluate(() => document.activeElement.dataset.vxKey), state.next, label);
          await page.press('Enter');
          const action = value => type ? ['select', type, value, 'reader'] : ['seek', value];
          assert.deepEqual(await page.evaluate(() => globalThis.fixture.log.at(-1)), action(second), label);
          const selector = '[data-vx-key="' + state.key + '"]';
          await page.click(selector);
          if (width < 700 && type) await page.click('[data-vx-action="details"]');
          assert.deepEqual(await page.evaluate(() => globalThis.fixture.log.at(-1)), action(first), label);
          if (id === 'pipeline') {
            await page.click('[data-vx-action="lineage"]');
            assert.equal(await page.evaluate(() => document.querySelectorAll('[data-vx-linked]').length), 2);
          }
          assert.deepEqual(page.errors, [], label);
        }
      }
    }
  };
}

export const tests = [scenario(1440, 900), scenario(390, 844)];
