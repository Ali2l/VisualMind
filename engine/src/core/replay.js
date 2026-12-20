import { MAX_CANVAS_PIXELS, DEFAULT_FONT, DEFAULT_STROKE } from '../shared/caps.js';
import { checkDisplayList, visibleText } from '../shared/protocol.js';
import { dirOf } from '../shared/text.js';
import { colors, typeScale } from './theme.js';

const aliases = new Map([
  ['text', 'text'], ['muted', 'text-2'], ['line', 'border'], ['surface', 'surface'], ['accent', 'focus']
]);

/**
 * Coordinates are in CSS pixels. Invert x, y and scale for pointer events.
 * @param {number} width @param {number} height @param {{width:number,height:number}} [world]
 */
export function worldTransform(width, height, world) {
  if (!world) return { x: 0, y: 0, scale: 1 };
  const scale = Math.min(width / world.width, height / world.height);
  return { x: (width - world.width * scale) / 2, y: (height - world.height * scale) / 2, scale };
}

function rect(ctx, x, y, w, h, radius) {
  if (!radius) return ctx.rect(x, y, w, h);
  const r = Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.moveTo(x + w / 2, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {unknown[][]} list
 * @param {{width?:number,height?:number,world?:{width:number,height:number}}} [options]
 * @returns {{ok:boolean,error:string|null}}
 */
export function replay(canvas, list, { width = canvas.clientWidth, height = canvas.clientHeight, world } = {}) {
  const result = checkDisplayList(list);
  if (!result.ok) return result;
  const ctx = canvas.getContext('2d');
  if (!ctx || !(width > 0 && height > 0)) return { ok: false, error: 'Canvas unavailable.' };
  const palette = colors();
  const css = getComputedStyle(document.documentElement);
  const ui = css.getPropertyValue('--font-ui');
  const mono = css.getPropertyValue('--font-code');
  const scaled = typeScale(css);
  const font = (size, options) => (options?.bold ? '600 ' : '400 ') + scaled(size) + 'px ' + (options?.mono ? mono : ui);
  const paint = name => name === null || name.startsWith('#') ? name : palette[aliases.get(name) ?? name + '-solid'];
  const ratio = Math.min(devicePixelRatio, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
  const w = Math.floor(width * ratio);
  const h = Math.floor(height * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const { x, y, scale } = worldTransform(width, height, world);
  let fill = null;
  let stroke = palette.text;
  const stack = [];

  function shape(closed) {
    if (closed && fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function draw([name, a, b, c, d, e]) {
    switch (name) {
      case 'fill': fill = paint(a); return;
      case 'stroke': stroke = paint(a); ctx.lineWidth = b ?? DEFAULT_STROKE; return;
      case 'alpha': ctx.globalAlpha = a; return;
      case 'dash': ctx.setLineDash(a || b ? [a, b] : []); return;
      case 'font': ctx.font = font(a, b); return;
      case 'save':
        stack.push({ fill, stroke, alpha: ctx.globalAlpha, width: ctx.lineWidth, dash: ctx.getLineDash(),
          font: ctx.font, transform: ctx.getTransform() });
        return;
      case 'restore': {
        const saved = stack.pop();
        if (!saved) return;
        fill = saved.fill;
        stroke = saved.stroke;
        ctx.globalAlpha = saved.alpha;
        ctx.lineWidth = saved.width;
        ctx.setLineDash(saved.dash);
        ctx.font = saved.font;
        ctx.setTransform(saved.transform);
        return;
      }
      case 'translate': ctx.translate(a, b); return;
      case 'rotate': ctx.rotate(a); return;
      case 'scale': ctx.scale(a, b); return;
      case 'text':
        ctx.fillStyle = fill ?? palette.text;
        ctx.direction = dirOf(a);
        ctx.textAlign = d?.align ?? 'start';
        ctx.textBaseline = d?.baseline ?? 'middle';
        ctx.fillText(visibleText(a), b, c);
        return;
    }
    ctx.beginPath();
    switch (name) {
      case 'line':
      case 'arrow': {
        if (!stroke) return;
        ctx.moveTo(a, b);
        ctx.lineTo(c, d);
        shape(false);
        if (name === 'line') return;
        const angle = Math.atan2(d - b, c - a);
        const length = Math.max(6, 4 * ctx.lineWidth);
        ctx.beginPath();
        ctx.moveTo(c, d);
        for (const offset of [-0.45, 0.45]) {
          ctx.lineTo(c - length * Math.cos(angle + offset), d - length * Math.sin(angle + offset));
        }
        ctx.closePath();
        ctx.fillStyle = stroke;
        ctx.fill();
        return;
      }
      case 'arc': ctx.arc(a, b, c, d, e); return shape(false);
      case 'rect': rect(ctx, a, b, c, d, e); break;
      case 'circle': ctx.arc(a, b, c, 0, Math.PI * 2); break;
      case 'ellipse': ctx.ellipse(a, b, c, d, 0, 0, Math.PI * 2); break;
      case 'poly':
        if (!a.length) return;
        ctx.moveTo(a[0][0], a[0][1]);
        for (let i = 1; i < a.length; i++) ctx.lineTo(a[i][0], a[i][1]);
        if (b) ctx.closePath();
        return shape(b);
    }
    shape(true);
  }

  ctx.save();
  try {
    ctx.resetTransform();
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.lineWidth = DEFAULT_STROKE;
    ctx.font = font(DEFAULT_FONT);
    for (const command of list) draw(command);
  } finally {
    ctx.restore();
  }
  return result;
}
