import { UsageError } from './errors.mjs';

/** Parse named flags and single-value options. Alias keys omit leading dashes. */
export function parseArgs(argv, { flags = [], values = [], aliases = {} } = {}) {
  const options = { _: [] };
  const booleans = new Set(flags);
  const singles = new Set(values);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      options._.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith('-') || arg === '-') {
      options._.push(arg);
      continue;
    }
    const equal = arg.indexOf('=');
    const key = arg.slice(arg.startsWith('--') ? 2 : 1, equal === -1 ? undefined : equal);
    const name = Object.hasOwn(aliases, key) ? aliases[key] : key;
    if (booleans.has(name)) {
      if (equal !== -1) throw new UsageError('A flag does not take a value.');
      options[name] = true;
    } else if (singles.has(name)) {
      if (Object.hasOwn(options, name)) throw new UsageError('Option repeated.');
      const value = equal === -1 ? argv[++i] : arg.slice(equal + 1);
      if (!value || (equal === -1 && /^-./.test(value))) {
        throw new UsageError('Missing option value.', 'Supply a value using --name=value.');
      }
      options[name] = value;
    } else {
      throw new UsageError('Unknown option.');
    }
  }
  return options;
}
