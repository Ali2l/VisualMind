function notes(block) {
  return {
    vx: 1, meta: { title: 'Hostile input', lang: 'en' },
    views: [{ id: 'intro', type: 'notes', title: 'Details', blocks: [block] }]
  };
}

export function cited(path) {
  return { ...notes({ t: 'code', ref: 'sample:2' }), sources: { sample: { path } } };
}

function cycle() {
  const scenario = (id, parent) => ({
    id, title: id, extends: parent, steps: [{ id: 'visit' + id, at: 'api', label: 'Visit' }]
  });
  return {
    ...notes('Cycle'), entities: { api: { name: 'API' } },
    flows: { cycle: { scenarios: [scenario('one', 'two'), scenario('two', 'one')] } }
  };
}

// Build JSON on demand. The generator must not hit the JS call stack before the CLI reads the file.
export const malformed = [
  ['wrong top-level types', () => JSON.stringify({
    vx: '1', meta: false, entities: [], flows: 7, sources: true, glossary: {}, views: 'notes', tour: []
  })],
  ['wrong field and collection element types', () => JSON.stringify({
    vx: 1, meta: { title: [null], lang: 1, modes: false },
    sources: { bad: { path: {}, lines: [true, '1'] } }, entities: { api: { name: 7, refs: [{}] } },
    glossary: [null, { term: [], def: false }], tour: { stops: [null] },
    flows: { broken: { inputs: [false], scenarios: [{ id: 4, steps: [null, { to: [], label: 7 }] }] } },
    views: [null, { id: 'intro', type: 'notes', title: false, level: [], blocks: [null, { t: 'list', items: 4 }] },
      { id: 'g', type: 'graph', title: 4, nodes: [null], edges: [true], groups: 'bad' }]
  })],
  ...['__proto__', 'constructor'].map(key => [key + ' entity key', () => JSON.stringify({
    ...notes('Reserved key'), entities: { [key]: { name: 'Reserved' } }
  }), 'E011']),
  ['cyclic scenario extends', () => JSON.stringify(cycle()), 'E042'],
  ['50 MB string', () => JSON.stringify(notes('WORD')).replace('WORD', 'x'.repeat(50_000_000)), 'E006'],
  ['100,000 entities', () => {
    // Keep the spec below 5 MB so the entity limit itself is tested.
    const entities = Object.create(null);
    for (let i = 0; i < 100_000; i++) entities['e' + i] = { name: 'x' };
    return JSON.stringify({ ...notes('Large map'), entities });
  }, 'E006'],
  ['JSON nested 10,000 deep', () => JSON.stringify(notes({ t: 'json', value: 'DEEP' }))
    .replace('"DEEP"', '['.repeat(10_000) + '0' + ']'.repeat(10_000)), 'E006']
];
