import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCHEMAS } from '../../scripts/lib/schemas.mjs';
import { normalize } from '../../engine/src/shared/normalize.js';
import { validate } from '../../engine/src/shared/validate.js';
import { initialState, transitions as a } from '../../engine/src/core/actions.js';
import { publicApi, snapshot } from '../../engine/src/core/api.js';
import { cursorAt, playerFor } from '../../engine/src/core/cursors.js';
import { decodeHash, encodeHash } from '../../engine/src/core/hash.js';
import { beatDuration } from '../../engine/src/core/playback.js';
import { createPrefs, resolvePrefs } from '../../engine/src/core/prefs.js';
import { tracer } from '../../engine/src/tracers/bubble-sort.js';
import { searchResults } from '../../engine/src/ui/search.js';
import { playTarget } from '../../engine/src/ui/landing.js';

function booking(change) {
  const raw = JSON.parse(readFileSync(new URL('../../examples/flow-notes.vx.json', import.meta.url)));
  raw.rendered = { docId: 'booking', created: '2026-01-01T00:00:00Z', generator: 'visual-explain 1', sources: {} };
  change?.(raw.flows.booking);
  const embedded = JSON.stringify(normalize(raw, SCHEMAS));
  return normalize(JSON.parse(embedded), SCHEMAS);
}

const doc = booking();
const start = () => initialState(doc);
const seats = value => ({ id: 'seats', raw: value });

test('settled waits for the running model reply between frames without stopping playback', async t => {
  const raf = globalThis.requestAnimationFrame;
  t.after(() => {
    if (raf) globalThis.requestAnimationFrame = raf;
    else delete globalThis.requestAnimationFrame;
  });
  let running = false, pending = false, frames = 0, replies = 0, tail = Promise.resolve();
  const player = {
    get running() { return running; },
    play() { running = true; },
    pause() { running = false; }
  };
  globalThis.requestAnimationFrame = callback => {
    if (++frames > 8) throw new Error('Waited for an idle animation frame');
    setImmediate(() => {
      if (running) {
        pending = true;
        tail = new Promise(resolve => setImmediate(() => {
          pending = false;
          replies++;
          resolve();
        }));
      }
      callback();
    });
  };
  const state = start();
  const api = publicApi({ get: () => state }, {
    actions: {}, stage: { invoke: () => player }, motion: { settled: () => Promise.resolve() },
    sandbox: { state: () => ({ pending }), settled: () => tail }
  });
  await api.ready;
  api.play();
  await api.settled();
  assert.equal(api.state().playing, true);
  assert.ok(replies > 0 && !pending);
  api.player().pause();
  await api.settled();
  assert.equal(api.state().playing, false);
});

test('checklists change detached state and retain ticks in memory when file storage is denied', t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Denied'); } });
  const { checks } = createPrefs(doc);
  const path = 'views[0].blocks[0]', state = start();
  const read = () => snapshot(state, checks.all).checks;
  assert.deepEqual(read(), {});
  checks.set(path, [1]);
  const saved = read();
  assert.deepEqual(saved, { [path]: [1] });
  saved[path].push(0);
  assert.deepEqual(checks.get(path), [1]);
  checks.set(path, []);
  assert.deepEqual(read(), { [path]: [] });
});

test('selection opens item details and closing them preserves the selection', () => {
  const initial = start();
  const selected = a.select(a.play(initial), { sel: 'api' });
  assert.deepEqual(selected.details, { open: true, tab: 'item' });
  assert.equal(selected.playing, null);
  const active = a.openDetails(a.play(selected), 'step');
  assert.equal(active.playing, null);
  assert.equal(a.advance(a.play(active), 'booking').details.tab, 'step');
  assert.strictEqual(a.openDetails(active, 'unknown'), active);
  const client = a.select(active, { sel: 'client' });
  const closed = a.closeDetails(client);
  assert.deepEqual(closed.details, { open: false, tab: 'item' });
  assert.equal(closed.selection.id, 'client');
  const reached = a.showReach(closed, false);
  assert.deepEqual([...reached.reach], [['api', 1], ['db', 2]]);
  assert.equal(a.clearSelection(reached).reach, null);
  assert.deepEqual(initial.details, { open: false, tab: 'doc' });
});

