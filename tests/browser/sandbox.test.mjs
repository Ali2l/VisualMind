import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from '../../scripts/lib/bundle.mjs';
import { buildCsp, cspHash, escapeJsonForHtml, escapeScriptText, fillTemplate, toAsciiScript } from '../../scripts/lib/inline.mjs';
import { WORKER_REQUEST_MS } from '../../engine/src/shared/caps.js';

function writePage({ repoRoot, fixture, outDir }) {
  const read = name => readFileSync(join(repoRoot, name), 'utf8');
  const script = source => toAsciiScript(escapeScriptText(source));
  const vendor = script(read('engine/dist/vendor.js'));
  const engine = script(bundle({ entry: 'tests/fixtures/sandbox-entry.js', rootDir: repoRoot }).code);
  const code = Object.create(null);
  const files = [];
  for (const [name, surface] of [['tracer', 'tracer'], ['model', 'model'], ['view', 'view'], ['loop', 'tracer'], ['hostile', 'view']]) {
    const id = name + '.js';
    files.push({ id, surface });
    code[id] = readFileSync(fixture('sandbox/' + id), 'utf8');
  }
  const docId = '0123456789abcdef';
  const doc = escapeJsonForHtml(JSON.stringify({ files, rendered: { docId, code } }));
  const html = fillTemplate(read('engine/template.html'), {
    LANG: 'en', DIR: 'ltr', TITLE: 'Sandbox', HEADING: 'Sandbox', DOC: doc, DOC_ID: docId,
    DOC_HASH: createHash('sha256').update(doc).digest('hex'), VERSION: JSON.parse(read('package.json')).version,
    POLICY: buildCsp({ scriptHashes: [cspHash(vendor), cspHash(engine)] }),
    VENDOR: vendor, ENGINE: engine, WORKER: script(read('engine/dist/sandbox.js')),
    CSS: read('engine/dist/vx.css'), NOTICES: '<!-- dagre and Prism (MIT) -->'
  });
  const path = join(outDir, 'sandbox.html');
  writeFileSync(path, html);
  return path;
}

function scenario(name, check) {
  return {
    name: 'sandbox ' + name,
    async run(ctx) {
      const page = await ctx.newPage();
      const dialogs = [];
      const listener = (method, event) => {
        if (method !== 'Page.javascriptDialogOpening') return;
        dialogs.push(event.message);
        page.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
      };
      page.pipe.on(page.sessionId, listener);
      try {
        await page.goto(writePage(ctx), { waitFor: 'Boolean(globalThis.fixture)' });
        await check(page, ctx.assert);
        ctx.assert.deepEqual(dialogs, []);
        ctx.assert.deepEqual(page.externalRequests, []);
        ctx.assert.deepEqual(page.errors, []);
        const violations = await page.evaluate(() => fixture.violations);
        for (const { source, directive } of violations) {
          ctx.assert.ok(source.startsWith('blob:') && ['connect-src', 'script-src', 'require-trusted-types-for'].includes(directive));
        }
      } finally {
        page.pipe.off(page.sessionId, listener);
      }
    }
  };
}

export const tests = [
  scenario('tracing, deterministic simulation and custom button event', async (page, assert) => {
    assert.deepEqual(await page.evaluate(() => fixture.trace()), [[3], [3, 4]]);
    const { draws, distance, time } = await page.evaluate(() => fixture.model());
    assert.equal(draws, 61);
    assert.ok(Math.abs(distance - 10) < 1e-8 && Math.abs(time - 0.5) < 1e-8);
    await page.evaluate(() => fixture.view('view.js'));
    const button = '[data-vx-stage] button';
    assert.equal(await page.evaluate(() => document.querySelector('[data-vx-stage]').textContent), '0');
    await page.click(button);
    await page.waitFor('document.querySelector("[data-vx-stage]").textContent === "1"');
    assert.deepEqual(await page.evaluate(() => fixture.selected), ['item']);
    assert.deepEqual(await page.evaluate(() => fixture.errors), []);
  }),

  scenario('timeout, restart, session recovery and second overrun', async (page, assert) => {
    await page.evaluate(() => fixture.model());
    for (let count = 1; count <= 2; count++) {
      const result = await page.evaluate(async () => {
        let responsive = false;
        const start = performance.now();
        setTimeout(() => { responsive = true; }, 30);
        try {
          await fixture.sandbox.trace('loop.js', {});
        } catch (error) {
          return { error, elapsed: performance.now() - start, responsive, state: fixture.sandbox.state() };
        }
      });
      assert.ok(result.responsive);
      assert.match(result.error.message, /budget/);
      assert.ok(result.elapsed >= WORKER_REQUEST_MS - 5 && result.elapsed < WORKER_REQUEST_MS * 4);
      assert.equal(result.state.running, false);
      assert.equal(result.state.overruns['loop.js'], count);
      assert.equal(result.state.failed.includes('loop.js'), count === 2);
      assert.deepEqual(await page.evaluate(() => fixture.trace()), [[3], [3, 4]]);
      assert.deepEqual(await page.evaluate(() => [fixture.sim.value.time, fixture.sim.playing]), [0, false]);
    }
  }),

  scenario('hostile code cannot replace previous content or trigger a selection', async (page, assert) => {
    const error = await page.evaluate(() => fixture.view('hostile.js').catch(finding => finding));
    assert.equal(error.source, 'worker');
    assert.match(error.message, /Invalid custom element tree/);
    assert.deepEqual(await page.evaluate(() => fixture.errors), [error]);
    assert.deepEqual(await page.evaluate(() => fixture.selected), []);
    assert.equal(await page.evaluate(() => document.querySelector('[data-vx-stage]').textContent), 'previous');
  }),

  scenario('Trusted Types refuses a Blob URL issued elsewhere', async (page, assert) => {
    assert.equal(await page.evaluate(() => {
      const url = URL.createObjectURL(new Blob(['']));
      try {
        fixture.policy.createScriptURL(url);
        return false;
      } catch (error) {
        return error instanceof TypeError && error.message === 'vx: not an engine URL';
      } finally {
        URL.revokeObjectURL(url);
      }
    }), true);
  })
];
