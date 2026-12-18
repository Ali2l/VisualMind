import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseExpr, evalExpr, namesOf, renderTemplates } from '../../engine/src/shared/expr.js';

function parse(src) {
  const { ast, error } = parseExpr(src);
  assert.equal(error, null, src);
  return ast;
}

function check(src, value, scope = {}) {
  assert.deepEqual(evalExpr(parse(src), scope), { value, error: null }, src);
}

function rejected(src, code) {
  const { ast, error } = parseExpr(src);
  assert.equal(ast, null, src);
  assert.equal(error.code, code, src);
  assert.ok(error.message && Number.isInteger(error.at));
}

test('precedence, associativity, grouping, access and escapes', () => {
  check('2 + -3 * 4 < 0 == !false && 1 || 0 ? 2 : 3', 2);
  check('(2 + 3) * 4', 20);
  check('12 / 2 / 3 - 1 - 2', -1);
  check('true ? 1 : false ? 2 : 3', 1);
  check('a.rows[0]["title"][1]', 'i', { a: { rows: [{ title: 'Hi' }] } });
  check('a.length + "xy".length', 5, { a: [1, 2, 3] });
  check(String.raw`'a\\b\'c\"d\n\t'`, 'a\\b\'c"d\n\t');
  check('2.5e-2 * 100', 2.5);
  rejected('a + )', 'E044');
});

test('mismatches are null, addition converts only when either operand is a string', () => {
  for (const src of [
    'null.x', 'null[1]', 'a[2]', '"a"[1]', 'obj.missing', '-true', 'false + 1',
    'a + obj', 'null + null', 'len(1)', 'trim(false)', 'sqrt("2")', 'min(a, 1)',
    'round(1, 9)', 'contains("a", 1)', 'float("5x")'
  ]) check(src, null, { a: [1], obj: {} });
  for (const op of ['-', '*', '/', '%', '<', '<=', '>', '>=']) check(`2 ${op} "1"`, null);
  check('"a" < "b"', true);
  check('1 + 2', 3);
  check('false + ":" + null + a + obj + 7', 'false:null[1]{"x":2}7', { a: [1], obj: { x: 2 } });
});

test('equality compares content without coercion and boolean operators short circuit', () => {
  check('0 == false || 1 == "1"', false);
  check('a == b && a != c', true, {
    a: [{ x: 2, y: null }], b: [{ y: null, x: 2 }], c: [{ x: '2', y: null }]
  });
  for (const s of ['false', 'null', '0', '""']) check(`!${s} && (${s} || 7)`, 7);
  check('a && "result"', 'result', { a: [] });
  check('0 && 1/0', 0);
  check('42 || 1/0', 42);
  check('false ? 1/0 : 1', 1);
});

test('text, conversion and collection functions', () => {
  const scope = { list: [3, 7, -1], item: { a: 1 } };
  for (const [src, value] of [
    ['len("abc") + len(list) + len(item)', 7], ['lower("A")', 'a'], ['upper("b")', 'B'],
    ['trim(" x ")', 'x'], ['contains(list, 3)', true], ['contains("cat", "at")', true],
    ['startsWith("cat", "ca")', true], ['endsWith("cat", "ca")', false],
    ['isEmail("a@b.co")', true], ['isEmail("a @b.co")', false], ['isEmail("a@b")', false],
    ['isNumber("-3.0")', true], ['isNumber("")', false], ['int("-4.9")', -4],
    ['float("1.2e2")', 120], ['str(item)', '{"a":1}'], ['str(list)', '[3,7,-1]'],
    ['min(list)', -1], ['max(list)', 7], ['min(2, 3)', 2], ['max(3, 2, 4)', 4]
  ]) check(src, value, scope);
});

test('math functions and constants, including half ties on both sides of zero', () => {
  for (const [src, value] of [
    ['abs(-2)', 2], ['floor(1.9)', 1], ['ceil(-1.2)', -1], ['sqrt(9)', 3],
    ['exp(1)', Math.E], ['log(E)', 1], ['pow(2, 3)', 8], ['atan2(1, 0)', Math.PI / 2],
    ['clamp(6, 1, 4)', 4], ['sin(PI/2)', 1], ['cos(0)', 1], ['tan(0)', 0],
    ['round(-2.5)', -3], ['round(2.5)', 3], ['round(-1.005, 2)', -1.01], ['round(1.25, 1)', 1.3]
  ]) check(src, value);
});

test('matches requires a safe literal, searches anywhere and cuts the input', () => {
  check(String.raw`matches("ab-123", "[a-z]-\\d{3}$")`, true);
  check('matches(s, "z")', false, { s: 'a'.repeat(500) + 'z' });
  check('matches(s, "^(a|aa)+$")', false, { s: 'a'.repeat(499) + 'b' });
  for (const pattern of [
    'p', '"a" + "b"', `"${'x'.repeat(201)}"`, String.raw`"(a)\\1"`, String.raw`"(?<a>x)\\k<a>"`,
    '"(?=a)"', '"(?!a)"', '"(?<=a)"', '"(?<!a)"', '"(a+)*"', '"((ab?)){2}"', '"["'
  ]) rejected(`matches(s, ${pattern})`, 'E066');
});

test('parse limits and evaluation errors have distinct diagnostics', () => {
  rejected('1'.padEnd(501), 'E044');
  rejected('('.repeat(33) + '1' + ')'.repeat(33), 'E044');
  check('('.repeat(32) + '1' + ')'.repeat(32), 1);
  // A 500-character source cannot contain 10001 nodes. Reuse parsed
  // subtrees to exercise the evaluator's independent visit budget.
  let ast = parse('1');
  for (let n = 0; n < 13; n++) ast = { ...parse('x+x'), args: [ast, ast] };
  assert.equal(evalExpr(ast, {}).error.kind, 'budget');
  for (const src of ['1/0', 'sqrt(-1)', 'log(0)', 'exp(1000)']) {
    assert.equal(evalExpr(parse(src), {}).error.kind, 'non-finite');
  }
  assert.equal(evalExpr(parse('s+"a"'), { s: 'a'.repeat(10000) }).error.kind, 'too-long');
});

test('reserved names and inherited properties are inaccessible', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    for (const src of [key, 'a.' + key, `a["${key}"]`]) rejected(src, 'E044');
  }
  const scope = Object.create({ inherited: 3 });
  scope.a = Object.create({ hidden: 42 });
  for (const src of ['inherited', 'a.hidden', 'a.toString', '"a".toString']) check(src, null, scope);
});

test('free names and deep templates preserve types and report one marked failure', () => {
  assert.deepEqual([...namesOf(parse('a.b + len(c) + PI + a["d"]'))], ['a', 'c']);
  const input = { nested: ['{{ x }}', '{{ a }}', 'v={{ x }} {{ a }}', '\\{{ x }}'], bad: '{{ 1 / 0 }}' };
  const { value, errors } = renderTemplates(input, { x: 4, a: [1, false] });
  assert.deepEqual(value.nested, [4, [1, false], 'v=4 [1,false]', '{{ x }}']);
  assert.equal(input.nested[0], '{{ x }}');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].kind, 'non-finite');
  assert.equal(value.bad, `⟦${errors[0].message}⟧`);
});
