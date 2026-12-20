import { h, icon } from '../../core/dom.js';
import { renderLabel } from '../../core/rich.js';
import { parseRich } from '../../shared/text.js';
import { connection, resolveEndpoint } from './model.js';
import { obstaclesFor, route } from './route.js';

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

/** A seek needs only the requested frame. During layout, sample badge rows
 * for every beat in the same pass, accumulating previous visits just once.
 * @param {object} model @param {object} cursor @param {object} flow
 * @param {Function} [sample] @returns {object}
 */
export function marksAt(model, cursor, flow, sample) {
  const participants = new Set(), past = new Map();
  const resolve = id => resolveEndpoint(model.index, id, model.collapsed).id;
  const r = cursor?.resolution, pos = cursor?.pos ?? -1;
  if (!r) return { marks: new Map(), participants, current: [], outside: [] };
  const failure = flow?.scenarios.find(s => s.id === r.scenarioId)?.failure;
  let failed;
  const beats = r.beats.map((indices, indexInPath) => indices.map(index => {
    const step = r.steps[index], link = connection(model, step);
    const ids = [link.from, link.to, link.edge].filter(Boolean);
    if (indexInPath <= pos) for (const id of ids) participants.add(id);
    if (failure?.step && step.id === failure.step) failed = link.to;
    return { ...link, step, ids };
  }));

  function frame(beat) {
    const marks = new Map(), current = [], outside = [];
    function mark(id) {
      if (!marks.has(id)) marks.set(id, { count: 0, ...past.get(id), outcomes: [], badges: [] });
      return marks.get(id);
    }
    // A measurement needs only changed rows. A real frame includes all history.
    if (sample) {
      for (const link of beats[beat - 1] ?? []) for (const id of link.ids) mark(id);
    } else {
      for (const id of past.keys()) mark(id);
      for (const id of failure?.affected ?? []) {
        const target = resolve(id) ?? model.byKey.get(id)?.key;
        if (target) mark(target).affected = true;
      }
    }
    if (failed) mark(failed).failure = failure.state;
    const state = beat < 0 ? r.initial : r.states[beat];
    for (const [id, text] of Object.entries(state?.badges ?? {})) {
      const target = resolve(id);
      if (target) mark(target).badges.push(text);
    }
    for (const input of flow?.inputs ?? []) {
      const target = resolve(input.target);
      if (!target || !Object.hasOwn(r.inputs, input.id)) continue;
      const value = r.inputs[input.id];
      // An off switch can mean "do not retry" or "no delay". It says
      // nothing about the availability of the node it controls.
      if (value === input.value || Array.isArray(value) && JSON.stringify(value) === JSON.stringify(input.value)) continue;
      const option = input.options?.find(o => o.value === value);
      (mark(target).inputs ??= []).push({ label: input.label, value, option: option?.label });
    }
    for (const link of beats[beat] ?? []) {
      const { step } = link;
      const failurePoint = failure?.step && step.id === failure.step;
      const packetStep = failurePoint || step.outcome === 'error'
        ? { ...step, outcome: 'error', reason: failurePoint && failure.cause || step.label } : step;
      for (const id of step.focus ?? []) participants.add(resolve(id));
      if (link.outside && (link.from || link.to)) outside.push(step.id);
      if (link.from) {
        if (link.to) mark(link.from).sender = true;
        else mark(link.from).active = true;
      }
      if (link.to) {
        const target = mark(link.to);
        target.active = true;
        if (link.local) {
          if (packetStep.outcome === 'error') (target.packets ??= []).push(packetStep);
          else (target.work ??= []).push(step.id);
        }
        if (step.outcome !== 'ok') target.outcomes.push(step);
      }
      if (link.edge) {
        mark(link.edge).active = true;
        mark(link.edge).outcomes.push(step);
      }
      if (link.from && link.to) {
        current.push({ ...link, step: packetStep });
        (mark(link.edge ?? link.to).packets ??= []).push(packetStep);
      }
    }
    return { marks, participants, current, outside };
  }

  if (sample) sample(frame(-1).marks);
  for (let beat = 0; beat < (sample ? beats.length : pos); beat++) {
    if (sample) sample(frame(beat).marks);
    for (const { step, ids } of beats[beat]) {
      if (step.outcome === 'skip') continue;
      for (const id of ids) past.set(id, { count: (past.get(id)?.count ?? 0) + 1, last: step.outcome });
    }
  }
  if (!sample) return frame(pos);
}

/** @param {object} link @param {object} geometry @returns {object} */
export function travelPath(link, geometry) {
  if (link.edge) return geometry.paths.get(link.edge);
  const boxes = geometry.boxes;
  return route(boxes.get(link.from), boxes.get(link.to), obstaclesFor(boxes));
}

function short(text) {
  const chars = [...text];
  return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : text;
}

/** @param {object} step @param {object} ctx */
export function packetBadge(step, ctx) {
  const picked = ctx.tx(step.reason ?? step.label);
  const text = picked.s.replace(/`([^`]+)`/g, '$1');
  const label = typeof (step.reason ?? step.label) === 'string' ? short(text) : { [picked.lang]: short(text) };
  return h('span', { class: 'vg-packet', dir: ctx.dir, title: picked.s,
    dataset: { vxStep: step.id, vxDocked: step.id, outcome: step.outcome } }, icon(step.outcome === 'error' ? 'cross' : step.kind), renderLabel(label, ctx));
}

/** Keep the destination slot in the measured row during travel.
 * @param {HTMLElement} layer @param {object} link @param {SVGPathElement} stroke
 * @param {object} ctx @param {HTMLElement} dock @param {object} scope
 */
export function packet(layer, link, stroke, ctx, dock, scope) {
  const { step, reverse } = link;
  const pill = dock.cloneNode(true);
  dock.style.visibility = 'hidden';
  delete pill.dataset.vxDocked;
  pill.dataset.vxPacket = step.id;
  layer.append(pill);
  const length = stroke.getTotalLength();
  function update(t) {
    const progress = step.outcome === 'error' ? t * .5 : t;
    const p = stroke.getPointAtLength(length * (reverse ? 1 - progress : progress));
    pill.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
  }
  update(0);
  ctx.motion.tween({ scope, ms: 360,
    ease: t => t * t * (3 - 2 * t), update, done() {
      pill.remove();
      dock.style.visibility = '';
    } });
}
