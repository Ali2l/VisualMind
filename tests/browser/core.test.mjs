import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';

function scenario(name, check) {
  return {
    name: 'core ' + name,
    async run({ newPage, repoRoot, outDir, assert }) {
      const { code } = bundle({ entry: 'tests/fixtures/core-entry.js', rootDir: repoRoot });
      const css = ['tokens', 'shell'].map(name =>
        readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
      const path = join(outDir, 'core.html');
      writeFileSync(path, `<!doctype html>
<html lang="en" dir="ltr" data-theme="light">
<head><meta charset="utf-8"><style>${css}</style></head>
<body><script>${code}</script></body></html>`);
      const page = await newPage();
      await page.goto(path, { waitFor: 'Boolean(globalThis.fixture)' });
      await check(page, assert);
      assert.deepEqual(page.errors, []);
    }
  };
}

function geometry() {
  const stage = document.querySelector('[data-vx-stage]');
  const rect = stage.getBoundingClientRect();
  const content = document.querySelector('[data-vx-content]').getBoundingClientRect();
  return {
    x: rect.x, y: rect.y, dir: getComputedStyle(stage).direction,
    left: content.left - rect.left, top: content.top - rect.top,
    width: content.width, height: content.height
  };
}

function navigation(dir) {
  return scenario('stage drag, pointer zoom and fit in ' + dir, async (page, assert) => {
    await page.evaluate(direction => { document.documentElement.dir = direction; }, dir);
    const start = await page.evaluate(geometry);
    assert.equal(start.dir, dir);
    const pointer = { x: start.x + 105, y: start.y + 80 };
    await page.drag(pointer, { x: pointer.x + 40, y: pointer.y + 30 }, { steps: 5 });
    const dragged = await page.evaluate(geometry);
    assert.equal(dragged.left - start.left, 40);
    assert.equal(dragged.top - start.top, 30);

    await page.wheel(pointer, { ctrl: true, deltaY: -120 });
    await page.waitFor('document.querySelector("[data-vx-content]").getBoundingClientRect().width > 720');
    const zoomed = await page.evaluate(geometry);
    const ratio = zoomed.width / dragged.width;
    assert.ok(Math.abs(zoomed.left + (105 - dragged.left) * ratio - 105) < 0.01);
    assert.ok(Math.abs(zoomed.top + (80 - dragged.top) * ratio - 80) < 0.01);

    await page.evaluate(() => globalThis.fixture.fit());
    const fitted = await page.evaluate(geometry);
    assert.deepEqual([fitted.left, fitted.top, fitted.width, fitted.height], [20, 40, 360, 220]);
  });
}

export const tests = [
  scenario('text children, refused handlers and MathML allow-list', async (page, assert) => {
    const result = await page.evaluate(() => {
      const examples = document.querySelector('[data-vx-examples]');
      const p = examples.querySelector('p');
      const button = examples.querySelector('button');
      const math = examples.querySelector('math');
      return {
        children: p.childNodes.length, type: p.firstChild.nodeType, text: p.textContent,
        images: p.querySelectorAll('img').length, handler: button.onclick === null && !button.hasAttribute('onclick'),
        refused: globalThis.fixture.refused, formula: math.textContent,
        tags: Array.from(math.children, child => child.localName)
      };
    });
    assert.deepEqual(result, {
      children: 1, type: 3, text: '<img src=x onerror=alert(1)>', images: 0,
      handler: true, refused: ['onclick'], formula: 'x', tags: ['mi']
    });
  }),

  navigation('ltr'),
  navigation('rtl'),

  scenario('theme change refreshes cached canvas colours', async (page, assert) => {
    const result = await page.evaluate(() => {
      const { colors, applyTheme } = globalThis.fixture;
      const root = document.documentElement;
      const token = () => getComputedStyle(root).getPropertyValue('--bg').trim();
      const light = token();
      const before = colors();
      applyTheme('dark');
      const after = colors();
      return {
        theme: root.dataset.theme, light, dark: token(),
        before: before.bg, after: after.bg, cached: colors() === after
      };
    });
    assert.equal(result.theme, 'dark');
    assert.notEqual(result.light, result.dark);
    assert.equal(result.before, result.light);
    assert.equal(result.after, result.dark);
    assert.equal(result.cached, true);
  })
];
