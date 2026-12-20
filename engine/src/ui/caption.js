import { h, icon } from '../core/dom.js';
import { dataText, renderLabel, renderRich, sentence } from '../core/rich.js';
import { beatItems } from '../core/cursors.js';
import { expandScenario } from '../shared/flow.js';
import { overlay } from '../shared/inputs.js';
import { effectiveBasis, defaultStatus } from '../shared/evidence.js';
import { parseRef } from '../shared/refs.js';
import { viewInfo } from '../shared/normalize.js';
import { itemBadge, outcomeBadge } from './status.js';
import { button } from './topbar.js';

function endpoint(id, state, { ctx, actions }, inside) {
  const entity = state.doc.entities?.[id];
  if (!entity) return null;
  const outside = !inside.has(id);
  const name = ctx.tx(entity.name).s + (outside ? ' · ' + ctx.t('caption.outside') : '');
  return button('endpoint', name, () => actions.select({ sel: id }), {
    dataset: { vxAction: 'endpoint', vxTarget: id }
  }, icon(entity.kind === 'store' ? 'database' : entity.kind), renderLabel(entity.name, ctx), outside && icon('external-link'));
}

export function note(state, cursor, items, ctx) {
  if (state.paused) return ctx.t('caption.paused');
  if (state.moved && cursor.fork) {
    const k = cursor.fork.pos;
    return k ? ctx.t('caption.fork', { k }) : ctx.t('caption.fork.start');
  }
  if (cursor.resolution?.errors.some(e => items.some(s => e.path.startsWith('steps.' + s.id + '.')))) {
    return ctx.t('template.failed');
  }
}

function decision(step, cursor, ui, scope) {
  const { ctx, actions } = ui;
  const el = h('div', { class: 'vx-choices' }, renderLabel(step.decision.q, ctx, scope));
  for (const option of step.decision.options ?? []) {
    const text = option.label ?? option;
    const taken = ctx.tx(text).s === ctx.tx(step.decision.a).s;
    const label = h('span', null, taken && icon('success'), renderLabel(text, ctx, scope));
    el.append(option.to && cursor.mode !== 'fixed' ? button('decision', ctx.tx(text).s,
      () => actions.pickScenario({ key: cursor.key, scenario: option.to }), {}, label) : label);
  }
  return el;
}

function recap(cursor, scenario, { ctx, actions }) {
  const failure = cursor.flow.scenarios.find(s => s.outcome === 'failure');
  return h('div', { class: 'vx-choices' }, icon(scenario.outcome),
    sentence('caption.end', { outcome: ctx.t('scenario.' + scenario.outcome) }, ctx),
    cursor.mode !== 'fixed' && scenario.outcome === 'success' && failure &&
      button('try-failure', ctx.t('recap.failure'), () => actions.pickScenario({ scenario: failure.id })),
    cursor.list.length > 0 && button('change-inputs', ctx.t('recap.inputs'), actions.openInputs),
    button('again', ctx.t('recap.again'), () => { actions.restart(); actions.play(); }));
}

// Parallel steps update disjoint variables in written order. A later step's
// assignments must not leak into an earlier label in the same beat.
function scopesFor(cursor, items) {
  const { resolution, pos, inputs } = cursor;
  const result = new Map();
  if (!resolution || !items.length) return result;
  const watch = resolution.states[pos].watch;
  const scope = overlay(inputs, (resolution.states[pos - 1] ?? resolution.initial).watch);
  for (const item of items) {
    if (item.outcome !== 'skip') {
      for (const id of Object.keys(item.set ?? {})) if (Object.hasOwn(watch, id)) scope[id] = watch[id];
      for (const id of item.unset ?? []) delete scope[id];
    }
    result.set(item.id, overlay(scope));
  }
  return result;
}

// Share expansion and membership lookups across all the cards in a chapter.
export function narration(state, cursor) {
  const view = state.doc.views.find(v => v.id === state.viewId);
  const { flow } = cursor;
  const scenario = flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const basis = effectiveBasis(state.doc, { view, flow, scenario });
  const raw = new Map(flow ? expandScenario(flow, scenario.id).steps.map(s => [s.id, s]) : []);
  const inside = new Set(viewInfo(state.doc, view).elements.flatMap(e => [e.id, e.entity]));
  return { scenario, basis, raw, inside };
}

