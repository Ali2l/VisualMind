import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { bundle, BundleError } from '../../scripts/lib/bundle.mjs';

const options = {
  entry: 'main.js',
  rootDir: '.',
  virtual: new Map([
    ['main.js', `import {
  double as twice, answer
} from './left.js';
import * as right from './right.js';
import './shared.js';
order.push('main');
globalThis.value = [twice(answer), ...right.numbers(), new right.Box().size];
globalThis.ready = right.ready();`],
    ['left.js', `import { value } from './shared.js';
order.push('left');
export function double(n) { return n * 2; }
export { value as answer };`],
    ['right.js', `import * as shared from './shared.js';
order.push('right');
export class Box { size = shared.value; }
export function* numbers() { yield shared.value + 1; }
export async function ready() {
  const result = Promise.resolve(true);
  return await result;
}`],
    ['shared.js', `order.push('shared');
export const value = 21;`]
  ])
};

test('virtual dependencies run once in depth-first order with private bindings', async () => {
  const { code, modules } = bundle(options);
  const context = { order: [] };
  runInNewContext(code, context);
  assert.deepEqual(modules, ['shared.js', 'left.js', 'right.js', 'main.js']);
  assert.deepEqual(context.order, ['shared', 'left', 'right', 'main']);
  assert.deepEqual([...context.value], [42, 22, 21]);
  assert.equal(await context.ready, true);
  assert.equal(context.double, undefined);
});

test('literals and comments keep their original source', () => {
  const body = [
    'const text = "import export default";',
    'const template = `import ${`export ${/[}]/.test("}")}`}`;',
    '// import "./missing.js";',
    '/*',
    'export * from "./missing.js";',
    '*/',
    'const pattern = /import\\(\\)|export[{}]/g;',
    'const ratio = 6 / 3;',
    'globalThis.result = template;'
  ].join('\n');
  const { code } = bundle({ ...options, virtual: { 'main.js': body + '\nexport const end = 1;' } });
  assert.ok(code.includes(body));
  const context = {};
  runInNewContext(code, context);
  assert.equal(context.result, 'import export true');
});

test('unsupported forms identify the file and offending line', () => {
  for (const source of [
    'import "./missing.js";',
    'import "pkg.js";',
    'import "./shared";',
    'import value from "./shared.js";',
    'export default 1;',
    'export * from "./shared.js";',
    'export let x = 1;',
    'export var x = 1;',
    'export const { x } = obj;',
    'export const [x] = arr;',
    'export const x = 1, y = 2;',
    'function load() { return import("./shared.js"); }',
    'const label = `loaded ${import("./shared.js")}`;',
    'const x = await getValue();',
    'const label = `value ${await getValue()}`;',
    'const x = 1; import "./shared.js";'
  ]) {
    const virtual = { 'main.js': '// header\n' + source, 'shared.js': 'export const x = 1;' };
    assert.throws(() => bundle({ ...options, virtual }), error => {
      assert.ok(error instanceof BundleError);
      assert.equal(error.file, 'main.js');
      assert.equal(error.line, 2);
      assert.match(error.message, /main\.js:2:/);
      return true;
    }, source);
  }
});

test('cycles report the complete chain and the closing import', () => {
  const virtual = {
    'main.js': 'import "./b.js";',
    'b.js': 'import "./c.js";',
    'c.js': '\nimport "./main.js";'
  };
  assert.throws(() => bundle({ ...options, virtual }), {
    name: 'BundleError', file: 'c.js', line: 2,
    message: /main\.js -> b\.js -> c\.js -> main\.js/
  });
});

test('bundling is deterministic', () => {
  assert.deepEqual(bundle(options), bundle(options));
});
