const tokens = ['bg', 'surface', 'surface-2', 'border', 'text', 'text-2', 'text-3', 'focus'];
for (const hue of ['blue', 'purple', 'orange', 'green', 'red', 'cyan', 'gray', 'yellow', 'teal', 'pink']) {
  tokens.push(hue + '-solid', hue + '-soft', hue + '-ink');
}

let cached;
let cachedTheme;
let prefersDark;

/** @param {'light' | 'dark' | 'auto'} theme */
export function applyTheme(theme) {
  const root = document.documentElement;
  if (!['light', 'dark', 'auto'].includes(theme)) return;
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  cached = undefined;
}

/** @returns {Readonly<Record<string,string>>} Canvas colours keyed by token name without the leading dashes. */
export function colors() {
  const root = document.documentElement;
  let theme = root.dataset.theme;
  if (theme === 'auto') {
    prefersDark ??= matchMedia('(prefers-color-scheme: dark)');
    theme = prefersDark.matches ? 'dark' : 'light';
  }
  if (cached && cachedTheme === theme) return cached;
  const style = getComputedStyle(root);
  const values = Object.create(null);
  for (const name of tokens) values[name] = style.getPropertyValue('--' + name).trim();
  cachedTheme = theme;
  cached = Object.freeze(values);
  return cached;
}

// Custom SVG, tree and canvas labels use the same six sizes as the page.
// Resolve tokens once per render so a language or breakpoint change applies.
export function typeScale(style) {
  const sizes = ['small', 'label', 'body', 'step', 'section', 'title'].map(key =>
    parseFloat(style.getPropertyValue('--size-' + key)));
  return value => {
    const requested = parseFloat(value);
    if (!Number.isFinite(requested)) return sizes[2];
    return sizes.reduce((a, b) => Math.abs(a - requested) <= Math.abs(b - requested) ? a : b);
  };
}
