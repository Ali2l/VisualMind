import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { UsageError } from './errors.mjs';
import { writeAtomic } from './output.mjs';

function configFile({ env = process.env, homedir = os.homedir(), platform = process.platform }) {
  const base = (platform === 'win32' ? env.APPDATA : env.XDG_CONFIG_HOME) || join(homedir, '.config');
  return join(base, 'visual-explain', 'config.json');
}

// Only emit quoted local family names. Disallow CSS escapes, functions,
// filenames, control characters and markup even for hand-edited config files.
export function arabicFamilies(value) {
  if (typeof value !== 'string') return;
  const names = value.split(',').map(name => name.replace(/^ +| +$/g, '').replace(/^(["'])(.*)\1$/u, '$2'));
  if (names.some(name => !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(name))) return;
  return names.map(name => '"' + name + '"').join(', ');
}

function valid(key, value) {
  if (key === 'font.arabic') return Boolean(arabicFamilies(value));
  if (key === 'home') return typeof value === 'string' && value.trim() !== '' && !value.includes('\0');
  if (key === 'lang') return value === 'ar' || value === 'en';
  return (key === 'embedFont' || key === 'open') && typeof value === 'boolean';
}

/** @returns {{config: object, warnings: string[]}} */
export function loadConfig(options = {}) {
  try {
    const config = JSON.parse(readFileSync(configFile(options), 'utf8'));
    if (config && typeof config === 'object' && !Array.isArray(config) &&
        Object.entries(config).every(([key, value]) => valid(key, value))) {
      return { config, warnings: [] };
    }
  } catch (error) {
    if (error.code === 'ENOENT') return { config: {}, warnings: [] };
  }
  return { config: {}, warnings: ['Ignoring invalid or unreadable visual-explain config.json.'] };
}

export function setConfig(key, value, options = {}) {
  if (!valid(key, value)) {
    throw new UsageError('Invalid configuration setting.', 'Use home, lang (ar or en), embedFont or open (booleans), or font.arabic (comma-separated family names).');
  }
  const result = loadConfig(options);
  result.config[key] = value;
  const path = configFile(options);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeAtomic(path, JSON.stringify(result.config, null, 2) + '\n');
  return result;
}
