import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  buildCsp, cspHash, escapeJsonForHtml, escapeScriptText, fillTemplate, toAsciiScript
} from '../../scripts/lib/inline.mjs';

test('JSON keys and values survive the HTML script boundary', () => {
  const doc = { '</script>': '<!-- & \u2028\u2029' };
  const text = escapeJsonForHtml(JSON.stringify(doc));
  assert.doesNotMatch(text, /[<>&\u2028\u2029]/);
  assert.deepEqual(JSON.parse(text), doc);
});

test('script escaping and ASCII conversion preserve evaluated string values', () => {
  const code = 'const a = "</ScRiPt><!--"; a + "مرحبا 🌍";';
  const escaped = escapeScriptText(code);
  assert.doesNotMatch(escaped, /<\/script|<!--/i);
  assert.equal(runInNewContext(escaped), runInNewContext(code));
  const ascii = toAsciiScript(escaped);
  assert.doesNotMatch(ascii, /[^\x00-\x7f]/);
  assert.equal(runInNewContext(ascii), runInNewContext(code));
});

test('CSP hashes use LF and the directive order is fixed', () => {
  const hash = '\'sha256-' + createHash('sha256').update('x\nس\n').digest('base64') + '\'';
  assert.equal(cspHash('x\r\nس\r\n'), hash);
  assert.equal(buildCsp({ scriptHashes: [hash] }),
    'default-src \'none\'; script-src ' + hash + '; script-src-attr \'none\'; style-src \'unsafe-inline\'; ' +
    'img-src data: blob:; font-src data:; worker-src blob:; connect-src \'none\'; frame-src \'none\'; ' +
    'object-src \'none\'; base-uri \'none\'; form-action \'none\'; require-trusted-types-for \'script\'; trusted-types vx');
});

test('template replacement is literal and requires a one-to-one match', () => {
  const mark = '<!--vx:DOC-->';
  assert.equal(fillTemplate(mark, { DOC: '$&' }), '$&');
  assert.throws(() => fillTemplate(mark, {}));
  assert.throws(() => fillTemplate('', { DOC: 'x' }));
  assert.throws(() => fillTemplate(mark + mark, { DOC: 'x' }));
});
