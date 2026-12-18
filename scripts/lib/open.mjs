import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** @returns {Promise<{opened: boolean, reason: string|null}>} */
export async function openInBrowser(file, { env = process.env, platform = process.platform } = {}) {
  if (env.CODEX_SANDBOX !== undefined) return { opened: false, reason: 'sandbox' };
  if (env.VX_NO_OPEN !== undefined) return { opened: false, reason: 'disabled' };
  const path = resolve(file);
  // start is a cmd builtin. Refuse expansion and command syntax in its operand.
  if (platform === 'win32' && /[&|<>"^%!\r\n()]/.test(path)) {
    return { opened: false, reason: 'unsafe-path' };
  }
  const [command, ...args] = platform === 'win32' ? ['cmd', '/d', '/c', 'start', '', path] :
    platform === 'darwin' ? ['open', path] : ['xdg-open', path];
  try {
    await run(command, args, { env, shell: false, windowsHide: true });
    return { opened: true, reason: null };
  } catch {
    return { opened: false, reason: 'failed' };
  }
}
