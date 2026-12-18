import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';

async function load({ repoRoot, fixture, outDir, newPage }, lang, theme, width, height, customize) {
  const { code } = bundle({ rootDir: repoRoot, entry: 'tests/fixtures/graph-entry.js' });
  const styles = ['tokens', 'shell', 'components', 'views/graph'].map(name =>
    readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
  const dagre = readFileSync(join(repoRoot, 'engine/vendor/dagre/dagre.min.js'), 'utf8');
  const data = JSON.parse(readFileSync(fixture('graph.doc.json'), 'utf8'));
  customize?.(data.views[0]);
  const doc = JSON.stringify(data).replaceAll('<', '\\u003c');
  const file = join(outDir, `graph-${lang}-${theme}-${width}${customize ? '-detail' : ''}.html`);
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

for (const [width, height] of [[1440, 900], [390, 844]]) {
  tests.push({
    name: `graph Arabic labels and fitted groups ${width}x${height}`,
    async run(context) {
      const { assert } = context;
      const page = await load(context, 'ar', 'light', width, height, view => {
        view.nodes = [
          { id: 'web', name: { ar: 'تطبيق المتجر', en: 'Shop app' }, sub: 'Web', kind: 'ui' },
          'api', 'cache', { id: 'orders', name: 'Order service' }, 'db', { id: 'queue', name: 'Event queue', kind: 'queue' }
        ];
        view.groups = [
          { id: 'services', label: 'الخدمات الخلفية', nodes: ['api', 'cache', 'orders'] },
          { id: 'data', label: 'التخزين والأحداث', nodes: ['db', 'queue'] }
        ];
        view.edges = [
          { from: 'web', to: 'api', label: 'HTTPS' }, { from: 'api', to: 'cache' },
          { from: 'api', to: 'orders' }, { from: 'orders', to: 'db', kind: 'data' },
          { from: 'orders', to: 'queue', kind: 'async' }
        ];
      });
      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        // Leave room for shell regions added after the graph mounts.
        document.querySelector('main').style.blockSize = 'calc(100dvh - 210px)';
        globalThis.fixture.fit();
        const stage = document.querySelector('.vg-stage').getBoundingClientRect();
        const top = document.querySelector('.vg-tools').getBoundingClientRect().bottom;
        const bottom = document.querySelector('.vg-navigation').getBoundingClientRect().top;
        const outside = [], clipped = [], names = {};
        for (const wrap of document.querySelectorAll('.vg-object')) {
          const box = wrap.getBoundingClientRect();
          if (box.left < stage.left + 31 || box.right > stage.right - 31 ||
              box.top < top + 31 || box.bottom > bottom - 31) outside.push(wrap.dataset.element);
          const node = wrap.querySelector('[data-vx-node]');
          if (!node) continue;
          names[node.dataset.vxNode] = node.querySelector('.vg-name bdi[lang]').textContent;
          for (const label of node.querySelectorAll(':is(.vg-name, .vg-sub) bdi[lang]')) {
            const style = getComputedStyle(label);
            if (!label.getClientRects().length || style.visibility === 'hidden') continue;
            if (!label.clientWidth || label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight ||
                style.textOverflow === 'ellipsis' || parseInt(style.webkitLineClamp, 10) > 0 ||
                label.textContent.includes('…')) clipped.push(node.dataset.vxNode);
          }
        }
        return { names, outside, clipped, findings: globalThis.fixture.check() };
      });
      assert.equal(result.names.web, 'تطبيق المتجر');
      assert.deepEqual(Object.keys(result.names).sort(), ['api', 'cache', 'db', 'orders', 'queue', 'web']);
      assert.deepEqual(result.clipped, []);
      assert.deepEqual(result.outside, []);
      assert.deepEqual(result.findings, []);
      assert.deepEqual(page.errors, []);
    }
  });
}
