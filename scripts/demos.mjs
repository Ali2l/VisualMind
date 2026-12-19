import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { makeFixtureRepo } from '../tests/fixtures/make-fixture-repo.mjs';
import { runCheck } from './lib/check.mjs';
import { loadConfig } from './lib/config.mjs';
import { render } from './lib/render.mjs';

const skill = fileURLToPath(new URL('../', import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string' }, check: { type: 'boolean' } } });
const { config } = loadConfig();
const demos = [
  '1-architecture', '2-algorithm', '3-request-lifecycle', '4-ai-concept',
  '5-physics', '6-changes', '7-skill-architecture'
];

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
    const status = result ? ' check=' + result.status + (result.reason ? ' (' + result.reason + ')' : '') : '';
    console.log(receipt.html + ' warnings=' + receipt.warnings.length + status);
    if (result?.status === 'failed') process.exitCode = 1;
  } catch (error) {
    const file = receipt?.html ?? spec;
    const status = values.check ? ' check=' + (receipt ? 'failed' : 'skipped') : '';
    console.error(file + ' warnings=' + (receipt?.warnings.length ?? 'n/a') + status +
      ' ' + (error.code ?? 'error') + ' ' + error.message.replace(/[\r\n]+/g, ' '));
    process.exitCode = 1;
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
  }
}
