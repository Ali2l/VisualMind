import { createRequire } from 'node:module';

const temml = createRequire(import.meta.url)('../../engine/vendor/temml/temml.cjs');
const elements = new Set([
  'math', 'mrow', 'mi', 'mn', 'mo', 'mtext', 'mspace', 'mfrac', 'msqrt', 'mroot',
  'msup', 'msub', 'msubsup', 'munder', 'mover', 'munderover', 'mtable', 'mtr',
  'mtd', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'semantics', 'annotation'
]);
const attributes = new Set([
  'mathvariant', 'display', 'displaystyle', 'scriptlevel', 'lspace', 'rspace',
  'stretchy', 'fence', 'separator', 'columnalign'
]);

function convert(node) {
  if (typeof node.text === 'string') return { text: node.text };
  if (!elements.has(node.type)) throw new Error('Unsupported MathML element.');
  const attrs = {};
  for (const [name, value] of Object.entries(node.attributes)) {
    if (attributes.has(name)) attrs[name] = String(value);
  }
  const classes = node.classes.filter(name => /^tml-[\w-]+$/.test(name));
  if (classes.length) attrs.class = classes.join(' ');
  return { tag: node.type, attrs, children: node.children.map(convert) };
}

/** @param {string} tex */
export function texToMathTree(tex) {
  if (typeof tex !== 'string' || tex.length > 2000) {
    return { ok: false, error: 'Use a TeX string of at most 2000 characters.' };
  }
  try {
    const tree = temml.__renderToMathMLTree(tex, {
      trust: false, strict: true, throwOnError: true, maxExpand: 200
    });
    return { ok: true, mml: convert(tree) };
  } catch {
    return { ok: false, error: 'Invalid or unsupported formula.' };
  }
}