test('palette matches original bilingual names, folded Arabic and terms, and lands on the result', () => {
  const [entity] = searchResults(doc, 'خِـدمه الحجز', 'en');
  assert.deepEqual([entity.type, entity.id, entity.name], ['entity', 'api', 'Booking service']);
  assert.equal(entity.match.slice(entity.start, entity.end), 'خدمة الحجز');
  assert.equal(searchResults(doc, 'BOOKING SERVICE', 'ar')[0].id, 'api');
  const [view] = searchResults(doc, 'failure cases', 'ar');
  const [term] = searchResults(doc, 'ledger', 'ar').filter(r => r.type === 'term');
  assert.equal(term.id, 'ledger');
  assert.deepEqual(searchResults(doc, '<no match>'), []);
  const open = a.setOverlay(a.play(a.seek(start(), 2)), 'search');
  assert.equal(open.playing, null);
  const moved = a.go(open, view.id);
  const item = a.showEntity(moved, entity);
  assert.equal(item.viewId, 'errors');
  assert.equal(item.selection.id, 'api');
  assert.equal(item.details.tab, 'item');
  assert.equal(cursorAt(item).pos, 2);
});

test('landing plays the success path and what-if edits, invalid drafts and reset respect the pick rule', () => {
  const state = a.setInputsOpen(a.pickScenario(start(), { scenario: 'empty' }), true);
  assert.equal(a.go(a.go(state, 'errors'), 'start').disclosures.start, true);
  const target = playTarget(state);
  assert.deepEqual([target.view, target.scenario], ['start', 'ok']);
  const playing = a.startPlayback(state, target);
  assert.equal(playing.playing, 'booking');
  assert.equal(cursorAt(playing).pos, -1);
  const draft = a.input(playing, { ...seats('0'), draft: true });
  assert.equal(cursorAt(draft).scenarioId, 'ok');
  const edited = a.input(draft, seats('0'));
  assert.equal(cursorAt(edited).scenarioId, 'empty');
  const invalid = a.input(edited, seats(99));
  assert.equal(cursorAt(invalid).inputs.seats, 0);
  const reset = cursorAt(a.resetInputs(invalid));
  assert.equal(reset.scenarioId, 'ok');
  assert.deepEqual({ ...reset.inputs }, { seats: 2, offline: false });
  assert.deepEqual(Object.keys(reset.drafts), []);
});

test('tour predictions reveal one beat, remember answers on revisits, and exit in place', () => {
  const predict = { q: 'Will it save?', options: ['Yes', 'No'], answer: 1, why: 'Offline' };
  const stops = [doc.tour.stops[0], { ...doc.tour.stops[1], predict, at: { step: 'timeout' } },
    { ...doc.tour.stops[0], at: { scenario: 'ok', values: { seats: 3 }, step: 'check' } }];
  const source = { ...doc, tour: { stops } };
  const initial = initialState(source);
  assert.equal(initial.tour, null);
  const auto = { ...doc, tour: { autostart: true, stops } };
  assert.equal(initialState(auto).tour.stop, 1);
  assert.equal(initialState(auto, {}, { v: 'errors' }).tour, null);
  const waiting = a.tourNext(a.tourStart(initial));
  assert.equal(cursorAt(waiting).scenarioId, 'down');
  assert.equal(cursorAt(waiting).pos, 1);
  assert.equal(waiting.pending, true);
  assert.equal(waiting.playing, null);
  const explored = a.prev(waiting);
  assert.equal(explored.pending, true);
  const revealed = a.advance(a.tourNext(explored), 'booking');
  assert.equal(revealed.tour.answers[2], null);
  assert.equal(cursorAt(revealed).pos, 2);
  const answered = a.advance(a.tourAnswer(waiting, { n: 2, option: 0 }), 'booking');
  assert.equal(answered.playing, null);
  const last = a.tourNext(answered);
  assert.equal(cursorAt(last).inputs.seats, 3);
  assert.equal(cursorAt(last).pos, 1);
  const previous = a.tourGo(last, last.tour.stop - 1);
  assert.equal(previous.pending, false);
  assert.equal(previous.tour.answers[2], 0);
  assert.equal(cursorAt(previous).pos, 2);
  const left = a.tourExit(previous);
  assert.equal(left.tour, null);
  assert.equal(left.viewId, previous.viewId);
  assert.strictEqual(left.cursors, previous.cursors);
  assert.equal(a.tourStart(left, true).tour.stop, 2);
  assert.equal(a.tourNext(a.tourStart(left)).pending, true);
});

test('ordinary playback only asks when enabled and asks again after stepping back', () => {
  const source = booking(flow => {
    flow.scenarios[0].steps[1].predict = { q: 'Valid?', options: ['Yes', 'No'], answer: 0 };
  });
  const first = a.next(initialState(source));
  assert.equal(cursorAt(a.next(first)).pos, 1);
  const waiting = a.next(a.setPredict(first, true));
  assert.equal(waiting.pending.step, 'check');
  const answered = a.answerPrediction(waiting, 0);
  assert.equal(cursorAt(answered).pos, 1);
  assert.equal(answered.feedback.option, 0);
  const again = a.advance(a.play(a.prev(answered)), 'booking');
  assert.equal(again.pending.step, 'check');
  assert.equal(a.answerPrediction(again, null).playing, 'booking');
});

