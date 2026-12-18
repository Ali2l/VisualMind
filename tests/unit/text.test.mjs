import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickText, dirOf, langsOf, parseRich, classifyLink } from '../../engine/src/shared/text.js';

test('bare strings scan all characters, keyed text keeps its language direction', () => {
  assert.equal(dirOf('API'), 'ltr');
  assert.equal(dirOf('مرحبا'), 'rtl');
  assert.equal(dirOf('Aمرحبا'), 'rtl');
  assert.equal(dirOf('بHello'), 'rtl');
  assert.deepEqual(pickText('API', 'ar'), { s: 'API', lang: 'ar', dir: 'ltr', fallback: false });
  const text = { ar: 'API', en: 'اسم' };
  assert.deepEqual(pickText(text, 'ar'), { s: 'API', lang: 'ar', dir: 'rtl', fallback: false });
  assert.deepEqual(pickText(text, 'en'), { s: 'اسم', lang: 'en', dir: 'ltr', fallback: false });
  assert.deepEqual(pickText({ ar: 'API' }, 'en'), { s: 'API', lang: 'ar', dir: 'rtl', fallback: true });
});

test('languages use explicit metadata or the text keys with the initial language first', () => {
  assert.deepEqual(langsOf({ meta: { lang: 'en' }, title: 'نص' }), ['en']);
  assert.deepEqual(langsOf({ meta: { lang: 'en' }, views: [{ title: { ar: 'مثال' } }] }), ['en', 'ar']);
  assert.deepEqual(langsOf({ meta: { lang: 'ar', langs: ['ar'] }, text: { en: 'a' } }), ['ar']);
});

test('paragraphs contain inline tokens, literal code and text, including raw HTML', () => {
  const blocks = parseRich('**bold** *it* `*code*`\n[API](#entity:api)\n\n<b>raw</b>');
  assert.deepEqual(blocks, [
    { type: 'paragraph', children: [
      { type: 'bold', children: [{ type: 'text', text: 'bold' }] },
      { type: 'text', text: ' ' },
      { type: 'italic', children: [{ type: 'text', text: 'it' }] },
      { type: 'text', text: ' ' },
      { type: 'code', text: '*code*' },
      { type: 'break' },
      { type: 'link', href: '#entity:api', children: [{ type: 'text', text: 'API' }] }
    ] },
    { type: 'paragraph', children: [{ type: 'text', text: '<b>raw</b>' }] }
  ]);
});

test('list items hold inline tokens only and numbering follows written order', () => {
  const blocks = parseRich('- one\n- - two\n8. three\n2. `four`');
  assert.deepEqual(blocks, [
    { type: 'list', ordered: false, items: [[{ type: 'text', text: 'one' }], [{ type: 'text', text: '- two' }]] },
    { type: 'list', ordered: true, items: [[{ type: 'text', text: 'three' }], [{ type: 'code', text: 'four' }]] }
  ]);
});

test('internal targets are parsed by kind and public HTTPS links are accepted', () => {
  assert.deepEqual(classifyLink('#view:map'), { kind: 'view', id: 'map' });
  assert.deepEqual(classifyLink('#entity:api'), { kind: 'entity', id: 'api' });
  assert.deepEqual(classifyLink('#src:auth:1-3'), { kind: 'src', ref: 'auth:1-3' });
  assert.deepEqual(classifyLink('#scenario:f/s'), { kind: 'scenario', flow: 'f', scenario: 's' });
  assert.deepEqual(classifyLink('#step:f/s/s.1'), { kind: 'step', flow: 'f', scenario: 's', step: 's.1' });
  assert.deepEqual(classifyLink('#term:word'), { kind: 'term', id: 'word' });
  const href = 'https://example.org/a?q=1#part';
  assert.deepEqual(classifyLink(href), { kind: 'external', href });
});

test('disallowed schemes, credentials, hosts and lengths are refused', () => {
  for (const link of [
    'http://example.org', 'javascript:alert(1)', 'https://user@example.org', 'https://:pass@example.org',
    'https://127.0.0.1/', 'https://[::1]/', 'https://localhost', 'https://printer',
    ...['local', 'internal', 'lan', 'corp', 'ts.net'].map(suffix => 'https://x.' + suffix),
    'https://example.org/'.padEnd(301, 'x'), 'https://example.org/?' + 'q'.repeat(40) + '#' + 'f'.repeat(40)
  ]) assert.equal(classifyLink(link).kind, 'invalid', link);
});
