import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';
import { render } from '../../scripts/lib/render.mjs';

async function load({ repoRoot, fixture, outDir, newPage }, lang, theme, width, height, detail = false) {
  const { code } = bundle({ rootDir: repoRoot, entry: 'tests/fixtures/graph-entry.js' });
  const styles = ['tokens', 'shell', 'components', 'views/graph'].map(name =>
    readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
  const dagre = readFileSync(join(repoRoot, 'engine/vendor/dagre/dagre.min.js'), 'utf8');
  const data = JSON.parse(readFileSync(fixture('graph.doc.json'), 'utf8'));
  if (detail) {
    data.views = [{ ...data.views[1], scenario: 'ok' }];
    data.flows['place-order'].scenarios[0].steps[0].badge = { client: { ar: 'سليم', en: 'Valid' } };
  }
  const doc = JSON.stringify(data).replaceAll('<', '\\u003c');
  const file = join(outDir, `graph-${lang}-${theme}-${width}${detail ? '-detail' : ''}.html`);
  writeFileSync(file, `<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-theme="${theme}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>${styles}\nmain { block-size: 100dvh; }</style></head>
<body><main${detail ? ' hidden' : ''}></main>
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

function minimumSize(pos) {
  if (pos !== undefined) VX.seek(pos);
  const small = [];
  const world = document.querySelector('.vg-stage > .vg-world:not(.vg-sizing)');
  if (!world) throw new Error('Missing graph at position ' + pos + ' ' + JSON.stringify(globalThis.VX?.errors ?? []));
  const scale = new DOMMatrix(getComputedStyle(world).transform).a;
  let checked = 0;
  for (const el of world.querySelectorAll(':is([data-vx-node],[data-vx-group],[data-vx-edge]) bdi[lang]')) {
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || !el.getClientRects().length) continue;
    const min = /\p{Script=Arabic}/u.test(el.textContent) ? 13 : 12;
    if (parseFloat(style.fontSize) * scale < min - 0.05) small.push(el.textContent);
    checked++;
  }
  const stage = world.closest('.vg-stage').getBoundingClientRect();
  const active = [...world.querySelectorAll(':is([data-vx-node],[data-vx-group])[data-vx-active="true"]')];
  const framed = !active.length || active.some(el => {
    const box = el.getBoundingClientRect();
    return box.left >= stage.left && box.right <= stage.right && box.top >= stage.top && box.bottom <= stage.bottom;
  });
  return { small, checked, framed };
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
      // The step chip widens the toolbar before the next ResizeObserver delivery.
      assert.deepEqual(await page.evaluate(() => {
        globalThis.fixture.seek(0);
        const findings = globalThis.fixture.check();
        globalThis.fixture.seek(-1);
        return findings;
      }), []);
      await page.click('[data-vx-node="client"]');
      assert.deepEqual(await page.evaluate(() => globalThis.fixture.selected()), { type: 'entity', id: 'client' });
      await page.press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.matches(
        '[data-vx-view] button[tabindex="0"]:not([data-vx-node="client"])')), true);
      const [forward, backward] = await page.evaluate(marks);
      assert.deepEqual(backward, forward);
      assert.deepEqual(await page.evaluate(motion), [['send'], ['index', 'ping'], []]);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.deepEqual(await check(), []);
      assert.deepEqual(page.errors, []);
    }
  };
}

export const tests = ['ar', 'en'].flatMap(lang => ['light', 'dark'].flatMap(theme => [
  scenario(lang, theme, 1440, 900), scenario(lang, theme, 390, 844)
]));

tests.push({
  name: 'graph default state of every step keeps labels at or above the minimum size at 760 px and 360 px stage widths',
  async run({ repoRoot, newPage, assert }) {
    const dir = mkdtempSync(join(tmpdir(), 'vx-graph-steps-'));
    try {
      for (const [demo, view] of [['1-architecture', 'parts'], ['3-request-lifecycle', 'detail']]) {
        const { html } = await render(join(repoRoot, 'examples/demos', demo + '.vx.json'),
          { root: repoRoot, out: join(dir, view + '.html') });
        for (const width of [760, 360]) {
          const phone = width === 360;
          const page = await newPage({ width: phone ? 394 : 1600, height: phone ? 844 : 900,
            mobile: phone, reducedMotion: true });
          await page.goto(html, { waitFor: 'Boolean(globalThis.VX)' });
          for (const lang of ['ar', 'en']) {
            const result = await page.evaluate(async (view, lang, width) => {
              await VX.ready;
              VX.configure({ motion: 'instant' });
              VX.go(view);
              VX.lang(lang);
              const stage = document.querySelector('.vg-stage');
              stage.style.inlineSize = width + 'px';
              await VX.settled();
              return { width: stage.clientWidth, count: VX.state().count };
            }, view, lang, width);
            assert.equal(result.width, width);
            assert.ok(result.count > 0);
            for (let pos = -1; pos < result.count; pos++) {
              const { small, checked, framed } = await page.evaluate(minimumSize, pos);
              const where = [view, lang, width, pos].join(' ');
              assert.ok(checked > 0 && framed, where);
              assert.deepEqual(small, [], where);
            }
          }
          assert.deepEqual(page.errors, []);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

tests.push({
  name: 'graph verified edge labels and checked badges fit in both skill demo views',
  async run({ repoRoot, newPage, assert }) {
    const dir = mkdtempSync(join(tmpdir(), 'vx-graph-labels-'));
    try {
      const { html } = await render(join(repoRoot, 'examples/demos/7-skill-architecture.vx.json'),
        { root: repoRoot, out: join(dir, 'skill.html') });
      for (const [width, height] of [[1440, 900], [390, 844]]) {
        const page = await newPage({ width, height, mobile: width === 390, reducedMotion: true });
        await page.goto(html, { waitFor: 'Boolean(globalThis.VX)' });
        for (const view of ['overview', 'buildPath']) for (const lang of ['ar', 'en']) {
          const result = await page.evaluate(async (view, lang) => {
            await VX.ready;
            VX.configure({ motion: 'instant' });
            VX.go(view);
            VX.lang(lang);
            await VX.settled();
            const edge = document.querySelector('.vg-world:not([inert]) [data-vx-edge="render>html"]');
            const label = edge.querySelector('.vg-edge-label bdi[lang]:not([aria-hidden])');
            const boxes = [edge, ...edge.querySelectorAll('.vg-edge-copy, .vg-edge-label, .vx-bilingual, bdi[lang], .vx-badge')];
            return { text: label.textContent, checked: !!edge.querySelector('[data-vx-status="checked"]'),
              overflow: boxes.filter(el => !el.clientWidth || el.scrollWidth > el.clientWidth ||
                el.scrollHeight > el.clientHeight + 1).map(el => el.className || el.lang),
              clipped: VX.selfCheck().filter(f => f.type === 'clipped') };
          }, view, lang);
          assert.deepEqual(result, { text: lang === 'ar' ? 'يحفظ' : 'Save', checked: true,
            overflow: [], clipped: [] }, [width, view, lang].join(' '));
        }
        assert.deepEqual(page.errors, []);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

tests.push({
  name: 'graph first view keeps the first card reachable when the collapsed drawing cannot fit',
  async run(context) {
    const { assert } = context;
    const page = await load(context, 'en', 'light', 390, 180);
    const result = await page.evaluate(() => {
      const stage = document.querySelector('.vg-stage');
      const card = id => document.querySelector('[data-vx-node="' + id + '"]').getBoundingClientRect();
      const scale = new DOMMatrix(getComputedStyle(document.querySelector('.vg-world')).transform).a;
      const bottom = card('db').bottom;
      const deltaY = bottom - stage.getBoundingClientRect().bottom + 32;
      const before = globalThis.fixture.check();
      stage.dispatchEvent(new WheelEvent('wheel', { deltaY }));
      return { scale, deltaY, reached: card('db').bottom <= stage.getBoundingClientRect().bottom,
        findings: [...before, ...globalThis.fixture.check()].filter(f => f.type === 'offstage') };
    });
    assert.ok(result.scale >= 0.8);
    assert.ok(result.deltaY > 32 && result.reached);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(page.errors, []);
  }
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  tests.push({
    name: `graph Arabic labels and fitted groups ${width}x${height}`,
    async run(context) {
      const { assert } = context;
      const page = await load(context, 'ar', 'light', width, height, true);
      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        const main = document.querySelector('main');
        const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const transform = () => document.querySelector('.vg-world').style.transform;
        // Mount with no size, then expose and resize the stage without a window resize.
        main.hidden = false;
        await frames();
        globalThis.fixture.seek(0);
        const desktop = innerWidth >= 700;
        if (desktop) main.style.inlineSize = '1050px';
        main.style.blockSize = desktop ? '500px' : 'calc(100dvh - 210px)';
        await frames();
        const scale = () => new DOMMatrix(getComputedStyle(document.querySelector('.vg-world')).transform).a;
        const automatic = scale();
        const small = [];
        for (const label of document.querySelectorAll('.vg-node :is(.vg-name, .vg-sub) bdi[lang]')) {
          const style = getComputedStyle(label);
          if (!label.getClientRects().length || style.visibility === 'hidden') continue;
          if (parseFloat(style.fontSize) * automatic < 11.95) small.push(label.textContent);
        }
        globalThis.fixture.fit();
        const fitted = transform();
        const refitted = scale() <= automatic;
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const stage = rect('.vg-stage');
        const controls = [rect('.vg-tools'), rect('.vg-navigation')];
        const outside = [], clipped = [], names = {};
        const separated = (box, other) => box.right <= other.left - 31 || box.left >= other.right + 31 ||
          box.bottom <= other.top - 31 || box.top >= other.bottom + 31;
        for (const wrap of document.querySelectorAll('.vg-object')) {
          const box = wrap.getBoundingClientRect();
          if (box.left < stage.left + 31 || box.right > stage.right - 31 ||
              box.top < stage.top + 31 || box.bottom > stage.bottom - 31 ||
              controls.some(control => !separated(box, control))) outside.push(wrap.dataset.element);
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
        const object = id => rect('[data-element="' + id + '"]');
        const height = object('data').bottom - object('client').top;
        const headers = [['services', 'gateway'], ['data', 'db']].every(([id, member]) => {
          const row = rect('[data-element="' + id + '"] .vg-header');
          return row.top >= object(id).top && row.bottom < object(member).top;
        });
        const topEntries = ['client>gateway', 'orders>db', 'orders>queue'].every(key => {
          const path = document.querySelector('[data-vx-edge-line="' + key + '"] .vg-stroke');
          const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
          const target = object(key.split('>')[1]);
          return Math.abs(end.y - target.top) < 1 && end.x > target.left && end.x < target.right;
        });
        const badge = rect('[data-element="client"] .vg-badge');
        const clear = badge.bottom < object('services').top &&
          object('client>gateway').bottom < object('services').top;
        const findings = globalThis.fixture.check();
        document.querySelector('.vg-stage').dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -80 }));
        const manual = transform();
        main.style.blockSize = '600px';
        await frames();
        return { names, outside, clipped, small, height, headers, topEntries, clear, findings, refitted,
          preserved: manual !== fitted && transform() === manual };
      });
      assert.equal(result.names.client, 'تطبيق المتجر');
      assert.deepEqual(Object.keys(result.names).sort(), ['auth', 'client', 'db', 'gateway', 'orders', 'queue']);
      if (width === 1440) assert.ok(Math.abs(result.height - 436) < 1, String(result.height));
      assert.equal(result.refitted, true);
      assert.equal(result.preserved, true);
      assert.equal(result.headers, true);
      assert.equal(result.topEntries, true);
      assert.equal(result.clear, true);
      assert.deepEqual(result.small, []);
      assert.deepEqual(result.clipped, []);
      assert.deepEqual(result.outside, []);
      assert.deepEqual(result.findings, []);
      assert.deepEqual(page.errors, []);
    }
  });
}
