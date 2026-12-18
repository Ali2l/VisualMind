import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createKeys } from '../../engine/src/core/keys.js';
import { createMotion } from '../../engine/src/core/motion.js';
import { fit, zoomAbout } from '../../engine/src/core/panzoom.js';
import { createStore } from '../../engine/src/core/store.js';

test('store batches patches, compares by identity and isolates subscriber failures', async () => {
  const item = { id: 1 };
  const store = createStore({ item, pos: 0 });
  const positions = [];
  const items = [];
  store.subscribe(s => s.pos, () => { throw new Error('subscriber'); });
  const off = store.subscribe(s => s.pos, value => positions.push(value));
  store.subscribe(s => s.item, value => items.push(value));

  store.set({ pos: 1 });
  store.set(s => ({ pos: s.pos + 1, item }));
  assert.equal(store.get().pos, 2);
  assert.deepEqual(positions, []);
  await Promise.resolve();
  assert.deepEqual(positions, [2]);
  assert.deepEqual(items, []);

  off();
  const replacement = { id: 1 };
  store.set({ pos: 3, item: replacement });
  await Promise.resolve();
  assert.deepEqual(positions, [2]);
  assert.equal(items.length, 1);
  assert.equal(items[0], replacement);
});

function clock() {
  let time = 0;
  const pending = new Set();
  const motion = createMotion({
    now: () => time,
    raf(fn) { pending.add(fn); return fn; },
    caf(fn) { pending.delete(fn); }
  });
  function tick(ms) {
    time += ms;
    const frame = [...pending];
    pending.clear();
    for (const fn of frame) fn(time);
  }
  return { motion, tick };
}

test('motion finishes once and settles only after all scopes have finished', async () => {
  const { motion, tick } = clock();
  const events = [];
  motion.tween({ ms: 100, scope: 'view', update: t => events.push(t), done: () => events.push('done') });
  motion.after(120, () => events.push('delay'), 'panel');
  const settled = motion.settled().then(() => events.push('settled'));
  tick(50);
  tick(55);
  await Promise.resolve();
  assert.deepEqual(events, [0.5, 1, 'done']);
  tick(15);
  tick(100);
  await settled;
  assert.deepEqual(events, [0.5, 1, 'done', 'delay', 'settled']);
});

test('cancel stops scoped tweens and delays, instant motion finishes synchronously', async () => {
  const { motion, tick } = clock();
  const events = [];
  const tween = { ms: 100, scope: 'view', update: t => events.push(t), done: () => events.push('done') };
  motion.tween(tween);
  motion.after(100, () => events.push('cancelled'), 'view');
  motion.after(100, () => events.push('kept'), 'other');
  tick(25);
  motion.cancel('view');
  tick(100);
  await motion.settled();
  assert.deepEqual(events, [0.25, 'kept']);

  motion.setInstant(true);
  motion.tween(tween);
  motion.after(500, () => events.push('instant'));
  assert.deepEqual(events, [0.25, 'kept', 1, 'done', 'instant']);
  await motion.settled();
});

test('zoom keeps the pointed world coordinate fixed even at both scale limits', () => {
  const start = { x: 20, y: -10, k: 0.5 };
  const point = { x: 60, y: 40 };
  for (const [factor, scale] of [[2, 1], [100, 2.5], [0.1, 0.25]]) {
    const { x, y, k } = zoomAbout(start, point, factor);
    assert.equal(k, scale);
    assert.equal(x + 80 * k, point.x);
    assert.equal(y + 100 * k, point.y);
  }
});

test('fit centres offset bounds with padding and does not enlarge small content', () => {
  const viewport = { width: 500, height: 300 };
  const bounds = { x: 10, y: -20, width: 800, height: 500 };
  assert.deepEqual(fit(bounds, viewport, 25), { x: 45, y: 35, k: 0.5 });
  assert.equal(fit({ x: 0, y: 0, width: 100, height: 100 }, viewport).k, 1);
});

test('shortcuts use physical keys, respect editing and composition, and can be disabled', () => {
  const calls = [];
  const keys = createKeys({
    fit: () => calls.push('fit'), next: () => calls.push('next'), search: () => calls.push('search')
  });
  function press(options) {
    let prevented = false;
    keys.dispatch({ code: 'KeyF', key: 'ب', preventDefault() { prevented = true; }, ...options });
    return prevented;
  }
  assert.equal(press(), true);
  for (const blocked of [
    { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } },
    { altKey: true }, { shiftKey: true }, { isComposing: true }
  ]) assert.equal(press(blocked), false);

  keys.setSingle(false);
  assert.equal(press(), false);
  assert.equal(press({ code: 'ArrowRight' }), true);
  assert.equal(press({ code: 'KeyK', ctrlKey: true }), true);
  assert.deepEqual(calls, ['fit', 'next', 'search']);
});