test('transport clamps, reuses precomputed states in either direction, replays and stops', () => {
  assert.deepEqual(validate(doc, SCHEMAS, { schema: 'resolved' }).filter(f => f.severity === 'error'), []);
  const state = start();
  const cursor = cursorAt(state);
  assert.equal(cursor.pos, -1);
  assert.equal(snapshot(a.prev(state)).position, -1);
  const end = a.seek(state, 90);
  assert.equal(snapshot(end).position, 3);
  assert.equal(snapshot(end).flow.watch.saved, 2);
  const back = a.prev(a.prev(end));
  assert.strictEqual(cursorAt(back).resolution, cursor.resolution);
  assert.equal(snapshot(back).flow.watch.saved, 0);
  assert.deepEqual(snapshot(back), snapshot(a.next(a.next(state))));
  assert.deepEqual(snapshot(a.restart(end)), snapshot(state));
  let playing = a.play(a.setSpeed(end, 2));
  assert.equal(cursorAt(playing).pos, -1);
  assert.equal(playing.playing, 'booking');
  for (let n = 0; n < 4; n++) {
    playing = a.advance(playing, 'booking');
    assert.equal(cursorAt(playing).pos, n);
    assert.equal(playing.speed, 2);
    assert.equal(playing.playing, n === 3 ? null : 'booking');
  }
  assert.equal(a.seek(end, -10).playing, null);
  assert.equal(a.setSpeed(playing, 3).speed, 2);
});

test('reader interruptions pause while automatic selections, transport settings and drafts do not', () => {
  const state = a.play(a.next(start()));
  const auto = a.select(state, { sel: 'api', origin: 'auto' });
  assert.equal(auto.details.tab, 'item');
  assert.equal(auto.playing, 'booking');
  for (const [name, payload] of [
    ['select', { sel: 'api' }], ['clearSelection'], ['go', 'errors'], ['level', 2], ['setLang', 'en'],
    ['setTheme', 'dark'], ['seek', 1], ['next'], ['prev'], ['restart'], ['pause'], ['input', seats(4)],
    ['pickScenario', { scenario: 'ok' }], ['toggleGroup', 'g'], ['setViewport', { transform: { k: 2 } }],
    ['setFilter', ['warn']], ['setFocusPane', 1], ['setOverlay', 'steps'], ['setPending', true],
    ['interrupt'], ['applyHash', {}], ['tourStart']
  ]) assert.equal(a[name](auto, payload).playing, null, name);
  for (const [name, payload] of [
    ['setSpeed', 4], ['setPredict', true], ['closeDetails'],
    ['setViewport', { origin: 'auto', transform: { k: 1 } }], ['input', seats(55)],
    ['input', { ...seats(4), draft: true }], ['pickScenario', { scenario: 'absent' }]
  ]) assert.equal(a[name](state, payload).playing, 'booking', name);
  assert.equal(cursorAt(a.input(state, seats(20))).drafts.seats.error, 'input.invalid');
  assert.equal(cursorAt(state).inputs.seats, 2);
  assert.equal(a.next(auto).details.tab, 'item');
  assert.equal(a.closeDetails(auto).playing, 'booking');
  assert.equal(a.openDetails(a.closeDetails(auto), 'doc').playing, null);
});

test('manual picks try current inputs, then defaults, then pin a scenario until Follow inputs', () => {
  const first = a.pickScenario(a.input(start(), seats(6)), { scenario: 'down' });
  assert.equal(cursorAt(first).inputs.seats, 6);
  assert.equal(cursorAt(first).mode, 'auto');
  const second = a.pickScenario(a.input(start(), seats(0)), { scenario: 'down' });
  assert.equal(cursorAt(second).inputs.seats, 2);
  assert.equal(cursorAt(second).scenarioId, 'down');
  assert.equal(cursorAt(second).mode, 'auto');
  const manualDoc = booking(flow => { delete flow.scenarios[2].given; });
  const manual = a.pickScenario(initialState(manualDoc), { scenario: 'down' });
  assert.equal(cursorAt(manual).mode, 'manual');
  const edited = a.input(manual, seats(0));
  assert.equal(cursorAt(edited).scenarioId, 'down');
  assert.equal(cursorAt(edited).resolution.pick.scenarioId, 'empty');
  assert.strictEqual(cursorAt(a.pickScenario(edited, { scenario: 'down' })), cursorAt(edited));
  const follow = a.followInputs(a.play(edited));
  assert.equal(follow.playing, null);
  assert.equal(cursorAt(follow).scenarioId, 'empty');
  assert.equal(cursorAt(follow).mode, 'auto');
});

