import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCheck } from '../../scripts/lib/check.mjs';
import { render } from '../../scripts/lib/render.mjs';
import { makeFixtureRepo } from '../fixtures/make-fixture-repo.mjs';

function demo(name, inspect) {
  return {
    name: 'check rendered demo ' + name,
    async run({ repoRoot, newPage, assert }) {
      const dir = mkdtempSync(join(tmpdir(), 'vx-check-demo-'));
      try {
        const root = name === '6-changes'
          ? (await makeFixtureRepo(join(dir, 'repo'), { withUncommitted: false })).root : undefined;
        const { html } = await render(join(repoRoot, 'examples/demos', name + '.vx.json'), {
          out: join(dir, 'demo.html'), root
        });
        const report = await runCheck(html);
        assert.equal(report.status, 'passed', JSON.stringify(report));
        if (!inspect) return;
        const page = await newPage({ reducedMotion: true });
        await page.goto(html, { waitFor: 'Boolean(globalThis.VX)' });
        await page.evaluate(async () => { await VX.ready; VX.configure({ motion: 'instant' }); });
        await inspect(page, assert);
        assert.deepEqual(page.errors, []);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  };
}

function failure(name, type) {
  return {
    name: 'check refuses ' + name,
    async run({ fixture, assert }) {
      const report = await runCheck(fixture('check/' + name + '.html'));
      assert.equal(report.status, 'failed', JSON.stringify(report));
      assert.ok(report.findings.some(item => item.type === type), JSON.stringify(report));
      assert.deepEqual(report.screenshots, []);
    }
  };
}

export const tests = [
  demo('3-request-lifecycle', async (page, assert) => {
    const result = await page.evaluate(async () => {
      const fit = () => !!document.querySelector('[data-vx-action="fit"]');
      VX.go('waiting');
      VX.seek(0);
      await VX.settled();
      const timelineFit = fit();
      document.querySelector('.vx-time-axis').click();
      const moment = VX.state().position;
      VX.go('payload');
      await VX.settled();
      const cards = [...document.querySelectorAll('.vx-stage-title[data-vx-action="seek"]')];
      const reached = cards.every(card => {
        VX.seek(-1);
        card.click();
        return VX.state().position === Number(card.dataset.vxBeat);
      });
      return { timelineFit, moment, dataFit: fit(), hasCards: cards.length > 0, reached };
    });
    assert.deepEqual(result, { timelineFit: false, moment: 1, dataFit: false, hasCards: true, reached: true });
  }),
  demo('4-ai-concept', async (page, assert) => {
    const result = await page.evaluate(async () => {
      const tiny = () => VX.selfCheck().some(item => item.type === 'tiny');
      VX.lang('ar');
      VX.go('encode');
      await VX.settled();
      const explicit = !document.querySelector('[data-vx-action="fit"]') &&
        !!document.querySelector('input[data-vx-action="seek"]:enabled');
      VX.go('normalize');
      await VX.settled();
      const formula = document.querySelector('.vx-stage math');
      const fraction = formula.querySelector('mfrac mi');
      fraction.style.fontSize = '8px';
      const fractionFlagged = tiny();
      formula.querySelector('mi').style.fontSize = '8px';
      const baseFlagged = tiny();
      VX.go('sample');
      await VX.settled();
      const labels = [...document.querySelectorAll('.vx-custom-tree small')]
        .filter(el => /\p{Script=Arabic}/u.test(el.textContent));
      return { explicit, fractionFlagged, baseFlagged, readable: labels.length > 0 &&
        labels.every(el => parseFloat(getComputedStyle(el).fontSize) >= 13), sampleFlagged: tiny() };
    });
    assert.deepEqual(result, { explicit: true, fractionFlagged: false, baseFlagged: true,
      readable: true, sampleFlagged: false });
  }),
  demo('5-physics'),
  demo('6-changes', async (page, assert) => {
    const result = await page.evaluate(async () => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      VX.lang('en');
      VX.go('clock');
      await VX.settled();
      const buttons = [...document.querySelectorAll('.vx-stage [data-vx-action="copy-path"]')];
      const manual = buttons.map(button => {
        button.click();
        return [document.getSelection().toString(), button.textContent];
      });
      let path;
      Object.defineProperty(navigator, 'clipboard', { value: { async writeText(text) { path = text; } } });
      buttons[0].click();
      await Promise.resolve();
      return { manual, copied: [path, buttons[0].textContent] };
    });
    assert.deepEqual(result, { manual: [['src/worker.js', 'Press Ctrl+C'], ['test/orders.test.js', 'Press Ctrl+C']],
      copied: ['src/worker.js', 'Copied'] });
  }),
  {
    name: 'check bounds a stalled simulation step and names the affected view',
    async run({ fixture, outDir, assert }) {
      const path = join(outDir, 'stalled-step.html');
      const html = readFileSync(fixture('check/healthy.html'), 'utf8')
        .replace('"type": "graph"', '"type": "simulation"')
        .replace('</body>', '<script>VX.player = () => ({ step: () => new Promise(() => {}) });</script></body>');
      writeFileSync(path, html);
      const report = await runCheck(path, { timeout: 30 });
      assert.equal(report.status, 'failed', JSON.stringify(report));
      assert.ok(report.findings.some(f => f.type === 'timeout' && f.view === 'orders' &&
        f.note.includes('Simulation step 1')), JSON.stringify(report));
    }
  },
  {
    name: 'request lifecycle checks, sequence scrolling and graph playback across views',
    async run({ fixture, assert, newPage }) {
      const dir = mkdtempSync(join(tmpdir(), 'vx-lifecycle-'));
      try {
        const doc = JSON.parse(readFileSync(fixture('graph.doc.json'), 'utf8'));
        delete doc.flows.lookup;
        const detail = doc.views[1];
        doc.views = [
          { id: 'sequence', type: 'sequence', title: 'Messages', flow: detail.flow, reveal: 'all' },
          { id: 'notes', type: 'notes', title: 'Notes', blocks: [{ t: 'steps', items: ['Verify', 'Save'] }] },
          detail
        ];
        const file = join(dir, 'lifecycle.vx.json');
        writeFileSync(file, JSON.stringify(doc));
        const { html } = await render(file, { out: join(dir, 'lifecycle.html') });
        // Exercising Predict in the first view must not pause playback in detail.
        const report = await runCheck(html);
        assert.equal(report.status, 'passed', JSON.stringify(report));
        const page = await newPage({ reducedMotion: true });
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
          Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('Storage denied'); } });
        ` });
        await page.goto(html, { waitFor: 'Boolean(globalThis.VX)' });
        const sequence = await page.evaluate(async () => {
          await VX.ready;
          VX.go('sequence');
          VX.seek(9);
          await VX.settled();
          const scroll = document.querySelector('.vx-flow-scroll');
          const tall = scroll.scrollHeight > scroll.clientHeight;
          const fit = !!document.querySelector('[data-vx-action="fit"]');
          const findings = VX.selfCheck();
          document.querySelector('[data-vx-key="row.check-token"]').click();
          return { tall, fit, findings, position: VX.state().position };
        });
        assert.deepEqual(sequence, { tall: true, fit: false, findings: [], position: 1 });
        await page.evaluate(() => VX.go('notes'));
        await page.click('[data-vx-action="check"][data-vx-step="1"]');
        const key = 'views[1].blocks[0]';
        assert.deepEqual(await page.evaluate(() => VX.state().checks), { [key]: [1] });
        await page.evaluate(() => VX.lang('en'));
        assert.equal(await page.evaluate(() => document.querySelector('[data-vx-action="check"][data-vx-step="1"]').checked), true);
        await page.click('[data-vx-action="clear-checks"]');
        assert.deepEqual(await page.evaluate(() => VX.state().checks), { [key]: [] });
        const playback = await page.evaluate(async () => {
          VX.go('detail');
          VX.configure({ motion: 'instant' });
          await VX.settled();
          const read = () => ({
            state: VX.state(),
            marks: [...document.querySelectorAll('.vg-world :is([data-visited], .vg-marks, .vg-packet)')]
              .map(el => [{ ...el.dataset }, el.textContent, el.style.transform])
          });
          const positions = Array.from({ length: VX.state().count }, (_, i) => i);
          const direct = positions.map(i => { VX.seek(i); return read(); });
          VX.seek(-1);
          const forward = positions.map(() => { VX.next(); return read(); });
          return { direct, forward };
        });
        assert.equal(playback.direct.length, 10);
        assert.ok(playback.direct[8].marks.some(([mark]) => mark.vxDocked === 'emit'));
        assert.deepEqual(playback.forward, playback.direct);
        assert.deepEqual(page.errors, []);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  },
  {
    name: 'check passes on the rendered booking flow and its real shell controls',
    async run({ repoRoot, assert }) {
      const dir = mkdtempSync(join(tmpdir(), 'vx-check-'));
      try {
        const { html } = await render(join(repoRoot, 'examples/flow-notes.vx.json'), {
          out: join(dir, 'booking.html')
        });
        const report = await runCheck(html);
        assert.equal(report.status, 'passed', JSON.stringify(report));
        assert.equal(report.reason, null);
        assert.deepEqual(report.findings, []);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  },
  {
    name: 'check exercises a healthy flow on desktop and mobile and saves one PNG per language',
    async run({ fixture, assert, outDir }) {
      const shots = join(outDir, 'check');
      const report = await runCheck(fixture('check/healthy.html'), { mobile: true, shots });
      assert.equal(report.status, 'passed', JSON.stringify(report));
      assert.equal(report.reason, null);
      assert.deepEqual(report.findings, []);
      assert.deepEqual(report.screenshots, ['orders-en.png', 'orders-ar.png'].map(name => join(shots, name)));
      for (const path of report.screenshots) {
        const png = readFileSync(path);
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1440, 900]);
      }
    }
  },
  failure('page-error', 'page-error'),
  failure('external-request', 'external-request'),
  failure('dialog', 'dialog'),
  failure('download', 'download'),
  failure('overlap', 'overlap'),
  failure('never-ready', 'ready')
];
