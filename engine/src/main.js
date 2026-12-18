import { VERSION } from './version.js';
import { VIEWS, TRACERS } from './generated/registry.js';

function boot() {
  globalThis.document?.querySelector('#vx-root > p')?.remove();
  globalThis.VX = { version: VERSION };
}

boot();
