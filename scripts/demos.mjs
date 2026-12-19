import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { makeFixtureRepo } from '../tests/fixtures/make-fixture-repo.mjs';
import { runCheck } from './lib/check.mjs';
import { loadConfig } from './lib/config.mjs';
import { render } from './lib/render.mjs';

const skill = fileURLToPath(new URL('../', import.meta.url));
const demos = [
  '1-architecture', '2-algorithm', '3-request-lifecycle', '4-ai-concept',
  '5-physics', '6-changes', '7-skill-architecture'
];

export function demoReport(receipt, result) {
  const status = result ? ' check=' + result.status + (result.reason ? ' (' + result.reason + ')' : '') : '';
  const findings = new Set((result?.findings ?? []).map(({ type, view, ids, note }) =>
    JSON.stringify({ type, view, ids, note })));
  const lines = [receipt.html + ' warnings=' + receipt.warnings.length + status];
  for (const finding of findings) lines.push('  ' + finding);
  return { lines, exit: result?.status === 'failed' ? 1 : 0 };
}

export function demoError(spec, error) {
  let location = error.path ?? '';
  if (error.code === 'E053') {
    const { sources } = JSON.parse(readFileSync(spec, 'utf8'));
    const refs = Object.entries(sources ?? {}).filter(([, source]) => source.path === error.path)
      .map(([id, source]) => id + (source.lines ? ':' + source.lines.join('-') : ''));
    if (refs.length) location += ' (source ' + refs.join(', ') + ')';
  }
  return [error.code ?? 'error', location, error.message].filter(Boolean).join(' ').replace(/[\r\n]+/g, ' ');
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' }, check: { type: 'boolean' } } });
  const { config } = loadConfig();
  for (const name of demos) {
    const spec = join(skill, 'examples', 'demos', name + '.vx.json');
    // Without an explicit destination, the specs' project selects the demos library folder.
    const out = values.out && join(values.out, name + '.html');
    let temp, root, receipt;
    try {
      if (name === '6-changes') {
        temp = mkdtempSync(join(tmpdir(), 'vx-demos-'));
        root = (await makeFixtureRepo(temp, { withUncommitted: false })).root;
      } else if (name === '7-skill-architecture') {
        root = skill;
      }
      receipt = await render(spec, { out, root, config });
      const result = values.check && await runCheck(receipt.html, { mobile: true });
      const { lines, exit } = demoReport(receipt, result);
      console.log(lines.join('\n'));
      if (exit) process.exitCode = exit;
    } catch (error) {
      const file = receipt?.html ?? spec;
      const status = values.check ? ' check=' + (receipt ? 'failed' : 'skipped') : '';
      console.error(file + ' warnings=' + (receipt?.warnings.length ?? 'n/a') + status + ' ' + demoError(spec, error));
      process.exitCode = 1;
    } finally {
      if (temp) rmSync(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
