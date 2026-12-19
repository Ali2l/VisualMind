import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/args.mjs';
import { UsageError } from './lib/errors.mjs';
import { checkInstall, install, uninstall } from './lib/install-lib.mjs';
import { isMain } from './lib/is-main.mjs';

function print(result, options) {
  if (options.json) return console.log(JSON.stringify(result));
  if (options['dry-run']) console.log('Dry run');
  if (options.check) {
    console.log(result.problems.length ? 'Installation problems found' : 'Installation files OK');
    for (const problem of result.problems) console.log('Problem: ' + problem);
    for (const [host, { status, detail }] of Object.entries(result.hosts)) {
      console.log(host + ': ' + status + ' - ' + detail);
    }
  } else if (options.uninstall) {
    for (const path of result.removed) console.log((options['dry-run'] ? 'Would remove: ' : 'Removed: ') + path);
    for (const item of result.kept) console.log('Kept: ' + item);
  } else {
    console.log('Canonical: ' + result.canonical);
    console.log('Claude entry: ' + result.claudeEntry);
    console.log('Claude mode: ' + result.claudeMode);
    console.log('Version: ' + result.version);
    console.log('Files: ' + result.fileCount);
    console.log('Bytes: ' + result.bytes);
    console.log('Replacement: ' + result.replaced);
  }
  for (const warning of result.warnings) console.log('Warning: ' + warning);
}

async function main() {
  const args = parseArgs(process.argv.slice(2), {
    flags: ['check', 'uninstall', 'dry-run', 'json'], values: ['agents-dir', 'claude-dir']
  });
  if (args._.length || (args.check && args.uninstall)) {
    throw new UsageError('Choose install, --check or --uninstall without positional arguments.');
  }
  const options = {
    agentsRoot: args['agents-dir'], claudeRoot: args['claude-dir'], dryRun: args['dry-run']
  };
  let result;
  if (args.check) {
    result = await checkInstall({ ...options, probeHosts: !options.dryRun });
    if (result.problems.length) process.exitCode = 1;
    else if (!result.ok) process.exitCode = 2;
  } else if (args.uninstall) {
    result = uninstall(options);
  } else {
    result = await install({ ...options, sourceRoot: fileURLToPath(new URL('../', import.meta.url)) });
  }
  print(result, args);
}

if (isMain(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error((error.code ? error.code + ': ' : '') + error.message);
    process.exitCode = error instanceof UsageError ? 64 : 1;
  }
}