test('input landing, shared view navigation, split projections and fixed panes', () => {
  const end = a.seek(a.select(start(), { sel: 'api' }), 3);
  const edited = a.input(end, seats('0'));
  assert.equal(edited.moved, true);
  assert.deepEqual(cursorAt(edited).fork, { pos: 2, prev: 'ok' });
  assert.equal(cursorAt(edited).pos, 1);
  assert.equal(cursorAt(edited).scenarioId, 'empty');
  const other = a.level(edited, 2);
  assert.strictEqual(cursorAt(other), cursorAt(edited));
  assert.equal(other.viewId, 'errors');
  assert.deepEqual(other.selection, { type: 'entity', id: 'api' });
  assert.equal(a.level(other, 1).viewId, 'start');
  assert.equal(a.go({ ...other, selection: { type: 'edge', id: 'api>db' } }, 'start').selection, null);
  assert.equal(a.setLang(other, 'en').lang, 'en');
  assert.equal(a.setTheme(other, 'dark').theme, 'dark');
  const split = a.compareWith(end, { viewId: 'start', scenario: 'empty' });
  assert.equal(playerFor(split).diverge, 2);
  assert.equal(encodeHash(split), encodeHash(end));
  assert.deepEqual(snapshot(split).panes.map(p => [p.position, p.pick]), [[3, 'fixed'], [2, 'fixed']]);
  const reset = a.restart(a.input(split, seats(5)));
  assert.deepEqual(snapshot(reset).panes.map(p => [p.position, p.inputs.seats]), [[-1, 5], [-1, 5]]);
  assert.equal(reset.cursors.get('start#0').pos, undefined);
  assert.strictEqual(a.pickScenario(reset, { key: 'start#0', scenario: 'empty' }), reset);
  assert.deepEqual(snapshot(a.closeSplit(reset)), snapshot(end));
  assert.equal(a.go(split, 'errors').cursors.size, 1);
  const compare = { id: 'both', level: 5, type: 'compare',
    panes: [{ view: 'path' }, { view: 'path', values: { seats: 4 } }] };
  const path = { id: 'path', type: 'graph', level: 2, flow: 'booking' };
  const both = a.go(initialState({ ...doc, views: [...doc.views, path, compare] }), 'both');
  const changed = a.input(a.seek(both, 3), seats(0));
  assert.equal(snapshot(changed).position, 1);
  assert.deepEqual(snapshot(changed).panes.map(p => [p.inputs.seats, p.scenario]), [[0, 'empty'], [4, 'ok']]);
  const linked = a.seekStep(other, { flow: 'booking', scenario: 'down', step: 'timeout' });
  assert.equal(cursorAt(linked).pos, 2);
  assert.equal(snapshot(a.tourGo(linked, 2)).tour.stop, 2);
  assert.equal(a.tourExit(a.tourStart(other)).tour, null);
});

test('only the current Worker trace is marked untrusted, including after a seek', () => {
  const items = [{ text: 'First' }, { text: '[next](#view:start)' }];
  const author = { id: 'author', title: 'Trace', type: 'algorithm', tracer: { file: 'author.js' } };
  const recorded = { id: 'recorded', title: 'Recorded', type: 'algorithm',
    structures: [{ id: 'items', type: 'array' }], frames: structuredClone(items) };
  const state = a.go(initialState({ ...doc, views: [...doc.views, author, recorded] }), author.id);
  const { key, inputs } = cursorAt(state);
  assert.strictEqual(a.traceReady(state, { key, inputs: {}, items }), state);
  const ready = a.traceReady(state, { key, inputs, items });
  const cursor = cursorAt(a.seek(ready, 1));
  assert.equal(cursor.untrusted, true);
  assert.equal(cursor.items[cursor.pos].text, '[next](#view:start)');
  assert.deepEqual(items, recorded.frames);
  assert.ok(!cursorAt(a.go(ready, recorded.id)).untrusted);
});

