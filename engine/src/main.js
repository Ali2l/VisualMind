import { VIEWS, SCHEMAS, TRACERS } from './generated/registry.js';
import { normalize } from './shared/normalize.js';
import { validate } from './shared/validate.js';
import { createSandboxPolicy, createSandbox } from './core/sandbox.js';
import { createStore } from './core/store.js';
import { createMeasure } from './core/measure.js';
import { createMotion } from './core/motion.js';
import { createPrefs } from './core/prefs.js';
import { decodeHash } from './core/hash.js';
import { initialState } from './core/actions.js';
import { publicApi } from './core/api.js';
import { mountShell } from './ui/shell.js';
import { documentError } from './ui/errors.js';

function codeFiles(doc) {
  const files = [];
  for (const view of doc.views) {
    const file = (view.tracer ?? view.model ?? view.code)?.file;
    if (!file) continue;
    const surface = view.tracer ? 'tracer' : view.model ? 'model' : 'view';
    files.push({ id: file, surface, code: doc.rendered.code?.[file] });
  }
  return files;
}

async function boot() {
  const root = document.getElementById('vx-root');
  root.querySelector('p')?.remove();
  const errors = [];
  const report = reason => errors.push({ source: 'page', message: String(reason?.message ?? reason) });
  globalThis.addEventListener('error', event => report(event.error ?? event.message));
  globalThis.addEventListener('unhandledrejection', event => report(event.reason));

  const policy = createSandboxPolicy();
  let doc, findings;
  try {
    if (globalThis.trustedTypes && !policy) throw new Error('Trusted Types policy vx unavailable');
    const raw = JSON.parse(document.getElementById('vx-doc').textContent);
    if (raw?.vx > 1) {
      documentError(root, [{ code: 'E001', path: 'vx', message: 'Unsupported document version' }]);
      return;
    }
    doc = normalize(raw, SCHEMAS);
    findings = validate(doc, SCHEMAS, { schema: 'resolved' });
  } catch (error) {
    documentError(root, [{ code: 'E005', path: '$', message: error.message }]);
    return;
  }
  if (findings.some(f => f.severity === 'error')) {
    documentError(root, findings);
    return;
  }

  const prefs = createPrefs(doc);
  const hash = decodeHash(location.hash, doc, { tracers: TRACERS });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = createStore(initialState(doc, prefs.stored, hash, { findings, reduced, tracers: TRACERS }));
  let shell;
  const measure = createMeasure(() => shell?.stage.resize());
  await measure.ready;
  const sandbox = createSandbox({ files: codeFiles(doc), policy,
    onError: error => errors.push({ source: 'worker', message: error.message, code: error.code, path: error.path }) });
  const runtime = { views: VIEWS, motion: createMotion(), sandbox, errors, prefs, measure };
  shell = mountShell(root, store, runtime);
  globalThis.VX = publicApi(store, { ...runtime, ...shell });
}

boot();
