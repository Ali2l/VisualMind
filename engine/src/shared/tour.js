import { MAX_GENERATED_STOPS, MAX_LEVEL, MIN_LEVEL } from './caps.js';
import { startCursor, resolve, landing } from './flow.js';
import { detached, viewInfo } from './normalize.js';
import { list, own, record } from './shapes.js';
import { renderTemplates } from './expr.js';

function stop(stops, view, title, text, extra = {}) {
  if (!view?.id || !title || !text) return;
  const result = { view: view.id, title, text, ...extra };
  stops.push(result);
  return result;
}

function components(doc, view, success, stops) {
  if (!view) return;
  const ids = new Set(view.nodes.map(v => typeof v === 'string' ? v : v?.id));
  const ordered = new Set();
  for (const step of success?.steps ?? []) {
    for (const id of [step.at, step.from, step.to]) if (ids.has(id)) ordered.add(id);
  }
  for (const id of ids) ordered.add(id);
  for (const id of ordered) {
    const entity = own(doc.entities, id);
    if (entity) stop(stops, view, entity.name, entity.summary ?? entity.does, { focus: [id] });
  }
}

function paths(view, flow, success, main, others) {
  let lastAt;
  for (const beat of success.beats) {
    const first = success.steps[beat[0]];
    const at = beat.length === 1 ? first.at : undefined;
    const prior = at && at === lastAt ? main.pop() : null;
    const item = stop(main, view, first.label, first.text ?? prior?.text,
      { at: { scenario: success.scenarioId, step: first.id }, play: true });
    const predict = beat.map(i => success.steps[i].predict).find(Boolean) ?? prior?.predict;
    if (item && predict) item.predict = predict;
    lastAt = item && at;
  }
  for (const s of list(flow.scenarios)) {
    if (!record(s) || s.id === success.scenarioId) continue;
    const next = resolve(flow, s.id, s.given);
    const { k } = landing(success, next, -1);
    const first = next.steps[next.beats[k]?.[0]];
    if (!first) continue;
    const desc = s.desc && renderTemplates(s.desc, next.inputs).value;
    stop(others, view, s.title, desc || first.text, { at: { scenario: s.id, step: first.id } });
  }
}

function trim(intro, items, main, others, recap) {
  const size = () => intro.length + items.length + main.length + others.length + recap.length;
  while (size() > MAX_GENERATED_STOPS && items.length > 3) items.pop();
  while (size() > MAX_GENERATED_STOPS && others.length > 1) others.pop();
  const room = MAX_GENERATED_STOPS - (size() - main.length);
  const stride = Math.max(1, Math.ceil(main.length / room));
  const path = main.filter((_, i) => (i + 1) % stride === 0 || i === main.length - 1);
  return [...intro, ...items, ...path, ...others, ...recap];
}

/** @param {object} doc @returns {{autostart:boolean,stops:object[]}} */
export function generatedTour(doc) {
  doc = detached(doc);
  const views = list(doc?.views).filter(v => record(v) && !v.hidden && v.level < MAX_LEVEL - 1);
  const first = views.reduce((best, v) => !best || v.level < best.level ? v : best, undefined);
  const overview = views.find(v => v.level === MIN_LEVEL);
  const meta = doc?.meta;
  const intro = [], items = [], main = [], others = [], recap = [];
  const summary = stop(intro, first, meta?.title, meta?.summary);
  if (summary && meta.analogy) summary.example = { t: 'callout', tone: 'analogy',
    text: meta.analogy.text, limits: meta.analogy.limits };
  stop(intro, overview, overview?.title, overview?.intro);
  const id = record(doc?.flows) ? Object.keys(doc.flows)[0] : undefined;
  const flow = own(doc?.flows, id);
  const bound = id && views.find(v => viewInfo(doc, v).flows.includes(id));
  let success;
  if (record(flow)) {
    const scenario = list(flow.scenarios).find(s => s?.outcome === 'success');
    const start = startCursor(flow);
    success = resolve(flow, scenario?.id ?? start.scenarioId, scenario ? scenario.given : start.inputs);
    if (bound) paths(bound, flow, success, main, others);
  } else {
    const view = views.find(v => Array.isArray(v.frames));
    for (const [i, frame] of list(view?.frames).entries()) {
      if (['compare', 'swap', 'found'].includes(frame?.event)) {
        stop(main, view, view.title, frame.text, { at: { frame: i } });
      }
    }
    if (main.length > 12) main.splice(11, main.length - 12);
  }
  components(doc, views.find(v => v.level === MIN_LEVEL + 1 && Array.isArray(v.nodes)), success, items);
  stop(recap, first, { ar: 'وش تعلّمنا', en: 'What we covered' }, meta?.summary);
  return { autostart: false, stops: trim(intro, items, main, others, recap) };
}