test('private algorithm drafts apply together, simulation presets replace omitted inputs with defaults', () => {
  const list = doc.flows.booking.inputs;
  const extra = [{ id: 'sort', type: 'algorithm', algo: tracer.id },
    { id: 'sim', type: 'simulation', params: list, presets: [{ values: { offline: true } }] },
    { id: 'chart', type: 'chart', inputs: list }];
  const state = initialState({ ...doc, views: [...doc.views, ...extra] }, {}, {}, { tracers: { [tracer.id]: tracer } });
  const sort = a.play(a.next(a.go(state, 'sort')));
  const draft = a.input(sort, { id: 'array', raw: '3,1' });
  assert.equal(draft.playing, 'sort');
  assert.equal(cursorAt(draft).pos, 1);
  const applied = a.applyInputs(draft);
  assert.equal(applied.playing, null);
  assert.equal(cursorAt(applied).pos, 0);
  assert.deepEqual(cursorAt(applied).inputs.array, [3, 1]);
  assert.notEqual(playerFor(applied).count, playerFor(sort).count);
  const sim = a.input(a.go(applied, 'sim'), seats(6));
  assert.equal(cursorAt(sim).inputs.seats, 6);
  const preset = a.applyPreset(sim, { n: 0 });
  assert.deepEqual({ ...cursorAt(preset).inputs }, { seats: 2, offline: true });
  assert.equal(cursorAt(a.input(a.go(sim, 'chart'), seats(7))).inputs.seats, 7);
  assert.strictEqual(cursorAt(a.go(preset, 'sort')), cursorAt(applied));
});

test('deep links use canonical order, apply inputs before manual scenario, and reject invalid values', () => {
  const hash = '#v=errors&sc=down&pk=m&i=2&in=%7B%22seats%22%3A6%7D&sel=entity%3Aapi&lang=en&theme=dark';
  const state = initialState(doc, {}, decodeHash(hash, doc));
  assert.equal(encodeHash(state), hash);
  assert.equal(cursorAt(state).mode, 'manual');
  assert.equal(cursorAt(state).inputs.offline, false);
  assert.equal(cursorAt(state).pos, 2);
  assert.deepEqual(snapshot(initialState(doc, {}, decodeHash(encodeHash(state), doc))), snapshot(state));
  const bad = '#v=lost&v=start&sc=lost&pk=auto&i=2x&lang=xx&theme=%ff&theme=light&sel=entity:bad&g=0&motion=no';
  assert.deepEqual(decodeHash(bad, doc), {});
  const raw = encodeURIComponent('{"seats":9,"offline":true,"other":42,"__proto__":{}}');
  const parsed = decodeHash('#in=' + raw + '&i=900&motion=instant', doc);
  assert.deepEqual({ ...parsed.in }, { offline: true });
  const restored = a.applyHash(start(), parsed);
  assert.equal(restored.motion, 'full');
  assert.equal(cursorAt(restored).pos, 2);
  assert.equal(cursorAt(restored).scenarioId, 'down');
  assert.equal(decodeHash('#in=' + 'x'.repeat(2001), doc).in, undefined);
  assert.equal(initialState(doc, {}, decodeHash('#v=start&g=99', doc)).viewId, 'errors');
});

test('validated preferences take priority over document defaults and yield to the hash', () => {
  const prefs = { lang: 'en', theme: 'dark', motion: 'instant', keys: false, predict: true };
  assert.deepEqual(resolvePrefs(doc, prefs, {}), prefs);
  assert.deepEqual(resolvePrefs(doc, prefs, { lang: 'ar', theme: 'light', motion: 'full' }),
    { ...prefs, lang: 'ar', theme: 'light', motion: 'full' });
  assert.deepEqual(resolvePrefs(doc, { lang: 'other', theme: 'other', keys: 'false' }, {}, true),
    { lang: 'ar', theme: 'auto', motion: 'instant', keys: true, predict: false });
  assert.equal(resolvePrefs({ meta: { lang: 'ar', langs: ['ar'] } }, prefs, { lang: 'en' }).lang, 'ar');
});

test('beat time counts Unicode code points and visible words, with travel bounds independent of reading', () => {
  const items = [{ dur: 0.1, label: { ar: 'خطوة', en: '**1234567890**' } },
    { async: true, dur: 6, label: '[1234567890](#entity:api)', text: '😀' }];
  assert.equal(beatDuration(items, 'en'), 450 + 21 * 60);
  assert.equal(beatDuration(items, 'ar', 2), (450 + 1200) / 2);
  assert.equal(beatDuration([{ dur: 10, async: true, text: 'x'.repeat(999) }], 'en'), 3600 + 12000);
  assert.equal(beatDuration([{}], 'en'), 900 + 1200);
  assert.equal(beatDuration([{}], 'en', 1.5, 'algorithm'), 300);
});
