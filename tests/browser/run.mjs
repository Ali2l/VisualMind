import assert from 'node:assert/strict';
import { mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { BrowserUnavailableError, launchBrowser } from '../../scripts/lib/cdp.mjs';

const { values } = parseArgs({ options: {
  filter: { type: 'string', default: '' },
  browser: { type: 'string' },
  shots: { type: 'string' }
} });
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const testDir = join(repoRoot, 'tests/browser');
const outDir = resolve(values.shots ?? join(repoRoot, 'tests/.out'));
const fixture = name => join(repoRoot, 'tests/fixtures', name);

async function discover() {
  const files = readdirSync(testDir).filter(name => name.endsWith('.test.mjs')).sort();
  // The driver's last case closes the shared browser and checks profile cleanup.
  const ordered = files.filter(name => name !== 'driver.test.mjs');
  if (files.includes('driver.test.mjs')) ordered.push('driver.test.mjs');
  const selected = [];
  for (const name of ordered) {
    const { tests } = await import(pathToFileURL(join(testDir, name)).href);
    selected.push(...tests.filter(test => test.name.includes(values.filter)));
  }
  return selected;
}

async function runTest(browser, { name, run }) {
  const pages = [];
  async function newPage(options) {
    const page = await browser.newPage(options);
    pages.push(page);
    // The temporary Chrome profile can share file: storage across tests.
    // A new tab has fresh session storage, which survives Page.reload.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      try {
        if (location.protocol === 'file:' && !sessionStorage.getItem('vx:testStarted')) {
          localStorage.clear();
          sessionStorage.setItem('vx:testStarted', '1');
        }
      } catch { /* File storage can be unavailable. */ }
    ` });
    return page;
  }
  try {
    await run({ browser, newPage, fixture, assert, outDir, repoRoot });
    console.log(`ok - ${name}`);
    return true;
  } catch (error) {
    const path = join(outDir, name.replace(/[^a-z0-9_-]+/gi, '-') + '.png');
    let shot = 'no open page';
    for (const page of pages.reverse()) {
      try {
        await page.screenshot({ path });
        shot = path;
        break;
      } catch (captureError) {
        shot = captureError.message;
      }
    }
    const message = `not ok - ${name} - ${error} - screenshot: ${shot}`;
    console.error(message.replace(/[\r\n]+/g, ' '));
    return false;
  } finally {
    for (const page of pages) await page.close().catch(() => {});
  }
}

async function main() {
  const tests = await discover();
  const browser = await launchBrowser({ browserPath: values.browser });
  try {
    mkdirSync(outDir, { recursive: true });
    let failed = false;
    for (const test of tests) {
      if (!await runTest(browser, test)) failed = true;
    }
    return failed ? 1 : 0;
  } finally {
    await browser.close();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  if (!(error instanceof BrowserUnavailableError)) throw error;
  console.error(`SKIPPED: ${error.reason} - ${error.message.replace(/[\r\n]+/g, ' ')}`);
  process.exitCode = 2;
}
