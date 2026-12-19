import { h, icon } from '../core/dom.js';
import { renderRich, renderLabel, dataText } from '../core/rich.js';
import { boundFlow, cursorAt } from '../core/cursors.js';
import { seekStep } from '../core/actions.js';
import { pickText } from '../shared/text.js';
import { dependencies, dependents } from '../shared/index.js';
import { defaultStatus, effectiveBasis } from '../shared/evidence.js';
import { parseRef } from '../shared/refs.js';
import { renderBlocks } from './blocks.js';
import { renderCode } from './code-view.js';
import { renderJson } from './json-view.js';
import { statusBadge } from './status.js';
import { strings } from './strings.js';
import { button } from './topbar.js';
import { watchRows } from './tab-step.js';
import { targetInputs } from './whatif.js';

function list(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function evidence(item, doc, basis) {
  const disk = list(item.refs).some(ref => doc.rendered?.sources?.[parseRef(ref)?.src]?.origin === 'disk');
  return item.status ?? defaultStatus(basis, disk) ?? 'unknown';
}

function labels(cursor, key, id, lang) {
  const seen = new Set();
  const blocks = [];
  for (const step of cursor?.resolution?.steps ?? []) {
    if (step[key] !== id) continue;
    const text = pickText(step.label, lang).s;
    if (seen.has(text)) continue;
    seen.add(text);
    blocks.push({ t: 'h', text: step.label });
  }
  return blocks;
}

/** The shell and VX.describe share the same item description.
 * @param {object} state @param {object} stage */
export function describeItem(state, stage) {
  const { doc, selection, lang } = state;
  if (!selection) return null;
  const pane = state.paneKeys.length ? state.focusPane[state.viewId] ?? 0 : 0;
  const cursor = cursorAt(state, state.paneKeys[pane]);
  const view = doc.views.find(v => v.id === state.viewId);
  const scenario = cursor?.flow?.scenarios.find(s => s.id === cursor.scenarioId);
  const basis = effectiveBasis(doc, { scenario, flow: cursor?.flow, view });
  if (selection.type !== 'entity') {
    const desc = stage.panes()[state.split ? pane : 0]?.invoke('describe', selection);
    if (desc && selection.type !== 'group') return { ...desc, status: evidence(desc, doc, basis) };
    return desc ?? null;
  }
  const { id } = selection;
  const entity = doc.entities?.[id] ?? view.nodes?.find(node => node.id === id);
  if (!entity) return null;
  const usage = state.usage.get(id);
  const sections = [];
  for (const [key, value, direction] of [['what', entity.summary], ['does', entity.does], ['why', entity.why],
    ['receives', entity.receives, 'to'], ['produces', entity.produces, 'from']]) {
    const blocks = value ? list(value).map(text => ({ t: 'p', text })) :
      direction ? labels(cursor, direction, id, lang) : [];
    if (blocks.length) sections.push({ title: strings[lang]['item.' + key], blocks });
  }
  for (const [key, closure] of [['depends', dependencies], ['usedby', dependents]]) {
    const chips = [];
    for (const [target, hops] of closure(doc, id)) {
      if (hops === 1 && doc.entities?.[target]) chips.push({ label: doc.entities[target].name, action: target });
    }
    if (chips.length) sections.push({ title: strings[lang]['item.' + key], chips });
  }
  for (const [key, level] of [['details', 4], ['advanced', 5]]) {
    if (entity[key]?.length) sections.push({ title: strings[lang][level === 4 ? 'item.internals' : 'item.advanced'],
      blocks: entity[key], open: view.level === level });
  }
  return { title: entity.name, kind: entity.kind, status: evidence(entity, doc, basis), note: entity.note,
    refs: entity.refs, sections, where: usage && { views: usage.views, files: usage.files,
      fails: usage.failures.map(f => f.scenarioId),
      steps: usage.steps.map(item => ({ scenario: item.scenarioId, step: item.stepId })) } };
}

export function itemTitle(desc, { ctx }) {
  const custom = ctx.doc.legend?.find(item => item.key === desc.kind);
  const word = desc.kind && ctx.t('graph.' + desc.kind);
  const kind = custom?.label ?? desc.kindLabel ?? (word === 'graph.' + desc.kind ? desc.kind : word);
  const glyph = ctx.doc.entities?.[desc.id]?.icon ?? custom?.icon ?? desc.kind ?? 'entity';
  const title = desc.untrusted ? dataText(ctx.tx(desc.title).s, ctx) : renderLabel(desc.title, ctx);
  return h('span', { class: 'vx-item-title' }, icon(glyph), title,
    kind && h('span', { class: 'vx-chip' }, renderLabel(kind, ctx)));
}

function excerpts(refs, ctx) {
  return list(refs).flatMap((ref, i) => {
    const parsed = parseRef(ref);
    const source = ctx.doc.sources?.[parsed?.src];
    if (!source) return [];
    const { lines, src } = parsed;
    const name = source.path ?? source.symbol ?? source.cite?.title ?? src;
    const suffix = lines ? ':' + lines[0] + (lines[1] === lines[0] ? '' : '-' + lines[1]) : '';
    const row = h('details', null, h('summary', { dataset: { vxAction: 'excerpt' } },
      dataText(name + suffix, ctx)), renderCode({ ref }, ctx));
    row.open = i === 0;
    return [row];
  });
}

function appearances(usage, views, state, ui) {
  const { ctx, actions, closeDetails } = ui;
  const { doc } = ctx;
  const links = [];
  const paths = new Map();
  function location(item, failure) {
    const { flowId, scenarioId, stepId } = item;
    const scenario = doc.flows[flowId].scenarios.find(s => s.id === scenarioId);
    const key = flowId + '/' + scenarioId;
    if (!paths.has(key)) {
      const reachable = doc.views.some(view => boundFlow(doc, view) === flowId && (!view.scenario || view.scenario === scenarioId));
      // Resolve once per scenario with the very pick the link will make.
      const cursor = reachable && cursorAt(seekStep(state, { flow: flowId, scenario: scenarioId }));
      const { steps, beatOf } = cursor?.resolution ?? {};
      paths.set(key, steps && new Map(steps.map((s, i) => [s.id, { n: beatOf[i] + 1, label: s.label }])));
    }
    const path = paths.get(key);
    const step = path?.get(stepId);
    const label = step ? step.n + ' · ' + ctx.tx(step.label).s : stepId;
    const title = ctx.tx(scenario.title).s + (label ? ' · ' + label : '');
    const content = h('span', null, failure && icon('error'), renderLabel(scenario.title, ctx),
      label && ' · ', label && dataText(label, ctx));
    if (!path) return content;
    return button('appearance', title, () => {
      closeDetails();
      actions.seekStep({ flow: flowId, scenario: scenarioId, step: stepId });
    }, {}, content);
  }
  for (const item of usage.steps) links.push(location(item, false));
  for (const item of usage.failures) links.push(location(item, true));
  links.push(...views());
  for (const path of usage.files) links.push(dataText(path, ctx));
  return links;
}

function renderSection(section, state, ui) {
  const { ctx, actions } = ui;
  const { selection } = state;
  const title = renderLabel(section.title, ctx);
  if (section.open !== undefined) {
    const key = section.blocks === state.doc.entities?.[selection.id]?.details ? 'details' : 'advanced';
    const details = h('details', null, h('summary', { dataset: { vxAction: key } }, title),
      renderBlocks(section.blocks, ctx, 'entities[' + JSON.stringify(selection.id) + '].' + key));
    details.open = section.open;
    return details;
  }
  const group = h('section', null, h('h3', null, title));
  if (section.blocks) group.append(renderBlocks(section.blocks, ctx));
  if (section.chips) {
    const chips = h('div', { class: 'vx-choices' });
    for (const { label, action } of section.chips) {
      if (selection.type === 'edge' && chips.childElementCount) chips.append(icon('arrow'));
      const activate = typeof action === 'function' ? action : () => actions.select({ sel: action });
      chips.append(button('chip', ctx.tx(label).s, activate, {}, renderLabel(label, ctx)));
    }
    if (selection.type === 'entity') {
      const reverse = section.title === ctx.t('item.usedby');
      chips.append(button('reach', ctx.t(reverse ? 'item.allusers' : 'item.alldeps'), () => actions.showReach(reverse)));
    }
    group.append(chips);
  }
  return group;
}

/** @param {HTMLElement} el @param {object} state @param {object} ui @param {object} desc */
export function tabItem(el, state, ui, desc) {
  const { ctx, actions, cursor, closeDetails } = ui;
  if (!desc) return el.append(h('p', null, ctx.t('item.empty')));
  const { doc, selection, reach } = state;
  const { id, type } = selection;
  const untrusted = type === 'cell' && cursor?.untrusted;
  const note = desc.note && (untrusted ? dataText(ctx.tx(desc.note).s, ctx) : renderRich(desc.note, ctx));
  const entity = type === 'entity' && doc.entities?.[id];
  const usage = state.usage.get(id);
  const jump = view => { closeDetails(); actions.go(view); };
  const views = () => doc.views.filter(v => !v.hidden && usage.views.includes(v.id)).map(v =>
    button('appearance-view', ctx.tx(v.title).s, () => jump(v.id), {}, renderLabel(v.title, ctx)));
  el.append(h('header', null, h('h2', null, itemTitle({ ...desc, id, untrusted }, ui)),
    statusBadge(desc.status, ctx, desc.refs), type !== 'edge' && note,
    entity?.drill && button('drill', ctx.t('item.open'), () => jump(entity.drill))));
  if (usage && entity && !usage.views.includes(state.viewId)) {
    const targets = views();
    if (targets.length) el.append(h('div', { class: 'vx-choices' }, ctx.t('item.absent', { views: '' }), ...targets));
  }
  for (const section of desc.sections ?? []) {
    if (section.open === undefined) el.append(renderSection(section, state, ui));
  }
  if (type === 'edge' && note) el.append(note);
  if (entity) {
    if (reach) el.append(h('div', { class: 'vx-choices' }, ctx.t('item.reach'),
      ...[...reach].map(([target, n]) => h('span', { class: 'vx-chip' },
        renderLabel(doc.entities?.[target]?.name ?? target, ctx), ' ', h('bdi', { dir: 'ltr' }, n)))));
    const watch = watchRows(cursor, ctx, id);
    if (watch.length) el.append(h('h3', null, ctx.t('item.state')), ...watch);
    const fields = targetInputs(id, ui);
    if (fields) el.append(h('h3', null, ctx.t('item.controls')), fields);
    for (const tag of entity.tags ?? []) el.append(h('span', { class: 'vx-chip' }, dataText(tag, ctx)));
    for (const path of entity.files ?? []) el.append(h('div', null, dataText(path, ctx)));
    if (usage) {
      const links = appearances(usage, views, state, ui);
      if (links.length) el.append(h('h3', null, ctx.t('item.elsewhere')), h('div', { class: 'vx-choices' }, ...links));
    }
  }
  for (const section of desc.sections ?? []) {
    if (section.open !== undefined) el.append(renderSection(section, state, ui));
  }
  for (const item of desc.data ?? []) el.append(renderJson(item, ctx, { untrusted }));
  for (const { label, action } of desc.actions ?? []) el.append(button('item-action', ctx.tx(label).s, action));
  const code = excerpts(desc.refs, ctx);
  if (code.length) el.append(h('h3', null, ctx.t('item.code')), ...code);
}
