import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PageError } from '../../scripts/lib/cdp.mjs';

function scenario(name, check) {
  return {
    name,
    async run(ctx) {
      const page = await ctx.newPage();
      await page.goto(ctx.fixture('driver-page.html'), { waitFor: 'document.readyState === "complete"' });
      await check(page, ctx);
    }
  };
}

export const tests = [
  scenario('evaluate returns values and awaits promises', async (page, { assert }) => {
    assert.equal(await page.evaluate('2 + 3'), 5);
    assert.deepEqual(await page.evaluate(async (a, b) => ({ sum: a + b }), 4, 5), { sum: 9 });
    await assert.rejects(page.evaluate(() => { throw new Error('page-side failure'); }), error =>
      error instanceof PageError && error.stack.includes('page-side failure'));
  }),

  scenario('trusted click changes the DOM', async (page, { assert }) => {
    await page.click('#change');
    assert.equal(await page.evaluate(() => document.querySelector('#change').textContent), 'Clicked');
  }),

  scenario('press delivers ArrowRight, Escape and ?', async (page, { assert }) => {
    for (const key of ['ArrowRight', 'Escape', '?']) {
      await page.press(key);
      assert.equal(await page.evaluate(() => document.querySelector('#key').textContent), key);
    }
  }),

  scenario('type inserts Arabic text', async (page, { assert }) => {
    const text = 'مرحباً بالعالم';
    await page.type('#text', text);
    assert.equal(await page.evaluate(() => document.querySelector('#text').value), text);
  }),

  scenario('dark and reduced-motion emulation change computed styles', async (page, { assert }) => {
    const styles = () => {
      const style = getComputedStyle(document.body);
      return [style.backgroundColor, style.transitionDuration];
    };
    assert.deepEqual(await page.evaluate(styles), ['rgb(255, 255, 255)', '1s']);
    await page.emulate({ colorScheme: 'dark', reducedMotion: true });
    assert.deepEqual(await page.evaluate(styles), ['rgb(11, 16, 32)', '0s']);
  }),

  scenario('mobile viewport applies the viewport meta tag and pixel ratio', async (page, { assert }) => {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    assert.deepEqual(await page.evaluate(() => [innerWidth, devicePixelRatio]), [390, 3]);
  }),

  scenario('screenshot writes a viewport-sized PNG', async (page, { assert, outDir }) => {
    const path = join(outDir, 'driver-viewport.png');
    const shot = await page.screenshot({ path });
    const png = readFileSync(path);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1440, 900]);
    assert.deepEqual(shot, { path, width: 1440, height: 900, bytes: png.length });
  }),

  scenario('page errors capture console errors and uncaught exceptions', async (page, { assert }) => {
    await page.click('#throw');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    assert.ok(page.errors.some(e => e.type === 'console-error' && e.text === 'fixture console error'));
    assert.ok(page.errors.some(e => e.type === 'exception' && e.text.includes('fixture exception')));
  }),

  scenario('external fetch is blocked and recorded', async (page, { assert }) => {
    await page.click('#fetch');
    await page.waitFor('document.querySelector("#status").textContent === "failed"');
    assert.ok(page.externalRequests.some(request => request.url === 'https://example.invalid/x'));
    assert.ok(page.console.some(entry => entry.text.includes('ERR_BLOCKED_BY_CLIENT')));
  }),

  {
    name: 'browser close removes the temporary profile',
    async run({ browser, assert }) {
      const dir = browser.userDataDir;
      assert.ok(existsSync(dir));
      await browser.close();
      assert.equal(existsSync(dir), false);
    }
  }
];
