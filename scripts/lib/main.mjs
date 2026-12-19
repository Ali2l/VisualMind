import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from './args.mjs';
import { examples, fmt, i18n, outline, validateSpec } from './author.mjs';
import { runCheck, runShot } from './check.mjs';
import { loadConfig, setConfig } from './config.mjs';
import { doctor } from './doctor.mjs';
import { UsageError, VxError } from './errors.mjs';
import { listChanges, repoFacts } from './git.mjs';
import { evidence, extract, index, keep } from './library.mjs';
import { openInBrowser } from './open.mjs';
import { newWorkdir, validateName } from './output.mjs';
import { isDenied, validateRoot } from './paths.mjs';
import { render } from './render.mjs';
import { formatRepoMap, repoMap } from './repo-map.mjs';

const common = { json: { type: 'flag' }, help: { type: 'flag' } };
const root = { type: 'string', label: 'DIR', required: true };
const number = { type: 'integer', label: 'N' };
const revision = { type: 'string', label: 'REV' };
const html = { label: '<html>', min: 1, max: 1 };
const spec = { label: '<spec>', min: 1, max: 1 };
const document = { label: '<spec-or-html>', min: 1, max: 1 };
const flag = { type: 'flag' };
const language = { type: 'choice', choices: ['ar', 'en'] };
const browserOptions = { mobile: { type: 'flag' }, timeout: { type: 'integer', label: 'SECONDS' } };
const id = { type: 'string', label: 'ID' };
const commands = new Map([
  ['new', {
    summary: 'Create a private work directory and print the spec path.',
    args: { label: '<slug>', min: 1, max: 1 }, options: { project: { type: 'string', label: 'P' } },
    handler({ _: [slug], project }) {
      if (project !== undefined) validateName(project);
      const dir = newWorkdir(slug);
      const spec = join(dir, slug + '.vx.json');
      return { data: { dir, spec }, lines: [dir, spec] };
    }
  }],
  ['validate', {
    summary: 'Validate an authoring document without reading its sources.',
    args: spec, options: { all: flag, strict: flag },
    handler: options => validateSpec(options._[0], options)
  }],
  ['fmt', {
    summary: 'Format a spec in schema order, or check its formatting.',
    args: spec, options: { check: flag }, handler: options => fmt(options._[0], options)
  }],
  ['i18n', {
    summary: 'Extract missing translations or merge a numbered translation file.',
    args: { label: 'extract <spec> | merge <spec> <file>', min: 2, max: 3 },
    options: { to: { ...language, required: true } }, handler: i18n
  }],
  ['render', {
    summary: 'Render a self-contained explanation page.',
    args: spec, options: {
      root: { ...root, required: false }, 'allow-ignored': { type: 'list', label: 'LIST' },
      'trust-repo-config': flag, 'no-external-links': flag, 'from-resolved': flag,
      out: { type: 'string', label: 'PATH' }, temp: flag, 'embed-font': flag, strict: flag, check: flag, open: flag
    },
    async handler(options) {
      const data = await render(options._[0], {
        ...options, config: settings(), allowIgnored: options['allow-ignored'],
        trustRepoConfig: options['trust-repo-config'], noExternalLinks: options['no-external-links'],
        fromResolved: options['from-resolved'], embedFont: options['embed-font']
      });
      const lines = Object.entries(data).map(([key, value]) =>
        key + ' ' + (typeof value === 'string' ? displayPath(value) : JSON.stringify(value)));
      const skipped = data.check.status === 'skipped' || (options.open && !data.opened);
      return { data, lines, exit: data.check.status === 'failed' ? 1 : skipped ? 2 : 0 };
    }
  }],
  ['check', {
    summary: 'Check a page in headless Chrome. Timeout defaults to 120 seconds, maximum 600.',
    args: html, options: { shots: { type: 'string', label: 'DIR' }, ...browserOptions },
    handler: async options => browserResult(await runCheck(options._[0], options))
  }],
  ['shot', {
    summary: 'Save a PNG of a chosen page state.',
    args: html, options: {
      out: { type: 'string', label: 'PNG', required: true }, view: id, scenario: id, pos: { type: 'position', label: 'N' },
      lang: { type: 'choice', choices: ['ar', 'en'] }, theme: { type: 'choice', choices: ['light', 'dark'] },
      size: { type: 'string', label: 'WxH' }, ...browserOptions
    },
    handler: async options => browserResult(await runShot(options._[0], options))
  }],
  ['open', {
    summary: 'Open a page in the default browser.', args: html,
    async handler({ _: [file] }) {
      const url = pathToFileURL(file).href;
      const { opened, reason } = await openInBrowser(file);
      return { data: { url, opened, reason }, lines: opened ? [url] : [url, reason], exit: opened ? 0 : 2 };
    }
  }],
  ['extract', {
    summary: 'Print the document embedded in a page.', args: html,
    handler({ _: [file] }) {
      const doc = extract(file);
      return { data: { doc }, lines: [JSON.stringify(doc, null, 2)] };
    }
  }],
  ['keep', {
    summary: 'Copy a temporary page into the library.', args: html,
    handler({ _: [file] }) {
      const path = keep(file, settings());
      return { data: { path }, lines: [path] };
    }
  }],
  ['outline', {
    summary: 'Print a text digest of a document or one view.',
    args: document, options: { view: id, lang: language }, handler: options => outline(options._[0], options)
  }],
  ['evidence', {
    summary: 'Check embedded excerpts against the current source files.',
    args: document, options: { root }, handler: options => evidence(options._[0], options.root)
  }],
  ['index', {
    summary: 'Rebuild the library index.',
    handler() {
      const path = index(settings());
      return { data: { path }, lines: [path] };
    }
  }],
  ['git-summary', {
    summary: 'List changed paths and line counts.',
    options: {
      root, mode: { type: 'choice', choices: ['working', 'unstaged', 'staged', 'commit', 'range'] },
      base: revision, head: revision, 'merge-base': { type: 'flag' },
      paths: { type: 'list', label: 'LIST' }, 'trust-repo-config': { type: 'flag' }
    },
    handler: gitSummary
  }],
  ['repo-map', {
    summary: 'Show the project tree and file sizes.',
    options: { root, depth: number, max: number },
    async handler(options) {
      const data = await repoMap(options.root, { depth: options.depth, maxEntries: options.max });
      return { data, lines: [formatRepoMap(data)] };
    }
  }],
  ['doctor', {
    summary: 'Check the runtime, library and skill installation.',
    async handler() {
      const { items, exit } = await doctor(settings());
      const lines = items.map(({ status, name, detail }) => [status, name, detail].join(' '));
      const data = { items };
      if (exit === 1) {
        data.error = { code: 'E_DOCTOR', message: 'Required checks failed.', hint: 'Check the failed items.' };
      }
      return { data, lines, exit };
    }
  }],
  ['config', {
    summary: 'Read or change settings.',
    args: { label: '[get [KEY] | set KEY VALUE]', min: 0, max: 3 }, handler: config
  }],
  ['examples', {
    summary: 'List examples or print one by name.',
    args: { label: '[NAME]', min: 0, max: 1 }, handler: options => examples(options._[0])
  }],
  ['help', {
    summary: 'Show all commands or the usage of one command.', args: { label: '[COMMAND]', min: 0, max: 1 },
    handler: ({ _: [name] }) => help(name)
  }]
]);

