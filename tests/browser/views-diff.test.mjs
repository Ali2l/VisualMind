import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeFixtureRepo } from '../fixtures/make-fixture-repo.mjs';

const action = name => '[data-vx-action="' + name + '"]';
const settle = page => page.evaluate(async () => { await VX.ready; await VX.settled(); });

async function open(env, dir, example, mobile, lang, root) {
  const out = join(dir, example + '.html');
  const args = ['scripts/vx.mjs', 'render', 'examples/' + example + '.vx.json', '--out', out];
  if (root) args.push('--root', root);
  execFileSync(process.execPath, args, { cwd: env.repoRoot, shell: false });
  const url = pathToFileURL(out);
  url.hash = 'motion=instant&lang=' + lang;
  const page = await env.newPage(mobile ? { width: 390, height: 844, mobile: true } : { width: 1440, height: 900 });
  await page.goto(url.href, { waitFor: 'Boolean(globalThis.VX)' });
  await settle(page);
  env.assert.deepEqual(await page.evaluate(() => [VX.state().lang, document.documentElement.dir]),
    [lang, lang === 'ar' ? 'rtl' : 'ltr']);
  return page;
}

async function clean(page, assert) {
  await settle(page);
  assert.deepEqual(await page.evaluate(() => VX.selfCheck()), []);
  assert.deepEqual(await page.evaluate(() => VX.errors), []);
  assert.deepEqual(page.errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function checkChanges(env, dir, mobile, lang) {
  const { assert } = env;
  const { root, branches } = await makeFixtureRepo(join(dir, 'repo'));
  const page = await open(env, dir, 'changes-fixture', mobile, lang, root);
  await clean(page, assert);
  await page.click(action('mode-files'));
  const files = await page.evaluate(() => [...document.querySelectorAll('button[data-vx-file]')]
    .map(el => [el.dataset.vxFileStatus, el.textContent]));
  assert.deepEqual(files.map(f => f[0]), ['modified', 'modified']);
  assert.match(files[0][1], /src\/orders\.js.*\+6−2/);
  assert.match(files[1][1], /test\/orders\.test\.js.*\+5−0/);
  const header = await page.evaluate(() => document.querySelector('[data-vx-git="range"]').parentElement.innerText);
  assert.ok(header.includes(branches.main.slice(0, 12)));
  assert.ok(header.includes(branches['feature/idempotency'].slice(0, 12)));
  assert.match(header, lang === 'ar' ? /نطاق المراجعات/ : /Revision range/);
  const diff = mode => page.evaluate(layout => {
    const el = document.querySelector('[data-vx-diff="' + layout + '"] pre');
    return [getComputedStyle(el).direction, el.querySelector('[data-vx-hunk]').textContent,
      [...el.querySelectorAll('[data-vx-change="added"]')].map(row => row.textContent).join('\n')];
  }, mode);
  const unified = await diff('unified');
  assert.equal(unified[0], 'ltr');
  assert.match(unified[1], /^@@ -2,11 \+2,15 @@/);
  assert.match(unified[2], /if \(original\) return original/);
  await clean(page, assert);
  await page.click(action('diff-side-by-side'));
  const split = await diff('side-by-side');
  assert.deepEqual(split.slice(0, 2), unified.slice(0, 2));
  assert.match(split[2], /if \(original\) return original/);
  await page.click('[data-vx-files] [data-vx-action="hunk"][data-vx-target="file.2"]');
  assert.equal(await page.evaluate(() => VX.state().selection.id), 'file.2');
  assert.match(await page.evaluate(() => document.querySelector('[data-vx-hunk][data-vx-active="true"]').textContent),
    /^@@ -27,3 \+27,8 @@/);
  assert.match((await diff('side-by-side'))[2], /assert.equal\(createOrder/);
  await clean(page, assert);
  await page.press('Escape');
  await page.click(action('mode-overlay'));
  assert.ok(await page.evaluate(() => !!document.querySelector('[data-vx-node="replay"][aria-pressed="true"]')));
  await page.click(action('mode-before'));
  assert.equal(await page.evaluate(() => document.querySelector('[data-vx-node="replay"]') === null), true);
  await clean(page, assert);
}

async function checkCompare(env, dir, mobile, lang) {
  const { assert } = env;
  const page = await open(env, dir, 'compare-rest-graphql', mobile, lang);
  const result = await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('[data-vx-pane]')].map(el => el.getBoundingClientRect());
    return [VX.state().count, VX.state().panes.map(p => p.scenario), b.top >= a.bottom,
      document.querySelector('[data-vx-mark="fork"]').title];
  });
  assert.deepEqual(result, [4, ['resource', 'invalid'], mobile,
    lang === 'ar' ? 'هنا يفترق المساران' : 'Paths diverge here']);
  await page.click(action('more'));
  await page.click(action('overview'));
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-vx-panel="criteria"] [data-vx-best="true"]')]
    .map(el => el.cellIndex)), [2, 1]);
  await page.click(action('close-details'));
  await page.click('[data-vx-pane="0"] button[data-vx-node="shop"]');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-vx-pane] [data-vx-node="shop"][aria-pressed="true"]').length), 2);
  await page.evaluate(() => VX.seek(3));
  assert.deepEqual(await page.evaluate(() => VX.state().panes.map(p => p.position)), [3, 2]);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-vx-ended="true"]')]
    .map(el => el.dataset.vxOutcome)), ['success', 'failure']);
  await clean(page, assert);
  await page.press('Escape');
  await page.click(action('mode-overlay'));
  assert.equal(await page.evaluate(() => VX.state().count), null);
  assert.deepEqual(await page.evaluate(() => ['rest', 'graphql'].map(id =>
    document.querySelector('[data-vx-node="' + id + '"]').dataset.vxChange)), ['removed', 'added']);
  await clean(page, assert);
  await page.click(action('mode-side'));
  await page.evaluate(() => VX.restart());
  assert.deepEqual(await page.evaluate(() => VX.state().panes.map(p => p.position)), [-1, -1]);
  await clean(page, assert);
}

export const tests = [false, true].flatMap(mobile => ['ar', 'en'].flatMap(lang =>
  [checkChanges, checkCompare].map(check => ({
    name: 'views-diff ' + check.name + ' ' + lang + ' ' + (mobile ? '390x844' : '1440x900'),
    async run(env) {
      const dir = mkdtempSync(join(tmpdir(), 'vx-views-diff-'));
      try { await check(env, dir, mobile, lang); }
      finally { rmSync(dir, { recursive: true, force: true }); }
    }
  }))));
