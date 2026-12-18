import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHEMAS } from '../../scripts/lib/schemas.mjs';
import { generateSchema } from '../../scripts/lib/schema-gen.mjs';
import { SHAPES } from '../../engine/src/shared/shapes.js';
import { normalize } from '../../engine/src/shared/normalize.js';
import { usageIndex, dependents, dependencies } from '../../engine/src/shared/index.js';
import { generatedTour } from '../../engine/src/shared/tour.js';
import { outline } from '../../engine/src/shared/outline.js';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const example = () => normalize(JSON.parse(read('examples/flow-notes.vx.json')), SCHEMAS);

test('usage includes the inherited steps in each scenario, with failures and shortest dependency distances', () => {
  const doc = example();
  const index = usageIndex(doc);
  assert.deepEqual(index.get('api').steps.filter(s => s.stepId === 'check').map(s => s.scenarioId), ['ok', 'empty', 'down']);
  assert.deepEqual(index.get('db'), {
    views: [], files: [],
    steps: [
      { flowId: 'booking', scenarioId: 'ok', stepId: 'save' },
      { flowId: 'booking', scenarioId: 'down', stepId: 'timeout' }
    ],
    failures: [{ flowId: 'booking', scenarioId: 'down' }]
  });
  assert.deepEqual([...dependencies(doc, 'client')], [['api', 1], ['db', 2]]);
  assert.deepEqual([...dependents(doc, 'db')], [['api', 1], ['client', 2]]);
});

test('generated tour orders chapters consistently and retains the last beat under the cap', () => {
  const doc = example();
  delete doc.tour;
  const summary = generatedTour(doc);
  assert.deepEqual(summary.stops.map(s => s.title.en), ['Reserving seats', 'How booking works', 'What we covered']);
  // Exercise the cursor contract with a synthetic binding.
  const schema = { ...SCHEMAS.notes, cursors: () => [{ key: 'booking', flowId: 'booking' }] };
  const steps = doc.flows.booking.scenarios[0].steps;
  for (let i = 0; i < 40; i++) steps.push({ ...steps[0], id: 'more' + i });
  const bound = normalize(doc, { notes: schema });
  const tour = generatedTour(bound);
  assert.deepEqual(generatedTour(bound), tour);
  assert.ok(tour.stops.length <= 15);
  assert.equal(tour.stops.filter(s => s.play).at(-1).at.step, 'more39');
  assert.equal(tour.stops.at(-1).title.ar, 'وش تعلّمنا');
});

test('outline in the initial language, in English and filtered to one view', () => {
  const doc = example();
  const ar = `حجز مقاعد
entities: 3   status: illustrative 9
view start (notes): كيف نحجز؟
view errors (notes): حالات الفشل
flow booking / scenario ok (success): 4 steps
   1. client -> api: طلب حجز
   2. at api: فحص العدد
   3. api -> db: حفظ الحجز
   4. api -> client: تأكيد الحجز
flow booking / scenario empty (failure): 3 steps
   1. client -> api: طلب حجز
   2. at api: فحص العدد
   3. api -> client: رفض الطلب [error]
flow booking / scenario down (failure): 3 steps
   1. client -> api: طلب حجز
   2. at api: فحص العدد
   3. at db: تعذر الحفظ [error]
evidence: sources 2, references 7, basis illustrative`;
  assert.equal(outline(doc), ar);
  assert.equal(outline(doc, { lang: 'ar' }), ar);
  assert.equal(outline(doc, { lang: 'en' }), `Reserving seats
entities: 3   status: illustrative 9
view start (notes): How booking works
view errors (notes): Failure cases
flow booking / scenario ok (success): 4 steps
   1. client -> api: Request seats
   2. at api: Check the count
   3. api -> db: Save reservation
   4. api -> client: Confirm booking
flow booking / scenario empty (failure): 3 steps
   1. client -> api: Request seats
   2. at api: Check the count
   3. api -> client: Reject request [error]
flow booking / scenario down (failure): 3 steps
   1. client -> api: Request seats
   2. at api: Check the count
   3. at db: Save failed [error]
evidence: sources 2, references 7, basis illustrative`);
  assert.equal(outline(doc, { lang: 'en', view: 'errors' }), `Reserving seats
entities: 3   status: illustrative 9
view errors (notes): Failure cases
evidence: sources 2, references 7, basis illustrative`);
});

test('schema JSON is deterministic and uses the authoring keys of the core shape', () => {
  const generate = () => JSON.stringify(generateSchema(SCHEMAS), null, 2) + '\n';
  const json = generate();
  assert.equal(json, generate());
  assert.equal(json, read('schemas/vx.schema.json'));
  const schema = JSON.parse(json);
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(Object.keys(schema.properties), Object.keys(SHAPES.Document.fields).filter(k => k !== 'rendered'));
});