function technicalTitle(text) {
  return /^(?:`[^`]+`|[1-5]\d\d\s+[A-Z].*|(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+\S+|[\w$.:]+\([^)]*\)|[\w$]+(?:\.[\w$]+)+)$/.test(text.trim());
}

export function stepTitles(cursor, source, ctx) {
  const items = beatItems(cursor);
  const scopes = scopesFor(cursor, items);
  return items.map(item => {
    const step = source.raw.get(item.id) ?? item;
    const frame = cursor.kind === 'algorithm' && step.text;
    const title = step.label ?? step.title ?? (frame || ctx.t('event.' + (step.event ?? 'info')));
    const literal = ctx.tx(title).s;
    const label = cursor.untrusted ? dataText(literal, ctx) : renderLabel(title, ctx, scopes.get(item.id) ?? cursor.inputs);
    return h('span', { class: !cursor.untrusted && technicalTitle(literal) ? 'vx-technical' : '' }, label);
  });
}

function snippet(item, ctx) {
  const value = item.data ?? item.out ?? item.in ?? item.value ?? item.set;
  if (value == null) return;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!text || text === '{}') return;
  const sample = [...text.slice(0, 240)];
  const code = h('code', { class: 'vx-sample', dir: 'ltr' });
  const preview = sample.length > 112 ? sample.slice(0, 112).join('') + '…' : text;
  if (typeof value === 'string') code.append(dataText(preview, ctx));
  else {
    for (const token of preview.match(/"(?:\\.|[^"\\])*"(?=:)|"(?:\\.|[^"\\])*"|[,:]|[^",:]+|"/g) ?? []) {
      const type = token === ':' || token === ',' ? 'punctuation' : token.startsWith('"') ? 'string' : 'number';
      code.append(h('span', { class: 'vx-tok-' + type }, dataText(token, ctx)), type === 'punctuation' ? ' ' : '');
    }
  }
  return code;
}

/** Use the saved scope for each parallel step. Only the original authored
 * strings can introduce markup, including in cards ahead of the playhead. */
export function caption(state, cursor, ui, source = narration(state, cursor), story = false) {
  const { ctx } = ui;
  const { resolution, flow, pos, untrusted } = cursor;
  const count = (resolution ?? cursor).beats.length;
  const { scenario, basis, raw, inside } = source;
  const items = beatItems(cursor);
  const el = h('section', { class: 'vx-caption' });
  if (pos < 0) {
    if (scenario) el.append(sentence('caption.invite', { title: ctx.tx(scenario.title).s }, ctx));
    if (scenario?.desc) el.append(renderRich(scenario.desc, ctx, cursor.inputs));
    return el;
  }
  const scopes = scopesFor(cursor, items);
  const titles = !story && stepTitles(cursor, source, ctx);
  for (const [index, item] of items.entries()) {
    const step = raw.get(item.id) ?? item;
    const scope = scopes.get(item.id) ?? cursor.inputs;
    const disk = item.refs?.some(ref => state.doc.rendered?.sources?.[parseRef(ref)?.src]?.origin === 'disk');
    const status = item.status ?? defaultStatus(basis, disk);
    const line = h('section', { class: 'vx-caption-line', dataset: { vxStep: item.id ?? pos } },
      h('div', { class: 'vx-choices' },
        item.outcome && item.outcome !== 'ok' && outcomeBadge(item.outcome, ctx),
        !ui.paneEvidence && itemBadge(status, ctx, item.refs, basis),
        item.attempt && sentence('caption.attempt', { n: item.attempt }, ctx)),
      !story && h('strong', null, titles[index]));
    // A built-in frame's narration already supplies its card title. Keep
    // Worker text literal in the caption as well as in the heading.
    const titled = story && cursor.kind === 'algorithm' && !step.label && !step.title;
    if (step.text && untrusted) {
      const { s, dir, lang } = ctx.tx(step.text);
      line.append(h('p', { dir, lang }, dataText(s, ctx)));
    } else if (step.text && !titled) line.append(renderRich(step.text, ctx, scope));
    if (scenario?.failure?.cause && scenario.failure.step === item.id) {
      line.append(h('div', { class: 'vx-cause' }, icon('cross'), renderRich(scenario.failure.cause, ctx, scope)));
    }
    if (story) {
      const sample = snippet(item, ctx);
      if (sample) line.append(sample);
    }
    if (flow) line.append(h('div', { class: 'vx-endpoints' },
      endpoint(item.at ?? item.from, state, ui, inside), item.to && icon('arrow'),
      item.to && endpoint(item.to, state, ui, inside)));
    if (!untrusted && step.decision) line.append(decision(step, cursor, ui, scope));
    el.append(line);
  }
  if (scenario && pos === count - 1 && !state.tour && !state.paneKeys.length) el.append(recap(cursor, scenario, ui));
  return el;
}