function browserResult(report) {
  const { status, reason, findings, screenshots, notes } = report;
  const lines = [status + (reason ? ' ' + reason : '')];
  for (const { type, view, note, ids } of findings) {
    lines.push([type, view, ...ids, note].filter(Boolean).join(' '));
  }
  lines.push(...screenshots.map(displayPath), ...notes);
  return { data: report, lines, exit: status === 'passed' ? 0 : status === 'skipped' ? 2 : 1 };
}

function usage(name) {
  const command = commands.get(name);
  if (!command) {
    return ['Usage: vx <command> [options] [--json] [--help]',
      ...Array.from(commands, ([key, { summary }]) => '  ' + key.padEnd(13) + summary)];
  }
  const parts = ['Usage: vx', name];
  if (command.args) parts.push(command.args.label);
  for (const [key, option] of Object.entries({ ...command.options, ...common })) {
    const label = option.choices?.join('|') ?? option.label;
    const text = '--' + key + (label ? ' ' + label : '');
    parts.push(option.required ? text : '[' + text + ']');
  }
  return [parts.join(' '), command.summary];
}

function help(name) {
  if (name !== undefined && !commands.has(name)) throw new UsageError('Unknown command.');
  const lines = usage(name);
  const entries = Array.from(name ? [name] : commands.keys(), key => ({ name: key, summary: commands.get(key).summary }));
  return { data: { usage: lines[0], commands: entries }, lines };
}

function parse(command, argv, tokens) {
  // -1 is a flow's initial position. Pass it in the form accepted by parseArgs.
  if (command.options?.pos?.type === 'position') {
    const index = argv.indexOf('--pos');
    if (index >= 0 && index + 2 < tokens.length && argv[index + 1] === '-1') {
      argv = argv.toSpliced(index, 2, '--pos=-1');
      tokens = tokens.toSpliced(index + 1, 2, '--pos=-1');
    }
  }
  const schema = Object.entries({ ...command.options, ...common });
  const flags = schema.filter(([, opt]) => opt.type === 'flag').map(([key]) => key);
  const values = schema.filter(([, opt]) => opt.type !== 'flag').map(([key]) => key);
  const options = parseArgs(argv, { flags, values });
  // parseArgs rejects duplicate values, but coalesces repeated flags.
  const seen = new Set();
  for (const token of tokens) {
    if (/^-[^-]/.test(token)) throw new UsageError('Use two dashes for options.');
    if (!token.startsWith('--') || !flags.includes(token.slice(2))) continue;
    if (seen.has(token)) throw new UsageError('Option repeated.');
    seen.add(token);
  }
  if (options.help) return options;
  for (const [key, option] of schema) {
    const value = options[key];
    if (value === undefined) {
      if (option.required) throw new UsageError('Missing --' + key + '.');
    } else if (option.type === 'position' && value === '-1') {
      options[key] = -1;
    } else if (option.type === 'integer' || option.type === 'position') {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
        throw new UsageError('--' + key + ' requires a non-negative integer.');
      }
      options[key] = Number(value);
    } else if (option.type === 'list') {
      options[key] = value.split(',');
    } else if (option.type === 'choice' && !option.choices.includes(value)) {
      throw new UsageError('Invalid --' + key + '.', 'Choose ' + option.choices.join(', ') + '.');
    }
  }
  const { min, max } = command.args ?? { min: 0, max: 0 };
  if (options._.length < min || options._.length > max) throw new UsageError('Wrong number of arguments.');
  return options;
}

