import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
