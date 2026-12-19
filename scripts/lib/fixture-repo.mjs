import { execFile } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { containsPath, inWorkTree } from './paths.mjs';

const run = promisify(execFile);

function prepare(targetDir, allowOutsideTemp) {
  if (typeof targetDir !== 'string' || !targetDir.trim()) throw new Error('A target directory is required.');
  const target = resolve(targetDir);
  const entry = lstatSync(target, { throwIfNoEntry: false });
  if (entry && !entry.isDirectory()) throw new Error('Target must be a directory, not a file or link.');

  // Resolve the existing prefix before creating anything, including through parent links.
  let parent = target;
  while (!lstatSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
  const root = join(realpathSync(parent), relative(parent, target));
  const temp = realpathSync(tmpdir());
  if (inWorkTree(target) || inWorkTree(root)) throw new Error('Target is inside a Git work tree.');
  if (root === temp || (!allowOutsideTemp && !containsPath(temp, root))) {
    throw new Error('Choose a directory under the system temp directory or use --allow-outside-temp.');
  }
  if (entry && readdirSync(root).length) throw new Error('Target directory is not empty.');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  return root;
}

const server = `const { createServer } = require('node:http');
const { authorized } = require('./auth.js');
const { createOrder, listOrders, payments } = require('./orders.js');

function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

createServer(async (req, res) => {
  if (!authorized(req.headers.authorization)) return reply(res, 401, { error: 'Unauthorized' });
  try {
    if (req.url === '/orders' && req.method === 'GET') return reply(res, 200, listOrders());
    if (req.url === '/orders' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req.setEncoding('utf8')) body += chunk;
      return reply(res, 201, createOrder(JSON.parse(body)));
    }
    reply(res, 404, { error: 'Route not found' });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return reply(res, 400, { error: 'Invalid order' });
    }
    reply(res, 503, { error: 'Store unavailable' });
  }
}).listen(3000, '127.0.0.1');

setInterval(() => payments.runNext(), 100);
`;

const auth = `function authorized(header, token = process.env.ORDER_TOKEN) {
  return Boolean(token) && header === 'Bearer ' + token;
}

module.exports = { authorized };
`;

const db = `const rows = [];
let offline = false;

function check() {
  if (offline) throw new Error('Store unavailable');
}

function insert(order) {
  check();
  const row = { ...order, id: rows.length + 1, status: 'pending' };
  rows.push(row);
  return row;
}

function list() {
  check();
  return rows.slice();
}

module.exports = { insert, list, setOffline(value) { offline = value; } };
`;

function orders(positive, idempotent = false) {
  return `const db = require('./db.js');
const { makeQueue } = require('./worker.js');
const payments = makeQueue();

function createOrder({ sku, quantity${idempotent ? ', idempotencyKey' : ''} }) {
  if (typeof sku !== 'string' || !sku.trim() || !Number.isInteger(quantity)${positive ? ' || quantity <= 0' : ''}) {
    throw new TypeError('Invalid order');
  }
${idempotent ? `  if (idempotencyKey) {
    const original = db.list().find(row => row.idempotencyKey === idempotencyKey);
    if (original) return original;
  }
` : ''}  const order = db.insert({ sku, quantity${idempotent ? ', idempotencyKey' : ''} });
  payments.enqueue(order);
  return order;
}

module.exports = { createOrder, listOrders: db.list, payments };
`;
}

function payments(retry) {
  return `async function charge(order, send = fetch) {
  const response = await send(process.env.PAYMENT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': String(order.id) },
    body: JSON.stringify(order),
    signal: AbortSignal.timeout(2000)
  });
  if (!response.ok) throw new Error('Payment rejected');
}

${retry ? `function isTimeout(error) {
  return error.name === 'TimeoutError' || error.code === 'ETIMEDOUT';
}

module.exports = { charge, isTimeout };` : 'module.exports = { charge };'}
`;
}

function worker(retry) {
  return `const { charge${retry ? ', isTimeout' : ''} } = require('./payments.js');

function makeQueue(pay = charge, now = Date.now) {
  const jobs = [];
  function enqueue(order, attempt = 0, delay = 0) {
    jobs.push({ order, attempt, due: now() + delay });
  }

  async function runNext() {
    const index = jobs.findIndex(job => job.due <= now());
    if (index < 0) return false;
    const [job] = jobs.splice(index, 1);
    try {
      await pay(job.order);
      job.order.status = 'paid';
    } catch (error) {
${retry ? `      if (isTimeout(error) && job.attempt < 3) {
        enqueue(job.order, job.attempt + 1, 1000 * 2 ** job.attempt);
        return true;
      }
` : ''}      job.order.status = 'failed';
    }
    return true;
  }

  return { enqueue, runNext };
}

module.exports = { makeQueue };
`;
}

const initialTest = `const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createOrder, listOrders } = require('../src/orders.js');

test('created orders are listed while payment is pending', () => {
  const order = createOrder({ sku: 'tea', quantity: 2 });
  assert.equal(order.status, 'pending');
  assert.deepEqual(listOrders(), [order]);
});
`;

const retryTest = `
test('a timed out payment waits for backoff before the next attempt', async () => {
  const { makeQueue } = require('../src/worker.js');
  let time = 0;
  const queue = makeQueue(async () => {
    if (!time) throw new DOMException('Late response', 'TimeoutError');
  }, () => time);
  const order = { status: 'pending' };
  queue.enqueue(order);
  await queue.runNext();
  time = 999;
  assert.equal(await queue.runNext(), false);
  time = 1000;
  await queue.runNext();
  assert.equal(order.status, 'paid');
});
`;

const quantityTest = `
test('zero and negative quantities cannot create an order', () => {
  for (const quantity of [0, -1]) assert.throws(() => createOrder({ sku: 'tea', quantity }), TypeError);
});
`;

const idempotencyTest = `
test('replaying the same request returns its original order', () => {
  const request = { sku: 'coffee', quantity: 1, idempotencyKey: 'request-1' };
  assert.equal(createOrder(request).id, createOrder(request).id);
});
`;

const authTest = `const { test } = require('node:test');
const assert = require('node:assert/strict');
const { authorized } = require('../src/auth.js');

test('the bearer scheme ignores case but the token does not', () => {
  assert.equal(authorized('bearer Demo', 'Demo'), true);
  assert.equal(authorized('Bearer demo', 'Demo'), false);
});
`;

/**
 * @param {string} targetDir
 * @param {{withUncommitted?: boolean, allowOutsideTemp?: boolean}} [options]
 * @returns {Promise<{root: string, commits: {id: string, subject: string}[], branches: Record<string, string>}>}
 */
export async function makeFixtureRepo(targetDir, { withUncommitted = true, allowOutsideTemp = false } = {}) {
  const root = prepare(targetDir, allowOutsideTemp === true);
  const commits = [];
  const env = {
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, LC_ALL: 'C',
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ATTR_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Fixture Author', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture Author', GIT_COMMITTER_EMAIL: 'fixture@example.invalid'
  };
  async function git(...args) {
    const { stdout } = await run('git', [
      '-c', 'init.defaultBranch=main', '-c', 'commit.gpgSign=false', '-c', 'core.autocrlf=false',
      '-c', 'core.excludesFile=' + devNull, '-c', 'core.attributesFile=' + devNull,
      '-c', 'core.hooksPath=' + devNull, ...args
    ], { cwd: root, env, shell: false });
    return stdout.trim();
  }
  function put(name, text) {
    writeFileSync(join(root, name), text, { mode: 0o644 });
  }
  async function commit(subject) {
    const date = '2026-01-0' + (commits.length + 1) + 'T12:00:00Z';
    env.GIT_AUTHOR_DATE = env.GIT_COMMITTER_DATE = date;
    await git('add', '--all');
    await git('commit', '-q', '-m', subject);
    const id = await git('rev-parse', 'HEAD');
    commits.push({ id, subject });
    return id;
  }

  await git('init', '-q', '--template=', '--object-format=sha1');
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'test'));
  put('README.md', `# Order service

Run the tests with \`node --test\` on Node 20 or later.
Set ORDER_TOKEN and PAYMENT_URL using .env.example as a guide.
Start the local service with \`node src/server.js\` and send a bearer token with each request.

POST /orders accepts JSON such as \`{"sku":"tea","quantity":2}\`.
GET /orders lists orders and their payment status. Restarting clears the in-memory store.
`);
  put('.gitignore', '.env\n*.log\nnode_modules/\n');
  put('.env.example', 'ORDER_TOKEN=fake-demo-only\nPAYMENT_URL=https://payments.example.invalid/charge\n');
  put('src/server.js', server);
  put('src/auth.js', auth);
  put('src/db.js', db);
  put('src/orders.js', orders(false));
  put('src/payments.js', payments(false));
  put('src/worker.js', worker(false));
  put('test/orders.test.js', initialTest);
  await commit('Initial order service');

  put('src/payments.js', payments(true));
  put('src/worker.js', worker(true));
  put('test/orders.test.js', initialTest + retryTest);
  await commit('Add retry with backoff for payment timeouts');

  put('src/orders.js', orders(true));
  put('test/orders.test.js', initialTest + retryTest + quantityTest);
  const main = await commit('Reject orders with a non-positive quantity');

  const feature = 'feature/idempotency';
  await git('checkout', '-q', '-b', feature);
  put('src/orders.js', orders(true, true));
  put('test/orders.test.js', initialTest + retryTest + quantityTest + idempotencyTest);
  const idempotency = await commit('Add idempotency key to order creation');
  await git('checkout', '-q', 'main');

  if (withUncommitted) {
    put('src/auth.js', auth.replace("header === 'Bearer ' + token",
      "typeof header === 'string' && /^Bearer /i.test(header) && header.slice(7) === token"));
    await git('add', '--', 'src/auth.js');
    put('src/server.js', server.replace("res.writeHead(status, { ", "res.writeHead(status, { 'Cache-Control': 'no-store', "));
    put('test/auth.test.js', authTest);
  }
  return { root, commits, branches: { main, [feature]: idempotency } };
}

export function runFixtureCli(url) {
  if (!process.argv[1] || resolve(process.argv[1]) !== fileURLToPath(url)) return;
  async function main() {
    const { values, positionals } = parseArgs({
      allowPositionals: true, options: { 'allow-outside-temp': { type: 'boolean' } }
    });
    if (positionals.length !== 1) {
      throw new Error('Usage: node tests/fixtures/make-fixture-repo.mjs <targetDir> [--allow-outside-temp]');
    }
    const result = await makeFixtureRepo(positionals[0], { allowOutsideTemp: values['allow-outside-temp'] });
    console.log(JSON.stringify(result, null, 2));
  }
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
