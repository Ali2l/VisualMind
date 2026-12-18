import { on } from './dom.js';
import { createKeys } from './keys.js';

/** @typedef {{x: number, y: number}} Point */
/** @typedef {Point & {k: number}} Transform */
/** @typedef {{width: number, height: number}} Size */
/** @typedef {Size & {x?: number, y?: number}} Bounds */

function clamp(k) {
  return Math.max(0.25, Math.min(k, 2.5));
}

/** @param {Transform} transform @param {Point} point @param {number} factor @returns {Transform} */
export function zoomAbout(transform, point, factor) {
  const k = clamp(transform.k * factor);
  if (k === transform.k) return transform;
  const ratio = k / transform.k;
  return {
    x: point.x - (point.x - transform.x) * ratio,
    y: point.y - (point.y - transform.y) * ratio,
    k
  };
}

/** @param {Bounds} bounds @param {Size} viewport @param {number} [padding] @returns {Transform} */
export function fit(bounds, viewport, padding = 32) {
  const sx = bounds.width ? (viewport.width - 2 * padding) / bounds.width : 1;
  const sy = bounds.height ? (viewport.height - 2 * padding) / bounds.height : 1;
  const k = clamp(Math.min(1, sx, sy));
  return {
    x: viewport.width / 2 - ((bounds.x ?? 0) + bounds.width / 2) * k,
    y: viewport.height / 2 - ((bounds.y ?? 0) + bounds.height / 2) * k,
    k
  };
}

/** @param {Transform} transform @param {Size} viewport @param {number} steps */
export function zoomStep(transform, viewport, steps) {
  return zoomAbout(transform, { x: viewport.width / 2, y: viewport.height / 2 }, 1.2 ** steps);
}

function pan({ x, y, k }, dx, dy) {
  return { x: x + dx, y: y + dy, k };
}

function gesture([a, b]) {
  if (!b) return { center: a, distance: 0 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(a.x - b.x, a.y - b.y)
  };
}

/**
 * Coordinates are physical CSS pixels from the top left, regardless of page direction.
 * The view applies the same transform to all its layers in onChange.
 * @param {HTMLElement} stage
 * @param {{onChange: (value: Transform) => void, single?: boolean}} options
 */
export function createPanZoom(stage, { onChange, single = true }) {
  let transform = { x: 0, y: 0, k: 1 };
  let bounds;
  let padding;
  const pointers = new Map();
  const touchAction = stage.style.touchAction;
  stage.style.touchAction = 'none';

  function viewport() {
    return { width: stage.clientWidth, height: stage.clientHeight };
  }

  function point(event) {
    const rect = stage.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - stage.clientLeft,
      y: event.clientY - rect.top - stage.clientTop
    };
  }

  function change(next) {
    if (transform.x === next.x && transform.y === next.y && transform.k === next.k) return false;
    transform = next;
    onChange(transform);
    return true;
  }

  function fitContent(rect, inset = 32) {
    if (!rect) return false;
    bounds = rect;
    padding = inset;
    return change(fit(bounds, viewport(), padding));
  }

  function down(event) {
    if (event.button !== 0 || pointers.size >= 2 ||
        event.target.closest('button, a, input, textarea, select, [data-vx-node], [data-vx-action]')) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, point(event));
  }

  function move(event) {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture(pointers.values());
    pointers.set(event.pointerId, point(event));
    const after = gesture(pointers.values());
    const ratio = before.distance ? after.distance / before.distance : 1;
    const zoomed = zoomAbout(transform, before.center, ratio);
    change(pan(zoomed, after.center.x - before.center.x, after.center.y - before.center.y));
  }

  function up(event) {
    pointers.delete(event.pointerId);
  }

  function wheel(event) {
    if (event.defaultPrevented || event.target.closest('input, textarea, select, [data-vx-action]')) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;
    const next = event.ctrlKey || event.metaKey
      ? zoomAbout(transform, point(event), Math.exp(-dy / 500))
      : pan(transform, -dx, -dy);
    if (change(next)) event.preventDefault();
  }

  const keys = createKeys({
    zoomIn: () => change(zoomStep(transform, viewport(), 1)),
    zoomOut: () => change(zoomStep(transform, viewport(), -1)),
    fit: () => fitContent(bounds, padding)
  }, { single });
  const remove = [
    on(stage, 'pointerdown', down), on(stage, 'pointermove', move),
    on(stage, 'pointerup', up), on(stage, 'pointercancel', up),
    on(stage, 'lostpointercapture', up), on(stage, 'wheel', wheel, { passive: false }),
    on(stage, 'keydown', keys.dispatch)
  ];
  return {
    get transform() { return transform; },
    fit: fitContent,
    setSingle: keys.setSingle,
    destroy() {
      for (const off of remove) off();
      for (const id of pointers.keys()) {
        if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
      }
      pointers.clear();
      stage.style.touchAction = touchAction;
    }
  };
}
