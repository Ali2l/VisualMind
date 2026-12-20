import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalize } from '../../engine/src/shared/normalize.js';
import { SCHEMAS } from '../../scripts/lib/schemas.mjs';
import { assemblePage } from '../../scripts/lib/page.mjs';

function writePage(env, lang, width) {
  const example = name => JSON.parse(readFileSync(join(env.repoRoot, 'examples', name + '.vx.json'), 'utf8'));
  const fixture = name => readFileSync(env.fixture('sandbox/' + name), 'utf8');
  const search = example('algorithm-binary-search').views[0];
  const pendulum = example('simulation-pendulum').views[0];
  const points = [{ x: 1, y: 2, text: 'First sample' }, { x: 2, y: 5, text: 'Second sample' }, [3, 1]];
  const charts = ['line', 'bar', 'scatter'].map(kind => ({
    id: kind, type: 'chart', kind, title: kind, x: { label: 'x' }, y: { label: 'y' },
    series: [{ name: 'A', points }, { name: 'B', points: [[1, 5], [2, 1], [3, 3]] }]
  }));
  const doc = normalize({
    vx: 1, meta: { title: { ar: 'تجربة', en: 'Experiment' }, lang, langs: ['ar', 'en'], basis: 'illustrative' },
    entities: { item: { name: 'Item' } },
    views: [
      search, pendulum, ...charts,
      { type: 'chart', id: 'curve', kind: 'function', title: 'Curve',
        x: { domain: [-2, 2] }, series: [{ name: 'Square', fn: 'x * x' }] },
      { type: 'chart', id: 'grid', kind: 'heatmap', title: 'Heatmap',
        matrix: { rows: ['A', 'B'], cols: ['X', 'Y'], values: [[1, 2], [3, 4]] } },
      { type: 'algorithm', id: 'author', title: 'Trace', tracer: { file: 'tracer.js' },
        inputs: [{ id: 'start', label: 'Start', type: 'number', value: 3 }] },
      { type: 'custom', id: 'counter', title: 'Counter', code: { file: 'view.js' } },
      { type: 'custom', id: 'hostile', title: 'Rejected', code: { file: 'hostile.js' } }
    ]
  }, SCHEMAS);
  // Supply resolved sources exactly as the renderer does after reading adjacent files.
  doc.rendered = { docId: '0123456789abcdef', created: '2026-01-01T00:00:00Z',
    generator: 'visual-explain 0.1.0', sources: {}, code: {
      'pendulum.js': pendulum.notes[0].code, 'tracer.js': fixture('tracer.js'),
      'view.js': fixture('view.js'), 'hostile.js': fixture('hostile.js')
    } };
  const { html } = assemblePage({ doc, rootDir: env.repoRoot, embedFont: false });
  const path = join(env.outDir, 'views-code-' + lang + '-' + width + '.html');
  writeFileSync(path, html);
  const url = pathToFileURL(path);
  url.hash = 'motion=instant&lang=' + lang;
  return url.href;
}

async function visit(page, assert, id, lang) {
  const info = await page.evaluate(async id => {
    await VX.ready;
    VX.go(id);
    await VX.settled();
    return [VX.state().view, VX.state().lang, VX.selfCheck(),
      document.documentElement.scrollWidth <= innerWidth + 1, VX.errors];
  }, id);
  assert.deepEqual(info, [id, lang, [], true, []]);
  assert.deepEqual(page.errors, []);
}

async function algorithm(page, assert) {
  const code = await page.evaluate(() => {
    const panel = document.querySelector('.vx-algo-panel');
    const scroll = panel.querySelector('.vx-code .vx-scroll');
    const lines = [...scroll.querySelectorAll('.vx-code-line')];
    const range = document.createRange();
    const cut = lines.filter(row => {
      range.selectNodeContents(row.lastElementChild);
      const { left, right } = scroll.getBoundingClientRect();
      return [...range.getClientRects()].some(box => box.left < left - 1 || box.right > right + 1);
    });
    return { cut: cut.map(row => row.dataset.vxLine), lines: lines.length,
      fits: scroll.scrollWidth <= scroll.clientWidth + 1 && panel.scrollWidth <= panel.clientWidth + 1,
      desktop: innerWidth === 1440, story: !!document.querySelector('.vx-step-card').offsetWidth,
      share: panel.clientWidth / panel.parentElement.clientWidth };
  });
  assert.ok(code.lines > 0);
  assert.deepEqual(code.cut, []);
  assert.equal(code.fits, true);
  if (code.desktop) {
    assert.equal(code.story, true);
    assert.ok(code.share > 0.32);
    const clipped = await page.evaluate(() => {
      const stage = document.querySelector('.vx-stage').getBoundingClientRect();
      const panel = document.querySelector('.vx-algo-panel').getBoundingClientRect();
      const body = document.querySelector('.vx-algo-body').getBoundingClientRect();
      const issues = [];
      for (let i = 0; i < VX.state().count; i++) {
        VX.seek(i);
        const cells = [...document.querySelectorAll('.vx-algo-body [data-vx-cell]')];
        if (cells.length !== 8) issues.push([i, cells.length]);
        for (const cell of cells) {
          const r = cell.getBoundingClientRect();
          if (!r.width || !r.height || r.left < Math.max(stage.left, body.left) - 1 ||
              r.right > Math.min(stage.right, body.right) + 1 || r.top < Math.max(stage.top, body.top) - 1 ||
              r.bottom > Math.min(stage.bottom, body.bottom, panel.top) + 1) issues.push([i, cell.dataset.vxCell]);
        }
      }
      VX.seek(0);
      return issues;
    });
    assert.deepEqual(clipped, []);
  }
  const result = await page.evaluate(() => {
    const root = document.querySelector('[data-vx-view=search]');
    const snapshot = () => [VX.state().position, root.textContent,
      ...Array.from(root.querySelectorAll('[data-vx-cell]'), el => el.dataset.vxState),
      ...Array.from(root.querySelectorAll('[data-vx-line][data-vx-active=true]'), el => el.dataset.vxLine)];
    const count = VX.state().count;
    const forward = [snapshot()], reverse = [];
    for (let i = 1; i < count; i++) { VX.next(); forward.push(snapshot()); }
    for (let i = count - 1; i >= 0; i--) { reverse.unshift(snapshot()); VX.prev(); }
    const field = document.querySelector('[data-vx-input=target]');
    field.value = '17';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-vx-action=apply]').click();
    const newCount = VX.state().count;
    VX.seek(newCount - 1);
    return { forward, reverse, count, newCount, event: root.querySelector('[data-vx-state=found]') !== null,
      counter: root.querySelector('[data-vx-counter=comparisons]').textContent };
  });
  assert.deepEqual(result.forward, result.reverse);
  assert.ok(result.forward.some(f => f.includes('compare')));
  assert.ok(result.forward.at(-1).includes('found'));
  assert.notEqual(result.count, result.newCount);
  assert.equal(result.event, false);
  assert.match(result.counter, /3/);
}

