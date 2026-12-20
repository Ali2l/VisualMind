import { h, on } from './dom.js';

/** @param {HTMLElement} el */
export function hasSize(el) {
  return el.clientWidth > 0 && el.clientHeight > 0;
}

/**
 * Both labels participate in sizing, including when the shorter one is visible.
 * Each bdi can contain technical runs prepared by the text renderer.
 * @param {HTMLElement} ar
 * @param {HTMLElement} en
 * @param {'ar' | 'en'} lang
 */
export function bilingualLabel(ar, en, lang) {
  function setLang(active) {
    ar.setAttribute('aria-hidden', String(active !== 'ar'));
    en.setAttribute('aria-hidden', String(active !== 'en'));
  }
  ar.lang = 'ar';
  ar.dir = 'rtl';
  en.lang = 'en';
  en.dir = 'ltr';
  setLang(lang);
  return { el: h('span', { class: 'vx-bilingual' }, ar, en), setLang };
}

/**
 * Await ready once at boot. Mount all labels before read(), and invalidate
 * after changing content or constraints. A visibility toggle needs no read.
 * @param {() => void} relayout
 */
export function createMeasure(relayout) {
  let cache = new WeakMap();
  let disposed = false;
  let off;
  const fonts = document.fonts;

  function invalidate() {
    cache = new WeakMap();
  }

  const ready = new Promise(resolve => {
    const timer = setTimeout(resolve, 2000);
    fonts.ready.then(() => {
      clearTimeout(timer);
      resolve();
    });
  }).then(() => {
    if (disposed) return;
    off = on(fonts, 'loadingdone', () => {
      invalidate();
      relayout();
    }, { once: true });
  });

  /** @param {Map<string, HTMLElement>} elements */
  function sizes(elements) {
    const result = new Map();
    for (const [id, el] of elements) {
      let size = cache.get(el);
      if (!size) {
        // Layout dimensions exclude the current pan/zoom transform.
        size = { width: el.offsetWidth, height: el.offsetHeight };
        if (size.width && size.height) cache.set(el, size);
      }
      result.set(id, size);
    }
    return result;
  }

  return {
    ready,
    read(nodes, edgeLabels) {
      return { nodes: sizes(nodes), edgeLabels: sizes(edgeLabels) };
    },
    invalidate,
    destroy() {
      disposed = true;
      off?.();
      invalidate();
    }
  };
}
