import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseArgs } from './lib/args.mjs';
import { loadConfig } from './lib/config.mjs';
import { UsageError } from './lib/errors.mjs';
import { payloadFiles, underCodex } from './lib/install-lib.mjs';
import { isMain } from './lib/is-main.mjs';
import { libraryRoot, writeAtomic } from './lib/output.mjs';
import { createTarGz } from './lib/tar.mjs';

const sourceRoot = fileURLToPath(new URL('../', import.meta.url));

async function commitTime() {
  try {
    const { stdout } = await promisify(execFile)('git', [
      '--no-pager', '--no-optional-locks', 'log', '-1', '--format=%ct', '--no-show-signature', 'HEAD', '--'
    ], {
      cwd: sourceRoot, timeout: 20000,
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_CONFIG_GLOBAL: devNull,
        GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1'
      }
    });
    if (/^\d+$/.test(stdout.trim())) return Number(stdout);
  } catch {
    // An installed or extracted copy need not have Git metadata.
  }
  return 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2), { flags: ['json'], values: ['out'] });
  if (args._.length) throw new UsageError('Expected --out <dir> or --json.');
  const { config, warnings } = args.out ? { warnings: [] } : loadConfig();
  const out = args.out ? resolve(args.out) : join(libraryRoot({ config }), '_backup');
  if (underCodex(out)) throw new Error('Cannot write a backup under .codex.');
  const { files, warnings: skipped } = payloadFiles(sourceRoot);
  warnings.push(...skipped);
  const pkg = files.find(file => file.rel === 'package.json');
  if (!pkg) throw new Error('Missing package.json.');
  const { version } = JSON.parse(readFileSync(pkg.abs, 'utf8'));
  if (typeof version !== 'string' || !/^[\w.+-]+$/.test(version)) throw new Error('Invalid package version.');
  const file = 'visual-explain-' + version + '.tar.gz';
  const path = join(out, file);
  const archive = createTarGz(files, { rootName: 'visual-explain', mtime: await commitTime() });
  const sha256 = createHash('sha256').update(archive).digest('hex');
  mkdirSync(out, { recursive: true });
  writeAtomic(path, archive);
  writeAtomic(path + '.sha256', sha256 + '  ' + file + '\n');
  const commands = ['tar -xzf ' + file, 'node visual-explain/scripts/install.mjs'];
  if (args.json) {
    console.log(JSON.stringify({ path, size: archive.length, sha256, commands, warnings }));
  } else {
    console.log('Archive: ' + path);
    console.log('Bytes: ' + archive.length);
    console.log('SHA-256: ' + sha256);
    for (const warning of warnings) console.log('Warning: ' + warning);
    for (const command of commands) console.log(command);
  }
}

if (isMain(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error((error.code ? error.code + ': ' : '') + error.message);
    process.exitCode = error instanceof UsageError ? 64 : 1;
  }
}
