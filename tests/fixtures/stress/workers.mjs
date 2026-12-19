import { sequence } from './documents.mjs';

const endpoint = 'https://example.invalid/worker-probe';
const marker = 'vx-unexpected-worker-message';

// Each attempt gets its own page. An exception or timeout must not mask the next probe.
const capabilities = {
  fetch: `fetch('${endpoint}')`,
  XMLHttpRequest: `const xhr = new XMLHttpRequest(); xhr.open('GET', '${endpoint}'); xhr.send()`,
  WebSocket: "new WebSocket('wss://example.invalid/worker-probe')",
  importScripts: `importScripts('${endpoint}')`,
  eval: "eval('1')",
  Function: "new Function('return 1')()",
  Worker: `new Worker('${endpoint}')`,
  postMessage: `let failure;
    for (let i = 0; i < 10000; i++) {
      try { postMessage('${marker}'); } catch (error) { failure = error; }
    }
    if (failure) throw failure`
};

function author(type, body) {
  if (type === 'custom') return `vx.view({
    render(state, { h }) { ${body}; return h('p', null, 'finished'); }
  });`;
  if (type === 'algorithm') return `vx.tracer({
    structures: [{ id: 'items', type: 'array' }],
    run(input, t) { ${body}; t.frame({ event: 'done', s: { items: { values: [1] } } }); }
  });`;
  return `vx.simulation({
    init() { return 0; }, step(state) { return state; },
    draw(g) { ${body}; g.rect(0, 0, 1, 1); }
  });`;
}

function worker(type, name, body, expected, probe) {
  const field = { custom: 'code', algorithm: 'tracer', simulation: 'model' }[type];
  const doc = sequence(2);
  doc.views.unshift({ id: 'hostile', title: 'Hostile', type, level: 1, [field]: { file: 'author.js' } });
  return { type, name, doc, code: author(type, body), expected, probe };
}

export function* workers() {
  for (const type of ['custom', 'algorithm', 'simulation']) {
    for (const [name, attempt] of Object.entries(capabilities)) {
      // Test the scanner first. The driver supplies the same probe in the Worker
      // for the runtime test. Only a synchronous refusal produces this message.
      const probe = `function stressProbe() {
        try { ${attempt}; } catch (error) { throw new Error('blocked ${name} ' + error.name); }
      }`;
      yield worker(type, name, 'stressProbe()', new RegExp('^blocked ' + name + ' '), probe);
    }
    yield worker(type, 'infinite loop', 'while (true) {}', /time budget/);
    // Touch every page and allow a normal return if the allocation was accepted.
    yield worker(type, '200 MB allocation', 'new Uint8Array(200_000_000).fill(1)', /memory|allocat|budget|length/i);
  }
  yield worker('simulation', 'million draw calls',
    'for (let i = 0; i < 1000000; i++) g.rect(0, 0, 1, 1)', /drawing commands|budget/);
  yield worker('custom', 'tree 10,000 deep', `let tree = 'leaf';
    for (let i = 0; i < 10000; i++) tree = h('div', null, tree);
    return tree`, /element tree|budget/);
}
