import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCheck } from '../../scripts/lib/check.mjs';
import { render } from '../../scripts/lib/render.mjs';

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
