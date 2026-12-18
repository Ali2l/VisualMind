import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';

async function load({ newPage, outDir, repoRoot, fixture }) {
  const { code } = bundle({ entry: 'tests/fixtures/components-entry.js', rootDir: repoRoot });
  const css = ['tokens', 'shell', 'components'].map(name =>
    readFileSync(join(repoRoot, 'engine/styles', name + '.css'), 'utf8')).join('\n');
  const prism = readFileSync(join(repoRoot, 'engine/vendor/prism/prism-custom-17.min.js'), 'utf8');
  const doc = readFileSync(fixture('components.doc.json'), 'utf8').replaceAll('<', '\\u003c');
  const path = join(outDir, 'components.html');
  writeFileSync(path, `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head><meta charset="utf-8"><style>${css}</style></head>
<body><main></main>
<script type="application/json" data-vx-document>${doc}</script>
<script>globalThis.Prism = {manual:true};</script>
<script>${prism}</script>
<script>${code}</script></body></html>`);
  const page = await newPage();
  await page.goto(path, { waitFor: 'Boolean(globalThis.fixture)' });
  return page;
}

function inspect(lang) {
  globalThis.fixture.mount(lang, true);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const blocks = all('main > [data-vx-block]');
  const hostile = blocks[2];
  const links = blocks[3];
  for (const button of links.querySelectorAll('button')) button.click();
  const external = links.querySelector('a');
  const inline = all('[data-vx-code="inline"]');
  const disk = document.querySelector('[data-vx-code="disk"]');
  return {
    dir: getComputedStyle(blocks[0].querySelector('p')).direction,
    blocks: blocks.map(block => block.dataset.vxBlock),
    hostile: hostile.textContent, unsafe: hostile.querySelectorAll('img,script,a,button,[onerror]').length,
    markers: document.querySelector('[data-vx-block="log"]').textContent,
    actions: globalThis.fixture.actions,
    external: [external.href, external.rel, external.target, external.querySelector('bdi').textContent],
    highlighted: disk.querySelector('[data-vx-active="true"]').dataset.vxLine,
    gaps: disk.querySelectorAll('[data-vx-gap]').length,
    keywords: inline.map(el => el.querySelector('[data-vx-token="keyword"]')?.textContent ?? null),
    plain: inline[1].querySelector('[data-vx-line]').lastChild.textContent,
    uncolored: inline[1].querySelectorAll('[data-vx-token]').length,
    math: document.querySelector('math').textContent,
    format: all('[data-vx-block="json"] [data-vx-format]').map(el => el.dataset.vxFormat),
    missingHooks: all('main :is(a,button,input,select):not([data-vx-action])').length
  };
}

async function keyboard(page, assert) {
  await page.evaluate(() => document.querySelector('[data-vx-action="json-toggle"]').focus());
  const state = () => {
    const root = document.querySelector('[data-vx-format="json"]');
    return [document.activeElement.getAttribute('aria-expanded'), root.textContent.includes('order_123')];
  };
  assert.deepEqual(await page.evaluate(state), ['true', true]);
  await page.press('Enter');
  assert.deepEqual(await page.evaluate(state), ['false', false]);
  await page.press('Space');
  assert.deepEqual(await page.evaluate(state), ['true', true]);
}

function editFields() {
  const inputs = id => document.querySelectorAll('[data-vx-input="' + id + '"]');
  const results = [];
  function edit(id, raw) {
    const controls = inputs(id);
    const el = controls[0];
    if (el.localName === 'button') controls[raw].click();
    else if (el.type === 'checkbox') el.click();
    else {
      el.value = raw;
      el.dispatchEvent(new Event(el.localName === 'select' ? 'change' : 'input', { bubbles: true }));
    }
    const error = document.querySelector('[data-vx-error="' + id + '"]');
    results.push([el.getAttribute('aria-invalid'), !error.hidden && Boolean(error.textContent)]);
  }
  edit('quantity', '3');
  edit('quantity', '9');
  edit('cost', '50');
  edit('cost', '90');
  edit('note', 'book');
  edit('note', '');
  edit('online');
  edit('online');
  edit('size', 1);
  edit('size', 2);
  edit('zone', '1');
  edit('zone', '4');
  edit('prices', '10, 20');
  edit('prices', '10, 20, 30');
  return { edits: globalThis.fixture.edits, results, error: document.querySelector('[data-vx-error="note"]').textContent };
}

function scenario(lang) {
  return {
    name: 'components blocks, links, code, keyboard and input drafts in ' + lang,
    async run(context) {
      const { assert } = context;
      const page = await load(context);
      const view = await page.evaluate(inspect, lang);
      assert.equal(view.dir, lang === 'ar' ? 'rtl' : 'ltr');
      assert.deepEqual([...new Set(view.blocks)], [
        'p', 'h', 'list', 'callout', 'kv', 'table', 'code', 'json', 'diff', 'log', 'trace',
        'steps', 'proscons', 'cards', 'hypotheses', 'quiz', 'formula', 'figure'
      ]);
      assert.deepEqual(view.format, ['json', 'text', 'table', 'tokens', 'vector', 'matrix']);
      assert.equal(view.math, '2x');
      assert.equal(view.missingHooks, 0);
      assert.equal(view.unsafe, 0);
      assert.equal(view.hostile, '<img src=x onerror=alert(1)> </script> blocked ‹U+202E›');
      assert.ok(view.markers.includes('a‹U+202E›b‹U+200B›c'));
      assert.deepEqual(view.actions, [
        ['view', 'map'], ['entity', { type: 'entity', id: 'api' }], ['src', 'handler:12'],
        ['scenario', 'order', 'new'], ['step', 'order', 'new', 'read'], ['term', 'service']
      ]);
      assert.deepEqual(view.external, ['https://example.org/orders', 'noopener noreferrer', '_blank', 'example.org']);
      assert.equal(view.highlighted, '12');
      assert.equal(view.gaps, 2);
      assert.deepEqual(view.keywords, ['const', null, 'if']);
      assert.equal(view.plain, 'const total = 3;');
      assert.equal(view.uncolored, 0);
      await keyboard(page, assert);
      const { edits, results, error } = await page.evaluate(editFields);
      assert.deepEqual(edits.map(e => [e.id, e.raw, e.ok]), [
        ['quantity', '3', true], ['quantity', '9', false], ['cost', '50', true], ['cost', '90', false],
        ['note', 'book', true], ['note', '', false], ['online', false, false], ['online', true, true],
        ['size', 2, true], ['size', 3, false], ['zone', 'b', true], ['zone', 'e', false],
        ['prices', '10, 20', true], ['prices', '10, 20, 30', false]
      ]);
      assert.deepEqual(results, edits.map(e => [String(!e.ok), !e.ok]));
      assert.equal(error, lang === 'ar' ? 'اكتب ملاحظة' : 'Add a note');
      assert.deepEqual(await page.evaluate(language => {
        globalThis.fixture.mount(language, false);
        return [document.querySelectorAll('main a').length, document.querySelector('main').textContent.includes('Page')];
      }, lang), [0, true]);
      assert.deepEqual(page.errors, []);
    }
  };
}

export const tests = [scenario('ar'), scenario('en')];
