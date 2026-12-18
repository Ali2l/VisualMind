import { randomUUID } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDistFresh } from './build-lib.mjs';
import { findBrowser } from './chrome.mjs';
import { checkInstall } from './install-lib.mjs';
import { ensureLibrary } from './library.mjs';
import { verifyVendor } from './vendor.mjs';

function writable(config) {
  const file = join(ensureLibrary(config), '.vx-probe-' + randomUUID());
  writeFileSync(file, '', { flag: 'wx', mode: 0o600 });
  unlinkSync(file);
  return true;
}

function probe(check) {
  try {
    return check();
  } catch {
    return false;
  }
}

async function skills() {
  try {
    const { problems, warnings } = await checkInstall({ probeHosts: false });
    const claude = join(homedir(), '.claude', 'skills', 'visual-explain');
    const forClaude = line => line.includes(claude);
    return {
      agents: !problems.some(line => !forClaude(line)) && !warnings.length,
      claude: !problems.some(forClaude)
    };
  } catch {
    return { agents: false, claude: false };
  }
}

/**
 * @param {object} config
 * @returns {Promise<{items: {name: string, status: string, detail: string}[], exit: number}>}
 */
export async function doctor(config) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const items = [];
  function item(name, ok, success, failure, required = false) {
    items.push({ name, status: ok ? 'ok' : required ? 'fail' : 'warn', detail: ok ? success : failure });
  }
  item('node', Number(process.versions.node.split('.')[0]) >= 20, process.version, 'requires Node 20', true);
  item('dist', probe(() => isDistFresh(root)), 'fresh', 'missing or stale', true);
  item('vendor', probe(() => verifyVendor(root).ok), 'hashes verified', 'verification failed', true);
  const browser = probe(() => findBrowser());
  item('browser', browser, browser?.kind, 'not found');
  item('library', probe(() => writable(config)), 'writable', 'not writable');
  const sandbox = process.env.CODEX_SANDBOX !== undefined;
  item('sandbox', !sandbox, 'CODEX_SANDBOX unset', 'CODEX_SANDBOX set');
  const { agents, claude } = await skills();
  item('agents', agents, 'installed', 'missing or needs attention');
  item('claude', claude, 'installed', 'missing or needs attention');
  const failed = items.some(check => check.status === 'fail');
  return { items, exit: failed ? 1 : !browser || sandbox ? 2 : 0 };
}
