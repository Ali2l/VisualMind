import { VERSION } from '../version.js';
import { cursorAt, playerFor } from './cursors.js';
import { focusOwner } from './actions.js';

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function flowState(cursor) {
  if (!cursor?.resolution) return null;
  const { key, flowId, scenarioId, mode, resolution, pos, fork, inputs } = cursor;
  const { watch, badges, visited } = pos < 0 ? resolution.initial : resolution.states[pos];
  return {
    key, id: flowId, scenario: scenarioId, pick: mode, rule: resolution.pick?.rule ?? null,
    position: pos, count: resolution.beats.length, fork: fork?.pos ?? null,
    steps: resolution.steps.map(({ id, outcome }) => ({ id, outcome: outcome ?? 'ok' })),
    inputs, watch, badges, visited
  };
}

/** Detached, JSON-safe projection. No timer, caches, drafts or DOM references.
 * @param {object} state @param {object} [checks] */
export function snapshot(state, checks = {}) {
  const player = playerFor(state);
  const cursor = cursorAt(state);
  return plain({
    view: state.viewId, lang: state.lang, theme: state.theme, selection: state.selection, checks,
    tab: !player && state.inspector.tab === 'step' ? 'doc' : state.inspector.tab,
    playing: Boolean(state.playing), speed: state.speed,
    position: player?.pos ?? null, count: player?.count ?? null, flow: flowState(cursor),
    panes: cursor?.kind === 'compare' ? state.paneKeys.map(key => flowState(cursorAt(state, key))) : undefined,
    tour: state.tour && { stop: state.tour.stop, count: state.stops.length },
    predict: { on: state.predict, pending: Boolean(state.pending) }, focus: focusOwner(state)
  });
}

function frame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}

/** @param {object} store @param {object} runtime */
export function publicApi(store, { actions, stage, motion, sandbox, errors, describe, prefs }) {
  const continuous = () => stage.invoke('continuous');
  const state = () => {
    const current = snapshot(store.get(), prefs?.checks.all);
    if (continuous()?.running) current.playing = true;
    return current;
  };
  const call = fn => (...args) => {
    fn(...args);
    return state();
  };
  async function settled() {
    do {
      await motion.settled();
      await frame();
      await frame();
      // A playing model can post a tick on every frame. Wait for the
      // current round-trip here, between frames, while the queue can drain.
      if (continuous()?.running) await sandbox.settled();
    } while (sandbox.state().pending || motion.pending);
  }
  async function selfCheckAll() {
    const before = store.get();
    const results = Object.create(null);
    try {
      for (const view of before.doc.views) {
        actions.visit(view.id);
        await settled();
        results[view.id] = stage.selfCheck();
      }
    } finally {
      actions.restore(before);
      await settled();
    }
    return plain(results);
  }
  return {
    version: VERSION, ready: settled(), state, settled, errors,
    player() {
      const player = continuous();
      if (!player) return null;
      return {
        kind: player.kind,
        get running() { return player.running; },
        pause: player.pause,
        reset: player.reset,
        async step() {
          const result = await player.step();
          if (result) return plain({ time: result.time, readouts: result.readouts });
        }
      };
    },
    go: call(actions.go), level: call(actions.level), select: call(sel => actions.select({ sel, origin: 'reader' })),
    seek: call(actions.seek), next: call(actions.next), prev: call(actions.prev),
    play: call(() => (continuous()?.play ?? actions.play)()),
    pause: call(() => (continuous()?.pause ?? actions.pause)()), restart: call(actions.restart),
    scenario: call(scenario => actions.pickScenario({ scenario })),
    input: call((id, raw) => actions.input({ id, raw, immediate: true })),
    lang: call(actions.setLang), theme: call(actions.setTheme),
    tour: call(on => on ? actions.tourStart() : actions.tourExit()),
    views: () => plain(store.get().doc.views.map(({ id, title }) => ({ id, title }))),
    flows: () => plain(Object.entries(store.get().doc.flows ?? {}).map(([id, flow]) => ({ id, title: flow.title }))),
    configure: options => { actions.configure(options?.motion); },
    describe: () => plain(describe()),
    selfCheck: () => plain(stage.selfCheck()), selfCheckAll
  };
}
