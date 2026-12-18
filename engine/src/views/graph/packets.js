import { h, icon } from '../../core/dom.js';
import { renderLabel } from '../../core/rich.js';
import { parseRich } from '../../shared/text.js';
import { connection, resolveEndpoint } from './model.js';
import { pointAt, route } from './route.js';

function count(text) {
  let n = 0;
  const tokens = parseRich(text);
  while (tokens.length) {
    const token = tokens.pop();
    if (token.items) for (const row of token.items) tokens.push(...row);
    if (token.children) tokens.push(...token.children);
    if (token.text) n += [...token.text].length;
  }
  return n;
}

/** @param {object} cursor @param {object} host @returns {object|null} */
export function beatPlayer(cursor, host) {
  const r = cursor?.resolution;
  if (!r) return null;
  const marks = r.beats.map(indices => {
    const steps = indices.map(i => r.steps[i]);
    const outcome = ['error', 'warn', 'wait', 'retry', 'skip', 'info'].find(k => steps.some(s => s.outcome === k));
    return { outcome: outcome ?? 'ok', label: steps.map(s => host.tx(s.label).s).join(' · ') };
  });
  return {
    kind: 'beats', key: cursor.key, minPos: -1, count: r.beats.length, pos: cursor.pos,
    beats: r.beats, marks, fork: cursor.fork?.pos ?? null, diverge: null,
    ms(b) {
      let chars = 0;
      for (const i of r.beats[b] ?? []) {
        const s = r.steps[i];
        chars += count(host.tx(s.label).s) + count(host.tx(s.text).s);
      }
      return moveMs(r, b) + Math.max(1200, Math.min(12000, 60 * chars));
    },
    seek: b => host.actions.seek(b)
  };
}

function moveMs(resolution, b) {
  const steps = (resolution.beats[b] ?? []).map(i => resolution.steps[i]);
  const blocking = steps.filter(s => !s.async);
  const d = Math.max(0.5, ...(blocking.length ? blocking : steps).map(s => s.dur ?? 1));
  return 900 * Math.min(4, d);
}

/** At a given position, previous passes and current effects are separate.
 * @param {object} model @param {object} cursor @param {object} flow @returns {object}
 */
export function marksAt(model, cursor, flow) {
  const marks = new Map(), participants = new Set(), current = [], outside = [];
  const resolve = id => resolveEndpoint(model.index, id, model.collapsed).id;
  function mark(id) {
    if (!marks.has(id)) marks.set(id, { count: 0, outcomes: [], badges: [] });
    return marks.get(id);
  }
  const r = cursor?.resolution, pos = cursor?.pos ?? -1;
  if (!r) return { marks, participants, current, outside };
  const scenario = flow?.scenarios.find(s => s.id === r.scenarioId);
  const failure = scenario?.failure;
  for (const id of failure?.affected ?? []) {
    const target = resolve(id) ?? model.byKey.get(id)?.key;
    if (target) mark(target).affected = true;
  }
  const state = pos < 0 ? r.initial : r.states[pos];
  for (const [id, text] of Object.entries(state?.badges ?? {})) {
    const target = resolve(id);
    if (target) mark(target).badges.push(text);
  }
  for (const input of flow?.inputs ?? []) {
    const target = resolve(input.target);
    if (!target || !Object.hasOwn(r.inputs, input.id)) continue;
    const value = r.inputs[input.id];
    if (input.type === 'toggle') {
      if (value) mark(target).up = true;
      else mark(target).down = true;
    } else {
      const option = input.options?.find(o => o.value === value);
      mark(target).badges.push(option?.label ?? String(value));
    }
  }
  for (const [beat, indices] of r.beats.entries()) {
    for (const index of indices) {
      const step = r.steps[index], link = connection(model, step);
      const ids = [link.from, link.to, link.edge].filter(Boolean);
      for (const id of ids) participants.add(id);
      if (step.id === failure?.step && link.to) mark(link.to).failure = failure.state;
      if (beat < pos && step.outcome !== 'skip') {
        for (const id of ids) {
          const value = mark(id);
          value.count++;
          value.last = step.outcome;
        }
      }
      if (beat !== pos) continue;
      for (const id of step.focus ?? []) participants.add(resolve(id));
      if (link.outside && (link.from || link.to)) outside.push(step.id);
      if (link.from) {
        if (link.to) mark(link.from).sender = true;
        else mark(link.from).active = true;
      }
      if (link.to) {
        const target = mark(link.to);
        target.active = true;
        if (link.local) (target.work ??= []).push(step.id);
        if (step.outcome !== 'ok') target.outcomes.push(step);
      }
      if (link.edge) {
        mark(link.edge).active = true;
        mark(link.edge).outcomes.push(step);
      }
      if (link.from && link.to) current.push({ ...link, step });
    }
  }
  return { marks, participants, current, outside };
}

/** @param {object} link @param {object} geometry @returns {object} */
export function travelPath(link, geometry) {
  if (link.edge) return geometry.paths.get(link.edge);
  const boxes = geometry.boxes;
  return route(boxes.get(link.from), boxes.get(link.to), [...boxes.values()].filter(b => !b.expanded));
}

function short(text) {
  const chars = [...text];
  return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : text;
}

/** Dock the final mark first. Only a one-beat advance adds a transient pill.
 * @param {HTMLElement} layer @param {object} link @param {object} path @param {SVGPathElement} stroke
 * @param {object} ctx @param {object} cursor @param {boolean} animate @param {object} scope
 */
export function packet(layer, link, path, stroke, ctx, cursor, animate, scope) {
  const { step, reverse } = link;
  const picked = ctx.tx(step.label);
  const label = typeof step.label === 'string' ? short(picked.s) : { [picked.lang]: short(picked.s) };
  const pill = h('span', { class: 'vg-packet', dir: ctx.dir, title: picked.s,
    dataset: { vxStep: step.id, outcome: step.outcome } }, icon(step.kind), renderLabel(label, ctx));
  const end = pointAt(path, reverse ? 0 : 1);
  function place(p) {
    pill.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
  }
  function dock() {
    delete pill.dataset.vxPacket;
    pill.dataset.vxDocked = step.id;
    place(end);
  }
  layer.append(pill);
  dock();
  if (!animate) return;
  delete pill.dataset.vxDocked;
  pill.dataset.vxPacket = step.id;
  const length = stroke.getTotalLength();
  function update(t) { place(stroke.getPointAtLength(length * (reverse ? 1 - t : t))); }
  update(0);
  ctx.motion.tween({ scope, ms: moveMs(cursor.resolution, cursor.pos) / (ctx.speed || 1),
    ease: t => t * t * (3 - 2 * t), update, done: dock });
}
