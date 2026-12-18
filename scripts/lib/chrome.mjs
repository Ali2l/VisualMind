import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import { basename, join, resolve } from 'node:path';

function browser(path, kind) {
  return { path, kind, headlessArg: kind === 'headless-shell' ? null : '--headless=new' };
}

function kindOf(path) {
  if (/headless[-_]shell/i.test(path)) return 'headless-shell';
  if (/chrome for testing|chromium-\d+[/\\]|chrome-(mac|linux|win)\w*[/\\]/i.test(path)) return 'chrome-for-testing';
  const name = basename(path);
  if (/edge/i.test(name)) return 'edge';
  if (/brave/i.test(name)) return 'brave';
  if (/chromium/i.test(name) || /[/\\]chromium[/\\]/i.test(path)) return 'chromium';
  return 'chrome';
}

function* systemLocations(platform, env, home) {
  if (platform === 'darwin') {
    for (const [kind, name] of [
      ['chrome', 'Google Chrome'], ['chromium', 'Chromium'],
      ['edge', 'Microsoft Edge'], ['brave', 'Brave Browser']
    ]) {
      for (const dir of ['/Applications', join(home, 'Applications')]) {
        yield [kind, join(dir, name + '.app', 'Contents/MacOS', name)];
      }
    }
  } else if (platform === 'win32') {
    const roots = [
      env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files',
      env['ProgramFiles(x86)'] || env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)',
      env.LOCALAPPDATA || join(home, 'AppData/Local')
    ];
    for (const [kind, file] of [
      ['chrome', 'Google/Chrome/Application/chrome.exe'],
      ['chromium', 'Chromium/Application/chrome.exe'],
      ['edge', 'Microsoft/Edge/Application/msedge.exe'],
      ['brave', 'BraveSoftware/Brave-Browser/Application/brave.exe']
    ]) {
      for (const dir of roots) yield [kind, join(dir, file)];
    }
  } else if (platform === 'linux') {
    const dirs = ['/usr/bin', '/usr/local/bin', '/snap/bin', ...(env.PATH || '').split(':').filter(Boolean)];
    for (const [kind, commands, binary] of [
      ['chrome', ['google-chrome', 'google-chrome-stable'], '/opt/google/chrome/chrome'],
      ['chromium', ['chromium', 'chromium-browser'], '/usr/lib/chromium/chromium'],
      ['edge', ['microsoft-edge', 'microsoft-edge-stable'], '/opt/microsoft/msedge/msedge'],
      ['brave', ['brave-browser', 'brave'], '/opt/brave.com/brave/brave-browser']
    ]) {
      yield [kind, binary];
      for (const command of commands) {
        for (const dir of dirs) yield [kind, resolve(dir, command)];
      }
    }
  }
}

function cacheFiles(platform, shell) {
  if (platform === 'darwin') {
    const arches = process.arch === 'arm64' ? ['arm64', 'x64'] : ['x64', 'arm64'];
    if (shell) {
      return [...arches.map(arch => `chrome-headless-shell-mac-${arch}/chrome-headless-shell`),
        'chrome-mac/headless_shell'];
    }
    const app = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
    return [...arches.map(arch => `chrome-mac-${arch}/${app}`), 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'];
  }
  if (platform === 'win32') {
    return shell ? ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-win/headless_shell.exe']
      : ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe'];
  }
  return shell ? ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']
    : ['chrome-linux64/chrome', 'chrome-linux/chrome'];
}

function isFile(path) {
  try {
    return statSync(path, { throwIfNoEntry: false })?.isFile();
  } catch (error) {
    if (['ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) return false;
    throw error;
  }
}

/**
 * @param {{env?: NodeJS.ProcessEnv, platform?: string, homedir?: string}} [options]
 * @returns {{path: string, kind: string, headlessArg: string|null}|null}
 */
export function findBrowser({ env = process.env, platform = process.platform, homedir = os.homedir() } = {}) {
  const override = env.VX_CHROME;
  if (override !== undefined) return isFile(override) ? browser(override, kindOf(override)) : null;

  for (const [kind, path] of systemLocations(platform, env, homedir)) {
    if (!isFile(path)) continue;
    if (platform === 'linux') {
      try {
        accessSync(path, constants.X_OK);
      } catch {
        continue;
      }
    }
    return browser(path, kind);
  }

  const base = platform === 'darwin' ? join(homedir, 'Library/Caches') :
    platform === 'win32' ? env.LOCALAPPDATA || join(homedir, 'AppData/Local') : join(homedir, '.cache');
  const cache = join(base, 'ms-playwright');
  if (!existsSync(cache)) return null;
  const dirs = readdirSync(cache);
  for (const shell of [false, true]) {
    const prefix = shell ? 'chromium_headless_shell-' : 'chromium-';
    const revisions = dirs.filter(dir => dir.startsWith(prefix) && /^\d+$/.test(dir.slice(prefix.length)));
    revisions.sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)));
    for (const dir of revisions) {
      for (const name of cacheFiles(platform, shell)) {
        const path = join(cache, dir, name);
        if (isFile(path)) return browser(path, shell ? 'headless-shell' : 'chrome-for-testing');
      }
    }
  }
  return null;
}