function settings({ config, warnings } = loadConfig()) {
  for (const warning of warnings) console.error(warning);
  return config;
}

function config({ _: [action = 'get', key, value] }) {
  if (action === 'get' ? value !== undefined : action !== 'set' || value === undefined) {
    throw new UsageError('Expected get [KEY] or set KEY VALUE.');
  }
  const allowed = new Map([
    ['home', 'a non-empty directory path'], ['lang', 'ar or en'],
    ['open', 'true or false'], ['embedFont', 'true or false'],
    ['font.arabic', 'comma-separated local font family names']
  ]);
  if (key !== undefined && !allowed.has(key)) {
    throw new VxError('E_CONFIG', 'Unknown configuration key.', { hint: 'Use home, lang, open, embedFont or font.arabic.' });
  }
  let current;
  if (action === 'set') {
    if ((key === 'open' || key === 'embedFont') && /^(true|false)$/.test(value)) value = value === 'true';
    try {
      current = settings(setConfig(key, value));
    } catch (error) {
      if (!(error instanceof UsageError)) throw error;
      throw new VxError('E_CONFIG', 'Invalid value for ' + key + '.', { hint: 'Use ' + allowed.get(key) + '.' });
    }
  } else current = settings();
  if (key !== undefined) {
    const saved = current[key] ?? null;
    return { data: { key, value: saved }, lines: [displayPath(String(saved ?? 'unset'))] };
  }
  const lines = Object.entries(current).map(([name, val]) => name + ' ' + displayPath(String(val)));
  return { data: { config: current }, lines: lines.length ? lines : ['No settings saved.'] };
}

function displayPath(path) {
  return /[\p{Cc}\u2028\u2029]/u.test(path) ? JSON.stringify(path) : path;
}

function changeLine({ status, path, oldPath, added, removed }) {
  const rename = oldPath ? displayPath(oldPath) + ' -> ' : '';
  return status + ' ' + rename + displayPath(path) + ' +' + added + ' -' + removed;
}

async function gitSummary(options) {
  const real = validateRoot(options.root);
  const trustRepoConfig = options['trust-repo-config'];
  const changes = await listChanges(real, {
    mode: options.mode, base: options.base, head: options.head, paths: options.paths,
    mergeBase: options['merge-base'], trustRepoConfig
  });
  const { branch, commit, dirty } = await repoFacts(real, { trustRepoConfig });
  const files = [];
  const untracked = [];
  let denied = 0;
  for (const { status, path, oldPath, added, removed, binary, untracked: other } of changes) {
    if (isDenied(path) || (oldPath && isDenied(oldPath))) denied++;
    else (other ? untracked : files).push({ status, path, oldPath, added, removed, binary });
  }
  const lines = ['branch ' + (branch ?? 'detached'), 'commit ' + (commit ?? 'none'), 'dirty ' + dirty,
    ...files.map(changeLine)];
  if (untracked.length) lines.push('untracked', ...untracked.map(changeLine));
  lines.push('denied ' + denied);
  return { data: { repo: { branch, commit, dirty }, files, untracked, denied }, lines };
}

/** @param {string[]} argv */
export async function main(argv) {
  const end = argv.indexOf('--');
  const tokens = end < 0 ? argv : argv.slice(0, end);
  const json = tokens.includes('--json');
  const [name, ...args] = argv[0]?.startsWith('--') ? [undefined, ...argv] : argv;
  const command = commands.get(name ?? 'help');
  try {
    if (!command) throw new UsageError('Unknown command.');
    const options = parse(command, args, tokens);
    const { data, lines, exit = 0 } = options.help ? help(name) : await command.handler(options);
    console.log(json ? JSON.stringify({ ok: exit !== 1, ...data }) : lines.join('\n'));
    process.exitCode = exit;
  } catch (error) {
    const known = error instanceof VxError;
    const code = known ? error.code : 'E000';
    const path = known ? error.path : 'internal';
    const message = error.message.replace(/[\r\n]+/g, ' ');
    const hint = known ? error.hint ?? null : null;
    console.error(code + (path ? ' ' + displayPath(path) : '') + ': ' + message + (hint ? ' (' + hint + ')' : ''));
    if (error instanceof UsageError) console.error(usage(name).join('\n'));
    if (!known && process.env.VX_DEBUG === '1') console.error(error.stack);
    if (json) console.log(JSON.stringify({ ok: false, error: { code, message, hint } }));
    process.exitCode = error instanceof UsageError ? 64 : 1;
  }
}
