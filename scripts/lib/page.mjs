import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickText } from '../../engine/src/shared/text.js';
import { arabicFamilies } from './config.mjs';
import { VxError } from './errors.mjs';
import {
  buildCsp, cspHash, embedFont as fontFace, escapeJsonForHtml, escapeScriptText, fillTemplate, toAsciiScript
} from './inline.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));

function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/** Assemble a resolved document using fixed engine assets only.
 * @param {{doc:object,rootDir?:string,embedFont?:boolean,arabicFont?:string}} options
 * @returns {{html:string,scriptHashes:string[],docHash:string}}
 */
export function assemblePage({ doc, rootDir = project, embedFont = false, arabicFont }) {
  const engine = join(rootDir, 'engine');
  const read = file => readFileSync(join(engine, 'dist', file), 'utf8');
  const script = file => toAsciiScript(escapeScriptText(read(file).replace(/\r\n?/g, '\n')));
  const vendor = script('vendor.js');
  const runtime = script('vx.js');
  const scriptHashes = [vendor, runtime].map(cspHash);
  const json = escapeJsonForHtml(JSON.stringify(doc));
  const docHash = createHash('sha256').update(json).digest('hex');
  const docId = doc.rendered?.docId;
  if (!/^[a-f0-9]{16}$/.test(docId)) throw new VxError('E057', 'Invalid rendered document identifier.');
  const lang = doc.meta.lang === 'en' ? 'en' : 'ar';
  const title = escape(pickText(doc.meta.title, lang).s);
  let css = read('vx.css');
  let notices = 'dagre and Prism (MIT)';
  const families = arabicFamilies(arabicFont);
  if (families) css += '\n:root{--font-arabic:' + families + ', var(--arabic-default)}\n';
  if (embedFont) {
    const bytes = readFileSync(join(engine, 'vendor/fonts/vazirmatn/vazirmatn-arabic-wght-normal.woff2'));
    css += '\n' + fontFace(bytes, {
      family: 'Vazirmatn', unicodeRange: 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF'
    }) + '\n';
    notices += ', Vazirmatn (OFL-1.1)';
  }
  const html = fillTemplate(readFileSync(join(engine, 'template.html'), 'utf8'), {
    LANG: lang, DIR: lang === 'ar' ? 'rtl' : 'ltr', POLICY: buildCsp({ scriptHashes }),
    VERSION: escape(JSON.parse(read('manifest.json')).version), DOC_ID: docId, DOC_HASH: docHash,
    TITLE: title, HEADING: title, CSS: css, DOC: json, WORKER: script('sandbox.js'),
    VENDOR: vendor, ENGINE: runtime, NOTICES: '<!-- third-party notices: ' + notices + ' -->'
  });
  return { html, scriptHashes, docHash };
}
