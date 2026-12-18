import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';

async function load({ repoRoot, fixture, outDir, newPage }, lang, theme, width, height) {
  const { code } = bundle({ rootDir: repoRoot, entry: 'tests/fixtures/graph-entry.js' });
  const styles = ['tokens', 'shell', 'components', 'views/graph'].map(name =>
    readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
  const dagre = readFileSync(join(repoRoot, 'engine/vendor/dagre/dagre.min.js'), 'utf8');
  const doc = readFileSync(fixture('graph.doc.json'), 'utf8').replaceAll('<', '\\u003c');
  const file = join(outDir, `graph-${lang}-${theme}-${width}.html`);
  writeFileSync(file, `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="${theme}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${styles}\nmain { block-size: 100dvh; }</style></head>
<body><main></main>
<script type="application/json" data-vx-document>${doc}</script>
<script>${dagre}\n</script>
<script>${code}\n</script></body></html>`);
  const page = await newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1, mobile: width < 700 });
  await page.goto(file, { waitFor: 'Boolean(globalThis.fixture)' });
  return page;
}

function marks() {
  const f = globalThis.fixture;
  function read(pos) {
    f.seek(pos);
    const elements = document.querySelectorAll('[data-vx-active], [data-vx-step], [data-vx-outside]');
    return JSON.stringify(Array.from(elements, el => [
      { ...el.dataset }, el.getAttribute('aria-pressed'),
      el.localName === 'button' ? el.parentElement.textContent : el.textContent,
      el.style.transform
    ]));
  }
  const positions = Array.from({ length: f.count + 1 }, (_, i) => i - 1);
  return [positions.map(read), positions.reverse().map(read).reverse()];
}

function motion() {
  const f = globalThis.fixture;
  const packets = () => [...document.querySelectorAll('[data-vx-packet]')].map(el => el.dataset.vxPacket);
  f.instant(false);
  f.seek(0);
  const single = packets();
  f.seek(1);
  const parallel = packets();
  f.instant(true);
  f.seek(-1);
  f.seek(0);
  return [single, parallel, packets()];
}

function minimumSize() {
  globalThis.fixture.fit();
  const small = [];
  let checked = 0;
  for (const el of document.querySelectorAll(':is([data-vx-node],[data-vx-group],[data-vx-edge]) bdi[lang]')) {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || !el.getClientRects().length) continue;
    const control = el.closest('button');
    const scale = control.getBoundingClientRect().width / control.offsetWidth;
    const min = /\p{Script=Arabic}/u.test(el.textContent) ? 13 : 11;
    if (parseFloat(style.fontSize) * scale < min - 0.05) small.push(el.textContent);
    checked++;
  }
  return { small, checked };
}

function scenario(lang, theme, width, height) {
  return {
    name: `graph ${lang} ${theme} ${width}x${height}`,
    async run(context) {
      const { assert } = context;
      const page = await load(context, lang, theme, width, height);
      const check = () => page.evaluate(() => globalThis.fixture.check());
      assert.deepEqual(await check(), []);
      await page.click('[data-vx-group="catalog"]');
      assert.deepEqual(await page.evaluate(() => [
        document.activeElement.dataset.vxGroup, document.activeElement.getAttribute('aria-expanded'),
        !!document.querySelector('[data-vx-node="api"]')
      ]), ['catalog', 'true', true]);
      const { small, checked } = await page.evaluate(minimumSize);
      assert.ok(checked >= 5);
      assert.deepEqual(small, []);
      assert.deepEqual(await check(), []);
      await page.click('[data-vx-node="client"]');
      assert.deepEqual(await page.evaluate(() => globalThis.fixture.selected()), { type: 'entity', id: 'client' });
      await page.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.matches(
        '[data-vx-view] button[tabindex="0"]:not([data-vx-node="client"])')), true);
      const [forward, backward] = await page.evaluate(marks);
      assert.deepEqual(backward, forward);
      assert.deepEqual(await page.evaluate(motion), [['send'], ['index', 'ping'], []]);
      assert.deepEqual(await check(), []);
      assert.deepEqual(page.errors, []);
    }
  };
}

export const tests = ['ar', 'en'].flatMap(lang => ['light', 'dark'].flatMap(theme => [
  scenario(lang, theme, 1440, 900), scenario(lang, theme, 390, 844)
]));
