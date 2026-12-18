(function () {
'use strict';

// engine/src/version.js
const __vx0 = (function () {
const VERSION = '0.1.0';

return { VERSION };
})();

// engine/src/generated/registry.js
const __vx1 = (function () {
const VIEWS = Object.create(null);
const SCHEMAS = Object.create(null);
const TRACERS = Object.create(null);
return { VIEWS, SCHEMAS, TRACERS };
})();

// engine/src/main.js
const __vx2 = (function () {
const { VERSION } = __vx0;
const { VIEWS, TRACERS } = __vx1;

function boot() {
  globalThis.document?.querySelector('#vx-root > p')?.remove();
  globalThis.VX = { version: VERSION };
}

boot();

return {};
})();
})();
