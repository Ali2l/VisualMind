import { pickText } from '../shared/text.js';

/**
 * @param {{strings: {ar: Record<string,string>, en: Record<string,string>},
 *   getLang: () => 'ar'|'en'}} options
 * @returns {{t: (key:string, params?:object) => string,
 *   tx: (text:unknown) => {s:string, lang:string, dir:string},
 *   fmt: (number:number, opts?:Intl.NumberFormatOptions) => string}}
 */
export function createI18n({ strings, getLang }) {
  const lang = () => getLang() === 'en' ? 'en' : 'ar';
  const defaults = new Map();
  function t(key, params) {
    const table = strings[lang()];
    if (!Object.hasOwn(table, key)) return key;
    if (!params) return table[key];
    return table[key].replace(/\{(\w+)\}/g, (slot, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : slot);
  }
  function tx(text) {
    const { s, lang: language, dir } = pickText(text, lang());
    return { s, lang: language, dir };
  }
  function fmt(number, opts) {
    const language = lang();
    if (opts) return new Intl.NumberFormat(language, { ...opts, numberingSystem: 'latn' }).format(number);
    if (!defaults.has(language)) {
      defaults.set(language, new Intl.NumberFormat(language, { numberingSystem: 'latn' }));
    }
    return defaults.get(language).format(number);
  }
  return { t, tx, fmt };
}