async function simulation(page, assert) {
  const result = await page.evaluate(async () => {
    const root = document.querySelector('[data-vx-view=pendulum]');
    const picture = () => root.querySelector('canvas').toDataURL();
    const initial = picture();
    const field = document.querySelector('[data-vx-input=length]');
    field.value = '1.8';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await VX.settled();
    const edited = picture();
    root.querySelector('[data-vx-action=step]').click();
    await VX.settled();
    const stepped = picture();
    const t = root.querySelector('[data-vx-time]').textContent;
    root.querySelector('[data-vx-action=reset]').click();
    await VX.settled();
    return [initial !== edited, stepped !== edited, picture() === edited, t,
      root.querySelector('[data-vx-time]').textContent, document.querySelectorAll('.vx-badge[data-vx-status=illustrative]').length === 1];
  });
  assert.deepEqual(result, [true, true, true, '0.008 s', '0.000 s', true]);
  const playback = await page.evaluate(async () => {
    VX.play();
    let timer, settled, running;
    try {
      settled = await Promise.race([
        VX.settled().then(() => true),
        new Promise(resolve => { timer = setTimeout(() => resolve(false), 2000); })
      ]);
      running = VX.state().playing;
    } finally {
      clearTimeout(timer);
      VX.pause();
    }
    await VX.settled();
    return [settled, running, VX.state().playing];
  });
  assert.deepEqual(playback, [true, true, false]);
}

function scenario(lang, width, height) {
  return {
    name: 'code views on a real page · ' + lang + ' · ' + width,
    async run(env) {
      const { assert } = env;
      const page = await env.newPage({ width, height, mobile: width === 390 });
      const dialogs = [];
      const listener = (method, event) => {
        if (method !== 'Page.javascriptDialogOpening') return;
        dialogs.push(event.message);
        page.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
      };
      page.pipe.on(page.sessionId, listener);
      try {
        await page.goto(writePage(env, lang, width), { waitFor: 'Boolean(globalThis.VX)' });
        const go = id => visit(page, assert, id, lang);
        await go('search');
        await algorithm(page, assert);
        await go('pendulum');
        await simulation(page, assert);
        for (const id of ['line', 'bar', 'scatter', 'curve', 'grid']) {
          await go(id);
          if (id === 'line') {
            const selection = await page.evaluate(() => {
              const button = document.querySelector('[data-vx-action=chart-point]');
              button.focus();
              button.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true, cancelable: true }));
              button.click();
              return VX.state().selection;
            });
            assert.equal(selection.id, 'p0.1');
          }
          await page.evaluate(() => document.querySelector('[data-vx-action=chart-table]').click());
          await page.waitFor('document.querySelector("[data-vx-view] tbody tr")');
          assert.equal(await page.evaluate(() => document.querySelector('[data-vx-view] tbody').rows.length),
            id === 'curve' ? 200 : id === 'grid' ? 4 : 6);
        }
        await go('author');
        await page.evaluate(() => document.querySelector('[data-vx-playback] [data-vx-action=next]').click());
        assert.equal(await page.evaluate(() => document.querySelectorAll('[data-vx-view=author] [data-vx-cell]').length), 2);
        await go('counter');
        await page.click('[data-vx-tree] button');
        await page.waitFor('document.querySelector("[data-vx-tree]").textContent === "1"');
        assert.equal(await page.evaluate(() => VX.state().selection.id), 'item');
        const before = await page.evaluate(() => location.pathname);
        const failure = await page.evaluate(async () => {
          VX.select(null);
          VX.go('hostile');
          await VX.settled();
          const tree = document.querySelector('[data-vx-tree]');
          return [!!tree.querySelector('[data-vx-error=view]'), !!tree.querySelector('script, button, [onclick]'),
            VX.state().selection, location.pathname, VX.errors.map(e => e.source)];
        });
        assert.deepEqual(failure.slice(0, 4), [true, false, null, before]);
        assert.ok(failure[4].includes('worker') && failure[4].every(source => source === 'worker'));
        assert.equal(await page.evaluate(async () => {
          VX.go('search');
          await VX.settled();
          VX.seek(0);
          return VX.next().position;
        }), 1);
        assert.deepEqual(page.externalRequests, []);
        assert.deepEqual(dialogs, []);
        assert.deepEqual(page.errors, []);
      } finally {
        page.pipe.off(page.sessionId, listener);
      }
    }
  };
}

export const tests = ['ar', 'en'].flatMap(lang => [scenario(lang, 1440, 900), scenario(lang, 390, 844)]);
